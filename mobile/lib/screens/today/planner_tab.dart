import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../models/today_models.dart';
import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../state/today_providers.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/ai_data_notice.dart';
import '../../widgets/model_picker.dart';
import '../../widgets/primitives.dart';

class PlannerTab extends ConsumerStatefulWidget {
  const PlannerTab({super.key});

  @override
  ConsumerState<PlannerTab> createState() => _PlannerTabState();
}

class _PlannerTabState extends ConsumerState<PlannerTab> {
  bool _rebuilding = false;
  String? _error;

  Future<void> _rebuildWeek() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Rebuild my week?'),
        content: const Text(
          'This replaces your uncompleted auto-scheduled tasks with a new 7-day plan based on your weak topics. Manual and completed tasks are kept.',
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Rebuild')),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() {
      _rebuilding = true;
      _error = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/planner/generate',
        data: {'days': 7},
      );
      ref.invalidate(plannerProvider);
      ref.invalidate(dashboardProvider);
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not rebuild week.'));
    } finally {
      if (mounted) setState(() => _rebuilding = false);
    }
  }

  Future<void> _toggleTask(PlannerTask task) async {
    try {
      await ref.read(apiClientProvider).dio.patch<void>(
        '/planner/tasks/${task.id}',
        data: {'completed': !task.completed},
      );
      ref.invalidate(plannerProvider);
      ref.invalidate(dashboardProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not update task.'));
    }
  }

  Future<void> _rescheduleTask(PlannerTask task) async {
    final picked = await showDatePicker(
      context: context,
      initialDate: task.scheduledFor ?? DateTime.now(),
      firstDate: DateTime.now().subtract(const Duration(days: 30)),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (picked == null) return;
    try {
      await ref.read(apiClientProvider).dio.patch<void>(
        '/planner/tasks/${task.id}/reschedule',
        data: {'scheduledFor': picked.toIso8601String()},
      );
      ref.invalidate(plannerProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not reschedule task.'));
    }
  }

  Future<void> _deleteTask(PlannerTask task) async {
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/planner/tasks/${task.id}');
      ref.invalidate(plannerProvider);
      ref.invalidate(dashboardProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not delete task.'));
    }
  }

  Future<void> _addTaskDialog() async {
    final titleCtrl = TextEditingController();
    final subjectCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add task'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: titleCtrl,
              decoration: const InputDecoration(labelText: 'Title'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: subjectCtrl,
              decoration: const InputDecoration(labelText: 'Subject (optional)'),
            ),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Add')),
        ],
      ),
    );
    if (ok != true || titleCtrl.text.trim().isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/planner/tasks',
        data: {
          'title': titleCtrl.text.trim(),
          'subject': subjectCtrl.text.trim().isEmpty ? 'General' : subjectCtrl.text.trim(),
          'durationMinutes': 45,
          'priority': 2,
          'scheduledFor': DateTime.now().toIso8601String(),
        },
      );
      ref.invalidate(plannerProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not add task.'));
    }
  }

  Future<void> _addGoalDialog() async {
    final titleCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add goal'),
        content: TextField(
          controller: titleCtrl,
          decoration: const InputDecoration(labelText: 'Goal title'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Save')),
        ],
      ),
    );
    if (ok != true || titleCtrl.text.trim().isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/planner/goals',
        data: {'title': titleCtrl.text.trim()},
      );
      ref.invalidate(plannerProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not add goal.'));
    }
  }

  Future<void> _deleteGoal(PlannerGoal goal) async {
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/planner/goals/${goal.id}');
      ref.invalidate(plannerProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not delete goal.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final asyncPlanner = ref.watch(plannerProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(plannerProvider);
        await ref.read(plannerProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          if (_error != null) ...[
            ErrorBanner(message: _error!),
            const SizedBox(height: 12),
          ],
          SurfaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  alignment: WrapAlignment.spaceBetween,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    Text('Adaptive week', style: Theme.of(context).textTheme.titleMedium),
                    const ModelPickerChip(),
                  ],
                ),
                const SizedBox(height: 10),
                FilledButton.icon(
                  onPressed: _rebuilding ? null : _rebuildWeek,
                  icon: const Icon(LucideIcons.sparkles, size: 16),
                  label: Text(_rebuilding ? 'Rebuilding...' : 'Rebuild my week'),
                ),
                const SizedBox(height: 8),
                const AiDataNotice(compact: true),
              ],
            ),
          ),
          const SizedBox(height: 12),
          asyncPlanner.when(
            loading: () => const Column(
              children: [
                SkeletonBox(height: 64),
                SizedBox(height: 8),
                SkeletonBox(height: 64),
              ],
            ),
            error: (_, _) => ErrorBanner(
              message: 'Could not load study planner.',
              onRetry: () => ref.invalidate(plannerProvider),
            ),
            data: (planner) => Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(child: Text('Goals', style: Theme.of(context).textTheme.titleMedium)),
                    TextButton.icon(
                      onPressed: _addGoalDialog,
                      icon: const Icon(LucideIcons.plus, size: 15),
                      label: const Text('Goal'),
                    ),
                  ],
                ),
                if (planner.goals.isEmpty)
                  Text('No goals yet.', style: Theme.of(context).textTheme.bodyMedium)
                else
                  ...planner.goals.map(
                    (g) => Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: SurfaceCard(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        child: Row(
                          children: [
                            Icon(LucideIcons.target, size: 16, color: t.brand),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(g.title, style: Theme.of(context).textTheme.bodyLarge),
                            ),
                            IconButton(
                              tooltip: 'Delete goal',
                              onPressed: () => _deleteGoal(g),
                              icon: Icon(LucideIcons.trash2, size: 16, color: t.textMuted),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: Text('Tasks', style: Theme.of(context).textTheme.titleMedium)),
                    TextButton.icon(
                      onPressed: _addTaskDialog,
                      icon: const Icon(LucideIcons.plus, size: 15),
                      label: const Text('Task'),
                    ),
                  ],
                ),
                if (planner.tasks.isEmpty)
                  const EmptyStateView(
                    icon: LucideIcons.calendarDays,
                    title: 'No tasks yet',
                    message: 'Tap "Rebuild my week" or add a task manually.',
                  )
                else
                  ...planner.tasks.map((task) {
                    final dateStr = task.scheduledFor != null
                        ? DateFormat('MMM d').format(task.scheduledFor!.toLocal())
                        : 'Unscheduled';
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: SurfaceCard(
                        padding: const EdgeInsets.fromLTRB(6, 8, 8, 8),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Checkbox(
                              value: task.completed,
                              onChanged: (_) => _toggleTask(task),
                            ),
                            Expanded(
                              child: Padding(
                                padding: const EdgeInsets.only(top: 10),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      task.title,
                                      style: Theme.of(context).textTheme.titleSmall?.copyWith(
                                            decoration: task.completed ? TextDecoration.lineThrough : null,
                                            color: task.completed ? t.textMuted : t.textPrimary,
                                          ),
                                    ),
                                    const SizedBox(height: 4),
                                    Wrap(
                                      spacing: 6,
                                      runSpacing: 4,
                                      children: [
                                        SoftBadge(label: dateStr),
                                        SoftBadge(label: '${task.durationMinutes}m'),
                                        if (task.autoScheduled)
                                          const SoftBadge(label: 'Auto'),
                                      ],
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            IconButton(
                              tooltip: 'Move date',
                              onPressed: () => _rescheduleTask(task),
                              icon: Icon(LucideIcons.calendar, size: 16, color: t.textMuted),
                            ),
                            IconButton(
                              tooltip: 'Delete task',
                              onPressed: () => _deleteTask(task),
                              icon: Icon(LucideIcons.trash2, size: 16, color: t.textMuted),
                            ),
                          ],
                        ),
                      ),
                    );
                  }),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

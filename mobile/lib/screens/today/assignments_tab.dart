import 'dart:io';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../models/today_models.dart';
import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../state/today_providers.dart';
import '../../theme/app_theme.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/ai_data_notice.dart';
import '../../widgets/model_picker.dart';
import '../../widgets/primitives.dart';

class AssignmentsTab extends ConsumerStatefulWidget {
  const AssignmentsTab({super.key});

  @override
  ConsumerState<AssignmentsTab> createState() => _AssignmentsTabState();
}

class _AssignmentsTabState extends ConsumerState<AssignmentsTab> {
  final _briefCtrl = TextEditingController();
  String _type = 'worksheet';
  String _difficulty = 'Medium';
  bool _generating = false;
  bool _suggesting = false;
  String? _error;

  @override
  void dispose() {
    _briefCtrl.dispose();
    super.dispose();
  }

  Future<void> _suggestTopic() async {
    setState(() {
      _suggesting = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>(
            '/assignments/suggest-topic',
          );
      final topic = res.data?['topic']?.toString() ?? '';
      if (topic.isNotEmpty) {
        _briefCtrl.text = topic;
      }
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not suggest a topic.'));
    } finally {
      if (mounted) setState(() => _suggesting = false);
    }
  }

  Future<void> _generate() async {
    final brief = _briefCtrl.text.trim();
    if (brief.length < 4) {
      setState(() => _error = 'Describe what the assignment should cover.');
      return;
    }
    setState(() {
      _generating = true;
      _error = null;
    });
    try {
      final user = ref.read(authStateProvider).user;
      final subject = (user != null && user.subjects.isNotEmpty) ? user.subjects.first : 'General';
      await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/assignments/generate',
        data: {
          'brief': brief,
          'type': _type,
          'subject': subject,
          'difficulty': _difficulty,
        },
      );
      _briefCtrl.clear();
      ref.invalidate(assignmentsProvider);
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not generate assignment.'));
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _exportMarkdown(AssignmentItem item) async {
    try {
      final dir = await getTemporaryDirectory();
      final slug = item.title
          .toLowerCase()
          .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
          .replaceAll(RegExp(r'^-|-$'), '');
      final file = File('${dir.path}/${slug.isEmpty ? "assignment" : slug}.md');
      await file.writeAsString(
        '# ${item.title}\n\n${item.content}',
      );
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(file.path, mimeType: 'text/markdown')],
          title: item.title,
        ),
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = 'Could not export Markdown file.');
    }
  }

  Future<void> _delete(AssignmentItem item) async {
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/assignments/${item.id}');
      ref.invalidate(assignmentsProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not delete assignment.'));
    }
  }

  void _openDetail(AssignmentItem item) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => _AssignmentDetailSheet(
        item: item,
        onExport: () => _exportMarkdown(item),
        onSubmitted: () => ref.invalidate(assignmentsProvider),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final asyncItems = ref.watch(assignmentsProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(assignmentsProvider);
        await ref.read(assignmentsProvider.future);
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
                    Text('New assignment brief', style: Theme.of(context).textTheme.titleMedium),
                    const ModelPickerChip(),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _briefCtrl,
                  maxLines: 2,
                  decoration: InputDecoration(
                    labelText: 'What should it cover?',
                    hintText: 'e.g. Recursion & backtracking problems',
                    suffixIcon: IconButton(
                      tooltip: 'Suggest topic',
                      onPressed: _suggesting ? null : _suggestTopic,
                      icon: Icon(
                        _suggesting ? LucideIcons.loader : LucideIcons.lightbulb,
                        size: 18,
                      ),
                    ),
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: ['worksheet', 'lab', 'essay', 'case-study'].map((tp) {
                    return ChoiceChip(
                      label: Text(tp),
                      selected: _type == tp,
                      onSelected: (_) => setState(() => _type = tp),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: ['Easy', 'Medium', 'Hard'].map((d) {
                    return ChoiceChip(
                      label: Text(d),
                      selected: _difficulty == d,
                      onSelected: (_) => setState(() => _difficulty = d),
                    );
                  }).toList(),
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  onPressed: _generating ? null : _generate,
                  icon: const Icon(LucideIcons.sparkles, size: 16),
                  label: Text(_generating ? 'Generating...' : 'Generate assignment'),
                ),
                const SizedBox(height: 8),
                const AiDataNotice(compact: true),
              ],
            ),
          ),
          const SizedBox(height: 12),
          asyncItems.when(
            loading: () => const Column(
              children: [SkeletonBox(height: 78), SizedBox(height: 8), SkeletonBox(height: 78)],
            ),
            error: (_, _) => ErrorBanner(
              message: 'Could not load assignments.',
              onRetry: () => ref.invalidate(assignmentsProvider),
            ),
            data: (data) {
              if (data.items.isEmpty) {
                return const EmptyStateView(
                  icon: LucideIcons.fileText,
                  title: 'No assignments yet',
                  message: 'Generate a brief above and export it as Markdown (.md).',
                );
              }
              return Column(
                children: data.items.map((item) {
                  final due = item.dueDate != null
                      ? DateFormat('MMM d').format(item.dueDate!.toLocal())
                      : null;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: SurfaceCard(
                      onTap: () => _openDetail(item),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: Text(item.title, style: Theme.of(context).textTheme.titleSmall),
                              ),
                              IconButton(
                                tooltip: 'Export .md',
                                onPressed: () => _exportMarkdown(item),
                                icon: Icon(LucideIcons.download, size: 17, color: t.brand),
                              ),
                              IconButton(
                                tooltip: 'Delete',
                                onPressed: () => _delete(item),
                                icon: Icon(LucideIcons.trash2, size: 17, color: t.textMuted),
                              ),
                            ],
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              SoftBadge(label: item.type),
                              SoftBadge(label: item.difficulty),
                              if (due != null) SoftBadge(label: 'Due $due'),
                              if (item.score != null)
                                SoftBadge(
                                  label: '${item.score}/100',
                                  backgroundColor: t.successSoft,
                                  foregroundColor: t.success,
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ),
    );
  }
}

class _AssignmentDetailSheet extends ConsumerStatefulWidget {
  const _AssignmentDetailSheet({
    required this.item,
    required this.onExport,
    required this.onSubmitted,
  });

  final AssignmentItem item;
  final VoidCallback onExport;
  final VoidCallback onSubmitted;

  @override
  ConsumerState<_AssignmentDetailSheet> createState() => _AssignmentDetailSheetState();
}

class _AssignmentDetailSheetState extends ConsumerState<_AssignmentDetailSheet> {
  final _submissionCtrl = TextEditingController();
  bool _submitting = false;
  String? _error;
  AssignmentItem? _updated;

  @override
  void dispose() {
    _submissionCtrl.dispose();
    super.dispose();
  }

  Future<void> _submitForGrading() async {
    final text = _submissionCtrl.text.trim();
    if (text.length < 20) {
      setState(() => _error = 'Enter at least 20 characters for grading.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/assignments/${widget.item.id}/submit',
        data: {'text': text},
      );
      final raw = res.data?['assignment'];
      if (raw is Map<String, dynamic>) {
        setState(() => _updated = AssignmentItem.fromJson(raw));
      }
      widget.onSubmitted();
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not grade submission.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final item = _updated ?? widget.item;

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      minChildSize: 0.5,
      maxChildSize: 0.95,
      builder: (context, controller) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(item.title, style: Theme.of(context).textTheme.titleLarge),
                  ),
                  IconButton(
                    tooltip: 'Export .md',
                    onPressed: widget.onExport,
                    icon: Icon(LucideIcons.share2, size: 19, color: t.brand),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Expanded(
                child: ListView(
                  controller: controller,
                  children: [
                    SurfaceCard(
                      color: t.background,
                      child: SelectableText(
                        item.content,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(height: 1.55),
                      ),
                    ),
                    const SizedBox(height: 14),
                    if (item.score != null) ...[
                      SurfaceCard(
                        color: t.successSoft,
                        borderColor: t.success.withValues(alpha: 0.28),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Score: ${item.score}/100',
                              style: AppTheme.mono(context, fontSize: 18, fontWeight: FontWeight.w700, color: t.success),
                            ),
                            if (item.feedback.isNotEmpty) ...[
                              const SizedBox(height: 6),
                              Text(item.feedback, style: Theme.of(context).textTheme.bodyMedium),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                    ],
                    if (_error != null) ...[
                      ErrorBanner(message: _error!),
                      const SizedBox(height: 10),
                    ],
                    Text('Submit answer for AI grading', style: Theme.of(context).textTheme.titleSmall),
                    const SizedBox(height: 8),
                    TextField(
                      controller: _submissionCtrl,
                      maxLines: 5,
                      decoration: const InputDecoration(
                        hintText: 'Paste or write your solution here...',
                      ),
                    ),
                    const SizedBox(height: 10),
                    FilledButton(
                      onPressed: _submitting ? null : _submitForGrading,
                      child: Text(_submitting ? 'Grading...' : 'Submit & grade'),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      },
    );
  }
}

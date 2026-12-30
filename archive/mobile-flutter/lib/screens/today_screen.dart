import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../services/offline_cache.dart';
import '../state/auth_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class TodayScreen extends StatefulWidget {
  const TodayScreen({super.key});

  @override
  State<TodayScreen> createState() => _TodayScreenState();
}

class _TodayScreenState extends State<TodayScreen> {
  List<TaskItem> _tasks = [];
  int _unreadCount = 0;
  bool _loading = true;
  bool _isOfflineFallback = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();
    try {
      final results = await Future.wait([
        api.getPlannerTasks(),
        api.getNotifications().catchError(
              (_) => (items: <NotificationItem>[], unreadCount: 0),
            ),
      ]);
      final tasks = results[0] as List<TaskItem>;
      final notif =
          results[1] as ({List<NotificationItem> items, int unreadCount});
      await cache.saveTasks(tasks);
      if (!mounted) return;
      setState(() {
        _tasks = tasks;
        _unreadCount = notif.unreadCount;
        _isOfflineFallback = false;
        _error = null;
        _loading = false;
      });
    } on ApiException catch (e) {
      final cached = cache.readTasks();
      if (!mounted) return;
      setState(() {
        _tasks = cached;
        _isOfflineFallback = e.isNetworkError && cached.isNotEmpty;
        _error = cached.isEmpty ? e.message : null;
        _loading = false;
      });
    }
  }

  Future<void> _toggleTask(TaskItem task) async {
    final auth = context.read<AuthState>();
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();
    final nextVal = !task.completed;

    setState(() {
      _tasks = _tasks
          .map((t) => t.id == task.id ? t.copyWith(completed: nextVal) : t)
          .toList();
    });
    try {
      final updated = await api.toggleTask(task.id, nextVal);
      if (!mounted) return;
      setState(() {
        _tasks = _tasks.map((t) => t.id == updated.id ? updated : t).toList();
      });
      await cache.saveTasks(_tasks);
      if (nextVal) auth.refreshMe();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _tasks = _tasks
            .map((t) => t.id == task.id ? task.copyWith(completed: !nextVal) : t)
            .toList();
      });
      if (e.isDemoRestricted) {
        showDemoSnack(context, 'updating tasks');
      } else {
        showErrorSnack(context, e.message);
      }
    }
  }

  Future<void> _showAddTaskSheet() async {
    final titleCtrl = TextEditingController();
    final subjectCtrl = TextEditingController(
      text: context.read<AuthState>().user?.subjects.firstOrNull ?? 'General',
    );
    int duration = 45;
    bool saving = false;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetCtx) {
        return StatefulBuilder(
          builder: (ctx, setSheetState) {
            return Padding(
              padding: EdgeInsets.fromLTRB(
                20,
                16,
                20,
                MediaQuery.of(ctx).viewInsets.bottom + 20,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 36,
                      height: 4,
                      decoration: BoxDecoration(
                        color: ctx.eduLineStrong,
                        borderRadius: BorderRadius.circular(99),
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    'Add task',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: ctx.eduText,
                    ),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: titleCtrl,
                    autofocus: true,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(
                      labelText: 'Task title',
                      hintText: 'e.g. Revise Binary Search Trees',
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: subjectCtrl,
                    textInputAction: TextInputAction.done,
                    decoration: const InputDecoration(
                      labelText: 'Subject',
                      hintText: 'e.g. Algorithms',
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    children: [25, 45, 60, 90].map((mins) {
                      return ChoiceChip(
                        label: Text('$mins min'),
                        selected: duration == mins,
                        onSelected: (_) =>
                            setSheetState(() => duration = mins),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed: saving
                        ? null
                        : () async {
                            final title = titleCtrl.text.trim();
                            if (title.isEmpty) return;
                            setSheetState(() => saving = true);
                            try {
                              final api = context.read<ApiClient>();
                              final cache = context.read<OfflineCache>();
                              final created = await api.createTask(
                                title: title,
                                subject: subjectCtrl.text.trim(),
                                durationMinutes: duration,
                              );
                              if (!mounted || !sheetCtx.mounted) return;
                              setState(() => _tasks = [created, ..._tasks]);
                              await cache.saveTasks(_tasks);
                              if (sheetCtx.mounted) Navigator.pop(sheetCtx);
                            } on ApiException catch (e) {
                              setSheetState(() => saving = false);
                              if (!mounted) return;
                              if (e.isDemoRestricted) {
                                showDemoSnack(context, 'adding tasks');
                              } else {
                                showErrorSnack(context, e.message);
                              }
                            }
                          },
                    child: saving
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Text('Add to Today'),
                  ),
                ],
              ),
            );
          },
        );
      },
    );

    titleCtrl.dispose();
    subjectCtrl.dispose();
  }

  Future<void> _openNotificationsSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _NotificationsSheet(
        onUnreadChanged: (count) {
          if (mounted) setState(() => _unreadCount = count);
        },
      ),
    );
  }

  String _greeting() {
    final hour = DateTime.now().hour;
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  }

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthState>().user;
    final firstName = (user?.name ?? 'Student').split(' ').first;
    final pendingCount = _tasks.where((t) => !t.completed).length;
    final doneCount = _tasks.where((t) => t.completed).length;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Today'),
        actions: [
          IconButton(
            tooltip: 'Notifications',
            onPressed: _openNotificationsSheet,
            icon: Stack(
              clipBehavior: Clip.none,
              children: [
                const Icon(Icons.notifications_outlined),
                if (_unreadCount > 0)
                  Positioned(
                    right: -2,
                    top: -2,
                    child: Container(
                      padding: const EdgeInsets.all(3),
                      decoration: BoxDecoration(
                        color: context.eduBrand,
                        shape: BoxShape.circle,
                      ),
                      constraints:
                          const BoxConstraints(minWidth: 16, minHeight: 16),
                      child: Text(
                        _unreadCount > 9 ? '9+' : '$_unreadCount',
                        textAlign: TextAlign.center,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 9.5,
                          fontWeight: FontWeight.w700,
                          fontFeatures: AppTheme.tabularNums,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 6),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _showAddTaskSheet,
        backgroundColor: context.eduBrand,
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add_rounded),
        label: const Text('Add task'),
      ),
      body: RefreshIndicator(
        onRefresh: _loadData,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
          children: [
            // Spotlight Navy Hero Card
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: context.eduNavy,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(
                  color: context.isDark
                      ? EduColors.darkBrandBorder
                      : EduColors.lightNavy2,
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    '${_greeting()}, $firstName',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 20,
                      fontWeight: FontWeight.w700,
                      letterSpacing: -0.3,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    pendingCount == 0
                        ? 'All caught up for now. Add a study block when ready.'
                        : '$pendingCount task${pendingCount == 1 ? '' : 's'} remaining · $doneCount completed',
                    style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.78),
                      fontSize: 13.5,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      _HeroStatPill(
                        icon: Icons.local_fire_department_rounded,
                        label: '${user?.streak ?? 0} day streak',
                      ),
                      const SizedBox(width: 10),
                      _HeroStatPill(
                        icon: Icons.schedule_rounded,
                        label: '${user?.dailyTargetMinutes ?? 60}m goal',
                      ),
                    ],
                  ),
                ],
              ),
            ),
            if (_isOfflineFallback) ...[
              const SizedBox(height: 12),
              const EduNoticeBanner(
                icon: Icons.cloud_off_rounded,
                message: 'Offline mode — showing your last synced tasks.',
                tone: EduNoticeTone.warning,
              ),
            ],
            if (user?.isDemo == true) ...[
              const SizedBox(height: 12),
              const EduNoticeBanner(
                icon: Icons.info_outline_rounded,
                message:
                    'You are exploring a temporary Demo session. Create an account to keep your progress.',
              ),
            ],
            const SizedBox(height: 20),
            Row(
              children: [
                Text(
                  'Tasks',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: context.eduText,
                  ),
                ),
                const Spacer(),
                Text(
                  '$doneCount / ${_tasks.length}',
                  style: TextStyle(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w600,
                    color: context.eduMuted,
                    fontFeatures: AppTheme.tabularNums,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 10),
            if (_loading)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 40),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_error != null)
              EduEmptyState(
                icon: Icons.wifi_off_rounded,
                title: 'Could not load tasks',
                subtitle: _error!,
                actionLabel: 'Retry',
                onAction: () {
                  setState(() => _loading = true);
                  _loadData();
                },
              )
            else if (_tasks.isEmpty)
              EduEmptyState(
                icon: Icons.task_alt_rounded,
                title: 'No tasks yet',
                subtitle: 'Add a study task to keep your day structured.',
                actionLabel: 'Add task',
                onAction: _showAddTaskSheet,
              )
            else
              ..._tasks.map(
                (task) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: EduCard(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 8,
                    ),
                    onTap: () => _toggleTask(task),
                    child: Row(
                      children: [
                        Checkbox(
                          value: task.completed,
                          activeColor: context.eduBrand,
                          onChanged: (_) => _toggleTask(task),
                        ),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                task.title,
                                style: TextStyle(
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w600,
                                  color: task.completed
                                      ? context.eduMuted
                                      : context.eduText,
                                  decoration: task.completed
                                      ? TextDecoration.lineThrough
                                      : null,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${task.subject} · ${task.durationMinutes} min',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: context.eduMuted,
                                  fontFeatures: AppTheme.tabularNums,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _HeroStatPill extends StatelessWidget {
  const _HeroStatPill({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 15, color: Colors.white),
          const SizedBox(width: 5),
          Text(
            label,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              fontFeatures: AppTheme.tabularNums,
            ),
          ),
        ],
      ),
    );
  }
}

class _NotificationsSheet extends StatefulWidget {
  const _NotificationsSheet({required this.onUnreadChanged});

  final ValueChanged<int> onUnreadChanged;

  @override
  State<_NotificationsSheet> createState() => _NotificationsSheetState();
}

class _NotificationsSheetState extends State<_NotificationsSheet> {
  List<NotificationItem> _items = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await context.read<ApiClient>().getNotifications();
      if (!mounted) return;
      setState(() {
        _items = res.items;
        _error = null;
        _loading = false;
      });
      widget.onUnreadChanged(res.unreadCount);
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    }
  }

  Future<void> _markRead(NotificationItem item) async {
    if (item.read) return;
    try {
      await context.read<ApiClient>().markNotificationRead(item.id);
      if (!mounted) return;
      setState(() {
        _items = _items
            .map((n) => n.id == item.id ? n.copyWith(read: true) : n)
            .toList();
      });
      widget.onUnreadChanged(_items.where((n) => !n.read).length);
    } on ApiException catch (e) {
      if (mounted) showErrorSnack(context, e.message);
    }
  }

  Future<void> _markAllRead() async {
    try {
      await context.read<ApiClient>().markAllNotificationsRead();
      if (!mounted) return;
      setState(() {
        _items = _items.map((n) => n.copyWith(read: true)).toList();
      });
      widget.onUnreadChanged(0);
    } on ApiException catch (e) {
      if (mounted) showErrorSnack(context, e.message);
    }
  }

  Future<void> _dismiss(NotificationItem item) async {
    final auth = context.read<AuthState>();
    if (auth.isDemo) {
      showDemoSnack(context, 'dismissing notifications');
      return;
    }
    try {
      await context.read<ApiClient>().dismissNotification(item.id);
      if (!mounted) return;
      setState(() => _items.removeWhere((n) => n.id == item.id));
      widget.onUnreadChanged(_items.where((n) => !n.read).length);
    } on ApiException catch (e) {
      if (mounted) showErrorSnack(context, e.message);
    }
  }

  Future<void> _clearAll() async {
    final auth = context.read<AuthState>();
    if (auth.isDemo) {
      showDemoSnack(context, 'clearing notifications');
      return;
    }
    try {
      await context.read<ApiClient>().clearAllNotifications();
      if (!mounted) return;
      setState(() => _items = []);
      widget.onUnreadChanged(0);
    } on ApiException catch (e) {
      if (mounted) showErrorSnack(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) {
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.6,
      minChildSize: 0.35,
      maxChildSize: 0.9,
      builder: (ctx, scrollCtrl) {
        return Column(
          children: [
            const SizedBox(height: 10),
            Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(
                color: ctx.eduLineStrong,
                borderRadius: BorderRadius.circular(99),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 12, 8),
              child: Row(
                children: [
                  Text(
                    'Notifications',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: ctx.eduText,
                    ),
                  ),
                  const Spacer(),
                  if (_items.any((n) => !n.read))
                    TextButton(
                      onPressed: _markAllRead,
                      child: const Text('Mark all read'),
                    ),
                  if (_items.isNotEmpty)
                    TextButton(
                      onPressed: _clearAll,
                      child: Text(
                        'Clear all',
                        style: TextStyle(color: ctx.eduRed),
                      ),
                    ),
                ],
              ),
            ),
            const Divider(height: 1),
            Expanded(
              child: _loading
                  ? const Center(child: CircularProgressIndicator())
                  : _error != null
                      ? EduEmptyState(
                          icon: Icons.error_outline_rounded,
                          title: 'Could not load notifications',
                          subtitle: _error!,
                          actionLabel: 'Retry',
                          onAction: _load,
                        )
                      : _items.isEmpty
                          ? const EduEmptyState(
                              icon: Icons.notifications_none_rounded,
                              title: 'All clear',
                              subtitle: 'No notifications right now.',
                            )
                          : ListView.separated(
                              controller: scrollCtrl,
                              padding: const EdgeInsets.all(14),
                              itemCount: _items.length,
                              separatorBuilder: (_, _) =>
                                  const SizedBox(height: 8),
                              itemBuilder: (context, index) {
                                final item = _items[index];
                                return EduCard(
                                  padding: const EdgeInsets.all(12),
                                  color: item.read
                                      ? context.eduSurface
                                      : context.eduBrandSoft,
                                  onTap: () => _markRead(item),
                                  child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Padding(
                                        padding: const EdgeInsets.only(top: 4),
                                        child: Container(
                                          width: 8,
                                          height: 8,
                                          decoration: BoxDecoration(
                                            shape: BoxShape.circle,
                                            color: item.read
                                                ? Colors.transparent
                                                : context.eduBrand,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Text(
                                              item.title,
                                              style: TextStyle(
                                                fontSize: 14,
                                                fontWeight: item.read
                                                    ? FontWeight.w500
                                                    : FontWeight.w700,
                                                color: context.eduText,
                                              ),
                                            ),
                                            if (item.body.isNotEmpty) ...[
                                              const SizedBox(height: 2),
                                              Text(
                                                item.body,
                                                style: TextStyle(
                                                  fontSize: 12.5,
                                                  color: context.eduText2,
                                                ),
                                              ),
                                            ],
                                          ],
                                        ),
                                      ),
                                      IconButton(
                                        tooltip: 'Dismiss',
                                        onPressed: () => _dismiss(item),
                                        icon: Icon(
                                          Icons.close_rounded,
                                          size: 18,
                                          color: context.eduMuted,
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                              },
                            ),
            ),
          ],
        );
      },
    );
  }
}

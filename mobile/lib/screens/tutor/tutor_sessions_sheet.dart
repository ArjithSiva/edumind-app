import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../models/tutor_models.dart';
import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/primitives.dart';

class TutorSessionsSheet extends ConsumerStatefulWidget {
  const TutorSessionsSheet({
    super.key,
    required this.activeSessionId,
    required this.onSelect,
    required this.onNewChat,
  });

  final String? activeSessionId;
  final void Function(String sessionId) onSelect;
  final VoidCallback onNewChat;

  @override
  ConsumerState<TutorSessionsSheet> createState() => _TutorSessionsSheetState();
}

class _TutorSessionsSheetState extends ConsumerState<TutorSessionsSheet> {
  List<TutorSession> _sessions = const [];
  bool _loading = true;
  bool _fromCache = false;
  String? _error;
  String _query = '';

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final user = ref.read(authStateProvider).user;
    final cache = ref.read(offlineCacheProvider);
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/tutor/sessions');
      final data = res.data ?? const {};
      if (user != null && !user.isDemo) {
        await cache.saveJson('tutor_sessions', data);
      }
      final raw = data['sessions'];
      if (!mounted) return;
      setState(() {
        _sessions = raw is List
            ? raw.whereType<Map<String, dynamic>>().map(TutorSession.fromJson).toList()
            : const [];
        _fromCache = false;
        _loading = false;
      });
    } catch (e) {
      final cached = await cache.readJson('tutor_sessions');
      if (!mounted) return;
      if (cached != null && cached['sessions'] is List) {
        setState(() {
          _sessions = (cached['sessions'] as List)
              .whereType<Map<String, dynamic>>()
              .map(TutorSession.fromJson)
              .toList();
          _fromCache = true;
          _loading = false;
        });
      } else {
        setState(() {
          _error = extractApiError(e, 'Could not load saved chats.');
          _loading = false;
        });
      }
    }
  }

  Future<void> _togglePin(TutorSession s) async {
    try {
      await ref.read(apiClientProvider).dio.patch<void>(
        '/tutor/sessions/${s.sessionId}/meta',
        data: {'pinned': !s.pinned},
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not update pin.'));
    }
  }

  Future<void> _rename(TutorSession s) async {
    final ctrl = TextEditingController(text: s.title);
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Rename chat'),
        content: TextField(
          controller: ctrl,
          decoration: const InputDecoration(labelText: 'Title'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Save')),
        ],
      ),
    );
    if (ok != true || ctrl.text.trim().isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.patch<void>(
        '/tutor/sessions/${s.sessionId}/meta',
        data: {'title': ctrl.text.trim()},
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not rename chat.'));
    }
  }

  Future<void> _delete(TutorSession s) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Delete chat?'),
        content: Text('Delete "${s.title}" permanently?'),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Delete')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/tutor/sessions/${s.sessionId}');
      if (widget.activeSessionId == s.sessionId) {
        widget.onNewChat();
      }
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not delete chat.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final filtered = _query.isEmpty
        ? _sessions
        : _sessions.where((s) => s.title.toLowerCase().contains(_query)).toList();

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.72,
      minChildSize: 0.45,
      maxChildSize: 0.92,
      builder: (context, scrollController) {
        return Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(child: Text('Saved chats', style: Theme.of(context).textTheme.titleLarge)),
                  if (_fromCache) ...[
                    const SoftBadge(label: 'Cached', icon: LucideIcons.wifiOff),
                    const SizedBox(width: 8),
                  ],
                  FilledButton.icon(
                    onPressed: () {
                      Navigator.of(context).pop();
                      widget.onNewChat();
                    },
                    icon: const Icon(LucideIcons.plus, size: 15),
                    label: const Text('New'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 38),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                onChanged: (v) => setState(() => _query = v.trim().toLowerCase()),
                decoration: const InputDecoration(
                  hintText: 'Search chats...',
                  prefixIcon: Icon(LucideIcons.search, size: 17),
                ),
              ),
              const SizedBox(height: 12),
              if (_error != null) ...[
                ErrorBanner(message: _error!, onRetry: _load),
                const SizedBox(height: 10),
              ],
              Expanded(
                child: _loading
                    ? ListView(
                        controller: scrollController,
                        children: const [
                          SkeletonBox(height: 58),
                          SizedBox(height: 8),
                          SkeletonBox(height: 58),
                        ],
                      )
                    : filtered.isEmpty
                        ? const EmptyStateView(
                            icon: LucideIcons.messageSquare,
                            title: 'No saved chats',
                            message: 'Start a conversation with AI Tutor to save history.',
                          )
                        : ListView.separated(
                            controller: scrollController,
                            itemCount: filtered.length,
                            separatorBuilder: (_, _) => const SizedBox(height: 8),
                            itemBuilder: (context, index) {
                              final s = filtered[index];
                              final active = s.sessionId == widget.activeSessionId;
                              return SurfaceCard(
                                color: active ? t.brandSoft : t.surface,
                                borderColor: active ? t.brand : t.border,
                                padding: const EdgeInsets.fromLTRB(12, 8, 4, 8),
                                onTap: () {
                                  Navigator.of(context).pop();
                                  widget.onSelect(s.sessionId);
                                },
                                child: Row(
                                  children: [
                                    if (s.pinned) ...[
                                      Icon(LucideIcons.pin, size: 14, color: t.brand),
                                      const SizedBox(width: 6),
                                    ],
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            s.title,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: Theme.of(context).textTheme.titleSmall,
                                          ),
                                          Text(
                                            '${s.count} messages',
                                            style: Theme.of(context).textTheme.bodySmall,
                                          ),
                                        ],
                                      ),
                                    ),
                                    IconButton(
                                      tooltip: s.pinned ? 'Unpin' : 'Pin',
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () => _togglePin(s),
                                      icon: Icon(
                                        s.pinned ? LucideIcons.pinOff : LucideIcons.pin,
                                        size: 16,
                                        color: s.pinned ? t.brand : t.textMuted,
                                      ),
                                    ),
                                    IconButton(
                                      tooltip: 'Rename',
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () => _rename(s),
                                      icon: Icon(LucideIcons.pencil, size: 16, color: t.textMuted),
                                    ),
                                    IconButton(
                                      tooltip: 'Delete',
                                      visualDensity: VisualDensity.compact,
                                      onPressed: () => _delete(s),
                                      icon: Icon(LucideIcons.trash2, size: 16, color: t.textMuted),
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
              ),
            ],
          ),
        );
      },
    );
  }
}

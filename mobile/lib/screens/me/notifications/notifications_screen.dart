import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../../state/auth_state.dart';
import '../../../state/providers.dart';
import '../../../theme/app_tokens.dart';
import '../../../widgets/primitives.dart';

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _items = const [];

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
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/notifications');
      final raw = res.data?['items'];
      if (!mounted) return;
      setState(() {
        _items = raw is List ? raw.whereType<Map<String, dynamic>>().toList() : const [];
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = extractApiError(e, 'Could not load notifications.');
        _loading = false;
      });
    }
  }

  Future<void> _markAllRead() async {
    try {
      await ref.read(apiClientProvider).dio.post<void>('/notifications/read-all');
      await _load();
    } catch (_) {}
  }

  Future<void> _openItem(Map<String, dynamic> item) async {
    final id = (item['_id'] ?? item['id'] ?? '').toString();
    if (id.isNotEmpty && item['read'] != true) {
      try {
        await ref.read(apiClientProvider).dio.post<void>('/notifications/$id/read');
      } catch (_) {}
    }
    if (!mounted) return;
    final link = (item['link'] ?? item['url'] ?? '').toString();
    if (link.contains('friends')) {
      context.push('/me/friends');
    } else if (link.contains('groups')) {
      context.push('/me/groups');
    } else if (link.contains('planner')) {
      context.go('/today');
    } else {
      await _load();
    }
  }

  Future<void> _dismiss(String id) async {
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/notifications/$id');
      await _load();
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          TextButton(onPressed: _markAllRead, child: const Text('Mark all')),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(16),
                child: Column(children: [SkeletonBox(height: 68), SizedBox(height: 8), SkeletonBox(height: 68)]),
              )
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (_error != null) ...[ErrorBanner(message: _error!, onRetry: _load), const SizedBox(height: 10)],
                    if (_items.isEmpty)
                      const EmptyStateView(
                        icon: LucideIcons.bell,
                        title: 'All caught up',
                        message: 'Friend requests, nudges, group replies, and due tasks appear here.',
                      )
                    else
                      ..._items.map((item) {
                        final id = (item['_id'] ?? item['id'] ?? '').toString();
                        final unread = item['read'] != true;
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 8),
                          child: SurfaceCard(
                            color: unread ? t.brandSoft : t.surface,
                            borderColor: unread ? t.brand.withValues(alpha: 0.35) : t.border,
                            onTap: () => _openItem(item),
                            padding: const EdgeInsets.fromLTRB(14, 10, 6, 10),
                            child: Row(
                              children: [
                                Icon(LucideIcons.bell, size: 17, color: unread ? t.brand : t.textMuted),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        (item['title'] ?? 'Update').toString(),
                                        style: Theme.of(context).textTheme.titleSmall,
                                      ),
                                      if ((item['body'] ?? '').toString().isNotEmpty)
                                        Text(
                                          item['body'].toString(),
                                          style: Theme.of(context).textTheme.bodySmall,
                                        ),
                                    ],
                                  ),
                                ),
                                IconButton(
                                  tooltip: 'Dismiss',
                                  onPressed: () => _dismiss(id),
                                  icon: Icon(LucideIcons.x, size: 16, color: t.textMuted),
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                  ],
                ),
              ),
      ),
    );
  }
}

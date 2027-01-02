import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../../state/auth_state.dart';
import '../../../state/providers.dart';
import '../../../theme/app_theme.dart';
import '../../../theme/app_tokens.dart';
import '../../../widgets/primitives.dart';

class GroupsScreen extends ConsumerStatefulWidget {
  const GroupsScreen({super.key});

  @override
  ConsumerState<GroupsScreen> createState() => _GroupsScreenState();
}

class _GroupsScreenState extends ConsumerState<GroupsScreen> {
  final _joinCtrl = TextEditingController();
  bool _loading = true;
  bool _looking = false;
  String? _error;
  List<Map<String, dynamic>> _groups = const [];
  List<Map<String, dynamic>> _matches = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _joinCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final epoch = ref.read(sessionEpochProvider);
    final user = ref.read(authStateProvider).user;
    final cache = ref.read(offlineCacheProvider);
    final client = ref.read(apiClientProvider);
    try {
      final res = await client.dio.get<Map<String, dynamic>>('/groups');
      final data = res.data ?? const {};
      if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
        await cache.saveJson('me_groups', data);
      }
      final profile = (data['profile'] as Map<String, dynamic>?) ?? const {};
      List<Map<String, dynamic>> matches = const [];
      if (profile['lookingForGroup'] == true) {
        try {
          final mRes = await client.dio.get<Map<String, dynamic>>('/groups/matches');
          matches = ((mRes.data?['matches'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
        } catch (_) {}
      }
      if (!mounted) return;
      setState(() {
        _groups = ((data['groups'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
        _looking = profile['lookingForGroup'] == true;
        _matches = matches;
        _loading = false;
      });
    } catch (e) {
      final cached = await cache.readJson('me_groups');
      if (!mounted) return;
      if (cached != null) {
        setState(() {
          _groups = ((cached['groups'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
          _loading = false;
        });
      } else {
        setState(() {
          _error = extractApiError(e, 'Could not load study groups.');
          _loading = false;
        });
      }
    }
  }

  Future<void> _joinByCode() async {
    final code = _joinCtrl.text.trim();
    if (code.isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.post<void>('/groups/join', data: {'inviteCode': code});
      _joinCtrl.clear();
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not join group.'));
    }
  }

  Future<void> _createGroup() async {
    final nameCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Create study group'),
        content: TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Group name')),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Create')),
        ],
      ),
    );
    if (ok != true || nameCtrl.text.trim().isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/groups',
        data: {'name': nameCtrl.text.trim(), 'subjectIds': const ['general']},
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not create group.'));
    }
  }

  Future<void> _toggleMatching(bool value) async {
    try {
      await ref.read(apiClientProvider).dio.put<void>(
        '/groups/profile',
        data: {'lookingForGroup': value},
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not update matching opt-in.'));
    }
  }

  void _openBoard(Map<String, dynamic> group) {
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => _GroupBoardScreen(group: group, onChanged: _load),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final isDemo = ref.watch(authStateProvider).user?.isDemo ?? false;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Study Groups'),
        actions: [
          IconButton(
            tooltip: 'Create group',
            onPressed: isDemo ? null : _createGroup,
            icon: const Icon(LucideIcons.plus, size: 20),
          ),
        ],
      ),
      body: SafeArea(
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(16),
                child: Column(children: [SkeletonBox(height: 80), SizedBox(height: 10), SkeletonBox(height: 80)]),
              )
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (isDemo) ...[
                      const SoftBadge(label: 'Demo account: groups are read-only', icon: LucideIcons.info),
                      const SizedBox(height: 10),
                    ],
                    if (_error != null) ...[ErrorBanner(message: _error!, onRetry: _load), const SizedBox(height: 10)],
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: _joinCtrl,
                            enabled: !isDemo,
                            decoration: const InputDecoration(hintText: 'Invite code (e.g. GRP-...)'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        FilledButton(onPressed: isDemo ? null : _joinByCode, child: const Text('Join')),
                      ],
                    ),
                    const SizedBox(height: 14),
                    if (_groups.isEmpty)
                      const EmptyStateView(
                        icon: LucideIcons.users,
                        title: 'No study groups yet',
                        message: 'Create a group or join with an invite code.',
                      )
                    else
                      ..._groups.map((g) {
                        final code = (g['inviteCode'] ?? '').toString();
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: SurfaceCard(
                            onTap: () => _openBoard(g),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text((g['name'] ?? 'Group').toString(), style: Theme.of(context).textTheme.titleSmall),
                                      const SizedBox(height: 2),
                                      Text(code, style: AppTheme.mono(context, fontSize: 12, color: t.brand)),
                                    ],
                                  ),
                                ),
                                IconButton(
                                  tooltip: 'Copy code',
                                  onPressed: () {
                                    Clipboard.setData(ClipboardData(text: code));
                                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Code copied')));
                                  },
                                  icon: const Icon(LucideIcons.copy, size: 17),
                                ),
                                IconButton(
                                  tooltip: 'Share code',
                                  onPressed: () => SharePlus.instance.share(
                                    ShareParams(text: 'Join my EduMind study group with code: $code'),
                                  ),
                                  icon: Icon(LucideIcons.share2, size: 17, color: t.brand),
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                    const SizedBox(height: 14),
                    SurfaceCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SwitchListTile(
                            contentPadding: EdgeInsets.zero,
                            title: const Text('Study partner matching'),
                            subtitle: const Text('Opt in to see learners with overlapping subjects.'),
                            value: _looking,
                            onChanged: isDemo ? null : _toggleMatching,
                          ),
                          if (_matches.isNotEmpty) ...[
                            const Divider(),
                            const SizedBox(height: 8),
                            ..._matches.map((m) => Padding(
                                  padding: const EdgeInsets.only(bottom: 6),
                                  child: Row(
                                    children: [
                                      Expanded(child: Text((m['username'] ?? 'Partner').toString())),
                                      SoftBadge(label: '${((m['score'] as num?) ?? 0).round()}% match'),
                                    ],
                                  ),
                                )),
                          ],
                        ],
                      ),
                    ),
                  ],
                ),
              ),
      ),
    );
  }
}

/// Async group board using ETag (`If-None-Match`) polling where `304` is a clean no-op.
class _GroupBoardScreen extends ConsumerStatefulWidget {
  const _GroupBoardScreen({required this.group, required this.onChanged});

  final Map<String, dynamic> group;
  final VoidCallback onChanged;

  @override
  ConsumerState<_GroupBoardScreen> createState() => _GroupBoardScreenState();
}

class _GroupBoardScreenState extends ConsumerState<_GroupBoardScreen>
    with WidgetsBindingObserver {
  final _postCtrl = TextEditingController();
  Timer? _pollTimer;
  String? _etag;
  List<Map<String, dynamic>> _posts = const [];
  String? _error;
  bool _loading = true;

  String get _groupId => (widget.group['_id'] ?? widget.group['id'] ?? '').toString();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _pollBoard();
    _startPolling();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _pollTimer?.cancel();
    _postCtrl.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _pollBoard();
      _startPolling();
    } else if (state == AppLifecycleState.paused || state == AppLifecycleState.inactive) {
      _pollTimer?.cancel();
    }
  }

  void _startPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 20), (_) => _pollBoard());
  }

  Future<void> _pollBoard() async {
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>(
        '/groups/$_groupId/board',
        options: Options(
          headers: {'If-None-Match': ?_etag},
          validateStatus: (s) => s != null && ((s >= 200 && s < 300) || s == 304),
        ),
      );
      if (res.statusCode == 304) return; // Clean no-op on unchanged board.
      final newTag = res.headers.value('etag');
      final rawPosts = res.data?['posts'];
      if (!mounted) return;
      setState(() {
        if (newTag != null && newTag.isNotEmpty) _etag = newTag;
        _posts = rawPosts is List
            ? rawPosts.whereType<Map<String, dynamic>>().toList()
            : const [];
        _loading = false;
        _error = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = extractApiError(e, 'Could not load board.');
        _loading = false;
      });
    }
  }

  Future<void> _createPost() async {
    final text = _postCtrl.text.trim();
    if (text.isEmpty) return;
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/groups/$_groupId/posts',
        data: {'body': text},
      );
      _postCtrl.clear();
      _etag = null;
      await _pollBoard();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not post update.'));
    }
  }

  Future<void> _leaveGroup() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Leave group?'),
        content: const Text('You can rejoin later with the invite code.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Leave')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(apiClientProvider).dio.post<void>('/groups/$_groupId/leave');
      widget.onChanged();
      if (mounted) Navigator.of(context).pop();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not leave group.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Scaffold(
      appBar: AppBar(
        title: Text((widget.group['name'] ?? 'Group Board').toString()),
        actions: [
          IconButton(
            tooltip: 'Leave group',
            onPressed: _leaveGroup,
            icon: Icon(LucideIcons.logOut, size: 19, color: t.textMuted),
          ),
        ],
      ),
      body: SafeArea(
        child: Column(
          children: [
            if (_error != null)
              Padding(
                padding: const EdgeInsets.all(12),
                child: ErrorBanner(message: _error!, onRetry: _pollBoard),
              ),
            Expanded(
              child: _loading
                  ? const Padding(
                      padding: EdgeInsets.all(16),
                      child: Column(children: [SkeletonBox(height: 70), SizedBox(height: 8), SkeletonBox(height: 70)]),
                    )
                  : _posts.isEmpty
                      ? const EmptyStateView(
                          icon: LucideIcons.messageSquare,
                          title: 'No posts yet',
                          message: 'Share a study update or question with your group.',
                        )
                      : ListView.separated(
                          padding: const EdgeInsets.all(16),
                          itemCount: _posts.length,
                          separatorBuilder: (_, _) => const SizedBox(height: 8),
                          itemBuilder: (context, index) {
                            final p = _posts[index];
                            return SurfaceCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text((p['username'] ?? 'Member').toString(), style: Theme.of(context).textTheme.labelMedium),
                                  const SizedBox(height: 4),
                                  Text((p['body'] ?? p['content'] ?? '').toString(), style: Theme.of(context).textTheme.bodyMedium),
                                ],
                              ),
                            );
                          },
                        ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 10),
              decoration: BoxDecoration(
                color: t.surface,
                border: Border(top: BorderSide(color: t.border)),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _postCtrl,
                      decoration: const InputDecoration(hintText: 'Post to group...'),
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(onPressed: _createPost, child: const Icon(LucideIcons.send, size: 17)),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

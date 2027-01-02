import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:share_plus/share_plus.dart';

import '../../../state/auth_state.dart';
import '../../../state/providers.dart';
import '../../../state/today_providers.dart';
import '../../../theme/app_theme.dart';
import '../../../theme/app_tokens.dart';
import '../../../widgets/primitives.dart';

class FriendsScreen extends ConsumerStatefulWidget {
  const FriendsScreen({super.key});

  @override
  ConsumerState<FriendsScreen> createState() => _FriendsScreenState();
}

class _FriendsScreenState extends ConsumerState<FriendsScreen> {
  final _addCtrl = TextEditingController();
  int _tab = 0;
  bool _loading = true;
  String? _error;
  String? _status;

  Map<String, dynamic> _friendsData = const {};
  Map<String, dynamic> _gamification = const {};
  List<Map<String, dynamic>> _leaderboard = const [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _addCtrl.dispose();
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
      final results = await Future.wait([
        client.dio.get<Map<String, dynamic>>('/friends'),
        client.dio.get<Map<String, dynamic>>('/gamification/me'),
        client.dio.get<Map<String, dynamic>>('/gamification/leaderboard'),
      ]);
      final f = results[0].data ?? const {};
      final g = results[1].data ?? const {};
      final lb = ((results[2].data?['entries'] ?? results[2].data?['leaderboard']) as List?)
              ?.whereType<Map<String, dynamic>>()
              .toList() ??
          const [];
      if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
        await cache.saveJson('me_friends', {'f': f, 'g': g});
      }
      if (!mounted) return;
      setState(() {
        _friendsData = f;
        _gamification = g;
        _leaderboard = lb;
        _loading = false;
      });
    } catch (e) {
      final cached = await cache.readJson('me_friends');
      if (!mounted) return;
      if (cached != null) {
        setState(() {
          _friendsData = (cached['f'] as Map<String, dynamic>?) ?? const {};
          _gamification = (cached['g'] as Map<String, dynamic>?) ?? const {};
          _loading = false;
        });
      } else {
        setState(() {
          _error = extractApiError(e, 'Could not load friends & XP.');
          _loading = false;
        });
      }
    }
  }

  Future<void> _sendRequest() async {
    final val = _addCtrl.text.trim();
    if (val.isEmpty) return;
    setState(() {
      _error = null;
      _status = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/friends/request',
        data: {'identifier': val},
      );
      _addCtrl.clear();
      setState(() => _status = 'Friend request sent.');
      await _load();
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not send request.'));
    }
  }

  Future<void> _useRestDay() async {
    try {
      await ref.read(apiClientProvider).dio.post<void>('/gamification/rest-day');
      ref.invalidate(dashboardProvider);
      if (!mounted) return;
      setState(() => _status = 'Rest-day streak freeze applied.');
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not apply streak freeze.'));
    }
  }

  Future<void> _toggleGlobalOptIn(bool value) async {
    try {
      await ref.read(apiClientProvider).dio.put<void>(
        '/gamification/settings',
        data: {'globalLeaderboardOptIn': value},
      );
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not update preference.'));
    }
  }

  Future<void> _confirmRemove(String friendshipId, String name) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Remove $name?'),
        content: const Text('This ends your friendship and duo streak.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Remove')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/friends/$friendshipId');
      await _load();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not remove friend.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final isDemo = ref.watch(authStateProvider).user?.isDemo ?? false;
    final inviteCode = (_friendsData['inviteCode'] ?? '').toString();
    final friends = ((_friendsData['friends'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
    final badges = ((_gamification['badges'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
    final gSettings = (_gamification['gamification'] as Map<String, dynamic>?) ?? const {};
    final globalOptIn = gSettings['globalLeaderboardOptIn'] == true;

    return Scaffold(
      appBar: AppBar(title: const Text('Friends & XP')),
      body: SafeArea(
        child: Column(
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Row(
                  children: [
                    _STab(label: 'Friends', selected: _tab == 0, onTap: () => setState(() => _tab = 0)),
                    const SizedBox(width: 16),
                    _STab(label: 'Leaderboard', selected: _tab == 1, onTap: () => setState(() => _tab = 1)),
                    const SizedBox(width: 16),
                    _STab(label: 'Badges & XP', selected: _tab == 2, onTap: () => setState(() => _tab = 2)),
                  ],
                ),
              ),
            ),
            Container(height: 1, color: t.border),
            Expanded(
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
                            const SoftBadge(label: 'Demo account: friends are read-only', icon: LucideIcons.info),
                            const SizedBox(height: 10),
                          ],
                          if (_error != null) ...[ErrorBanner(message: _error!, onRetry: _load), const SizedBox(height: 10)],
                          if (_status != null) ...[
                            SurfaceCard(
                              color: t.successSoft,
                              borderColor: t.success.withValues(alpha: 0.3),
                              padding: const EdgeInsets.all(10),
                              child: Text(_status!, style: TextStyle(color: t.success, fontSize: 13)),
                            ),
                            const SizedBox(height: 10),
                          ],
                          if (_tab == 0) ...[
                            if (inviteCode.isNotEmpty) ...[
                              SurfaceCard(
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text('YOUR INVITE CODE', style: Theme.of(context).textTheme.labelSmall),
                                          const SizedBox(height: 4),
                                          Text(inviteCode, style: AppTheme.mono(context, fontSize: 16, fontWeight: FontWeight.w700, color: t.brand)),
                                        ],
                                      ),
                                    ),
                                    IconButton(
                                      tooltip: 'Copy code',
                                      onPressed: () {
                                        Clipboard.setData(ClipboardData(text: inviteCode));
                                        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Invite code copied')));
                                      },
                                      icon: const Icon(LucideIcons.copy, size: 18),
                                    ),
                                    IconButton(
                                      tooltip: 'Share code',
                                      onPressed: () => SharePlus.instance.share(
                                        ShareParams(text: 'Add me on EduMind AI with invite code: $inviteCode'),
                                      ),
                                      icon: Icon(LucideIcons.share2, size: 18, color: t.brand),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: 10),
                            ],
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _addCtrl,
                                    enabled: !isDemo,
                                    decoration: const InputDecoration(hintText: 'Username, code, or email'),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                FilledButton(
                                  onPressed: isDemo ? null : _sendRequest,
                                  child: const Text('Add'),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),
                            if (friends.isEmpty)
                              const EmptyStateView(
                                icon: LucideIcons.users,
                                title: 'No friends yet',
                                message: 'Share your invite code or add a study buddy above.',
                              )
                            else
                              ...friends.map((f) {
                                final name = (f['name'] ?? f['username'] ?? 'Learner').toString();
                                final duo = (f['duoStreak'] as num?)?.toInt() ?? 0;
                                final streak = (f['streak'] as num?)?.toInt() ?? 0;
                                return Padding(
                                  padding: const EdgeInsets.only(bottom: 8),
                                  child: SurfaceCard(
                                    padding: const EdgeInsets.fromLTRB(14, 10, 6, 10),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(name, style: Theme.of(context).textTheme.titleSmall),
                                              Text(
                                                '${streak}d streak · Duo ${duo}d',
                                                style: Theme.of(context).textTheme.bodySmall,
                                              ),
                                            ],
                                          ),
                                        ),
                                        IconButton(
                                          tooltip: 'Remove friend',
                                          onPressed: isDemo
                                              ? null
                                              : () => _confirmRemove(f['friendshipId'].toString(), name),
                                          icon: Icon(LucideIcons.userMinus, size: 16, color: t.textMuted),
                                        ),
                                      ],
                                    ),
                                  ),
                                );
                              }),
                          ],
                          if (_tab == 1) ...[
                            SurfaceCard(
                              child: SwitchListTile(
                                contentPadding: EdgeInsets.zero,
                                title: const Text('Opt in to global leaderboard'),
                                subtitle: const Text('Off by default for privacy.'),
                                value: globalOptIn,
                                onChanged: isDemo ? null : _toggleGlobalOptIn,
                              ),
                            ),
                            const SizedBox(height: 12),
                            if (_leaderboard.isEmpty)
                              Text('No leaderboard entries yet.', style: Theme.of(context).textTheme.bodyMedium)
                            else
                              ..._leaderboard.asMap().entries.map((entry) {
                                final rank = entry.key + 1;
                                final row = entry.value;
                                return Padding(
                                  padding: const EdgeInsets.only(bottom: 8),
                                  child: SurfaceCard(
                                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                                    child: Row(
                                      children: [
                                        Text('#$rank', style: AppTheme.mono(context, fontSize: 13, color: t.textMuted)),
                                        const SizedBox(width: 10),
                                        Expanded(
                                          child: Text((row['username'] ?? row['name'] ?? 'Learner').toString(), style: Theme.of(context).textTheme.titleSmall),
                                        ),
                                        Text(
                                          '${(row['weeklyXp'] ?? 0)} XP',
                                          style: AppTheme.mono(context, fontSize: 13, color: t.brand),
                                        ),
                                      ],
                                    ),
                                  ),
                                );
                              }),
                          ],
                          if (_tab == 2) ...[
                            SurfaceCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Level ${(_gamification['level'] ?? 1)} · ${(_gamification['weeklyXp'] ?? 0)} weekly XP',
                                    style: AppTheme.mono(context, fontSize: 15, fontWeight: FontWeight.w700, color: t.brand),
                                  ),
                                  const SizedBox(height: 10),
                                  OutlinedButton.icon(
                                    onPressed: isDemo ? null : _useRestDay,
                                    icon: const Icon(LucideIcons.snowflake, size: 16),
                                    label: const Text('Use weekly streak freeze'),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 12),
                            Wrap(
                              spacing: 8,
                              runSpacing: 8,
                              children: badges.map((b) {
                                final earned = b['earned'] == true;
                                return SoftBadge(
                                  label: (b['name'] ?? '').toString(),
                                  icon: earned ? LucideIcons.award : LucideIcons.lock,
                                  backgroundColor: earned ? t.brandSoft : t.background,
                                  foregroundColor: earned ? t.brand : t.textMuted,
                                );
                              }).toList(),
                            ),
                          ],
                        ],
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class _STab extends StatelessWidget {
  const _STab({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(6),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 2),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 13.5,
                fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                color: selected ? t.brand : t.textSecondary,
              ),
            ),
            const SizedBox(height: 6),
            AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              height: 2,
              width: selected ? 28 : 0,
              decoration: BoxDecoration(color: t.brand, borderRadius: BorderRadius.circular(2)),
            ),
          ],
        ),
      ),
    );
  }
}

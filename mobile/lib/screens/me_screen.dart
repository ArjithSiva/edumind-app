import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../config/app_config.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../services/offline_cache.dart';
import '../state/auth_state.dart';
import '../state/theme_state.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class MeScreen extends StatefulWidget {
  const MeScreen({super.key});

  @override
  State<MeScreen> createState() => _MeScreenState();
}

class _MeScreenState extends State<MeScreen> {
  ProgressSummary? _progress;
  int _flashcardCount = 0;

  @override
  void initState() {
    super.initState();
    _loadStats();
  }

  Future<void> _loadStats() async {
    final api = context.read<ApiClient>();
    final cache = context.read<OfflineCache>();
    final cachedCards = cache.readFlashcards().length;
    if (mounted) setState(() => _flashcardCount = cachedCards);

    try {
      final results = await Future.wait([
        api.getProgress(),
        api.getFlashcards(limit: 50).catchError((_) => <FlashcardItem>[]),
      ]);
      if (!mounted) return;
      final cards = results[1] as List<FlashcardItem>;
      setState(() {
        _progress = results[0] as ProgressSummary;
        if (cards.isNotEmpty) _flashcardCount = cards.length;
      });
    } catch (_) {
      // Keep cached values on offline mode.
    }
  }

  Future<void> _openReleases() async {
    final uri = Uri.parse(AppConfig.githubReleasesUrl);
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened && mounted) {
      showErrorSnack(context, 'Could not open GitHub Releases.');
    }
  }

  Future<void> _confirmSignOut() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Sign out?'),
        content: const Text(
          'This will clear your session and cached offline data on this device.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: ctx.eduRed),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Sign out'),
          ),
        ],
      ),
    );
    if (confirmed == true && mounted) {
      await context.read<AuthState>().logout();
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    final themeState = context.watch<ThemeState>();
    final user = auth.user;

    final initials = (user?.name ?? 'S')
        .trim()
        .split(RegExp(r'\s+'))
        .where((s) => s.isNotEmpty)
        .take(2)
        .map((s) => s[0].toUpperCase())
        .join();

    return Scaffold(
      appBar: AppBar(title: const Text('Me')),
      body: RefreshIndicator(
        onRefresh: () async {
          await auth.refreshMe();
          await _loadStats();
        },
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 32),
          children: [
            EduCard(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  Container(
                    width: 52,
                    height: 52,
                    alignment: Alignment.center,
                    decoration: BoxDecoration(
                      color: context.eduNavy,
                      shape: BoxShape.circle,
                    ),
                    child: Text(
                      initials.isEmpty ? 'S' : initials,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          user?.name ?? 'Student',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w700,
                            color: context.eduText,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          user?.email ?? '',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13,
                            color: context.eduMuted,
                          ),
                        ),
                        if (user?.isDemo == true) ...[
                          const SizedBox(height: 6),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 2,
                            ),
                            decoration: BoxDecoration(
                              color: context.eduBrandSoft,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              'Demo session',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: context.eduBrand,
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 16),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              crossAxisSpacing: 10,
              mainAxisSpacing: 10,
              childAspectRatio: 1.55,
              children: [
                _StatTile(
                  icon: Icons.local_fire_department_rounded,
                  label: 'Study Streak',
                  value: '${_progress?.streak ?? user?.streak ?? 0}d',
                ),
                _StatTile(
                  icon: Icons.quiz_rounded,
                  label: 'Quizzes',
                  value: '${_progress?.quizzesCompleted ?? 0}',
                ),
                _StatTile(
                  icon: Icons.style_rounded,
                  label: 'Flashcards',
                  value: '$_flashcardCount',
                ),
                _StatTile(
                  icon: Icons.task_alt_rounded,
                  label: 'Tasks',
                  value:
                      '${_progress?.tasksCompleted ?? 0}/${_progress?.tasksTotal ?? 0}',
                ),
              ],
            ),
            const SizedBox(height: 18),
            EduCard(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Appearance',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                      color: context.eduText,
                    ),
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: SegmentedButton<ThemeMode>(
                      segments: const [
                        ButtonSegment(
                          value: ThemeMode.light,
                          label: Text('Light'),
                          icon: Icon(Icons.light_mode_outlined, size: 17),
                        ),
                        ButtonSegment(
                          value: ThemeMode.dark,
                          label: Text('Dark'),
                          icon: Icon(Icons.dark_mode_outlined, size: 17),
                        ),
                        ButtonSegment(
                          value: ThemeMode.system,
                          label: Text('System'),
                          icon: Icon(Icons.settings_brightness_outlined,
                              size: 17),
                        ),
                      ],
                      selected: {themeState.mode},
                      onSelectionChanged: (sel) =>
                          themeState.setMode(sel.first),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            EduCard(
              padding: EdgeInsets.zero,
              child: Column(
                children: [
                  ListTile(
                    leading: Icon(
                      Icons.system_update_rounded,
                      color: context.eduBrand,
                    ),
                    title: const Text('Check for updates'),
                    subtitle: const Text(
                      'EduMind AI v${AppConfig.appVersion} · GitHub Releases',
                    ),
                    trailing: const Icon(Icons.open_in_new_rounded, size: 18),
                    onTap: _openReleases,
                  ),
                  const Divider(height: 1),
                  ListTile(
                    leading: Icon(Icons.logout_rounded, color: context.eduRed),
                    title: Text(
                      'Sign out',
                      style: TextStyle(
                        color: context.eduRed,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    onTap: _confirmSignOut,
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.icon,
    required this.label,
    required this.value,
  });

  final IconData icon;
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return EduCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Icon(icon, size: 20, color: context.eduBrand),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                value,
                style: TextStyle(
                  fontSize: 21,
                  fontWeight: FontWeight.w800,
                  color: context.eduText,
                  fontFeatures: AppTheme.tabularNums,
                ),
              ),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(fontSize: 12, color: context.eduMuted),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

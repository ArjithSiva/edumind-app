import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/auth_state.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/feature_tour.dart';
import '../../widgets/primitives.dart';

/// Modular `Me` hub routing to dedicated sub-pages.
class MeScreen extends ConsumerWidget {
  const MeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final user = ref.watch(authStateProvider).user;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Me', style: Theme.of(context).textTheme.headlineMedium),
              const SizedBox(height: 2),
              Text(user?.email ?? 'Progress, career, and people', style: Theme.of(context).textTheme.bodyMedium),
            ],
          ),
        ),
        const Divider(),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              if (user != null) ...[
                SurfaceCard(
                  child: Row(
                    children: [
                      CircleAvatar(
                        radius: 24,
                        backgroundColor: t.brandSoft,
                        child: Text(
                          user.name.isNotEmpty ? user.name[0].toUpperCase() : 'E',
                          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: t.brand),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(user.name, style: Theme.of(context).textTheme.titleMedium),
                            Text(
                              '${user.stream} · ${user.streak}d streak',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                          ],
                        ),
                      ),
                      if (user.isDemo) const SoftBadge(label: 'Demo'),
                    ],
                  ),
                ),
                const SizedBox(height: 14),
              ],
              _HubTile(
                icon: LucideIcons.chartBar,
                title: 'Insights',
                subtitle: 'Progress charts, 12-week heatmap, weekly report & readiness',
                onTap: () => context.push('/me/insights'),
              ),
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.compass,
                title: 'Career Roadmaps',
                subtitle: 'Skill gaps, role comparison & versioned plans',
                onTap: () => context.push('/me/career'),
              ),
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.trophy,
                title: 'Friends, Streaks & XP',
                subtitle: 'Duo streaks, leaderboards, badges & weekly freeze',
                onTap: () => context.push('/me/friends'),
              ),
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.users,
                title: 'Study Groups & Matching',
                subtitle: 'Invite-code boards & study partner matching',
                onTap: () => context.push('/me/groups'),
              ),
              const SizedBox(height: 14),
              Text('Account & App', style: Theme.of(context).textTheme.labelMedium),
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.bell,
                title: 'Notifications',
                subtitle: 'Requests, nudges, replies & due reminders',
                onTap: () => context.push('/me/notifications'),
              ),
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.settings,
                title: 'Settings',
                subtitle: 'Theme, reminders, avatar, accessibility, export & delete',
                onTap: () => context.push('/me/settings'),
              ),
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.mailCheck,
                title: 'Verify email',
                subtitle: (user?.isEmailVerified ?? false) ? 'Verified' : 'Confirm your email address',
                onTap: () => context.push('/verify-email'),
              ),
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.sparkles,
                title: 'Replay feature tour',
                subtitle: 'Quick walkthrough of EduMind AI',
                onTap: () => showFeatureTour(
                  context,
                  onComplete: () => ref.read(authStateProvider.notifier).markTourDone(),
                ),
              ),
              if (user?.isAdmin == true) ...[
                const SizedBox(height: 8),
                _HubTile(
                  icon: LucideIcons.activity,
                  title: 'Owner Ops',
                  subtitle: 'Provider health, latency & feature flags',
                  onTap: () => context.push('/me/ops'),
                ),
              ],
              const SizedBox(height: 8),
              _HubTile(
                icon: LucideIcons.info,
                title: 'About EduMind',
                subtitle: 'Version info & AI data notice',
                onTap: () => context.push('/me/about'),
              ),
              const SizedBox(height: 14),
              OutlinedButton.icon(
                onPressed: () => ref.read(authStateProvider.notifier).logout(),
                icon: const Icon(LucideIcons.logOut, size: 17),
                label: const Text('Sign out'),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _HubTile extends StatelessWidget {
  const _HubTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.onTap,
  });

  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return SurfaceCard(
      onTap: onTap,
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(
              color: t.brandSoft,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: t.border),
            ),
            child: Icon(icon, size: 18, color: t.brand),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: Theme.of(context).textTheme.titleSmall),
                Text(subtitle, style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
          ),
          Icon(LucideIcons.chevronRight, size: 17, color: t.textMuted),
        ],
      ),
    );
  }
}

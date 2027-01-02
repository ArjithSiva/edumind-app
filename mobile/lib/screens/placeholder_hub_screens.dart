import 'package:flutter_math_fork/flutter_math.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../config/app_config.dart';
import '../state/auth_state.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/app_tokens.dart';
import '../widgets/feature_tour.dart';
import '../widgets/model_picker.dart';
import '../widgets/primitives.dart';

class _HubScaffold extends StatelessWidget {
  const _HubScaffold({
    required this.title,
    required this.subtitle,
    required this.body,
    this.actions,
  });

  final String title;
  final String subtitle;
  final Widget body;
  final List<Widget>? actions;

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 12),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(title, style: Theme.of(context).textTheme.headlineMedium),
                    const SizedBox(height: 2),
                    Text(subtitle, style: Theme.of(context).textTheme.bodyMedium),
                  ],
                ),
              ),
              ...?actions,
            ],
          ),
        ),
        const Divider(),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [body],
          ),
        ),
      ],
    );
  }
}

class TodayPlaceholderScreen extends ConsumerWidget {
  const TodayPlaceholderScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final user = ref.watch(authStateProvider).user;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return _HubScaffold(
      title: 'Today',
      subtitle: user == null ? 'What to study now' : 'Welcome back, ${user.name.split(" ").first}',
      actions: [
        IconButton(
          tooltip: isDark ? 'Switch to light theme' : 'Switch to dark theme',
          onPressed: () => ref.read(themeModeProvider.notifier).toggle(),
          icon: Icon(isDark ? LucideIcons.sun : LucideIcons.moon, size: 20),
        ),
      ],
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SurfaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    SoftBadge(
                      label: user?.isDemo == true ? 'Demo session (in-memory)' : 'Signed in',
                      icon: user?.isDemo == true ? LucideIcons.sparkles : LucideIcons.shieldCheck,
                    ),
                    const Spacer(),
                    const ModelPickerChip(),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  'EduMind AI v${AppConfig.appVersion}',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 6),
                Text(
                  'Phase 1 complete: Auth, onboarding, adaptive placement assessment, feature tour, model picker, and offline cache are live.',
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: t.background,
                    borderRadius: BorderRadius.circular(t.radiusControl),
                    border: Border.all(color: t.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('API BASE', style: Theme.of(context).textTheme.labelSmall),
                      const SizedBox(height: 4),
                      Text(AppConfig.apiBaseUrl, style: AppTheme.mono(context, fontSize: 12.5)),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          const EmptyStateView(
            icon: LucideIcons.calendarDays,
            title: 'Dashboard & Planner coming in Phase 2',
            message: 'Goals, "Rebuild my week", focus timer, and assignments with .md export are next.',
          ),
        ],
      ),
    );
  }
}

class TutorPlaceholderScreen extends StatelessWidget {
  const TutorPlaceholderScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return _HubScaffold(
      title: 'AI Tutor',
      subtitle: 'Streaming chat, voice & read aloud',
      actions: const [ModelPickerChip(capability: 'chat')],
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SurfaceCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('LaTeX engine check', style: Theme.of(context).textTheme.titleMedium),
                const SizedBox(height: 8),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: t.background,
                    borderRadius: BorderRadius.circular(t.radiusControl),
                    border: Border.all(color: t.border),
                  ),
                  child: Math.tex(
                    r'T(n) = 2T\!\left(\frac{n}{2}\right) + O(n)',
                    textStyle: TextStyle(fontSize: 16, color: t.textPrimary),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          const EmptyStateView(
            icon: LucideIcons.bookOpen,
            title: 'Tutor arrives in Phase 3',
            message: 'Includes SSE streaming with Stop & Regenerate, model picker, Whisper voice input, and read aloud.',
          ),
        ],
      ),
    );
  }
}

class LibraryPlaceholderScreen extends StatelessWidget {
  const LibraryPlaceholderScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const _HubScaffold(
      title: 'Library',
      subtitle: 'Smart notes & SM-2 flashcards',
      body: EmptyStateView(
        icon: LucideIcons.layers,
        title: 'Library arrives in Phase 4',
        message: 'PDF/scan/paste notes with editable extracted-text review, spaced-repetition flashcards, and shareable decks.',
      ),
    );
  }
}

class PracticePlaceholderScreen extends StatelessWidget {
  const PracticePlaceholderScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const _HubScaffold(
      title: 'Practice',
      subtitle: 'Quizzes & timed mocks',
      body: EmptyStateView(
        icon: LucideIcons.clipboardCheck,
        title: 'Practice arrives in Phase 5',
        message: 'All 4 quiz types, saved question bank, aptitude generator, and timed mock interview & exam runner.',
      ),
    );
  }
}

class MePlaceholderScreen extends ConsumerWidget {
  const MePlaceholderScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authStateProvider).user;

    return _HubScaffold(
      title: 'Me',
      subtitle: user?.email ?? 'Insights, career, friends, groups & settings',
      body: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (user != null)
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(user.name, style: Theme.of(context).textTheme.titleLarge),
                  const SizedBox(height: 2),
                  Text(
                    '${user.stream} · ${user.year.isEmpty ? "Learner" : user.year}',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      if (!user.isDemo && !user.isEmailVerified)
                        OutlinedButton.icon(
                          onPressed: () => context.push('/verify-email'),
                          icon: const Icon(LucideIcons.mailCheck, size: 16),
                          label: const Text('Verify email'),
                        ),
                      OutlinedButton.icon(
                        onPressed: () => context.push('/onboarding'),
                        icon: const Icon(LucideIcons.compass, size: 16),
                        label: const Text('Placement check'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => showFeatureTour(
                          context,
                          onComplete: () => ref.read(authStateProvider.notifier).markTourDone(),
                        ),
                        icon: const Icon(LucideIcons.sparkles, size: 16),
                        label: const Text('Replay tour'),
                      ),
                      OutlinedButton.icon(
                        onPressed: () => ref.read(authStateProvider.notifier).logout(),
                        icon: const Icon(LucideIcons.logOut, size: 16),
                        label: const Text('Sign out'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          const SizedBox(height: 12),
          const EmptyStateView(
            icon: LucideIcons.user,
            title: 'Insights, social & settings arrive in Phases 6–7',
            message: 'Progress charts, weekly report, exam readiness, career roadmaps, streaks, leaderboards, groups, and full settings.',
          ),
        ],
      ),
    );
  }
}

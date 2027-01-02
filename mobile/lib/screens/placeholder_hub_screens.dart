import 'package:material_ui/material_ui.dart';
import 'package:flutter_math_fork/flutter_math.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../config/app_config.dart';
import '../state/providers.dart';
import '../theme/app_theme.dart';
import '../theme/app_tokens.dart';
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
    final themeMode = ref.watch(themeModeProvider);
    final isDark = themeMode == ThemeMode.dark ||
        (themeMode == ThemeMode.system &&
            MediaQuery.platformBrightnessOf(context) == Brightness.dark);

    return _HubScaffold(
      title: 'Today',
      subtitle: 'What to study now',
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
                const SoftBadge(
                  label: 'Phase 0 Foundation',
                  icon: LucideIcons.layers,
                ),
                const SizedBox(height: 12),
                Text(
                  'EduMind AI v${AppConfig.appVersion}',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 6),
                Text(
                  'Clean Layered Material 3 shell, offline bundled fonts, secure cookie-to-Bearer API client, and 5-tab navigation are ready.',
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
            message: 'Auth, onboarding, and model picker are scheduled next in Phase 1.',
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

class MePlaceholderScreen extends StatelessWidget {
  const MePlaceholderScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return const _HubScaffold(
      title: 'Me',
      subtitle: 'Insights, career, friends, groups & settings',
      body: EmptyStateView(
        icon: LucideIcons.user,
        title: 'Me arrives in Phases 6–7',
        message: 'Progress charts, weekly report, exam readiness, career roadmaps, streaks, leaderboards, groups, and settings.',
      ),
    );
  }
}

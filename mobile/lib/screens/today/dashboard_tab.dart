import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/today_providers.dart';
import '../../theme/app_theme.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/primitives.dart';
import 'focus_timer_widget.dart';

class DashboardTab extends ConsumerWidget {
  const DashboardTab({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final asyncDash = ref.watch(dashboardProvider);

    return RefreshIndicator(
      onRefresh: () async {
        ref.invalidate(dashboardProvider);
        await ref.read(dashboardProvider.future);
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        physics: const AlwaysScrollableScrollPhysics(),
        children: [
          asyncDash.when(
            loading: () => const Column(
              children: [
                Row(
                  children: [
                    Expanded(child: SkeletonBox(height: 82)),
                    SizedBox(width: 10),
                    Expanded(child: SkeletonBox(height: 82)),
                  ],
                ),
                SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(child: SkeletonBox(height: 82)),
                    SizedBox(width: 10),
                    Expanded(child: SkeletonBox(height: 82)),
                  ],
                ),
              ],
            ),
            error: (err, _) => ErrorBanner(
              message: 'Could not load dashboard metrics.',
              onRetry: () => ref.invalidate(dashboardProvider),
            ),
            data: (dash) {
              final s = dash.summary;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (dash.fromCache) ...[
                    const SoftBadge(
                      label: 'Showing cached overview',
                      icon: LucideIcons.wifiOff,
                    ),
                    const SizedBox(height: 10),
                  ],
                  LayoutBuilder(
                    builder: (context, constraints) {
                      final cols = constraints.maxWidth < 290 ? 1 : 2;
                      final width = cols == 1
                          ? constraints.maxWidth
                          : (constraints.maxWidth - 10) / 2;
                      return Wrap(
                        spacing: 10,
                        runSpacing: 10,
                        children: [
                          SizedBox(
                            width: width,
                            child: _StatTile(
                              label: 'OVERALL',
                              value: '${s.overall}%',
                              sub: '${s.tasksCompleted}/${s.tasksTotal} tasks',
                              icon: LucideIcons.gauge,
                              color: t.brand,
                            ),
                          ),
                          SizedBox(
                            width: width,
                            child: _StatTile(
                              label: 'STREAK',
                              value: '${s.streak}d',
                              sub: 'Active days',
                              icon: LucideIcons.flame,
                              color: t.warning,
                            ),
                          ),
                          SizedBox(
                            width: width,
                            child: _StatTile(
                              label: 'STUDY HOURS',
                              value: '${s.studyHours}h',
                              sub: 'Logged time',
                              icon: LucideIcons.clock,
                              color: t.success,
                            ),
                          ),
                          SizedBox(
                            width: width,
                            child: _StatTile(
                              label: 'QUIZ AVG',
                              value: '${s.quizAverage}%',
                              sub: '${s.quizzesCompleted} attempts',
                              icon: LucideIcons.clipboardCheck,
                              color: t.brand,
                            ),
                          ),
                        ],
                      );
                    },
                  ),
                  if (dash.dueFlashcards > 0) ...[
                    const SizedBox(height: 12),
                    SurfaceCard(
                      color: t.brandSoft,
                      borderColor: t.brand.withValues(alpha: 0.25),
                      onTap: () => context.go('/library'),
                      child: Row(
                        children: [
                          Icon(LucideIcons.layers, size: 18, color: t.brand),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              '${dash.dueFlashcards} flashcards due for review',
                              style: Theme.of(context).textTheme.titleSmall,
                            ),
                          ),
                          Icon(LucideIcons.arrowRight, size: 16, color: t.brand),
                        ],
                      ),
                    ),
                  ],
                  const SizedBox(height: 12),
                  const FocusTimerCard(),
                  const SizedBox(height: 12),
                  if (dash.weakAreas.isNotEmpty) ...[
                    SurfaceCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Icon(LucideIcons.triangleAlert, size: 16, color: t.warning),
                              const SizedBox(width: 8),
                              Text('Focus areas (< 60%)', style: Theme.of(context).textTheme.titleMedium),
                            ],
                          ),
                          const SizedBox(height: 10),
                          ...dash.weakAreas.map(
                            (w) => Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: Text(w.topic, style: Theme.of(context).textTheme.bodyLarge),
                                  ),
                                  Text(
                                    '${w.average}%',
                                    style: AppTheme.mono(context, fontSize: 13, color: t.warning),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  SurfaceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Recent activity', style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 10),
                        if (dash.feed.isEmpty)
                          Text(
                            'Complete a quiz, focus block, or task to see activity here.',
                            style: Theme.of(context).textTheme.bodyMedium,
                          )
                        else
                          ...dash.feed.map(
                            (item) => Padding(
                              padding: const EdgeInsets.only(bottom: 10),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Icon(
                                    switch (item.type) {
                                      'quiz' => LucideIcons.clipboardCheck,
                                      'task' => LucideIcons.checkCheck,
                                      'tutor' => LucideIcons.bookOpen,
                                      _ => LucideIcons.fileText,
                                    },
                                    size: 16,
                                    color: t.textMuted,
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Text(
                                      item.text,
                                      style: Theme.of(context).textTheme.bodyMedium,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _StatTile extends StatelessWidget {
  const _StatTile({
    required this.label,
    required this.value,
    required this.sub,
    required this.icon,
    required this.color,
  });

  final String label;
  final String value;
  final String sub;
  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return SurfaceCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  label,
                  style: Theme.of(context).textTheme.labelSmall,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              Icon(icon, size: 15, color: color),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            value,
            style: AppTheme.mono(context, fontSize: 22, fontWeight: FontWeight.w700, color: t.textPrimary),
          ),
          const SizedBox(height: 2),
          Text(sub, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}

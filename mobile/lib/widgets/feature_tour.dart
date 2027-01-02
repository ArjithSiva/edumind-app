import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../theme/app_tokens.dart';
import 'primitives.dart';

class _TourStep {
  const _TourStep({
    required this.icon,
    required this.title,
    required this.body,
  });

  final IconData icon;
  final String title;
  final String body;
}

const _tourSteps = <_TourStep>[
  _TourStep(
    icon: LucideIcons.house,
    title: 'Today',
    body: 'Your weak areas and what to study now. Score under 60% on a quiz and a revision task is added automatically.',
  ),
  _TourStep(
    icon: LucideIcons.bookOpen,
    title: 'AI Tutor',
    body: 'Ask anything, including doubts, by typing or voice. Pick the model you want.',
  ),
  _TourStep(
    icon: LucideIcons.layers,
    title: 'Library',
    body: 'Upload PDFs or scans as smart notes and review your spaced-repetition flashcards.',
  ),
  _TourStep(
    icon: LucideIcons.clipboardCheck,
    title: 'Practice',
    body: 'Run a timed mock interview/exam or a quick quiz across all question types.',
  ),
  _TourStep(
    icon: LucideIcons.calendarDays,
    title: 'Planner & Assignments',
    body: 'Goals, weekly rebuilds, and assignment briefs with Markdown export live inside Today.',
  ),
  _TourStep(
    icon: LucideIcons.user,
    title: 'Me',
    body: 'Progress, weekly report, exam readiness, career roadmaps, friends, groups, and settings.',
  ),
];

/// Presents the 6-step native EduMind AI feature tour.
Future<void> showFeatureTour(
  BuildContext context, {
  required VoidCallback onComplete,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    isDismissible: false,
    useSafeArea: true,
    builder: (ctx) => _FeatureTourSheet(onComplete: onComplete),
  );
}

class _FeatureTourSheet extends StatefulWidget {
  const _FeatureTourSheet({required this.onComplete});

  final VoidCallback onComplete;

  @override
  State<_FeatureTourSheet> createState() => _FeatureTourSheetState();
}

class _FeatureTourSheetState extends State<_FeatureTourSheet> {
  int _index = 0;

  void _finish() {
    Navigator.of(context).pop();
    widget.onComplete();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final step = _tourSteps[_index];
    final isLast = _index == _tourSteps.length - 1;

    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              SoftBadge(label: 'Step ${_index + 1} of ${_tourSteps.length}'),
              const Spacer(),
              TextButton(onPressed: _finish, child: const Text('Skip')),
            ],
          ),
          const SizedBox(height: 12),
          AnimatedSwitcher(
            duration: const Duration(milliseconds: 180),
            child: SurfaceCard(
              key: ValueKey(_index),
              color: t.background,
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: t.brandSoft,
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: t.border),
                    ),
                    child: Icon(step.icon, size: 22, color: t.brand),
                  ),
                  const SizedBox(height: 14),
                  Text(step.title, style: Theme.of(context).textTheme.headlineSmall),
                  const SizedBox(height: 6),
                  Text(step.body, style: Theme.of(context).textTheme.bodyMedium),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              if (_index > 0) ...[
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => setState(() => _index -= 1),
                    child: const Text('Back'),
                  ),
                ),
                const SizedBox(width: 10),
              ],
              Expanded(
                child: FilledButton(
                  onPressed: isLast ? _finish : () => setState(() => _index += 1),
                  child: Text(isLast ? 'Get started' : 'Next'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

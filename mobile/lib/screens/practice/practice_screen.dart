import 'package:material_ui/material_ui.dart';

import '../../theme/app_tokens.dart';
import 'mock_tab.dart';
import 'quiz_tab.dart';

class PracticeScreen extends StatefulWidget {
  const PracticeScreen({super.key});

  @override
  State<PracticeScreen> createState() => _PracticeScreenState();
}

class _PracticeScreenState extends State<PracticeScreen> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 8),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Practice', style: Theme.of(context).textTheme.headlineMedium),
              const SizedBox(height: 2),
              Text('Quizzes & timed mocks', style: Theme.of(context).textTheme.bodyMedium),
            ],
          ),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              children: [
                _PracTab(label: 'Mock Arena', selected: _tab == 0, onTap: () => setState(() => _tab = 0)),
                const SizedBox(width: 16),
                _PracTab(label: 'Quick Quiz', selected: _tab == 1, onTap: () => setState(() => _tab = 1)),
              ],
            ),
          ),
        ),
        Container(height: 1, color: t.border),
        Expanded(
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 180),
            child: _tab == 0
                ? const MockTab(key: ValueKey('prac-mock'))
                : const QuizTab(key: ValueKey('prac-quiz')),
          ),
        ),
      ],
    );
  }
}

class _PracTab extends StatelessWidget {
  const _PracTab({
    required this.label,
    required this.selected,
    required this.onTap,
  });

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
              decoration: BoxDecoration(
                color: t.brand,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

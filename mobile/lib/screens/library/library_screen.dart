import 'package:material_ui/material_ui.dart';

import '../../theme/app_tokens.dart';
import 'flashcards_tab.dart';
import 'notes_tab.dart';

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({super.key});

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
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
              Text('Library', style: Theme.of(context).textTheme.headlineMedium),
              const SizedBox(height: 2),
              Text('Smart notes & spaced-repetition flashcards', style: Theme.of(context).textTheme.bodyMedium),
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
                _LibTab(label: 'Notes', selected: _tab == 0, onTap: () => setState(() => _tab = 0)),
                const SizedBox(width: 16),
                _LibTab(label: 'Flashcards', selected: _tab == 1, onTap: () => setState(() => _tab = 1)),
              ],
            ),
          ),
        ),
        Container(height: 1, color: t.border),
        Expanded(
          child: AnimatedSwitcher(
            duration: const Duration(milliseconds: 180),
            child: _tab == 0
                ? const NotesTab(key: ValueKey('lib-notes'))
                : const FlashcardsTab(key: ValueKey('lib-flashcards')),
          ),
        ),
      ],
    );
  }
}

class _LibTab extends StatelessWidget {
  const _LibTab({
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

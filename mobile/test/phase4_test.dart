import 'package:edumind_app/models/library_models.dart';
import 'package:edumind_app/screens/library/library_screen.dart';
import 'package:edumind_app/state/library_providers.dart';
import 'package:edumind_app/theme/app_theme.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  group('Library models helpers', () {
    test('extractDeckSlug handles full URLs and bare slugs', () {
      expect(
        extractDeckSlug('https://edumind-app.vercel.app/share/deck/abc123XYZ'),
        'abc123XYZ',
      );
      expect(extractDeckSlug('  my-slug-99  '), 'my-slug-99');
      expect(extractDeckSlug('   '), '');
    });

    test('NoteArtefactItem formats glossary and flashcards payloads', () {
      final glossary = NoteArtefactItem.fromJson({
        '_id': 'a1',
        'kind': 'glossary',
        'payload': {
          'items': [
            {'term': 'ACID', 'definition': 'Atomicity, Consistency, Isolation, Durability'},
          ],
        },
      });
      expect(glossary.toReadableMarkdown(), contains('**ACID**'));

      final fc = NoteArtefactItem.fromJson({
        '_id': 'a2',
        'kind': 'flashcards',
        'payload': {
          'items': [
            {'front': 'What is BFS?', 'back': 'Breadth-first search'},
          ],
        },
      });
      expect(fc.toReadableMarkdown(), contains('What is BFS?'));
      expect(fc.toReadableMarkdown(), contains('Breadth-first search'));
    });
  });

  testWidgets('LibraryScreen renders cleanly at 320px and flips due flashcard', (tester) async {
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    const sampleCard = FlashcardItem(
      id: 'c1',
      front: 'Time complexity of binary search?',
      back: r'$$O(\log n)$$',
    );

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          notesListProvider.overrideWith(
            (ref) async => (items: <NoteSourceItem>[], fromCache: false),
          ),
          flashcardsProvider.overrideWith(
            (ref) async => const FlashcardsDueSnapshot(
              dueCount: 1,
              totalCount: 1,
              dueCards: [sampleCard],
              allCards: [sampleCard],
            ),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: SafeArea(child: LibraryScreen())),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Add smart notes'), findsOneWidget);

    await tester.tap(find.text('Flashcards'));
    await tester.pumpAndSettle();

    expect(find.text('1 due today'), findsOneWidget);
    expect(find.text('Show answer'), findsOneWidget);

    await tester.tap(find.text('Show answer'));
    await tester.pumpAndSettle();

    expect(find.text('Again'), findsOneWidget);
    expect(find.text('Good'), findsOneWidget);
    expect(find.text('Easy'), findsOneWidget);
  });
}

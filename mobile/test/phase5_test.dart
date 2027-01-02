import 'package:edumind_app/models/practice_models.dart';
import 'package:edumind_app/screens/practice/practice_screen.dart';
import 'package:edumind_app/state/practice_providers.dart';
import 'package:edumind_app/theme/app_theme.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  group('Practice models JSON parsing', () {
    test('parses ActiveQuiz, QuizSubmissionResult, and MockSessionItem', () {
      final quiz = ActiveQuiz.fromJson({
        '_id': 'q1',
        'topic': 'Recursion',
        'subject': 'DSA',
        'difficulty': 'Medium',
        'questions': [
          {'kind': 'numerical', 'q': 'What is 5!?', 'options': []},
        ],
      });
      expect(quiz.questions.single.kind, 'numerical');

      final res = QuizSubmissionResult.fromJson({
        'score': 2,
        'total': 5,
        'percentage': 40,
        'results': [
          {'correct': false, 'correctText': '120', 'explanation': '5*4*3*2*1'},
        ],
        'scheduledTask': {'title': 'Revise Recursion'},
      });
      expect(res.percentage, 40);
      expect(res.scheduledTaskTitle, 'Revise Recursion');

      final mock = MockSessionItem.fromJson({
        '_id': 'm1',
        'kind': 'technical',
        'status': 'submitted',
        'score': 7.5,
        'total': 10,
        'percentage': 75,
      });
      expect(mock.isInterview, isTrue);
      expect(mock.isSubmitted, isTrue);
    });
  });

  testWidgets('PracticeScreen renders cleanly at 320px and shows all 4 quiz types', (tester) async {
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          mockOverviewProvider.overrideWith((ref) async => const MockOverviewSnapshot()),
          savedQuestionsProvider.overrideWith((ref) async => const []),
          quizHistoryProvider.overrideWith((ref) async => const []),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: SafeArea(child: PracticeScreen())),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Start mock session'), findsOneWidget);

    await tester.tap(find.text('Quick Quiz'));
    await tester.pumpAndSettle();

    expect(find.text('MCQ'), findsOneWidget);
    expect(find.text('True / False'), findsOneWidget);
    expect(find.text('Numerical'), findsOneWidget);
    expect(find.text('Assertion-Reason'), findsOneWidget);
  });
}

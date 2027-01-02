import 'package:edumind_app/models/today_models.dart';
import 'package:edumind_app/models/user_model.dart';
import 'package:edumind_app/screens/today/today_screen.dart';
import 'package:edumind_app/state/auth_state.dart';
import 'package:edumind_app/state/today_providers.dart';
import 'package:edumind_app/theme/app_theme.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _AuthedNotifier extends AuthNotifier {
  @override
  AuthState build() => const AuthState(
        status: AuthStatus.authenticated,
        user: EduMindUser(
          id: 'u1',
          name: 'Arjith Siva',
          email: 'a@edumind.dev',
          subjects: ['DSA'],
        ),
      );
}

void main() {
  group('Today models JSON parsing', () {
    test('parses ProgressSummary, PlannerSnapshot, and AssignmentItem', () {
      final summary = ProgressSummary.fromJson({
        'overall': 76,
        'quizAverage': 72,
        'quizzesCompleted': 9,
        'studyHours': 4.5,
        'streak': 5,
        'tasksCompleted': 3,
        'tasksTotal': 4,
      });
      expect(summary.overall, 76);
      expect(summary.studyHours, 4.5);
      expect(summary.streak, 5);

      final planner = PlannerSnapshot.fromJson({
        'goals': [
          {'_id': 'g1', 'title': 'Master Trees', 'progress': 20},
        ],
        'tasks': [
          {
            '_id': 't1',
            'title': 'Revise Recursion',
            'durationMinutes': 45,
            'autoScheduled': true,
            'completed': false,
          },
        ],
      });
      expect(planner.goals.single.title, 'Master Trees');
      expect(planner.tasks.single.autoScheduled, isTrue);

      final a = AssignmentItem.fromJson({
        '_id': 'a1',
        'title': 'SQL Joins Lab',
        'type': 'lab',
        'difficulty': 'Hard',
        'content': '# Lab',
        'submission': {'score': 88, 'feedback': 'Solid work'},
      });
      expect(a.score, 88);
      expect(a.feedback, 'Solid work');
    });
  });

  testWidgets('TodayScreen renders cleanly at 320px and switches all 3 tabs', (tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_AuthedNotifier.new),
          dashboardProvider.overrideWith((ref) async => const DashboardSnapshot(
                summary: ProgressSummary(overall: 78, streak: 6, studyHours: 3.5, quizAverage: 74),
              )),
          plannerProvider.overrideWith((ref) async => const PlannerSnapshot()),
          assignmentsProvider.overrideWith((ref) async => (items: <AssignmentItem>[], fromCache: false)),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: SafeArea(child: TodayScreen())),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Overview'), findsOneWidget);
    expect(find.text('78%'), findsOneWidget);
    expect(find.text('Focus Timer'), findsOneWidget);

    await tester.tap(find.text('Planner'));
    await tester.pumpAndSettle();
    expect(find.text('Rebuild my week'), findsOneWidget);

    await tester.ensureVisible(find.text('Assignments'));
    await tester.tap(find.text('Assignments'));
    await tester.pumpAndSettle();
    expect(find.text('Generate assignment'), findsOneWidget);
  });
}

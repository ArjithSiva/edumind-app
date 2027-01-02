import 'package:edumind_app/models/user_model.dart';
import 'package:edumind_app/screens/me/insights/insights_charts.dart';
import 'package:edumind_app/screens/me/me_screen.dart';
import 'package:edumind_app/state/auth_state.dart';
import 'package:edumind_app/theme/app_theme.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

class _AuthedNotifier extends AuthNotifier {
  @override
  AuthState build() => const AuthState(
        status: AuthStatus.authenticated,
        user: EduMindUser(
          id: 'u1',
          name: 'Arjith Siva',
          email: 'a@edumind.dev',
          stream: 'engineering',
          streak: 7,
        ),
      );
}

void main() {
  testWidgets('TrendLineChart and ActivityHeatmap render cleanly at 320px', (tester) async {
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: const Scaffold(
          body: Padding(
            padding: EdgeInsets.all(16),
            child: Column(
              children: [
                TrendLineChart(values: [40, 55, 68, 74, 82]),
                SizedBox(height: 12),
                ActivityHeatmap(cells: [0, 15, 30, 50, 0, 25, 60]),
              ],
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(TrendLineChart), findsOneWidget);
    expect(find.byType(ActivityHeatmap), findsOneWidget);
  });

  testWidgets('MeScreen renders all Phase 6 hub entries at 320px', (tester) async {
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [authStateProvider.overrideWith(_AuthedNotifier.new)],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: SafeArea(child: MeScreen())),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Insights'), findsOneWidget);
    expect(find.text('Career Roadmaps'), findsOneWidget);
    expect(find.text('Friends, Streaks & XP'), findsOneWidget);
    expect(find.text('Study Groups & Matching'), findsOneWidget);
  });
}

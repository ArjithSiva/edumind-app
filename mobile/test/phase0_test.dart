import 'package:edumind_app/main.dart';
import 'package:edumind_app/models/today_models.dart';
import 'package:edumind_app/models/user_model.dart';
import 'package:edumind_app/services/api_client.dart';
import 'package:edumind_app/services/token_store.dart';
import 'package:edumind_app/state/auth_state.dart';
import 'package:edumind_app/state/today_providers.dart';
import 'package:flutter_math_fork/flutter_math.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeAuthedNotifier extends AuthNotifier {
  @override
  AuthState build() => const AuthState(
        status: AuthStatus.authenticated,
        user: EduMindUser(
          id: 'u1',
          name: 'Test Learner',
          email: 'learner@edumind.dev',
          subjects: ['Data Structures'],
        ),
      );
}

void main() {
  group('Set-Cookie parser', () {
    test('extracts edumind_token from multiple Set-Cookie headers', () {
      final token = parseCookieToken([
        'other=abc; Path=/; HttpOnly',
        'edumind_token=jwt.part1.part2; Path=/; HttpOnly; SameSite=Lax; Secure',
      ]);
      expect(token, 'jwt.part1.part2');
    });

    test('decodes URL-encoded token values', () {
      final token = parseCookieToken([
        'edumind_token=abc%2Bdef%3D%3D; Path=/',
      ]);
      expect(token, 'abc+def==');
    });

    test('returns null and flags clear when Max-Age=0 or value empty', () {
      final cleared1 = ['edumind_token=; Path=/; Max-Age=0'];
      final cleared2 = ['edumind_token=old; Path=/; Max-Age=0'];
      expect(parseCookieToken(cleared1), isNull);
      expect(didClearCookie(cleared1), isTrue);
      expect(parseCookieToken(cleared2), isNull);
      expect(didClearCookie(cleared2), isTrue);
      expect(didClearCookie(['other=1; Path=/']), isFalse);
    });
  });

  group('TokenStore demo isolation', () {
    test('keeps demo token in memory only and clears on sign-out', () async {
      final store = TokenStore();
      await store.write('demo-jwt-123', isDemo: true);
      expect(store.isDemoSession, isTrue);
      expect(await store.read(), 'demo-jwt-123');
      await store.clear();
      expect(store.isDemoSession, isFalse);
      expect(await store.read(), isNull);
    });
  });

  testWidgets('Authenticated shell renders 5 tabs and LaTeX check on Tutor', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          authStateProvider.overrideWith(_FakeAuthedNotifier.new),
          dashboardProvider.overrideWith((ref) async => const DashboardSnapshot()),
          plannerProvider.overrideWith((ref) async => const PlannerSnapshot()),
          assignmentsProvider.overrideWith((ref) async => (items: <AssignmentItem>[], fromCache: false)),
        ],
        child: const EduMindApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(NavigationDestination), findsNWidgets(5));
    expect(find.text('Today'), findsWidgets);
    expect(find.text('Tutor'), findsOneWidget);
    expect(find.text('Library'), findsOneWidget);
    expect(find.text('Practice'), findsOneWidget);
    expect(find.text('Me'), findsOneWidget);

    await tester.tap(find.text('Tutor'));
    await tester.pumpAndSettle();

    expect(find.byType(Math), findsOneWidget);
    expect(find.text('LaTeX engine check'), findsOneWidget);
  });
}

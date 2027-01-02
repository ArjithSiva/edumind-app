import 'package:edumind_app/main.dart';
import 'package:edumind_app/models/user_model.dart';
import 'package:edumind_app/services/offline_cache.dart';
import 'package:edumind_app/services/timezone_service.dart';
import 'package:edumind_app/state/auth_state.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _BootingAuthNotifier extends AuthNotifier {
  @override
  AuthState build() => const AuthState(status: AuthStatus.booting);
}

class _UnauthedNotifier extends AuthNotifier {
  @override
  AuthState build() => const AuthState(status: AuthStatus.unauthenticated);
}

void main() {
  group('Token extraction helper', () {
    test('extracts token from URL or returns raw trimmed token', () {
      expect(
        extractTokenFromInput('https://edumind-app.vercel.app/reset-password?token=abc123&x=1'),
        'abc123',
      );
      expect(extractTokenFromInput('  raw-token-xyz  '), 'raw-token-xyz');
      expect(extractTokenFromInput('   '), '');
    });
  });

  group('OfflineCache', () {
    test('caches regular user, skips demo user, clears user scope', () async {
      SharedPreferences.setMockInitialValues({});
      final cache = OfflineCache();

      const demoUser = EduMindUser(
        id: 'demo1',
        name: 'Demo Guest',
        email: 'demo@edumind.dev',
        isDemo: true,
      );
      await cache.saveUser(demoUser);
      expect(await cache.readUser(), isNull);

      const user = EduMindUser(
        id: 'u1',
        name: 'Arjith',
        email: 'a@example.com',
        subjects: ['DSA'],
      );
      await cache.saveUser(user);
      final restored = await cache.readUser();
      expect(restored?.email, 'a@example.com');

      await cache.saveJson('dashboard', {'score': 82});
      expect((await cache.readJson('dashboard'))?['score'], 82);

      await cache.clearUserScope();
      expect(await cache.readUser(), isNull);
      expect(await cache.readJson('dashboard'), isNull);
    });
  });

  group('TimezoneService', () {
    test('falls back safely to UTC when plugin unavailable in test', () async {
      final tz = await const TimezoneService().getIanaTimezone();
      expect(tz, 'UTC');
    });
  });

  group('Auto-tour eligibility', () {
    test('matches web rule (demo or < 7 days old without tourDoneAt)', () {
      final fresh = EduMindUser(
        id: 'u1',
        name: 'New',
        email: 'n@example.com',
        createdAt: DateTime.now().subtract(const Duration(days: 2)),
      );
      expect(fresh.shouldShowAutoTour, isTrue);

      final done = EduMindUser(
        id: 'u2',
        name: 'Done',
        email: 'd@example.com',
        createdAt: DateTime.now(),
        tourDoneAt: DateTime.now(),
      );
      expect(done.shouldShowAutoTour, isFalse);

      final old = EduMindUser(
        id: 'u3',
        name: 'Old',
        email: 'o@example.com',
        createdAt: DateTime.now().subtract(const Duration(days: 30)),
      );
      expect(old.shouldShowAutoTour, isFalse);

      const demo = EduMindUser(
        id: 'd1',
        name: 'Demo',
        email: 'demo@edumind.dev',
        isDemo: true,
      );
      expect(demo.shouldShowAutoTour, isTrue);
    });
  });

  testWidgets('Shows BootScreen while booting (never flashes Login)', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authStateProvider.overrideWith(_BootingAuthNotifier.new)],
        child: const EduMindApp(),
      ),
    );
    await tester.pump(const Duration(milliseconds: 16));

    expect(find.text('EduMind AI'), findsOneWidget);
    expect(find.text('Sign in'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump();
  });

  testWidgets('Shows LoginScreen when unauthenticated', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authStateProvider.overrideWith(_UnauthedNotifier.new)],
        child: const EduMindApp(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sign in'), findsWidgets);
    expect(find.text('Try demo account'), findsOneWidget);
    expect(find.text('Create account'), findsOneWidget);
  });
}

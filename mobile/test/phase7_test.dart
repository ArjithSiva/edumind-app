import 'package:edumind_app/models/user_model.dart';
import 'package:edumind_app/screens/me/about/about_screen.dart';
import 'package:edumind_app/screens/me/me_screen.dart';
import 'package:edumind_app/screens/me/settings/settings_screen.dart';
import 'package:edumind_app/state/auth_state.dart';
import 'package:edumind_app/theme/app_theme.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _AdminNotifier extends AuthNotifier {
  @override
  AuthState build() => const AuthState(
        status: AuthStatus.authenticated,
        user: EduMindUser(
          id: 'u1',
          name: 'Admin User',
          email: 'admin@edumind.dev',
          isAdmin: true,
          accessibility: AccessibilityPrefs(textSize: 'xl', reducedMotion: true),
        ),
      );
}

class _RegularNotifier extends AuthNotifier {
  @override
  AuthState build() => const AuthState(
        status: AuthStatus.authenticated,
        user: EduMindUser(
          id: 'u2',
          name: 'Student',
          email: 's@edumind.dev',
          isAdmin: false,
        ),
      );
}

void main() {
  testWidgets('SettingsScreen renders cleanly at 320px with XL text scale', (tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [authStateProvider.overrideWith(_AdminNotifier.new)],
        child: MaterialApp(
          theme: AppTheme.light(),
          builder: (ctx, child) => MediaQuery(
            data: MediaQuery.of(ctx).copyWith(textScaler: const TextScaler.linear(1.24)),
            child: child!,
          ),
          home: const SettingsScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Settings'), findsOneWidget);
    expect(find.text('Appearance'), findsOneWidget);
    expect(find.text('Daily study reminder'), findsOneWidget);
    expect(find.text('Accessibility'), findsOneWidget);
  });

  testWidgets('AboutScreen shows v2.0.0 and AI Data Notice', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: const AboutScreen(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('v2.0.0 (build 20000)'), findsOneWidget);
    expect(find.text('AI & Data Notice'), findsOneWidget);
  });

  testWidgets('MeScreen hides Owner Ops for regular users', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authStateProvider.overrideWith(_RegularNotifier.new)],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: SafeArea(child: MeScreen())),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Owner Ops'), findsNothing);
  });

  testWidgets('MeScreen shows Owner Ops for admins', (tester) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authStateProvider.overrideWith(_AdminNotifier.new)],
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: SafeArea(child: MeScreen())),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Owner Ops'), 150);
    expect(find.text('Owner Ops'), findsOneWidget);
  });
}

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../screens/auth/boot_screen.dart';
import '../screens/auth/login_screen.dart';
import '../screens/auth/onboarding_screen.dart';
import '../screens/auth/register_screen.dart';
import '../screens/auth/reset_password_screen.dart';
import '../screens/auth/verify_email_screen.dart';
import '../screens/library/library_screen.dart';
import '../screens/me/about/about_screen.dart';
import '../screens/me/career/career_screen.dart';
import '../screens/me/groups/groups_screen.dart';
import '../screens/me/insights/insights_screen.dart';
import '../screens/me/me_screen.dart';
import '../screens/me/notifications/notifications_screen.dart';
import '../screens/me/ops/ops_screen.dart';
import '../screens/me/settings/settings_screen.dart';
import '../screens/me/social/friends_screen.dart';
import '../screens/practice/practice_screen.dart';
import '../screens/shell_screen.dart';
import '../screens/today/today_screen.dart';
import '../screens/tutor/tutor_screen.dart';
import '../state/auth_state.dart';
import 'package:material_ui/material_ui.dart';

class _AuthRefreshNotifier extends ChangeNotifier {
  _AuthRefreshNotifier(Ref ref) {
    ref.listen<AuthState>(authStateProvider, (_, _) => notifyListeners());
  }
}

final appRouterProvider = Provider<GoRouter>((ref) {
  final refresh = _AuthRefreshNotifier(ref);
  ref.onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/boot',
    refreshListenable: refresh,
    redirect: (context, state) {
      final auth = ref.read(authStateProvider);
      final loc = state.matchedLocation;

      if (auth.status == AuthStatus.booting) {
        return loc == '/boot' ? null : '/boot';
      }

      const publicPaths = {'/login', '/register', '/reset-password'};
      final isPublic = publicPaths.contains(loc);

      if (auth.status == AuthStatus.unauthenticated) {
        return isPublic ? null : '/login';
      }

      // Authenticated
      if (loc == '/boot' || loc == '/login' || loc == '/register') {
        return '/today';
      }
      if (loc == '/me/ops' && !(auth.user?.isAdmin ?? false)) {
        return '/me';
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/boot',
        pageBuilder: (_, _) => const NoTransitionPage(child: BootScreen()),
      ),
      GoRoute(
        path: '/login',
        pageBuilder: (_, _) => const NoTransitionPage(child: LoginScreen()),
      ),
      GoRoute(
        path: '/register',
        pageBuilder: (_, _) => const NoTransitionPage(child: RegisterScreen()),
      ),
      GoRoute(
        path: '/reset-password',
        builder: (_, _) => const ResetPasswordScreen(),
      ),
      GoRoute(
        path: '/verify-email',
        builder: (_, _) => const VerifyEmailScreen(),
      ),
      GoRoute(
        path: '/onboarding',
        builder: (_, _) => const OnboardingScreen(),
      ),
      GoRoute(
        path: '/me/insights',
        builder: (_, _) => const InsightsScreen(),
      ),
      GoRoute(
        path: '/me/career',
        builder: (_, _) => const CareerScreen(),
      ),
      GoRoute(
        path: '/me/friends',
        builder: (_, _) => const FriendsScreen(),
      ),
      GoRoute(
        path: '/me/groups',
        builder: (_, _) => const GroupsScreen(),
      ),
      GoRoute(
        path: '/me/settings',
        builder: (_, _) => const SettingsScreen(),
      ),
      GoRoute(
        path: '/me/notifications',
        builder: (_, _) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/me/ops',
        builder: (_, _) => const OpsScreen(),
      ),
      GoRoute(
        path: '/me/about',
        builder: (_, _) => const AboutScreen(),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) {
          return ShellScreen(navigationShell: navigationShell);
        },
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/today',
                pageBuilder: (context, state) => const NoTransitionPage(
                  child: TodayScreen(),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/tutor',
                pageBuilder: (context, state) => const NoTransitionPage(
                  child: TutorScreen(),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/library',
                pageBuilder: (context, state) => const NoTransitionPage(
                  child: LibraryScreen(),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/practice',
                pageBuilder: (context, state) => const NoTransitionPage(
                  child: PracticeScreen(),
                ),
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/me',
                pageBuilder: (context, state) => const NoTransitionPage(
                  child: MeScreen(),
                ),
              ),
            ],
          ),
        ],
      ),
    ],
  );
});

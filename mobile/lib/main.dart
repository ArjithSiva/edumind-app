import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'config/app_config.dart';
import 'router/app_router.dart';
import 'state/auth_state.dart';
import 'state/providers.dart';
import 'theme/app_theme.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const ProviderScope(child: EduMindApp()));
}

class EduMindApp extends ConsumerWidget {
  const EduMindApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final router = ref.watch(appRouterProvider);
    final themeMode = ref.watch(themeModeProvider);
    final a11y = ref.watch(authStateProvider).user?.accessibility;

    final textScale = switch (a11y?.textSize) {
      'sm' => 0.92,
      'lg' => 1.12,
      'xl' => 1.24,
      _ => 1.0,
    };

    return MaterialApp.router(
      title: AppConfig.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: themeMode,
      routerConfig: router,
      builder: (context, child) {
        final media = MediaQuery.of(context);
        final effectiveScale = media.textScaler.scale(1.0) * textScale;
        return MediaQuery(
          data: media.copyWith(
            textScaler: TextScaler.linear(effectiveScale.clamp(0.85, 1.5)),
            disableAnimations: (a11y?.reducedMotion ?? false) || media.disableAnimations,
            highContrast: (a11y?.highContrast ?? false) || media.highContrast,
          ),
          child: child ?? const SizedBox.shrink(),
        );
      },
    );
  }
}

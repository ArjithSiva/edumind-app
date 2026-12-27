import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'config/app_config.dart';
import 'router/app_router.dart';
import 'services/api_client.dart';
import 'services/offline_cache.dart';
import 'state/auth_state.dart';
import 'state/theme_state.dart';
import 'theme/app_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final prefs = await SharedPreferences.getInstance();
  final cache = OfflineCache(prefs);
  final api = ApiClient();
  final authState = AuthState(api: api, cache: cache);
  final themeState = ThemeState(cache);

  // Trigger cold-boot session check asynchronously so splash paints immediately.
  authState.bootstrap();

  runApp(
    EduMindApp(
      api: api,
      cache: cache,
      authState: authState,
      themeState: themeState,
    ),
  );
}

class EduMindApp extends StatefulWidget {
  const EduMindApp({
    super.key,
    required this.api,
    required this.cache,
    required this.authState,
    required this.themeState,
  });

  final ApiClient api;
  final OfflineCache cache;
  final AuthState authState;
  final ThemeState themeState;

  @override
  State<EduMindApp> createState() => _EduMindAppState();
}

class _EduMindAppState extends State<EduMindApp> {
  late final GoRouter _router = buildAppRouter(widget.authState);

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<ApiClient>.value(value: widget.api),
        Provider<OfflineCache>.value(value: widget.cache),
        ChangeNotifierProvider<AuthState>.value(value: widget.authState),
        ChangeNotifierProvider<ThemeState>.value(value: widget.themeState),
      ],
      child: Consumer<ThemeState>(
        builder: (context, theme, _) {
          return MaterialApp.router(
            title: AppConfig.appName,
            debugShowCheckedModeBanner: false,
            themeMode: theme.mode,
            theme: AppTheme.light,
            darkTheme: AppTheme.dark,
            themeAnimationDuration: EduMotion.normal,
            themeAnimationCurve: EduMotion.easeOutExpo,
            routerConfig: _router,
          );
        },
      ),
    );
  }
}

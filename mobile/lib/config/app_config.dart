/// Compile-time configuration for EduMind AI mobile app.
///
/// Override the API base URL at build time with:
/// `flutter run --dart-define=API_BASE_URL=http://10.0.2.2:5000/api`
class AppConfig {
  const AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://edumind-app.vercel.app/api',
  );

  static const String appName = 'EduMind AI';
  static const String appVersion = '2.0.0';
  static const int versionCode = 20000;
  static const String authCookieName = 'edumind_token';
}

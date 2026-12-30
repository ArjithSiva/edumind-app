/// Compile-time configuration for EduMind AI mobile app.
class AppConfig {
  AppConfig._();

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://edumind-app-ten.vercel.app',
  );

  static const String appName = 'EduMind AI';
  static const String appVersion = '1.0.0';
  static const String githubReleasesUrl =
      'https://github.com/ArjithSiva/edumind-app/releases';
}

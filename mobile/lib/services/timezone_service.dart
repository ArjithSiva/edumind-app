import 'package:flutter_timezone/flutter_timezone.dart';

/// Resolves the device's IANA timezone (e.g. `Asia/Kolkata`).
///
/// Falls back safely to `UTC` in widget tests or unsupported platforms so
/// `server/src/services/activity.js` always receives a valid IANA name.
class TimezoneService {
  const TimezoneService();

  static String? _cached;

  Future<String> getIanaTimezone() async {
    if (_cached != null && _cached!.isNotEmpty) return _cached!;
    try {
      final tz = await FlutterTimezone.getLocalTimezone();
      final id = tz.identifier;
      if (id.isNotEmpty) {
        _cached = id;
        return id;
      }
    } catch (_) {
      // Ignore plugin errors in tests or unsupported environments.
    }
    return 'UTC';
  }
}

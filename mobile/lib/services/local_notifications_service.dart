import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

import 'timezone_service.dart';

/// Inexact local daily study/streak reminders (zero exact-alarm permissions).
class LocalNotificationsService {
  LocalNotificationsService({this.timezoneService = const TimezoneService()})
      : _plugin = FlutterLocalNotificationsPlugin();

  static const int _dailyReminderId = 2001;
  static const String _prefEnabledKey = 'edumind_local_reminder_enabled';
  static const String _channelId = 'edumind_study_reminders';

  final TimezoneService timezoneService;
  final FlutterLocalNotificationsPlugin _plugin;
  bool _initialized = false;

  Future<void> init() async {
    if (_initialized) return;
    _initialized = true;
    try {
      tz_data.initializeTimeZones();
      final iana = await timezoneService.getIanaTimezone();
      tz.setLocalLocation(tz.getLocation(iana));
    } catch (_) {
      try {
        tz.setLocalLocation(tz.UTC);
      } catch (_) {}
    }

    try {
      const settings = InitializationSettings(
        android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      );
      await _plugin.initialize(settings: settings);
    } catch (_) {
      // Ignore in widget tests / unsupported platforms.
    }
  }

  Future<bool> isEnabled() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool(_prefEnabledKey) ?? false;
  }

  Future<bool> requestPermission() async {
    await init();
    try {
      final android = _plugin
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      final granted = await android?.requestNotificationsPermission();
      return granted ?? true;
    } catch (_) {
      return false;
    }
  }

  Future<void> setDailyReminder({
    required bool enabled,
    int hour = 19,
    int minute = 0,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(_prefEnabledKey, enabled);
    await init();

    if (!enabled) {
      await cancelAll();
      return;
    }

    await requestPermission();
    final now = tz.TZDateTime.now(tz.local);
    var scheduled = tz.TZDateTime(tz.local, now.year, now.month, now.day, hour, minute);
    if (scheduled.isBefore(now)) {
      scheduled = scheduled.add(const Duration(days: 1));
    }

    const details = NotificationDetails(
      android: AndroidNotificationDetails(
        _channelId,
        'Study Reminders',
        channelDescription: 'Daily study and streak reminder notifications',
        importance: Importance.defaultImportance,
        priority: Priority.defaultPriority,
      ),
    );

    try {
      await _plugin.zonedSchedule(
        id: _dailyReminderId,
        title: 'Time for a quick EduMind session',
        body: 'Keep your streak going with a short quiz or flashcard review.',
        scheduledDate: scheduled,
        notificationDetails: details,
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
        matchDateTimeComponents: DateTimeComponents.time,
      );
    } catch (_) {
      // Ignore on unsupported platforms / tests.
    }
  }

  Future<void> cancelAll() async {
    try {
      await _plugin.cancelAll();
    } catch (_) {}
  }
}

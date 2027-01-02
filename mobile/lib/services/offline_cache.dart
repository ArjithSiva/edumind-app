import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../models/user_model.dart';

/// User-scoped offline cache backed by [SharedPreferences].
///
/// Demo sessions are never cached on disk. Call [clearUserScope] on logout,
/// `logout-all`, `401`, or when switching to/from a demo session.
class OfflineCache {
  static const String _userKey = 'edumind_cache_user';
  static const String _userPrefix = 'edumind_cache_u_';
  static const String _tourPrefix = 'edumind-tour-done:';
  static const String _focusTimerKey = 'edumind_active_focus_timer';
  static const String _localReminderKey = 'edumind_local_reminder_enabled';

  Future<void> saveUser(EduMindUser user) async {
    if (user.isDemo) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(user.toJson()));
  }

  Future<EduMindUser?> readUser() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_userKey);
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return EduMindUser.fromJson(decoded);
      }
    } catch (_) {
      await prefs.remove(_userKey);
    }
    return null;
  }

  Future<void> saveJson(String key, Map<String, dynamic> data) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('$_userPrefix$key', jsonEncode(data));
  }

  Future<Map<String, dynamic>?> readJson(String key) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString('$_userPrefix$key');
    if (raw == null || raw.isEmpty) return null;
    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) return decoded;
    } catch (_) {
      await prefs.remove('$_userPrefix$key');
    }
    return null;
  }

  Future<bool> isTourDoneLocally(String userId) async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getBool('$_tourPrefix$userId') ?? false;
  }

  Future<void> markTourDoneLocally(String userId) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('$_tourPrefix$userId', true);
  }

  Future<void> clearUserScope() async {
    final prefs = await SharedPreferences.getInstance();
    final keys = prefs.getKeys().toList();
    for (final k in keys) {
      if (k == _userKey ||
          k == _focusTimerKey ||
          k == _localReminderKey ||
          k.startsWith(_userPrefix) ||
          k.startsWith(_tourPrefix)) {
        await prefs.remove(k);
      }
    }
  }
}

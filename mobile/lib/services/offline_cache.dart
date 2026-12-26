import 'dart:convert';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';

/// Lightweight SharedPreferences cache for theme preference and offline fallback.
/// All user-scoped entries are wiped completely on logout / 401 expiry.
class OfflineCache {
  OfflineCache(this._prefs);

  final SharedPreferences _prefs;

  static const String _themeKey = 'edumind_theme_mode';
  static const String _tasksKey = 'edumind_cache_tasks';
  static const String _flashcardsKey = 'edumind_cache_flashcards';
  static const String _reviewQueueKey = 'edumind_cache_review_queue';
  static const String _notesKey = 'edumind_cache_notes';
  static const String _noteDetailsPrefix = 'edumind_cache_note_detail_';

  // ---- Theme preference (preserved across logout) ----
  ThemeMode getThemeMode() {
    switch (_prefs.getString(_themeKey)) {
      case 'light':
        return ThemeMode.light;
      case 'dark':
        return ThemeMode.dark;
      default:
        return ThemeMode.system;
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    final value = switch (mode) {
      ThemeMode.light => 'light',
      ThemeMode.dark => 'dark',
      ThemeMode.system => 'system',
    };
    await _prefs.setString(_themeKey, value);
  }

  // ---- Tasks cache ----
  Future<void> saveTasks(List<TaskItem> tasks) async {
    await _prefs.setString(
      _tasksKey,
      jsonEncode(tasks.map((t) => t.toJson()).toList()),
    );
  }

  List<TaskItem> readTasks() {
    final raw = _prefs.getString(_tasksKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .whereType<Map<String, dynamic>>()
          .map(TaskItem.fromJson)
          .toList();
    } catch (_) {
      return [];
    }
  }

  // ---- Flashcards cache + offline review queue ----
  Future<void> saveFlashcards(List<FlashcardItem> cards) async {
    await _prefs.setString(
      _flashcardsKey,
      jsonEncode(cards.map((c) => c.toJson()).toList()),
    );
  }

  List<FlashcardItem> readFlashcards() {
    final raw = _prefs.getString(_flashcardsKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .whereType<Map<String, dynamic>>()
          .map(FlashcardItem.fromJson)
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> enqueueReview(String cardId, int quality) async {
    final queue = readQueuedReviews();
    queue.add(
      QueuedFlashcardReview(
        cardId: cardId,
        quality: quality,
        queuedAt: DateTime.now(),
      ),
    );
    await _prefs.setString(
      _reviewQueueKey,
      jsonEncode(queue.map((r) => r.toJson()).toList()),
    );
  }

  List<QueuedFlashcardReview> readQueuedReviews() {
    final raw = _prefs.getString(_reviewQueueKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .whereType<Map<String, dynamic>>()
          .map(QueuedFlashcardReview.fromJson)
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> saveQueuedReviews(List<QueuedFlashcardReview> queue) async {
    if (queue.isEmpty) {
      await _prefs.remove(_reviewQueueKey);
    } else {
      await _prefs.setString(
        _reviewQueueKey,
        jsonEncode(queue.map((r) => r.toJson()).toList()),
      );
    }
  }

  // ---- Notes cache ----
  Future<void> saveNotes(List<NoteSummary> notes) async {
    await _prefs.setString(
      _notesKey,
      jsonEncode(notes.map((n) => n.toJson()).toList()),
    );
  }

  List<NoteSummary> readNotes() {
    final raw = _prefs.getString(_notesKey);
    if (raw == null || raw.isEmpty) return [];
    try {
      final list = jsonDecode(raw) as List<dynamic>;
      return list
          .whereType<Map<String, dynamic>>()
          .map(NoteSummary.fromJson)
          .toList();
    } catch (_) {
      return [];
    }
  }

  Future<void> saveNoteDetail(NoteDetail detail) async {
    await _prefs.setString(
      '$_noteDetailsPrefix${detail.id}',
      jsonEncode(detail.toJson()),
    );
  }

  NoteDetail? readNoteDetail(String id) {
    final raw = _prefs.getString('$_noteDetailsPrefix$id');
    if (raw == null || raw.isEmpty) return null;
    try {
      return NoteDetail.fromJson(jsonDecode(raw) as Map<String, dynamic>);
    } catch (_) {
      return null;
    }
  }

  /// Wipes every cached user record (called on sign out and 401 session expiry).
  Future<void> clearUserData() async {
    final keys = _prefs.getKeys().toList();
    for (final k in keys) {
      if (k == _themeKey) continue;
      if (k == _tasksKey ||
          k == _flashcardsKey ||
          k == _reviewQueueKey ||
          k == _notesKey ||
          k.startsWith(_noteDetailsPrefix)) {
        await _prefs.remove(k);
      }
    }
  }
}

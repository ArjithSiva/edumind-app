import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../config/app_config.dart';
import '../models/models.dart';

class ApiException implements Exception {
  final String message;
  final int? statusCode;
  final bool isNetworkError;

  const ApiException(
    this.message, {
    this.statusCode,
    this.isNetworkError = false,
  });

  bool get isUnauthorized => statusCode == 401;
  bool get isDemoRestricted => statusCode == 403;

  @override
  String toString() => message;
}

/// Abstract token storage so tests can run cleanly without platform channels.
abstract class TokenStore {
  Future<String?> readToken();
  Future<void> writeToken(String token);
  Future<void> deleteToken();
}

class SecureTokenStore implements TokenStore {
  SecureTokenStore([FlutterSecureStorage? storage])
      : _storage = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _storage;
  static const String _tokenKey = 'edumind_auth_token';

  @override
  Future<String?> readToken() => _storage.read(key: _tokenKey);

  @override
  Future<void> writeToken(String token) =>
      _storage.write(key: _tokenKey, value: token);

  @override
  Future<void> deleteToken() => _storage.delete(key: _tokenKey);
}

/// HTTP client wired 100% to EduMind AI's Express + MongoDB backend.
///
/// Auth flow verified from `server/src/middleware/auth.js` & `routes/auth.js`:
/// - `POST /api/auth/login`, `/register`, `/demo` set `edumind_token` cookie.
/// - `protect` middleware accepts EITHER `edumind_token` cookie OR
///   `Authorization: Bearer <token>`.
/// We extract `edumind_token` from `Set-Cookie`, persist it securely, and send
/// `Authorization: Bearer <token>` on every subsequent request.
class ApiClient {
  ApiClient({
    TokenStore? tokenStore,
    Dio? dio,
    this._onUnauthorized,
  })  : _tokenStore = tokenStore ?? SecureTokenStore(),
        _dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: AppConfig.apiBaseUrl,
                connectTimeout: const Duration(seconds: 15),
                receiveTimeout: const Duration(seconds: 45),
                sendTimeout: const Duration(seconds: 20),
                headers: const {'Content-Type': 'application/json'},
              ),
            ) {
    _dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _tokenStore.readToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          options.headers['X-Timezone'] = _localTimezone();
          handler.next(options);
        },
        onResponse: (response, handler) async {
          await _captureAuthCookie(response);
          handler.next(response);
        },
        onError: (err, handler) async {
          final path = err.requestOptions.path;
          final isAuthEndpoint = _authFormPaths.any((p) => path.contains(p));
          if (err.response?.statusCode == 401 && !isAuthEndpoint) {
            await _tokenStore.deleteToken();
            _onUnauthorized?.call();
          }
          handler.next(err);
        },
      ),
    );
  }

  static const String authCookieName = 'edumind_token';
  static const List<String> _authFormPaths = [
    '/auth/login',
    '/auth/me',
    '/auth/register',
    '/auth/demo',
    '/auth/password',
    '/auth/email',
  ];

  final TokenStore _tokenStore;
  final Dio _dio;
  void Function()? _onUnauthorized;

  set onUnauthorized(void Function()? callback) => _onUnauthorized = callback;

  Future<bool> hasStoredToken() async {
    final t = await _tokenStore.readToken();
    return t != null && t.isNotEmpty;
  }

  Future<void> clearToken() => _tokenStore.deleteToken();

  Future<void> _captureAuthCookie(Response<dynamic> response) async {
    final cookies = response.headers['set-cookie'];
    if (cookies == null || cookies.isEmpty) return;
    final token = extractCookieToken(cookies, authCookieName);
    if (token != null && token.isNotEmpty) {
      await _tokenStore.writeToken(token);
    }
  }

  /// Exposed for unit testing.
  static String? extractCookieToken(List<String> setCookies, String name) {
    for (final raw in setCookies) {
      final firstPart = raw.split(';').first.trim();
      final idx = firstPart.indexOf('=');
      if (idx == -1) continue;
      final key = firstPart.substring(0, idx).trim();
      if (key == name) {
        final value = firstPart.substring(idx + 1).trim();
        if (value.isEmpty) return null;
        return Uri.decodeComponent(value);
      }
    }
    return null;
  }

  String _localTimezone() {
    final tz = DateTime.now().timeZoneName;
    if (tz.contains('/')) return tz;
    return 'UTC';
  }

  ApiException _mapError(Object error) {
    if (error is ApiException) return error;
    if (error is DioException) {
      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.receiveTimeout ||
          error.type == DioExceptionType.sendTimeout) {
        return const ApiException(
          'The request timed out. Please try again.',
          isNetworkError: true,
        );
      }
      if (error.type == DioExceptionType.connectionError ||
          error.response == null) {
        return const ApiException(
          "Can't reach the server. Check your connection and try again.",
          isNetworkError: true,
        );
      }
      final data = error.response?.data;
      String message = 'Something went wrong. Try again.';
      if (data is Map<String, dynamic> && data['message'] is String) {
        message = data['message'] as String;
      }
      return ApiException(
        message,
        statusCode: error.response?.statusCode,
      );
    }
    return const ApiException('Something went wrong. Try again.');
  }

  Future<Map<String, dynamic>> _getMap(
    String path, {
    Map<String, dynamic>? queryParameters,
  }) async {
    try {
      final res = await _dio.get<dynamic>(
        path,
        queryParameters: queryParameters,
      );
      if (res.data is Map<String, dynamic>) {
        return res.data as Map<String, dynamic>;
      }
      return const {};
    } catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> _postMap(
    String path, {
    Map<String, dynamic>? data,
  }) async {
    try {
      final res = await _dio.post<dynamic>(path, data: data);
      if (res.data is Map<String, dynamic>) {
        return res.data as Map<String, dynamic>;
      }
      return const {};
    } catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> _patchMap(
    String path, {
    Map<String, dynamic>? data,
  }) async {
    try {
      final res = await _dio.patch<dynamic>(path, data: data);
      if (res.data is Map<String, dynamic>) {
        return res.data as Map<String, dynamic>;
      }
      return const {};
    } catch (e) {
      throw _mapError(e);
    }
  }

  Future<Map<String, dynamic>> _deleteMap(String path) async {
    try {
      final res = await _dio.delete<dynamic>(path);
      if (res.data is Map<String, dynamic>) {
        return res.data as Map<String, dynamic>;
      }
      return const {};
    } catch (e) {
      throw _mapError(e);
    }
  }

  // =========================================================================
  // Auth (/api/auth/*)
  // =========================================================================
  Future<UserProfile> getMe() async {
    final json = await _getMap('/api/auth/me');
    return UserProfile.fromJson(json['user'] as Map<String, dynamic>);
  }

  Future<UserProfile> login(String email, String password) async {
    final json = await _postMap('/api/auth/login', data: {
      'email': email.trim(),
      'password': password,
      'timezone': _localTimezone(),
    });
    return UserProfile.fromJson(json['user'] as Map<String, dynamic>);
  }

  Future<UserProfile> register({
    required String name,
    required String email,
    required String password,
  }) async {
    final json = await _postMap('/api/auth/register', data: {
      'name': name.trim(),
      'email': email.trim(),
      'password': password,
      'timezone': _localTimezone(),
    });
    return UserProfile.fromJson(json['user'] as Map<String, dynamic>);
  }

  Future<UserProfile> startDemo() async {
    final json = await _postMap('/api/auth/demo', data: {
      'timezone': _localTimezone(),
    });
    return UserProfile.fromJson(json['user'] as Map<String, dynamic>);
  }

  Future<void> logout() async {
    try {
      await _postMap('/api/auth/logout');
    } catch (_) {
      // Clear local session even if offline.
    } finally {
      await _tokenStore.deleteToken();
    }
  }

  // =========================================================================
  // Planner (/api/planner/*)
  // =========================================================================
  Future<List<TaskItem>> getPlannerTasks() async {
    final json = await _getMap('/api/planner');
    final list = json['tasks'] as List<dynamic>? ?? [];
    return list
        .whereType<Map<String, dynamic>>()
        .map(TaskItem.fromJson)
        .toList();
  }

  Future<TaskItem> createTask({
    required String title,
    String subject = 'General',
    String topic = '',
    int durationMinutes = 45,
    int priority = 2,
    DateTime? scheduledFor,
  }) async {
    final json = await _postMap('/api/planner/tasks', data: {
      'title': title.trim(),
      'subject': subject.trim().isEmpty ? 'General' : subject.trim(),
      'topic': topic.trim(),
      'durationMinutes': durationMinutes,
      'priority': priority,
      'scheduledFor': (scheduledFor ?? DateTime.now()).toIso8601String(),
    });
    return TaskItem.fromJson(json['task'] as Map<String, dynamic>);
  }

  Future<TaskItem> toggleTask(String taskId, bool completed) async {
    final json = await _patchMap('/api/planner/tasks/$taskId', data: {
      'completed': completed,
    });
    return TaskItem.fromJson(json['task'] as Map<String, dynamic>);
  }

  Future<void> deleteTask(String taskId) async {
    await _deleteMap('/api/planner/tasks/$taskId');
  }

  // =========================================================================
  // Notifications (/api/notifications/*)
  // =========================================================================
  Future<({List<NotificationItem> items, int unreadCount})>
      getNotifications() async {
    final json = await _getMap('/api/notifications', queryParameters: {
      'limit': 30,
    });
    final items = (json['items'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(NotificationItem.fromJson)
        .toList();
    final unread = (json['unreadCount'] is num)
        ? (json['unreadCount'] as num).toInt()
        : items.where((n) => !n.read).length;
    return (items: items, unreadCount: unread);
  }

  Future<void> markNotificationRead(String id) async {
    await _postMap('/api/notifications/$id/read');
  }

  Future<void> markAllNotificationsRead() async {
    await _postMap('/api/notifications/read-all');
  }

  Future<void> dismissNotification(String id) async {
    await _deleteMap('/api/notifications/$id');
  }

  Future<void> clearAllNotifications() async {
    await _deleteMap('/api/notifications');
  }

  // =========================================================================
  // Tutor (/api/tutor/*)
  // =========================================================================
  Future<List<TutorSession>> getTutorSessions() async {
    final json = await _getMap('/api/tutor/sessions');
    return (json['sessions'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(TutorSession.fromJson)
        .toList();
  }

  Future<List<TutorMessage>> getTutorMessages(String sessionId) async {
    final json = await _getMap('/api/tutor/sessions/$sessionId');
    return (json['messages'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(TutorMessage.fromJson)
        .toList();
  }

  Future<({String sessionId, String answer})> askTutor({
    required String question,
    String? sessionId,
    String? subject,
    String? topic,
  }) async {
    final body = <String, dynamic>{'question': question.trim()};
    if (sessionId != null && sessionId.isNotEmpty) {
      body['sessionId'] = sessionId;
    }
    if (subject != null && subject.trim().isNotEmpty) {
      body['subject'] = subject.trim();
    }
    if (topic != null && topic.trim().isNotEmpty) {
      body['topic'] = topic.trim();
    }
    final json = await _postMap('/api/tutor/ask', data: body);
    return (
      sessionId: (json['sessionId'] ?? sessionId ?? '').toString(),
      answer: (json['answer'] ?? '').toString(),
    );
  }

  Future<void> deleteTutorSession(String sessionId) async {
    await _deleteMap('/api/tutor/sessions/$sessionId');
  }

  // =========================================================================
  // Flashcards (/api/flashcards/*)
  // =========================================================================
  Future<List<FlashcardItem>> getFlashcards({int limit = 50}) async {
    final json = await _getMap('/api/flashcards', queryParameters: {
      'limit': limit,
    });
    return (json['items'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(FlashcardItem.fromJson)
        .toList();
  }

  Future<List<FlashcardSuggestion>> getFlashcardSuggestions({
    bool useAi = false,
  }) async {
    final json = await _getMap(
      '/api/flashcards/suggestions',
      queryParameters: useAi ? {'ai': '1'} : null,
    );
    return (json['suggestions'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(FlashcardSuggestion.fromJson)
        .toList();
  }

  Future<({List<GeneratedCardPreview> cards, String topicId})>
      generateFlashcards({
    required String topic,
    int count = 6,
    String? sourceText,
  }) async {
    final body = <String, dynamic>{
      'topic': topic.trim(),
      'count': count,
    };
    if (sourceText != null && sourceText.trim().isNotEmpty) {
      body['sourceText'] = sourceText.trim();
    }
    final json = await _postMap('/api/flashcards/generate', data: body);
    final cards = (json['cards'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(GeneratedCardPreview.fromJson)
        .toList();
    return (
      cards: cards,
      topicId: (json['topicId'] ?? 'general').toString(),
    );
  }

  Future<int> saveGeneratedFlashcards({
    required String topicId,
    required List<GeneratedCardPreview> cards,
  }) async {
    final json = await _postMap('/api/flashcards/bulk', data: {
      'topicId': topicId,
      'cards': cards.map((c) => c.toJson()).toList(),
    });
    return (json['saved'] is num) ? (json['saved'] as num).toInt() : cards.length;
  }

  Future<FlashcardItem> createFlashcard({
    required String front,
    required String back,
    String topicId = 'general',
  }) async {
    final json = await _postMap('/api/flashcards', data: {
      'front': front.trim(),
      'back': back.trim(),
      'subjectId': 'general',
      'topicId': topicId.trim().isEmpty ? 'general' : topicId.trim(),
    });
    return FlashcardItem.fromJson(json);
  }

  Future<FlashcardItem> reviewFlashcard(String cardId, int quality) async {
    final json = await _postMap('/api/flashcards/$cardId/review', data: {
      'quality': quality,
    });
    return FlashcardItem.fromJson(json['card'] as Map<String, dynamic>);
  }

  // =========================================================================
  // Notes (/api/notes/*)
  // =========================================================================
  Future<List<NoteSummary>> getNotes() async {
    final json = await _getMap('/api/notes');
    return (json['notes'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(NoteSummary.fromJson)
        .toList();
  }

  Future<NoteDetail> getNoteDetail(String id) async {
    final json = await _getMap('/api/notes/$id');
    return NoteDetail.fromJson(json['note'] as Map<String, dynamic>);
  }

  // =========================================================================
  // Quiz (/api/quiz/*)
  // =========================================================================
  Future<({String topic, String reason})> suggestQuizTopic() async {
    final json = await _getMap('/api/quiz/suggest-topic');
    return (
      topic: (json['topic'] ?? 'Fundamentals').toString(),
      reason: (json['reason'] ?? '').toString(),
    );
  }

  Future<Quiz> generateQuiz({
    required String topic,
    required String difficulty,
    required int count,
  }) async {
    final json = await _postMap('/api/quiz/generate', data: {
      'topic': topic.trim(),
      'difficulty': difficulty,
      'count': count,
      'questionType': 'mcq',
    });
    return Quiz.fromJson(json['quiz'] as Map<String, dynamic>);
  }

  Future<QuizSubmitResponse> submitQuiz({
    required String quizId,
    required List<int> answers,
    required int durationSeconds,
  }) async {
    final json = await _postMap('/api/quiz/$quizId/submit', data: {
      'answers': answers,
      'durationSeconds': durationSeconds,
    });
    return QuizSubmitResponse.fromJson(json);
  }

  Future<List<QuizAttempt>> getQuizHistory() async {
    final json = await _getMap('/api/quiz/history/all');
    return (json['attempts'] as List<dynamic>? ?? [])
        .whereType<Map<String, dynamic>>()
        .map(QuizAttempt.fromJson)
        .toList();
  }

  // =========================================================================
  // Progress (/api/progress)
  // =========================================================================
  Future<ProgressSummary> getProgress() async {
    final json = await _getMap('/api/progress');
    return ProgressSummary.fromJson(json);
  }
}

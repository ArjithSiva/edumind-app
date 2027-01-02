import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/practice_models.dart';
import '../state/auth_state.dart';
import '../state/providers.dart';

final savedQuestionsProvider = FutureProvider<List<SavedQuestionItem>>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final res = await client.dio.get<Map<String, dynamic>>('/quiz/saved');
    final data = res.data ?? const {};
    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('quiz_saved', data);
    }
    final raw = data['questions'];
    return raw is List
        ? raw.whereType<Map<String, dynamic>>().map(SavedQuestionItem.fromJson).toList()
        : const [];
  } catch (_) {
    final cached = await cache.readJson('quiz_saved');
    if (cached != null && cached['questions'] is List) {
      return (cached['questions'] as List)
          .whereType<Map<String, dynamic>>()
          .map(SavedQuestionItem.fromJson)
          .toList();
    }
    rethrow;
  }
});

final quizHistoryProvider = FutureProvider<List<QuizAttemptItem>>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final res = await client.dio.get<Map<String, dynamic>>('/quiz/history/all');
    final data = res.data ?? const {};
    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('quiz_history', data);
    }
    final raw = data['attempts'];
    return raw is List
        ? raw.whereType<Map<String, dynamic>>().map(QuizAttemptItem.fromJson).toList()
        : const [];
  } catch (_) {
    final cached = await cache.readJson('quiz_history');
    if (cached != null && cached['attempts'] is List) {
      return (cached['attempts'] as List)
          .whereType<Map<String, dynamic>>()
          .map(QuizAttemptItem.fromJson)
          .toList();
    }
    rethrow;
  }
});

final mockOverviewProvider = FutureProvider<MockOverviewSnapshot>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final res = await client.dio.get<Map<String, dynamic>>('/mock');
    final data = res.data ?? const {};
    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('mock_overview', data);
    }
    return _buildMockSnapshot(data, fromCache: false);
  } catch (_) {
    final cached = await cache.readJson('mock_overview');
    if (cached != null) return _buildMockSnapshot(cached, fromCache: true);
    rethrow;
  }
});

MockOverviewSnapshot _buildMockSnapshot(
  Map<String, dynamic> data, {
  required bool fromCache,
}) {
  final raw = data['sessions'];
  return MockOverviewSnapshot(
    sessions: raw is List
        ? raw.whereType<Map<String, dynamic>>().map(MockSessionItem.fromJson).toList()
        : const [],
    dailyLimit: (data['dailyLimit'] as num?)?.toInt() ?? 20,
    sessionsUsedToday: (data['sessionsUsedToday'] as num?)?.toInt() ?? 0,
    sessionsLeftToday: (data['sessionsLeftToday'] as num?)?.toInt() ?? 20,
    fromCache: fromCache,
  );
}

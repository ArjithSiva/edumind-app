import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/today_models.dart';
import '../state/auth_state.dart';
import '../state/providers.dart';

final dashboardProvider = FutureProvider<DashboardSnapshot>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final responses = await Future.wait([
      client.dio.get<Map<String, dynamic>>('/progress'),
      client.dio.get<Map<String, dynamic>>('/progress/activity'),
    ]);
    final progressData = responses[0].data ?? const {};
    final activityData = responses[1].data ?? const {};
    var dueCount = 0;
    try {
      final dueRes = await client.dio.get<Map<String, dynamic>>('/flashcards/due');
      final dueData = dueRes.data ?? const {};
      dueCount = dueData['cards'] is List
          ? (dueData['cards'] as List).length
          : (dueData['dueCount'] as num?)?.toInt() ?? 0;
    } catch (_) {
      dueCount = 0;
    }

    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('dashboard_progress', progressData);
      await cache.saveJson('dashboard_activity', activityData);
    }

    return _buildDashboard(progressData, activityData, dueCount, fromCache: false);
  } catch (_) {
    final cachedP = await cache.readJson('dashboard_progress');
    final cachedA = await cache.readJson('dashboard_activity');
    if (cachedP != null) {
      return _buildDashboard(cachedP, cachedA ?? const {}, 0, fromCache: true);
    }
    rethrow;
  }
});

DashboardSnapshot _buildDashboard(
  Map<String, dynamic> progress,
  Map<String, dynamic> activity,
  int dueFlashcards, {
  required bool fromCache,
}) {
  final weakRaw = progress['weakAreas'];
  final feedRaw = activity['feed'];
  return DashboardSnapshot(
    summary: ProgressSummary.fromJson(
      progress['summary'] is Map<String, dynamic>
          ? progress['summary'] as Map<String, dynamic>
          : null,
    ),
    weakAreas: weakRaw is List
        ? weakRaw.whereType<Map<String, dynamic>>().map(WeakTopic.fromJson).toList()
        : const [],
    feed: feedRaw is List
        ? feedRaw.whereType<Map<String, dynamic>>().map(ActivityItem.fromJson).toList()
        : const [],
    dueFlashcards: dueFlashcards,
    fromCache: fromCache,
  );
}

final plannerProvider = FutureProvider<PlannerSnapshot>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final res = await client.dio.get<Map<String, dynamic>>('/planner');
    final data = res.data ?? const {};
    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('planner', data);
    }
    return PlannerSnapshot.fromJson(data, fromCache: false);
  } catch (_) {
    final cached = await cache.readJson('planner');
    if (cached != null) {
      return PlannerSnapshot.fromJson(cached, fromCache: true);
    }
    rethrow;
  }
});

final assignmentsProvider = FutureProvider<({List<AssignmentItem> items, bool fromCache})>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final res = await client.dio.get<Map<String, dynamic>>('/assignments');
    final data = res.data ?? const {};
    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('assignments', data);
    }
    final raw = data['assignments'];
    final items = raw is List
        ? raw.whereType<Map<String, dynamic>>().map(AssignmentItem.fromJson).toList()
        : <AssignmentItem>[];
    return (items: items, fromCache: false);
  } catch (_) {
    final cached = await cache.readJson('assignments');
    if (cached != null) {
      final raw = cached['assignments'];
      final items = raw is List
          ? raw.whereType<Map<String, dynamic>>().map(AssignmentItem.fromJson).toList()
          : <AssignmentItem>[];
      return (items: items, fromCache: true);
    }
    rethrow;
  }
});

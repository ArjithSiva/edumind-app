import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/library_models.dart';
import '../state/auth_state.dart';
import '../state/providers.dart';

final notesListProvider = FutureProvider<({List<NoteSourceItem> items, bool fromCache})>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final res = await client.dio.get<Map<String, dynamic>>('/notes');
    final data = res.data ?? const {};
    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('notes_list', data);
    }
    final raw = data['notes'];
    final items = raw is List
        ? raw.whereType<Map<String, dynamic>>().map(NoteSourceItem.fromJson).toList()
        : <NoteSourceItem>[];
    return (items: items, fromCache: false);
  } catch (_) {
    final cached = await cache.readJson('notes_list');
    if (cached != null && cached['notes'] is List) {
      final items = (cached['notes'] as List)
          .whereType<Map<String, dynamic>>()
          .map(NoteSourceItem.fromJson)
          .toList();
      return (items: items, fromCache: true);
    }
    rethrow;
  }
});

final flashcardsProvider = FutureProvider<FlashcardsDueSnapshot>((ref) async {
  final epoch = ref.watch(sessionEpochProvider);
  final user = ref.read(authStateProvider).user;
  final cache = ref.read(offlineCacheProvider);
  final client = ref.read(apiClientProvider);

  try {
    final responses = await Future.wait([
      client.dio.get<Map<String, dynamic>>('/flashcards/due'),
      client.dio.get<Map<String, dynamic>>('/flashcards', queryParameters: {'limit': 50}),
    ]);
    final dueData = responses[0].data ?? const {};
    final allData = responses[1].data ?? const {};
    if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
      await cache.saveJson('flashcards_due', dueData);
      await cache.saveJson('flashcards_all', allData);
    }
    return _buildFlashcards(dueData, allData, fromCache: false);
  } catch (_) {
    final cachedDue = await cache.readJson('flashcards_due');
    final cachedAll = await cache.readJson('flashcards_all');
    if (cachedDue != null || cachedAll != null) {
      return _buildFlashcards(
        cachedDue ?? const {},
        cachedAll ?? const {},
        fromCache: true,
      );
    }
    rethrow;
  }
});

FlashcardsDueSnapshot _buildFlashcards(
  Map<String, dynamic> dueData,
  Map<String, dynamic> allData, {
  required bool fromCache,
}) {
  final dueRaw = dueData['cards'];
  final allRaw = allData['items'];
  return FlashcardsDueSnapshot(
    dueCount: (dueData['dueCount'] as num?)?.toInt() ?? 0,
    totalCount: (dueData['totalCount'] as num?)?.toInt() ?? 0,
    dueCards: dueRaw is List
        ? dueRaw.whereType<Map<String, dynamic>>().map(FlashcardItem.fromJson).toList()
        : const [],
    allCards: allRaw is List
        ? allRaw.whereType<Map<String, dynamic>>().map(FlashcardItem.fromJson).toList()
        : const [],
    fromCache: fromCache,
  );
}

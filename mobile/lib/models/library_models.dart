/// Extracts a deck slug from either a full shared URL or a bare slug.
String extractDeckSlug(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return '';
  final uri = Uri.tryParse(trimmed);
  if (uri != null && uri.pathSegments.isNotEmpty) {
    final idx = uri.pathSegments.indexOf('deck');
    if (idx != -1 && idx + 1 < uri.pathSegments.length) {
      return uri.pathSegments[idx + 1].trim();
    }
    return uri.pathSegments.last.trim();
  }
  return trimmed;
}

class NoteSourceItem {
  const NoteSourceItem({
    required this.id,
    required this.title,
    this.subjectId = 'general',
    this.extractedText = '',
    this.pageCount = 1,
    this.sourceKind = 'paste',
    this.createdAt,
  });

  final String id;
  final String title;
  final String subjectId;
  final String extractedText;
  final int pageCount;
  final String sourceKind;
  final DateTime? createdAt;

  factory NoteSourceItem.fromJson(Map<String, dynamic> json) {
    return NoteSourceItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? 'Untitled note').toString(),
      subjectId: (json['subjectId'] ?? 'general').toString(),
      extractedText: (json['extractedText'] ?? '').toString(),
      pageCount: (json['pageCount'] as num?)?.toInt() ?? 1,
      sourceKind: (json['sourceKind'] ?? 'paste').toString(),
      createdAt: json['createdAt'] != null ? DateTime.tryParse(json['createdAt'].toString()) : null,
    );
  }
}

class NoteArtefactItem {
  const NoteArtefactItem({
    required this.id,
    required this.kind,
    required this.payload,
    this.model,
  });

  final String id;
  final String kind;
  final dynamic payload;
  final String? model;

  factory NoteArtefactItem.fromJson(Map<String, dynamic> json) {
    return NoteArtefactItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      kind: (json['kind'] ?? '').toString(),
      payload: json['payload'],
      model: json['model']?.toString(),
    );
  }

  String toReadableMarkdown() {
    if (payload is String) return payload as String;
    if (payload is Map<String, dynamic>) {
      final map = payload as Map<String, dynamic>;
      if (map['markdown'] is String) return map['markdown'] as String;
      if (map['summary'] is String) return map['summary'] as String;
      if (map['items'] is List) return _formatList(map['items'] as List);
      if (map['points'] is List) return _formatList(map['points'] as List);
      return map.entries.map((e) => '**${e.key}**: ${e.value}').join('\n\n');
    }
    if (payload is List) return _formatList(payload as List);
    return payload?.toString() ?? '';
  }

  static String _formatList(List<dynamic> list) {
    final buf = StringBuffer();
    for (final item in list) {
      if (item is String) {
        buf.writeln('- $item');
      } else if (item is Map) {
        final m = item;
        if (m['term'] != null && m['definition'] != null) {
          buf.writeln('- **${m['term']}**: ${m['definition']}');
        } else if (m['front'] != null && m['back'] != null) {
          buf.writeln('- **Q:** ${m['front']}\n  **A:** ${m['back']}');
        } else if (m['question'] != null) {
          buf.writeln('- **Q:** ${m['question']}');
          if (m['answer'] != null) buf.writeln('  **A:** ${m['answer']}');
        } else if (m['text'] != null) {
          buf.writeln('- ${m['text']}');
        } else {
          buf.writeln('- ${m.values.join(" — ")}');
        }
      }
    }
    return buf.toString().trim();
  }
}

class FlashcardItem {
  const FlashcardItem({
    required this.id,
    required this.front,
    required this.back,
    this.subjectId = 'general',
    this.topicId = 'general',
    this.interval = 0,
    this.repetitions = 0,
    this.dueAt,
  });

  final String id;
  final String front;
  final String back;
  final String subjectId;
  final String topicId;
  final int interval;
  final int repetitions;
  final DateTime? dueAt;

  factory FlashcardItem.fromJson(Map<String, dynamic> json) {
    return FlashcardItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      front: (json['front'] ?? '').toString(),
      back: (json['back'] ?? '').toString(),
      subjectId: (json['subjectId'] ?? 'general').toString(),
      topicId: (json['topicId'] ?? 'general').toString(),
      interval: (json['interval'] as num?)?.toInt() ?? 0,
      repetitions: (json['repetitions'] as num?)?.toInt() ?? 0,
      dueAt: json['dueAt'] != null ? DateTime.tryParse(json['dueAt'].toString()) : null,
    );
  }
}

class FlashcardsDueSnapshot {
  const FlashcardsDueSnapshot({
    this.dueCount = 0,
    this.totalCount = 0,
    this.dueCards = const [],
    this.allCards = const [],
    this.fromCache = false,
  });

  final int dueCount;
  final int totalCount;
  final List<FlashcardItem> dueCards;
  final List<FlashcardItem> allCards;
  final bool fromCache;
}

class TutorResource {
  const TutorResource({required this.title, required this.url});

  final String title;
  final String url;

  factory TutorResource.fromJson(Map<String, dynamic> json) {
    return TutorResource(
      title: (json['title'] ?? json['label'] ?? 'Resource').toString(),
      url: (json['url'] ?? '').toString(),
    );
  }
}

class TutorSession {
  const TutorSession({
    required this.sessionId,
    required this.title,
    this.pinned = false,
    this.updatedAt,
    this.count = 0,
  });

  final String sessionId;
  final String title;
  final bool pinned;
  final DateTime? updatedAt;
  final int count;

  factory TutorSession.fromJson(Map<String, dynamic> json) {
    return TutorSession(
      sessionId: (json['sessionId'] ?? json['_id'] ?? '').toString(),
      title: (json['title'] ?? 'Untitled chat').toString(),
      pinned: json['pinned'] == true,
      updatedAt: json['updatedAt'] != null ? DateTime.tryParse(json['updatedAt'].toString()) : null,
      count: (json['count'] as num?)?.toInt() ?? 0,
    );
  }
}

class TutorMessage {
  const TutorMessage({
    required this.role,
    required this.content,
    this.id,
    this.provider,
    this.model,
    this.source,
    this.feedback,
    this.resources = const [],
    this.streaming = false,
    this.stopped = false,
  });

  final String? id;
  final String role; // 'user' | 'assistant'
  final String content;
  final String? provider;
  final String? model;
  final String? source; // 'ai' | 'offtopic'
  final String? feedback; // 'up' | 'down' | null
  final List<TutorResource> resources;
  final bool streaming;
  final bool stopped;

  bool get isUser => role == 'user';
  bool get isOfftopic => source == 'offtopic';

  String get displayContent =>
      content.replaceFirst(RegExp(r'^\[\[OFFTOPIC\]\]\s*', caseSensitive: false), '');

  TutorMessage copyWith({
    String? id,
    String? content,
    String? provider,
    String? model,
    String? source,
    String? feedback,
    List<TutorResource>? resources,
    bool? streaming,
    bool? stopped,
  }) {
    return TutorMessage(
      id: id ?? this.id,
      role: role,
      content: content ?? this.content,
      provider: provider ?? this.provider,
      model: model ?? this.model,
      source: source ?? this.source,
      feedback: feedback ?? this.feedback,
      resources: resources ?? this.resources,
      streaming: streaming ?? this.streaming,
      stopped: stopped ?? this.stopped,
    );
  }

  factory TutorMessage.fromJson(Map<String, dynamic> json) {
    final resRaw = json['resources'];
    return TutorMessage(
      id: json['_id']?.toString(),
      role: (json['role'] ?? 'assistant').toString(),
      content: (json['content'] ?? '').toString(),
      provider: json['provider']?.toString(),
      model: json['model']?.toString(),
      source: json['source']?.toString(),
      feedback: json['feedback']?.toString(),
      resources: resRaw is List
          ? resRaw.whereType<Map<String, dynamic>>().map(TutorResource.fromJson).toList()
          : const [],
    );
  }
}

class SseEvent {
  const SseEvent({required this.event, required this.data});

  final String event;
  final String data;
}

/// Converts Markdown + LaTeX tutor replies into clean spoken prose.
/// Mirrors `packages/shared/src/voice.js` and strips LaTeX delimiters.
String markdownToSpeech(String markdown) {
  var text = markdown.replaceFirst(RegExp(r'^\[\[OFFTOPIC\]\]\s*', caseSensitive: false), '');
  if (text.trim().isEmpty) return '';

  text = text.replaceAll(RegExp(r'```[\s\S]*?```'), ' code shown on screen. ');
  text = text.replaceAll(RegExp(r'\$\$[\s\S]*?\$\$'), ' formula shown on screen. ');
  text = text.replaceAllMapped(RegExp(r'\$([^$\n]+)\$'), (m) => m.group(1) ?? '');
  text = text.replaceAll(RegExp(r'^\s*\|.*\|\s*$', multiLine: true), ' ');
  text = text.replaceAllMapped(RegExp(r'\[([^\]]+)\]\([^)]+\)'), (m) => m.group(1) ?? '');
  text = text.replaceAll(RegExp(r'^\s{0,3}(?:#{1,6}|>|[-*+]|\d+\.)\s+', multiLine: true), '');
  text = text.replaceAllMapped(RegExp(r'`([^`]+)`'), (m) => m.group(1) ?? '');
  text = text.replaceAll(RegExp(r'(\*\*|__|\*|_|~~)'), '');
  return text.replaceAll(RegExp(r'\s+'), ' ').trim();
}

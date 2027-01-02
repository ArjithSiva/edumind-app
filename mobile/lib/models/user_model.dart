class AccessibilityPrefs {
  const AccessibilityPrefs({
    this.dyslexiaFont = false,
    this.textSize = 'md',
    this.highContrast = false,
    this.reducedMotion = false,
  });

  final bool dyslexiaFont;
  final String textSize;
  final bool highContrast;
  final bool reducedMotion;

  factory AccessibilityPrefs.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const AccessibilityPrefs();
    return AccessibilityPrefs(
      dyslexiaFont: json['dyslexiaFont'] == true,
      textSize: (json['textSize'] as String?) ?? 'md',
      highContrast: json['highContrast'] == true,
      reducedMotion: json['reducedMotion'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
        'dyslexiaFont': dyslexiaFont,
        'textSize': textSize,
        'highContrast': highContrast,
        'reducedMotion': reducedMotion,
      };
}

class EduMindUser {
  const EduMindUser({
    required this.id,
    required this.name,
    required this.email,
    this.username = '',
    this.avatarColor = '#2f5bea',
    this.avatarUrl = '',
    this.emailVerifiedAt,
    this.tourDoneAt,
    this.createdAt,
    this.role = 'student',
    this.institution = '',
    this.stream = 'engineering',
    this.programme = '',
    this.department = '',
    this.year = '',
    this.subjects = const [],
    this.learningStyle = '',
    this.dailyTargetMinutes = 45,
    this.timezone = 'UTC',
    this.streak = 0,
    this.longestStreak = 0,
    this.lastActiveDay,
    this.studyMinutes = 0,
    this.isDemo = false,
    this.isAdmin = false,
    this.accessibility = const AccessibilityPrefs(),
  });

  final String id;
  final String name;
  final String email;
  final String username;
  final String avatarColor;
  final String avatarUrl;
  final DateTime? emailVerifiedAt;
  final DateTime? tourDoneAt;
  final DateTime? createdAt;
  final String role;
  final String institution;
  final String stream;
  final String programme;
  final String department;
  final String year;
  final List<String> subjects;
  final String learningStyle;
  final int dailyTargetMinutes;
  final String timezone;
  final int streak;
  final int longestStreak;
  final String? lastActiveDay;
  final int studyMinutes;
  final bool isDemo;
  final bool isAdmin;
  final AccessibilityPrefs accessibility;

  bool get isEmailVerified => emailVerifiedAt != null;

  bool get shouldShowAutoTour {
    if (tourDoneAt != null) return false;
    if (isDemo) return true;
    final created = createdAt;
    if (created == null) return false;
    return DateTime.now().difference(created).inDays < 7;
  }

  factory EduMindUser.fromJson(Map<String, dynamic> json) {
    final rawSubjects = json['subjects'];
    return EduMindUser(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      username: (json['username'] ?? '').toString(),
      avatarColor: (json['avatarColor'] ?? '#2f5bea').toString(),
      avatarUrl: (json['avatarUrl'] ?? '').toString(),
      emailVerifiedAt: _parseDate(json['emailVerifiedAt']),
      tourDoneAt: _parseDate(json['tourDoneAt']),
      createdAt: _parseDate(json['createdAt']),
      role: (json['role'] ?? 'student').toString(),
      institution: (json['institution'] ?? '').toString(),
      stream: (json['stream'] ?? 'engineering').toString(),
      programme: (json['programme'] ?? '').toString(),
      department: (json['department'] ?? '').toString(),
      year: (json['year'] ?? '').toString(),
      subjects: rawSubjects is List
          ? rawSubjects.map((e) => e.toString()).where((s) => s.isNotEmpty).toList()
          : const [],
      learningStyle: (json['learningStyle'] ?? '').toString(),
      dailyTargetMinutes: (json['dailyTargetMinutes'] as num?)?.toInt() ?? 45,
      timezone: (json['timezone'] ?? 'UTC').toString(),
      streak: (json['streak'] as num?)?.toInt() ?? 0,
      longestStreak: (json['longestStreak'] as num?)?.toInt() ?? 0,
      lastActiveDay: json['lastActiveDay']?.toString(),
      studyMinutes: (json['studyMinutes'] as num?)?.toInt() ?? 0,
      isDemo: json['isDemo'] == true,
      isAdmin: json['isAdmin'] == true,
      accessibility: AccessibilityPrefs.fromJson(
        json['accessibility'] is Map<String, dynamic>
            ? json['accessibility'] as Map<String, dynamic>
            : null,
      ),
    );
  }

  Map<String, dynamic> toJson() => {
        '_id': id,
        'name': name,
        'email': email,
        'username': username,
        'avatarColor': avatarColor,
        'avatarUrl': avatarUrl,
        'emailVerifiedAt': emailVerifiedAt?.toIso8601String(),
        'tourDoneAt': tourDoneAt?.toIso8601String(),
        'createdAt': createdAt?.toIso8601String(),
        'role': role,
        'institution': institution,
        'stream': stream,
        'programme': programme,
        'department': department,
        'year': year,
        'subjects': subjects,
        'learningStyle': learningStyle,
        'dailyTargetMinutes': dailyTargetMinutes,
        'timezone': timezone,
        'streak': streak,
        'longestStreak': longestStreak,
        'lastActiveDay': lastActiveDay,
        'studyMinutes': studyMinutes,
        'isDemo': isDemo,
        'isAdmin': isAdmin,
        'accessibility': accessibility.toJson(),
      };

  static DateTime? _parseDate(dynamic v) {
    if (v == null) return null;
    return DateTime.tryParse(v.toString());
  }
}

class AiModelInfo {
  const AiModelInfo({
    required this.id,
    required this.provider,
    this.label,
    this.capabilities = const [],
    this.contextWindow,
  });

  final String id;
  final String provider;
  final String? label;
  final List<String> capabilities;
  final int? contextWindow;

  String get displayName => (label != null && label!.isNotEmpty) ? label! : id;

  String get selectionKey => '$provider::$id';

  factory AiModelInfo.fromJson(Map<String, dynamic> json) {
    final caps = json['capabilities'];
    return AiModelInfo(
      id: (json['id'] ?? '').toString(),
      provider: (json['provider'] ?? 'auto').toString(),
      label: json['label']?.toString() ?? json['name']?.toString(),
      capabilities: caps is List ? caps.map((e) => e.toString()).toList() : const [],
      contextWindow: (json['contextWindow'] as num?)?.toInt(),
    );
  }
}

class CatalogStream {
  const CatalogStream({
    required this.id,
    required this.name,
    required this.programmes,
  });

  final String id;
  final String name;
  final List<CatalogProgramme> programmes;

  factory CatalogStream.fromJson(Map<String, dynamic> json) {
    final raw = json['programmes'];
    return CatalogStream(
      id: (json['id'] ?? json['slug'] ?? '').toString(),
      name: (json['name'] ?? json['label'] ?? '').toString(),
      programmes: raw is List
          ? raw
              .whereType<Map<String, dynamic>>()
              .map(CatalogProgramme.fromJson)
              .toList()
          : const [],
    );
  }
}

class CatalogProgramme {
  const CatalogProgramme({
    required this.id,
    required this.name,
    required this.subjects,
  });

  final String id;
  final String name;
  final List<String> subjects;

  factory CatalogProgramme.fromJson(Map<String, dynamic> json) {
    final raw = json['subjects'];
    final subjects = <String>[];
    if (raw is List) {
      for (final item in raw) {
        if (item is String && item.isNotEmpty) {
          subjects.add(item);
        } else if (item is Map<String, dynamic>) {
          final n = (item['name'] ?? item['title'] ?? '').toString();
          if (n.isNotEmpty) subjects.add(n);
        }
      }
    }
    return CatalogProgramme(
      id: (json['id'] ?? json['slug'] ?? '').toString(),
      name: (json['name'] ?? json['label'] ?? '').toString(),
      subjects: subjects,
    );
  }
}

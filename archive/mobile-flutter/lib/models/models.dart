/// Data models matching EduMind AI Express + MongoDB JSON contracts.
library;

class UserProfile {
  final String id;
  final String name;
  final String email;
  final String username;
  final String role;
  final String stream;
  final String department;
  final int year;
  final List<String> subjects;
  final int streak;
  final int longestStreak;
  final int studyMinutes;
  final int dailyTargetMinutes;
  final bool isDemo;

  const UserProfile({
    required this.id,
    required this.name,
    required this.email,
    this.username = '',
    this.role = 'student',
    this.stream = 'engineering',
    this.department = 'General',
    this.year = 1,
    this.subjects = const [],
    this.streak = 0,
    this.longestStreak = 0,
    this.studyMinutes = 0,
    this.dailyTargetMinutes = 60,
    this.isDemo = false,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      name: (json['name'] ?? 'Student').toString(),
      email: (json['email'] ?? '').toString(),
      username: (json['username'] ?? '').toString(),
      role: (json['role'] ?? 'student').toString(),
      stream: (json['stream'] ?? 'engineering').toString(),
      department: (json['department'] ?? 'General').toString(),
      year: _toInt(json['year'], fallback: 1),
      subjects: (json['subjects'] as List<dynamic>? ?? [])
          .map((e) => e.toString())
          .toList(),
      streak: _toInt(json['streak']),
      longestStreak: _toInt(json['longestStreak']),
      studyMinutes: _toInt(json['studyMinutes']),
      dailyTargetMinutes: _toInt(json['dailyTargetMinutes'], fallback: 60),
      isDemo: json['isDemo'] == true,
    );
  }

  Map<String, dynamic> toJson() => {
        '_id': id,
        'name': name,
        'email': email,
        'username': username,
        'role': role,
        'stream': stream,
        'department': department,
        'year': year,
        'subjects': subjects,
        'streak': streak,
        'longestStreak': longestStreak,
        'studyMinutes': studyMinutes,
        'dailyTargetMinutes': dailyTargetMinutes,
        'isDemo': isDemo,
      };
}

class TaskItem {
  final String id;
  final String title;
  final String subject;
  final String topic;
  final DateTime? scheduledFor;
  final int durationMinutes;
  final int priority;
  final bool completed;
  final String note;

  const TaskItem({
    required this.id,
    required this.title,
    this.subject = 'General',
    this.topic = '',
    this.scheduledFor,
    this.durationMinutes = 45,
    this.priority = 2,
    this.completed = false,
    this.note = '',
  });

  TaskItem copyWith({bool? completed}) => TaskItem(
        id: id,
        title: title,
        subject: subject,
        topic: topic,
        scheduledFor: scheduledFor,
        durationMinutes: durationMinutes,
        priority: priority,
        completed: completed ?? this.completed,
        note: note,
      );

  factory TaskItem.fromJson(Map<String, dynamic> json) {
    return TaskItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      subject: (json['subject'] ?? 'General').toString(),
      topic: (json['topic'] ?? '').toString(),
      scheduledFor: json['scheduledFor'] != null
          ? DateTime.tryParse(json['scheduledFor'].toString())
          : null,
      durationMinutes: _toInt(json['durationMinutes'], fallback: 45),
      priority: _toInt(json['priority'], fallback: 2),
      completed: json['completed'] == true,
      note: (json['note'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        '_id': id,
        'title': title,
        'subject': subject,
        'topic': topic,
        'scheduledFor': scheduledFor?.toIso8601String(),
        'durationMinutes': durationMinutes,
        'priority': priority,
        'completed': completed,
        'note': note,
      };
}

class NotificationItem {
  final String id;
  final String title;
  final String body;
  final String kind;
  final bool read;
  final DateTime? createdAt;

  const NotificationItem({
    required this.id,
    required this.title,
    this.body = '',
    this.kind = 'info',
    this.read = false,
    this.createdAt,
  });

  NotificationItem copyWith({bool? read}) => NotificationItem(
        id: id,
        title: title,
        body: body,
        kind: kind,
        read: read ?? this.read,
        createdAt: createdAt,
      );

  factory NotificationItem.fromJson(Map<String, dynamic> json) {
    return NotificationItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? json['text'] ?? 'Notification').toString(),
      body: (json['body'] ?? json['message'] ?? '').toString(),
      kind: (json['kind'] ?? json['type'] ?? 'info').toString(),
      read: json['read'] == true,
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
    );
  }
}

class TutorSession {
  final String sessionId;
  final String title;
  final bool pinned;
  final DateTime? updatedAt;
  final int count;

  const TutorSession({
    required this.sessionId,
    required this.title,
    this.pinned = false,
    this.updatedAt,
    this.count = 0,
  });

  factory TutorSession.fromJson(Map<String, dynamic> json) {
    return TutorSession(
      sessionId: (json['sessionId'] ?? json['_id'] ?? '').toString(),
      title: (json['title'] ?? 'New chat').toString(),
      pinned: json['pinned'] == true,
      updatedAt: json['updatedAt'] != null
          ? DateTime.tryParse(json['updatedAt'].toString())
          : null,
      count: _toInt(json['count']),
    );
  }
}

class TutorMessage {
  final String id;
  final String role;
  final String content;
  final DateTime? createdAt;

  const TutorMessage({
    required this.id,
    required this.role,
    required this.content,
    this.createdAt,
  });

  factory TutorMessage.fromJson(Map<String, dynamic> json) {
    return TutorMessage(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      role: (json['role'] ?? 'assistant').toString(),
      content: (json['content'] ?? '').toString(),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
    );
  }
}

class FlashcardItem {
  final String id;
  final String front;
  final String back;
  final String subjectId;
  final String topicId;
  final DateTime? dueAt;
  final int interval;
  final int repetitions;
  final double ease;

  const FlashcardItem({
    required this.id,
    required this.front,
    required this.back,
    this.subjectId = 'general',
    this.topicId = 'general',
    this.dueAt,
    this.interval = 0,
    this.repetitions = 0,
    this.ease = 2.5,
  });

  bool get isDue => dueAt == null || !dueAt!.isAfter(DateTime.now());

  factory FlashcardItem.fromJson(Map<String, dynamic> json) {
    return FlashcardItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      front: (json['front'] ?? '').toString(),
      back: (json['back'] ?? '').toString(),
      subjectId: (json['subjectId'] ?? 'general').toString(),
      topicId: (json['topicId'] ?? 'general').toString(),
      dueAt: json['dueAt'] != null
          ? DateTime.tryParse(json['dueAt'].toString())
          : null,
      interval: _toInt(json['interval']),
      repetitions: _toInt(json['repetitions']),
      ease: (json['ease'] is num) ? (json['ease'] as num).toDouble() : 2.5,
    );
  }

  Map<String, dynamic> toJson() => {
        '_id': id,
        'front': front,
        'back': back,
        'subjectId': subjectId,
        'topicId': topicId,
        'dueAt': dueAt?.toIso8601String(),
        'interval': interval,
        'repetitions': repetitions,
        'ease': ease,
      };
}

class FlashcardSuggestion {
  final String topic;
  final String reason;
  final String source;

  const FlashcardSuggestion({
    required this.topic,
    this.reason = '',
    this.source = 'fallback',
  });

  factory FlashcardSuggestion.fromJson(Map<String, dynamic> json) {
    return FlashcardSuggestion(
      topic: (json['topic'] ?? '').toString(),
      reason: (json['reason'] ?? '').toString(),
      source: (json['source'] ?? 'fallback').toString(),
    );
  }
}

class GeneratedCardPreview {
  final String front;
  final String back;

  const GeneratedCardPreview({required this.front, required this.back});

  factory GeneratedCardPreview.fromJson(Map<String, dynamic> json) {
    return GeneratedCardPreview(
      front: (json['front'] ?? '').toString(),
      back: (json['back'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {'front': front, 'back': back};
}

class NoteSummary {
  final String id;
  final String title;
  final String subjectId;
  final int pageCount;
  final String sourceKind;
  final DateTime? createdAt;

  const NoteSummary({
    required this.id,
    required this.title,
    this.subjectId = 'general',
    this.pageCount = 1,
    this.sourceKind = 'paste',
    this.createdAt,
  });

  factory NoteSummary.fromJson(Map<String, dynamic> json) {
    return NoteSummary(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? 'Untitled note').toString(),
      subjectId: (json['subjectId'] ?? 'general').toString(),
      pageCount: _toInt(json['pageCount'], fallback: 1),
      sourceKind: (json['sourceKind'] ?? 'paste').toString(),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
        '_id': id,
        'title': title,
        'subjectId': subjectId,
        'pageCount': pageCount,
        'sourceKind': sourceKind,
        'createdAt': createdAt?.toIso8601String(),
      };
}

class NoteDetail {
  final String id;
  final String title;
  final String subjectId;
  final String extractedText;
  final int pageCount;
  final String sourceKind;
  final DateTime? createdAt;

  const NoteDetail({
    required this.id,
    required this.title,
    this.subjectId = 'general',
    this.extractedText = '',
    this.pageCount = 1,
    this.sourceKind = 'paste',
    this.createdAt,
  });

  factory NoteDetail.fromJson(Map<String, dynamic> json) {
    return NoteDetail(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? 'Untitled note').toString(),
      subjectId: (json['subjectId'] ?? 'general').toString(),
      extractedText: (json['extractedText'] ?? '').toString(),
      pageCount: _toInt(json['pageCount'], fallback: 1),
      sourceKind: (json['sourceKind'] ?? 'paste').toString(),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
    );
  }

  Map<String, dynamic> toJson() => {
        '_id': id,
        'title': title,
        'subjectId': subjectId,
        'extractedText': extractedText,
        'pageCount': pageCount,
        'sourceKind': sourceKind,
        'createdAt': createdAt?.toIso8601String(),
      };
}

class QuizQuestion {
  final String kind;
  final String q;
  final List<String> options;

  const QuizQuestion({
    this.kind = 'mcq',
    required this.q,
    this.options = const [],
  });

  factory QuizQuestion.fromJson(Map<String, dynamic> json) {
    return QuizQuestion(
      kind: (json['kind'] ?? 'mcq').toString(),
      q: (json['q'] ?? '').toString(),
      options: (json['options'] as List<dynamic>? ?? [])
          .map((e) => e.toString())
          .toList(),
    );
  }
}

class Quiz {
  final String id;
  final String topic;
  final String subject;
  final String difficulty;
  final List<QuizQuestion> questions;

  const Quiz({
    required this.id,
    required this.topic,
    required this.subject,
    required this.difficulty,
    this.questions = const [],
  });

  factory Quiz.fromJson(Map<String, dynamic> json) {
    return Quiz(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      topic: (json['topic'] ?? '').toString(),
      subject: (json['subject'] ?? 'General').toString(),
      difficulty: (json['difficulty'] ?? 'Medium').toString(),
      questions: (json['questions'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(QuizQuestion.fromJson)
          .toList(),
    );
  }
}

class QuizResultItem {
  final bool correct;
  final int? answerIndex;
  final String? correctText;
  final String explanation;

  const QuizResultItem({
    required this.correct,
    this.answerIndex,
    this.correctText,
    this.explanation = '',
  });

  factory QuizResultItem.fromJson(Map<String, dynamic> json) {
    return QuizResultItem(
      correct: json['correct'] == true,
      answerIndex: json['answerIndex'] is num
          ? (json['answerIndex'] as num).toInt()
          : null,
      correctText: json['correctText']?.toString(),
      explanation: (json['explanation'] ?? '').toString(),
    );
  }
}

class QuizSubmitResponse {
  final int score;
  final int total;
  final int percentage;
  final List<QuizResultItem> results;
  final String? scheduledTaskTitle;

  const QuizSubmitResponse({
    required this.score,
    required this.total,
    required this.percentage,
    required this.results,
    this.scheduledTaskTitle,
  });

  factory QuizSubmitResponse.fromJson(Map<String, dynamic> json) {
    final scheduled = json['scheduledTask'];
    return QuizSubmitResponse(
      score: _toInt(json['score']),
      total: _toInt(json['total']),
      percentage: _toInt(json['percentage']),
      results: (json['results'] as List<dynamic>? ?? [])
          .whereType<Map<String, dynamic>>()
          .map(QuizResultItem.fromJson)
          .toList(),
      scheduledTaskTitle: scheduled is Map<String, dynamic>
          ? scheduled['title']?.toString()
          : null,
    );
  }
}

class QuizAttempt {
  final String id;
  final String topic;
  final String subject;
  final int score;
  final int total;
  final int percentage;
  final DateTime? createdAt;

  const QuizAttempt({
    required this.id,
    required this.topic,
    required this.subject,
    required this.score,
    required this.total,
    required this.percentage,
    this.createdAt,
  });

  factory QuizAttempt.fromJson(Map<String, dynamic> json) {
    return QuizAttempt(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      topic: (json['topic'] ?? '').toString(),
      subject: (json['subject'] ?? 'General').toString(),
      score: _toInt(json['score']),
      total: _toInt(json['total']),
      percentage: _toInt(json['percentage']),
      createdAt: json['createdAt'] != null
          ? DateTime.tryParse(json['createdAt'].toString())
          : null,
    );
  }
}

class ProgressSummary {
  final int overall;
  final int quizAverage;
  final int quizzesCompleted;
  final double studyHours;
  final int tasksCompleted;
  final int tasksTotal;
  final int taskCompletionRate;
  final int streak;
  final int questionsAsked;

  const ProgressSummary({
    this.overall = 0,
    this.quizAverage = 0,
    this.quizzesCompleted = 0,
    this.studyHours = 0,
    this.tasksCompleted = 0,
    this.tasksTotal = 0,
    this.taskCompletionRate = 0,
    this.streak = 0,
    this.questionsAsked = 0,
  });

  factory ProgressSummary.fromJson(Map<String, dynamic> json) {
    final s = json['summary'] is Map<String, dynamic>
        ? json['summary'] as Map<String, dynamic>
        : json;
    return ProgressSummary(
      overall: _toInt(s['overall']),
      quizAverage: _toInt(s['quizAverage']),
      quizzesCompleted: _toInt(s['quizzesCompleted']),
      studyHours: (s['studyHours'] is num)
          ? (s['studyHours'] as num).toDouble()
          : 0.0,
      tasksCompleted: _toInt(s['tasksCompleted']),
      tasksTotal: _toInt(s['tasksTotal']),
      taskCompletionRate: _toInt(s['taskCompletionRate']),
      streak: _toInt(s['streak']),
      questionsAsked: _toInt(s['questionsAsked']),
    );
  }
}

class QueuedFlashcardReview {
  final String cardId;
  final int quality;
  final DateTime queuedAt;

  const QueuedFlashcardReview({
    required this.cardId,
    required this.quality,
    required this.queuedAt,
  });

  factory QueuedFlashcardReview.fromJson(Map<String, dynamic> json) {
    return QueuedFlashcardReview(
      cardId: (json['cardId'] ?? '').toString(),
      quality: _toInt(json['quality'], fallback: 3),
      queuedAt: DateTime.tryParse((json['queuedAt'] ?? '').toString()) ??
          DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'cardId': cardId,
        'quality': quality,
        'queuedAt': queuedAt.toIso8601String(),
      };
}

int _toInt(dynamic value, {int fallback = 0}) {
  if (value is int) return value;
  if (value is num) return value.round();
  if (value is String) return int.tryParse(value) ?? fallback;
  return fallback;
}

class ProgressSummary {
  const ProgressSummary({
    this.overall = 0,
    this.quizAverage = 0,
    this.quizzesCompleted = 0,
    this.studyHours = 0,
    this.weakAreaCount = 0,
    this.tasksCompleted = 0,
    this.tasksTotal = 0,
    this.taskCompletionRate = 0,
    this.streak = 0,
    this.questionsAsked = 0,
    this.assignments = 0,
  });

  final int overall;
  final int quizAverage;
  final int quizzesCompleted;
  final double studyHours;
  final int weakAreaCount;
  final int tasksCompleted;
  final int tasksTotal;
  final int taskCompletionRate;
  final int streak;
  final int questionsAsked;
  final int assignments;

  factory ProgressSummary.fromJson(Map<String, dynamic>? json) {
    if (json == null) return const ProgressSummary();
    return ProgressSummary(
      overall: (json['overall'] as num?)?.toInt() ?? 0,
      quizAverage: (json['quizAverage'] as num?)?.toInt() ?? 0,
      quizzesCompleted: (json['quizzesCompleted'] as num?)?.toInt() ?? 0,
      studyHours: (json['studyHours'] as num?)?.toDouble() ?? 0,
      weakAreaCount: (json['weakAreaCount'] as num?)?.toInt() ?? 0,
      tasksCompleted: (json['tasksCompleted'] as num?)?.toInt() ?? 0,
      tasksTotal: (json['tasksTotal'] as num?)?.toInt() ?? 0,
      taskCompletionRate: (json['taskCompletionRate'] as num?)?.toInt() ?? 0,
      streak: (json['streak'] as num?)?.toInt() ?? 0,
      questionsAsked: (json['questionsAsked'] as num?)?.toInt() ?? 0,
      assignments: (json['assignments'] as num?)?.toInt() ?? 0,
    );
  }
}

class WeakTopic {
  const WeakTopic({
    required this.topic,
    required this.average,
    this.subject = '',
    this.attempts = 0,
  });

  final String topic;
  final int average;
  final String subject;
  final int attempts;

  factory WeakTopic.fromJson(Map<String, dynamic> json) {
    return WeakTopic(
      topic: (json['topic'] ?? '').toString(),
      average: (json['average'] ?? json['avg'] as num? ?? 0) is num
          ? ((json['average'] ?? json['avg'] ?? 0) as num).round()
          : 0,
      subject: (json['subject'] ?? '').toString(),
      attempts: (json['attempts'] as num?)?.toInt() ?? 0,
    );
  }
}

class ActivityItem {
  const ActivityItem({
    required this.type,
    required this.text,
    this.at,
  });

  final String type;
  final String text;
  final DateTime? at;

  factory ActivityItem.fromJson(Map<String, dynamic> json) {
    return ActivityItem(
      type: (json['type'] ?? 'activity').toString(),
      text: (json['text'] ?? '').toString(),
      at: json['at'] != null ? DateTime.tryParse(json['at'].toString()) : null,
    );
  }
}

class DashboardSnapshot {
  const DashboardSnapshot({
    this.summary = const ProgressSummary(),
    this.weakAreas = const [],
    this.feed = const [],
    this.dueFlashcards = 0,
    this.fromCache = false,
  });

  final ProgressSummary summary;
  final List<WeakTopic> weakAreas;
  final List<ActivityItem> feed;
  final int dueFlashcards;
  final bool fromCache;
}

class PlannerGoal {
  const PlannerGoal({
    required this.id,
    required this.title,
    this.targetDate,
    this.progress = 0,
    this.status = 'active',
  });

  final String id;
  final String title;
  final DateTime? targetDate;
  final int progress;
  final String status;

  factory PlannerGoal.fromJson(Map<String, dynamic> json) {
    return PlannerGoal(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      targetDate: json['targetDate'] != null ? DateTime.tryParse(json['targetDate'].toString()) : null,
      progress: (json['progress'] as num?)?.toInt() ?? 0,
      status: (json['status'] ?? 'active').toString(),
    );
  }
}

class PlannerTask {
  const PlannerTask({
    required this.id,
    required this.title,
    this.subject = '',
    this.topic = '',
    this.scheduledFor,
    this.durationMinutes = 45,
    this.priority = 2,
    this.completed = false,
    this.autoScheduled = false,
    this.note = '',
  });

  final String id;
  final String title;
  final String subject;
  final String topic;
  final DateTime? scheduledFor;
  final int durationMinutes;
  final int priority;
  final bool completed;
  final bool autoScheduled;
  final String note;

  factory PlannerTask.fromJson(Map<String, dynamic> json) {
    return PlannerTask(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      subject: (json['subject'] ?? '').toString(),
      topic: (json['topic'] ?? '').toString(),
      scheduledFor: json['scheduledFor'] != null ? DateTime.tryParse(json['scheduledFor'].toString()) : null,
      durationMinutes: (json['durationMinutes'] as num?)?.toInt() ?? 45,
      priority: (json['priority'] as num?)?.toInt() ?? 2,
      completed: json['completed'] == true,
      autoScheduled: json['autoScheduled'] == true,
      note: (json['note'] ?? '').toString(),
    );
  }
}

class PlannerSnapshot {
  const PlannerSnapshot({
    this.goals = const [],
    this.tasks = const [],
    this.today = const [],
    this.focus,
    this.weakTopics = const [],
    this.fromCache = false,
  });

  final List<PlannerGoal> goals;
  final List<PlannerTask> tasks;
  final List<PlannerTask> today;
  final PlannerTask? focus;
  final List<WeakTopic> weakTopics;
  final bool fromCache;

  factory PlannerSnapshot.fromJson(Map<String, dynamic> json, {bool fromCache = false}) {
    final goalsRaw = json['goals'];
    final tasksRaw = json['tasks'];
    final todayRaw = json['today'];
    final weakRaw = json['weakTopics'];
    final focusRaw = json['focus'];
    return PlannerSnapshot(
      goals: goalsRaw is List
          ? goalsRaw.whereType<Map<String, dynamic>>().map(PlannerGoal.fromJson).toList()
          : const [],
      tasks: tasksRaw is List
          ? tasksRaw.whereType<Map<String, dynamic>>().map(PlannerTask.fromJson).toList()
          : const [],
      today: todayRaw is List
          ? todayRaw.whereType<Map<String, dynamic>>().map(PlannerTask.fromJson).toList()
          : const [],
      focus: focusRaw is Map<String, dynamic> ? PlannerTask.fromJson(focusRaw) : null,
      weakTopics: weakRaw is List
          ? weakRaw.whereType<Map<String, dynamic>>().map(WeakTopic.fromJson).toList()
          : const [],
      fromCache: fromCache,
    );
  }
}

class AssignmentItem {
  const AssignmentItem({
    required this.id,
    required this.title,
    this.subject = '',
    this.type = 'worksheet',
    this.difficulty = 'Medium',
    this.brief = '',
    this.content = '',
    this.status = 'assigned',
    this.dueDate,
    this.score,
    this.feedback = '',
    this.strengths = const [],
    this.improvements = const [],
  });

  final String id;
  final String title;
  final String subject;
  final String type;
  final String difficulty;
  final String brief;
  final String content;
  final String status;
  final DateTime? dueDate;
  final int? score;
  final String feedback;
  final List<String> strengths;
  final List<String> improvements;

  factory AssignmentItem.fromJson(Map<String, dynamic> json) {
    final sub = json['submission'] is Map<String, dynamic>
        ? json['submission'] as Map<String, dynamic>
        : null;
    return AssignmentItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      title: (json['title'] ?? '').toString(),
      subject: (json['subject'] ?? '').toString(),
      type: (json['type'] ?? 'worksheet').toString(),
      difficulty: (json['difficulty'] ?? 'Medium').toString(),
      brief: (json['brief'] ?? '').toString(),
      content: (json['content'] ?? '').toString(),
      status: (json['status'] ?? 'assigned').toString(),
      dueDate: json['dueDate'] != null ? DateTime.tryParse(json['dueDate'].toString()) : null,
      score: sub != null ? (sub['score'] as num?)?.toInt() : null,
      feedback: sub?['feedback']?.toString() ?? '',
      strengths: (sub?['strengths'] as List?)?.map((e) => e.toString()).toList() ?? const [],
      improvements: (sub?['improvements'] as List?)?.map((e) => e.toString()).toList() ?? const [],
    );
  }
}

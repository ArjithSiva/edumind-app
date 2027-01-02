class QuizQuestion {
  const QuizQuestion({
    required this.kind,
    required this.prompt,
    this.options = const [],
  });

  final String kind; // mcq | true-false | numerical | assertion-reason
  final String prompt;
  final List<String> options;

  factory QuizQuestion.fromJson(Map<String, dynamic> json) {
    final rawOpts = json['options'];
    return QuizQuestion(
      kind: (json['kind'] ?? 'mcq').toString(),
      prompt: (json['q'] ?? '').toString(),
      options: rawOpts is List ? rawOpts.map((e) => e.toString()).toList() : const [],
    );
  }
}

class ActiveQuiz {
  const ActiveQuiz({
    required this.id,
    required this.topic,
    required this.subject,
    required this.difficulty,
    required this.questions,
  });

  final String id;
  final String topic;
  final String subject;
  final String difficulty;
  final List<QuizQuestion> questions;

  factory ActiveQuiz.fromJson(Map<String, dynamic> json) {
    final rawQs = json['questions'];
    return ActiveQuiz(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      topic: (json['topic'] ?? '').toString(),
      subject: (json['subject'] ?? '').toString(),
      difficulty: (json['difficulty'] ?? 'Medium').toString(),
      questions: rawQs is List
          ? rawQs.whereType<Map<String, dynamic>>().map(QuizQuestion.fromJson).toList()
          : const [],
    );
  }
}

class QuizResultItem {
  const QuizResultItem({
    required this.correct,
    this.answerIndex,
    this.correctText,
    this.explanation = '',
  });

  final bool correct;
  final int? answerIndex;
  final String? correctText;
  final String explanation;

  factory QuizResultItem.fromJson(Map<String, dynamic> json) {
    return QuizResultItem(
      correct: json['correct'] == true,
      answerIndex: (json['answerIndex'] as num?)?.toInt(),
      correctText: json['correctText']?.toString(),
      explanation: (json['explanation'] ?? '').toString(),
    );
  }
}

class QuizSubmissionResult {
  const QuizSubmissionResult({
    required this.score,
    required this.total,
    required this.percentage,
    required this.results,
    this.scheduledTaskTitle,
  });

  final int score;
  final int total;
  final int percentage;
  final List<QuizResultItem> results;
  final String? scheduledTaskTitle;

  factory QuizSubmissionResult.fromJson(Map<String, dynamic> json) {
    final rawRes = json['results'];
    final scheduled = json['scheduledTask'];
    return QuizSubmissionResult(
      score: (json['score'] as num?)?.toInt() ?? 0,
      total: (json['total'] as num?)?.toInt() ?? 0,
      percentage: (json['percentage'] as num?)?.toInt() ?? 0,
      results: rawRes is List
          ? rawRes.whereType<Map<String, dynamic>>().map(QuizResultItem.fromJson).toList()
          : const [],
      scheduledTaskTitle: scheduled is Map<String, dynamic> ? scheduled['title']?.toString() : null,
    );
  }
}

class SavedQuestionItem {
  const SavedQuestionItem({
    required this.quizId,
    required this.index,
    required this.topic,
    required this.prompt,
    required this.answer,
    this.explanation = '',
  });

  final String quizId;
  final int index;
  final String topic;
  final String prompt;
  final String answer;
  final String explanation;

  factory SavedQuestionItem.fromJson(Map<String, dynamic> json) {
    return SavedQuestionItem(
      quizId: (json['quizId'] ?? '').toString(),
      index: (json['index'] as num?)?.toInt() ?? 0,
      topic: (json['topic'] ?? '').toString(),
      prompt: (json['q'] ?? '').toString(),
      answer: (json['answer'] ?? '').toString(),
      explanation: (json['explanation'] ?? '').toString(),
    );
  }
}

class QuizAttemptItem {
  const QuizAttemptItem({
    required this.id,
    required this.topic,
    required this.score,
    required this.total,
    required this.percentage,
    this.createdAt,
  });

  final String id;
  final String topic;
  final int score;
  final int total;
  final int percentage;
  final DateTime? createdAt;

  factory QuizAttemptItem.fromJson(Map<String, dynamic> json) {
    return QuizAttemptItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      topic: (json['topic'] ?? '').toString(),
      score: (json['score'] as num?)?.toInt() ?? 0,
      total: (json['total'] as num?)?.toInt() ?? 0,
      percentage: (json['percentage'] as num?)?.toInt() ?? 0,
      createdAt: json['createdAt'] != null ? DateTime.tryParse(json['createdAt'].toString()) : null,
    );
  }
}

class MockSessionItem {
  const MockSessionItem({
    required this.id,
    required this.kind,
    required this.status,
    this.subjectId = '',
    this.score = 0,
    this.total = 0,
    this.percentage = 0,
    this.expiresAt,
    this.createdAt,
    this.summary = '',
  });

  final String id;
  final String kind; // aptitude | exam | technical | hr
  final String status; // in_progress | submitted
  final String subjectId;
  final num score;
  final num total;
  final int percentage;
  final DateTime? expiresAt;
  final DateTime? createdAt;
  final String summary;

  bool get isSubmitted => status == 'submitted';
  bool get isInterview => kind == 'technical' || kind == 'hr';

  factory MockSessionItem.fromJson(Map<String, dynamic> json) {
    final report = json['report'] is Map<String, dynamic>
        ? json['report'] as Map<String, dynamic>
        : null;
    return MockSessionItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      kind: (json['kind'] ?? 'exam').toString(),
      status: (json['status'] ?? 'in_progress').toString(),
      subjectId: (json['subjectId'] ?? '').toString(),
      score: (json['score'] as num?) ?? 0,
      total: (json['total'] as num?) ?? 0,
      percentage: (json['percentage'] as num?)?.toInt() ?? 0,
      expiresAt: json['expiresAt'] != null ? DateTime.tryParse(json['expiresAt'].toString()) : null,
      createdAt: json['createdAt'] != null ? DateTime.tryParse(json['createdAt'].toString()) : null,
      summary: report?['summary']?.toString() ?? '',
    );
  }
}

class MockQuestionItem {
  const MockQuestionItem({
    required this.id,
    required this.index,
    required this.prompt,
    this.kind = 'exam',
    this.topicId = '',
    this.options = const [],
    this.userAnswer,
    this.markedForReview = false,
    this.answerKey,
    this.explanation,
    this.evalScore,
    this.evalFeedback,
    this.flaggedDisagree = false,
  });

  final String id;
  final int index;
  final String prompt;
  final String kind;
  final String topicId;
  final List<String> options;
  final dynamic userAnswer;
  final bool markedForReview;
  final int? answerKey;
  final String? explanation;
  final num? evalScore;
  final String? evalFeedback;
  final bool flaggedDisagree;

  bool get isAnswered {
    if (userAnswer == null) return false;
    if (userAnswer is int) return (userAnswer as int) >= 0;
    return userAnswer.toString().trim().isNotEmpty;
  }

  MockQuestionItem copyWith({
    dynamic userAnswer,
    bool? markedForReview,
    num? evalScore,
    String? evalFeedback,
    bool? flaggedDisagree,
  }) {
    return MockQuestionItem(
      id: id,
      index: index,
      prompt: prompt,
      kind: kind,
      topicId: topicId,
      options: options,
      userAnswer: userAnswer ?? this.userAnswer,
      markedForReview: markedForReview ?? this.markedForReview,
      answerKey: answerKey,
      explanation: explanation,
      evalScore: evalScore ?? this.evalScore,
      evalFeedback: evalFeedback ?? this.evalFeedback,
      flaggedDisagree: flaggedDisagree ?? this.flaggedDisagree,
    );
  }

  factory MockQuestionItem.fromJson(Map<String, dynamic> json) {
    final rawOpts = json['options'];
    final eval = json['evaluation'] is Map<String, dynamic>
        ? json['evaluation'] as Map<String, dynamic>
        : null;
    return MockQuestionItem(
      id: (json['_id'] ?? json['id'] ?? '').toString(),
      index: (json['index'] as num?)?.toInt() ?? 0,
      prompt: (json['prompt'] ?? '').toString(),
      kind: (json['kind'] ?? 'exam').toString(),
      topicId: (json['topicId'] ?? '').toString(),
      options: rawOpts is List ? rawOpts.map((e) => e.toString()).toList() : const [],
      userAnswer: json['userAnswer'],
      markedForReview: json['markedForReview'] == true,
      answerKey: (json['answerKey'] as num?)?.toInt(),
      explanation: json['explanation']?.toString(),
      evalScore: eval?['score'] as num?,
      evalFeedback: eval?['feedback']?.toString(),
      flaggedDisagree: json['flaggedDisagree'] == true,
    );
  }
}

class MockOverviewSnapshot {
  const MockOverviewSnapshot({
    this.sessions = const [],
    this.dailyLimit = 20,
    this.sessionsUsedToday = 0,
    this.sessionsLeftToday = 20,
    this.fromCache = false,
  });

  final List<MockSessionItem> sessions;
  final int dailyLimit;
  final int sessionsUsedToday;
  final int sessionsLeftToday;
  final bool fromCache;
}

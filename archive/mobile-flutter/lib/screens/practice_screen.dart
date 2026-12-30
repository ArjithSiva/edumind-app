import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../theme/app_theme.dart';
import '../widgets/common_widgets.dart';

class PracticeScreen extends StatefulWidget {
  const PracticeScreen({super.key});

  @override
  State<PracticeScreen> createState() => _PracticeScreenState();
}

class _PracticeScreenState extends State<PracticeScreen> {
  final _topicCtrl = TextEditingController();

  String _difficulty = 'Medium';
  int _count = 5;
  String? _suggestedTopic;
  bool _suggesting = false;
  bool _generating = false;

  Quiz? _activeQuiz;
  List<int> _answers = [];
  int _currentQuestion = 0;
  DateTime? _quizStartedAt;
  bool _submitting = false;
  QuizSubmitResponse? _result;

  List<QuizAttempt> _history = [];
  bool _loadingHistory = true;

  @override
  void initState() {
    super.initState();
    _loadHistory();
  }

  @override
  void dispose() {
    _topicCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadHistory() async {
    try {
      final list = await context.read<ApiClient>().getQuizHistory();
      if (!mounted) return;
      setState(() {
        _history = list;
        _loadingHistory = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _loadingHistory = false);
    }
  }

  Future<void> _suggestTopic() async {
    setState(() => _suggesting = true);
    try {
      final res = await context.read<ApiClient>().suggestQuizTopic();
      if (!mounted) return;
      setState(() {
        _suggestedTopic = res.topic;
        _topicCtrl.text = res.topic;
        _suggesting = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _suggesting = false);
      showErrorSnack(context, e.message);
    }
  }

  Future<void> _startQuiz() async {
    final topic = _topicCtrl.text.trim();
    if (topic.isEmpty) {
      showErrorSnack(context, 'Enter a topic or tap Suggest a topic.');
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() => _generating = true);
    try {
      final quiz = await context.read<ApiClient>().generateQuiz(
            topic: topic,
            difficulty: _difficulty,
            count: _count,
          );
      if (!mounted) return;
      setState(() {
        _activeQuiz = quiz;
        _answers = List<int>.filled(quiz.questions.length, -1);
        _currentQuestion = 0;
        _quizStartedAt = DateTime.now();
        _result = null;
        _generating = false;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _generating = false);
      showErrorSnack(context, e.message);
    }
  }

  Future<void> _submitQuiz() async {
    final quiz = _activeQuiz;
    if (quiz == null || _submitting) return;
    setState(() => _submitting = true);
    final elapsed = _quizStartedAt == null
        ? 0
        : DateTime.now().difference(_quizStartedAt!).inSeconds;
    try {
      final res = await context.read<ApiClient>().submitQuiz(
            quizId: quiz.id,
            answers: _answers,
            durationSeconds: elapsed,
          );
      if (!mounted) return;
      setState(() {
        _result = res;
        _submitting = false;
      });
      _loadHistory();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _submitting = false);
      showErrorSnack(context, e.message);
    }
  }

  void _exitQuiz() {
    setState(() {
      _activeQuiz = null;
      _result = null;
      _answers = [];
      _currentQuestion = 0;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (_activeQuiz != null && _result != null) {
      return _buildResultView(context, _activeQuiz!, _result!);
    }
    if (_activeQuiz != null) {
      return _buildQuizRunner(context, _activeQuiz!);
    }
    return _buildSetupView(context);
  }

  Widget _buildSetupView(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Practice')),
      body: RefreshIndicator(
        onRefresh: _loadHistory,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
          children: [
            EduCard(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    'Quiz Generator',
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: context.eduText,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Practice any topic with instant explanations.',
                    style: TextStyle(fontSize: 13, color: context.eduMuted),
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _topicCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Topic',
                      hintText: 'e.g. Recursion, SQL Joins, Kinematics',
                    ),
                  ),
                  const SizedBox(height: 10),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: ActionChip(
                      avatar: _suggesting
                          ? const SizedBox(
                              width: 14,
                              height: 14,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : Icon(
                              Icons.auto_awesome_rounded,
                              size: 16,
                              color: context.eduBrand,
                            ),
                      label: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 230),
                        child: Text(
                          _suggestedTopic == null
                              ? 'Suggest a topic'
                              : 'Suggested: $_suggestedTopic',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      onPressed: _suggesting ? null : _suggestTopic,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    'Difficulty',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: context.eduText2,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    children: ['Easy', 'Medium', 'Hard'].map((d) {
                      return ChoiceChip(
                        label: Text(d),
                        selected: _difficulty == d,
                        onSelected: (_) => setState(() => _difficulty = d),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 14),
                  Text(
                    'Questions',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: context.eduText2,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    children: [3, 5, 8, 10].map((c) {
                      return ChoiceChip(
                        label: Text('$c'),
                        selected: _count == c,
                        onSelected: (_) => setState(() => _count = c),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 18),
                  FilledButton.icon(
                    onPressed: _generating ? null : _startQuiz,
                    icon: _generating
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.play_arrow_rounded),
                    label: Text(
                      _generating ? 'Generating quiz...' : 'Start quiz',
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            Text(
              'Recent quizzes',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: context.eduText,
              ),
            ),
            const SizedBox(height: 10),
            if (_loadingHistory)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 28),
                child: Center(child: CircularProgressIndicator()),
              )
            else if (_history.isEmpty)
              const EduEmptyState(
                icon: Icons.quiz_outlined,
                title: 'No quizzes yet',
                subtitle: 'Your completed quiz scores will appear here.',
              )
            else
              ..._history.take(10).map((a) {
                final good = a.percentage >= 60;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: EduCard(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 12,
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                a.topic,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w600,
                                  color: context.eduText,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${a.subject} · ${a.score}/${a.total}',
                                style: TextStyle(
                                  fontSize: 12.5,
                                  color: context.eduMuted,
                                  fontFeatures: AppTheme.tabularNums,
                                ),
                              ),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: good
                                ? context.eduGreenSoft
                                : context.eduAmberSoft,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: Text(
                            '${a.percentage}%',
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: good ? context.eduGreen : context.eduAmber,
                              fontFeatures: AppTheme.tabularNums,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }),
          ],
        ),
      ),
    );
  }

  Widget _buildQuizRunner(BuildContext context, Quiz quiz) {
    final q = quiz.questions[_currentQuestion];
    final selected = _answers[_currentQuestion];
    final isLast = _currentQuestion == quiz.questions.length - 1;
    final progress = (_currentQuestion + 1) / quiz.questions.length;

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.close_rounded),
          onPressed: _exitQuiz,
        ),
        title: Text(
          quiz.topic,
          overflow: TextOverflow.ellipsis,
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        children: [
          LinearProgressIndicator(
            value: progress,
            minHeight: 6,
            borderRadius: BorderRadius.circular(99),
            backgroundColor: context.eduLine,
            color: context.eduBrand,
          ),
          const SizedBox(height: 10),
          Text(
            'Question ${_currentQuestion + 1} of ${quiz.questions.length}',
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: context.eduMuted,
              fontFeatures: AppTheme.tabularNums,
            ),
          ),
          const SizedBox(height: 12),
          EduCard(
            padding: const EdgeInsets.all(18),
            child: Text(
              q.q,
              style: TextStyle(
                fontSize: 16.5,
                fontWeight: FontWeight.w600,
                height: 1.45,
                color: context.eduText,
              ),
            ),
          ),
          const SizedBox(height: 14),
          ...List.generate(q.options.length, (idx) {
            final chosen = selected == idx;
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: EduCard(
                color: chosen ? context.eduBrandSoft : context.eduSurface,
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 14,
                ),
                onTap: () => setState(() => _answers[_currentQuestion] = idx),
                child: Row(
                  children: [
                    Container(
                      width: 24,
                      height: 24,
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: chosen ? context.eduBrand : Colors.transparent,
                        border: Border.all(
                          color: chosen
                              ? context.eduBrand
                              : context.eduLineStrong,
                          width: 1.5,
                        ),
                      ),
                      child: chosen
                          ? const Icon(
                              Icons.check_rounded,
                              size: 14,
                              color: Colors.white,
                            )
                          : null,
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        q.options[idx],
                        style: TextStyle(
                          fontSize: 14.5,
                          fontWeight:
                              chosen ? FontWeight.w600 : FontWeight.w400,
                          color: context.eduText,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
          const SizedBox(height: 16),
          Row(
            children: [
              if (_currentQuestion > 0)
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => setState(() => _currentQuestion--),
                    child: const Text('Previous'),
                  ),
                ),
              if (_currentQuestion > 0) const SizedBox(width: 10),
              Expanded(
                child: FilledButton(
                  onPressed: _submitting
                      ? null
                      : isLast
                          ? _submitQuiz
                          : () => setState(() => _currentQuestion++),
                  child: _submitting
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(isLast ? 'Submit quiz' : 'Next'),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildResultView(
    BuildContext context,
    Quiz quiz,
    QuizSubmitResponse res,
  ) {
    final passed = res.percentage >= 60;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Quiz results'),
        leading: IconButton(
          icon: const Icon(Icons.close_rounded),
          onPressed: _exitQuiz,
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        children: [
          Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: context.eduNavy,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              children: [
                Text(
                  '${res.percentage}%',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 40,
                    fontWeight: FontWeight.w800,
                    fontFeatures: AppTheme.tabularNums,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  '${res.score} of ${res.total} correct · ${quiz.topic}',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.8),
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 5,
                  ),
                  decoration: BoxDecoration(
                    color: passed ? EduColors.darkGreen : EduColors.darkAmber,
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    passed ? 'Solid grasp!' : 'Added to revision focus',
                    style: const TextStyle(
                      color: Color(0xFF0A0E1C),
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (res.scheduledTaskTitle != null) ...[
            const SizedBox(height: 12),
            EduNoticeBanner(
              icon: Icons.event_note_rounded,
              message: 'Scheduled revision task: ${res.scheduledTaskTitle}',
            ),
          ],
          const SizedBox(height: 18),
          ...List.generate(quiz.questions.length, (i) {
            final q = quiz.questions[i];
            final r = i < res.results.length ? res.results[i] : null;
            final ok = r?.correct == true;
            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: EduCard(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          ok
                              ? Icons.check_circle_rounded
                              : Icons.cancel_rounded,
                          color: ok ? context.eduGreen : context.eduRed,
                          size: 20,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            q.q,
                            style: TextStyle(
                              fontWeight: FontWeight.w600,
                              color: context.eduText,
                            ),
                          ),
                        ),
                      ],
                    ),
                    if (r != null &&
                        r.answerIndex != null &&
                        r.answerIndex! < q.options.length) ...[
                      const SizedBox(height: 6),
                      Text(
                        'Answer: ${q.options[r.answerIndex!]}',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: context.eduGreen,
                        ),
                      ),
                    ],
                    if (r != null && r.explanation.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        r.explanation,
                        style: TextStyle(
                          fontSize: 13,
                          color: context.eduText2,
                          height: 1.4,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            );
          }),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: _exitQuiz,
            child: const Text('Done'),
          ),
        ],
      ),
    );
  }
}

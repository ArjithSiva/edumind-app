import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../models/practice_models.dart';
import '../../state/auth_state.dart';
import '../../state/practice_providers.dart';
import '../../state/providers.dart';
import '../../state/today_providers.dart';
import '../../theme/app_theme.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/ai_data_notice.dart';
import '../../widgets/markdown_math_view.dart';
import '../../widgets/model_picker.dart';
import '../../widgets/primitives.dart';

class QuizTab extends ConsumerStatefulWidget {
  const QuizTab({super.key});

  @override
  ConsumerState<QuizTab> createState() => _QuizTabState();
}

class _QuizTabState extends ConsumerState<QuizTab> {
  final _topicCtrl = TextEditingController();
  String _difficulty = 'Medium';
  String _questionType = 'mcq';
  int _count = 5;
  bool _generating = false;
  bool _suggesting = false;
  bool _submitting = false;
  String? _error;

  ActiveQuiz? _activeQuiz;
  DateTime? _startedAt;
  final Map<int, dynamic> _answers = {};
  final Set<int> _bookmarked = {};
  QuizSubmissionResult? _result;

  @override
  void dispose() {
    _topicCtrl.dispose();
    super.dispose();
  }

  Future<void> _suggestTopic() async {
    setState(() {
      _suggesting = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/quiz/suggest-topic');
      final topic = res.data?['topic']?.toString() ?? '';
      if (topic.isNotEmpty) _topicCtrl.text = topic;
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not suggest a topic.'));
    } finally {
      if (mounted) setState(() => _suggesting = false);
    }
  }

  Future<void> _generate() async {
    setState(() {
      _generating = true;
      _error = null;
      _result = null;
      _answers.clear();
      _bookmarked.clear();
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/quiz/generate',
        data: {
          if (_topicCtrl.text.trim().isNotEmpty) 'topic': _topicCtrl.text.trim(),
          'difficulty': _difficulty,
          'count': _count,
          'questionType': _questionType,
        },
      );
      final raw = res.data?['quiz'];
      if (raw is Map<String, dynamic>) {
        setState(() {
          _activeQuiz = ActiveQuiz.fromJson(raw);
          _startedAt = DateTime.now();
        });
      }
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not generate quiz.'));
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _toggleBookmark(int index) async {
    final quiz = _activeQuiz;
    if (quiz == null) return;
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/quiz/${quiz.id}/bookmark',
        data: {'index': index},
      );
      final raw = res.data?['bookmarkedIndices'];
      if (raw is List && mounted) {
        setState(() {
          _bookmarked
            ..clear()
            ..addAll(raw.map((e) => (e as num).toInt()));
        });
      }
      ref.invalidate(savedQuestionsProvider);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not toggle bookmark.'));
    }
  }

  Future<void> _submitQuiz() async {
    final quiz = _activeQuiz;
    if (quiz == null) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final answerList = List.generate(quiz.questions.length, (i) {
        final q = quiz.questions[i];
        if (q.kind == 'numerical') return (_answers[i] ?? '').toString();
        return _answers[i] is int ? _answers[i] as int : -1;
      });
      final durationSec = _startedAt != null
          ? DateTime.now().difference(_startedAt!).inSeconds
          : 0;
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/quiz/${quiz.id}/submit',
        data: {'answers': answerList, 'durationSeconds': durationSec},
      );
      final result = QuizSubmissionResult.fromJson(res.data ?? const {});
      ref.invalidate(quizHistoryProvider);
      ref.invalidate(savedQuestionsProvider);
      ref.invalidate(dashboardProvider);
      ref.invalidate(plannerProvider);
      if (!mounted) return;
      setState(() => _result = result);
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not submit quiz.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<bool> _confirmLeaveQuiz() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Leave quiz?'),
        content: const Text('Your in-progress answers will be lost.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Stay')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Leave')),
        ],
      ),
    );
    return ok == true;
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final inActiveQuiz = _activeQuiz != null && _result == null;

    return PopScope(
      canPop: !inActiveQuiz,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop || !inActiveQuiz) return;
        final leave = await _confirmLeaveQuiz();
        if (leave && mounted) {
          setState(() => _activeQuiz = null);
        }
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null) ...[ErrorBanner(message: _error!), const SizedBox(height: 12)],
          if (_activeQuiz != null) ...[
            _buildQuizRunner(context, _activeQuiz!),
          ] else ...[
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text('Quick Quiz', style: Theme.of(context).textTheme.titleMedium),
                      const ModelPickerChip(),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _topicCtrl,
                    decoration: InputDecoration(
                      labelText: 'Topic',
                      hintText: 'e.g. Recursion, SQL Joins, Electrostatics',
                      suffixIcon: IconButton(
                        tooltip: 'Suggest weak topic',
                        onPressed: _suggesting ? null : _suggestTopic,
                        icon: Icon(
                          _suggesting ? LucideIcons.loader : LucideIcons.lightbulb,
                          size: 18,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Text('Question type', style: Theme.of(context).textTheme.labelMedium),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: const [
                      ('mcq', 'MCQ'),
                      ('true-false', 'True / False'),
                      ('numerical', 'Numerical'),
                      ('assertion-reason', 'Assertion-Reason'),
                    ].map((pair) {
                      return ChoiceChip(
                        label: Text(pair.$2),
                        selected: _questionType == pair.$1,
                        onSelected: (_) => setState(() => _questionType = pair.$1),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: ['Easy', 'Medium', 'Hard'].map((d) {
                      return ChoiceChip(
                        label: Text(d),
                        selected: _difficulty == d,
                        onSelected: (_) => setState(() => _difficulty = d),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [3, 5, 8, 10].map((c) {
                      return ChoiceChip(
                        label: Text('$c Qs'),
                        selected: _count == c,
                        onSelected: (_) => setState(() => _count = c),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: _generating ? null : _generate,
                    icon: const Icon(LucideIcons.sparkles, size: 16),
                    label: Text(_generating ? 'Generating quiz...' : 'Start quiz'),
                  ),
                  const SizedBox(height: 8),
                  const AiDataNotice(compact: true),
                ],
              ),
            ),
            const SizedBox(height: 14),
            _SavedQuestionsSection(tokens: t),
            const SizedBox(height: 14),
            const _QuizHistorySection(),
          ],
        ],
      ),
    );
  }

  Widget _buildQuizRunner(BuildContext context, ActiveQuiz quiz) {
    final t = context.tokens;
    final res = _result;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(quiz.topic, style: Theme.of(context).textTheme.titleLarge),
            ),
            TextButton(
              onPressed: () => setState(() {
                _activeQuiz = null;
                _result = null;
              }),
              child: Text(res != null ? 'Done' : 'Exit'),
            ),
          ],
        ),
        if (res != null) ...[
          const SizedBox(height: 8),
          SurfaceCard(
            color: res.percentage >= 60 ? t.successSoft : t.warningSoft,
            borderColor: (res.percentage >= 60 ? t.success : t.warning).withValues(alpha: 0.3),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${res.score}/${res.total} (${res.percentage}%)',
                  style: AppTheme.mono(
                    context,
                    fontSize: 22,
                    fontWeight: FontWeight.w700,
                    color: res.percentage >= 60 ? t.success : t.warning,
                  ),
                ),
                if (res.scheduledTaskTitle != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Revision task added to Planner: ${res.scheduledTaskTitle}',
                    style: TextStyle(color: t.warning, fontSize: 13, fontWeight: FontWeight.w600),
                  ),
                ],
              ],
            ),
          ),
        ],
        const SizedBox(height: 10),
        ...List.generate(quiz.questions.length, (i) {
          final q = quiz.questions[i];
          final qRes = res != null && i < res.results.length ? res.results[i] : null;
          final bookmarked = _bookmarked.contains(i);

          return Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      SoftBadge(label: 'Q${i + 1} · ${q.kind}'),
                      const Spacer(),
                      IconButton(
                        tooltip: bookmarked ? 'Remove bookmark' : 'Bookmark question',
                        onPressed: () => _toggleBookmark(i),
                        icon: Icon(
                          LucideIcons.bookmark,
                          size: 17,
                          color: bookmarked ? t.brand : t.textMuted,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  MarkdownMathView(data: q.prompt),
                  const SizedBox(height: 10),
                  if (q.kind == 'numerical')
                    TextField(
                      enabled: res == null,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
                      decoration: const InputDecoration(
                        labelText: 'Numerical answer',
                        hintText: 'Enter value...',
                      ),
                      onChanged: (v) => _answers[i] = v,
                    )
                  else
                    ...List.generate(q.options.length, (optIdx) {
                      final selected = _answers[i] == optIdx;
                      final isCorrectOpt = qRes != null && qRes.answerIndex == optIdx;
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 6),
                        child: SurfaceCard(
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          color: isCorrectOpt
                              ? t.successSoft
                              : selected
                                  ? t.brandSoft
                                  : t.surface,
                          borderColor: isCorrectOpt
                              ? t.success
                              : selected
                                  ? t.brand
                                  : t.border,
                          onTap: res != null ? null : () => setState(() => _answers[i] = optIdx),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Icon(
                                selected ? LucideIcons.circleCheck : LucideIcons.circle,
                                size: 17,
                                color: isCorrectOpt
                                    ? t.success
                                    : selected
                                        ? t.brand
                                        : t.textMuted,
                              ),
                              const SizedBox(width: 8),
                              Expanded(child: MarkdownMathView(data: q.options[optIdx])),
                            ],
                          ),
                        ),
                      );
                    }),
                  if (qRes != null) ...[
                    const SizedBox(height: 8),
                    SoftBadge(
                      label: qRes.correct ? 'Correct' : 'Incorrect',
                      backgroundColor: qRes.correct ? t.successSoft : t.dangerSoft,
                      foregroundColor: qRes.correct ? t.success : t.danger,
                    ),
                    if (qRes.correctText != null) ...[
                      const SizedBox(height: 4),
                      Text('Answer: ${qRes.correctText}', style: Theme.of(context).textTheme.bodySmall),
                    ],
                    if (qRes.explanation.isNotEmpty) ...[
                      const SizedBox(height: 6),
                      MarkdownMathView(data: qRes.explanation),
                    ],
                  ],
                ],
              ),
            ),
          );
        }),
        if (res == null)
          FilledButton(
            onPressed: _submitting ? null : _submitQuiz,
            child: Text(_submitting ? 'Grading...' : 'Submit quiz'),
          ),
      ],
    );
  }
}

class _SavedQuestionsSection extends ConsumerWidget {
  const _SavedQuestionsSection({required this.tokens});

  final EduMindTokens tokens;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final asyncSaved = ref.watch(savedQuestionsProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Saved questions', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        asyncSaved.when(
          loading: () => const SkeletonBox(height: 58),
          error: (_, _) => const Text('Could not load saved questions.'),
          data: (items) {
            if (items.isEmpty) {
              return Text('Bookmark quiz questions to build your revision bank.', style: Theme.of(context).textTheme.bodyMedium);
            }
            return Column(
              children: items.take(10).map((s) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: SurfaceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SoftBadge(label: s.topic),
                        const SizedBox(height: 6),
                        MarkdownMathView(data: s.prompt),
                        const SizedBox(height: 6),
                        Text('Answer: ${s.answer}', style: TextStyle(color: tokens.success, fontSize: 13, fontWeight: FontWeight.w600)),
                      ],
                    ),
                  ),
                );
              }).toList(),
            );
          },
        ),
      ],
    );
  }
}

class _QuizHistorySection extends ConsumerWidget {
  const _QuizHistorySection();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tokens;
    final asyncHist = ref.watch(quizHistoryProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Recent attempts', style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 8),
        asyncHist.when(
          loading: () => const SkeletonBox(height: 56),
          error: (_, _) => const Text('Could not load quiz history.'),
          data: (items) {
            if (items.isEmpty) {
              return Text('No quiz attempts yet.', style: Theme.of(context).textTheme.bodyMedium);
            }
            return Column(
              children: items.take(10).map((a) {
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: SurfaceCard(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(a.topic, maxLines: 1, overflow: TextOverflow.ellipsis, style: Theme.of(context).textTheme.titleSmall),
                        ),
                        Text(
                          '${a.score}/${a.total} (${a.percentage}%)',
                          style: AppTheme.mono(
                            context,
                            fontSize: 12.5,
                            color: a.percentage >= 60 ? t.success : t.warning,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              }).toList(),
            );
          },
        ),
      ],
    );
  }
}

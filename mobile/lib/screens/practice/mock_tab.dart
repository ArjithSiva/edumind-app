import 'dart:async';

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

class MockTab extends ConsumerStatefulWidget {
  const MockTab({super.key});

  @override
  ConsumerState<MockTab> createState() => _MockTabState();
}

class _MockTabState extends ConsumerState<MockTab> with WidgetsBindingObserver {
  final _subjectCtrl = TextEditingController(text: 'Data Structures');
  final _interviewCtrl = TextEditingController();
  String _kind = 'aptitude';
  String _difficulty = 'Medium';
  int _count = 5;
  int _durationMinutes = 10;
  bool _starting = false;
  bool _submitting = false;
  bool _autoSubmitFired = false;
  String? _error;

  MockSessionItem? _session;
  List<MockQuestionItem> _items = [];
  int _currentIndex = 0;
  DateTime? _endTime;
  int _remainingSeconds = 0;
  Timer? _ticker;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _ticker?.cancel();
    _subjectCtrl.dispose();
    _interviewCtrl.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _recomputeClock();
  }

  void _startClock(DateTime? expiresAt) {
    _ticker?.cancel();
    _autoSubmitFired = false;
    _endTime = expiresAt;
    if (expiresAt == null) return;
    _recomputeClock();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _recomputeClock());
  }

  void _recomputeClock() {
    final end = _endTime;
    final session = _session;
    if (end == null || session == null || session.isSubmitted) return;
    final left = end.difference(DateTime.now()).inSeconds;
    if (left <= 0) {
      _ticker?.cancel();
      if (mounted) setState(() => _remainingSeconds = 0);
      if (!_autoSubmitFired) {
        _autoSubmitFired = true;
        _submitSession();
      }
    } else if (mounted) {
      setState(() => _remainingSeconds = left);
    }
  }

  Future<void> _startSession() async {
    setState(() {
      _starting = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/mock/sessions',
        data: {
          'kind': _kind,
          'subjectId': _subjectCtrl.text.trim().isEmpty ? 'General' : _subjectCtrl.text.trim(),
          'roleId': _subjectCtrl.text.trim().isEmpty ? 'Software Engineering' : _subjectCtrl.text.trim(),
          'count': _count,
          'durationMinutes': _durationMinutes,
          'difficulty': _difficulty,
          'negativeMarking': false,
          'includeVerbalLogical': true,
        },
      );
      final data = res.data!;
      final session = MockSessionItem.fromJson(data['session'] as Map<String, dynamic>);
      final rawItems = data['items'] as List? ?? const [];
      setState(() {
        _session = session;
        _items = rawItems.whereType<Map<String, dynamic>>().map(MockQuestionItem.fromJson).toList();
        _currentIndex = 0;
        _interviewCtrl.clear();
      });
      _startClock(session.isSubmitted ? null : session.expiresAt);
      ref.invalidate(mockOverviewProvider);
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not start mock session.'));
    } finally {
      if (mounted) setState(() => _starting = false);
    }
  }

  Future<void> _openExistingSession(String id) async {
    setState(() => _error = null);
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/mock/sessions/$id');
      final data = res.data!;
      final session = MockSessionItem.fromJson(data['session'] as Map<String, dynamic>);
      final rawItems = data['items'] as List? ?? const [];
      setState(() {
        _session = session;
        _items = rawItems.whereType<Map<String, dynamic>>().map(MockQuestionItem.fromJson).toList();
        _currentIndex = 0;
      });
      _startClock(session.isSubmitted ? null : session.expiresAt);
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not load session.'));
    }
  }

  Future<void> _saveMcqAnswer(int index, {int? answer, bool? marked}) async {
    final session = _session;
    if (session == null || session.isSubmitted) return;
    final current = _items[index];
    setState(() {
      _items[index] = current.copyWith(
        userAnswer: answer ?? current.userAnswer,
        markedForReview: marked ?? current.markedForReview,
      );
    });
    try {
      await ref.read(apiClientProvider).dio.patch<void>(
        '/mock/sessions/${session.id}/answer',
        data: {
          'itemIndex': current.index,
          'answer': ?answer,
          'markedForReview': ?marked,
        },
      );
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not save answer.'));
    }
  }

  Future<void> _submitInterviewAnswer() async {
    final session = _session;
    if (session == null || session.isSubmitted) return;
    final text = _interviewCtrl.text.trim();
    if (text.length < 10) {
      setState(() => _error = 'Write at least 10 characters for your answer.');
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final current = _items[_currentIndex];
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/mock/sessions/${session.id}/interview-answer',
        data: {'itemIndex': current.index, 'answer': text, 'timeSpentMs': 0},
      );
      final data = res.data!;
      final evaluated = MockQuestionItem.fromJson(data['evaluatedItem'] as Map<String, dynamic>);
      final nextRaw = data['nextItem'];
      setState(() {
        _items[_currentIndex] = evaluated;
        _interviewCtrl.clear();
        if (nextRaw is Map<String, dynamic>) {
          _items.add(MockQuestionItem.fromJson(nextRaw));
          _currentIndex = _items.length - 1;
        }
      });
      if (data['done'] == true) {
        await _submitSession();
      }
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not evaluate answer.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _submitSession() async {
    final session = _session;
    if (session == null || _submitting && session.isSubmitted) return;
    _ticker?.cancel();
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
            '/mock/sessions/${session.id}/submit',
          );
      final data = res.data!;
      final updated = MockSessionItem.fromJson(data['session'] as Map<String, dynamic>);
      final rawItems = data['items'] as List? ?? const [];
      ref.invalidate(mockOverviewProvider);
      ref.invalidate(dashboardProvider);
      ref.invalidate(plannerProvider);
      if (!mounted) return;
      setState(() {
        _session = updated;
        _items = rawItems.whereType<Map<String, dynamic>>().map(MockQuestionItem.fromJson).toList();
        _endTime = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not submit session.'));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _flagItem(MockQuestionItem item) async {
    try {
      await ref.read(apiClientProvider).dio.post<void>(
        '/mock/items/${item.id}/flag',
        data: {'reason': 'User disagreed with grade'},
      );
      final idx = _items.indexWhere((x) => x.id == item.id);
      if (idx != -1 && mounted) {
        setState(() => _items[idx] = item.copyWith(flaggedDisagree: true));
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not flag question.'));
    }
  }

  void _openPaletteSheet() {
    showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text('Question palette', style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 6),
            Text(
              'Tap any item to jump. States use both icons and labels.',
              style: Theme.of(context).textTheme.bodySmall,
            ),
            const SizedBox(height: 12),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: List.generate(_items.length, (i) {
                final it = _items[i];
                final isCurrent = i == _currentIndex;
                final icon = it.markedForReview
                    ? LucideIcons.flag
                    : it.isAnswered
                        ? LucideIcons.check
                        : LucideIcons.circle;
                final label = it.markedForReview
                    ? 'Q${i + 1} Flag'
                    : it.isAnswered
                        ? 'Q${i + 1} Done'
                        : 'Q${i + 1}';
                return isCurrent
                    ? FilledButton.icon(
                        onPressed: () {
                          setState(() => _currentIndex = i);
                          Navigator.of(ctx).pop();
                        },
                        icon: Icon(icon, size: 14),
                        label: Text(label),
                        style: FilledButton.styleFrom(minimumSize: const Size(0, 40)),
                      )
                    : OutlinedButton.icon(
                        onPressed: () {
                          setState(() => _currentIndex = i);
                          Navigator.of(ctx).pop();
                        },
                        icon: Icon(icon, size: 14),
                        label: Text(label),
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40)),
                      );
              }),
            ),
          ],
        ),
      ),
    );
  }

  String _formatClock(int sec) {
    final safe = sec.clamp(0, 99 * 3600);
    final m = (safe ~/ 60).toString().padLeft(2, '0');
    final s = (safe % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final session = _session;
    final inProgress = session != null && !session.isSubmitted;

    return PopScope(
      canPop: !inProgress,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop || !inProgress) return;
        final leave = await showDialog<bool>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Leave active mock?'),
            content: const Text('You can reopen it from Recent mocks before time expires.'),
            actions: [
              TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Stay')),
              FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Leave')),
            ],
          ),
        );
        if (leave == true && mounted) {
          _ticker?.cancel();
          setState(() => _session = null);
        }
      },
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (_error != null) ...[ErrorBanner(message: _error!), const SizedBox(height: 12)],
          if (session != null && _items.isNotEmpty) ...[
            _buildRunner(context, session),
          ] else ...[
            _buildLauncher(context, t),
          ],
        ],
      ),
    );
  }

  Widget _buildLauncher(BuildContext context, EduMindTokens t) {
    final asyncMock = ref.watch(mockOverviewProvider);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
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
                  Text('Mock Arena', style: Theme.of(context).textTheme.titleMedium),
                  const ModelPickerChip(),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: const [
                  ('aptitude', 'Aptitude'),
                  ('exam', 'Timed Exam'),
                  ('technical', 'Technical'),
                  ('hr', 'HR STAR'),
                ].map((pair) {
                  return ChoiceChip(
                    label: Text(pair.$2),
                    selected: _kind == pair.$1,
                    onSelected: (_) => setState(() => _kind = pair.$1),
                  );
                }).toList(),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _subjectCtrl,
                decoration: InputDecoration(
                  labelText: _kind == 'technical' || _kind == 'hr' ? 'Target role' : 'Subject',
                ),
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
                children: [3, 5, 10].map((c) {
                  return ChoiceChip(
                    label: Text('$c Qs'),
                    selected: _count == c,
                    onSelected: (_) => setState(() => _count = c),
                  );
                }).toList(),
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [5, 10, 20].map((m) {
                  return ChoiceChip(
                    label: Text('${m}m'),
                    selected: _durationMinutes == m,
                    onSelected: (_) => setState(() => _durationMinutes = m),
                  );
                }).toList(),
              ),
              const SizedBox(height: 12),
              FilledButton.icon(
                onPressed: _starting ? null : _startSession,
                icon: const Icon(LucideIcons.play, size: 16),
                label: Text(_starting ? 'Starting...' : 'Start mock session'),
              ),
              const SizedBox(height: 8),
              const AiDataNotice(compact: true),
            ],
          ),
        ),
        const SizedBox(height: 14),
        asyncMock.when(
          loading: () => const SkeletonBox(height: 60),
          error: (_, _) => const Text('Could not load mock history.'),
          data: (overview) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(child: Text('Recent mocks', style: Theme.of(context).textTheme.titleMedium)),
                  SoftBadge(label: '${overview.sessionsLeftToday}/${overview.dailyLimit} left'),
                ],
              ),
              const SizedBox(height: 8),
              if (overview.sessions.isEmpty)
                Text('No mock sessions yet.', style: Theme.of(context).textTheme.bodyMedium)
              else
                ...overview.sessions.take(10).map((s) {
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: SurfaceCard(
                      onTap: () => _openExistingSession(s.id),
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('${s.kind.toUpperCase()} · ${s.subjectId}', style: Theme.of(context).textTheme.titleSmall),
                                Text(s.isSubmitted ? 'Completed' : 'In progress', style: Theme.of(context).textTheme.bodySmall),
                              ],
                            ),
                          ),
                          if (s.isSubmitted)
                            Text(
                              '${s.percentage}%',
                              style: AppTheme.mono(context, fontSize: 13.5, color: s.percentage >= 60 ? t.success : t.warning),
                            )
                          else
                            Icon(LucideIcons.chevronRight, size: 16, color: t.textMuted),
                        ],
                      ),
                    ),
                  );
                }),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildRunner(BuildContext context, MockSessionItem session) {
    final t = context.tokens;
    final current = _items[_currentIndex.clamp(0, _items.length - 1)];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            SoftBadge(label: session.kind.toUpperCase()),
            const SizedBox(width: 8),
            if (!session.isSubmitted && _endTime != null)
              Text(
                _formatClock(_remainingSeconds),
                style: AppTheme.mono(
                  context,
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: _remainingSeconds < 60 ? t.danger : t.brand,
                ),
              ),
            const Spacer(),
            if (!session.isInterview)
              OutlinedButton.icon(
                onPressed: _openPaletteSheet,
                icon: const Icon(LucideIcons.layoutGrid, size: 14),
                label: Text('${_currentIndex + 1}/${_items.length}'),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 36),
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                ),
              ),
            TextButton(
              onPressed: () {
                _ticker?.cancel();
                setState(() => _session = null);
              },
              child: Text(session.isSubmitted ? 'Done' : 'Exit'),
            ),
          ],
        ),
        if (session.isSubmitted) ...[
          const SizedBox(height: 8),
          SurfaceCard(
            color: session.percentage >= 60 ? t.successSoft : t.warningSoft,
            borderColor: (session.percentage >= 60 ? t.success : t.warning).withValues(alpha: 0.3),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Score: ${session.score}/${session.total} (${session.percentage}%)',
                  style: AppTheme.mono(
                    context,
                    fontSize: 20,
                    fontWeight: FontWeight.w700,
                    color: session.percentage >= 60 ? t.success : t.warning,
                  ),
                ),
                if (session.summary.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(session.summary, style: Theme.of(context).textTheme.bodyMedium),
                ],
              ],
            ),
          ),
        ],
        const SizedBox(height: 10),
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  SoftBadge(label: 'Q${_currentIndex + 1}'),
                  const Spacer(),
                  if (!session.isSubmitted && !session.isInterview)
                    IconButton(
                      tooltip: current.markedForReview ? 'Unflag' : 'Flag for review',
                      onPressed: () => _saveMcqAnswer(_currentIndex, marked: !current.markedForReview),
                      icon: Icon(
                        LucideIcons.flag,
                        size: 17,
                        color: current.markedForReview ? t.warning : t.textMuted,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              MarkdownMathView(data: current.prompt),
              const SizedBox(height: 12),
              if (session.isInterview) ...[
                if (current.evalScore != null) ...[
                  SoftBadge(label: 'Score: ${current.evalScore}/10'),
                  if ((current.evalFeedback ?? '').isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(current.evalFeedback!, style: Theme.of(context).textTheme.bodyMedium),
                  ],
                  const SizedBox(height: 8),
                ],
                if (!session.isSubmitted) ...[
                  TextField(
                    controller: _interviewCtrl,
                    maxLines: 5,
                    decoration: const InputDecoration(hintText: 'Write your answer here...'),
                  ),
                  const SizedBox(height: 10),
                  FilledButton(
                    onPressed: _submitting ? null : _submitInterviewAnswer,
                    child: Text(_submitting ? 'Evaluating...' : 'Submit answer'),
                  ),
                ],
              ] else ...[
                ...List.generate(current.options.length, (optIdx) {
                  final selected = current.userAnswer == optIdx;
                  final isKey = session.isSubmitted && current.answerKey == optIdx;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: SurfaceCard(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      color: isKey ? t.successSoft : selected ? t.brandSoft : t.surface,
                      borderColor: isKey ? t.success : selected ? t.brand : t.border,
                      onTap: session.isSubmitted ? null : () => _saveMcqAnswer(_currentIndex, answer: optIdx),
                      child: Row(
                        children: [
                          Icon(
                            selected ? LucideIcons.circleCheck : LucideIcons.circle,
                            size: 17,
                            color: isKey ? t.success : selected ? t.brand : t.textMuted,
                          ),
                          const SizedBox(width: 8),
                          Expanded(child: MarkdownMathView(data: current.options[optIdx])),
                        ],
                      ),
                    ),
                  );
                }),
                if (session.isSubmitted && (current.explanation ?? '').isNotEmpty) ...[
                  const SizedBox(height: 8),
                  MarkdownMathView(data: current.explanation!),
                ],
              ],
              if (session.isSubmitted && !current.flaggedDisagree)
                Align(
                  alignment: Alignment.centerRight,
                  child: TextButton.icon(
                    onPressed: () => _flagItem(current),
                    icon: const Icon(LucideIcons.flag, size: 14),
                    label: const Text('Disagree with grade'),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            if (_currentIndex > 0)
              Expanded(
                child: OutlinedButton(
                  onPressed: () => setState(() => _currentIndex -= 1),
                  child: const Text('Prev'),
                ),
              ),
            if (_currentIndex > 0) const SizedBox(width: 8),
            if (_currentIndex < _items.length - 1)
              Expanded(
                child: FilledButton(
                  onPressed: () => setState(() => _currentIndex += 1),
                  child: const Text('Next'),
                ),
              )
            else if (!session.isSubmitted)
              Expanded(
                child: FilledButton(
                  onPressed: _submitting ? null : _submitSession,
                  child: Text(_submitting ? 'Submitting...' : 'Submit mock'),
                ),
              ),
          ],
        ),
      ],
    );
  }
}

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/model_picker.dart';
import '../../widgets/primitives.dart';

class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  String _learningStyle = 'mixed';
  int _dailyMinutes = 45;
  bool _starting = false;
  bool _answering = false;
  String? _error;

  // Assessment state
  String? _quizId;
  String? _subject;
  String? _difficulty;
  int _step = 0;
  int _totalSteps = 5;
  String? _questionText;
  List<String> _options = const [];
  Map<String, dynamic> _tally = const {};

  // Result state
  bool _done = false;
  String? _level;
  List<String> _strengths = const [];
  List<String> _weaknesses = const [];
  int? _overall;

  Future<void> _savePrefsAndStart() async {
    setState(() {
      _starting = true;
      _error = null;
    });
    await ref.read(authStateProvider.notifier).updateProfile({
      'learningStyle': _learningStyle,
      'dailyTargetMinutes': _dailyMinutes,
    });
    try {
      final selected = ref.read(selectedModelProvider);
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/assessment/start',
        data: selected == null
            ? const {}
            : {'provider': selected.provider, 'model': selected.id},
      );
      final data = res.data!;
      final q = data['question'] as Map<String, dynamic>;
      setState(() {
        _quizId = data['quizId']?.toString();
        _subject = data['subject']?.toString();
        _difficulty = data['difficulty']?.toString();
        _step = (data['step'] as num?)?.toInt() ?? 1;
        _totalSteps = (data['totalSteps'] as num?)?.toInt() ?? 5;
        _questionText = q['q']?.toString();
        _options = (q['options'] as List?)?.map((e) => e.toString()).toList() ?? const [];
        _tally = const {};
      });
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not start placement assessment.'));
    } finally {
      if (mounted) setState(() => _starting = false);
    }
  }

  Future<void> _answer(int index) async {
    if (_quizId == null || _answering) return;
    setState(() {
      _answering = true;
      _error = null;
    });
    try {
      final selected = ref.read(selectedModelProvider);
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/assessment/answer',
        data: {
          'quizId': _quizId,
          'answerIndex': index,
          'step': _step,
          'tally': _tally,
          if (selected != null) ...{'provider': selected.provider, 'model': selected.id},
        },
      );
      final data = res.data!;
      if (data['done'] == true) {
        setState(() {
          _done = true;
          _level = data['level']?.toString() ?? 'Intermediate';
          _overall = (data['overall'] as num?)?.toInt();
          _strengths = (data['strengths'] as List?)?.map((e) => e.toString()).toList() ?? const [];
          _weaknesses = (data['weaknesses'] as List?)?.map((e) => e.toString()).toList() ?? const [];
        });
        await ref.read(authStateProvider.notifier).refreshUser();
      } else {
        final q = data['question'] as Map<String, dynamic>;
        setState(() {
          _quizId = data['quizId']?.toString();
          _subject = data['subject']?.toString();
          _difficulty = data['difficulty']?.toString();
          _step = (data['step'] as num?)?.toInt() ?? (_step + 1);
          _questionText = q['q']?.toString();
          _options = (q['options'] as List?)?.map((e) => e.toString()).toList() ?? const [];
          _tally = (data['tally'] as Map<String, dynamic>?) ?? _tally;
        });
      }
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not submit answer.'));
    } finally {
      if (mounted) setState(() => _answering = false);
    }
  }

  Future<void> _skip() async {
    await ref.read(authStateProvider.notifier).updateProfile({
      'learningStyle': _learningStyle,
      'dailyTargetMinutes': _dailyMinutes,
    });
    if (mounted) context.go('/today');
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Setup & Placement'),
        actions: [
          if (!_done)
            TextButton(
              onPressed: _skip,
              child: const Text('Skip'),
            ),
        ],
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_error != null) ...[
                    ErrorBanner(message: _error!),
                    const SizedBox(height: 12),
                  ],
                  if (_done) ...[
                    SurfaceCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const SoftBadge(label: 'Placement complete', icon: LucideIcons.circleCheck),
                          const SizedBox(height: 12),
                          Text(
                            'Starting level: ${_level ?? "Intermediate"}',
                            style: Theme.of(context).textTheme.headlineSmall,
                          ),
                          if (_overall != null) ...[
                            const SizedBox(height: 4),
                            Text('Score: $_overall%', style: Theme.of(context).textTheme.bodyMedium),
                          ],
                          if (_strengths.isNotEmpty) ...[
                            const SizedBox(height: 14),
                            Text('Strengths', style: Theme.of(context).textTheme.labelMedium),
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: _strengths
                                  .map((s) => SoftBadge(
                                        label: s,
                                        backgroundColor: t.successSoft,
                                        foregroundColor: t.success,
                                      ))
                                  .toList(),
                            ),
                          ],
                          if (_weaknesses.isNotEmpty) ...[
                            const SizedBox(height: 14),
                            Text('Starter focus topics added to Planner', style: Theme.of(context).textTheme.labelMedium),
                            const SizedBox(height: 6),
                            Wrap(
                              spacing: 6,
                              runSpacing: 6,
                              children: _weaknesses
                                  .map((w) => SoftBadge(
                                        label: w,
                                        backgroundColor: t.warningSoft,
                                        foregroundColor: t.warning,
                                      ))
                                  .toList(),
                            ),
                          ],
                          const SizedBox(height: 18),
                          FilledButton(
                            onPressed: () => context.go('/today'),
                            child: const Text('Go to Today'),
                          ),
                        ],
                      ),
                    ),
                  ] else if (_questionText != null) ...[
                    SurfaceCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              SoftBadge(label: 'Step $_step / $_totalSteps'),
                              const SizedBox(width: 8),
                              if (_difficulty != null) SoftBadge(label: _difficulty!),
                              const Spacer(),
                              const ModelPickerChip(),
                            ],
                          ),
                          if (_subject != null) ...[
                            const SizedBox(height: 10),
                            Text(_subject!, style: Theme.of(context).textTheme.labelMedium),
                          ],
                          const SizedBox(height: 8),
                          Text(_questionText!, style: Theme.of(context).textTheme.titleMedium),
                          const SizedBox(height: 14),
                          ...List.generate(_options.length, (i) {
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: OutlinedButton(
                                onPressed: _answering ? null : () => _answer(i),
                                style: OutlinedButton.styleFrom(
                                  alignment: Alignment.centerLeft,
                                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                                ),
                                child: Text(_options[i]),
                              ),
                            );
                          }),
                          if (_answering) ...[
                            const SizedBox(height: 8),
                            const SkeletonBox(height: 14),
                          ],
                        ],
                      ),
                    ),
                  ] else ...[
                    SurfaceCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text('Personalize your plan', style: Theme.of(context).textTheme.titleLarge),
                          const SizedBox(height: 6),
                          Text(
                            'Set a daily target and optionally take a 5-question adaptive check.',
                            style: Theme.of(context).textTheme.bodyMedium,
                          ),
                          const SizedBox(height: 16),
                          Text('Daily study target', style: Theme.of(context).textTheme.labelMedium),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [30, 45, 60, 90, 120].map((m) {
                              return ChoiceChip(
                                label: Text('$m min'),
                                selected: _dailyMinutes == m,
                                onSelected: (_) => setState(() => _dailyMinutes = m),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 16),
                          Text('Learning style', style: Theme.of(context).textTheme.labelMedium),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: const [
                              ('visual', 'Visual'),
                              ('practice', 'Practice-first'),
                              ('reading', 'Reading'),
                              ('mixed', 'Mixed'),
                            ].map((pair) {
                              return ChoiceChip(
                                label: Text(pair.$2),
                                selected: _learningStyle == pair.$1,
                                onSelected: (_) => setState(() => _learningStyle = pair.$1),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 16),
                          Row(
                            children: [
                              Expanded(
                                child: Text('Assessment model', style: Theme.of(context).textTheme.labelMedium),
                              ),
                              const ModelPickerChip(),
                            ],
                          ),
                          const SizedBox(height: 18),
                          FilledButton(
                            onPressed: _starting ? null : _savePrefsAndStart,
                            child: Text(_starting ? 'Generating question 1...' : 'Start 5-step placement'),
                          ),
                          const SizedBox(height: 8),
                          OutlinedButton(
                            onPressed: _starting ? null : _skip,
                            child: const Text('Skip for now'),
                          ),
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../../state/auth_state.dart';
import '../../../state/providers.dart';
import '../../../state/today_providers.dart';
import '../../../theme/app_theme.dart';
import '../../../theme/app_tokens.dart';
import '../../../widgets/ai_data_notice.dart';
import '../../../widgets/model_picker.dart';
import '../../../widgets/primitives.dart';
import 'insights_charts.dart';

class InsightsScreen extends ConsumerStatefulWidget {
  const InsightsScreen({super.key});

  @override
  ConsumerState<InsightsScreen> createState() => _InsightsScreenState();
}

class _InsightsScreenState extends ConsumerState<InsightsScreen> {
  int _tab = 0;
  bool _loading = true;
  bool _busy = false;
  String? _error;
  String? _status;

  Map<String, dynamic> _progress = const {};
  Map<String, dynamic> _weekly = const {};
  Map<String, dynamic> _engine = const {};
  Map<String, dynamic> _readiness = const {};

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final epoch = ref.read(sessionEpochProvider);
    final user = ref.read(authStateProvider).user;
    final cache = ref.read(offlineCacheProvider);
    final client = ref.read(apiClientProvider);

    try {
      final results = await Future.wait([
        client.dio.get<Map<String, dynamic>>('/progress'),
        client.dio.get<Map<String, dynamic>>('/report/weekly'),
        client.dio.get<Map<String, dynamic>>('/engine/summary'),
        client.dio.get<Map<String, dynamic>>('/readiness'),
      ]);
      final p = results[0].data ?? const {};
      final w = results[1].data ?? const {};
      final e = results[2].data ?? const {};
      final r = results[3].data ?? const {};
      if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
        await cache.saveJson('me_insights', {'p': p, 'w': w, 'e': e, 'r': r});
      }
      if (!mounted) return;
      setState(() {
        _progress = p;
        _weekly = w;
        _engine = e;
        _readiness = r;
        _loading = false;
      });
    } catch (err) {
      final cached = await cache.readJson('me_insights');
      if (!mounted) return;
      if (cached != null) {
        setState(() {
          _progress = (cached['p'] as Map<String, dynamic>?) ?? const {};
          _weekly = (cached['w'] as Map<String, dynamic>?) ?? const {};
          _engine = (cached['e'] as Map<String, dynamic>?) ?? const {};
          _readiness = (cached['r'] as Map<String, dynamic>?) ?? const {};
          _loading = false;
        });
      } else {
        setState(() {
          _error = extractApiError(err, 'Could not load insights.');
          _loading = false;
        });
      }
    }
  }

  Future<void> _emailWeeklyReport() async {
    setState(() {
      _busy = true;
      _error = null;
      _status = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>('/report/weekly/email');
      setState(() => _status = res.data?['message']?.toString() ?? 'Weekly report emailed.');
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not email weekly report.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _generateAiInsight() async {
    setState(() {
      _busy = true;
      _error = null;
      _status = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>('/engine/insight');
      final insight = res.data?['insight'];
      if (insight is Map<String, dynamic> && mounted) {
        setState(() {
          _engine = {..._engine, 'insight': insight};
          _status = 'AI Study Coach insight refreshed.';
        });
      }
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not generate AI insight.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _buildExamPlan() async {
    final subjectId = _readiness['subjectId']?.toString() ?? 'general';
    final targetDate = DateTime.now().add(const Duration(days: 14)).toIso8601String();
    setState(() {
      _busy = true;
      _error = null;
      _status = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/readiness/plan',
        data: {'subjectId': subjectId, 'examDate': targetDate},
      );
      ref.invalidate(plannerProvider);
      ref.invalidate(dashboardProvider);
      if (!mounted) return;
      setState(() => _status = '14-day backward revision plan added to Planner.');
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not build exam revision plan.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Scaffold(
      appBar: AppBar(title: const Text('Insights')),
      body: SafeArea(
        child: Column(
          children: [
            Align(
              alignment: Alignment.centerLeft,
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Row(
                  children: [
                    _SubTab(label: 'Progress', selected: _tab == 0, onTap: () => setState(() => _tab = 0)),
                    const SizedBox(width: 16),
                    _SubTab(label: 'Weekly report', selected: _tab == 1, onTap: () => setState(() => _tab = 1)),
                    const SizedBox(width: 16),
                    _SubTab(label: 'Readiness', selected: _tab == 2, onTap: () => setState(() => _tab = 2)),
                  ],
                ),
              ),
            ),
            Container(height: 1, color: t.border),
            Expanded(
              child: _loading
                  ? const Padding(
                      padding: EdgeInsets.all(16),
                      child: Column(
                        children: [SkeletonBox(height: 130), SizedBox(height: 12), SkeletonBox(height: 100)],
                      ),
                    )
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView(
                        padding: const EdgeInsets.all(16),
                        children: [
                          if (_error != null) ...[ErrorBanner(message: _error!, onRetry: _load), const SizedBox(height: 10)],
                          if (_status != null) ...[
                            SurfaceCard(
                              color: t.successSoft,
                              borderColor: t.success.withValues(alpha: 0.3),
                              padding: const EdgeInsets.all(10),
                              child: Text(_status!, style: TextStyle(color: t.success, fontSize: 13)),
                            ),
                            const SizedBox(height: 10),
                          ],
                          if (_tab == 0) _buildProgressTab(context),
                          if (_tab == 1) _buildWeeklyTab(context),
                          if (_tab == 2) _buildReadinessTab(context),
                        ],
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildProgressTab(BuildContext context) {
    final t = context.tokens;
    final trendRaw = (_progress['trend'] as List?) ?? const [];
    final trendValues = trendRaw
        .whereType<Map<String, dynamic>>()
        .map((e) => ((e['percentage'] as num?) ?? 0).toDouble())
        .toList();
    final subjectsRaw = (_progress['subjects'] as List?) ?? const [];
    final heatmapRaw = (_progress['heatmap'] as List?) ?? const [];
    final heatValues = heatmapRaw
        .whereType<Map<String, dynamic>>()
        .map((e) => ((e['minutes'] as num?) ?? (e['xp'] as num?) ?? 0).toInt())
        .toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Score trend', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 10),
              TrendLineChart(values: trendValues),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Subject averages', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 10),
              if (subjectsRaw.isEmpty)
                Text('Complete quizzes to see subject bars.', style: Theme.of(context).textTheme.bodyMedium)
              else
                ...subjectsRaw.whereType<Map<String, dynamic>>().map((s) {
                  final avg = ((s['average'] as num?) ?? 0).toInt();
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(child: Text((s['subject'] ?? '').toString(), style: Theme.of(context).textTheme.bodyLarge)),
                            Text('$avg%', style: AppTheme.mono(context, fontSize: 13, color: t.brand)),
                          ],
                        ),
                        const SizedBox(height: 4),
                        LinearProgressIndicator(
                          value: (avg / 100).clamp(0, 1),
                          minHeight: 7,
                          borderRadius: BorderRadius.circular(4),
                          backgroundColor: t.background,
                          color: avg >= 60 ? t.brand : t.warning,
                        ),
                      ],
                    ),
                  );
                }),
            ],
          ),
        ),
        const SizedBox(height: 12),
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('12-week activity heatmap', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 10),
              ActivityHeatmap(cells: heatValues),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildWeeklyTab(BuildContext context) {
    final thisWeek = (_weekly['thisWeek'] as Map<String, dynamic>?) ?? const {};
    final minutes = (thisWeek['minutes'] as num?)?.toInt() ?? 0;
    final questions = (thisWeek['questions'] as num?)?.toInt() ?? 0;
    final xp = (thisWeek['xp'] as num?)?.toInt() ?? 0;
    final activeDays = (thisWeek['activeDays'] as num?)?.toInt() ?? 0;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Last 7 days', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  SoftBadge(label: '${minutes}m studied'),
                  SoftBadge(label: '$questions Qs'),
                  SoftBadge(label: '$xp XP'),
                  SoftBadge(label: '$activeDays active days'),
                ],
              ),
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: _busy ? null : _emailWeeklyReport,
                icon: const Icon(LucideIcons.mail, size: 16),
                label: Text(_busy ? 'Sending...' : 'Email my weekly report'),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildReadinessTab(BuildContext context) {
    final t = context.tokens;
    final score = (_readiness['score'] as num?)?.round() ?? 0;
    final subjectName = _readiness['subjectName']?.toString() ?? 'General';
    final disclaimer = _readiness['disclaimer']?.toString() ??
        'Exam Readiness Score is a heuristic based on accuracy, recency, and syllabus coverage.';
    final insight = _engine['insight'] as Map<String, dynamic>?;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Exam Readiness · $subjectName', style: Theme.of(context).textTheme.titleMedium),
              const SizedBox(height: 8),
              Text(
                '$score%',
                style: AppTheme.mono(context, fontSize: 30, fontWeight: FontWeight.w700, color: t.brand),
              ),
              const SizedBox(height: 6),
              Text(disclaimer, style: Theme.of(context).textTheme.bodySmall),
              const SizedBox(height: 12),
              FilledButton.icon(
                onPressed: _busy ? null : _buildExamPlan,
                icon: const Icon(LucideIcons.calendarDays, size: 16),
                label: const Text('Add 14-day revision plan'),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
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
                  Text('AI Study Coach', style: Theme.of(context).textTheme.titleMedium),
                  const ModelPickerChip(),
                ],
              ),
              const SizedBox(height: 8),
              if (insight != null) ...[
                Text(
                  insight['headline']?.toString() ?? '',
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 6),
                ...((insight['suggestions'] as List?) ?? const []).map(
                  (s) => Padding(
                    padding: const EdgeInsets.only(bottom: 4),
                    child: Text('— $s', style: Theme.of(context).textTheme.bodyMedium),
                  ),
                ),
                const SizedBox(height: 8),
                Text('AI-generated, may be wrong.', style: Theme.of(context).textTheme.bodySmall),
                const SizedBox(height: 8),
              ],
              OutlinedButton.icon(
                onPressed: _busy ? null : _generateAiInsight,
                icon: const Icon(LucideIcons.sparkles, size: 16),
                label: Text(_busy ? 'Analyzing...' : 'Generate coach insight'),
              ),
              const SizedBox(height: 8),
              const AiDataNotice(compact: true),
            ],
          ),
        ),
      ],
    );
  }
}

class _SubTab extends StatelessWidget {
  const _SubTab({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(6),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 2),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: TextStyle(
                fontSize: 13.5,
                fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                color: selected ? t.brand : t.textSecondary,
              ),
            ),
            const SizedBox(height: 6),
            AnimatedContainer(
              duration: const Duration(milliseconds: 180),
              height: 2,
              width: selected ? 28 : 0,
              decoration: BoxDecoration(color: t.brand, borderRadius: BorderRadius.circular(2)),
            ),
          ],
        ),
      ),
    );
  }
}

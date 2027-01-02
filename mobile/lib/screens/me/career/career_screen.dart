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

class CareerScreen extends ConsumerStatefulWidget {
  const CareerScreen({super.key});

  @override
  ConsumerState<CareerScreen> createState() => _CareerScreenState();
}

class _CareerScreenState extends ConsumerState<CareerScreen> {
  bool _loading = true;
  bool _generating = false;
  String? _error;
  String? _status;
  String _selectedRoleId = '';
  int _horizonWeeks = 8;

  List<Map<String, dynamic>> _roles = const [];
  List<Map<String, dynamic>> _comparisons = const [];
  List<Map<String, dynamic>> _roadmaps = const [];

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
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/roadmap');
      final data = res.data ?? const {};
      if (user != null && !user.isDemo && ref.read(sessionEpochProvider) == epoch) {
        await cache.saveJson('me_career', data);
      }
      _apply(data);
    } catch (e) {
      final cached = await cache.readJson('me_career');
      if (cached != null) {
        _apply(cached);
      } else if (mounted) {
        setState(() {
          _error = extractApiError(e, 'Could not load career roadmaps.');
          _loading = false;
        });
      }
    }
  }

  void _apply(Map<String, dynamic> data) {
    final roles = ((data['roles'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
    if (!mounted) return;
    setState(() {
      _roles = roles;
      _comparisons = ((data['comparisons'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
      _roadmaps = ((data['roadmaps'] as List?) ?? const []).whereType<Map<String, dynamic>>().toList();
      if (_selectedRoleId.isEmpty && roles.isNotEmpty) {
        _selectedRoleId = (roles.first['id'] ?? '').toString();
      }
      _loading = false;
    });
  }

  Future<void> _generateRoadmap() async {
    if (_selectedRoleId.isEmpty) return;
    setState(() {
      _generating = true;
      _error = null;
      _status = null;
    });
    try {
      await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/roadmap/generate',
        data: {'roleId': _selectedRoleId, 'horizonWeeks': _horizonWeeks},
      );
      await _load();
      if (!mounted) return;
      setState(() => _status = 'New $_horizonWeeks-week roadmap created.');
    } catch (e) {
      setState(() => _error = extractApiError(e, 'Could not generate roadmap.'));
    } finally {
      if (mounted) setState(() => _generating = false);
    }
  }

  Future<void> _addToPlanner(String roadmapId) async {
    try {
      await ref.read(apiClientProvider).dio.post<void>('/roadmap/$roadmapId/to-planner');
      ref.invalidate(plannerProvider);
      ref.invalidate(dashboardProvider);
      if (!mounted) return;
      setState(() => _status = 'Roadmap milestones added to Planner.');
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = extractApiError(e, 'Could not add milestones to Planner.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Scaffold(
      appBar: AppBar(title: const Text('Career Roadmaps')),
      body: SafeArea(
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(16),
                child: Column(children: [SkeletonBox(height: 120), SizedBox(height: 12), SkeletonBox(height: 90)]),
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
                              Text('Generate roadmap', style: Theme.of(context).textTheme.titleMedium),
                              const ModelPickerChip(),
                            ],
                          ),
                          const SizedBox(height: 10),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: _roles.take(6).map((r) {
                              final id = (r['id'] ?? '').toString();
                              return ChoiceChip(
                                label: Text((r['title'] ?? id).toString()),
                                selected: _selectedRoleId == id,
                                onSelected: (_) => setState(() => _selectedRoleId = id),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [4, 8, 12].map((w) {
                              return ChoiceChip(
                                label: Text('$w weeks'),
                                selected: _horizonWeeks == w,
                                onSelected: (_) => setState(() => _horizonWeeks = w),
                              );
                            }).toList(),
                          ),
                          const SizedBox(height: 12),
                          FilledButton.icon(
                            onPressed: _generating ? null : _generateRoadmap,
                            icon: const Icon(LucideIcons.sparkles, size: 16),
                            label: Text(_generating ? 'Generating...' : 'Generate roadmap'),
                          ),
                          const SizedBox(height: 6),
                          Text('AI-generated guidance, may be wrong.', style: Theme.of(context).textTheme.bodySmall),
                          const SizedBox(height: 8),
                          const AiDataNotice(compact: true),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text('Role match snapshot', style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 8),
                    ..._comparisons.map((c) {
                      final pct = (c['matchPct'] as num?)?.round() ?? 0;
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: SurfaceCard(
                          padding: const EdgeInsets.all(14),
                          child: Row(
                            children: [
                              Expanded(
                                child: Text((c['roleTitle'] ?? c['roleId'] ?? '').toString(), style: Theme.of(context).textTheme.titleSmall),
                              ),
                              Text('$pct%', style: AppTheme.mono(context, fontSize: 13.5, color: t.brand)),
                            ],
                          ),
                        ),
                      );
                    }),
                    const SizedBox(height: 12),
                    Text('Saved roadmaps', style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 8),
                    if (_roadmaps.isEmpty)
                      const EmptyStateView(
                        icon: LucideIcons.compass,
                        title: 'No roadmaps yet',
                        message: 'Pick a target role above to generate your versioned roadmap.',
                      )
                    else
                      ..._roadmaps.map((rm) {
                        final id = (rm['_id'] ?? rm['id'] ?? '').toString();
                        final title = (rm['roleTitle'] ?? rm['roleId'] ?? 'Roadmap').toString();
                        final weeks = (rm['horizonWeeks'] as num?)?.toInt() ?? 8;
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: SurfaceCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Expanded(child: Text(title, style: Theme.of(context).textTheme.titleSmall)),
                                    SoftBadge(label: '${weeks}w'),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                OutlinedButton.icon(
                                  onPressed: () => _addToPlanner(id),
                                  icon: const Icon(LucideIcons.calendarPlus, size: 15),
                                  label: const Text('Add to Planner'),
                                ),
                              ],
                            ),
                          ),
                        );
                      }),
                  ],
                ),
              ),
      ),
    );
  }
}

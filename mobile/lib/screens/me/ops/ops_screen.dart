import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../../state/auth_state.dart';
import '../../../state/providers.dart';
import '../../../theme/app_theme.dart';
import '../../../theme/app_tokens.dart';
import '../../../widgets/primitives.dart';

class OpsScreen extends ConsumerStatefulWidget {
  const OpsScreen({super.key});

  @override
  ConsumerState<OpsScreen> createState() => _OpsScreenState();
}

class _OpsScreenState extends ConsumerState<OpsScreen> {
  bool _loading = true;
  String? _error;
  String? _status;
  Map<String, dynamic> _data = const {};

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
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/ops');
      if (!mounted) return;
      setState(() {
        _data = res.data ?? const {};
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = extractApiError(e, 'Could not load Ops dashboard.');
        _loading = false;
      });
    }
  }

  Future<void> _toggleFlag(String name, bool enabled) async {
    try {
      await ref.read(apiClientProvider).dio.patch<void>(
        '/ops/flags',
        data: {'name': name, 'enabled': enabled},
      );
      await _load();
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not update flag.'));
    }
  }

  Future<void> _sendTestMail() async {
    try {
      await ref.read(apiClientProvider).dio.post<void>('/ops/mail/test', data: const {});
      if (mounted) setState(() => _status = 'Test email sent.');
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not send test email.'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final health = (_data['providerHealth'] as Map<String, dynamic>?) ?? const {};
    final latency = (_data['latency24h'] as Map<String, dynamic>?) ?? const {};
    final flags = (_data['flags'] as Map<String, dynamic>?) ?? const {};

    return Scaffold(
      appBar: AppBar(title: const Text('Owner Ops')),
      body: SafeArea(
        child: _loading
            ? const Padding(
                padding: EdgeInsets.all(16),
                child: Column(children: [SkeletonBox(height: 100), SizedBox(height: 10), SkeletonBox(height: 100)]),
              )
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (_error != null) ...[ErrorBanner(message: _error!, onRetry: _load), const SizedBox(height: 10)],
                    if (_status != null) ...[
                      Text(_status!, style: TextStyle(color: t.success, fontSize: 13)),
                      const SizedBox(height: 10),
                    ],
                    SurfaceCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('AI Health & Latency', style: Theme.of(context).textTheme.titleMedium),
                          const SizedBox(height: 8),
                          Text(
                            'Active: ${health['activeProvider']} (${health['activeModel']})',
                            style: AppTheme.mono(context, fontSize: 12.5),
                          ),
                          const SizedBox(height: 6),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              SoftBadge(label: 'p50 ${latency['p50Ms'] ?? 0}ms'),
                              SoftBadge(label: 'p95 ${latency['p95Ms'] ?? 0}ms'),
                              SoftBadge(label: 'err ${latency['errorRate'] ?? 0}%'),
                            ],
                          ),
                          const SizedBox(height: 12),
                          OutlinedButton.icon(
                            onPressed: _sendTestMail,
                            icon: const Icon(LucideIcons.mail, size: 16),
                            label: const Text('Send test email'),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    SurfaceCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Feature flags', style: Theme.of(context).textTheme.titleMedium),
                          const SizedBox(height: 6),
                          if (flags.isEmpty)
                            Text('No flags returned.', style: Theme.of(context).textTheme.bodyMedium)
                          else
                            ...flags.entries.map((e) {
                              final enabled = e.value == true;
                              return SwitchListTile(
                                contentPadding: EdgeInsets.zero,
                                title: Text(e.key, style: AppTheme.mono(context, fontSize: 12.5)),
                                value: enabled,
                                onChanged: (v) => _toggleFlag(e.key, v),
                              );
                            }),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
      ),
    );
  }
}

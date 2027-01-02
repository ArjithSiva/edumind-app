import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../state/today_providers.dart';
import '../../theme/app_theme.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/primitives.dart';

/// Wall-clock Focus Timer backed by persisted `endTimeMs` and a single
/// idempotency key per session (reused across retries/reconnects).
class FocusTimerCard extends ConsumerStatefulWidget {
  const FocusTimerCard({super.key});

  @override
  ConsumerState<FocusTimerCard> createState() => _FocusTimerCardState();
}

class _FocusTimerCardState extends ConsumerState<FocusTimerCard>
    with WidgetsBindingObserver {
  static const String _storageKey = 'edumind_active_focus_timer';

  Timer? _ticker;
  int _selectedMinutes = 25;
  DateTime? _endTime;
  String? _idemKey;
  int _remainingSeconds = 25 * 60;
  bool _pendingLog = false;
  bool _logging = false;
  String? _statusMsg;
  String? _errorMsg;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _restoreTimer();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _ticker?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _recomputeRemaining();
    }
  }

  String _generateIdemKey() {
    final rand = Random.secure();
    final suffix = List.generate(8, (_) => rand.nextInt(16).toRadixString(16)).join();
    return 'focus:${DateTime.now().millisecondsSinceEpoch}:$suffix';
  }

  Future<void> _restoreTimer() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_storageKey);
    if (raw == null || raw.isEmpty) return;
    try {
      final map = jsonDecode(raw) as Map<String, dynamic>;
      final endMs = (map['endTimeMs'] as num?)?.toInt();
      final minutes = (map['durationMinutes'] as num?)?.toInt() ?? 25;
      final idem = map['idemKey']?.toString();
      if (endMs == null || idem == null || idem.isEmpty) return;
      if (!mounted) return;
      setState(() {
        _selectedMinutes = minutes;
        _endTime = DateTime.fromMillisecondsSinceEpoch(endMs);
        _idemKey = idem;
      });
      _startTicker();
      _recomputeRemaining();
    } catch (_) {
      await prefs.remove(_storageKey);
    }
  }

  Future<void> _persistTimer() async {
    final prefs = await SharedPreferences.getInstance();
    if (_endTime == null || _idemKey == null) {
      await prefs.remove(_storageKey);
      return;
    }
    await prefs.setString(
      _storageKey,
      jsonEncode({
        'endTimeMs': _endTime!.millisecondsSinceEpoch,
        'durationMinutes': _selectedMinutes,
        'idemKey': _idemKey,
      }),
    );
  }

  void _startTicker() {
    _ticker?.cancel();
    _ticker = Timer.periodic(const Duration(seconds: 1), (_) => _recomputeRemaining());
  }

  void _recomputeRemaining() {
    final end = _endTime;
    if (end == null) return;
    final left = end.difference(DateTime.now()).inSeconds;
    if (left <= 0) {
      _ticker?.cancel();
      if (!mounted) return;
      setState(() {
        _remainingSeconds = 0;
        _pendingLog = true;
      });
      _logCompletion();
    } else {
      if (!mounted) return;
      setState(() => _remainingSeconds = left);
    }
  }

  Future<void> _start() async {
    final end = DateTime.now().add(Duration(minutes: _selectedMinutes));
    setState(() {
      _endTime = end;
      _idemKey = _generateIdemKey();
      _remainingSeconds = _selectedMinutes * 60;
      _pendingLog = false;
      _statusMsg = null;
      _errorMsg = null;
    });
    await _persistTimer();
    _startTicker();
  }

  Future<void> _reset() async {
    _ticker?.cancel();
    setState(() {
      _endTime = null;
      _idemKey = null;
      _pendingLog = false;
      _logging = false;
      _remainingSeconds = _selectedMinutes * 60;
      _statusMsg = null;
      _errorMsg = null;
    });
    await _persistTimer();
  }

  Future<void> _logCompletion() async {
    if (_logging || _idemKey == null) return;
    setState(() {
      _logging = true;
      _errorMsg = null;
    });
    try {
      final user = ref.read(authStateProvider).user;
      final subject = (user != null && user.subjects.isNotEmpty) ? user.subjects.first : 'general';
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/focus/complete',
        data: {
          'minutes': _selectedMinutes,
          'subjectId': subject,
          'idemKey': _idemKey,
        },
      );
      final added = (res.data?['minutesAdded'] as num?)?.toInt() ?? _selectedMinutes;
      ref.invalidate(dashboardProvider);
      if (!mounted) return;
      setState(() {
        _endTime = null;
        _idemKey = null;
        _pendingLog = false;
        _logging = false;
        _remainingSeconds = _selectedMinutes * 60;
        _statusMsg = added > 0
            ? 'Logged $added focus minutes.'
            : 'Session already logged.';
      });
      await _persistTimer();
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _logging = false;
        _errorMsg = extractApiError(e, 'Could not log session. Retry to send with the same key.');
      });
    }
  }

  String _formatClock(int totalSeconds) {
    final safe = totalSeconds.clamp(0, 99 * 3600);
    final m = (safe ~/ 60).toString().padLeft(2, '0');
    final s = (safe % 60).toString().padLeft(2, '0');
    return '$m:$s';
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final running = _endTime != null && !_pendingLog;

    return SurfaceCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Icon(LucideIcons.timer, size: 18, color: t.brand),
              const SizedBox(width: 8),
              Expanded(
                child: Text('Focus Timer', style: Theme.of(context).textTheme.titleMedium),
              ),
              Text(
                _formatClock(_remainingSeconds),
                style: AppTheme.mono(context, fontSize: 22, fontWeight: FontWeight.w700, color: t.brand),
              ),
            ],
          ),
          const SizedBox(height: 10),
          if (!running && !_pendingLog) ...[
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [15, 25, 45, 60].map((m) {
                return ChoiceChip(
                  label: Text('$m min'),
                  selected: _selectedMinutes == m,
                  onSelected: (_) {
                    setState(() {
                      _selectedMinutes = m;
                      _remainingSeconds = m * 60;
                    });
                  },
                );
              }).toList(),
            ),
            const SizedBox(height: 12),
          ],
          if (_statusMsg != null) ...[
            Text(_statusMsg!, style: TextStyle(color: t.success, fontSize: 13, fontWeight: FontWeight.w500)),
            const SizedBox(height: 8),
          ],
          if (_errorMsg != null) ...[
            ErrorBanner(
              message: _errorMsg!,
              onRetry: _pendingLog ? _logCompletion : null,
            ),
            const SizedBox(height: 8),
          ],
          Row(
            children: [
              if (!running && !_pendingLog)
                Expanded(
                  child: FilledButton.icon(
                    onPressed: _start,
                    icon: const Icon(LucideIcons.play, size: 16),
                    label: const Text('Start focus'),
                  ),
                )
              else if (_pendingLog)
                Expanded(
                  child: FilledButton.icon(
                    onPressed: _logging ? null : _logCompletion,
                    icon: const Icon(LucideIcons.upload, size: 16),
                    label: Text(_logging ? 'Logging...' : 'Retry log'),
                  ),
                )
              else ...[
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: _reset,
                    icon: const Icon(LucideIcons.rotateCcw, size: 16),
                    label: const Text('Cancel'),
                  ),
                ),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

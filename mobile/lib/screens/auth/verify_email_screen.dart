import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/primitives.dart';

/// Email verification using backend URL tokens (`?token=...`).
/// Supports sending email, pasting link/token, and refreshing after browser verification.
class VerifyEmailScreen extends ConsumerStatefulWidget {
  const VerifyEmailScreen({super.key});

  @override
  ConsumerState<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends ConsumerState<VerifyEmailScreen> {
  final _tokenCtrl = TextEditingController();
  bool _sending = false;
  bool _confirming = false;
  bool _refreshing = false;
  String? _statusMsg;
  String? _errorMsg;

  @override
  void dispose() {
    _tokenCtrl.dispose();
    super.dispose();
  }

  Future<void> _sendEmail() async {
    setState(() {
      _sending = true;
      _errorMsg = null;
      _statusMsg = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
            '/auth/verify-email/send',
          );
      setState(() {
        _statusMsg = res.data?['message']?.toString() ?? 'Verification email sent.';
      });
    } catch (e) {
      setState(() => _errorMsg = extractApiError(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _confirmToken() async {
    final token = extractTokenFromInput(_tokenCtrl.text);
    if (token.isEmpty) {
      setState(() => _errorMsg = 'Paste the verification link or token from your email.');
      return;
    }
    setState(() {
      _confirming = true;
      _errorMsg = null;
      _statusMsg = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
            '/auth/verify-email/confirm',
            data: {'token': token},
          );
      await ref.read(authStateProvider.notifier).refreshUser();
      setState(() {
        _statusMsg = res.data?['message']?.toString() ?? 'Email verified successfully.';
      });
    } catch (e) {
      setState(() => _errorMsg = extractApiError(e));
    } finally {
      if (mounted) setState(() => _confirming = false);
    }
  }

  Future<void> _refreshStatus() async {
    setState(() {
      _refreshing = true;
      _errorMsg = null;
    });
    final ok = await ref.read(authStateProvider.notifier).refreshUser();
    if (!mounted) return;
    setState(() {
      _refreshing = false;
      final verified = ref.read(authStateProvider).user?.isEmailVerified ?? false;
      if (ok && verified) {
        _statusMsg = 'Your email is verified.';
      } else if (ok) {
        _statusMsg = 'Still unverified. Tap the link in your email and try refreshing again.';
      } else {
        _errorMsg = 'Could not refresh status. Check your connection.';
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final user = ref.watch(authStateProvider).user;

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          onPressed: () => context.pop(),
          icon: const Icon(LucideIcons.arrowLeft, size: 20),
        ),
        title: const Text('Verify email'),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  if (_errorMsg != null) ...[
                    ErrorBanner(message: _errorMsg!),
                    const SizedBox(height: 12),
                  ],
                  if (_statusMsg != null) ...[
                    SurfaceCard(
                      color: t.successSoft,
                      borderColor: t.success.withValues(alpha: 0.3),
                      padding: const EdgeInsets.all(12),
                      child: Text(_statusMsg!, style: TextStyle(color: t.success, fontSize: 13.5)),
                    ),
                    const SizedBox(height: 12),
                  ],
                  SurfaceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                user?.email ?? 'Email verification',
                                style: Theme.of(context).textTheme.titleMedium,
                              ),
                            ),
                            SoftBadge(
                              label: (user?.isEmailVerified ?? false) ? 'Verified' : 'Pending',
                              backgroundColor: (user?.isEmailVerified ?? false)
                                  ? t.successSoft
                                  : t.warningSoft,
                              foregroundColor: (user?.isEmailVerified ?? false)
                                  ? t.success
                                  : t.warning,
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(
                          'Open the link sent to your email in a browser, or paste the link/token below.',
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                        const SizedBox(height: 14),
                        FilledButton(
                          onPressed: _sending ? null : _sendEmail,
                          child: Text(_sending ? 'Sending...' : 'Send verification email'),
                        ),
                        const SizedBox(height: 8),
                        OutlinedButton.icon(
                          onPressed: _refreshing ? null : _refreshStatus,
                          icon: const Icon(LucideIcons.refreshCw, size: 16),
                          label: Text(_refreshing ? 'Refreshing...' : 'I verified in browser — Refresh'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  SurfaceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text('Or paste verification link / token', style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 10),
                        TextField(
                          controller: _tokenCtrl,
                          maxLines: 2,
                          decoration: const InputDecoration(
                            labelText: 'Verification URL or token',
                            hintText: 'https://.../verify-email?token=...',
                          ),
                        ),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: _confirming ? null : _confirmToken,
                          child: Text(_confirming ? 'Verifying...' : 'Confirm verification'),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

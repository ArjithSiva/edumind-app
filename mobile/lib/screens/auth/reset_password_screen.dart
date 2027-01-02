import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/primitives.dart';

/// Password reset using backend URL tokens (`?token=...`).
/// Supports both requesting a reset link and pasting the link/token from email.
class ResetPasswordScreen extends ConsumerStatefulWidget {
  const ResetPasswordScreen({super.key});

  @override
  ConsumerState<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends ConsumerState<ResetPasswordScreen> {
  final _emailCtrl = TextEditingController();
  final _tokenCtrl = TextEditingController();
  final _newPassCtrl = TextEditingController();
  bool _sending = false;
  bool _resetting = false;
  bool _obscure = true;
  String? _statusMsg;
  String? _errorMsg;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _tokenCtrl.dispose();
    _newPassCtrl.dispose();
    super.dispose();
  }

  Future<void> _sendResetLink() async {
    final email = _emailCtrl.text.trim();
    if (!email.contains('@')) {
      setState(() => _errorMsg = 'Enter a valid email address.');
      return;
    }
    setState(() {
      _sending = true;
      _errorMsg = null;
      _statusMsg = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
            '/auth/forgot-password',
            data: {'email': email},
          );
      setState(() {
        _statusMsg = res.data?['message']?.toString() ??
            'If an account exists, a reset link has been sent.';
      });
    } catch (e) {
      setState(() => _errorMsg = extractApiError(e));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  Future<void> _confirmReset() async {
    final token = extractTokenFromInput(_tokenCtrl.text);
    final newPassword = _newPassCtrl.text;
    if (token.isEmpty || newPassword.length < 8) {
      setState(() {
        _errorMsg = 'Paste the reset link or token and choose a password (min 8 chars).';
      });
      return;
    }
    setState(() {
      _resetting = true;
      _errorMsg = null;
      _statusMsg = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
            '/auth/reset-password',
            data: {'token': token, 'newPassword': newPassword},
          );
      setState(() {
        _statusMsg = res.data?['message']?.toString() ??
            'Password reset successfully. You can now sign in.';
      });
    } catch (e) {
      setState(() => _errorMsg = extractApiError(e));
    } finally {
      if (mounted) setState(() => _resetting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          onPressed: () => context.pop(),
          icon: const Icon(LucideIcons.arrowLeft, size: 20),
        ),
        title: const Text('Reset password'),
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
                      child: Row(
                        children: [
                          Icon(LucideIcons.circleCheck, size: 18, color: t.success),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              _statusMsg!,
                              style: TextStyle(color: t.success, fontSize: 13.5),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  SurfaceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text('1. Request a reset link', style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 6),
                        Text(
                          'We will email you a single-use link valid for 30 minutes.',
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _emailCtrl,
                          keyboardType: TextInputType.emailAddress,
                          decoration: const InputDecoration(
                            labelText: 'Account email',
                            prefixIcon: Icon(LucideIcons.mail, size: 18),
                          ),
                        ),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: _sending ? null : _sendResetLink,
                          child: Text(_sending ? 'Sending...' : 'Send reset link'),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  SurfaceCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text('2. Paste link or token', style: Theme.of(context).textTheme.titleMedium),
                        const SizedBox(height: 6),
                        Text(
                          'You can complete the reset in your browser or paste the link/token below.',
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _tokenCtrl,
                          maxLines: 2,
                          decoration: const InputDecoration(
                            labelText: 'Reset URL or token',
                            hintText: 'https://.../reset-password?token=...',
                          ),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _newPassCtrl,
                          obscureText: _obscure,
                          decoration: InputDecoration(
                            labelText: 'New password (min 8 chars)',
                            prefixIcon: const Icon(LucideIcons.lock, size: 18),
                            suffixIcon: IconButton(
                              onPressed: () => setState(() => _obscure = !_obscure),
                              icon: Icon(_obscure ? LucideIcons.eye : LucideIcons.eyeOff, size: 18),
                            ),
                          ),
                        ),
                        const SizedBox(height: 12),
                        FilledButton(
                          onPressed: _resetting ? null : _confirmReset,
                          child: Text(_resetting ? 'Updating...' : 'Set new password'),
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

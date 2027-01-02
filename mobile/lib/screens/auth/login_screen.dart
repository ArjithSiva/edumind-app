import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/auth_state.dart';
import '../../state/providers.dart';
import '../../theme/app_tokens.dart';
import '../../widgets/ai_data_notice.dart';
import '../../widgets/primitives.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _obscure = true;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final ok = await ref.read(authStateProvider.notifier).login(
          email: _emailCtrl.text,
          password: _passwordCtrl.text,
        );
    if (ok && mounted) context.go('/today');
  }

  Future<void> _tryDemo() async {
    final ok = await ref.read(authStateProvider.notifier).loginDemo();
    if (ok && mounted) context.go('/today');
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final auth = ref.watch(authStateProvider);
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 40,
                        height: 40,
                        decoration: BoxDecoration(
                          color: t.brandSoft,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: t.border),
                        ),
                        child: Icon(LucideIcons.bookOpen, size: 20, color: t.brand),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('EduMind AI', style: Theme.of(context).textTheme.headlineSmall),
                            Text('Adaptive study companion', style: Theme.of(context).textTheme.bodySmall),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: isDark ? 'Light theme' : 'Dark theme',
                        onPressed: () => ref.read(themeModeProvider.notifier).toggle(),
                        icon: Icon(isDark ? LucideIcons.sun : LucideIcons.moon, size: 20),
                      ),
                    ],
                  ),
                  const SizedBox(height: 22),
                  SurfaceCard(
                    padding: const EdgeInsets.all(20),
                    child: Form(
                      key: _formKey,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text('Sign in', style: Theme.of(context).textTheme.titleLarge),
                          const SizedBox(height: 4),
                          Text(
                            'Continue where your study plan left off.',
                            style: Theme.of(context).textTheme.bodyMedium,
                          ),
                          if (auth.error != null) ...[
                            const SizedBox(height: 14),
                            ErrorBanner(message: auth.error!),
                          ],
                          const SizedBox(height: 16),
                          TextFormField(
                            controller: _emailCtrl,
                            keyboardType: TextInputType.emailAddress,
                            autofillHints: const [AutofillHints.email],
                            textInputAction: TextInputAction.next,
                            decoration: const InputDecoration(
                              labelText: 'Email',
                              hintText: 'you@example.com',
                              prefixIcon: Icon(LucideIcons.mail, size: 18),
                            ),
                            validator: (v) {
                              if (v == null || !v.trim().contains('@')) {
                                return 'Enter a valid email address';
                              }
                              return null;
                            },
                          ),
                          const SizedBox(height: 12),
                          TextFormField(
                            controller: _passwordCtrl,
                            obscureText: _obscure,
                            autofillHints: const [AutofillHints.password],
                            textInputAction: TextInputAction.done,
                            onFieldSubmitted: (_) => _submit(),
                            decoration: InputDecoration(
                              labelText: 'Password',
                              prefixIcon: const Icon(LucideIcons.lock, size: 18),
                              suffixIcon: IconButton(
                                tooltip: _obscure ? 'Show password' : 'Hide password',
                                onPressed: () => setState(() => _obscure = !_obscure),
                                icon: Icon(
                                  _obscure ? LucideIcons.eye : LucideIcons.eyeOff,
                                  size: 18,
                                ),
                              ),
                            ),
                            validator: (v) {
                              if (v == null || v.isEmpty) return 'Enter your password';
                              return null;
                            },
                          ),
                          const SizedBox(height: 8),
                          Align(
                            alignment: Alignment.centerRight,
                            child: TextButton(
                              onPressed: auth.busy ? null : () => context.push('/reset-password'),
                              child: const Text('Forgot password?'),
                            ),
                          ),
                          const SizedBox(height: 8),
                          FilledButton(
                            onPressed: auth.busy ? null : _submit,
                            child: Text(auth.busy ? 'Signing in...' : 'Sign in'),
                          ),
                          const SizedBox(height: 10),
                          OutlinedButton.icon(
                            onPressed: auth.busy ? null : _tryDemo,
                            icon: const Icon(LucideIcons.sparkles, size: 16),
                            label: const Text('Try demo account'),
                          ),
                          const SizedBox(height: 12),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.center,
                            children: [
                              Text('New here?', style: Theme.of(context).textTheme.bodyMedium),
                              TextButton(
                                onPressed: auth.busy ? null : () => context.go('/register'),
                                child: const Text('Create account'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 14),
                  const AiDataNotice(compact: true),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

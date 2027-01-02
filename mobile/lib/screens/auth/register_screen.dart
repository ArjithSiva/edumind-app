import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../../state/auth_state.dart';
import '../../widgets/primitives.dart';

const _streamOptions = <Map<String, String>>[
  {'id': 'engineering', 'label': 'Engineering / CS'},
  {'id': 'science', 'label': 'Science'},
  {'id': 'commerce', 'label': 'Commerce'},
  {'id': 'arts', 'label': 'Arts & Humanities'},
  {'id': 'medical', 'label': 'Medical & Health'},
  {'id': 'law', 'label': 'Law'},
  {'id': 'management', 'label': 'Management'},
  {'id': 'school', 'label': 'School / Exams'},
];

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _programmeCtrl = TextEditingController();
  final _yearCtrl = TextEditingController(text: '2nd Year');
  final _subjectsCtrl = TextEditingController(text: 'Data Structures, DBMS, Operating Systems');
  String _stream = 'engineering';
  bool _obscure = true;

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    _programmeCtrl.dispose();
    _yearCtrl.dispose();
    _subjectsCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!(_formKey.currentState?.validate() ?? false)) return;
    final subjects = _subjectsCtrl.text
        .split(',')
        .map((s) => s.trim())
        .where((s) => s.isNotEmpty)
        .toList();
    if (subjects.isEmpty) {
      subjects.add('General Studies');
    }

    final ok = await ref.read(authStateProvider.notifier).register(
          name: _nameCtrl.text,
          email: _emailCtrl.text,
          password: _passwordCtrl.text,
          stream: _stream,
          programme: _programmeCtrl.text,
          year: _yearCtrl.text,
          subjects: subjects,
        );
    if (ok && mounted) {
      context.go('/onboarding');
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authStateProvider);

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Back to sign in',
          onPressed: () => context.go('/login'),
          icon: const Icon(LucideIcons.arrowLeft, size: 20),
        ),
        title: const Text('Create account'),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 460),
              child: SurfaceCard(
                padding: const EdgeInsets.all(20),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (auth.error != null) ...[
                        ErrorBanner(message: auth.error!),
                        const SizedBox(height: 14),
                      ],
                      TextFormField(
                        controller: _nameCtrl,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Full name',
                          prefixIcon: Icon(LucideIcons.user, size: 18),
                        ),
                        validator: (v) =>
                            (v == null || v.trim().length < 2) ? 'Enter your name' : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _emailCtrl,
                        keyboardType: TextInputType.emailAddress,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Email',
                          prefixIcon: Icon(LucideIcons.mail, size: 18),
                        ),
                        validator: (v) =>
                            (v == null || !v.trim().contains('@')) ? 'Enter a valid email' : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _passwordCtrl,
                        obscureText: _obscure,
                        textInputAction: TextInputAction.next,
                        decoration: InputDecoration(
                          labelText: 'Password (min 8 chars)',
                          prefixIcon: const Icon(LucideIcons.lock, size: 18),
                          suffixIcon: IconButton(
                            onPressed: () => setState(() => _obscure = !_obscure),
                            icon: Icon(
                              _obscure ? LucideIcons.eye : LucideIcons.eyeOff,
                              size: 18,
                            ),
                          ),
                        ),
                        validator: (v) =>
                            (v == null || v.length < 8) ? 'Use at least 8 characters' : null,
                      ),
                      const SizedBox(height: 16),
                      Text('Stream', style: Theme.of(context).textTheme.labelMedium),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: _streamOptions.map((opt) {
                          final selected = _stream == opt['id'];
                          return ChoiceChip(
                            label: Text(opt['label']!),
                            selected: selected,
                            onSelected: (_) => setState(() => _stream = opt['id']!),
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _programmeCtrl,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Programme / Department (optional)',
                          hintText: 'e.g. B.Tech CSE',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _yearCtrl,
                        textInputAction: TextInputAction.next,
                        decoration: const InputDecoration(
                          labelText: 'Year / Level',
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _subjectsCtrl,
                        maxLines: 2,
                        decoration: const InputDecoration(
                          labelText: 'Subjects (comma-separated)',
                          hintText: 'Data Structures, DBMS, OS',
                        ),
                      ),
                      const SizedBox(height: 18),
                      FilledButton(
                        onPressed: auth.busy ? null : _submit,
                        child: Text(auth.busy ? 'Creating account...' : 'Create account'),
                      ),
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: () => context.go('/login'),
                        child: const Text('Already have an account? Sign in'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

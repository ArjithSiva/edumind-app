import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:image_picker/image_picker.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';

import '../../../services/local_notifications_service.dart';
import '../../../state/auth_state.dart';
import '../../../state/providers.dart';
import '../../../theme/app_theme.dart';
import '../../../theme/app_tokens.dart';
import '../../../widgets/ai_data_notice.dart';
import '../../../widgets/model_picker.dart';
import '../../../widgets/primitives.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  final _localNotifs = LocalNotificationsService();
  final _picker = ImagePicker();
  bool _reminderEnabled = false;
  bool _busy = false;
  String? _status;
  String? _error;
  List<Map<String, dynamic>> _providerChecks = const [];
  bool _shareEnabled = false;
  String? _shareSlug;

  @override
  void initState() {
    super.initState();
    _loadPrefs();
  }

  Future<void> _loadPrefs() async {
    final enabled = await _localNotifs.isEnabled();
    if (mounted) setState(() => _reminderEnabled = enabled);
  }

  Future<void> _toggleReminder(bool value) async {
    setState(() => _reminderEnabled = value);
    await _localNotifs.setDailyReminder(enabled: value);
    if (!mounted) return;
    setState(() => _status = value ? 'Daily reminder scheduled (inexact, ~7:00 PM).' : 'Daily reminder cancelled.');
  }

  Future<void> _uploadAvatar() async {
    setState(() {
      _busy = true;
      _error = null;
      _status = null;
    });
    try {
      final xfile = await _picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 512,
        maxHeight: 512,
        imageQuality: 85,
      );
      if (xfile == null) return;
      final signRes = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/media/sign',
        data: {'purpose': 'avatar'},
      );
      final sign = signRes.data!;
      final uploadUrl = sign['uploadUrl']?.toString() ??
          'https://api.cloudinary.com/v1_1/${sign['cloudName']}/image/upload';
      final uploadUri = Uri.tryParse(uploadUrl);
      if (uploadUri == null ||
          uploadUri.scheme != 'https' ||
          uploadUri.host != 'api.cloudinary.com') {
        throw Exception('Untrusted upload destination.');
      }
      final formData = FormData.fromMap({
        'file': await MultipartFile.fromFile(xfile.path, filename: 'avatar.jpg'),
        'api_key': sign['apiKey'],
        'timestamp': sign['timestamp'],
        'signature': sign['signature'],
        'folder': sign['folder'],
        if (sign['publicId'] != null) 'public_id': sign['publicId'],
      });
      final uploadDio = Dio(
        BaseOptions(
          connectTimeout: const Duration(seconds: 20),
          sendTimeout: const Duration(seconds: 45),
          receiveTimeout: const Duration(seconds: 45),
        ),
      );
      final upRes = await uploadDio.post<Map<String, dynamic>>(uploadUri.toString(), data: formData);
      final publicId = upRes.data?['public_id']?.toString();
      final bytes = (upRes.data?['bytes'] as num?)?.toInt() ?? 0;
      if (publicId != null && publicId.isNotEmpty) {
        await ref.read(apiClientProvider).dio.post<void>(
          '/media/avatar',
          data: {'publicId': publicId, 'bytes': bytes},
        );
        await ref.read(authStateProvider.notifier).refreshUser();
        if (mounted) setState(() => _status = 'Avatar updated.');
      }
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not upload avatar.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _removeAvatar() async {
    try {
      await ref.read(apiClientProvider).dio.delete<void>('/media/avatar');
      await ref.read(authStateProvider.notifier).refreshUser();
      if (mounted) setState(() => _status = 'Avatar removed.');
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not remove avatar.'));
    }
  }

  Future<void> _testProviders() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>('/health/ai-check/all');
      final raw = res.data?['providers'];
      if (!mounted) return;
      setState(() {
        _providerChecks = raw is List ? raw.whereType<Map<String, dynamic>>().toList() : const [];
      });
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not probe AI providers.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _toggleShareCard() async {
    try {
      final res = await ref.read(apiClientProvider).dio.post<Map<String, dynamic>>(
        '/share/toggle',
        data: {'enabled': !_shareEnabled},
      );
      final enabled = res.data?['enabled'] == true;
      final slug = res.data?['slug']?.toString();
      if (!mounted) return;
      setState(() {
        _shareEnabled = enabled;
        _shareSlug = slug;
        _status = enabled ? 'Public progress card enabled.' : 'Public progress card disabled.';
      });
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not toggle share card.'));
    }
  }

  Future<void> _exportJson() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    File? exportFile;
    try {
      final res = await ref.read(apiClientProvider).dio.get<Map<String, dynamic>>('/auth/export');
      final dir = await getTemporaryDirectory();
      exportFile = File('${dir.path}/edumind-export.json');
      await exportFile.writeAsString(const JsonEncoder.withIndent('  ').convert(res.data ?? const {}));
      await SharePlus.instance.share(
        ShareParams(
          files: [XFile(exportFile.path, mimeType: 'application/json')],
          title: 'EduMind AI Data Export',
        ),
      );
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not export account data.'));
    } finally {
      if (exportFile != null) {
        try {
          if (await exportFile.exists()) await exportFile.delete();
        } catch (_) {}
      }
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _logoutAll() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Sign out all devices?'),
        content: const Text('This revokes every active session including this phone.'),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Sign out all')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(authStateProvider.notifier).logoutAll();
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not sign out all devices.'));
    }
  }

  Future<void> _deleteAccount() async {
    final user = ref.read(authStateProvider).user;
    if (user == null) return;
    final ctrl = TextEditingController();
    try {
      final ok = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Delete account permanently?'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Type ${user.email} to confirm permanent deletion.'),
              const SizedBox(height: 10),
              TextField(controller: ctrl, decoration: const InputDecoration(labelText: 'Confirm email')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Delete')),
          ],
        ),
      );
      if (ok != true) return;
      await ref.read(apiClientProvider).dio.delete<void>(
        '/auth/me',
        data: {'confirmEmail': ctrl.text.trim()},
      );
      await ref.read(authStateProvider.notifier).logout();
    } catch (e) {
      if (mounted) setState(() => _error = extractApiError(e, 'Could not delete account.'));
    } finally {
      ctrl.dispose();
    }
  }

  Future<void> _updateA11y(Map<String, dynamic> patch) async {
    final user = ref.read(authStateProvider).user;
    if (user == null) return;
    final next = {...user.accessibility.toJson(), ...patch};
    await ref.read(authStateProvider.notifier).updateProfile({'accessibility': next});
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tokens;
    final user = ref.watch(authStateProvider).user;
    final isDemo = user?.isDemo ?? false;
    final themeMode = ref.watch(themeModeProvider);
    final a11y = user?.accessibility;

    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_error != null) ...[ErrorBanner(message: _error!), const SizedBox(height: 12)],
            if (_status != null) ...[
              SurfaceCard(
                color: t.successSoft,
                borderColor: t.success.withValues(alpha: 0.3),
                padding: const EdgeInsets.all(10),
                child: Text(_status!, style: TextStyle(color: t.success, fontSize: 13)),
              ),
              const SizedBox(height: 12),
            ],
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Appearance', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      (ThemeMode.system, 'System'),
                      (ThemeMode.light, 'Light'),
                      (ThemeMode.dark, 'Dark'),
                    ].map((pair) {
                      return ChoiceChip(
                        label: Text(pair.$2),
                        selected: themeMode == pair.$1,
                        onSelected: (_) => ref.read(themeModeProvider.notifier).setMode(pair.$1),
                      );
                    }).toList(),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Reminders', style: Theme.of(context).textTheme.titleMedium),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Daily study reminder'),
                    subtitle: const Text('Inexact local notification around 7:00 PM'),
                    value: _reminderEnabled,
                    onChanged: _toggleReminder,
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Avatar', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: isDemo || _busy ? null : _uploadAvatar,
                        icon: const Icon(LucideIcons.image, size: 16),
                        label: const Text('Upload photo'),
                      ),
                      if ((user?.avatarUrl ?? '').isNotEmpty)
                        TextButton(
                          onPressed: isDemo ? null : _removeAvatar,
                          child: const Text('Remove'),
                        ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Accessibility', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 6),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Reduced motion'),
                    value: a11y?.reducedMotion ?? false,
                    onChanged: isDemo ? null : (v) => _updateA11y({'reducedMotion': v}),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('High contrast'),
                    value: a11y?.highContrast ?? false,
                    onChanged: isDemo ? null : (v) => _updateA11y({'highContrast': v}),
                  ),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Dyslexia-friendly spacing'),
                    value: a11y?.dyslexiaFont ?? false,
                    onChanged: isDemo ? null : (v) => _updateA11y({'dyslexiaFont': v}),
                  ),
                  const SizedBox(height: 6),
                  Text('Text size', style: Theme.of(context).textTheme.labelMedium),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: const [('sm', 'Small'), ('md', 'Default'), ('lg', 'Large'), ('xl', 'XL')].map((p) {
                      return ChoiceChip(
                        label: Text(p.$2),
                        selected: (a11y?.textSize ?? 'md') == p.$1,
                        onSelected: isDemo ? null : (_) => _updateA11y({'textSize': p.$1}),
                      );
                    }).toList(),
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
                      Text('AI Providers', style: Theme.of(context).textTheme.titleMedium),
                      const ModelPickerChip(),
                    ],
                  ),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: _busy ? null : _testProviders,
                    icon: const Icon(LucideIcons.activity, size: 16),
                    label: const Text('Test all providers'),
                  ),
                  if (_providerChecks.isNotEmpty) ...[
                    const SizedBox(height: 10),
                    ..._providerChecks.map((p) => Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Row(
                            children: [
                              Expanded(child: Text((p['id'] ?? '').toString(), style: AppTheme.mono(context, fontSize: 12.5))),
                              SoftBadge(
                                label: (p['status'] ?? 'unknown').toString(),
                                backgroundColor: p['status'] == 'ok' ? t.successSoft : t.background,
                                foregroundColor: p['status'] == 'ok' ? t.success : t.textMuted,
                              ),
                            ],
                          ),
                        )),
                  ],
                  const SizedBox(height: 8),
                  const AiDataNotice(compact: true),
                ],
              ),
            ),
            const SizedBox(height: 12),
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Public Share Card', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 6),
                  OutlinedButton.icon(
                    onPressed: isDemo ? null : _toggleShareCard,
                    icon: const Icon(LucideIcons.share2, size: 16),
                    label: Text(_shareEnabled ? 'Disable share card' : 'Enable share card'),
                  ),
                  if (_shareEnabled && _shareSlug != null) ...[
                    const SizedBox(height: 8),
                    TextButton.icon(
                      onPressed: () => SharePlus.instance.share(
                        ShareParams(text: 'My EduMind AI progress card: https://edumind-app.vercel.app/share/$_shareSlug'),
                      ),
                      icon: const Icon(LucideIcons.externalLink, size: 15),
                      label: const Text('Share link'),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(height: 12),
            SurfaceCard(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text('Account & Security', style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 10),
                  OutlinedButton.icon(
                    onPressed: _busy ? null : _exportJson,
                    icon: const Icon(LucideIcons.download, size: 16),
                    label: const Text('Export my data (JSON)'),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: isDemo ? null : _logoutAll,
                    icon: const Icon(LucideIcons.logOut, size: 16),
                    label: const Text('Sign out all devices'),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: isDemo ? null : _deleteAccount,
                    style: OutlinedButton.styleFrom(foregroundColor: t.danger),
                    icon: Icon(LucideIcons.trash2, size: 16, color: t.danger),
                    label: const Text('Delete account'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

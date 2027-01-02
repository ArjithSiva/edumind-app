import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/user_model.dart';
import '../services/api_client.dart';
import '../services/token_store.dart';

final tokenStoreProvider = Provider<TokenStore>((ref) {
  return TokenStore();
});

final authExpiredCounterProvider = NotifierProvider<AuthExpiredNotifier, int>(
  AuthExpiredNotifier.new,
);

class AuthExpiredNotifier extends Notifier<int> {
  @override
  int build() => 0;

  void notifyExpired() => state = state + 1;
}

final selectedModelProvider = NotifierProvider<SelectedModelNotifier, AiModelInfo?>(
  SelectedModelNotifier.new,
);

class SelectedModelNotifier extends Notifier<AiModelInfo?> {
  @override
  AiModelInfo? build() => null;

  void select(AiModelInfo? model) => state = model;
}

final sessionEpochProvider = NotifierProvider<SessionEpochNotifier, int>(
  SessionEpochNotifier.new,
);

/// Incremented whenever the active session changes (login/demo/logout/switch)
/// so cached providers and in-flight requests drop stale data.
class SessionEpochNotifier extends Notifier<int> {
  @override
  int build() => 0;

  void bump() => state = state + 1;
}

final apiClientProvider = Provider<ApiClient>((ref) {
  final store = ref.watch(tokenStoreProvider);
  return ApiClient(
    tokenStore: store,
    sessionEpochReader: () => ref.read(sessionEpochProvider),
    onUnauthorized: () {
      ref.read(authExpiredCounterProvider.notifier).notifyExpired();
    },
    modelHeadersProvider: () {
      final selected = ref.read(selectedModelProvider);
      if (selected == null) return const {};
      return {
        'X-AI-Model': selected.id,
        'X-AI-Provider': selected.provider,
      };
    },
  );
});

final themeModeProvider = NotifierProvider<ThemeModeNotifier, ThemeMode>(
  ThemeModeNotifier.new,
);

class ThemeModeNotifier extends Notifier<ThemeMode> {
  static const String _prefKey = 'edumind_theme_mode';

  @override
  ThemeMode build() {
    _restore();
    return ThemeMode.system;
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_prefKey);
    if (saved == 'light') state = ThemeMode.light;
    if (saved == 'dark') state = ThemeMode.dark;
    if (saved == 'system') state = ThemeMode.system;
  }

  Future<void> setMode(ThemeMode mode) async {
    state = mode;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefKey, mode.name);
  }

  Future<void> toggle() async {
    final next = state == ThemeMode.dark ? ThemeMode.light : ThemeMode.dark;
    await setMode(next);
  }
}

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/user_model.dart';
import '../services/local_notifications_service.dart';
import '../services/offline_cache.dart';
import '../services/timezone_service.dart';
import 'providers.dart';
export 'providers.dart' show sessionEpochProvider, SessionEpochNotifier;

enum AuthStatus { booting, authenticated, unauthenticated }

class AuthState {
  const AuthState({
    this.status = AuthStatus.booting,
    this.user,
    this.isOffline = false,
    this.busy = false,
    this.error,
  });

  final AuthStatus status;
  final EduMindUser? user;
  final bool isOffline;
  final bool busy;
  final String? error;

  AuthState copyWith({
    AuthStatus? status,
    EduMindUser? user,
    bool clearUser = false,
    bool? isOffline,
    bool? busy,
    String? error,
    bool clearError = false,
  }) {
    return AuthState(
      status: status ?? this.status,
      user: clearUser ? null : (user ?? this.user),
      isOffline: isOffline ?? this.isOffline,
      busy: busy ?? this.busy,
      error: clearError ? null : (error ?? this.error),
    );
  }
}

/// Bumped on logout, `logout-all`, `401`, or demo switch so all user-scoped
/// Riverpod providers cleanly reset.
final offlineCacheProvider = Provider<OfflineCache>((ref) => OfflineCache());

final authStateProvider = NotifierProvider<AuthNotifier, AuthState>(
  AuthNotifier.new,
);

/// Extracts a readable message from a [DioException] or fallback error.
String extractApiError(Object error, [String fallback = 'Something went wrong. Please try again.']) {
  if (error is DioException) {
    final data = error.response?.data;
    if (data is Map<String, dynamic>) {
      final msg = data['message']?.toString();
      if (msg != null && msg.isNotEmpty) return msg;
    }
    if (error.type == DioExceptionType.connectionTimeout ||
        error.type == DioExceptionType.receiveTimeout ||
        error.type == DioExceptionType.sendTimeout ||
        error.type == DioExceptionType.connectionError) {
      return 'No internet connection. Check your network and retry.';
    }
  }
  return fallback;
}

/// Extracts `?token=...` from a pasted URL, or returns the trimmed raw token.
String extractTokenFromInput(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return '';
  final uri = Uri.tryParse(trimmed);
  if (uri != null && uri.queryParameters.containsKey('token')) {
    return (uri.queryParameters['token'] ?? '').trim();
  }
  return trimmed;
}

class AuthNotifier extends Notifier<AuthState> {
  bool _bootstrapped = false;

  @override
  AuthState build() {
    ref.listen<int>(authExpiredCounterProvider, (prev, next) {
      if (prev != null && next != prev && state.status == AuthStatus.authenticated) {
        _resetLocalSession(message: 'Session expired. Please sign in again.');
      }
    });

    if (!_bootstrapped) {
      _bootstrapped = true;
      Future.microtask(bootstrap);
    }
    return const AuthState(status: AuthStatus.booting);
  }

  Future<void> bootstrap() async {
    final tokenStore = ref.read(tokenStoreProvider);
    final cache = ref.read(offlineCacheProvider);
    final token = await tokenStore.read();

    if (token == null || token.isEmpty) {
      await cache.clearUserScope();
      state = const AuthState(status: AuthStatus.unauthenticated);
      return;
    }

    try {
      final client = ref.read(apiClientProvider);
      final res = await client.dio.get<Map<String, dynamic>>('/auth/me');
      final rawUser = res.data?['user'];
      if (rawUser is Map<String, dynamic>) {
        final user = EduMindUser.fromJson(rawUser);
        if (!user.isDemo) await cache.saveUser(user);
        state = AuthState(
          status: AuthStatus.authenticated,
          user: user,
          isOffline: false,
        );
        return;
      }
      state = const AuthState(status: AuthStatus.unauthenticated);
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        await _resetLocalSession();
        return;
      }
      // Offline or transient server error: hydrate cached user and show banner.
      final cached = await cache.readUser();
      if (cached != null) {
        state = AuthState(
          status: AuthStatus.authenticated,
          user: cached,
          isOffline: true,
        );
      } else {
        state = AuthState(
          status: AuthStatus.unauthenticated,
          error: extractApiError(e, 'Could not reach EduMind servers.'),
        );
      }
    } catch (_) {
      final cached = await cache.readUser();
      if (cached != null) {
        state = AuthState(
          status: AuthStatus.authenticated,
          user: cached,
          isOffline: true,
        );
      } else {
        state = const AuthState(status: AuthStatus.unauthenticated);
      }
    }
  }

  Future<bool> login({required String email, required String password}) async {
    state = state.copyWith(busy: true, clearError: true);
    try {
      await _clearCacheForSwitch();
      final tz = await const TimezoneService().getIanaTimezone();
      final client = ref.read(apiClientProvider);
      final res = await client.dio.post<Map<String, dynamic>>(
        '/auth/login',
        data: {'email': email.trim(), 'password': password, 'timezone': tz},
      );
      final user = EduMindUser.fromJson(res.data!['user'] as Map<String, dynamic>);
      if (!user.isDemo) {
        await ref.read(offlineCacheProvider).saveUser(user);
      }
      ref.read(sessionEpochProvider.notifier).bump();
      state = AuthState(
        status: AuthStatus.authenticated,
        user: user,
        isOffline: false,
      );
      return true;
    } catch (e) {
      state = state.copyWith(busy: false, error: extractApiError(e, 'Sign in failed.'));
      return false;
    }
  }

  Future<bool> register({
    required String name,
    required String email,
    required String password,
    required String stream,
    required String programme,
    required String year,
    required List<String> subjects,
  }) async {
    state = state.copyWith(busy: true, clearError: true);
    try {
      await _clearCacheForSwitch();
      final tz = await const TimezoneService().getIanaTimezone();
      final client = ref.read(apiClientProvider);
      final res = await client.dio.post<Map<String, dynamic>>(
        '/auth/register',
        data: {
          'name': name.trim(),
          'email': email.trim(),
          'password': password,
          'stream': stream,
          'programme': programme.trim(),
          'department': programme.trim().isEmpty ? 'General' : programme.trim(),
          'year': year.trim(),
          'subjects': subjects,
          'timezone': tz,
        },
      );
      final user = EduMindUser.fromJson(res.data!['user'] as Map<String, dynamic>);
      await ref.read(offlineCacheProvider).saveUser(user);
      ref.read(sessionEpochProvider.notifier).bump();
      state = AuthState(
        status: AuthStatus.authenticated,
        user: user,
        isOffline: false,
      );
      return true;
    } catch (e) {
      state = state.copyWith(busy: false, error: extractApiError(e, 'Registration failed.'));
      return false;
    }
  }

  Future<bool> loginDemo() async {
    state = state.copyWith(busy: true, clearError: true);
    try {
      await _clearCacheForSwitch();
      final tz = await const TimezoneService().getIanaTimezone();
      final client = ref.read(apiClientProvider);
      final res = await client.dio.post<Map<String, dynamic>>(
        '/auth/demo',
        data: {'timezone': tz},
      );
      final user = EduMindUser.fromJson(res.data!['user'] as Map<String, dynamic>);
      // Demo token is kept in memory only by ApiClient -> TokenStore.
      ref.read(sessionEpochProvider.notifier).bump();
      state = AuthState(
        status: AuthStatus.authenticated,
        user: user,
        isOffline: false,
      );
      return true;
    } catch (e) {
      state = state.copyWith(busy: false, error: extractApiError(e, 'Could not start demo session.'));
      return false;
    }
  }

  Future<bool> refreshUser() async {
    try {
      final client = ref.read(apiClientProvider);
      final res = await client.dio.get<Map<String, dynamic>>('/auth/me');
      final raw = res.data?['user'];
      if (raw is Map<String, dynamic>) {
        final user = EduMindUser.fromJson(raw);
        if (!user.isDemo) await ref.read(offlineCacheProvider).saveUser(user);
        state = state.copyWith(
          status: AuthStatus.authenticated,
          user: user,
          isOffline: false,
          clearError: true,
        );
        return true;
      }
      return false;
    } on DioException catch (e) {
      if (e.response?.statusCode == 401) {
        await _resetLocalSession();
      } else {
        state = state.copyWith(isOffline: true);
      }
      return false;
    }
  }

  Future<bool> updateProfile(Map<String, dynamic> patch) async {
    try {
      final client = ref.read(apiClientProvider);
      final res = await client.dio.put<Map<String, dynamic>>('/auth/me', data: patch);
      final raw = res.data?['user'];
      if (raw is Map<String, dynamic>) {
        final user = EduMindUser.fromJson(raw);
        if (!user.isDemo) await ref.read(offlineCacheProvider).saveUser(user);
        state = state.copyWith(user: user, isOffline: false, clearError: true);
        return true;
      }
      return false;
    } catch (e) {
      state = state.copyWith(error: extractApiError(e, 'Could not update profile.'));
      return false;
    }
  }

  Future<void> markTourDone() async {
    final user = state.user;
    if (user == null) return;
    await ref.read(offlineCacheProvider).markTourDoneLocally(user.id);
    if (!user.isDemo) {
      await updateProfile({'tourDone': true});
    } else {
      state = state.copyWith(
        user: EduMindUser.fromJson({...user.toJson(), 'tourDoneAt': DateTime.now().toIso8601String()}),
      );
    }
  }

  Future<void> logout() async {
    try {
      await ref.read(apiClientProvider).dio.post<void>('/auth/logout');
    } catch (_) {
      // Sign out locally even if offline.
    }
    await _resetLocalSession();
  }

  Future<void> logoutAll() async {
    await ref.read(apiClientProvider).dio.post<void>('/auth/logout-all');
    await _resetLocalSession();
  }

  void clearError() {
    state = state.copyWith(clearError: true);
  }

  Future<void> _clearCacheForSwitch() async {
    await LocalNotificationsService().cancelAll();
    await ref.read(tokenStoreProvider).clear();
    await ref.read(offlineCacheProvider).clearUserScope();
    ref.read(selectedModelProvider.notifier).select(null);
    ref.read(sessionEpochProvider.notifier).bump();
  }

  Future<void> _resetLocalSession({String? message}) async {
    await LocalNotificationsService().cancelAll();
    await ref.read(tokenStoreProvider).clear();
    await ref.read(offlineCacheProvider).clearUserScope();
    ref.read(selectedModelProvider.notifier).select(null);
    ref.read(sessionEpochProvider.notifier).bump();
    state = AuthState(
      status: AuthStatus.unauthenticated,
      error: message,
    );
  }
}

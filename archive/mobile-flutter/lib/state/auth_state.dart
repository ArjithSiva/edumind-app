import 'package:flutter/foundation.dart';
import '../models/models.dart';
import '../services/api_client.dart';
import '../services/offline_cache.dart';

enum AuthStatus { loading, authenticated, unauthenticated }

class AuthState extends ChangeNotifier {
  AuthState({required this.api, required this.cache}) {
    api.onUnauthorized = handleUnauthorized;
  }

  final ApiClient api;
  final OfflineCache cache;

  AuthStatus _status = AuthStatus.loading;
  UserProfile? _user;
  String? _error;

  AuthStatus get status => _status;
  UserProfile? get user => _user;
  String? get error => _error;
  bool get isAuthenticated => _status == AuthStatus.authenticated && _user != null;
  bool get isDemo => _user?.isDemo ?? false;

  Future<void> bootstrap() async {
    final hasToken = await api.hasStoredToken();
    if (!hasToken) {
      _status = AuthStatus.unauthenticated;
      notifyListeners();
      return;
    }
    try {
      _user = await api.getMe();
      _status = AuthStatus.authenticated;
    } on ApiException catch (e) {
      if (e.isUnauthorized) {
        await _clearSession();
      } else {
        // Keep unauthenticated if we don't have a live profile on cold boot.
        _status = AuthStatus.unauthenticated;
      }
    }
    notifyListeners();
  }

  Future<bool> login(String email, String password) async {
    _error = null;
    try {
      _user = await api.login(email, password);
      _status = AuthStatus.authenticated;
      notifyListeners();
      return true;
    } on ApiException catch (e) {
      _error = e.message;
      notifyListeners();
      return false;
    }
  }

  Future<bool> register({
    required String name,
    required String email,
    required String password,
  }) async {
    _error = null;
    try {
      _user = await api.register(name: name, email: email, password: password);
      _status = AuthStatus.authenticated;
      notifyListeners();
      return true;
    } on ApiException catch (e) {
      _error = e.message;
      notifyListeners();
      return false;
    }
  }

  Future<bool> startDemo() async {
    _error = null;
    try {
      _user = await api.startDemo();
      _status = AuthStatus.authenticated;
      notifyListeners();
      return true;
    } on ApiException catch (e) {
      _error = e.message;
      notifyListeners();
      return false;
    }
  }

  Future<void> refreshMe() async {
    if (!isAuthenticated) return;
    try {
      _user = await api.getMe();
      notifyListeners();
    } catch (_) {
      // Keep existing profile on transient errors.
    }
  }

  Future<void> logout() async {
    await api.logout();
    await cache.clearUserData();
    _user = null;
    _status = AuthStatus.unauthenticated;
    _error = null;
    notifyListeners();
  }

  Future<void> handleUnauthorized() async {
    if (_status == AuthStatus.unauthenticated) return;
    await _clearSession();
    notifyListeners();
  }

  Future<void> _clearSession() async {
    await api.clearToken();
    await cache.clearUserData();
    _user = null;
    _status = AuthStatus.unauthenticated;
  }

  void clearError() {
    if (_error != null) {
      _error = null;
      notifyListeners();
    }
  }
}

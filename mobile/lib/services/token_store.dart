import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Stores the `edumind_token` JWT safely.
///
/// Regular accounts persist in [FlutterSecureStorage]; demo accounts are kept
/// **in memory only** so ephemeral sessions never linger on disk.
class TokenStore {
  TokenStore({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  static const String _key = 'edumind_token';
  final FlutterSecureStorage _storage;
  String? _memoryToken;
  bool _isDemoSession = false;

  bool get isDemoSession => _isDemoSession;

  Future<String?> read() async {
    if (_memoryToken != null && _memoryToken!.isNotEmpty) {
      return _memoryToken;
    }
    if (_isDemoSession) return null;
    try {
      final stored = await _storage.read(key: _key);
      if (stored != null && stored.isNotEmpty) {
        _memoryToken = stored;
      }
      return stored;
    } catch (_) {
      return null;
    }
  }

  Future<void> write(String token, {bool? isDemo}) async {
    if (isDemo != null) {
      _isDemoSession = isDemo;
    }
    _memoryToken = token;
    if (_isDemoSession) {
      // Never persist demo-account tokens to disk.
      await _safeDeleteStorage();
      return;
    }
    await _storage.write(key: _key, value: token);
  }

  Future<void> clear() async {
    _memoryToken = null;
    _isDemoSession = false;
    await _safeDeleteStorage();
  }

  Future<void> _safeDeleteStorage() async {
    try {
      await _storage.delete(key: _key);
    } catch (_) {
      // Ignore storage cleanup errors on sign-out.
    }
  }
}

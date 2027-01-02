import 'package:dio/dio.dart';

import '../config/app_config.dart';
import 'timezone_service.dart';
import 'token_store.dart';

/// Extracts the value of [cookieName] from all `Set-Cookie` header lines.
///
/// Returns `null` if the cookie is absent or cleared (empty value / `Max-Age=0`).
String? parseCookieToken(
  List<String>? setCookieHeaders, {
  String cookieName = AppConfig.authCookieName,
}) {
  if (setCookieHeaders == null || setCookieHeaders.isEmpty) return null;
  final prefix = '$cookieName=';
  for (final header in setCookieHeaders) {
    final parts = header.split(';');
    if (parts.isEmpty) continue;
    final first = parts.first.trim();
    if (!first.startsWith(prefix)) continue;
    final rawValue = first.substring(prefix.length).trim();
    final isExpired = parts.skip(1).any((attr) {
      final lower = attr.trim().toLowerCase();
      return lower == 'max-age=0' || lower.startsWith('max-age=-');
    });
    if (rawValue.isEmpty || isExpired) return null;
    return Uri.decodeComponent(rawValue);
  }
  return null;
}

/// Checks whether the response explicitly cleared [cookieName].
bool didClearCookie(
  List<String>? setCookieHeaders, {
  String cookieName = AppConfig.authCookieName,
}) {
  if (setCookieHeaders == null || setCookieHeaders.isEmpty) return false;
  final prefix = '$cookieName=';
  for (final header in setCookieHeaders) {
    final parts = header.split(';');
    if (parts.isEmpty) continue;
    final first = parts.first.trim();
    if (!first.startsWith(prefix)) continue;
    final rawValue = first.substring(prefix.length).trim();
    final isExpired = parts.skip(1).any((attr) {
      final lower = attr.trim().toLowerCase();
      return lower == 'max-age=0' || lower.startsWith('max-age=-');
    });
    if (rawValue.isEmpty || isExpired) return true;
  }
  return false;
}

/// Shared HTTP client for the EduMind AI backend.
///
/// - Sends `Authorization: Bearer <token>` and `X-Timezone`.
/// - Inspects `Set-Cookie` on **every** response to capture rotated tokens.
/// - Keeps demo-account tokens in memory only via [TokenStore].
/// - Clears auth and invokes [onUnauthorized] on non-auth `401` responses.
class ApiClient {
  ApiClient({
    required this.tokenStore,
    String? baseUrl,
    this.onUnauthorized,
    this.timezoneService = const TimezoneService(),
    this.modelHeadersProvider,
    this.sessionEpochReader,
    Dio? dio,
  }) : dio = dio ??
            Dio(
              BaseOptions(
                baseUrl: baseUrl ?? AppConfig.apiBaseUrl,
                connectTimeout: const Duration(seconds: 20),
                receiveTimeout: const Duration(seconds: 60),
                headers: const {
                  'Accept': 'application/json',
                  'Content-Type': 'application/json',
                },
              ),
            ) {
    this.dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: _onRequest,
        onResponse: _onResponse,
        onError: _onError,
      ),
    );
  }

  final TokenStore tokenStore;
  final Dio dio;
  final void Function()? onUnauthorized;
  final TimezoneService timezoneService;
  final Map<String, String> Function()? modelHeadersProvider;
  final int Function()? sessionEpochReader;
  static const String _epochExtraKey = '_edumind_session_epoch';

  static const Set<String> _authPaths = {
    '/auth/login',
    '/auth/register',
    '/auth/demo',
    '/auth/forgot-password',
    '/auth/reset-password',
    '/auth/verify-email/confirm',
  };

  bool _isAuthEndpoint(String path) {
    final normalized = path.split('?').first.replaceAll(RegExp(r'/+$'), '');
    final apiTrimmed = normalized.startsWith('/api/')
        ? normalized.substring(4)
        : normalized;
    return _authPaths.contains(apiTrimmed);
  }

  Future<void> _onRequest(
    RequestOptions options,
    RequestInterceptorHandler handler,
  ) async {
    options.extra[_epochExtraKey] = sessionEpochReader?.call() ?? 0;
    options.headers['X-Timezone'] = await timezoneService.getIanaTimezone();
    final modelHeaders = modelHeadersProvider?.call();
    if (modelHeaders != null && modelHeaders.isNotEmpty) {
      options.headers.addAll(modelHeaders);
    }
    final token = await tokenStore.read();
    if (token != null && token.isNotEmpty) {
      options.headers['Authorization'] = 'Bearer $token';
    }
    handler.next(options);
  }

  Future<void> _onResponse(
    Response<dynamic> response,
    ResponseInterceptorHandler handler,
  ) async {
    await _captureCookieToken(response);
    handler.next(response);
  }

  Future<void> _onError(
    DioException error,
    ErrorInterceptorHandler handler,
  ) async {
    final res = error.response;
    if (res != null && res.statusCode == 401 && !_isAuthEndpoint(error.requestOptions.path)) {
      await tokenStore.clear();
      onUnauthorized?.call();
    }
    handler.next(error);
  }

  Future<void> _captureCookieToken(Response<dynamic> response) async {
    final startEpoch = response.requestOptions.extra[_epochExtraKey];
    final currentEpoch = sessionEpochReader?.call();
    if (startEpoch is int && currentEpoch != null && startEpoch != currentEpoch) {
      return; // Request started in a previous session — ignore stale Set-Cookie.
    }
    final setCookies = response.headers['set-cookie'];
    if (setCookies == null || setCookies.isEmpty) return;

    if (didClearCookie(setCookies)) {
      await tokenStore.clear();
      return;
    }

    final rotated = parseCookieToken(setCookies);
    if (rotated == null || rotated.isEmpty) return;

    bool? isDemo;
    final data = response.data;
    if (data is Map<String, dynamic>) {
      final user = data['user'];
      if (user is Map<String, dynamic> && user['isDemo'] is bool) {
        isDemo = user['isDemo'] as bool;
      }
    }
    await tokenStore.write(rotated, isDemo: isDemo);
  }
}

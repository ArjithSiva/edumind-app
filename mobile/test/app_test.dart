import 'package:dio/dio.dart';
import 'package:edumind_mobile/main.dart';
import 'package:edumind_mobile/models/models.dart';
import 'package:edumind_mobile/services/api_client.dart';
import 'package:edumind_mobile/services/offline_cache.dart';
import 'package:edumind_mobile/state/auth_state.dart';
import 'package:edumind_mobile/state/theme_state.dart';
import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _InMemoryTokenStore implements TokenStore {
  String? token;

  @override
  Future<void> deleteToken() async => token = null;

  @override
  Future<String?> readToken() async => token;

  @override
  Future<void> writeToken(String value) async => token = value;
}

class _FakeAdapter implements HttpClientAdapter {
  _FakeAdapter(this._handler);

  final ResponseBody Function(RequestOptions options) _handler;

  @override
  void close({bool force = false}) {}

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<List<int>>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    return _handler(options);
  }
}

void main() {
  group('ApiClient auth & demo handling', () {
    test('extracts edumind_token from Set-Cookie headers', () {
      final token = ApiClient.extractCookieToken([
        'other=abc; Path=/',
        'edumind_token=jwt.token.value; Max-Age=604800; Path=/; HttpOnly; Secure; SameSite=Lax',
      ], ApiClient.authCookieName);
      expect(token, 'jwt.token.value');
    });

    test('startDemo captures cookie token and flags isDemo', () async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final cache = OfflineCache(prefs);
      final tokenStore = _InMemoryTokenStore();
      final dio = Dio(BaseOptions(baseUrl: 'https://example.test'));
      dio.httpClientAdapter = _FakeAdapter((options) {
        if (options.path == '/api/auth/demo') {
          return ResponseBody.fromString(
            '{"user":{"_id":"d1","name":"Demo User","email":"demo@edumind.dev","isDemo":true,"streak":3}}',
            200,
            headers: {
              'content-type': ['application/json'],
              'set-cookie': [
                'edumind_token=demo-jwt-123; Path=/; HttpOnly; SameSite=Lax',
              ],
            },
          );
        }
        return ResponseBody.fromString('{"message":"ok"}', 200, headers: {
          'content-type': ['application/json'],
        });
      });

      final api = ApiClient(tokenStore: tokenStore, dio: dio);
      final auth = AuthState(api: api, cache: cache);

      final ok = await auth.startDemo();
      expect(ok, isTrue);
      expect(auth.isAuthenticated, isTrue);
      expect(auth.isDemo, isTrue);
      expect(tokenStore.token, 'demo-jwt-123');
    });
  });

  group('OfflineCache', () {
    test('caches flashcards & queued reviews and wipes user data on logout',
        () async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final cache = OfflineCache(prefs);

      await cache.setThemeMode(ThemeMode.dark);
      await cache.saveTasks([
        const TaskItem(id: 't1', title: 'Revise graphs', subject: 'DSA'),
      ]);
      await cache.saveFlashcards([
        const FlashcardItem(
          id: 'c1',
          front: 'What is BFS?',
          back: 'Breadth-First Search',
          topicId: 'graphs',
        ),
      ]);
      await cache.enqueueReview('c1', 3);
      await cache.saveNotes([
        const NoteSummary(id: 'n1', title: 'Graphs Notes'),
      ]);
      await cache.saveNoteDetail(
        const NoteDetail(
          id: 'n1',
          title: 'Graphs Notes',
          extractedText: 'BFS uses a queue.',
        ),
      );

      expect(cache.readTasks().length, 1);
      expect(cache.readFlashcards().length, 1);
      expect(cache.readQueuedReviews().length, 1);
      expect(cache.readNotes().length, 1);
      expect(cache.readNoteDetail('n1')?.extractedText, 'BFS uses a queue.');

      await cache.clearUserData();

      expect(cache.readTasks(), isEmpty);
      expect(cache.readFlashcards(), isEmpty);
      expect(cache.readQueuedReviews(), isEmpty);
      expect(cache.readNotes(), isEmpty);
      expect(cache.readNoteDetail('n1'), isNull);
      // Theme preference persists across logout.
      expect(cache.getThemeMode(), ThemeMode.dark);
    });
  });

  group('5-tab navigation shell', () {
    testWidgets('renders all 5 tabs when authenticated', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final prefs = await SharedPreferences.getInstance();
      final cache = OfflineCache(prefs);
      final tokenStore = _InMemoryTokenStore()..token = 'valid-token';
      final dio = Dio(BaseOptions(baseUrl: 'https://example.test'));
      dio.httpClientAdapter = _FakeAdapter((options) {
        if (options.path == '/api/auth/me') {
          return ResponseBody.fromString(
            '{"user":{"_id":"u1","name":"Arjith","email":"a@b.com","streak":5,"subjects":["DSA"]}}',
            200,
            headers: {
              'content-type': ['application/json'],
            },
          );
        }
        if (options.path == '/api/planner') {
          return ResponseBody.fromString('{"tasks":[]}', 200, headers: {
            'content-type': ['application/json'],
          });
        }
        if (options.path == '/api/notifications') {
          return ResponseBody.fromString('{"items":[],"unreadCount":0}', 200,
              headers: {
                'content-type': ['application/json'],
              });
        }
        return ResponseBody.fromString('{}', 200, headers: {
          'content-type': ['application/json'],
        });
      });

      final api = ApiClient(tokenStore: tokenStore, dio: dio);
      final authState = AuthState(api: api, cache: cache);
      final themeState = ThemeState(cache);
      await tester.runAsync(() async {
        await authState.bootstrap();
      });

      await tester.pumpWidget(
        EduMindApp(
          api: api,
          cache: cache,
          authState: authState,
          themeState: themeState,
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await tester.pump(const Duration(milliseconds: 200));

      expect(find.byType(NavigationBar), findsOneWidget);
      expect(find.text('Today'), findsWidgets);
      expect(find.text('Tutor'), findsOneWidget);
      expect(find.text('Library'), findsOneWidget);
      expect(find.text('Practice'), findsOneWidget);
      expect(find.text('Me'), findsOneWidget);
    });

    testWidgets(
      'renders Tutor markdown reply in Dark mode with zero exceptions',
      (tester) async {
        SharedPreferences.setMockInitialValues({'edumind_theme_mode': 'dark'});
        final prefs = await SharedPreferences.getInstance();
        final cache = OfflineCache(prefs);
        final tokenStore = _InMemoryTokenStore()..token = 'valid-token';
        final dio = Dio(BaseOptions(baseUrl: 'https://example.test'));
        dio.httpClientAdapter = _FakeAdapter((options) {
          if (options.path == '/api/auth/me') {
            return ResponseBody.fromString(
              '{"user":{"_id":"u1","name":"Arjith","email":"a@b.com","streak":5,"subjects":["DSA"]}}',
              200,
              headers: {
                'content-type': ['application/json'],
              },
            );
          }
          if (options.path == '/api/planner') {
            return ResponseBody.fromString('{"tasks":[]}', 200, headers: {
              'content-type': ['application/json'],
            });
          }
          if (options.path == '/api/notifications') {
            return ResponseBody.fromString('{"items":[],"unreadCount":0}', 200,
                headers: {
                  'content-type': ['application/json'],
                });
          }
          if (options.path == '/api/tutor/sessions') {
            return ResponseBody.fromString('{"sessions":[]}', 200, headers: {
              'content-type': ['application/json'],
            });
          }
          if (options.path == '/api/tutor/ask') {
            return ResponseBody.fromString(
              '{"sessionId":"s1","answer":"# Binary Search\\n\\nUse **divide and conquer** in `O(log n)` time.\\n\\n```dart\\nint mid = (lo + hi) ~/ 2;\\n```"}',
              200,
              headers: {
                'content-type': ['application/json'],
              },
            );
          }
          return ResponseBody.fromString('{}', 200, headers: {
            'content-type': ['application/json'],
          });
        });

        final api = ApiClient(tokenStore: tokenStore, dio: dio);
        final authState = AuthState(api: api, cache: cache);
        final themeState = ThemeState(cache);
        expect(themeState.mode, ThemeMode.dark);

        await tester.runAsync(() async {
          await authState.bootstrap();
        });

        await tester.pumpWidget(
          EduMindApp(
            api: api,
            cache: cache,
            authState: authState,
            themeState: themeState,
          ),
        );
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 200));

        // Switch to Tutor tab
        await tester.tap(find.text('Tutor'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 200));

        // Send a question to receive Markdown reply
        await tester.enterText(
          find.byType(TextField),
          'Explain binary search',
        );
        await tester.tap(find.byTooltip('Send'));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 300));
        await tester.pump(const Duration(milliseconds: 300));

        expect(find.text('Binary Search'), findsOneWidget);
        expect(
          find.textContaining('int mid = (lo + hi) ~/ 2;'),
          findsOneWidget,
        );

        // Tap the rendered Markdown to confirm zero null-check crashes
        await tester.tap(find.text('Binary Search'));
        await tester.pump();
        expect(tester.takeException(), isNull);
      },
    );
  });
}

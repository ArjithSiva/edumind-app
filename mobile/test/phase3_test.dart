import 'dart:convert';

import 'package:edumind_app/models/tutor_models.dart';
import 'package:edumind_app/screens/tutor/tutor_screen.dart';
import 'package:edumind_app/services/tutor_sse_parser.dart';
import 'package:edumind_app/theme/app_theme.dart';
import 'package:edumind_app/widgets/markdown_math_view.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

void main() {
  group('SSE byte stream parser', () {
    test('handles split multibyte UTF-8 chunks and CRLF events', () async {
      final raw = 'event: meta\r\ndata: {"sessionId":"s1","model":"llama"}\r\n\r\n'
          'event: delta\ndata: {"text":"O(n log n) → π 🚀"}\n\n'
          'event: done\ndata: {"source":"ai"}\n\n';
      final bytes = utf8.encode(raw);
      // Split every 3 bytes to guarantee cutting right through multibyte UTF-8 sequences.
      final chunks = <List<int>>[];
      for (var i = 0; i < bytes.length; i += 3) {
        chunks.add(bytes.sublist(i, (i + 3).clamp(0, bytes.length)));
      }

      final events = await parseSseByteStream(Stream.fromIterable(chunks)).toList();
      expect(events.length, 3);
      expect(events[0].event, 'meta');
      expect(jsonDecode(events[0].data)['sessionId'], 's1');
      expect(events[1].event, 'delta');
      expect(jsonDecode(events[1].data)['text'], 'O(n log n) → π 🚀');
      expect(events[2].event, 'done');
    });
  });

  group('markdownToSpeech', () {
    test('strips code blocks, LaTeX, links, headings and emphasis', () {
      const md = '# Title\n\nHere is **bold** and `x = 1`.\n\n'
          '```python\nprint("hi")\n```\n\n'
          r'$$\frac{a}{b}$$'
          '\n\nRead [Docs](https://example.com).';
      final spoken = markdownToSpeech(md);
      expect(spoken.contains('```'), isFalse);
      expect(spoken.contains(r'\frac'), isFalse);
      expect(spoken.contains('**'), isFalse);
      expect(spoken.contains('code shown on screen'), isTrue);
      expect(spoken.contains('formula shown on screen'), isTrue);
      expect(spoken.contains('Docs'), isTrue);
    });
  });

  testWidgets('MarkdownMathView does not throw on malformed mid-stream LaTeX', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        home: const Scaffold(
          body: SingleChildScrollView(
            child: MarkdownMathView(
              data: 'Intro text\n\n' r'$$\frac{a}{$$' '\n\n```dart\nvoid main() {}\n```',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.textContaining('Intro text'), findsOneWidget);
    expect(find.text('DART'), findsOneWidget);
  });

  testWidgets('TutorScreen renders cleanly at 320px width', (tester) async {
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          home: const Scaffold(body: SafeArea(child: TutorScreen())),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('AI Tutor'), findsOneWidget);
    expect(find.text('Hands-free'), findsOneWidget);
    expect(find.text('Ask anything'), findsOneWidget);
  });
}

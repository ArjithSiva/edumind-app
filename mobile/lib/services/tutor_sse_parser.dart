import 'dart:async';
import 'dart:convert';

import '../models/tutor_models.dart';

/// Parses an SSE byte stream safely:
/// 1. Pipes raw bytes through [utf8.decoder] so multibyte chars split across
///    network packets never corrupt.
/// 2. Buffers incomplete lines until `\n`.
/// 3. Emits [SseEvent] on blank-line event boundaries.
Stream<SseEvent> parseSseByteStream(Stream<List<int>> byteStream) async* {
  var buffer = '';
  var currentEvent = 'message';
  final dataLines = <String>[];

  await for (final chunk in byteStream.transform(utf8.decoder)) {
    buffer += chunk;
    while (true) {
      final nlIndex = buffer.indexOf('\n');
      if (nlIndex == -1) break;
      final rawLine = buffer.substring(0, nlIndex);
      buffer = buffer.substring(nlIndex + 1);
      final line = rawLine.endsWith('\r') ? rawLine.substring(0, rawLine.length - 1) : rawLine;

      if (line.isEmpty) {
        if (dataLines.isNotEmpty) {
          yield SseEvent(event: currentEvent, data: dataLines.join('\n'));
          dataLines.clear();
        }
        currentEvent = 'message';
        continue;
      }

      if (line.startsWith(':')) continue; // SSE comment / keep-alive
      if (line.startsWith('event:')) {
        currentEvent = line.substring(6).trim();
      } else if (line.startsWith('data:')) {
        final value = line.substring(5);
        dataLines.add(value.startsWith(' ') ? value.substring(1) : value);
      }
    }
  }

  // Flush trailing event if stream closed without trailing blank line.
  if (dataLines.isNotEmpty) {
    yield SseEvent(event: currentEvent, data: dataLines.join('\n'));
  }
}

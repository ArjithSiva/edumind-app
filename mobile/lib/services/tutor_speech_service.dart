import 'package:flutter_tts/flutter_tts.dart';

import '../models/tutor_models.dart';

/// Thin wrapper over [FlutterTts] for reading tutor replies aloud.
class TutorSpeechService {
  TutorSpeechService() : _tts = FlutterTts();

  final FlutterTts _tts;
  bool _initialized = false;

  Future<void> init({void Function()? onComplete}) async {
    if (!_initialized) {
      _initialized = true;
      try {
        await _tts.setLanguage('en-US');
        await _tts.setSpeechRate(0.5);
      } catch (_) {
        // Ignore on unsupported platforms / tests.
      }
    }
    if (onComplete != null) {
      _tts.setCompletionHandler(onComplete);
      _tts.setCancelHandler(() {});
      _tts.setErrorHandler((_) => onComplete());
    }
  }

  Future<void> setSpeed(double rate) async {
    try {
      await _tts.setSpeechRate(rate.clamp(0.3, 0.85));
    } catch (_) {}
  }

  Future<void> speakMarkdown(String markdown, {void Function()? onComplete}) async {
    final clean = markdownToSpeech(markdown);
    if (clean.isEmpty) {
      onComplete?.call();
      return;
    }
    await init(onComplete: onComplete);
    await stop();
    try {
      await _tts.speak(clean);
    } catch (_) {
      onComplete?.call();
    }
  }

  Future<void> stop() async {
    try {
      await _tts.stop();
    } catch (_) {}
  }
}

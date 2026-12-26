import 'package:material_ui/material_ui.dart';
import '../services/offline_cache.dart';

class ThemeState extends ChangeNotifier {
  ThemeState(this._cache) : _mode = _cache.getThemeMode();

  final OfflineCache _cache;
  ThemeMode _mode;

  ThemeMode get mode => _mode;

  Future<void> setMode(ThemeMode next) async {
    if (_mode == next) return;
    _mode = next;
    notifyListeners();
    await _cache.setThemeMode(next);
  }
}

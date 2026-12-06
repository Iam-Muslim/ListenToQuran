import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

/// Zero-dependency Android 13+ (API 33+) runtime POST_NOTIFICATIONS requester.
/// Runs once per app session when playback starts; safely no-ops on older Android,
/// iOS, Windows, Web, or if MainActivity.kt has not been applied yet.
class NotificationPermission {
  static const _channel = MethodChannel('app.listen2quran/permissions');
  static bool _requested = false;

  static Future<void> ensureRequestedOnce() async {
    if (_requested) return;
    _requested = true;
    if (kIsWeb || defaultTargetPlatform != TargetPlatform.android) return;
    try {
      await _channel.invokeMethod<void>('requestNotifications');
    } catch (_) {
      // Safe no-op if platform channel is not registered yet.
    }
  }
}

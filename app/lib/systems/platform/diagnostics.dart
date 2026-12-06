import 'package:flutter/foundation.dart';

/// Zero-overhead debug-only structured logger (no-op in release builds).
class LogSystem {
  void info(String tag, String message) {
    if (kDebugMode) debugPrint('[INFO] [$tag] $message');
  }

  void warn(String tag, String message) {
    if (kDebugMode) debugPrint('[WARN] [$tag] $message');
  }

  void error(String tag, String message) {
    if (kDebugMode) debugPrint('[ERROR] [$tag] $message');
  }
}

/// Isolated Global Uncaught Error Guard.
class ErrorGuard {
  static void install(LogSystem log) {
    final prevFlutterError = FlutterError.onError;
    FlutterError.onError = (FlutterErrorDetails details) {
      log.error(
        'CRASH',
        '${details.exceptionAsString()} (${details.library ?? 'flutter'})',
      );
      prevFlutterError?.call(details);
    };

    PlatformDispatcher.instance.onError = (Object error, StackTrace stack) {
      log.error('ASYNC', '$error');
      return false;
    };
  }
}

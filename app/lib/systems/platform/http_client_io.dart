import 'dart:io';
import 'package:cronet_http/cronet_http.dart';
import 'package:http/http.dart' as http;

CronetEngine? _sharedEngine;
bool _cronetUnavailable = false;

http.Client createClient() {
  if (Platform.isAndroid && !_cronetUnavailable) {
    try {
      _sharedEngine ??= CronetEngine.build(
        cacheMode: CacheMode.memory,
        cacheMaxSize: 4 * 1024 * 1024,
        enableHttp2: true,
        enableQuic: true,
        enableBrotli: true,
        userAgent: 'Listen2Quran/1.0',
      );
      return CronetClient.fromCronetEngine(_sharedEngine!, closeEngine: false);
    } catch (_) {
      // Fallback cleanly on devices without Play Services Cronet or in VM unit tests.
      _cronetUnavailable = true;
    }
  }
  return http.Client();
}

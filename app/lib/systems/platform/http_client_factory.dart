import 'package:http/http.dart' as http;
import 'http_client_web.dart'
    if (dart.library.io) 'http_client_io.dart' as impl;

/// Creates the fastest native HTTP client for the current platform:
/// - Android: Chromium Cronet (HTTP/3 QUIC + HTTP/2 + Brotli + shared connection pool)
/// - Web / iOS / Windows: standard platform `http.Client`
http.Client createPlatformHttpClient() => impl.createClient();

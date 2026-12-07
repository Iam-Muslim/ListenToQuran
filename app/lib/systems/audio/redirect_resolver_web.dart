import 'redirect_resolver.dart';

class _WebAudioRedirectResolver implements AudioRedirectResolver {
  @override
  Future<String> resolve(String url) => Future<String>.value(url);

  @override
  void invalidate(String url) {}

  @override
  void dispose() {}
}

AudioRedirectResolver createResolver() => _WebAudioRedirectResolver();

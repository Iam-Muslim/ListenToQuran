import 'models.dart';

class AppStrings {
  final AppLang lang;
  const AppStrings(this.lang);

  bool get isAr => lang == AppLang.ar;

  String get reciters => isAr ? 'قراء' : 'Reciters';
  String get bySurah => isAr ? 'سور' : 'Surahs';
  String get library => isAr ? 'مكتبتي' : 'Library';
  String get playlists => isAr ? 'قوائم التشغيل' : 'Playlists';
  String get recentlyPlayed => isAr ? 'الاستماع الأخير' : 'Recently Played';
  String get newPlaylist => isAr ? 'قائمة جديدة' : 'New Playlist';
  String get playNext => isAr ? 'تشغيل تالياً' : 'Play Next';
  String get addToQueue => isAr ? 'إضافة إلى القائمة' : 'Add to Queue';
  String get addToPlaylist => isAr ? 'إضافة إلى قائمة تشغيل' : 'Add to Playlist';
}

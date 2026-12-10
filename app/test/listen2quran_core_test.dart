import 'package:flutter_test/flutter_test.dart';
import 'package:listen2quran/core/models.dart';
import 'package:listen2quran/core/search_utils.dart';
import 'package:listen2quran/systems/audio/queue_system.dart';
import 'package:listen2quran/systems/data/playlist_system.dart';
import 'package:listen2quran/systems/data/timing_system.dart';
import 'package:listen2quran/systems/storage/file_store.dart';

void main() {
  group('PlaybackTrack legacy URL migration', () {
    test('migrates old HF repo name and retired /api/* routes on load', () {
      final track = PlaybackTrack.fromJson({
        'reciterSlug': 'ahmad-al-nufais',
        'reciterNameEn': 'Ahmad Al-Nufais',
        'reciterNameAr': 'أحمد النفيس',
        'surahNumber': 3,
        'surahNameEn': 'Aal-E-Imran',
        'surahNameAr': 'آل عمران',
        'streamUrl': 'https://listen2quran.app/api/stream/ahmad-al-nufais/003',
        'downloadUrl':
            'https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/ahmad-al-nufais/003.flac',
        'timingBaseUrl': 'https://listen2quran.app/api/timing/ahmad-al-nufais',
      });

      expect(
        track.streamUrl,
        'https://listen2quraan.pages.dev/audio/ahmad-al-nufais/003',
      );
      expect(
        track.downloadUrl,
        'https://huggingface.co/datasets/TheGreatQuran/Listen2Quran/resolve/main/Restored-Audios/ahmad-al-nufais/003.flac',
      );
      expect(
        track.timingBaseUrl,
        'https://listen2quraan.pages.dev/timing/ahmad-al-nufais',
      );
    });

    test('preserves empty timingBaseUrl for reciters without timing', () {
      final track = PlaybackTrack.fromJson({
        'reciterSlug': 'abdullah-kamel-2',
        'surahNumber': 1,
        'streamUrl': 'https://listen2quraan.pages.dev/audio/flac/abdullah-kamel-2/001',
        'downloadUrl': 'https://listen2quraan.pages.dev/audio/flac/abdullah-kamel-2/001',
        'timingBaseUrl': '',
      });
      expect(track.timingBaseUrl, isEmpty);
    });
  });

  group('Reciter.resolveAudioUrls 3-tier resolution', () {
    test('selects M4A when available and falls back to FLAC for raw-only surahs', () {
      final reciter = Reciter.fromJson({
        'slug': 'abdullah-kamel',
        'name_en': 'Abdullah Kamel',
        'name_ar': 'عبدالله كامل',
        'stream_base_url':
            'https://huggingface.co/datasets/TheGreatQuran/Listen2Quran/resolve/main/Restored-Audios/abdullah-kamel/m4a',
        'refined_base_url':
            'https://huggingface.co/datasets/TheGreatQuran/Listen2Quran/resolve/main/Restored-Audios/abdullah-kamel/flac_refined',
        'master_base_url':
            'https://huggingface.co/datasets/TheGreatQuran/Listen2Quran/resolve/main/Restored-Audios/abdullah-kamel',
        'available_surahs': [1, 2],
        'stream_available_surahs': [1],
        'refined_available_surahs': [1],
        'has_timing': true,
      });

      final s1 = reciter.resolveAudioUrls(1, baseUrl: 'https://listen2quraan.pages.dev');
      expect(s1.streamUrl, endsWith('/m4a/001.m4a'));
      expect(s1.fallbackUrl, endsWith('/flac_refined/001.flac'));

      final s2 = reciter.resolveAudioUrls(2, baseUrl: 'https://listen2quraan.pages.dev');
      expect(s2.streamUrl, endsWith('/abdullah-kamel/002.flac'));
      expect(s2.fallbackUrl, endsWith('/abdullah-kamel/002.flac'));
    });
  });

  group('FileStore.detectExtension', () {
    test('detects .m4a and .flac from headers or URL', () {
      expect(FileStore.detectExtension(contentType: 'audio/mp4'), '.m4a');
      expect(FileStore.detectExtension(contentType: 'audio/flac'), '.flac');
      expect(
        FileStore.detectExtension(
          resolvedUri: Uri.parse('https://example.com/Restored-Audios/test/001.flac'),
        ),
        '.flac',
      );
    });
  });

  group('QueueSystem transitions', () {
    PlaybackTrack makeTrack(int n) => PlaybackTrack(
          reciterSlug: 'test',
          reciterNameEn: 'Test',
          reciterNameAr: 'اختبار',
          surahNumber: n,
          surahNameEn: 'Surah $n',
          surahNameAr: 'سورة $n',
          streamUrl: 'https://listen2quraan.pages.dev/audio/test/${n.toString().padLeft(3, '0')}',
          downloadUrl: 'https://listen2quraan.pages.dev/audio/flac/test/${n.toString().padLeft(3, '0')}',
        );

    test('maintains currentIndex across playNext, reorder, removeAt, and repeatAll', () {
      final q = QueueSystem();
      q.replaceQueue([makeTrack(1), makeTrack(2), makeTrack(3)], startIndex: 0);
      expect(q.currentTrack?.surahNumber, 1);

      q.playNext(makeTrack(99));
      expect(q.tracks[1].surahNumber, 99);
      expect(q.advanceNext(), isTrue);
      expect(q.currentTrack?.surahNumber, 99);

      q.reorder(1, 3);
      expect(q.currentIndex, 3);
      expect(q.currentTrack?.surahNumber, 99);

      q.cycleRepeatMode(); // off -> all
      expect(q.repeatMode, PlaybackRepeatMode.all);
      expect(q.advanceNext(), isTrue);
      expect(q.currentTrack?.surahNumber, 1);

      final removedCurrent = q.removeAt(0);
      expect(removedCurrent, isTrue);
      expect(q.tracks.length, 3);
      q.dispose();
    });
  });

  group('PlaylistSystem favorites deduplication', () {
    test('recognizes Arabic مفضلتي and المفضلة without duplicating', () async {
      final ps = PlaylistSystem();
      const t1 = PlaybackTrack(
        reciterSlug: 'r1',
        reciterNameEn: 'R1',
        reciterNameAr: 'ق1',
        surahNumber: 1,
        surahNameEn: 'Al-Fatihah',
        surahNameAr: 'الفاتحة',
        streamUrl: 'https://listen2quraan.pages.dev/audio/r1/001',
        downloadUrl: 'https://listen2quraan.pages.dev/audio/flac/r1/001',
      );
      await ps.createPlaylist('مفضلتي');
      final added = await ps.toggleFavoriteTrack(t1, isAr: true);
      expect(added, isTrue);
      expect(ps.playlists.length, 1);
      expect(ps.isFavoriteTrack(t1.saveKey), isTrue);

      final backup = ps.exportBackupJson();
      final ps2 = PlaylistSystem();
      expect(await ps2.importBackupJson(backup), isTrue);
      expect(ps2.isFavoriteTrack(t1.saveKey), isTrue);

      ps.dispose();
      ps2.dispose();
    });
  });

  group('SearchUtils Arabic & English normalization', () {
    test('normalizes Arabic diacritics, Alef variants, Taa Marbuta, and digits', () {
      expect(SearchUtils.normalize('سُورَةُ الْبَقَرَة'), 'سوره البقره');
      expect(SearchUtils.normalize('أحمد النفيس'), 'احمد النفيس');
      expect(SearchUtils.matchesSurah(query: '٢', number: 2, nameEn: 'Al-Baqarah', nameAr: 'البقرة'), isTrue);
      expect(SearchUtils.matchesSurah(query: 'fatiha', number: 1, nameEn: 'Al-Fatihah', nameAr: 'الفاتحة'), isTrue);
    });
  });

  group('TimingSystem binary search helpers', () {
    test('finds active word and ayah accurately', () {
      const words = [
        TimedWord(ayah: 1, position: 1, text: 'بِسْمِ', startMs: 0, endMs: 500),
        TimedWord(ayah: 1, position: 2, text: 'اللَّهِ', startMs: 500, endMs: 1100),
        TimedWord(ayah: 2, position: 1, text: 'الْحَمْدُ', startMs: 1200, endMs: 2000),
      ];
      expect(TimingSystem.findActiveWord(words, 250)?.text, 'بِسْمِ');
      expect(TimingSystem.findActiveWord(words, 800)?.text, 'اللَّهِ');
      expect(TimingSystem.findActiveWord(words, 1500)?.ayah, 2);
    });
  });
}

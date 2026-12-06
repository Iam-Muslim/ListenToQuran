// Production-grade Arabic & English Quran search normalization and
// unified favorite-first reciter ordering. Zero Flutter dependencies.
import 'models.dart';

class SearchUtils {
  /// Single-pass zero-regex normalizer for Arabic & English Quran search:
  /// - Converts Arabic-Indic digits (٠-٩) to ASCII (0-9)
  /// - Strips tashkeel/diacritics & tatweel in-place
  /// - Unifies Alef (أ إ آ ٱ -> ا), Taa Marbuta (ة -> ه), Alef Maksura (ى -> ي),
  ///   and Hamza seats (ؤ -> و, ئ -> ي)
  /// - Converts punctuation to single collapsed spaces in one pass
  static String normalize(String input) {
    if (input.isEmpty) return '';
    final sb = StringBuffer();
    bool prevSpace = true; // trims leading spaces automatically
    final units = input.codeUnits;
    for (int i = 0; i < units.length; i++) {
      var code = units[i];
      // Fast ASCII lowercase A..Z -> a..z
      if (code >= 0x41 && code <= 0x5A) {
        code += 32;
      }
      // Skip Arabic diacritics (064B..065F), superscript alef (0670), tatweel (0640)
      if ((code >= 0x064B && code <= 0x065F) || code == 0x0670 || code == 0x0640) {
        continue;
      }
      // Treat whitespace & punctuation as a single space separator
      final isSep = code <= 0x20 ||
          code == 0x27 || // '
          code == 0x60 || // `
          code == 0x2019 || // ’
          code == 0x2018 || // ‘
          code == 0x2D || // -
          code == 0x5F || // _
          code == 0x2E || // .
          code == 0x2C || // ,
          code == 0x2F || // /
          code == 0x5C; // \
      if (isSep) {
        if (!prevSpace) {
          sb.writeCharCode(0x20);
          prevSpace = true;
        }
        continue;
      }
      prevSpace = false;
      // Arabic-Indic digits ٠..٩ -> 0..9
      if (code >= 0x0660 && code <= 0x0669) {
        sb.writeCharCode(0x30 + (code - 0x0660));
      } else if (code >= 0x06F0 && code <= 0x06F9) {
        sb.writeCharCode(0x30 + (code - 0x06F0));
      } else {
        switch (code) {
          case 0x0623: // أ
          case 0x0625: // إ
          case 0x0622: // آ
          case 0x0671: // ٱ
            sb.writeCharCode(0x0627); // ا
          case 0x0629: // ة
            sb.writeCharCode(0x0647); // ه
          case 0x0649: // ى
            sb.writeCharCode(0x064A); // ي
          case 0x0624: // ؤ
            sb.writeCharCode(0x0648); // و
          case 0x0626: // ئ
            sb.writeCharCode(0x064A); // ي
          default:
            sb.writeCharCode(code);
        }
      }
    }
    final out = sb.toString();
    return out.endsWith(' ') ? out.substring(0, out.length - 1) : out;
  }

  static String _stripSurahPrefix(String norm) {
    for (final prefix in const ['سوره ', 'surah ', 'surat ', 'sura ']) {
      if (norm.startsWith(prefix)) {
        return norm.substring(prefix.length).trim();
      }
    }
    return norm;
  }

  static bool _matchesTokens(String queryNorm, List<String> fields) {
    if (queryNorm.isEmpty) return true;
    final cleanQ = _stripSurahPrefix(queryNorm);
    if (cleanQ.isEmpty) return true;

    final tokens = cleanQ.split(' ').where((t) => t.isNotEmpty).toList(growable: false);
    final compactQ = cleanQ.replaceAll(' ', '');

    final normFields = fields
        .where((f) => f.isNotEmpty)
        .map(normalize)
        .where((f) => f.isNotEmpty)
        .toList(growable: false);
    if (normFields.isEmpty) return false;

    final joined = normFields.join(' ');
    final compactJoined = joined.replaceAll(' ', '');

    // Fast path: compact match (handles "yasin" vs "Ya-Sin", "abdulbasit" vs "Abdul Basit",
    // "alfatihah" vs "Al-Fatihah", "arrad" vs "Ar-Ra'd").
    if (compactQ.length >= 2 && compactJoined.contains(compactQ)) {
      return true;
    }

    // Multi-word AND matching: every token in the query must match somewhere
    // (prevents false positives on partial unrelated matches).
    return tokens.every((tok) {
      if (joined.contains(tok)) return true;
      // Also match Arabic words with or without leading "ال"
      if (tok.startsWith('ال') && tok.length > 2) {
        return joined.contains(tok.substring(2));
      }
      // Handle English trailing silent 'h' differences (e.g. "fatiha" vs "fatihah", "baqara" vs "baqarah")
      if (tok.endsWith('h') && tok.length > 3) {
        return compactJoined.contains(tok.substring(0, tok.length - 1));
      }
      return false;
    });
  }

  static bool matchesSurah({
    required String query,
    required int number,
    required String nameEn,
    required String nameAr,
  }) {
    final q = normalize(query);
    if (q.isEmpty) return true;
    final parsedNum = int.tryParse(q);
    if (parsedNum != null) {
      return number == parsedNum || number.toString().startsWith(q);
    }
    return _matchesTokens(q, [nameEn, nameAr]);
  }

  static bool matchesReciter({
    required String query,
    required Reciter reciter,
  }) {
    final q = normalize(query);
    if (q.isEmpty) return true;
    return _matchesTokens(q, [
      reciter.nameEn,
      reciter.nameAr,
      reciter.slug,
      reciter.country,
      reciter.displayCountry(AppLang.ar),
    ]);
  }

  /// Returns a new list with loved/favorited reciters pinned first in exact favorite order,
  /// preserving catalog order for all remaining reciters.
  static List<Reciter> sortRecitersByFavorite(
    Iterable<Reciter> reciters,
    List<String> favoriteSlugs,
  ) {
    final list = reciters.toList();
    if (favoriteSlugs.isEmpty) return list;
    list.sort((a, b) {
      final ia = favoriteSlugs.indexOf(a.slug);
      final ib = favoriteSlugs.indexOf(b.slug);
      final aFav = ia != -1;
      final bFav = ib != -1;
      if (aFav && bFav) return ia.compareTo(ib);
      if (aFav) return -1;
      if (bFav) return 1;
      return 0;
    });
    return list;
  }
}

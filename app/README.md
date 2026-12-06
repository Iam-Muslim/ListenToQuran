# Listen2Quran (Flutter v1.0.0)

Minimal, zero-DSP, 100% offline-font cross-platform Quran audio player for **Android, iOS, Windows, and Web**, powered by the open Listen2Quran API (`https://listen2quraan.pages.dev`) and MP3Quran API v4.

## Project Structure
- `lib/core/` — Pure Dart models (`models.dart`), localization (`l10n.dart`), and Arabic search normalization (`search_utils.dart`). Zero Flutter imports.
- `lib/systems/` — Strictly isolated engines (zero Material UI imports):
  - `audio/` — Zero-DSP 48 kHz lossless FLAC playback (`AudioSystem`), `QueueSystem`, OS `MediaSessionBridge`, platform audio sources.
  - `data/` — `ApiSystem` (health-versioned catalog), `TimingSystem` (unified MP3Quran v4 canonical text + word/letter timings + Quran.com v4 timings with background-isolate `compute` JSON decode), `DownloadSystem`, `PlaylistSystem`.
  - `storage/` — `StorageSystem`, `FileStore` (offline audio + timing/text store), and 1 MB sparse block-range `StreamCacheProxy` with strict TCP backpressure.
  - `platform/` — `diagnostics.dart` (`LogSystem` + `ErrorGuard`), `notification_permission.dart`.
- `lib/app/` — Composition root (`AppServices` & `ServicesScope`).
- `lib/ui/` — Pure presentation (zero `dart:io` or `just_audio` imports):
  - `screens/` — `RecitersView`, `SurahsView`, `BySurahView`, `LibraryView`, `PlaylistDetailView`.
  - `player/` — `NowPlayingSheet` (with Focus Mode & per-reciter color cycling), `QuranTimelineBar`, `PlayerBar`.
  - `sheets/` — `player_modals.dart`, `playlist_picker.dart`, `settings_sheet.dart`.
  - `widgets/` — `ReciterPosterCard`, `ReciterSearchList`, `PillSearchField`, `SurahBadge`, `skeleton_loaders.dart`.

## Key Highlights
- **Bit-exact Zero-DSP audio:** Raw 48 kHz lossless FLAC pass-through on every platform.
- **Bundled offline fonts (`assets/fonts/`):** Official KFGQPC `UthmanicHafs1Ver18.ttf` for Quran text, `Amiri-Bold.ttf` for Arabic-Indic ayah numbers, and `IBMPlexSansArabic` for UI.
- **Eye-comfort Quran highlighting:** Unified MP3Quran v4 text cached once per surah, lazy per-ayah single-line rendering, pure-luminance warm ivory continuous RTL sweep, and Focus Mode (`38px` calligraphy).
- **100% offline playback:** Both cached streaming and manual downloads persist audio, timings, and Quran text to disk.

## Setup & Run
- **Windows:** `.\setup.ps1` then `flutter run -d windows --release`
- **macOS / Linux:** `chmod +x setup.sh && ./setup.sh` then `flutter run --release`

## Platform Manifest Snippets (Android & iOS)
- Merge `platform_templates/android/AndroidManifest_snippet.xml` into `android/app/src/main/AndroidManifest.xml`.
- Merge `platform_templates/ios/Info_plist_snippet.xml` into `ios/Runner/Info.plist`.

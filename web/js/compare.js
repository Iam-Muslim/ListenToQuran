// Lazy-loaded Before & After A/B Waveform Studio module
function renderCompareSelectors() {
  if (!state.catalog) return;
  const isAr = state.lang === "ar";
  const recSel = $("compareReciterSel");
  recSel.innerHTML = state.catalog.reciters.map((r) => `<option value="${r.id}">${isAr ? r.name_ar : r.name_en}</option>`).join("");
  if (state.compareReciterId) recSel.value = state.compareReciterId;
  syncCustomSelect(recSel);
  populateCompareSurahs();
}

function populateCompareSurahs() {
  const rec = getReciterById(state.compareReciterId) || state.catalog?.reciters?.[0];
  if (!rec) return;
  const isAr = state.lang === "ar";
  const avail = getAvailableSurahs(rec);
  if (!avail.includes(state.compareSurah)) state.compareSurah = avail.includes(76) ? 76 : avail[0];
  $("compareSurahSel").innerHTML = avail.map((num) => {
    const s = SURAHS[num - 1];
    return `<option value="${num}">${num}. ${isAr ? s[1] : s[2]}</option>`;
  }).join("");
  $("compareSurahSel").value = String(state.compareSurah);
  syncCustomSelect($("compareSurahSel"));
}

const AB_SHOWCASE_PRESETS = [
  { slug: "yasser-al-dosari", surah: 76 },
  { slug: "husary", surah: 1 },
  { slug: "minshawi", surah: 76 },
  { slug: "islam-sobhi", surah: 76 },
];

function renderComparePresets() {
  const wrap = $("abPresets");
  if (!wrap || !state.catalog) return;
  const isAr = state.lang === "ar";
  const recommended = state.catalog.reciters.filter((r) => r.recommended && r.original_base_url);
  const items = recommended.length
    ? recommended.map((rec) => {
        const preset = AB_SHOWCASE_PRESETS.find((p) => p.slug === rec.slug || p.slug === rec.id);
        return { rec, surah: preset ? preset.surah : 76 };
      })
    : AB_SHOWCASE_PRESETS.map((p) => ({ ...p, rec: getReciterById(p.slug) })).filter((p) => p.rec && p.rec.original_base_url);

  wrap.innerHTML = "";
  items.forEach((p) => {
    const avail = getAvailableSurahs(p.rec);
    const num = avail.includes(p.surah) ? p.surah : avail[0];
    const active = state.compareReciterId === p.rec.id;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ab-preset-chip" + (active ? " is-active" : "");
    const [pTop] = getReciterPalette(p.rec);
    const fullName = isAr ? p.rec.name_ar : p.rec.name_en;
    const parts = fullName.trim().split(/\s+/);
    const pillLabel = (!isAr && parts.length >= 3) ? `${parts[0]} ${parts[parts.length - 1]}` : fullName;
    btn.title = fullName;
    btn.innerHTML = `<span class="ab-preset-dot" style="background:${pTop}" aria-hidden="true"></span><span>${pillLabel}</span>`;
    btn.addEventListener("click", () => {
      const wasPlaying = player.abActive && !player.abAudio.paused;
      state.compareReciterId = p.rec.id;
      const nextAvail = getAvailableSurahs(p.rec);
      state.compareSurah = nextAvail.includes(state.compareSurah) ? state.compareSurah : num;
      renderCompare();
      if (wasPlaying) player.toggleABPlay().catch(() => {});
    });
    wrap.appendChild(btn);
  });
}

function updateCompareStatusUI() {
  const rec = getReciterById(state.compareReciterId) || state.catalog?.reciters?.[0];
  const studioEl = $("abStudio");
  const playBtn = $("abPlayBtn");
  const playLabel = $("abPlayLabel");
  const origSourceEl = $("abOrigSource");
  if (!rec) return;

  const hasOrig = Boolean(player.abUrls.original);
  const isOrig = player.abMode === "original" && hasOrig;
  const activeDeck = player.abAudio;
  const isPlaying = player.abActive && !activeDeck.paused;
  const isLoading = player.abActive && activeDeck.readyState < 3 && !player.abError[isOrig ? "original" : "restored"];

  if (studioEl) {
    studioEl.dataset.mode = isOrig ? "original" : "restored";
    const isRtlUi = document.documentElement.dir === "rtl";
    const activeLabel = isOrig ? t("original") : t("restored");
    const incomingLabel = t("original");
    if ($("abPillLeft")) $("abPillLeft").textContent = isRtlUi ? incomingLabel : activeLabel;
    if ($("abPillRight")) $("abPillRight").textContent = isRtlUi ? activeLabel : incomingLabel;
    studioEl.classList.toggle("is-playing", isPlaying);
  }
  $("abRestBtn")?.classList.toggle("is-active", !isOrig);
  $("abRestBtn")?.classList.toggle("is-pending", player.abPendingMode === "restored");
  $("abRestBtn")?.setAttribute("aria-selected", !isOrig ? "true" : "false");
  $("abOrigBtn")?.classList.toggle("is-active", isOrig);
  $("abOrigBtn")?.classList.toggle("is-pending", player.abPendingMode === "original");
  $("abOrigBtn")?.setAttribute("aria-selected", isOrig ? "true" : "false");
  if ($("abOrigBtn")) $("abOrigBtn").disabled = !hasOrig;
  if ($("abPeekBtn")) $("abPeekBtn").disabled = !hasOrig;

  if (origSourceEl) {
    if (isOrig && rec.original_source_name) {
      const rawHref = rec.original_source_page || getOriginalUrl(rec, state.compareSurah);
      const href = rawHref === "https://quran.com/reciters/97" ? "https://quran.com/reciters/174" : rawHref;
      const srcKey = `${href}|${rec.original_source_name}`;
      if (origSourceEl.dataset.srcKey !== srcKey) {
        origSourceEl.dataset.srcKey = srcKey;
        origSourceEl.innerHTML = `<a href="${href}" target="_blank" rel="noopener">${rec.original_source_name}</a>`;
      }
    } else if (origSourceEl.dataset.srcKey) {
      origSourceEl.dataset.srcKey = "";
      origSourceEl.textContent = "";
    }
  }

  if (playBtn) {
    const nextState = isLoading ? "loading" : (isPlaying ? "playing" : "paused");
    playBtn.classList.toggle("is-loading", isLoading);
    if (playBtn.dataset.iconState !== nextState) {
      playBtn.dataset.iconState = nextState;
      const svgSlot = playBtn.querySelector("svg");
      const nextSvg = isLoading ? SVG_SPINNER : (isPlaying ? SVG_PAUSE : SVG_PLAY);
      if (svgSlot) svgSlot.outerHTML = nextSvg;
    }
    if (playLabel) playLabel.textContent = isLoading ? t("loadingSample") : (isPlaying ? t("pauseSample") : t("playSample"));
  }

  const seek = $("abSeek");
  if (seek) {
    seek.style.setProperty("--buf-pct", (player.getABBufferedRatio() * 100).toFixed(1) + "%");
  }
  if (state.view === "compare" && isPlaying && !abVisRaf) {
    startABVisualizer();
  }
}

let abLastTimeStr = "";
function updateCompareProgressUI(cur, dur) {
  const timeStr = `${formatTime(cur)} / ${formatTime(dur)}`;
  if (timeStr !== abLastTimeStr) {
    abLastTimeStr = timeStr;
    const el = $("abTime");
    if (el) el.textContent = timeStr;
  }
  const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
  const seek = $("abSeek");
  if (seek) {
    seek.value = String(Math.round(pct * 10));
    seek.style.setProperty("--seek-pct", pct.toFixed(2) + "%");
  }
  drawABOverview();
  if (state.view === "compare" && player.abActive && !player.abAudio.paused && !abVisRaf) {
    startABVisualizer();
  }
}

let abVisRaf = 0;
let abVisColorBlend = 0;
const AB_PEAK_RATE = 24;        // 24 real PCM samples per second (~41.6 ms resolution)
const AB_MAX_DECODE_BYTES = 12 * 1024 * 1024; // Cap full PCM decode at 12 MB to keep mobile RAM/data light
const AB_PEAK_CACHE_MAX = 6;    // Bounded FIFO cache (max 6 tracks in memory)
const abPeakCache = new Map();  // url -> { peaks: Float32Array, overview: Float32Array, duration: number, speechRms: number }
let abLastOverviewKey = "";
let abLastCenterSec = -1;
let abDecodeCtx = null;

// Live fallback ring buffer (only used while decoding or for >16MB surahs)
const AB_LIVE_SLOTS = 64;
const AB_LIVE_MS = 38;
const abRestLive = new Float32Array(AB_LIVE_SLOTS);
const abOrigLive = new Float32Array(AB_LIVE_SLOTS);
let abLiveHasData = false;
let abLiveLastTs = 0;
let abLiveAmpSmooth = 0;

function resetABWaveform() {
  abRestLive.fill(0);
  abOrigLive.fill(0);
  abLiveHasData = false;
  abLiveLastTs = 0;
  abLiveAmpSmooth = 0;
}

function setABWaveBadge(text) {
  const el = $("abWaveBadge");
  if (!el) return;
  if (text) {
    el.textContent = text;
    el.classList.add("is-show");
  } else {
    el.textContent = "";
    el.classList.remove("is-show");
  }
}

function buildPeakOverview(peaks) {
  const totalSlots = peaks.length;
  const ovLen = 220;
  const overview = new Float32Array(ovLen);
  for (let i = 0; i < ovLen; i++) {
    const s0 = Math.floor((i / ovLen) * totalSlots);
    const s1 = Math.max(s0 + 1, Math.floor(((i + 1) / ovLen) * totalSlots));
    let avg = 0;
    let mx = 0;
    for (let k = s0; k < s1; k++) {
      const v = peaks[k];
      avg += v;
      if (v > mx) mx = v;
    }
    avg /= (s1 - s0);
    overview[i] = mx < 0.02 ? 0 : (avg * 0.55 + mx * 0.45);
  }
  return overview;
}

function extractRealPeaks(audioBuffer) {
  const ch = audioBuffer.getChannelData(0);
  const dur = audioBuffer.duration;
  const totalSlots = Math.max(1, Math.ceil(dur * AB_PEAK_RATE));
  const rawLevels = new Float32Array(totalSlots);
  const blockSize = Math.max(1, Math.floor(ch.length / totalSlots));

  let speechSumSq = 0;
  let speechCount = 0;
  // O(n) 256-bin histogram for 95th-percentile active speech (zero array sort / GC stall)
  const hist = new Uint32Array(256);
  let activeCount = 0;

  for (let i = 0; i < totalSlots; i++) {
    const start = i * blockSize;
    const end = Math.min(ch.length, start + blockSize);
    let sumSq = 0;
    let maxAbs = 0;
    const stride = blockSize > 256 ? 4 : 1;
    let count = 0;
    for (let j = start; j < end; j += stride) {
      const s = ch[j];
      const a = s < 0 ? -s : s;
      sumSq += s * s;
      if (a > maxAbs) maxAbs = a;
      count++;
    }
    const rms = count ? Math.sqrt(sumSq / count) : 0;
    const level = rms * 0.65 + maxAbs * 0.35;
    rawLevels[i] = level;
    if (level >= 0.008) {
      speechSumSq += rms * rms;
      speechCount++;
    }
    if (level >= 0.004) {
      const bin = level >= 1 ? 255 : (level * 255) | 0;
      hist[bin]++;
      activeCount++;
    }
  }

  // Speech-normalize display height using 95th-percentile active speech level
  // so Denoised (-21 LUFS) and Original (-10 LUFS) share equal vocal height
  // while strictly preserving true silence (< -52 dB = 0.0 flat hairline)
  let p95 = 0.42;
  if (activeCount > 8) {
    const target = Math.floor(activeCount * 0.95);
    let acc = 0;
    for (let b = 0; b < 256; b++) {
      acc += hist[b];
      if (acc >= target) {
        p95 = Math.max(0.06, (b + 0.5) / 255);
        break;
      }
    }
  }
  const speechRms = speechCount > 0 ? Math.sqrt(speechSumSq / speechCount) : 0;
  const peaks = scalePeaksFromRaw(rawLevels, p95 * 1.12);
  return { rawLevels, p95, peaks, duration: dur, speechRms };
}

function scalePeaksFromRaw(rawLevels, refCeiling) {
  const n = rawLevels.length;
  const peaks = new Float32Array(n);
  const ceil = Math.max(0.06, refCeiling);
  // True denoised digital silence (< -62 dB) stays exact 0 while Original's
  // background hiss, room hum, and reverb/echo tails remain visible on the same scale
  for (let i = 0; i < n; i++) {
    const level = rawLevels[i];
    if (level < 0.0008) {
      peaks[i] = 0;
    } else {
      peaks[i] = Math.min(1, Math.pow((level - 0.0008) / ceil, 0.52));
    }
  }
  return peaks;
}

function syncSharedABScale() {
  if (!abDecodedRest || !abDecodedOrig) return;
  const sharedP95 = Math.max(abDecodedOrig.p95 || 0.06, abDecodedRest.p95 || 0.06);
  const sharedCeil = sharedP95 * 1.12;
  // Re-map both tracks onto the exact same real PCM amplitude ruler so Original
  // naturally shows its real fuller height + noise floor vs Denoised's cleaner, tighter wave
  abDecodedOrig.peaks = scalePeaksFromRaw(abDecodedOrig.rawLevels, sharedCeil);
  abDecodedRest.peaks = scalePeaksFromRaw(abDecodedRest.rawLevels, sharedCeil);
}

async function decodeTrackPeaks(url, signal) {
  if (!url) return null;
  if (abPeakCache.has(url)) return abPeakCache.get(url);
  try {
    const res = await fetch(url, { signal, mode: "cors" });
    if (!res.ok) return null;
    const cl = Number(res.headers.get("content-length") || 0);
    if (cl > AB_MAX_DECODE_BYTES) return null;
    const buf = await res.arrayBuffer();
    if (signal.aborted || buf.byteLength > AB_MAX_DECODE_BYTES) return null;
    const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!OfflineCtx && !AudioCtx) return null;
    if (!abDecodeCtx || abDecodeCtx.state === "closed") {
      abDecodeCtx = OfflineCtx ? new OfflineCtx(1, 1, 44100) : new AudioCtx();
    }
    const audioBuf = await abDecodeCtx.decodeAudioData(buf);
    if (signal.aborted) return null;
    const result = extractRealPeaks(audioBuf);
    if (abPeakCache.size >= AB_PEAK_CACHE_MAX) {
      const oldestKey = abPeakCache.keys().next().value;
      if (oldestKey !== undefined) abPeakCache.delete(oldestKey);
    }
    abPeakCache.set(url, result);
    return result;
  } catch (_) {
    return null;
  }
}

function loadABWaveforms(restUrl, origUrl) {
  if (abDecodeAbort) {
    try { abDecodeAbort.abort(); } catch (_) {}
  }
  abDecodeAbort = new AbortController();
  const signal = abDecodeAbort.signal;
  abDecodedRest = abPeakCache.get(restUrl) || null;
  abDecodedOrig = abPeakCache.get(origUrl) || null;

  if (abDecodedRest && (!origUrl || abDecodedOrig)) {
    syncSharedABScale();
    abDecodeBusy = false;
    setABWaveBadge("");
    if (abDecodedRest.speechRms && abDecodedOrig?.speechRms) {
      player.setABDecodedTrim(abDecodedRest.speechRms, abDecodedOrig.speechRms);
    }
    return;
  }

  abDecodeBusy = true;
  setABWaveBadge(state.lang === "ar" ? "جاري قراءة الموجة الصوتية..." : "Loading real waveform...");

  (async () => {
    const [rData, oData] = await Promise.all([
      abDecodedRest ? Promise.resolve(abDecodedRest) : decodeTrackPeaks(restUrl, signal),
      origUrl ? (abDecodedOrig ? Promise.resolve(abDecodedOrig) : decodeTrackPeaks(origUrl, signal)) : Promise.resolve(null),
    ]);
    if (signal.aborted) return;
    if (rData) abDecodedRest = rData;
    if (oData) abDecodedOrig = oData;
    syncSharedABScale();
    if (abDecodedRest?.speechRms && abDecodedOrig?.speechRms) {
      player.setABDecodedTrim(abDecodedRest.speechRms, abDecodedOrig.speechRms);
    }
    abDecodeBusy = false;
    setABWaveBadge("");
    abLastOverviewKey = "";
    if (state.view === "compare") {
      drawABOverview(true);
      startABVisualizer();
    }
  })();
}

function drawABOverview(force = false) {
  const canvas = $("abOverviewCanvas");
  if (!canvas) return;
  const cw = canvas.clientWidth;
  const ch = canvas.clientHeight;
  if (!cw || !ch) return;
  const isDark = document.documentElement.dataset.theme === "dark";
  const isRtl = document.documentElement.dir === "rtl";
  const isOrig = player.abMode === "original" && Boolean(player.abUrls.original);
  const deck = player.abAudio;
  const decoded = (isOrig ? abDecodedOrig : abDecodedRest) || abDecodedRest || abDecodedOrig;
  const dur = (Number.isFinite(deck.duration) && deck.duration > 0) ? deck.duration : (decoded?.duration || 0);
  const cur = deck.currentTime || 0;
  const progress = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
  const qPx = Math.round(progress * Math.max(1, cw - 20));
  const ovKey = `${cw}x${ch}|${isDark ? 1 : 0}|${isRtl ? 1 : 0}|${isOrig ? 1 : 0}|${decoded ? decoded.peaks.length : 0}|${qPx}`;
  if (!force && ovKey === abLastOverviewKey) return;
  abLastOverviewKey = ovKey;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(cw * dpr);
  const h = Math.round(ch * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }

  const activeCol = isOrig
    ? (isDark ? [214, 172, 93] : [140, 101, 34])
    : (isDark ? [77, 160, 138] : [15, 83, 73]);

  ctx.clearRect(0, 0, w, h);

  const midY = h * 0.5;
  ctx.fillStyle = isDark ? "rgba(255,255,255,0.07)" : "rgba(20,25,24,0.07)";
  ctx.fillRect(0, Math.round(midY), w, Math.max(1, Math.round(dpr)));

  const padX = 10 * dpr;
  const usableW = w - padX * 2;

  // Clean horizontal progress line + vertical playhead cursor on all tracks
  const fillW = usableW * progress;
  ctx.fillStyle = `rgba(${activeCol[0]}, ${activeCol[1]}, ${activeCol[2]}, 0.85)`;
  const rx = isRtl ? (w - padX - fillW) : padX;
  ctx.fillRect(rx, midY - 1.5 * dpr, fillW, 3 * dpr);

  const px = isRtl ? (w - padX - usableW * progress) : (padX + usableW * progress);
  ctx.fillStyle = `rgb(${activeCol[0]}, ${activeCol[1]}, ${activeCol[2]})`;
  ctx.fillRect(Math.round(px - 1 * dpr), 3 * dpr, Math.max(2, Math.round(2 * dpr)), h - 6 * dpr);
}

function stopABVisualizer() {
  if (abVisRaf) {
    cancelAnimationFrame(abVisRaf);
    abVisRaf = 0;
  }
}

function startABVisualizer() {
  stopABVisualizer();
  const canvas = $("abCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let idleFrames = 0;
  const stageEl = $("abStage");
  const centerTimeEl = $("abCenterTime");
  const draw = (ts) => {
    abVisRaf = 0;
    if (state.view !== "compare" || document.hidden) {
      return;
    }

    const isPlayingAB = player.abActive && !player.abAudio.paused;
    const targetBlend = (player.abMode === "original" && Boolean(player.abUrls.original)) ? 1 : 0;
    const settling = Math.abs(targetBlend - abVisColorBlend) > 0.008;
    const isDragging = stageEl?.classList.contains("is-dragging");

    if (!isPlayingAB && !settling && !isDragging && !abDecodeBusy) {
      if (idleFrames > 2) return; // Zero idle CPU/GPU: stop scheduling RAF until user interacts or plays
      idleFrames++;
    } else {
      idleFrames = 0;
    }

    const cw = canvas.clientWidth;
    const ch = canvas.clientHeight;
    if (!cw || !ch) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(cw * dpr);
    const h = Math.round(ch * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }

    const isDark = document.documentElement.dataset.theme === "dark";
    const isRtl = document.documentElement.dir === "rtl";
    const isOrig = targetBlend === 1;
    abVisColorBlend += (targetBlend - abVisColorBlend) * 0.2;

    const cRest = isDark ? [77, 160, 138] : [15, 83, 73];
    const cOrig = isDark ? [214, 172, 93] : [140, 101, 34];
    const r = Math.round(cRest[0] + (cOrig[0] - cRest[0]) * abVisColorBlend);
    const g = Math.round(cRest[1] + (cOrig[1] - cRest[1]) * abVisColorBlend);
    const b = Math.round(cRest[2] + (cOrig[2] - cRest[2]) * abVisColorBlend);

    ctx.clearRect(0, 0, w, h);

    const centerX = w * 0.5;
    const midY = h * 0.52;
    const maxAmp = h * 0.39;

    // 1. Subtle zero-axis baseline (with calm pulse shimmer while real PCM decodes)
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.08)" : "rgba(20,25,24,0.09)";
    ctx.fillRect(0, Math.round(midY - 0.5 * dpr), w, Math.max(1, Math.round(dpr)));
    if (abDecodeBusy && !abDecodedRest && !abLiveHasData) {
      const sweep = ((ts || 0) % 1600) / 1600;
      const sx = (isRtl ? sweep : (1 - sweep)) * (w + 180 * dpr) - 90 * dpr;
      const sg = ctx.createLinearGradient(sx - 90 * dpr, 0, sx + 90 * dpr, 0);
      sg.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0)`);
      sg.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.45)`);
      sg.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      ctx.fillStyle = sg;
      ctx.fillRect(0, Math.round(midY - 1 * dpr), w, Math.max(2, Math.round(2 * dpr)));
    }

    const activeDeck = player.abAudio;
    const curTime = activeDeck.currentTime || 0;
    const curSec = Math.floor(curTime);
    const pillClockEl = $("abPillClock");
    const pillLeftEl = $("abPillLeft");
    const pillRightEl = $("abPillRight");
    if (pillClockEl && curSec !== abLastCenterSec) {
      abLastCenterSec = curSec;
      pillClockEl.textContent = formatTime(curTime);
    } else if (!pillClockEl && centerTimeEl && curSec !== abLastCenterSec) {
      abLastCenterSec = curSec;
      centerTimeEl.textContent = formatTime(curTime);
    }
    const activeLabel = isOrig ? t("original") : t("restored");
    const incomingLabel = t("original");
    if (pillLeftEl) pillLeftEl.textContent = isRtl ? incomingLabel : activeLabel;
    if (pillRightEl) pillRightEl.textContent = isRtl ? activeLabel : incomingLabel;

    // Split waveform tracks (automatically inverted for RTL Arabic vs LTR English):
    // - Played side (dt <= 0: physical LEFT in LTR, physical RIGHT in RTL) = Denoised (or Original when Original mode is active)
    // - Upcoming side (dt > 0: physical RIGHT in LTR, physical LEFT in RTL) = ALWAYS Original flowing into the center playhead
    const playedDecoded = isOrig ? (abDecodedOrig || abDecodedRest) : (abDecodedRest || abDecodedOrig);
    const upcomingDecoded = abDecodedOrig || abDecodedRest;
    const anyDecoded = playedDecoded || upcomingDecoded;

    const meter = isPlayingAB ? player.getABMeterData() : null;
    let liveAmp = 0;

    if (anyDecoded && anyDecoded.peaks.length) {
      // ── MODE A: 100% REAL DECODED PCM WAVEFORM (clean rounded bars matching Mode B!) ──
      // Downsample visually to ~10 rounded bars/sec (~60 per half) so it has the clean,
      // soft spaced-out bar look while preserving real PCM silence vs original noise/echo.
      const AB_BAR_RATE = 10;
      const samplesPerBar = AB_PEAK_RATE / AB_BAR_RATE;
      const pxPerSec = w / AB_WINDOW_SEC;
      const barStep = pxPerSec / AB_BAR_RATE;
      const barW = Math.max(2.5 * dpr, Math.min(5.2 * dpr, barStep * 0.52));
      const radius = barW * 0.5;
      const dir = isRtl ? -1 : 1;

      const halfSec = AB_WINDOW_SEC * 0.5;
      const maxLen = Math.max(playedDecoded ? playedDecoded.peaks.length : 0, upcomingDecoded ? upcomingDecoded.peaks.length : 0);
      const maxBarIdx = Math.ceil(maxLen / samplesPerBar);
      const minBar = Math.max(0, Math.floor((curTime - halfSec) * AB_BAR_RATE) - 1);
      const maxBar = Math.min(maxBarIdx - 1, Math.ceil((curTime + halfSec) * AB_BAR_RATE) + 1);

      const curIdx = Math.min((playedDecoded ? playedDecoded.peaks.length : maxLen) - 1, Math.max(0, Math.round(curTime * AB_PEAK_RATE)));
      liveAmp = (playedDecoded && playedDecoded.peaks[curIdx]) || 0;

      const halfW = centerX - 16 * dpr;
      for (let bIdx = minBar; bIdx <= maxBar; bIdx++) {
        const sampleTime = (bIdx + 0.5) / AB_BAR_RATE;
        const dt = sampleTime - curTime;
        const x = centerX + dir * dt * pxPerSec - barW * 0.5;
        const barCenterX = x + barW * 0.5;
        const distFromCenter = Math.abs(barCenterX - centerX);
        if (distFromCenter > halfW) continue;

        const isPlayed = dt <= 0;
        const edgeFade = Math.max(0, 1 - Math.pow(distFromCenter / halfW, 1.8));

        const src = isPlayed ? playedDecoded : upcomingDecoded;
        let val = 0;
        if (src && src.peaks.length) {
          const s0 = Math.floor(bIdx * samplesPerBar);
          const s1 = Math.min(src.peaks.length, Math.max(s0 + 1, Math.ceil((bIdx + 1) * samplesPerBar)));
          let sum = 0, mx = 0, cnt = 0;
          for (let k = s0; k < s1; k++) {
            const p = src.peaks[k];
            sum += p;
            if (p > mx) mx = p;
            cnt++;
          }
          val = cnt ? (mx < 0.005 ? 0 : (sum / cnt) * 0.55 + mx * 0.45) : 0;
        }
        if (val > 0.005) {
          const barH = Math.max(2.5 * dpr, val * maxAmp * 2);
          const y = midY - barH * 0.5;
          // Played side = active mode (green Denoised or gold Original); Upcoming side = always Original gold
          const col = isPlayed ? [r, g, b] : cOrig;
          const baseAlpha = isPlayed ? 0.94 : (isDark ? 0.52 : 0.48);
          ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${baseAlpha * edgeFade})`;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, y, barW, barH, radius);
          else ctx.rect(x, y, barW, barH);
          ctx.fill();
        }
      }
    } else {
      // ── MODE B: True-silence-gated live AnalyserNode stream while decoding ──
      if (meter) {
        if (!abLiveLastTs || ts - abLiveLastTs >= AB_LIVE_MS) {
          abLiveLastTs = ts;
          abRestLive.copyWithin(0, 1);
          abOrigLive.copyWithin(0, 1);
          abRestLive[AB_LIVE_SLOTS - 1] = meter.rest.pct / 100;
          abOrigLive[AB_LIVE_SLOTS - 1] = player.abUrls.original ? (meter.orig.pct / 100) : 0;
          abLiveHasData = true;
        }
        liveAmp = isOrig ? abOrigLive[AB_LIVE_SLOTS - 1] : abRestLive[AB_LIVE_SLOTS - 1];
      }

      const halfW = centerX - 16 * dpr;
      const step = halfW / AB_LIVE_SLOTS;
      const barW = Math.max(2 * dpr, step * 0.54);
      const radius = barW * 0.5;
      const scrollFrac = (isPlayingAB && abLiveLastTs) ? Math.min(1, (ts - abLiveLastTs) / AB_LIVE_MS) : 0;

      for (let i = 0; i < AB_LIVE_SLOTS; i++) {
        const dist = ((AB_LIVE_SLOTS - 1 - i) + scrollFrac) * step;
        if (dist > halfW) continue;
        const edgeFade = Math.max(0, 1 - Math.pow(dist / halfW, 1.8));
        // Single-direction played stream (never mirrored in the opposite direction)
        const pastDir = isRtl ? 1 : -1;
        const x = centerX + pastDir * dist - barW * 0.5;
        const val = abLiveHasData ? (isOrig ? abOrigLive[i] : abRestLive[i]) : 0;
        if (val > 0.005) {
          const barH = Math.max(2.5 * dpr, val * maxAmp * 2);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${0.92 * edgeFade})`;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, midY - barH * 0.5, barW, barH, radius);
          else ctx.rect(x, midY - barH * 0.5, barW, barH);
          ctx.fill();
        }
      }
    }

    abLiveAmpSmooth += (liveAmp - abLiveAmpSmooth) * 0.28;

    // 2. Crisp Center Vertical Playhead Line at exact 50% X
    const lineGrad = ctx.createLinearGradient(0, 26 * dpr, 0, h - 14 * dpr);
    lineGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.55)`);
    lineGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.72)`);
    lineGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.12)`);
    ctx.fillStyle = lineGrad;
    ctx.fillRect(Math.round(centerX - 0.75 * dpr), Math.round(28 * dpr), Math.max(1.5, Math.round(1.5 * dpr)), Math.round(h - 42 * dpr));

    // 3. Luminous Center Live Dot (eye-comfort anchor right at 50% X)
    const haloR = (11 + abLiveAmpSmooth * 15) * dpr;
    const haloGrad = ctx.createRadialGradient(centerX, midY, 1 * dpr, centerX, midY, haloR);
    const haloAlpha = isPlayingAB ? (0.28 + abLiveAmpSmooth * 0.3) : 0.16;
    haloGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${haloAlpha})`);
    haloGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    ctx.fillStyle = haloGrad;
    ctx.beginPath();
    ctx.arc(centerX, midY, haloR, 0, Math.PI * 2);
    ctx.fill();

    // Separation ring
    ctx.fillStyle = isDark ? "#090e0d" : "#fbfaf7";
    ctx.beginPath();
    ctx.arc(centerX, midY, 6.2 * dpr, 0, Math.PI * 2);
    ctx.fill();

    // Core center dot
    const dotR = (4.2 + abLiveAmpSmooth * 1.1) * dpr;
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.beginPath();
    ctx.arc(centerX, midY, dotR, 0, Math.PI * 2);
    ctx.fill();

    // Specular highlight
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.beginPath();
    ctx.arc(centerX - 1.0 * dpr, midY - 1.0 * dpr, 1.3 * dpr, 0, Math.PI * 2);
    ctx.fill();

    if (isPlayingAB || isDragging || settling) drawABOverview();
    abVisRaf = requestAnimationFrame(draw);
  };

  abVisRaf = requestAnimationFrame(draw);
}

function renderCompare() {
  if (!state.catalog) return;
  renderCompareSelectors();
  const rec = getReciterById(state.compareReciterId) || state.catalog.reciters[0];
  state.compareReciterId = rec.id;
  const num = state.compareSurah || 76;
  const restoredUrl = getStreamUrl(rec, num);
  const fallbackRestoredUrl = getFallbackAudioUrl(rec, num, false);
  const originalUrl = getOriginalUrl(rec, num);

  const sameTrack =
    player.abUrls.restored === restoredUrl &&
    player.abUrls.original === originalUrl &&
    !player.abError.restored;

  $("abDlLink").href = getDownloadUrl(rec, num);
  if (!sameTrack) {
    player.loadAB(restoredUrl, originalUrl, fallbackRestoredUrl);
    state.abLoading = false;
    abLastTimeStr = "";
    abLastCenterSec = -1;
    abLastOverviewKey = "";
    updateCompareProgressUI(0, 0);
    resetABWaveform();
    loadABWaveforms(restoredUrl, originalUrl);
  } else if (!abDecodedRest && !abDecodeBusy) {
    loadABWaveforms(restoredUrl, originalUrl);
  }
  renderComparePresets();
  updateCompareStatusUI();
  drawABOverview(true);
}

// ── Developer API Page (2026 Pro Workbench — Live Explorer + Split AI Menu) ──

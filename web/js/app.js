function safeGet(k, fb = null) {
  try { const v = localStorage.getItem(k); return v === null ? fb : v; } catch (_) { return fb; }
}
function safeSet(k, v) {
  try { localStorage.setItem(k, v); } catch (_) {}
}
function copyTextToClipboard(text) {
  if (!text) return Promise.resolve(false);
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard.writeText(text).then(() => true).catch(() => fallbackCopy(text));
  }
  return Promise.resolve(fallbackCopy(text));
}
function fallbackCopy(text) {
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

const SURAHS = [
  [1,"الفاتحة","Al-Fatihah",7],[2,"البقرة","Al-Baqarah",286],[3,"آل عمران","Ali 'Imran",200],
  [4,"النساء","An-Nisa",176],[5,"المائدة","Al-Ma'idah",120],[6,"الأنعام","Al-An'am",165],
  [7,"الأعراف","Al-A'raf",206],[8,"الأنفال","Al-Anfal",75],[9,"التوبة","At-Tawbah",129],
  [10,"يونس","Yunus",109],[11,"هود","Hud",123],[12,"يوسف","Yusuf",111],
  [13,"الرعد","Ar-Ra'd",43],[14,"إبراهيم","Ibrahim",52],[15,"الحجر","Al-Hijr",99],
  [16,"النحل","An-Nahl",128],[17,"الإسراء","Al-Isra",111],[18,"الكهف","Al-Kahf",110],
  [19,"مريم","Maryam",98],[20,"طه","Taha",135],[21,"الأنبياء","Al-Anbiya",112],
  [22,"الحج","Al-Hajj",78],[23,"المؤمنون","Al-Mu'minun",118],[24,"النور","An-Nur",64],
  [25,"الفرقان","Al-Furqan",77],[26,"الشعراء","Ash-Shu'ara",227],[27,"النمل","An-Naml",93],
  [28,"القصص","Al-Qasas",88],[29,"العنكبوت","Al-'Ankabut",69],[30,"الروم","Ar-Rum",60],
  [31,"لقمان","Luqman",34],[32,"السجدة","As-Sajdah",30],[33,"الأحزاب","Al-Ahzab",73],
  [34,"سبأ","Saba",54],[35,"فاطر","Fatir",45],[36,"يس","Ya-Sin",83],
  [37,"الصافات","As-Saffat",182],[38,"ص","Sad",88],[39,"الزمر","Az-Zumar",75],
  [40,"غافر","Ghafir",85],[41,"فصلت","Fussilat",54],[42,"الشورى","Ash-Shuraa",53],
  [43,"الزخرف","Az-Zukhruf",89],[44,"الدخان","Ad-Dukhan",59],[45,"الجاثية","Al-Jathiyah",37],
  [46,"الأحقاف","Al-Ahqaf",35],[47,"محمد","Muhammad",38],[48,"الفتح","Al-Fath",29],
  [49,"الحجرات","Al-Hujurat",18],[50,"ق","Qaf",45],[51,"الذاريات","Adh-Dhariyat",60],
  [52,"الطور","At-Tur",49],[53,"النجم","An-Najm",62],[54,"القمر","Al-Qamar",55],
  [55,"الرحمن","Ar-Rahman",78],[56,"الواقعة","Al-Waqi'ah",96],[57,"الحديد","Al-Hadid",29],
  [58,"المجادلة","Al-Mujadila",22],[59,"الحشر","Al-Hashr",24],[60,"الممتحنة","Al-Mumtahanah",13],
  [61,"الصف","As-Saf",14],[62,"الجمعة","Al-Jumu'ah",11],[63,"المنافقون","Al-Munafiqun",11],
  [64,"التغابن","At-Taghabun",18],[65,"الطلاق","At-Talaq",12],[66,"التحريم","At-Tahrim",12],
  [67,"الملك","Al-Mulk",30],[68,"القلم","Al-Qalam",52],[69,"الحاقة","Al-Haqqah",52],
  [70,"المعارج","Al-Ma'arij",44],[71,"نوح","Nuh",28],[72,"الجن","Al-Jinn",28],
  [73,"المزمل","Al-Muzzammil",20],[74,"المدثر","Al-Muddaththir",56],[75,"القيامة","Al-Qiyamah",40],
  [76,"الإنسان","Al-Insan",31],[77,"المرسلات","Al-Mursalat",50],[78,"النبأ","An-Naba",40],
  [79,"النازعات","An-Nazi'at",46],[80,"عبس","'Abasa",42],[81,"التكوير","At-Takwir",29],
  [82,"الانفطار","Al-Infitar",19],[83,"المطففين","Al-Mutaffifin",36],[84,"الانشقاق","Al-Inshiqaq",25],
  [85,"البروج","Al-Buruj",22],[86,"الطارق","At-Tariq",17],[87,"الأعلى","Al-A'la",19],
  [88,"الغاشية","Al-Ghashiyah",26],[89,"الفجر","Al-Fajr",30],[90,"البلد","Al-Balad",20],
  [91,"الشمس","Ash-Shams",15],[92,"الليل","Al-Layl",21],[93,"الضحى","Ad-Duhaa",11],
  [94,"الشرح","Ash-Sharh",8],[95,"التين","At-Tin",8],[96,"العلق","Al-'Alaq",19],
  [97,"القدر","Al-Qadr",5],[98,"البينة","Al-Bayyinah",8],[99,"الزلزلة","Az-Zalzalah",8],
  [100,"العاديات","Al-'Adiyat",11],[101,"القارعة","Al-Qari'ah",11],[102,"التكاثر","At-Takathur",8],
  [103,"العصر","Al-'Asr",3],[104,"الهمزة","Al-Humazah",9],[105,"الفيل","Al-Fil",5],
  [106,"قريش","Quraysh",4],[107,"الماعون","Al-Ma'un",7],[108,"الكوثر","Al-Kawthar",3],
  [109,"الكافرون","Al-Kafirun",6],[110,"النصر","An-Nasr",3],[111,"المسد","Al-Masad",5],
  [112,"الإخلاص","Al-Ikhlas",4],[113,"الفلق","Al-Falaq",5],[114,"الناس","An-Nas",6]
];
const MADANI_SURAHS = new Set([2,3,4,5,8,9,13,22,24,33,47,48,49,55,57,58,59,60,61,62,63,64,65,66,76,98,99,110]);
const padSurah = (n, len = 3) => (len > 0 ? String(n).padStart(len, "0") : String(n));
function normalizeAr(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي");
}

// Precomputed 32-point cosine/sine equal-power crossfade curves (no -3 dB midpoint dip)
const XFADE_STEPS = 32;
const XFADE_IN_CURVE = new Float32Array(XFADE_STEPS);
const XFADE_OUT_CURVE = new Float32Array(XFADE_STEPS);
for (let i = 0; i < XFADE_STEPS; i++) {
  const x = i / (XFADE_STEPS - 1);
  XFADE_IN_CURVE[i] = Math.sin(x * Math.PI * 0.5);
  XFADE_OUT_CURVE[i] = Math.cos(x * Math.PI * 0.5);
}

const AB_LIVE_INCOMING = 18;
const AB_LIVE_OUTGOING = 18;
const AB_LIVE_SLOTS = AB_LIVE_OUTGOING + AB_LIVE_INCOMING;
const AB_LIVE_MS = 80;
const AB_LOOKAHEAD_SEC = (AB_LIVE_INCOMING * AB_LIVE_MS) / 1000;

class QuranAudioEngine {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = "auto";
    // Passive next-surah HTTP cache preloader (keeps Android screen-off handoff instant)
    this.preloadAudio = new Audio();
    this.preloadAudio.preload = "auto";
    this.preloadAudio.muted = true;
    this._preloadedUrl = "";
    this.audio.playsInline = true;
    this.audio.setAttribute("playsinline", "");
    this.audio.setAttribute("webkit-playsinline", "");
    this.audio.style.display = "none";
    const attachAudioEl = () => {
      if (document.body && !this.audio.isConnected) document.body.appendChild(this.audio);
    };
    if (document.body) attachAudioEl();
    else document.addEventListener("DOMContentLoaded", attachAudioEl, { once: true });

    // Dual-deck synchronized A/B engine (equal-power Web Audio crossfade + dual analysers + level match)
    this.abRestored = new Audio();
    this.abRestored.crossOrigin = "anonymous";
    this.abRestored.preload = "auto";

    this.abOriginal = new Audio();
    this.abOriginal.crossOrigin = "anonymous";
    this.abOriginal.preload = "auto";

    // Non-CORS direct playback deck for hosts that omit Access-Control-Allow-Headers: range (e.g., Way2Quran).
    // Never bound to Web Audio MediaElementAudioSourceNode so browsers never silence opaque audio.
    this.abOriginalDirect = new Audio();
    this.abOriginalDirect.preload = "auto";
    this._abOrigUseDirect = false;

    this.abMode = "restored";
    this.abPendingMode = null;
    this.abUrls = { restored: "", fallbackRestored: "", original: "" };
    this.abReady = { restored: false, original: false };
    this.abError = { restored: false, original: false };
    this.abActive = false;
    this.abLevelMatch = true;
    this._abEmaRest = 0;
    this._abEmaOrig = 0;
    this._abTrimLocked = false;
    this._abLoadToken = 0;
    this._abFallbackTried = false;
    this._abCorsFallbackRest = false;
    this._abCorsFallbackOrig = false;
    this._abPendingTimer = null;
    this._abDriftTimer = null;
    this._abCtx = null;
    this._abNodes = null;
    this._abGraphFailed = false;
    this._abFreqRestBuf = null;
    this._abFreqOrigBuf = null;
    this._abRestTimeBuf = null;
    this._abOrigTimeBuf = null;
    this.onABStateChange = null;
    this.onABTimeUpdate = null;

    this._bindABDeckEvents();
  }

  get abOriginalDeck() {
    return this._abOrigUseDirect ? this.abOriginalDirect : this.abOriginal;
  }

  get abAudio() {
    return this.abMode === "original" && this.abUrls.original ? this.abOriginalDeck : this.abRestored;
  }

  _bindABDeckEvents() {
    const syncPlayingDeck = (deckName) => {
      const isActiveDeck = (deckName === "original") === (this.abMode === "original");
      if (isActiveDeck) this.onABStateChange?.();
    };

    const onDeckReady = (deckName) => {
      this.abReady[deckName] = true;
      this.abError[deckName] = false;
      const deck = deckName === "original" ? this.abOriginalDeck : this.abRestored;
      const other = deckName === "original" ? this.abRestored : this.abOriginalDeck;

      // If user clicked this deck while it was still buffering, crossfade cleanly now!
      if (this.abPendingMode === deckName) {
        this._clearPendingMode();
        if (this.abActive && !other.paused) {
          const t = other.currentTime || 0;
          if (Number.isFinite(deck.duration) && t < deck.duration - 0.25) {
            try { deck.currentTime = t; } catch (_) {}
          }
          deck.play().catch(() => {});
        }
        this.abMode = deckName;
        this._applyABGains(false);
        this.onABStateChange?.();
        return;
      }

      // Otherwise, if the other deck is already playing, align and join silently in lockstep
      if (this.abActive && !other.paused && deck.paused) {
        const t = other.currentTime || 0;
        if (Number.isFinite(deck.duration) && t < deck.duration - 0.25) {
          try { deck.currentTime = t; } catch (_) {}
        }
        deck.play().catch(() => {});
      }
      this.onABStateChange?.();
    };

    const onDeckWaiting = (deckName) => {
      const isActiveDeck = (deckName === "original") === (this.abMode === "original");
      if (isActiveDeck && this.abActive) {
        const other = deckName === "original" ? this.abRestored : this.abOriginalDeck;
        if (!other.paused) other.pause();
      }
      syncPlayingDeck(deckName);
    };

    const onDeckPlaying = (deckName) => {
      const isActiveDeck = (deckName === "original") === (this.abMode === "original");
      if (isActiveDeck && this.abActive) {
        const active = deckName === "original" ? this.abOriginalDeck : this.abRestored;
        const other = deckName === "original" ? this.abRestored : this.abOriginalDeck;
        const otherName = deckName === "original" ? "restored" : "original";
        if (this.abUrls[otherName] && this.abReady[otherName] && other.paused) {
          const t = active.currentTime || 0;
          if (Number.isFinite(other.duration) && t < other.duration - 0.25) {
            try { other.currentTime = t; } catch (_) {}
          }
          other.play().catch(() => {});
        }
      }
      syncPlayingDeck(deckName);
    };

    const handleTime = (deckName, deck) => {
      const isActiveDeck = (deckName === "original") === (this.abMode === "original");
      if (!isActiveDeck) return;
      const cur = deck.currentTime || 0;
      const dur = deck.duration || 0;
      this.onABTimeUpdate?.(cur, dur);
    };

    this.abRestored.addEventListener("canplay", () => onDeckReady("restored"));
    this.abRestored.addEventListener("loadedmetadata", () => this.onABStateChange?.());
    this.abRestored.addEventListener("waiting", () => onDeckWaiting("restored"));
    this.abRestored.addEventListener("playing", () => onDeckPlaying("restored"));
    this.abRestored.addEventListener("pause", () => syncPlayingDeck("restored"));
    this.abRestored.addEventListener("ended", () => {
      if (this.abMode === "restored") this.stopAB();
    });
    this.abRestored.addEventListener("timeupdate", () => handleTime("restored", this.abRestored));
    this.abRestored.addEventListener("error", () => {
      if (!this._abFallbackTried && this.abUrls.fallbackRestored && this.abUrls.fallbackRestored !== this.abUrls.restored) {
        this._abFallbackTried = true;
        this.abRestored.src = this.abUrls.fallbackRestored;
        this.abRestored.load();
        return;
      }
      if (!this._abCorsFallbackRest && this.abRestored.crossOrigin && !this._abNodes) {
        this._abCorsFallbackRest = true;
        this._abGraphFailed = true;
        this.abRestored.removeAttribute("crossorigin");
        this.abRestored.crossOrigin = null;
        this.abRestored.src = this.abUrls.fallbackRestored || this.abUrls.restored;
        this.abRestored.load();
        return;
      }
      this.abError.restored = true;
      this.abReady.restored = false;
      if (this.abPendingMode === "restored") this._clearPendingMode();
      this.onABStateChange?.();
    });

    const bindOriginalListeners = (el, isDirect) => {
      const isLiveDeck = () => Boolean(this._abOrigUseDirect) === isDirect;
      el.addEventListener("canplay", () => { if (isLiveDeck()) onDeckReady("original"); });
      el.addEventListener("loadedmetadata", () => { if (isLiveDeck()) this.onABStateChange?.(); });
      el.addEventListener("waiting", () => { if (isLiveDeck()) onDeckWaiting("original"); });
      el.addEventListener("playing", () => { if (isLiveDeck()) onDeckPlaying("original"); });
      el.addEventListener("pause", () => { if (isLiveDeck()) syncPlayingDeck("original"); });
      el.addEventListener("ended", () => {
        if (isLiveDeck() && this.abMode === "original") this.stopAB();
      });
      el.addEventListener("timeupdate", () => { if (isLiveDeck()) handleTime("original", el); });
      el.addEventListener("error", () => {
        if (!isLiveDeck()) return;
        // If CORS-enabled WebAudio deck fails (e.g. host omits Access-Control-Allow-Headers: range),
        // fail over cleanly to abOriginalDirect even after _abNodes is already initialized.
        if (!isDirect && !this._abCorsFallbackOrig && this.abUrls.original) {
          this._abCorsFallbackOrig = true;
          this._abOrigUseDirect = true;
          this.abError.original = false;
          this.abReady.original = false;
          try { this.abOriginal.pause(); this.abOriginal.removeAttribute("src"); } catch (_) {}
          this.abOriginalDirect.src = this.abUrls.original;
          this.abOriginalDirect.currentTime = 0;
          this.abOriginalDirect.load();
          this._applyABGains(true);
          if (this.abActive || this.abPendingMode === "original") {
            const t = this.abRestored.currentTime || 0;
            if (t > 0.1) { try { this.abOriginalDirect.currentTime = t; } catch (_) {} }
            this.abOriginalDirect.play().catch(() => {});
          }
          this.onABStateChange?.();
          return;
        }
        this.abError.original = true;
        this.abReady.original = false;
        if (this.abPendingMode === "original") this._clearPendingMode();
        this.onABStateChange?.();
      });
    };
    bindOriginalListeners(this.abOriginal, false);
    bindOriginalListeners(this.abOriginalDirect, true);
  }

  _ensureABGraph() {
    if (this._abNodes || this._abGraphFailed) return !this._abGraphFailed;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) {
      this._abGraphFailed = true;
      return false;
    }
    try {
      const ctx = new AudioCtx();
      const srcRest = ctx.createMediaElementSource(this.abRestored);
      const srcOrig = ctx.createMediaElementSource(this.abOriginal);
      const anaRest = ctx.createAnalyser();
      const anaOrig = ctx.createAnalyser();
      anaRest.fftSize = 1024;
      anaRest.smoothingTimeConstant = 0.78;
      anaOrig.fftSize = 1024;
      anaOrig.smoothingTimeConstant = 0.78;

      const gainRest = ctx.createGain();
      const gainOrig = ctx.createGain();
      const trimRest = ctx.createGain();
      const trimOrig = ctx.createGain();
      const masterGain = ctx.createGain();

      gainRest.gain.value = this.abMode === "restored" ? 1 : 0;
      gainOrig.gain.value = this.abMode === "original" ? 1 : 0;
      trimRest.gain.value = 1;
      trimOrig.gain.value = 1;
      masterGain.gain.value = 1;

      // Pre-delay analysers read audio exactly AB_LOOKAHEAD_SEC ahead of speakers so the
      // incoming Original wave hits the center cursor at 0 ms exact sync with what you hear,
      // while gainRest/gainOrig stay AFTER the delay for instant 28 ms A/B switching!
      const delayRest = ctx.createDelay(4.0);
      const delayOrig = ctx.createDelay(4.0);
      delayRest.delayTime.value = AB_LOOKAHEAD_SEC;
      delayOrig.delayTime.value = AB_LOOKAHEAD_SEC;

      srcRest.connect(anaRest);
      anaRest.connect(delayRest);
      delayRest.connect(gainRest);
      gainRest.connect(trimRest);
      trimRest.connect(masterGain);

      srcOrig.connect(anaOrig);
      anaOrig.connect(delayOrig);
      delayOrig.connect(gainOrig);
      gainOrig.connect(trimOrig);
      trimOrig.connect(masterGain);

      masterGain.connect(ctx.destination);

      this._abCtx = ctx;
      this._abNodes = { anaRest, anaOrig, delayRest, delayOrig, gainRest, gainOrig, trimRest, trimOrig, masterGain };
      this._abFreqRestBuf = new Uint8Array(anaRest.frequencyBinCount);
      this._abFreqOrigBuf = new Uint8Array(anaOrig.frequencyBinCount);
      this._abRestTimeBuf = new Uint8Array(anaRest.fftSize);
      this._abOrigTimeBuf = new Uint8Array(anaOrig.fftSize);
      return true;
    } catch (_) {
      this._abGraphFailed = true;
      return false;
    }
  }

  _applyABGains(instant = false) {
    const isOrig = this.abMode === "original" && Boolean(this.abUrls.original);
    if (this._abOrigUseDirect) {
      // Original plays via non-CORS abOriginalDirect; keep WebAudio abOriginal silent
      this.abOriginalDirect.muted = !isOrig;
      this.abOriginal.muted = true;
      if (this._abNodes && this._abCtx) {
        const now = this._abCtx.currentTime;
        const { gainRest, gainOrig, trimRest, masterGain } = this._abNodes;
        gainRest.gain.cancelScheduledValues(now);
        gainOrig.gain.cancelScheduledValues(now);
        gainOrig.gain.setValueAtTime(0, now);
        trimRest.gain.setTargetAtTime(1, now, 0.02);
        if (instant) {
          gainRest.gain.setValueAtTime(isOrig ? 0 : 1, now);
        } else {
          const dur = 0.028;
          try {
            gainRest.gain.setValueCurveAtTime(isOrig ? XFADE_OUT_CURVE : XFADE_IN_CURVE, now, dur);
          } catch (_) {
            gainRest.gain.linearRampToValueAtTime(isOrig ? 0 : 1, now + dur);
          }
        }
        masterGain.gain.setTargetAtTime(1, now, 0.01);
        this.abRestored.muted = false;
      } else {
        this.abRestored.muted = isOrig;
      }
      return;
    }
    this.abOriginalDirect.muted = true;
    if (this._abNodes && this._abCtx) {
      const now = this._abCtx.currentTime;
      const { gainRest, gainOrig, masterGain } = this._abNodes;
      gainRest.gain.cancelScheduledValues(now);
      gainOrig.gain.cancelScheduledValues(now);
      if (instant) {
        gainRest.gain.setValueAtTime(isOrig ? 0 : 1, now);
        gainOrig.gain.setValueAtTime(isOrig ? 1 : 0, now);
      } else {
        // True equal-power cosine/sine crossfade (28 ms, zero -3 dB dip, zero click)
        const dur = 0.028;
        try {
          gainRest.gain.setValueCurveAtTime(isOrig ? XFADE_OUT_CURVE : XFADE_IN_CURVE, now, dur);
          gainOrig.gain.setValueCurveAtTime(isOrig ? XFADE_IN_CURVE : XFADE_OUT_CURVE, now, dur);
        } catch (_) {
          gainRest.gain.linearRampToValueAtTime(isOrig ? 0 : 1, now + dur);
          gainOrig.gain.linearRampToValueAtTime(isOrig ? 1 : 0, now + dur);
        }
      }
      masterGain.gain.setTargetAtTime(1, now, 0.01);
      this.abRestored.muted = false;
      this.abOriginal.muted = false;
    } else {
      this.abRestored.muted = isOrig;
      this.abOriginal.muted = !isOrig;
    }
  }

  setABDecodedTrim(speechRmsRest, speechRmsOrig) {
    if (speechRmsRest > 0.005 && speechRmsOrig > 0.005) {
      this._abEmaRest = speechRmsRest;
      this._abEmaOrig = speechRmsOrig;
      this._abTrimLocked = true;
      this._updateLevelMatchTrim(speechRmsRest, speechRmsOrig);
    }
  }

  _updateLevelMatchTrim(rmsRest, rmsOrig) {
    if (!this._abNodes || !this._abCtx) return;
    const now = this._abCtx.currentTime;
    const { trimRest, trimOrig } = this._abNodes;
    if (!this.abLevelMatch || !this.abUrls.original) {
      trimRest.gain.setTargetAtTime(1, now, 0.08);
      trimOrig.gain.setTargetAtTime(1, now, 0.08);
      return;
    }
    // Learn vocal loudness ratio when both decks have clear speech (unless already locked from decoded PCM)
    if (!this._abTrimLocked && rmsRest > 0.02 && rmsOrig > 0.02) {
      this._abEmaRest = this._abEmaRest ? (this._abEmaRest * 0.94 + rmsRest * 0.06) : rmsRest;
      this._abEmaOrig = this._abEmaOrig ? (this._abEmaOrig * 0.94 + rmsOrig * 0.06) : rmsOrig;
    }
    if (this._abEmaRest > 0.005 && this._abEmaOrig > 0.005) {
      // Attenuate only the louder deck (never boost/clip), uncapped down to -18 dB (0.125x)
      if (this._abEmaRest > this._abEmaOrig) {
        const g = Math.max(0.125, Math.min(1, this._abEmaOrig / this._abEmaRest));
        trimRest.gain.setTargetAtTime(g, now, 0.08);
        trimOrig.gain.setTargetAtTime(1, now, 0.08);
      } else {
        const g = Math.max(0.125, Math.min(1, this._abEmaRest / this._abEmaOrig));
        trimRest.gain.setTargetAtTime(1, now, 0.08);
        trimOrig.gain.setTargetAtTime(g, now, 0.08);
      }
    }
  }

  _startDriftSync() {
    this._stopDriftSync();
    this._abDriftTimer = setInterval(() => {
      if (!this.abActive || !this.abUrls.original) return;
      const isOrig = this.abMode === "original";
      const active = isOrig ? this.abOriginalDeck : this.abRestored;
      const inactive = isOrig ? this.abRestored : this.abOriginalDeck;
      if (active.paused || inactive.paused || active.readyState < 2 || inactive.readyState < 2) return;
      const curT = active.currentTime || 0;
      const drift = Math.abs((inactive.currentTime || 0) - curT);
      if (drift > 0.028 && Number.isFinite(inactive.duration) && curT < inactive.duration - 0.25) {
        try { inactive.currentTime = curT; } catch (_) {}
      }
    }, 240);
  }

  _stopDriftSync() {
    if (this._abDriftTimer) {
      clearInterval(this._abDriftTimer);
      this._abDriftTimer = null;
    }
  }

  async playTrack(url, startAt = 0) {
    this.stopAB();
    if (this._pendingSeekHandler) {
      this.audio.removeEventListener("loadedmetadata", this._pendingSeekHandler);
      this._pendingSeekHandler = null;
    }
    const resolvedHref = new URL(url, location.href).href;
    this._isSwitchingTrack = true;
    try {
      if (this.audio.src !== resolvedHref) {
        this.audio.src = url;
        // Do NOT call this.audio.load() before play(): on Android Chrome with screen off,
        // explicit .load() tears down the active audio focus/wake lock and stalls auto-advance.
      }
      if (startAt > 0) {
        const seekOnce = () => {
          this._pendingSeekHandler = null;
          if (this.audio.duration && startAt < this.audio.duration - 2) this.audio.currentTime = startAt;
          this.audio.removeEventListener("loadedmetadata", seekOnce);
        };
        if (this.audio.readyState >= 1) seekOnce();
        else {
          this._pendingSeekHandler = seekOnce;
          this.audio.addEventListener("loadedmetadata", seekOnce);
        }
      }
      return await this.audio.play();
    } finally {
      this._isSwitchingTrack = false;
    }
  }

  togglePlay() {
    if (this.audio.paused) {
      this.stopAB();
      return this.audio.play();
    }
    this.audio.pause();
    return Promise.resolve();
  }

  seek(sec) { if (Number.isFinite(sec)) this.audio.currentTime = sec; }

  preloadNext(url) {
    if (!url) return;
    const resolved = new URL(url, location.href).href;
    if (this._preloadedUrl === resolved) return;
    this._preloadedUrl = resolved;
    try {
      this.preloadAudio.src = url;
      this.preloadAudio.load();
    } catch (_) {}
  }

  loadAB(restoredUrl, originalUrl, fallbackRestoredUrl = "") {
    this._abLoadToken += 1;
    this.stopAB();
    this._abFallbackTried = false;
    this._abCorsFallbackRest = false;
    this._abCorsFallbackOrig = false;
    this._clearPendingMode();
    this._abEmaRest = 0;
    this._abEmaOrig = 0;
    this.abUrls = {
      restored: restoredUrl || "",
      fallbackRestored: fallbackRestoredUrl || "",
      original: originalUrl || "",
    };
    this.abReady = { restored: false, original: false };
    this.abError = { restored: false, original: false };
    // Hosts like media.way2quran.com omit Access-Control-Allow-Headers: range on CORS preflight,
    // which causes <audio crossorigin="anonymous"> to fail on Range requests. Route them straight
    // to the non-CORS direct deck so Original starts and seeks immediately with zero failed preflight.
    this._abOrigUseDirect = /:\/\/media\.way2quran\.com\//i.test(this.abUrls.original);
    this.abMode = "restored";
    this._applyABGains(true);

    if (this.abUrls.restored) {
      this.abRestored.src = this.abUrls.restored;
      this.abRestored.currentTime = 0;
      this.abRestored.load();
    } else {
      this.abRestored.removeAttribute("src");
    }

    if (this.abUrls.original) {
      const targetOrig = this.abOriginalDeck;
      const unusedOrig = this._abOrigUseDirect ? this.abOriginal : this.abOriginalDirect;
      try { unusedOrig.pause(); unusedOrig.removeAttribute("src"); } catch (_) {}
      targetOrig.src = this.abUrls.original;
      targetOrig.currentTime = 0;
      targetOrig.load();
    } else {
      try { this.abOriginal.removeAttribute("src"); } catch (_) {}
      try { this.abOriginalDirect.removeAttribute("src"); } catch (_) {}
    }
    this.onABStateChange?.();
  }

  async toggleABPlay() {
    this.audio.pause();
    const active = this.abAudio;
    const secondary = this.abMode === "original" ? this.abRestored : this.abOriginalDeck;
    const secondaryUrl = this.abMode === "original" ? this.abUrls.restored : this.abUrls.original;
    if (!this.abUrls[this.abMode]) return false;

    if (!this.abActive || active.paused) {
      this._ensureABGraph();
      if (this._abCtx && this._abCtx.state !== "running") {
        this._abCtx.resume().catch(() => {});
      }
      if (this._abEmaRest > 0.005 && this._abEmaOrig > 0.005) {
        this._updateLevelMatchTrim(this._abEmaRest, this._abEmaOrig);
      }
      this._applyABGains(true);
      this.abActive = true;

      const t = active.currentTime || 0;
      const playPromises = [active.play()];
      if (secondaryUrl && !this.abError[this.abMode === "original" ? "restored" : "original"]) {
        if (secondary.readyState >= 1 && Number.isFinite(secondary.duration) && t < secondary.duration - 0.25) {
          try { secondary.currentTime = t; } catch (_) {}
        }
        playPromises.push(secondary.play().catch(() => {}));
      }
      try {
        await playPromises[0];
        this._startDriftSync();
        this.onABStateChange?.();
        return true;
      } catch (err) {
        this.abActive = false;
        this.abRestored.pause();
        this.abOriginal.pause();
        this.abOriginalDirect.pause();
        this.onABStateChange?.();
        throw err;
      }
    } else {
      this.abActive = false;
      this._stopDriftSync();
      if (this._abNodes && this._abCtx) {
        this._abNodes.masterGain.gain.setTargetAtTime(0, this._abCtx.currentTime, 0.015);
      }
      this.abRestored.pause();
      this.abOriginal.pause();
      this.abOriginalDirect.pause();
      this.onABStateChange?.();
      return false;
    }
  }

  switchABMode(mode) {
    if (mode !== "restored" && mode !== "original") return false;
    if (!this.abUrls[mode]) return false;
    if (this.abMode === mode) {
      this.abPendingMode = null;
      this.onABStateChange?.();
      return true;
    }

    if (this.abError[mode]) return false;
    const outgoing = this.abMode === "original" ? this.abOriginalDeck : this.abRestored;
    const incoming = mode === "original" ? this.abOriginalDeck : this.abRestored;
    const curT = outgoing.currentTime || 0;

    this._ensureABGraph();
    if (this._abCtx && this._abCtx.state === "suspended") {
      this._abCtx.resume().catch(() => {});
    }

    // Never fade out audible audio into a still-buffering deck! Queue & crossfade on canplay.
    if (this.abActive && !outgoing.paused && incoming.readyState < 2 && !this.abError[mode]) {
      this._clearPendingMode();
      this.abPendingMode = mode;
      this._abPendingTimer = setTimeout(() => {
        if (this.abPendingMode === mode) {
          this._clearPendingMode();
          this.onABStateChange?.();
          showToast(t("audioError"));
        }
      }, 12000);
      incoming.play().catch(() => {});
      this.onABStateChange?.();
      return true;
    }

    this._clearPendingMode();
    this.abMode = mode;

    if (incoming.readyState >= 1 && Number.isFinite(incoming.duration) && curT < incoming.duration - 0.25) {
      if (Math.abs((incoming.currentTime || 0) - curT) > 0.05) {
        try { incoming.currentTime = curT; } catch (_) {}
      }
    }

    this._applyABGains(false);

    if (this.abActive && incoming.paused) {
      incoming.play().catch(() => {});
    }

    this.onABTimeUpdate?.(incoming.currentTime || curT, incoming.duration || outgoing.duration || 0);
    this.onABStateChange?.();
    return true;
  }

  seekAB(sec) {
    if (!Number.isFinite(sec)) return;
    const dRest = Number.isFinite(this.abRestored.duration) ? this.abRestored.duration : Infinity;
    const origDeck = this.abOriginalDeck;
    const dOrig = this.abUrls.original && Number.isFinite(origDeck.duration) ? origDeck.duration : Infinity;
    const maxSafe = Math.min(dRest, dOrig);
    const clamped = Number.isFinite(maxSafe) ? Math.max(0, Math.min(maxSafe - 0.15, sec)) : Math.max(0, sec);
    if (this.abRestored.readyState >= 1 && Number.isFinite(this.abRestored.duration)) {
      try { this.abRestored.currentTime = Math.min(this.abRestored.duration - 0.05, clamped); } catch (_) {}
    }
    if (this.abUrls.original && origDeck.readyState >= 1 && Number.isFinite(origDeck.duration)) {
      try { origDeck.currentTime = Math.min(origDeck.duration - 0.05, clamped); } catch (_) {}
    }
    if (typeof resetABWaveform === "function") resetABWaveform();
    this.onABTimeUpdate?.(clamped, this.abAudio.duration || 0);
  }

  getABBufferedRatio() {
    const deck = this.abAudio;
    const dur = deck.duration || 0;
    if (!dur) return 0;
    try {
      const b = deck.buffered;
      if (b && b.length) return Math.min(1, b.end(b.length - 1) / dur);
    } catch (_) {}
    return 0;
  }

  getABMeterData() {
    if (!this._abNodes || !this._abFreqRestBuf) return null;
    const { anaRest, anaOrig } = this._abNodes;
    anaRest.getByteFrequencyData(this._abFreqRestBuf);
    if (this.abUrls.original) anaOrig.getByteFrequencyData(this._abFreqOrigBuf);

    const calcRms = (ana, buf, isDenoised) => {
      ana.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);
      const db = rms > 0.00015 ? 20 * Math.log10(rms) : -72;
      // Clear separation between silence and high voice:
      // Denoised uses a crisp silence gate + expanded dynamic curve;
      // Original keeps a low floor so background hiss/noise stays visible in pauses.
      const floor = isDenoised ? 0.014 : 0.0008;
      const ceiling = isDenoised ? 0.42 : 0.42;
      const gamma = isDenoised ? 1.15 : 0.85;
      const norm = rms <= floor ? 0 : Math.max(0, Math.min(1, (rms - floor) / (ceiling - floor)));
      const pct = norm === 0 ? 0 : Math.pow(norm, gamma) * 100;
      return { rms, db, pct };
    };

    const rest = calcRms(anaRest, this._abRestTimeBuf, true);
    const orig = (this.abUrls.original && !this._abOrigUseDirect)
      ? calcRms(anaOrig, this._abOrigTimeBuf, false)
      : { rms: 0, db: -72, pct: 0 };
    if (!this._abOrigUseDirect) this._updateLevelMatchTrim(rest.rms, orig.rms);
    return {
      freqRest: this._abFreqRestBuf,
      freqOrig: (this.abUrls.original && !this._abOrigUseDirect) ? this._abFreqOrigBuf : null,
      rest,
      orig,
    };
  }

  _clearPendingMode() {
    this.abPendingMode = null;
    if (this._abPendingTimer) {
      clearTimeout(this._abPendingTimer);
      this._abPendingTimer = null;
    }
  }

  stopAB() {
    this.abActive = false;
    this._clearPendingMode();
    this._stopDriftSync();
    if (this._abNodes && this._abCtx) {
      this._abNodes.masterGain.gain.setTargetAtTime(0, this._abCtx.currentTime, 0.012);
    }
    this.abRestored.pause();
    this.abOriginal.pause();
    this.abOriginalDirect.pause();
    this.onABStateChange?.();
  }
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function safeHttpUrl(u) {
  try {
    const parsed = new URL(String(u || ""), location.origin);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.href;
  } catch (_) {}
  return "";
}

const CANONICAL_API_BASE = "https://listen2quraan.pages.dev";
const SOURCE_DATASET_URL = "https://huggingface.co/datasets/TheGreatQuran/Listen2Quran";
const SVG_PLAY = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const SVG_PAUSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
const SVG_DL = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
const SVG_BM = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
const SVG_BM_FILL = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
const SVG_LAMP_ON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e6be6a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" fill="rgba(230,190,106,0.28)"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>';
const SVG_LAMP_OFF = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6"/><path d="M10 22h4"/></svg>';
const SVG_SPINNER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';


const I18N = {
  en: {
    brand: "Listen2Quran",
    statReciters: "Reciters",
    statSurahs: "Restored Surahs",
    navReciters: "Reciters",
    navCompare: "Before & After",
    navApi: "API",
    dirTitle: "Listen to the Great Quran",
    dirSub: "Pure recitations — zero noise, zero echo, gentle on the ear.",
    heroSamplePlay: "Hear a sample",
    heroSamplePause: "Pause sample",
    heroSampleOrig: "Original",
    heroSamplePure: "Pure",
    heroSampleHint: "Switch mid-play to hear noise & echo vanish",
    heroCompareBtn: "Full Compare Studio",
    searchReciters: "Search reciters...",
    resumeFrom: "Resume from",
    resume: "Resume",
    recommended: "Recommended",
    surahsCount: "Surahs",
    featureTitle: "Hear the difference yourself",
    featureDesc: "Switch between the original recording and the cleaned audio file at the exact same second, or connect your app via our free API.",
    compareBtn: "Before & After",
    apiBtn: "Open API",
    backReciters: "← All Reciters",
    playFirst: "Play Surah",
    downloadAll: "Download All",
    filterSurahs: "Filter surahs by name or number...",
    filterAll: "All",
    playFatiha: "Play Al-Fatiha",
    ayahs: "Ayahs",
    noResults: "No matching results.",
    viewMore: "View more",
    selectSurah: "Select a surah to play",
    compareTitle: "Before & After",
    restored: "Denoised",
    original: "Original",
    playSample: "Play",
    pauseSample: "Pause",
    loadingSample: "Loading...",
    downloadSurah: "Download Denoised",
    apiTitle: "Developer API",
    apiCopyPrompt: "Copy prompt",
    apiSecCore: "Core",
    apiSecMore: "More",
    apiDesc: "Free, keyless Quran audio (48 kHz) and timing sync API for all reciters.",
    footerSawt: "Restored with SAWT V6.2 Pro · 48 kHz Audio Restoration",
    footerUpdated: "Last updated",
    copy: "Copy",
    copied: "Copied",
    linkCopied: "Link copied",
    audioError: "Could not load audio.",
    compareKicker: "A/B Studio Monitor · Zero-Gap Crossfade",
    holdOriginal: "Hold for Original",
    visWave: "Wave",
    visSpectrum: "Spectrum",
    abKbdHint: "Space play · A / B switch · L loop 10s · ← → seek",
    mutedToast: "Muted",
    unmutedToast: "Unmuted",
  },
  ar: {
    brand: "استمع للقرآن",
    statReciters: "قارئاً",
    statSurahs: "سورة مُنقّاة",
    navReciters: "القراء",
    navCompare: "قبل وبعد",
    navApi: "واجهة API",
    dirTitle: "استمع إلى القرآن العظيم",
    dirSub: "تلاوات نقية بلا ضوضاء ولا صدى ولا مؤثرات — صوت صافٍ ومريح للأذن.",
    heroSamplePlay: "اسمع الفرق الآن",
    heroSamplePause: "إيقاف العينة",
    heroSampleOrig: "الأصلي",
    heroSamplePure: "النقي",
    heroSampleHint: "بدّل أثناء التشغيل لتسمع اختفاء الضوضاء والصدى",
    heroCompareBtn: "استوديو المقارنة الكامل",
    searchReciters: "ابحث عن قارئ...",
    resumeFrom: "استكمل من",
    resume: "متابعة",
    recommended: "مُختار",
    surahsCount: "سورة",
    featureTitle: "اسمع الفرق بنفسك",
    featureDesc: "بدّل في اللحظة نفسها بين التسجيل الأصلي والملف الصوتي المُنقّى، أو اربط تطبيقك بواجهة API المجانية.",
    compareBtn: "قبل وبعد",
    apiBtn: "واجهة المطورين",
    backReciters: "→ كل القراء",
    playFirst: "تشغيل التلاوة",
    downloadAll: "تحميل السور",
    filterSurahs: "ابحث باسم السورة أو رقمها...",
    filterAll: "الكل",
    playFatiha: "تشغيل الفاتحة",
    ayahs: "آية",
    noResults: "لم نعثر على نتائج مطابقة.",
    viewMore: "عرض المزيد",
    selectSurah: "اختر سورة للاستماع",
    compareTitle: "قبل وبعد",
    restored: "الصوت المُنقّى",
    original: "التسجيل الأصلي",
    playSample: "تشغيل",
    pauseSample: "إيقاف",
    loadingSample: "جارٍ التحميل...",
    downloadSurah: "تحميل الصوت المُنقّى",
    apiTitle: "واجهة المطورين (API)",
    apiCopyPrompt: "نسخ الموجه",
    apiSecCore: "الأساسية",
    apiSecMore: "المزيد",
    apiDesc: "واجهة مجانية ومباشرة بدون مفتاح API، تعمل تلقائياً مع جميع القراء والسور.",
    footerSawt: "مُعالَج بنموذج SAWT V6.2 Pro · تنقية صوتية 48 kHz",
    footerUpdated: "آخر تحديث",
    copy: "نسخ",
    copied: "تم النسخ",
    linkCopied: "تم نسخ الرابط",
    audioError: "تعذّر تشغيل الصوت حالياً، حاول مرة أخرى.",
    compareKicker: "مقارنة استوديو فورية · تبديل بلا أي انقطاع",
    holdOriginal: "اضغط مطولاً للأصلي",
    visWave: "الموجة",
    visSpectrum: "الطيف",
    abKbdHint: "Space تشغيل · A / B تبديل · L تكرار 10ث · ← → تقديم",
    mutedToast: "تم كتم الصوت",
    unmutedToast: "تم تشغيل الصوت",
  },
};

const $ = (id) => document.getElementById(id);
const player = new QuranAudioEngine();

const state = {
  catalog: null,
  lang: safeGet("l2q_lang", "en"),
  theme: safeGet("l2q_theme") || (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"),
  view: "home",
  viewedReciter: null,
  playingReciter: null,
  playerActive: false,
  resumeCandidate: null,
  pendingAutoplay: false,
  didAutoStart: false,
  currentSurah: null,
  loop: false,
  bookmarks: (() => { try { return JSON.parse(safeGet("l2q_bookmarks", "[]")); } catch (_) { return []; } })(),
  reciterFilter: "all",
  reciterLimit: null,
  compareReciterId: null,
  compareSurah: 76,
  abLoading: false,
  abVisMode: "wave",
  ayahStripOpen: safeGet("l2q_ayah_strip", "1") !== "0",
  apiEndpoint: "catalog",
  apiConsoleTab: "response",
  apiRespMode: "body",
  apiModalScope: "full",
  apiParams: { reciter: null, surah: 1, level: "letter", lang: "en", recommended: false, format: "m4a" },
  apiLiveCache: {},
};

function t(k) { return (I18N[state.lang] || I18N.en)[k] || k; }

let toastTimer;
function showToast(msg) {
  const el = $("toast");
  if (!el) return;
  el.textContent = msg;
  el.classList.add("is-show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("is-show"), 2000);
}

function getAvailableSurahs(rec) {
  if (rec && Array.isArray(rec.available_surahs) && rec.available_surahs.length) return rec.available_surahs;
  return Array.from({ length: 114 }, (_, i) => i + 1);
}
function normalizeDisplayNameEn(name) {
  const s = String(name || "").trim();
  if (!s || s !== s.toLowerCase()) return s;
  return s.replace(/\b([a-z])/g, (m) => m.toUpperCase());
}
let reciterLookupCatalog = null;
let reciterLookupMap = new Map();
function ensureReciterIndex() {
  const cat = state.catalog;
  if (cat === reciterLookupCatalog) return;
  reciterLookupCatalog = cat;
  reciterLookupMap = new Map();
  for (const r of (cat?.reciters || [])) {
    if (r.id) reciterLookupMap.set(String(r.id).toLowerCase(), r);
    if (r.slug) reciterLookupMap.set(String(r.slug).toLowerCase(), r);
  }
}
function getReciterById(id) {
  if (!id || !state.catalog) return null;
  ensureReciterIndex();
  return reciterLookupMap.get(String(id).toLowerCase()) || null;
}
function getReciterSlug(rec) {
  return rec ? (rec.slug || rec.id) : "";
}
function canUseHistoryPath() {
  return location.protocol === "http:" || location.protocol === "https:";
}
function getCanonicalSiteOrigin() {
  return isHostedEdgeOrigin() ? location.origin : "https://listen2quran.app";
}
function getValidApiEndpointIds() {
  if (!state._apiEpIds) {
    state._apiEpIds = new Set(getApiEndpoints().map((e) => e.id));
  }
  return state._apiEpIds;
}
function buildRoutePath(view = state.view, opts = {}) {
  if (view === "reciter") {
    const rec = opts.reciter || state.viewedReciter;
    if (!rec) return "/";
    const slug = encodeURIComponent(getReciterSlug(rec));
    const surah = Number.isInteger(opts.surah)
      ? opts.surah
      : (opts.includeSurah !== false && state.playingReciter?.id === rec.id && Number.isInteger(state.currentSurah) ? state.currentSurah : null);
    return surah ? `/${slug}/${surah}` : `/${slug}`;
  }
  if (view === "compare") {
    const rec = opts.reciter || getReciterById(state.compareReciterId);
    const surah = Number.isInteger(opts.surah) ? opts.surah : state.compareSurah;
    if (rec && Number.isInteger(surah)) {
      return `/compare/${encodeURIComponent(getReciterSlug(rec))}/${surah}`;
    }
    return "/compare";
  }
  if (view === "api") {
    const ep = opts.endpoint || state.apiEndpoint;
    return ep && ep !== "catalog" ? `/api/${encodeURIComponent(ep)}` : "/api";
  }
  return "/";
}
function syncDocumentMeta(path) {
  const isAr = state.lang === "ar";
  const brand = t("brand");
  const cleanPath = String(path || "/").split("?")[0];
  let title = isAr
    ? `${brand} — تلاوات نقية 48 kHz`
    : `${brand} — Pure 48 kHz Restored Quran Recitations`;
  if (state.view === "reciter" && state.viewedReciter) {
    const recName = isAr ? state.viewedReciter.name_ar : state.viewedReciter.name_en;
    const segs = cleanPath.slice(1).split("/").filter(Boolean);
    const pathSurah = segs.length >= 2 ? Number(segs[1]) : NaN;
    const s = (Number.isInteger(pathSurah) && pathSurah >= 1 && pathSurah <= 114) ? SURAHS[pathSurah - 1] : null;
    title = s
      ? `${isAr ? s[1] : s[2]} (${pathSurah}) — ${recName} · ${brand}`
      : `${recName} · ${brand}`;
  } else if (state.view === "compare") {
    const rec = getReciterById(state.compareReciterId);
    const s = state.compareSurah ? SURAHS[state.compareSurah - 1] : null;
    const recName = rec ? (isAr ? rec.name_ar : rec.name_en) : "";
    title = (recName && s)
      ? `${t("navCompare")}: ${recName} — ${isAr ? s[1] : s[2]} · ${brand}`
      : `${t("navCompare")} · ${brand}`;
  } else if (state.view === "api") {
    title = `${t("apiTitle")} · ${brand}`;
  }
  document.title = title;
  const canonicalEl = document.querySelector('link[rel="canonical"]');
  if (canonicalEl && cleanPath) {
    canonicalEl.setAttribute("href", `https://listen2quran.app${cleanPath}`);
  }
}
function syncUrl(path, { replace = false } = {}) {
  syncDocumentMeta(path);
  if (!canUseHistoryPath()) return;
  const current = location.pathname + location.search;
  if (current === path) return;
  const routeState = {
    view: state.view,
    reciterId: state.viewedReciter?.id || null,
    surah: state.currentSurah || null,
    compareReciterId: state.compareReciterId || null,
    compareSurah: state.compareSurah || null,
    apiEndpoint: state.apiEndpoint || "catalog",
  };
  try {
    if (replace) history.replaceState(routeState, "", path);
    else history.pushState(routeState, "", path);
  } catch (_) {}
}
function parseLocationRoute(pathname = location.pathname, search = location.search) {
  const cleanPath = String(pathname || "/").replace(/\/+$/, "") || "/";
  const segments = cleanPath === "/" ? [] : cleanPath.slice(1).split("/").map((s) => {
    try { return decodeURIComponent(s); } catch (_) { return s; }
  });
  const params = new URLSearchParams(search || "");

  // 1. Clean path routes (highest precedence)
  if (segments.length > 0) {
    const first = segments[0].toLowerCase();
    if (first === "compare") {
      const rec = segments[1] ? getReciterById(segments[1]) : null;
      const rawSurah = segments[2] !== undefined ? Number(segments[2]) : NaN;
      const surah = (Number.isInteger(rawSurah) && rawSurah >= 1 && rawSurah <= 114) ? rawSurah : null;
      return { view: "compare", reciter: rec, surah };
    }
    if (first === "api") {
      if (segments[1] && segments[1].toLowerCase() === "v1") {
        return { view: "home", unknown: true };
      }
      const validIds = getValidApiEndpointIds();
      const reqEp = segments[1] ? segments[1].toLowerCase() : null;
      const endpoint = (reqEp && validIds.has(reqEp)) ? reqEp : "catalog";
      return { view: "api", endpoint };
    }
    const rec = getReciterById(segments[0]);
    if (rec) {
      const rawSurah = segments[1] !== undefined ? Number(segments[1]) : NaN;
      const avail = getAvailableSurahs(rec);
      const validSurah = (Number.isInteger(rawSurah) && avail.includes(rawSurah)) ? rawSurah : null;
      return { view: "reciter", reciter: rec, surah: validSurah };
    }
    return { view: "home", unknown: true };
  }

  // 2. Legacy query-string compatibility (?view=..., ?reciter=...&surah=...)
  const qView = (params.get("view") || "").toLowerCase();
  const qRec = params.get("reciter") ? getReciterById(params.get("reciter")) : null;
  const qSurahNum = Number(params.get("surah"));
  const qSurah = (Number.isInteger(qSurahNum) && qSurahNum >= 1 && qSurahNum <= 114) ? qSurahNum : null;
  if (qView === "compare") return { view: "compare", reciter: qRec, surah: qSurah };
  if (qView === "api") {
    const reqEp = (params.get("ep") || "").toLowerCase();
    return { view: "api", endpoint: getValidApiEndpointIds().has(reqEp) ? reqEp : "catalog" };
  }
  if (qRec) {
    const avail = getAvailableSurahs(qRec);
    return { view: "reciter", reciter: qRec, surah: (qSurah && avail.includes(qSurah)) ? qSurah : null };
  }
  return { view: "home", unknown: Boolean(search && (params.has("view") || params.has("reciter") || params.has("surah"))) };
}
function preActivateInitialView() {
  // Prevent 1-frame Home flash on cold load for /compare and /api routes
  const seg = (location.pathname || "/").replace(/^\/+|\/+$/g, "").split("/")[0]?.toLowerCase() || "";
  const qView = new URLSearchParams(location.search || "").get("view")?.toLowerCase() || "";
  const earlyView = (seg === "compare" || qView === "compare") ? "compare"
    : (seg === "api" || qView === "api") ? "api"
    : null;
  if (!earlyView) return;
  state.view = earlyView;
  document.body.classList.toggle("is-compare-view", earlyView === "compare");
  document.body.classList.toggle("is-api-view", earlyView === "api");
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("is-active"));
  $("view-" + earlyView)?.classList.add("is-active");
  document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("is-active", b.dataset.nav === earlyView));
}
function applyRouteFromLocation({ fromPopState = false, isInitial = false } = {}) {
  if (!state.catalog) return false;
  const route = parseLocationRoute();
  const defRec = getReciterById(state.catalog.default_reciter_id) || state.catalog.reciters[0];
  const defaultSurah = state.catalog.default_surah || 76;

  if (route.view === "compare") {
    const targetRec = route.reciter || getReciterById(state.compareReciterId) || defRec;
    const avail = getAvailableSurahs(targetRec);
    const chosenSurah = (route.surah && avail.includes(route.surah))
      ? route.surah
      : (avail.includes(defaultSurah) ? defaultSurah : avail[0]);
    state.compareReciterId = targetRec.id;
    state.compareSurah = chosenSurah;
    if (isInitial) {
      state.playingReciter = targetRec;
      state.currentSurah = chosenSurah;
      renderPlayerUI();
    }
    const targetPath = buildRoutePath("compare", { reciter: targetRec, surah: chosenSurah });
    showView("compare", { preserveCompareSelection: true, fromPopState, skipHistory: true, routePath: targetPath });
    syncUrl(targetPath, { replace: true });
    return true;
  }

  if (route.view === "api") {
    state.apiEndpoint = route.endpoint || "catalog";
    const targetPath = buildRoutePath("api", { endpoint: state.apiEndpoint });
    showView("api", { fromPopState, skipHistory: true, routePath: targetPath });
    syncUrl(targetPath, { replace: true });
    return true;
  }

  if (route.view === "reciter" && route.reciter) {
    const rec = route.reciter;
    const prevRecId = state.playingReciter?.id;
    const prevSurah = state.currentSurah;
    state.viewedReciter = rec;
    $("surahSearch").value = "";
    const targetPath = buildRoutePath("reciter", { reciter: rec, surah: route.surah, includeSurah: Boolean(route.surah) });
    if (route.surah) {
      const trackChanged = prevRecId !== rec.id || prevSurah !== route.surah;
      state.playerActive = true;
      state.playingReciter = rec;
      state.currentSurah = route.surah;
      renderReciterHeader();
      renderSurahs();
      showView("reciter", { fromPopState, skipHistory: true, includeSurah: true, surah: route.surah, routePath: targetPath });
      if (fromPopState && trackChanged) {
        if (!player.audio.paused) {
          playSurah(rec, route.surah, 0, { replaceHistory: true });
        } else {
          try { player.audio.removeAttribute("src"); player.audio.load(); } catch (_) {}
          renderPlayerUI();
          syncSurahPlayingCards();
        }
      } else {
        renderPlayerUI();
        syncSurahPlayingCards();
        quranTimeline.syncTrack(rec, route.surah);
      }
      setTimeout(() => {
        document.querySelector(".surah-card.is-playing")?.scrollIntoView({ behavior: "smooth", block: "center" });
      }, 120);
    } else {
      renderReciterHeader();
      renderSurahs();
      showView("reciter", { fromPopState, skipHistory: true, includeSurah: false, routePath: targetPath });
    }
    syncUrl(targetPath, { replace: true });
    return true;
  }

  showView("home", { fromPopState, skipHistory: true, routePath: "/" });
  if (route.unknown) {
    syncUrl("/", { replace: true });
  } else {
    syncDocumentMeta("/");
  }
  return false;
}
// Curated 16 natural botanical, river, and earth tones harmonized with garden photography
const RECITER_PALETTES = [
  ["#1E5245", "#0C241E"], // 0: Deep Pine
  ["#27495A", "#102029"], // 1: River Slate
  ["#6B452A", "#2B1B10"], // 2: Warm Cedar
  ["#435830", "#1A2412"], // 3: Moss Olive
  ["#1B5557", "#0B2426"], // 4: Dusk Teal
  ["#733B2E", "#2E1712"], // 5: Earth Terracotta
  ["#2B5A48", "#10261E"], // 6: Sage Cypress
  ["#2A3E5E", "#111A29"], // 7: Deep River Indigo
  ["#655229", "#28200F"], // 8: Aged Bronze
  ["#33593B", "#132617"], // 9: Woodland Fern
  ["#573342", "#23131A"], // 10: Muted Fig Earth
  ["#704F28", "#2C1E0E"], // 11: Canyon Ochre
  ["#234E5C", "#0D2027"], // 12: Stormy Fjord
  ["#3C593A", "#162415"], // 13: Laurel Green
  ["#523A2E", "#211611"], // 14: Warm Espresso
  ["#1F4E4B", "#0C2120"], // 15: Coastal Spruce
];
function getReciterPalette(rec) {
  const all = state.catalog?.reciters || [];
  const idx = all.findIndex((r) => r.id === rec?.id || (rec?.slug && r.slug === rec.slug));
  if (idx >= 0) return RECITER_PALETTES[idx % RECITER_PALETTES.length];
  const slug = String(rec?.slug || rec?.id || "");
  let hash = 0x811c9dc5;
  for (let i = 0; i < slug.length; i++) {
    hash ^= slug.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) & 0x7fffffff;
  }
  return RECITER_PALETTES[hash % RECITER_PALETTES.length];
}
function hasStreamForSurah(rec, num) {
  if (!rec || !rec.stream_base_url) return false;
  if (Array.isArray(rec.stream_available_surahs)) {
    return rec.stream_available_surahs.includes(num);
  }
  return true;
}
function hasRefinedForSurah(rec, num) {
  if (!rec || !rec.refined_base_url) return false;
  if (Array.isArray(rec.refined_available_surahs)) {
    return rec.refined_available_surahs.includes(num);
  }
  return false;
}
function isHostedEdgeOrigin() {
  return location.hostname === "listen2quran.app" || location.hostname === "listen2quraan.pages.dev";
}
function getDirectStreamUrl(rec, num) {
  const pad = padSurah(num);
  if (hasStreamForSurah(rec, num) && (rec.stream_format || "m4a").toLowerCase() === "m4a") {
    return `${rec.stream_base_url.replace(/\/$/, "")}/${pad}.m4a`;
  }
  if (hasRefinedForSurah(rec, num)) {
    return `${rec.refined_base_url.replace(/\/$/, "")}/${pad}.flac`;
  }
  const masterBase = (rec.master_base_url || rec.base_url || "").replace(/\/$/, "");
  if (masterBase) {
    return `${masterBase}/${pad}.${(rec.master_format || "flac").replace(/^\./, "")}`;
  }
  const slug = rec.slug || rec.id;
  const serverBase = (rec.server || `/audio/${slug}/`).replace(/\/$/, "");
  return `${serverBase}/${pad}`;
}
function getFallbackAudioUrl(rec, num, forDownload = false) {
  const pad = padSurah(num);
  const slug = rec.slug || rec.id;
  if (forDownload) {
    if (hasRefinedForSurah(rec, num)) {
      return withAttachmentParam(`${rec.refined_base_url.replace(/\/$/, "")}/${pad}.flac`);
    }
    const serverBase = (rec.server || `/audio/${slug}/`).replace(/\/$/, "");
    return `${CANONICAL_API_BASE}/audio/download/${slug}/${pad}`;
  }
  return getDirectStreamUrl(rec, num);
}
function getStreamUrl(rec, num) {
  if (!hasStreamForSurah(rec, num)) {
    return getDirectStreamUrl(rec, num);
  }
  const slug = rec.slug || rec.id;
  if (isHostedEdgeOrigin()) {
    return `/audio/${slug}/${padSurah(num)}`;
  }
  return `${CANONICAL_API_BASE}/audio/${slug}/${padSurah(num)}`;
}
function withAttachmentParam(url) {
  if (!url) return "";
  if (url.includes("huggingface.co") && !url.includes("download=true")) {
    return url + (url.includes("?") ? "&download=true" : "?download=true");
  }
  return url;
}
function getDownloadUrl(rec, num) {
  if (hasStreamForSurah(rec, num)) {
    return withAttachmentParam(`${rec.stream_base_url.replace(/\/$/, "")}/${padSurah(num)}.${rec.stream_format || "m4a"}`);
  }
  return getFallbackAudioUrl(rec, num, true);
}
function getReciterDownloadAllUrl(rec) {
  if (!rec) return "#";
  if (rec.download_all_zip_url) {
    return withAttachmentParam(rec.download_all_zip_url);
  }
  const tree = (rec.hf_tree_url || "").replace(/\/$/, "");
  if (tree) {
    if (tree.endsWith("/m4a")) return tree;
    return rec.stream_base_url ? `${tree}/m4a` : tree;
  }
  return rec.stream_base_url || "#";
}
function trackDownloadBeacon(rec, surah = null) {
  try {
    const slug = String(rec?.slug || rec?.id || "").trim().toLowerCase();
    if (!slug) return;
    const prev = location.pathname + location.search + location.hash;
    const vpath = surah ? `/${slug}/${surah}/download` : `/${slug}/download`;
    history.pushState(history.state, "", vpath);
    setTimeout(() => history.replaceState(history.state, "", prev), 300);
  } catch (_) {}
}
const bulkDownloader = (() => {
  const MIN_VALID_BYTES = 4096;
  const IDLE_TIMEOUT_MS = 30000;
  const MAX_ATTEMPTS = 4;
  const FATAL_ERRORS = new Set(["QuotaExceededError", "NotAllowedError", "SecurityError"]);

  const ctx = { active: false, picking: false, reciterId: null, controller: null, lastText: "" };

  const safeName = (str) =>
    String(str || "").replace(/[<>:"/\\|?*\x00-\x1F]/g, "").trim().replace(/[. ]+$/, "");

  const fmtMB = (bytes) => {
    const mb = bytes / 1048576;
    return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
  };

  function getConcurrency() {
    const conn = navigator?.connection;
    if (conn?.saveData) return 2;
    const eff = String(conn?.effectiveType || "").toLowerCase();
    if (eff === "slow-2g" || eff === "2g" || eff === "3g") return 2;
    return 4;
  }

  function sleep(ms, signal) {
    return new Promise((resolve) => {
      if (signal?.aborted) return resolve();
      const t = setTimeout(done, ms);
      function done() {
        clearTimeout(t);
        signal?.removeEventListener("abort", done);
        resolve();
      }
      signal?.addEventListener("abort", done, { once: true });
    });
  }

  function waitForOnline(signal, onWaiting) {
    if (typeof navigator === "undefined" || navigator.onLine !== false) return Promise.resolve();
    onWaiting?.();
    return new Promise((resolve) => {
      if (signal?.aborted) return resolve();
      function done() {
        window.removeEventListener("online", done);
        signal?.removeEventListener("abort", done);
        resolve();
      }
      window.addEventListener("online", done, { once: true });
      signal?.addEventListener("abort", done, { once: true });
    });
  }

  async function openDirPickerSafe() {
    try {
      return await window.showDirectoryPicker({
        id: "listen2quran-downloads",
        mode: "readwrite",
        startIn: "music",
      });
    } catch (err) {
      if (err?.name === "TypeError") {
        return await window.showDirectoryPicker({ mode: "readwrite" });
      }
      throw err;
    }
  }

  function parseContentRangeTotal(header) {
    const m = String(header || "").match(/bytes\s+(\d+)-\d+\/(\d+)/i);
    return m ? { start: Number(m[1]), total: Number(m[2]) } : null;
  }

  async function streamSurahWithRangeResume(url, fileHandle, signal, onBytes, onWaiting) {
    const writable = await fileHandle.createWritable();
    let written = 0;
    let expectedTotal = 0;

    try {
      for (let attempt = 0; attempt < MAX_ATTEMPTS && !signal.aborted; attempt++) {
        await waitForOnline(signal, onWaiting);
        if (signal.aborted) break;

        const reqCtrl = new AbortController();
        const onParentAbort = () => reqCtrl.abort();
        signal.addEventListener("abort", onParentAbort, { once: true });

        let idleTimer = setTimeout(() => reqCtrl.abort(), IDLE_TIMEOUT_MS);
        const touch = () => {
          clearTimeout(idleTimer);
          idleTimer = setTimeout(() => reqCtrl.abort(), IDLE_TIMEOUT_MS);
        };

        try {
          const headers = written > 0 ? { Range: `bytes=${written}-` } : undefined;
          const res = await fetch(url, { mode: "cors", headers, signal: reqCtrl.signal });

          if (res.status === 416 && written > 0) {
            written = 0;
            expectedTotal = 0;
            await writable.truncate(0);
            await writable.seek(0);
            continue;
          }
          if (!res.ok || !res.body) {
            const err = new Error(`HTTP ${res.status}`);
            err.status = res.status;
            err.retryAfter = Number(res.headers?.get?.("retry-after") || 0) || 0;
            throw err;
          }

          if (res.status === 206) {
            const cr = parseContentRangeTotal(res.headers?.get?.("content-range"));
            if (!cr || cr.start !== written) {
              written = 0;
              await writable.truncate(0);
              await writable.seek(0);
              throw new Error("Range mismatch");
            }
            expectedTotal = cr.total;
          } else {
            // Server returned 200 OK; if we had partial bytes, reset cleanly
            if (written > 0) {
              written = 0;
              await writable.truncate(0);
              await writable.seek(0);
            }
            expectedTotal = Number(res.headers?.get?.("content-length") || 0);
          }

          const reader = res.body.getReader();
          while (true) {
            touch();
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength) {
              await writable.write(value);
              written += value.byteLength;
              onBytes?.(value.byteLength);
            }
          }
          clearTimeout(idleTimer);

          if (expectedTotal > 0 && written < expectedTotal) {
            throw new Error("Incomplete stream");
          }
          await writable.close();
          return written;
        } catch (err) {
          clearTimeout(idleTimer);
          if (FATAL_ERRORS.has(err?.name) || signal.aborted) throw err;
          if (attempt >= MAX_ATTEMPTS - 1) throw err;
          const delayMs =
            err?.status === 429 && err.retryAfter > 0
              ? Math.min(10000, err.retryAfter * 1000)
              : Math.min(8000, 1000 * Math.pow(2, attempt));
          await sleep(delayMs, signal);
        } finally {
          clearTimeout(idleTimer);
          signal.removeEventListener("abort", onParentAbort);
        }
      }
      throw new Error("Aborted");
    } catch (err) {
      try { await writable.abort(); } catch (_) {}
      throw err;
    }
  }

  function triggerFallback(rec) {
    const url = getReciterDownloadAllUrl(rec);
    if (!url || url === "#") return;
    if (rec.download_all_zip_url) {
      trackDownloadBeacon(rec);
      location.href = url;
    } else {
      window.open(url, "_blank", "noopener");
    }
  }

  async function downloadToFolder(rec, onProgress) {
    const avail = getAvailableSurahs(rec);
    const isAr = state.lang === "ar";
    const folderName = safeName(isAr ? rec.name_ar : rec.name_en) || rec.slug || rec.id;

    ctx.picking = true;
    let parentDir;
    try {
      parentDir = await openDirPickerSafe();
    } finally {
      ctx.picking = false;
    }

    const targetDir = await parentDir.getDirectoryHandle(folderName, { create: true });

    let wakeLock = null;
    try {
      if ("wakeLock" in navigator) wakeLock = await navigator.wakeLock.request("screen");
    } catch (_) {}

    const onBeforeUnload = (ev) => { ev.preventDefault(); ev.returnValue = ""; };
    window.addEventListener("beforeunload", onBeforeUnload);

    const controller = new AbortController();
    ctx.active = true;
    ctx.reciterId = rec.id;
    ctx.controller = controller;

    let done = 0;
    let failed = 0;
    const newlySaved = [];
    let totalBytes = 0;
    let offline = false;
    let fatalError = null;
    let lastEmit = 0;
    const total = avail.length;
    const queue = [...avail];

    const emit = (force = false) => {
      const now = Date.now();
      if (!force && now - lastEmit < 250) return;
      lastEmit = now;
      onProgress({ done, total, failed, totalBytes, offline });
    };

    async function worker() {
      while (queue.length && !controller.signal.aborted) {
        const num = queue.shift();
        const s = SURAHS[num - 1];
        const pad = padSurah(num);
        const title = safeName(isAr ? s?.[1] : s?.[2]);
        const fmt = hasStreamForSurah(rec, num) ? (rec.stream_format || "m4a") : "flac";
        const fileName = title ? `${pad} - ${title}.${fmt}` : `${pad}.${fmt}`;

        // Skip already-downloaded files (instant resume)
        try {
          const existing = await targetDir.getFileHandle(fileName);
          const f = await existing.getFile();
          if (f.size > MIN_VALID_BYTES) {
            done++;
            emit(true);
            continue;
          }
        } catch (_) {}

        let createdNew = false;
        try {
          const fileHandle = await targetDir.getFileHandle(fileName, { create: true });
          createdNew = true;
          await streamSurahWithRangeResume(
            getDirectStreamUrl(rec, num),
            fileHandle,
            controller.signal,
            (delta) => { offline = false; totalBytes += delta; emit(false); },
            () => { offline = true; emit(true); }
          );
          newlySaved.push(num);
          done++;
          emit(true);
        } catch (err) {
          if (createdNew) {
            try {
              const check = await (await targetDir.getFileHandle(fileName)).getFile();
              if (check.size === 0) await targetDir.removeEntry(fileName);
            } catch (_) {}
          }
          if (FATAL_ERRORS.has(err?.name)) {
            fatalError = err;
            controller.abort();
            break;
          }
          if (controller.signal.aborted) break;
          failed++;
          emit(true);
        }
      }
    }

    try {
      const workers = Math.min(getConcurrency(), queue.length || 1);
      await Promise.all(Array.from({ length: workers }, worker));
    } finally {
      window.removeEventListener("beforeunload", onBeforeUnload);
      ctx.active = false;
      ctx.reciterId = null;
      ctx.controller = null;
      ctx.lastText = "";
      try { await wakeLock?.release(); } catch (_) {}
    }

    return { done, total, failed, totalBytes, newlySaved, aborted: controller.signal.aborted && !fatalError, fatalError };
  }

  function syncButton(btn, rec) {
    if (!btn || !rec) return;
    btn.href = getReciterDownloadAllUrl(rec);
    if (rec.download_all_zip_url) {
      btn.removeAttribute("target");
      btn.setAttribute("download", `${rec.slug || rec.id}.zip`);
    } else {
      btn.setAttribute("target", "_blank");
      btn.removeAttribute("download");
    }
    btn.textContent = ctx.active && ctx.reciterId === rec.id && ctx.lastText ? ctx.lastText : t("downloadAll");
  }

  async function handleClick(e, btn, rec) {
    if (!rec) return;
    // Primary (1-click, 100% automated on all devices): direct pre-built ZIP download
    if (rec.download_all_zip_url) {
      trackDownloadBeacon(rec);
      return;
    }
    // Fallback when reciter has no ZIP yet: direct folder streaming (Chrome/Edge/Android) or HF folder
    if (!("showDirectoryPicker" in window)) {
      return;
    }
    e.preventDefault();
    if (ctx.picking) return;
    if (ctx.active) {
      if (ctx.reciterId === rec.id) ctx.controller?.abort();
      else showToast(state.lang === "ar" ? "يوجد تحميل جارٍ لقارئ آخر — أوقفه أولاً" : "Another download is in progress — cancel it first");
      return;
    }

    showToast(
      state.lang === "ar"
        ? "اختر أو أنشئ مجلداً فرعياً (مثل Quran) — المتصفح يمنع اختيار Downloads أو Music مباشرة"
        : "Pick or create a subfolder (e.g. Quran) — browsers block selecting Downloads or Music directly"
    );

    const startedAt = Date.now();
    try {
      const res = await downloadToFolder(rec, ({ done, total, totalBytes, offline }) => {
        const isAr = state.lang === "ar";
        ctx.lastText = offline
          ? (isAr ? `${done}/${total} · بانتظار الإنترنت...` : `${done}/${total} · Waiting for internet...`)
          : `${done}/${total}${totalBytes > 0 ? ` · ${fmtMB(totalBytes)}` : ""} · ${isAr ? "إلغاء" : "Cancel"}`;
        if (state.viewedReciter?.id === rec.id) btn.textContent = ctx.lastText;
      });
      if (res.newlySaved.length > 0) trackDownloadBeacon(rec);
      const isAr = state.lang === "ar";
      if (res.fatalError) {
        const isQuota = res.fatalError.name === "QuotaExceededError";
        showToast(
          isQuota
            ? (isAr ? "مساحة التخزين غير كافية على الجهاز" : "Not enough storage space on device")
            : (isAr ? "تم رفض صلاحية الكتابة في المجلد" : "Folder write permission was denied")
        );
      } else if (res.aborted) {
        showToast(isAr ? "تم إيقاف التحميل — اضغط مجدداً للاستكمال" : "Paused — tap again to resume");
      } else if (res.failed > 0 && res.done === 0) {
        triggerFallback(rec);
      } else if (res.failed > 0) {
        showToast(
          isAr
            ? `تم حفظ ${res.done}/${res.total} (تعذّر ${res.failed} — اضغط مجدداً للاستكمال)`
            : `Saved ${res.done}/${res.total} (${res.failed} failed — tap again to resume)`
        );
      } else {
        showToast(isAr ? `تم تحميل ${res.done} سورة في المجلد بنجاح` : `Saved all ${res.done} surahs to folder`);
      }
    } catch (err) {
      if (err?.name === "AbortError" && Date.now() - startedAt > 250) return;
      triggerFallback(rec);
    } finally {
      if (state.viewedReciter?.id === rec.id) btn.textContent = t("downloadAll");
    }
  }

  return { downloadToFolder, openDirPickerSafe, syncButton, handleClick, safeName };
})();
function downloadSurahDirect(rec, num) {
  if (!rec || !num) return;
  trackDownloadBeacon(rec, num);
  const url = getDownloadUrl(rec, num);
  if (url) location.href = url;
}
function getOriginalUrl(rec, num) {
  if (!rec.original_base_url) return "";
  const fname = rec.original_pad === 3 ? padSurah(num) : String(num);
  return `${rec.original_base_url.replace(/\/$/, "")}/${fname}.mp3`;
}
function bmKey(recId, num) { return `${recId}:${num}`; }
function isBookmarked(recId, num) { return state.bookmarks.includes(bmKey(recId, num)); }
function toggleBookmark(recId, num) {
  const key = bmKey(recId, num);
  const idx = state.bookmarks.indexOf(key);
  if (idx >= 0) state.bookmarks.splice(idx, 1);
  else state.bookmarks.push(key);
  safeSet("l2q_bookmarks", JSON.stringify(state.bookmarks));
}

function applyTheme(save = false) {
  const tc = $("themeColorMeta");
  if (tc) tc.setAttribute("content", state.theme === "dark" ? "#0b100f" : "#f6f4ef");
  document.documentElement.dataset.theme = state.theme;
  $("themeBtn").innerHTML = state.theme === "dark" ? SVG_LAMP_ON : SVG_LAMP_OFF;
  if (save) safeSet("l2q_theme", state.theme);
  if (state.view === "compare") {
    drawABOverview(true);
    startABVisualizer();
  }
}

function applyLang() {
  const isAr = state.lang === "ar";
  document.documentElement.lang = isAr ? "ar" : "en";
  document.documentElement.dir = isAr ? "rtl" : "ltr";
  $("langBtn").textContent = isAr ? "EN" : "العربية";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  if ($("reciterSearch")) $("reciterSearch").placeholder = t("searchReciters");
  if ($("surahSearch")) $("surahSearch").placeholder = t("filterSurahs");
  const catalogUpdated = state.catalog?.updated || state.catalog?.updated_at;
  if ($("footerDate")) {
    $("footerDate").textContent = catalogUpdated ? `${t("footerUpdated")} ${catalogUpdated}` : "";
  }
  safeSet("l2q_lang", state.lang);
  renderReciters();
  if (state.viewedReciter) {
    renderReciterHeader();
    renderSurahs(true);
  }
  renderPlayerUI();
  if (state.view === "compare") {
    renderCompareSelectors();
    renderComparePresets();
    updateCompareStatusUI();
    drawABOverview(true);
    startABVisualizer();
  }
  if (state.view === "api") {
    if (typeof renderApiReciterSelect === "function") renderApiReciterSelect();
    openApiView();
  }
  renderResumeBar();
  updateHeroStats();
  syncDocumentMeta(canUseHistoryPath() ? location.pathname : buildRoutePath(state.view));
  requestAnimationFrame(updateNavIndicator);
}

function updateNavIndicator() {
  const nav = document.querySelector(".nav");
  const ind = $("navIndicator");
  const active = nav && nav.querySelector(".nav-btn.is-active");
  if (!nav || !ind || !active) return;
  const navRect = nav.getBoundingClientRect();
  const btnRect = active.getBoundingClientRect();
  const leftOffset = btnRect.left - navRect.left - 4;
  ind.style.width = btnRect.width + "px";
  ind.style.transform = `translateX(${leftOffset}px)`;
  ind.style.opacity = "1";
}
function updateHeroStats() {
  if (!state.catalog || !Array.isArray(state.catalog.reciters)) return;
  const recs = state.catalog.reciters;
  const totalSurahs = recs.reduce((sum, r) => sum + getAvailableSurahs(r).length, 0);
  if ($("statReciters")) $("statReciters").textContent = String(recs.length);
  if ($("statSurahs")) $("statSurahs").textContent = totalSurahs.toLocaleString();
}

function showView(view, opts = {}) {
  const prevView = state.view;
  state.view = view;
  document.body.classList.toggle("is-compare-view", view === "compare");
  document.body.classList.toggle("is-reciter-view", view === "reciter");
  document.body.classList.toggle("is-api-view", view === "api");
  document.querySelectorAll(".view").forEach((v) => v.classList.remove("is-active"));
  const target = $("view-" + view);
  if (target) target.classList.add("is-active");
  document.querySelectorAll(".nav-btn").forEach((b) => {
    const active = b.dataset.nav === view || (view === "reciter" && b.dataset.nav === "home");
    b.classList.toggle("is-active", active);
  });
  requestAnimationFrame(updateNavIndicator);
  if (prevView === "compare" && view !== "compare") {
    player.stopAB();
    stopABVisualizer();

  }
  if (view === "compare") {
    if (!opts.preserveCompareSelection && state.playingReciter && state.currentSurah) {
      state.compareReciterId = state.playingReciter.id;
      state.compareSurah = state.currentSurah;
    }
    openCompareView();
  }
  if (view === "api") openApiView();
  if (!opts.fromPopState && !opts.skipHistory) {
    const nextPath = opts.routePath || buildRoutePath(view, {
      includeSurah: opts.includeSurah !== undefined ? opts.includeSurah : (view === "reciter" && Boolean(opts.surah)),
      surah: opts.surah,
    });
    syncUrl(nextPath, { replace: Boolean(opts.replaceHistory) });
  } else {
    syncDocumentMeta(opts.routePath || buildRoutePath(view, { includeSurah: opts.includeSurah }));
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}

function openReciter(recId, opts = {}) {
  const rec = getReciterById(recId);
  if (!rec) return;
  state.viewedReciter = rec;
  $("surahSearch").value = "";
  renderReciterHeader();
  renderSurahs();
  const targetSurah = Number.isInteger(opts.surah) ? opts.surah : null;
  showView("reciter", {
    fromPopState: Boolean(opts.fromPopState),
    skipHistory: Boolean(opts.skipHistory),
    replaceHistory: Boolean(opts.replaceHistory),
    includeSurah: Boolean(targetSurah),
    surah: targetSurah,
    routePath: buildRoutePath("reciter", { reciter: rec, surah: targetSurah, includeSurah: Boolean(targetSurah) }),
  });
}

function renderResumeBar() {
  const bar = $("resumeBar");
  if (!bar) return;
  try {
    const saved = state.resumeCandidate || JSON.parse(safeGet("l2q_last") || "null");
    if (!saved || !state.catalog) { bar.style.display = "none"; return; }
    const rec = getReciterById(saved.recId);
    if (!rec || !saved.num) { bar.style.display = "none"; return; }
    const s = SURAHS[saved.num - 1];
    if (!s) { bar.style.display = "none"; return; }
    const isAr = state.lang === "ar";
    const timeStr = saved.time > 0 ? ` · ${formatTime(saved.time)}` : "";
    $("resumeTitle").textContent = `${saved.num}. ${isAr ? s[1] : s[2]}`;
    $("resumeMeta").textContent = `${isAr ? rec.name_ar : rec.name_en}${timeStr}`;
    bar.style.display = "flex";
  } catch (_) {
    bar.style.display = "none";
  }
}

function getReciterCols() {
  const grid = $("reciterGrid");
  if (grid) {
    const cs = getComputedStyle(grid);
    const tpl = (cs.gridTemplateColumns || "").trim();
    const tracks = tpl ? tpl.split(/\s+/).filter((v) => v && v !== "none") : [];
    if (tracks.length >= 2) return tracks.length;
    const w = grid.clientWidth;
    if (w > 0) {
      if (window.matchMedia && window.matchMedia("(max-width: 760px)").matches) return 2;
      return Math.max(1, Math.floor((w + 18) / (236 + 18)));
    }
  }
  return window.matchMedia && window.matchMedia("(max-width: 760px)").matches ? 2 : 4;
}

function getReciterPageSize() {
  const cols = getReciterCols();
  const rows = cols >= 5 ? 4 : 5;
  return cols * rows;
}

function buildReciterCard(rec, idx, isAr) {
  const avail = getAvailableSurahs(rec);
  const card = document.createElement("a");
  const isRecPlaying = state.playerActive && state.playingReciter?.id === rec.id && !player.audio.paused;
  card.className = "reciter-card" + (isRecPlaying ? " is-now-playing" : "");
  card.href = buildRoutePath("reciter", { reciter: rec, includeSurah: false });
  card.dataset.recId = rec.id;
  const [pTop, pBot] = getReciterPalette(rec);
  const metaText = `${avail.length} ${t("surahsCount")}`;
  card.innerHTML = `
    <div class="nameplate" style="background: linear-gradient(155deg, ${pTop} 0%, ${pBot} 100%);">
      <div class="nameplate-ar" lang="ar" dir="rtl">${escapeHtml(rec.name_ar)}</div>
      <button type="button" class="quick-play-btn" aria-label="Play ${escapeHtml(rec.name_en)}">${isRecPlaying ? '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>' : SVG_PLAY}</button>
    </div>
    <div class="reciter-name">${escapeHtml(isAr ? rec.name_ar : rec.name_en)}</div>
    <div class="reciter-meta">${escapeHtml(metaText)}</div>
  `;
  card.querySelector(".quick-play-btn").addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (state.playerActive && state.playingReciter?.id === rec.id && state.currentSurah) {
      player.togglePlay().then(renderPlayerUI).catch(() => showToast(t("audioError")));
      return;
    }
    const targetNum = avail.includes(76) ? 76 : avail[0];
    playSurah(rec, targetNum);
  });
  card.addEventListener("click", (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    openReciter(rec.id);
  });
  return card;
}

function renderReciters(opts) {
  if (!state.catalog) return;
  const appendFrom = opts && typeof opts.appendFrom === "number" ? opts.appendFrom : -1;
  const q = normalizeAr($("reciterSearch").value || "");
  const isAr = state.lang === "ar";
  const grid = $("reciterGrid");
  const f = state.reciterFilter || "all";
  const list = state.catalog.reciters.filter((r) => {
    const avail = getAvailableSurahs(r);
    if (f === "recommended" && !r.recommended) return false;
    if (!q) return true;
    return normalizeAr(`${r.name_en} ${r.name_ar}`).includes(q);
  });
  if ($("reciterCountPill")) $("reciterCountPill").textContent = String(list.length);
  const moreWrap = $("reciterMoreWrap");
  if (!list.length) {
    grid.innerHTML = `<div class="empty-state">${t("noResults")}</div>`;
    if (moreWrap) { moreWrap.classList.add("is-hidden"); moreWrap.setAttribute("aria-hidden", "true"); }
    return;
  }
  const limit = state.reciterLimit || getReciterPageSize();
  const visible = list.slice(0, limit);
  const remaining = list.length - visible.length;
  if (moreWrap) {
    if (remaining > 0) {
      moreWrap.classList.remove("is-hidden");
      moreWrap.setAttribute("aria-hidden", "false");
      if ($("reciterMoreLabel")) $("reciterMoreLabel").textContent = t("viewMore");
      if ($("reciterMoreCount")) $("reciterMoreCount").textContent = `+${remaining}`;
    } else {
      moreWrap.classList.add("is-hidden");
      moreWrap.setAttribute("aria-hidden", "true");
    }
  }
  const frag = document.createDocumentFragment();
  if (appendFrom >= 0 && appendFrom < visible.length) {
    const added = visible.slice(appendFrom);
    added.forEach((rec, i) => {
      frag.appendChild(buildReciterCard(rec, appendFrom + i, isAr, i));
    });
    grid.appendChild(frag);
    return;
  }
  grid.innerHTML = "";
  visible.forEach((rec, idx) => {
    frag.appendChild(buildReciterCard(rec, idx, isAr, -1));
  });
  grid.appendChild(frag);
}

function renderReciterHeader() {
  const rec = state.viewedReciter;
  if (!rec) return;
  const isAr = state.lang === "ar";
  const avail = getAvailableSurahs(rec);
  $("recName").textContent = isAr ? rec.name_ar : rec.name_en;
  const _ctry = isAr ? (rec.country_ar || rec.country) : (rec.country_en || rec.country);
  const _rew = isAr ? (rec.rewayah_ar || rec.rewayah || "حفص عن عاصم") : (rec.rewayah || "Hafs");
  const _parts = [_ctry, _rew, `${avail.length} ${t("surahsCount")}`].filter(Boolean);
  $("recSubtitle").innerHTML = `${escapeHtml(_parts.join(" · "))} · <bdi dir="ltr" style="white-space:nowrap">48 kHz</bdi>`;
  bulkDownloader.syncButton($("recDlAllBtn"), rec);
  const playFirstSpan = document.querySelector("#recPlayFirst span");
  if (playFirstSpan) playFirstSpan.textContent = avail.includes(1) ? t("playFatiha") : t("playFirst");
  const [pTop, pBot] = getReciterPalette(rec);
  const banner = $("recBanner");
  if (banner) {
    banner.style.setProperty("--rec-top", pTop);
    banner.style.setProperty("--rec-bot", pBot);
  }
  const crest = $("recCrest");
  if (crest) {
    crest.style.background = `linear-gradient(155deg, ${pTop} 0%, ${pBot} 100%)`;
    crest.setAttribute("lang", "ar");
    crest.setAttribute("dir", "rtl");
    const words = (rec.name_ar || "قرآن").trim().split(/\s+/);
    if (words.length >= 2) {
      const first = words[0];
      const last = words[words.length - 1];
      const maxLen = Math.max(first.length, last.length);
      crest.style.setProperty("--crest-fs", maxLen >= 9 ? "0.78rem" : maxLen >= 7 ? "0.86rem" : "0.98rem");
      crest.style.setProperty("--crest-fs-sm", maxLen >= 9 ? "0.58rem" : maxLen >= 7 ? "0.65rem" : "0.74rem");
      crest.innerHTML = `<span>${escapeHtml(first)}</span><span>${escapeHtml(last)}</span>`;
    } else {
      const single = words[0] || "قرآن";
      crest.style.setProperty("--crest-fs", single.length >= 8 ? "0.86rem" : "1.05rem");
      crest.style.setProperty("--crest-fs-sm", single.length >= 8 ? "0.64rem" : "0.78rem");
      crest.textContent = single;
    }
  }
}

function syncSurahPlayingCards() {
  const container = $("surahContainer");
  const rec = state.viewedReciter;
  if (!container || !rec) return;
  const activeNum = state.playingReciter?.id === rec.id ? state.currentSurah : null;
  const isPaused = player.audio.paused;
  container.querySelectorAll(".surah-card.is-playing").forEach((el) => {
    const n = Number(el.dataset.surah);
    if (n !== activeNum) {
      el.classList.remove("is-playing");
      const badge = el.querySelector(".surah-num");
      if (badge) badge.innerHTML = `<span class="num-txt">${n}</span><span class="play-glyph">${SVG_PLAY}</span>`;
    }
  });
  if (activeNum) {
    const cur = container.querySelector(`.surah-card[data-surah="${activeNum}"]`);
    if (cur) {
      cur.classList.add("is-playing");
      const badge = cur.querySelector(".surah-num");
      if (badge) badge.innerHTML = `<span class="num-txt">${activeNum}</span><span class="play-glyph">${isPaused ? SVG_PLAY : SVG_PAUSE}</span>`;
    }
  }
}

function renderSurahs(force = false) {
  const rec = state.viewedReciter;
  const container = $("surahContainer");
  if (!rec || !container) return;
  const isAr = state.lang === "ar";
  const availSet = new Set(getAvailableSurahs(rec));
  const q = normalizeAr($("surahSearch").value || "");
  const renderKey = `${rec.id}|${state.lang}|${q}`;
  if (!force && container.dataset.renderKey === renderKey && container.children.length > 0) {
    syncSurahPlayingCards();
    return;
  }
  container.dataset.renderKey = renderKey;

  const filtered = SURAHS.filter(([num, ar, en]) => {
    if (!availSet.has(num)) return false;
    if (!q) return true;
    return String(num) === q || padSurah(num).includes(q) || normalizeAr(`${ar} ${en}`).includes(q);
  });

  container.className = "surah-grid";
  if ($("surahCountPill")) $("surahCountPill").textContent = `${filtered.length} ${t("surahsCount")}`;
  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">${t("noResults")}</div>`;
    return;
  }

  container.innerHTML = "";
  const frag = document.createDocumentFragment();
  filtered.forEach(([num, ar, en, ayahs], idx) => {
    const active = state.playingReciter?.id === rec.id && state.currentSurah === num;
    const playingNow = active && !player.audio.paused;
    const saved = isBookmarked(rec.id, num);
    const dlUrl = getDownloadUrl(rec, num);
    const row = document.createElement("div");
    row.className = "surah-card" + (active ? " is-playing" : "");
    row.style.setProperty("--i", String(idx));
    row.setAttribute("role", "button");
    row.setAttribute("tabindex", "0");
    row.dataset.surah = String(num);
    row.innerHTML = `
      <span class="surah-progress" aria-hidden="true"></span>
      <div class="surah-left">
        <span class="surah-badge">${playingNow ? '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>' : `<span class="surah-badge-num">${num}</span><span class="surah-badge-play" aria-hidden="true">${SVG_PLAY}</span>`}</span>
        <div class="surah-meta">
          <div class="surah-en">${isAr ? ar : en}</div>
          <div class="surah-ayahs">${ayahs} ${t("ayahs")}</div>
        </div>
      </div>
      <div class="surah-right">
        ${isAr ? "" : `<span class="surah-ar" lang="ar" dir="rtl">${ar}</span>`}
        <div class="surah-actions">
          <button type="button" class="surah-action bm-btn ${saved ? "is-saved" : ""}" aria-label="Save">${saved ? SVG_BM_FILL : SVG_BM}</button>
          <a class="surah-action dl-btn" href="${dlUrl}" target="_blank" rel="noopener" aria-label="${t("downloadSurah")}">${SVG_DL}</a>
        </div>
      </div>
    `;
    frag.appendChild(row);
  });
  container.appendChild(frag);
  if (!container._delegated) {
    container._delegated = true;
    container.addEventListener("click", (e) => {
      const card = e.target.closest(".surah-card");
      if (!card || !state.viewedReciter) return;
      const num = Number(card.dataset.surah);
      if (e.target.closest(".dl-btn")) { trackDownloadBeacon(state.viewedReciter, num); return; }
      const bm = e.target.closest(".bm-btn");
      if (bm) {
        e.stopPropagation();
        toggleBookmark(state.viewedReciter.id, num);
        const nowSaved = isBookmarked(state.viewedReciter.id, num);
        bm.classList.toggle("is-saved", nowSaved);
        bm.innerHTML = nowSaved ? SVG_BM_FILL : SVG_BM;
        return;
      }
      playSurah(state.viewedReciter, num);
    });
    container.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const card = e.target.closest(".surah-card");
      if (!card || !state.viewedReciter) return;
      e.preventDefault();
      playSurah(state.viewedReciter, Number(card.dataset.surah));
    });
  }
}

function renderPlayerUI() {
  const rec = state.playingReciter;
  const num = state.currentSurah;
  const isAr = state.lang === "ar";
  document.body.classList.toggle("has-player", Boolean(state.playerActive && rec && num));
  if (rec && num) {
    const s = SURAHS[num - 1];
    $("playerTitle").textContent = `${num}. ${isAr ? s[1] : s[2]}`;
    $("playerSub").textContent = isAr ? rec.name_ar : rec.name_en;
    $("playerDl").href = getDownloadUrl(rec, num);
    $("playerDl").setAttribute("aria-label", t("downloadSurah"));
    const art = $("playerArt");
    if (art) {
      const [pTop, pBot] = getReciterPalette(rec);
      art.className = "player-art";
      art.style.background = `linear-gradient(145deg, ${pTop}, ${pBot})`;
      art.setAttribute("lang", "ar");
      art.setAttribute("dir", "rtl");
      const words = (rec.name_ar || "قرآن").trim().split(/\s+/);
      if (words.length >= 2) {
        const first = words[0];
        const last = words[words.length - 1];
        const maxLen = Math.max(first.length, last.length);
        art.style.fontSize = maxLen >= 8 ? "0.56rem" : maxLen >= 6 ? "0.62rem" : "0.68rem";
        art.innerHTML = `<span>${escapeHtml(first)}</span><span>${escapeHtml(last)}</span>`;
      } else {
        art.style.fontSize = "0.74rem";
        art.textContent = words[0] || "قرآن";
      }
    }
  } else {
    $("playerTitle").textContent = t("selectSurah");
    $("playerSub").textContent = "";
    $("playerDl").removeAttribute("href");
  }
  const isPlaying = !player.audio.paused && !!num;
  if (!$("playPauseBtn").classList.contains("is-loading")) {
    $("playPauseBtn").innerHTML = isPlaying ? SVG_PAUSE : SVG_PLAY;
  }
  $("playPauseBtn").classList.toggle("is-playing", isPlaying);
  $("playPauseBtn").classList.toggle("awaiting-gesture", false);
  $("loopBtn").classList.toggle("is-active", state.loop);
  if (state.view === "home") renderReciters();
  // Sync phone lock-screen / Bluetooth / OS media controls & browser tab title
  syncMediaSession(rec, num, isPlaying);

}

let _lastMediaSessionKey = "";
function syncMediaSession(rec, num, isPlaying) {
  if (!rec || !num) return;
  const isAr = state.lang === "ar";
  const s = SURAHS[num - 1];
  const surahTitle = `${num}. ${isAr ? s[1] : s[2]}`;
  const recName = isAr ? rec.name_ar : rec.name_en;
  document.title = isPlaying
    ? `▶ ${surahTitle} · ${recName}`
    : (isAr ? "استمع للقرآن - استمع إلى القرآن العظيم" : "Listen2Quran - Listen to the Great Quran");
  if ("mediaSession" in navigator) {
    try {
      const metaKey = `${rec.id}:${num}:${state.lang}`;
      if (metaKey !== _lastMediaSessionKey) {
        _lastMediaSessionKey = metaKey;
        navigator.mediaSession.metadata = new MediaMetadata({
          title: surahTitle,
          artist: recName,
          album: "Listen2Quran · 48 kHz Restored",
          artwork: [{ src: "/assets/logo.png?v=71", sizes: "192x192", type: "image/png" }],
        });
      }
      navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
      if (typeof navigator.mediaSession.setPositionState === "function") {
        const dur = player.audio.duration;
        const pos = player.audio.currentTime || 0;
        if (Number.isFinite(dur) && dur > 0 && pos >= 0 && pos <= dur) {
          navigator.mediaSession.setPositionState({
            duration: dur,
            playbackRate: 1.0,
            position: pos,
          });
        }
      }
    } catch (_) {}
  }
}

async function playSurah(rec, num, startAt = 0, opts = {}) {
  if (!rec) return;
  state.playerActive = true;
  if (!opts.autoplay) state.pendingAutoplay = false;
  state.playingReciter = rec;
  state.currentSurah = num;
  state.compareReciterId = rec.id;
  state.compareSurah = num;
  if (startAt <= 0 && !document.hidden) {
    const seekElInit = $("seekBar");
    if (seekElInit) {
      seekElInit.value = "0";
      seekElInit.style.setProperty("--seek-pct", "0%");
      seekElInit.style.setProperty("--buf-pct", "0%");
    }
    const trInit = $("timeReadout");
    if (trInit) trInit.textContent = "0:00 / 0:00";
  }

  // CRITICAL FOR MOBILE SCREEN-OFF / MINIMIZED CONTINUITY:
  // Reassign audio.src and call audio.play() SYNCHRONOUSLY BEFORE any DOM, history, or fetch work
  // so Android Chrome & iOS Safari keep the active hardware audio session & wake lock unbroken.
  const streamUrl = getStreamUrl(rec, num);
  const fallbackUrl = getFallbackAudioUrl(rec, num, false);
  const playPromise = player.playTrack(streamUrl, startAt);
  syncMediaSession(rec, num, true);

  if (document.hidden) {
    // Defer heavy DOM/canvas/timing work until the user wakes the screen or returns to the tab.
    state._needsUiSyncOnVisible = true;
  } else {
    state._needsUiSyncOnVisible = false;
    if (state.view === "compare") {
      openCompareView();
      syncUrl(buildRoutePath("compare", { reciter: rec, surah: num }), { replace: true });
    } else if (state.view === "reciter" && state.viewedReciter?.id === rec.id) {
      syncUrl(buildRoutePath("reciter", { reciter: rec, surah: num, includeSurah: true }), {
        replace: Boolean(opts.replaceHistory || opts.autoplay),
      });
    }
    renderPlayerUI();
    syncSurahPlayingCards();
    quranTimeline.syncTrack(rec, num);
  }

  try {
    await playPromise;
    state.pendingAutoplay = false;
    state._pendingBgResume = false;
    if (!player.audio.paused && player.audio.readyState >= 3) {
      $("playPauseBtn")?.classList.remove("is-loading");
    }
    syncMediaSession(rec, num, true);
    if (!document.hidden) {
      renderPlayerUI();
      syncSurahPlayingCards();
    }
  } catch (err) {
    if ((err && err.name === "AbortError") || state.currentSurah !== num || state.playingReciter !== rec) return;
    if (err && err.name === "NotAllowedError" && opts.autoplay) {
      state.pendingAutoplay = true;
      if (!document.hidden) renderPlayerUI();
      const unlockAutoplay = (ev) => {
        document.removeEventListener("pointerdown", unlockAutoplay, true);
        document.removeEventListener("keydown", unlockAutoplay, true);
        if (!state.pendingAutoplay || !state.playerActive || !player.audio.paused) return;
        const tgt = ev && ev.target;
        if (tgt && tgt.closest && tgt.closest(".quick-play-btn, .surah-card, #playPauseBtn, #playerCloseBtn, #resumeBtn, [data-nav]")) return;
        state.pendingAutoplay = false;
        player.audio.play().then(renderPlayerUI).catch(() => {});
      };
      document.addEventListener("pointerdown", unlockAutoplay, { capture: true, once: true });
      document.addEventListener("keydown", unlockAutoplay, { capture: true, once: true });
      return;
    }
    if (streamUrl !== fallbackUrl) {
      try {
        await player.playTrack(fallbackUrl, startAt);
        state.pendingAutoplay = false;
        state._pendingBgResume = false;
        syncMediaSession(rec, num, true);
        if (!document.hidden) {
          renderPlayerUI();
          renderSurahs();
        }
        return;
      } catch (fallbackErr) {
        if ((fallbackErr && fallbackErr.name === "AbortError") || state.currentSurah !== num || state.playingReciter !== rec) return;
        if (fallbackErr && fallbackErr.name === "NotAllowedError" && opts.autoplay) {
          state.pendingAutoplay = true;
          if (!document.hidden) renderPlayerUI();
          return;
        }
      }
    }
    if (document.hidden && opts.fromEnded) {
      // Transient background network/autoplay hiccup: retry on ready events and short backoff timers.
      state._pendingBgResume = true;
      syncMediaSession(rec, num, true);
      const retryOnReady = () => {
        if (!state._pendingBgResume || state.currentSurah !== num || state.playingReciter !== rec) return;
        if (!player.audio.paused) {
          state._pendingBgResume = false;
          return;
        }
        player.audio.play().then(() => {
          state._pendingBgResume = false;
          $("playPauseBtn")?.classList.remove("is-loading");
          syncMediaSession(rec, num, true);
        }).catch(() => {});
      };
      player.audio.addEventListener("canplay", retryOnReady, { once: true });
      player.audio.addEventListener("loadeddata", retryOnReady, { once: true });
      setTimeout(retryOnReady, 1500);
      setTimeout(retryOnReady, 4000);
      return;
    }
    if (!opts.autoplay && !document.hidden) showToast(t("audioError"));
  }
}

function stepSurah(delta, opts = {}) {
  const rec = state.playingReciter;
  if (!rec || !state.currentSurah) return;
  const avail = getAvailableSurahs(rec);
  const idx = avail.indexOf(state.currentSurah);
  if (idx < 0) return;
  const nextIdx = (idx + delta + avail.length) % avail.length;
  playSurah(rec, avail[nextIdx], 0, opts);
}

// ── Compare Page (Fixed Audio + Live Status Pill + Zero Button Jumping) ──
// Shared Compare state + lazy loader for /js/compare.js
const AB_WINDOW_SEC = 12;
// Lazy-loaded Before & After A/B Waveform Studio module
function renderCompareSelectors() {
  if (!state.catalog) return;
  const isAr = state.lang === "ar";
  const recSel = $("compareReciterSel");
  recSel.innerHTML = state.catalog.reciters.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(isAr ? r.name_ar : r.name_en)}</option>`).join("");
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

function renderComparePresets() {
  const wrap = $("abPresets");
  if (!wrap || !state.catalog) return;
  const isAr = state.lang === "ar";
  const recommended = state.catalog.reciters.filter((r) => r.recommended && r.original_base_url);
  const pool = recommended.length
    ? recommended
    : state.catalog.reciters.filter((r) => r.original_base_url).slice(0, 4);
  const defaultSurah = state.catalog.default_surah || 76;
  const items = pool.map((rec) => ({ rec, surah: defaultSurah }));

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
    btn.innerHTML = `<span class="ab-preset-dot" style="background:${escapeHtml(pTop)}" aria-hidden="true"></span><span>${escapeHtml(pillLabel)}</span>`;
    btn.addEventListener("click", () => {
      const wasPlaying = player.abActive && !player.abAudio.paused;
      state.compareReciterId = p.rec.id;
      const nextAvail = getAvailableSurahs(p.rec);
      state.compareSurah = nextAvail.includes(state.compareSurah) ? state.compareSurah : num;
      renderCompare();
      syncUrl(buildRoutePath("compare"), { replace: true });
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
        const safeHref = safeHttpUrl(href);
        origSourceEl.innerHTML = safeHref ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(rec.original_source_name)}</a>` : escapeHtml(rec.original_source_name);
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
let abLastOverviewKey = "";
let abLastCenterSec = -1;

// 100% Real-Time Live AnalyserNode Stream (1x streaming ONLY — ZERO extra downloads!)
// AB_LIVE_* constants defined above alongside AB_LOOKAHEAD_SEC
const abRestLive = new Float32Array(AB_LIVE_SLOTS);
const abOrigLive = new Float32Array(AB_LIVE_SLOTS);
let abLiveHasData = false;
let abLiveLastTs = 0;
let abLiveAmpSmooth = 0;
let abRestAccum = 0;
let abOrigAccum = 0;

function resetABWaveform() {
  abRestLive.fill(0);
  abOrigLive.fill(0);
  abLiveHasData = false;
  abLiveLastTs = 0;
  abLiveAmpSmooth = 0;
  abRestAccum = 0;
  abOrigAccum = 0;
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
  const dur = (Number.isFinite(deck.duration) && deck.duration > 0) ? deck.duration : 0;
  const cur = deck.currentTime || 0;
  const progress = dur > 0 ? Math.max(0, Math.min(1, cur / dur)) : 0;
  const qPx = Math.round(progress * Math.max(1, cw - 20));
  const ovKey = `${cw}x${ch}|${isDark ? 1 : 0}|${isRtl ? 1 : 0}|${isOrig ? 1 : 0}|${qPx}`;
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

    if (!isPlayingAB && !settling && !isDragging) {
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

    // 1. Subtle zero-axis baseline
    ctx.fillStyle = isDark ? "rgba(255,255,255,0.08)" : "rgba(20,25,24,0.09)";
    ctx.fillRect(0, Math.round(midY - 0.5 * dpr), w, Math.max(1, Math.round(dpr)));

    const activeDeck = player.abAudio;
    const rawTime = activeDeck.currentTime || 0;
    const curTime = player._abNodes ? Math.max(0, rawTime - AB_LOOKAHEAD_SEC) : rawTime;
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
    const outLabel = isOrig ? t("original") : t("restored");
    const inLabel = t("original");
    if (pillLeftEl) pillLeftEl.textContent = isRtl ? inLabel : outLabel;
    if (pillRightEl) pillRightEl.textContent = isRtl ? outLabel : inLabel;

    // 100% Real-Time Live AnalyserNode data (1x audio streaming ONLY, zero extra fetch!)
    const meter = isPlayingAB ? player.getABMeterData() : null;
    const dbPillEl = $("abDbPill");

    if (state.abVisMode === "spectrum") {
      if (centerTimeEl) centerTimeEl.style.display = "none";
      if (dbPillEl) {
        dbPillEl.classList.add("is-show");
        if (meter) {
          const origDb = Math.round(meter.orig.db);
          const restDb = Math.round(meter.rest.db);
          const deltaDb = Math.round(restDb - origDb);
          const sign = deltaDb <= 0 ? "" : "+";
          const narrow = window.innerWidth <= 520;
          dbPillEl.textContent = player.abUrls.original
            ? (narrow ? `${origDb}→${restDb} dB (${sign}${deltaDb})` : `Orig ${origDb} dB · Denoised ${restDb} dB (${sign}${deltaDb} dB)`)
            : (narrow ? `${restDb} dB` : `Denoised ${restDb} dB`);
        } else {
          dbPillEl.textContent = "Spectrum · dBFS";
        }
      }

      const padL = 14 * dpr;
      const padR = 14 * dpr;
      const padT = 18 * dpr;
      const padB = 26 * dpr;
      const plotW = Math.max(1, w - padL - padR);
      const plotH = Math.max(1, h - padT - padB);
      const baseY = padT + plotH;

      ctx.fillStyle = isDark ? "rgba(255,255,255,0.06)" : "rgba(20,25,24,0.06)";
      for (let gRow = 0; gRow <= 3; gRow++) {
        const gy = Math.round(padT + (plotH * gRow) / 3);
        ctx.fillRect(padL, gy, plotW, Math.max(1, Math.round(dpr * 0.8)));
      }

      const BARS = 64;
      const fRest = meter?.freqRest || null;
      const fOrig = meter?.freqOrig || null;
      const binCount = fRest ? fRest.length : 512;
      const sampleRate = player._abCtx?.sampleRate || 48000;
      const nyquist = sampleRate / 2;
      const binHz = nyquist / binCount;
      const fMin = 40;
      const fMax = Math.min(16000, nyquist);
      const logSpan = Math.log(fMax / fMin);
      const stepW = plotW / BARS;
      const barW = Math.max(2 * dpr, stepW * 0.68);
      const rad = barW * 0.35;

      for (let i = 0; i < BARS; i++) {
        const freq0 = fMin * Math.exp((i / BARS) * logSpan);
        const freq1 = fMin * Math.exp(((i + 1) / BARS) * logSpan);
        const b0 = Math.max(1, Math.min(binCount - 1, Math.floor(freq0 / binHz)));
        const b1 = Math.max(b0, Math.min(binCount - 1, Math.ceil(freq1 / binHz)));
        let vOrig = 0;
        let vRest = 0;
        const nBins = (b1 - b0) + 1;
        for (let b = b0; b <= b1; b++) {
          if (fOrig) vOrig += fOrig[b];
          if (fRest) vRest += fRest[b];
        }
        vOrig = vOrig / (nBins * 255);
        vRest = vRest / (nBins * 255);

        const x = padL + i * stepW + (stepW - barW) * 0.5;
        if (fOrig && vOrig > 0.004) {
          const oh = Math.max(2 * dpr, vOrig * plotH);
          ctx.fillStyle = `rgba(${cOrig[0]}, ${cOrig[1]}, ${cOrig[2]}, ${isOrig ? 0.88 : 0.42})`;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, baseY - oh, barW, oh, [rad, rad, 0, 0]);
          else ctx.rect(x, baseY - oh, barW, oh);
          ctx.fill();
        }
        if (fRest && vRest > 0.004) {
          const rh = Math.max(2 * dpr, vRest * plotH);
          ctx.fillStyle = `rgba(${cRest[0]}, ${cRest[1]}, ${cRest[2]}, ${isOrig ? 0.32 : 0.92})`;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(x, baseY - rh, barW, rh, [rad, rad, 0, 0]);
          else ctx.rect(x, baseY - rh, barW, rh);
          ctx.fill();
        }
      }

      ctx.font = `${Math.round(10 * dpr)}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillStyle = isDark ? "rgba(255,255,255,0.45)" : "rgba(20,25,24,0.48)";
      ctx.textAlign = "center";
      const freqMarks = [[60, "60 Hz"], [250, "250 Hz"], [1000, "1 kHz"], [4000, "4 kHz"], [12000, "12 kHz"]];
      for (const [hz, lbl] of freqMarks) {
        if (hz < fMin || hz > fMax) continue;
        const pos = Math.log(hz / fMin) / logSpan;
        ctx.fillText(lbl, padL + plotW * pos, h - 8 * dpr);
      }

      if (isPlayingAB || isDragging || settling) drawABOverview();
      abVisRaf = requestAnimationFrame(draw);
      return;
    }

    if (centerTimeEl) centerTimeEl.style.display = "";
    if (dbPillEl) dbPillEl.classList.remove("is-show");
    let liveAmp = 0;
    if (meter) {
      abRestAccum = Math.max(abRestAccum, meter.rest.pct / 100);
      abOrigAccum = Math.max(abOrigAccum, player.abUrls.original ? (meter.orig.pct / 100) : 0);
      if (!abLiveLastTs || ts - abLiveLastTs >= AB_LIVE_MS) {
        abLiveLastTs = ts;
        const prevRest = abRestLive[AB_LIVE_SLOTS - 1];
        const prevOrig = abOrigLive[AB_LIVE_SLOTS - 1];
        abRestLive.copyWithin(0, 1);
        abOrigLive.copyWithin(0, 1);
        abRestLive[AB_LIVE_SLOTS - 1] = abRestAccum === 0 ? 0 : (abRestAccum * 0.72 + prevRest * 0.28);
        abOrigLive[AB_LIVE_SLOTS - 1] = abOrigAccum * 0.72 + prevOrig * 0.28;
        abRestAccum = 0;
        abOrigAccum = 0;
        abLiveHasData = true;
      }
      liveAmp = isOrig ? abOrigLive[AB_LIVE_OUTGOING - 1] : abRestLive[AB_LIVE_OUTGOING - 1];
    }

    // Continuous 1-to-1 single-direction filter belt (1x streaming ONLY, full edge-to-edge):
    // Incoming Original enters from the outer edge -> flows INTO exact 50% center (0 ms audio sync)
    // -> exits in the SAME direction as Denoised all the way to the opposite edge.
    // EN (LTR): Right (Original, gold) -> Center -> Left (Denoised, green)
    // AR (RTL): Left (Original, gold)  -> Center -> Right (Denoised, green)
    const halfW = centerX - 6 * dpr;
    const step = halfW / AB_LIVE_OUTGOING;
    const barW = Math.max(3.0 * dpr, step * 0.46);
    const radius = barW * 0.5;
    const origDir = isRtl ? -1 : 1;
    const denoisedAlpha = isOrig ? 0.72 : 0.96;
    const origAlpha = isOrig ? 0.96 : 0.82;
    const scrollFrac = (isPlayingAB && abLiveLastTs) ? Math.min(1, (ts - abLiveLastTs) / AB_LIVE_MS) : 0;

    for (let i = 0; i < AB_LIVE_SLOTS; i++) {
      const signedSlots = (i - AB_LIVE_OUTGOING + 1) - scrollFrac;
      const absDist = Math.abs(signedSlots) * step;
      if (absDist > halfW) continue;
      const isIncomingOrig = signedSlots > 0;
      const showOrigBar = isOrig || isIncomingOrig;
      const val = abLiveHasData ? (showOrigBar ? abOrigLive[i] : abRestLive[i]) : 0;
      if (val <= (showOrigBar ? 0.004 : 0.008)) continue;

      // When Original is active or held, both sides render Original (filter bypassed);
      // in Denoised mode, incoming is Original (taller + noise floor) and outgoing is Denoised (smaller + flat silence).
      const barH = showOrigBar
        ? Math.max(1.8 * dpr, Math.min(maxAmp * 1.92, val * maxAmp * 1.85))
        : Math.max(1.5 * dpr, Math.min(maxAmp * 1.6, val * maxAmp * 1.18));
      const x = centerX + origDir * (signedSlots * step) - barW * 0.5;
      const col = showOrigBar ? cOrig : cRest;
      const alpha = isOrig ? origAlpha : (isIncomingOrig ? origAlpha : denoisedAlpha);

      ctx.fillStyle = `rgba(${col[0]}, ${col[1]}, ${col[2]}, ${alpha})`;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, midY - barH * 0.5, barW, barH, radius);
      else ctx.rect(x, midY - barH * 0.5, barW, barH);
      ctx.fill();
    }

    abLiveAmpSmooth += (liveAmp - abLiveAmpSmooth) * 0.28;

    // 2. Crisp Center Vertical Filter Line at exact 50% X
    const lineGrad = ctx.createLinearGradient(0, 26 * dpr, 0, h - 14 * dpr);
    lineGrad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.55)`);
    lineGrad.addColorStop(0.5, `rgba(${r}, ${g}, ${b}, 0.72)`);
    lineGrad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0.12)`);
    ctx.fillStyle = lineGrad;
    ctx.fillRect(Math.round(centerX - 0.75 * dpr), Math.round(28 * dpr), Math.max(1.5, Math.round(1.5 * dpr)), Math.round(h - 42 * dpr));

    // 3. Luminous Center Filter Dot at exact 50% X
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
  }
  renderComparePresets();
  updateCompareStatusUI();
  drawABOverview(true);
}

// ── Developer API Page (2026 Pro Workbench — Live Explorer + Split AI Menu) ──

function openCompareView() {
  renderCompare();
  startABVisualizer();
}

// Lazy-loaded Developer API Workbench module
function getApiReciter(slugOrId) {
  if (!state.catalog || !state.catalog.reciters?.length) return null;
  return state.catalog.reciters.find((r) => (r.slug || r.id) === slugOrId || r.id === slugOrId) || state.catalog.reciters[0];
}

function getApiReciterTimingInfo(rec) {
  const avail = Array.isArray(rec?.timing_available_surahs) ? rec.timing_available_surahs : [];
  const hasTiming = avail.length > 0;
  const provider = !hasTiming ? null : (rec.timing_provider || "custom");
  return { hasTiming, provider };
}

function buildApiAiPrompt(scope) {
  const base = CANONICAL_API_BASE;
  const totalRecs = state.catalog?.reciters?.length || 0;
  const ver = state.catalog?.version || "";
  const top = `# Listen2Quran Open API
Primary Role: Clean, denoised 48 kHz Quran audio & reciter catalog (text & timing sync are optional).
Base URL: ${base}
Auth & CORS: Free, keyless, 100% static CDN + edge redirects, Access-Control-Allow-Origin: *, HTTP 206 byte-range seeking.
Docs: ${base}/docs.html · OpenAPI 3.1: ${base}/openapi.json · Full guide: ${base}/llms-full.txt

## Important Rules (100% Static CDN — Do Not Assume Dynamic Query Params)
- Always use ${base} as the permanent API base URL.
- No query params (?lang=, ?q=, ?country=, ?ayah=) exist on static .json files: fetch GET /api/v1/catalog.json once (~5 KB Brotli), cache locally, and filter/search in memory using name_en, name_ar, country_en, country_ar, rewayah, rewayah_ar.
- Poll GET /api/v1/health.json on startup; re-fetch /api/v1/catalog.json only when \`version\` changes (currently ${ver}), and invalidate cached /timing/* files when \`timings_bundle_hash\` changes.
- Always pass 3-digit zero-padded surah numbers (001–114) on /audio/* and /timing/* (e.g. /audio/yasser-al-dosari/001 and /timing/yasser-al-dosari/001, NOT /1). /api/v1/text/{surah}.json uses unpadded 1–114.
- /timing/* serves static JSON directly from the edge CDN (HTTP 200, Brotli, CORS *, zero redirects). /audio/* returns HTTP 302 redirects to the audio CDN. Missing files return standard HTTP 404: check \`reciter.stream_available_surahs\`, \`reciter.available_surahs\`, and \`reciter.timing_available_surahs\` locally first.

## Production Best Practices (Performance & Scale)
- Always call permanent ${base}/audio/* and ${base}/timing/* URLs — never hardcode resolved redirect destinations so apps stay future-proof across CDN upgrades.
- Stream audio directly from end-user devices (browser/mobile player) instead of proxying audio through a backend server for native HTTP 206 seeking and lowest latency.
- Cache /api/v1/text/{1..114}.json permanently and cache /timing/{slug}/{001} locally (invalidating when health.json \`timings_bundle_hash\` changes).
- Default to fast-start .m4a (/audio/{slug}/{001}); offer lossless .flac (/audio/flac/{slug}/{001}) as an explicit opt-in.
- Use reciter.download_all_zip_url for full-reciter archives; cap concurrent per-surah downloads to 1-2 with HTTP 429 (Retry-After) exponential backoff, and commit seek() on slider release.`;

  const audio = `
## Core Audio & Catalog Endpoints (${totalRecs} reciters)
- GET /api/v1/catalog.json — Single bootstrap payload (all reciters, url_templates, and 114 suwar).
- GET /api/v1/reciters/{slug}.json — Full reciter profile and \`audio_files[]\` manifest.
- GET /api/v1/suwar.json — All 114 surahs (number, name_ar, name_en, ayahs).
- GET /api/v1/health.json — Current catalog \`version\`, \`updated\`, \`total_reciters\`, \`total_surahs\`, and \`timings_bundle_hash\`.
- GET|HEAD /audio/{slug}/{001} — HTTP 302 redirect to fast-start .m4a (HTTP 206 seeking).
- GET|HEAD /audio/flac/{slug}/{001} — HTTP 302 redirect to lossless 48 kHz .flac master.
- GET|HEAD /audio/download/{slug}/{001} — HTTP 302 redirect to .m4a attachment download.`;

  const timing = `
## Optional Text & Unified Timing Sync (One Schema)
- GET /api/v1/text/{surah}.json — Pre-static Uthmani Quran text (unpadded 1–114; \`data.ayahs[] = [ayah, [[word_idx, uthmani, clean, global_id], ...]]\`).
- GET /timing/{slug}/{001} — Unified word & letter timing JSON (3-digit padded 001–114; attributed to MP3Quran & Quran.com):
  - Compact schema (10 ms integer ticks, 100 ticks = 1 s): \`{ "surahs": [{ "s": 1, "a": [[ayah, ayahStartTick, [[w, offsetTick, durationTick, [charDelta, gapTick, durationTick, ...]?], ...]], ...] }] }\`
  - Legacy fallback (if \`words\` key is present): \`{ "surah": 1, "provider": "...", "words": [[ayah, word_idx, start_ms, end_ms, occ]], "letters"?: [[ayah, word_idx, letter_idx, start_ms, end_ms, occ]] }\``;

  const types = `
## Exact JSON Field Names (Do Not Guess Other Names)
- Catalog: \`{ version, updated, total_reciters, total_surahs, url_templates, reciters[], suwar[] }\`
- Reciter: \`{ slug, name_en, name_ar, country_en, country_ar, rewayah, rewayah_ar, style, recommended, surah_total, available_surahs[], stream_available_surahs[], stream_format, has_timing, timing_provider, timing_available_surahs[], download_all_zip_url }\`
- Surah: \`{ number, name_ar, name_en, ayahs }\`
- Text (/api/v1/text/{1..114}.json): \`{ data: { surah, edition, ayahs: [[ayah_num, [[word_idx, uthmani, clean, global_id], ...]]] } }\`
- Timing (/timing/{slug}/{001..114}): \`{ surahs: [{ s, a: [[ayah, startTick, [[w, offsetTick, durationTick, flatLetters?]]]] }] }\` (10 ms ticks; or legacy \`{ surah, provider, words, letters? }\`)
- Note: \`/timing/*\` returns direct HTTP 200 static JSON (no redirect). \`/audio/*\` returns HTTP 302 redirects (followed automatically by fetch/just_audio/Dio/requests; use \`curl -L\`).`;

  if (scope === "audio") return `${top}\n${audio}\n${types}`;
  if (scope === "timing") return `${top}\n${timing}\n${types}`;
  return `${top}\n${audio}\n${timing}\n${types}`;
}

function apiHighlightJson(obj) {
  const str = JSON.stringify(obj, null, 2).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return str.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g, (m) => {
    if (/^"/.test(m)) return /:$/.test(m) ? `<span class="api-jk">${m}</span>` : `<span class="api-js">${m}</span>`;
    if (/true|false|null/.test(m)) return `<span class="api-jb">${m}</span>`;
    return `<span class="api-jn">${m}</span>`;
  });
}

function getApiEndpoints() {
  const base = CANONICAL_API_BASE;
  return [
    {
      id: "catalog", group: "core", method: "GET", badge: "",
      pathHtml: "/api/v1/catalog.json",
      title: "Catalog",
      note: "Primary bootstrap: all reciters, audio URLs & 114 suwar (~5 KB Brotli).",
      desc: "Fetch once on app startup and cache locally for 0 ms navigation. Poll /api/v1/health.json to check for catalog updates.",
      params: [],
      buildUrl: () => `${base}/api/v1/catalog.json`,
      sample: (p, rec) => {
        const ti = getApiReciterTimingInfo(rec);
        return {
          version: state.catalog.version || "",
          updated: state.catalog.updated,
          base_url: base,
          url_templates: { audio: `${base}/audio/{slug}/{surah_padded}`, master_audio: `${base}/audio/flac/{slug}/{surah_padded}`, download: `${base}/audio/download/{slug}/{surah_padded}`, timing: `${base}/timing/{slug}/{surah_padded}`, text: `${base}/api/v1/text/{surah}.json` },
          reciters: [{ slug: rec.slug || rec.id, name_en: rec.name_en, name_ar: rec.name_ar, surah_total: getAvailableSurahs(rec).length, stream_format: "m4a", has_timing: ti.hasTiming, timing_provider: ti.provider }],
          suwar: SURAHS.slice(0, 2).map(([number, name_ar, name_en, ayahs]) => ({ number, name_ar, name_en, ayahs })),
        };
      },
    },
    {
      id: "audio", group: "core", method: "AUDIO", badge: "is-audio",
      pathHtml: "/audio/<em>{slug}</em>/<em>{001}</em>",
      title: "Audio Stream",
      note: "Direct CDN HTTP 302 redirect to fast-start M4A (or /audio/flac/ and /audio/download/).",
      desc: "Pass directly to HTML5 <audio>, Flutter just_audio, ExoPlayer, or AVPlayer. Always use 3-digit padded surah numbers (001–114).",
      params: ["reciter", "surah", "format"],
      buildUrl: (p) => {
        const pad = padSurah(p.surah);
        if (p.format === "flac") return `${base}/audio/flac/${p.reciter}/${pad}`;
        if (p.format === "download") return `${base}/audio/download/${p.reciter}/${pad}`;
        return `${base}/audio/${p.reciter}/${pad}`;
      },
      sample: (p) => ({
        status: "302 Found",
        location: `${SOURCE_DATASET_URL}/resolve/main/Restored-Audios/${p.reciter}/${p.format === "flac" ? `${padSurah(p.surah)}.flac` : `m4a/${padSurah(p.surah)}.m4a`}`,
        headers: { "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" },
      }),
    },
    {
      id: "text", group: "core", method: "TEXT", badge: "is-timing",
      pathHtml: "/api/v1/text/<em>{surah}</em>.json",
      title: "Surah Text (Optional)",
      note: "Static Uthmani Quran text aligned 1-to-1 with timing indices.",
      desc: "Optional static Uthmani surah text (1–114) served directly from Cloudflare's CDN for 24h+ edge caching.",
      params: ["surah"],
      schema: () => `data.ayahs[] = [ayah_num, [[word_idx, uthmani, clean, global_id], ...]]`,
      buildUrl: (p) => `${base}/api/v1/text/${p.surah}.json`,
      sample: (p) => ({
        data: { surah: Number(p.surah), edition: "hafs", ayahs: [[1, [[1, "بِسْمِ", "بسم", 1], [2, "ٱللَّهِ", "الله", 2], [3, "ٱلرَّحْمَٰنِ", "الرحمن", 3], [4, "ٱلرَّحِيمِ", "الرحيم", 4]]]] },
      }),
    },
    {
      id: "timing", group: "core", method: "TIMING", badge: "is-timing",
      pathHtml: "/timing/<em>{slug}</em>/<em>{001}</em>",
      title: "Unified Timing (Optional)",
      note: "Direct static CDN JSON (HTTP 200, Brotli-compressed) with normalized word & letter timing.",
      desc: "One unified timing endpoint and schema for every timed reciter (3-digit padded 001–114; data attributed to MP3Quran & Quran.com).",
      params: ["reciter", "surah"],
      schema: (rec) => {
        const ti = getApiReciterTimingInfo(rec);
        if (!ti.hasTiming) return `reciter.has_timing === false (no timing available)`;
        return `{ surahs: [{ s, a: [[ayah, startTick, [[w, offsetTick, durationTick, [charDelta, gapTick, durTick, ...]?]]]] }] } (10 ms ticks; legacy { words, letters? } also supported)`;
      },
      buildUrl: (p) => `${base}/timing/${p.reciter}/${padSurah(p.surah)}`,
      sample: (p, rec) => {
        const ti = getApiReciterTimingInfo(rec);
        if (!ti.hasTiming) return { has_timing: false, timing_available_surahs: [] };
        const out = { surah: Number(p.surah), provider: ti.provider, words: [[1, 1, 120, 940, 1], [1, 2, 940, 2110, 1]] };
        if (ti.provider !== "quran_com_v4") out.letters = [[1, 1, 1, 120, 380, 1], [1, 1, 2, 380, 660, 1]];
        return out;
      },
    },
    {
      id: "reciter", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/reciters/<em>{slug}</em>.json",
      title: "Reciter Details",
      note: "Pre-static reciter metadata + audio_files[] manifest.",
      desc: "Look up any reciter by slug to retrieve their complete per-surah audio & download manifest.",
      params: ["reciter"],
      buildUrl: (p) => `${base}/api/v1/reciters/${p.reciter}.json`,
      sample: (p, rec) => {
        const slug = rec.slug || rec.id;
        const avail = getAvailableSurahs(rec);
        return {
          slug, name_en: rec.name_en, name_ar: rec.name_ar, server: `${base}/audio/${slug}/`, surah_total: avail.length,
          audio_files: avail.slice(0, 2).map((n) => ({ surah: n, url: `${base}/audio/${slug}/${padSurah(n)}`, master_url: `${base}/audio/flac/${slug}/${padSurah(n)}`, download_url: `${base}/audio/download/${slug}/${padSurah(n)}`, timing_url: (Array.isArray(rec.timing_available_surahs) && rec.timing_available_surahs.includes(n)) ? `${base}/timing/${slug}/${padSurah(n)}` : null })),
        };
      },
    },
    {
      id: "suwar", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/suwar.json",
      title: "Suwar List",
      note: "All 114 surahs with Arabic/English names & ayah counts.",
      desc: "Pre-static list of all 114 Quran chapters (also embedded inside /api/v1/catalog.json).",
      params: [],
      buildUrl: () => `${base}/api/v1/suwar.json`,
      sample: () => ({
        suwar: SURAHS.slice(0, 3).map(([number, name_ar, name_en, ayahs]) => ({ number, name_ar, name_en, ayahs })),
      }),
    },
    {
      id: "health", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/health.json",
      title: "Health",
      note: "Lightweight version check for local cache invalidation.",
      desc: "Pre-static catalog version, updated date, and reciter/surah totals.",
      params: [],
      buildUrl: () => `${base}/api/v1/health.json`,
      sample: () => ({
        status: "ok", base_url: base, version: state.catalog.version || "", updated: state.catalog.updated,
        total_reciters: state.catalog.reciters.length,
        total_surahs: state.catalog.reciters.reduce((sum, r) => sum + getAvailableSurahs(r).length, 0),
      }),
    },
  ];
}

function buildApiCodeSnippet(ep, url, lang) {
  if (ep.id === "audio") {
    if (lang === "curl") return `curl -L -o surah.m4a "${url}"`;
    if (lang === "js") return `const audio = new Audio("${url}");\naudio.play();`;
    if (lang === "dart") return `// Flutter just_audio follows HTTP 302 & supports HTTP 206 seeking\nawait audioPlayer.setUrl("${url}");\nawait audioPlayer.play();`;
    return `import requests\nr = requests.get("${url}", stream=True)\nr.raise_for_status()\nopen("surah.m4a", "wb").write(r.content)`;
  }
  if (lang === "curl") return `curl -s "${url}" | jq .`;
  if (lang === "js") return `const res = await fetch("${url}");\nif (!res.ok) throw new Error(\`HTTP \${res.status}\`);\nconst data = await res.json();`;
  if (lang === "dart") return `final res = await http.get(Uri.parse("${url}"));\nif (res.statusCode == 200) {\n  final data = jsonDecode(res.body);\n}`;
  return `import requests\ndata = requests.get("${url}", timeout=15).json()`;
}

function renderApiReciterSelect() {
  if (!state.catalog?.reciters?.length) return;
  if (!state.apiParams.reciter) {
    const first = state.catalog.reciters[0];
    state.apiParams.reciter = first.slug || first.id;
    try {
      const qs = new URLSearchParams(location.search);
      const ep = qs.get("ep");
      if (ep) state.apiEndpoint = ep;
      if (qs.get("view") === "api" || ep) {
        setTimeout(() => { if (state.view !== "api") showView("api", { fromPopState: true }); }, 0);
      }
    } catch (_) {}
  }
}

function renderApiParams(ep) {
  const tbl = $("apiParamTable");
  if (!tbl) return;
  if (!ep.params.length) { tbl.innerHTML = ""; tbl.classList.add("is-empty"); return; }
  tbl.classList.remove("is-empty");
  const isAr = state.lang === "ar";
  const rows = [];
  if (ep.params.includes("reciter")) {
    const opts = state.catalog.reciters.map((r) => {
      const sl = r.slug || r.id;
      const ti = getApiReciterTimingInfo(r);
      return `<option value="${sl}" ${sl === state.apiParams.reciter ? "selected" : ""}>${isAr ? r.name_ar : r.name_en}${ti.hasTiming ? "" : " (no timing)"}</option>`;
    }).join("");
    rows.push(`<div class="api-param-row"><div class="api-param-info"><span class="api-param-name">slug</span><span class="api-param-type">path · string</span><span class="api-param-req">required</span></div><select id="apiPRec" class="api-param-select">${opts}</select></div>`);
  }
  if (ep.params.includes("surah")) {
    rows.push(`<div class="api-param-row"><div class="api-param-info"><span class="api-param-name">surah</span><span class="api-param-type">path · 1–114</span><span class="api-param-req">required</span></div><input id="apiPSurah" class="api-param-input" type="number" min="1" max="114" value="${state.apiParams.surah}" /></div>`);
  }
  if (ep.params.includes("format")) {
    rows.push(`<div class="api-param-row"><div class="api-param-info"><span class="api-param-name">mode</span><span class="api-param-type">stream / master</span></div><div class="api-seg-mini">${[["m4a", "m4a"], ["flac", "/flac/"], ["download", "/download/"]].map(([k, lbl]) => `<button type="button" data-api-pfmt="${k}" class="${state.apiParams.format === k ? "is-active" : ""}">${lbl}</button>`).join("")}</div></div>`);
  }
  tbl.innerHTML = rows.join("");

  $("apiPRec")?.addEventListener("change", (e) => { state.apiParams.reciter = e.target.value; renderApi(true); });
  $("apiPSurah")?.addEventListener("input", (e) => { state.apiParams.surah = Math.max(1, Math.min(114, parseInt(e.target.value || "1", 10) || 1)); renderApi(true); });
  tbl.querySelectorAll("[data-api-pfmt]").forEach((b) => b.addEventListener("click", () => { state.apiParams.format = b.dataset.apiPfmt; renderApi(); }));
}

function renderApi(keepParams = false) {
  if (!state.catalog?.reciters?.length) return;
  renderApiReciterSelect();
  if ($("apiBaseUrl")) $("apiBaseUrl").textContent = CANONICAL_API_BASE;

  const endpoints = getApiEndpoints();
  const ep = endpoints.find((e) => e.id === state.apiEndpoint) || endpoints[0];
  state.apiEndpoint = ep.id;
  const rec = getApiReciter(state.apiParams.reciter);
  const url = ep.buildUrl(state.apiParams);

  const coreEl = $("apiCoreEpList");
  if (coreEl && !coreEl.childElementCount) {
    const renderGrp = (grp) => endpoints.filter((e) => e.group === grp).map((item) => `
      <button type="button" class="api-ep-row" data-api-ep="${item.id}">
        <span class="api-ep-badge ${item.badge}">${item.method}</span>
        <div class="api-ep-body">
          <code class="api-ep-path">${item.pathHtml}</code>
          <div class="api-ep-note">${item.note}</div>
        </div>
      </button>
    `).join("");
    const coreEps = endpoints.filter((e) => e.group === "core");
    const refEps = endpoints.filter((e) => e.group === "ref");
    if ($("apiCoreCount")) $("apiCoreCount").textContent = String(coreEps.length);
    if ($("apiRefCount")) $("apiRefCount").textContent = String(refEps.length);
    coreEl.innerHTML = renderGrp("core");
    if ($("apiRefEpList")) $("apiRefEpList").innerHTML = renderGrp("ref");
    if ($("apiMobileRail")) {
      const shortName = {
        catalog: "/catalog", audio: "/audio", timing: "/timing", text: "/text",
        reciter: "/reciters/{slug}", suwar: "/suwar", health: "/health"
      };
      $("apiMobileRail").innerHTML = endpoints.map((item) => `
        <button type="button" class="api-rail-chip ${item.badge}" dir="ltr" data-api-ep="${item.id}" role="tab" aria-selected="false">
          <span class="api-rail-dot" aria-hidden="true"></span>
          <span>${shortName[item.id] || item.id}</span>
        </button>
      `).join("");
    }
  }
  document.querySelectorAll("[data-api-ep]").forEach((btn) => {
    const active = btn.dataset.apiEp === ep.id;
    btn.classList.toggle("is-active", active);
    if (btn.hasAttribute("aria-selected")) btn.setAttribute("aria-selected", active ? "true" : "false");
  });

  if ($("apiInspTitle")) $("apiInspTitle").textContent = ep.title;
  if ($("apiInspDesc")) $("apiInspDesc").textContent = ep.desc;
  if ($("apiInspMethod")) {
    $("apiInspMethod").textContent = ep.method;
    $("apiInspMethod").className = `api-ep-badge ${ep.badge}`;
  }
  if ($("apiInspUrl")) $("apiInspUrl").textContent = url;
  if ($("apiSendBtn")) $("apiSendBtn").style.display = ep.id === "audio" ? "none" : "";

  if (!keepParams) renderApiParams(ep);

  const sb = $("apiSchemaBar");
  if (sb) {
    if (ep.schema) { sb.innerHTML = `<strong>Schema:</strong> <code>${ep.schema(rec)}</code>`; sb.classList.add("is-show"); }
    else sb.classList.remove("is-show");
  }

  const ab = $("apiAudioBox");
  const aud = $("apiLiveAudio");
  if (ab && aud) {
    if (ep.id === "audio") {
      ab.classList.add("is-show");
      if ($("apiAudioOpen")) $("apiAudioOpen").href = url;
      if (aud.src !== url) aud.src = url;
    } else {
      ab.classList.remove("is-show");
      try { aud.pause(); if (aud.getAttribute("src")) { aud.removeAttribute("src"); aud.load(); } } catch (_) {}
    }
  }

  const pre = $("apiConsolePre");
  const pill = $("apiStatPill");
  if ($("apiRespModeToggle")) $("apiRespModeToggle").style.display = state.apiConsoleTab === "response" ? "inline-flex" : "none";
  if (!pre || !pill) return;

  if (state.apiConsoleTab === "response") {
    const cached = state.apiLiveCache[url];
    if (cached) {
      pill.textContent = `${cached.status} · ${cached.ms} ms · ${cached.size}`;
      pill.className = `api-stat-pill ${cached.ok ? "is-ok" : "is-err"}`;
      const payload = state.apiRespMode === "headers" ? cached.headers : cached.data;
      pre.innerHTML = apiHighlightJson(payload);
      pre.dataset.raw = JSON.stringify(payload, null, 2);
    } else {
      const sample = ep.sample(state.apiParams, rec);
      const sampleHeaders = { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": "public, max-age=600" };
      const payload = state.apiRespMode === "headers" ? sampleHeaders : sample;
      const is404 = sample && sample.error;
      pill.textContent = is404 ? "404 Example" : "Example";
      pill.className = `api-stat-pill ${is404 ? "is-err" : ""}`;
      pre.innerHTML = apiHighlightJson(payload);
      pre.dataset.raw = JSON.stringify(payload, null, 2);
    }
  } else {
    const code = buildApiCodeSnippet(ep, url, state.apiConsoleTab);
    pill.textContent = state.apiConsoleTab.toUpperCase();
    pill.className = "api-stat-pill";
    pre.textContent = code;
    pre.dataset.raw = code;
  }
}

async function runApiLiveRequest() {
  const endpoints = getApiEndpoints();
  const ep = endpoints.find((e) => e.id === state.apiEndpoint);
  if (!ep || ep.id === "audio") return;
  const url = ep.buildUrl(state.apiParams);
  const btn = $("apiSendBtn");
  if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }
  state.apiConsoleTab = "response";
  document.querySelectorAll(".api-c-tab").forEach((t) => t.classList.toggle("is-active", t.dataset.ctab === "response"));

  const t0 = performance.now();
  try {
    const res = await fetch(url);
    const ms = Math.round(performance.now() - t0);
    const rawText = await res.text();
    const kb = (new Blob([rawText]).size / 1024).toFixed(1) + " KB";
    let data;
    try { data = JSON.parse(rawText); } catch (_) { data = { status: res.status, error: res.statusText || "Non-JSON response" }; }
    if (data?.words?.length > 10 || data?.letters?.length > 10) {
      data = {
        ...data,
        ...(data.words?.length > 10 ? { words: [...data.words.slice(0, 6), `... (${data.words.length} words)`] } : {}),
        ...(data.letters?.length > 10 ? { letters: [...data.letters.slice(0, 6), `... (${data.letters.length} letters)`] } : {}),
      };
    } else if (data?.data?.ayahs?.length > 4) {
      data = { ...data, data: { ...data.data, ayahs: [...data.data.ayahs.slice(0, 3), `... (${data.data.ayahs.length} ayahs)`] } };
    } else if (data?.suwar?.length > 8) {
      data = { ...data, suwar: [...data.suwar.slice(0, 4), `... (${data.suwar.length} suwar)`] };
    } else if (data?.reciters?.length > 5 && ep.id === "catalog") {
      data = { ...data, reciters: [...data.reciters.slice(0, 3), `... (${data.reciters.length} reciters)`] };
    }
    const headers = {};
    for (const [k, v] of res.headers.entries()) headers[k] = v;
    state.apiLiveCache[url] = { ok: res.ok, status: `${res.status}${res.ok ? " OK" : ""}`, ms, size: kb, data, headers };
    renderApi(true);
    showToast(`HTTP ${res.status} · ${ms} ms · ${kb}`);
  } catch (_) {
    if ($("apiStatPill")) { $("apiStatPill").textContent = "Network Error"; $("apiStatPill").className = "api-stat-pill is-err"; }
    showToast("Could not reach live API");
  } finally {
    if (btn) { btn.disabled = false; btn.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>Send</span>'; }
  }
}

// ── Event Wiring & Pro Audio Micro-Interactions ──────────────────────────

// ── Modern Custom Dropdown Engine (Replaces OS <select> popups) ──────────

function openApiView() {
  renderApi();
}
function ensureApiModule() { return Promise.resolve(); }
const SVG_CHEV = '<svg class="l2q-dd-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const SVG_CHECK = '<svg class="l2q-dd-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
const customSelects = new Map();

function closeAllDropdowns(exceptWrap = null) {
  customSelects.forEach(({ wrap, trigger }) => {
    if (wrap !== exceptWrap) {
      wrap.classList.remove("is-open", "is-auto-dropup");
      trigger.setAttribute("aria-expanded", "false");
    }
  });
}

function syncCustomSelect(sel) {
  if (!sel) return;
  const inst = customSelects.get(sel);
  if (!inst) return;
  const { wrap, trigger, labelEl, listEl, searchWrap, searchInput } = inst;
  wrap.style.display = sel.style.display === "none" ? "none" : "";
  const opts = Array.from(sel.options);
  const selectedOpt = opts.find((o) => o.value === sel.value) || opts[0];
  labelEl.textContent = selectedOpt ? selectedOpt.textContent : "";

  const searchable = opts.length > 10;
  searchWrap.style.display = searchable ? "block" : "none";
  searchInput.placeholder = state.lang === "ar" ? "ابحث..." : "Search...";

  const renderOpts = (q = "") => {
    const nq = normalizeAr(q);
    listEl.innerHTML = "";
    const matched = opts.filter((o) => !nq || normalizeAr(o.textContent).includes(nq));
    if (!matched.length) {
      const empty = document.createElement("div");
      empty.className = "l2q-dd-empty";
      empty.textContent = t("noResults");
      listEl.appendChild(empty);
      return;
    }
    matched.forEach((o) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "l2q-dd-opt" + (o.value === sel.value ? " is-selected" : "");
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", o.value === sel.value ? "true" : "false");
      btn.innerHTML = `<span>${escapeHtml(o.textContent)}</span>${SVG_CHECK}`;
      btn.addEventListener("click", () => {
        if (sel.value !== o.value) {
          sel.value = o.value;
          sel.dispatchEvent(new Event("change", { bubbles: true }));
        }
        labelEl.textContent = o.textContent;
        closeAllDropdowns();
        trigger.focus();
      });
      listEl.appendChild(btn);
    });
  };
  inst.renderOpts = renderOpts;
  renderOpts("");
}

function enhanceSelect(sel, opts = {}) {
  if (!sel || customSelects.has(sel)) return;
  const wrap = document.createElement("div");
  wrap.className = "l2q-dd" + (opts.compact ? " is-compact" : "") + (opts.dropup ? " is-dropup" : "");

  const trigger = document.createElement("button");
  trigger.type = "button";
  trigger.className = "l2q-dd-trigger";
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  if (sel.getAttribute("aria-label")) trigger.setAttribute("aria-label", sel.getAttribute("aria-label"));
  trigger.innerHTML = `<span class="l2q-dd-label"></span>${SVG_CHEV}`;

  const menu = document.createElement("div");
  menu.className = "l2q-dd-menu";
  menu.setAttribute("role", "listbox");

  const searchWrap = document.createElement("div");
  searchWrap.className = "l2q-dd-search-wrap";
  const searchInput = document.createElement("input");
  searchInput.type = "search";
  searchInput.className = "l2q-dd-search";
  searchWrap.appendChild(searchInput);

  const listEl = document.createElement("div");
  listEl.className = "l2q-dd-list";

  menu.appendChild(searchWrap);
  menu.appendChild(listEl);

  sel.parentNode.insertBefore(wrap, sel);
  wrap.appendChild(sel);
  wrap.appendChild(trigger);
  wrap.appendChild(menu);
  sel.classList.add("l2q-native-select");
  sel.tabIndex = -1;

  const inst = {
    wrap,
    trigger,
    labelEl: trigger.querySelector(".l2q-dd-label"),
    menu,
    listEl,
    searchWrap,
    searchInput,
    renderOpts: () => {},
  };
  customSelects.set(sel, inst);

  let focusedIdx = -1;
  const setFocused = (nextIdx) => {
    const items = Array.from(listEl.querySelectorAll(".l2q-dd-opt"));
    if (!items.length) { focusedIdx = -1; return; }
    focusedIdx = Math.max(0, Math.min(items.length - 1, nextIdx));
    items.forEach((el, idx) => el.classList.toggle("is-focused", idx === focusedIdx));
    items[focusedIdx]?.scrollIntoView({ block: "nearest" });
  };

  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    const opening = !wrap.classList.contains("is-open");
    closeAllDropdowns(opening ? wrap : null);
    if (opening && !opts.dropup) {
      const rect = trigger.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      wrap.classList.toggle("is-auto-dropup", spaceBelow < 300 && rect.top > 300);
    } else if (!opening) {
      wrap.classList.remove("is-auto-dropup");
    }
    wrap.classList.toggle("is-open", opening);
    trigger.setAttribute("aria-expanded", opening ? "true" : "false");
    if (opening) {
      searchInput.value = "";
      inst.renderOpts("");
      const items = Array.from(listEl.querySelectorAll(".l2q-dd-opt"));
      focusedIdx = items.findIndex((el) => el.classList.contains("is-selected"));
      if (focusedIdx >= 0) items[focusedIdx].classList.add("is-focused");
      if (searchWrap.style.display !== "none") setTimeout(() => searchInput.focus(), 20);
      setTimeout(() => listEl.querySelector(".is-selected")?.scrollIntoView({ block: "center" }), 15);
    }
  });
  searchInput.addEventListener("input", () => {
    inst.renderOpts(searchInput.value);
    focusedIdx = -1;
  });
  searchInput.addEventListener("click", (e) => e.stopPropagation());
  wrap.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeAllDropdowns();
      trigger.focus();
      return;
    }
    if (!wrap.classList.contains("is-open")) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        trigger.click();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocused(focusedIdx < 0 ? 0 : focusedIdx + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocused(focusedIdx <= 0 ? 0 : focusedIdx - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      setFocused(0);
    } else if (e.key === "End") {
      e.preventDefault();
      const items = listEl.querySelectorAll(".l2q-dd-opt");
      setFocused(items.length - 1);
    } else if (e.key === "Enter" && focusedIdx >= 0) {
      e.preventDefault();
      const items = listEl.querySelectorAll(".l2q-dd-opt");
      items[focusedIdx]?.click();
    }
  });
  sel.addEventListener("change", () => syncCustomSelect(sel));
  syncCustomSelect(sel);
}

function initCustomSelects() {
  enhanceSelect($("compareReciterSel"));
  enhanceSelect($("compareSurahSel"));
  document.addEventListener("click", () => closeAllDropdowns());
}


// ── Exact 1-to-1 Port of Flutter TimingSystem + QuranTimelineBar ─────────
const QuranTiming = (() => {
  const memCache = new Map();
  const inFlight = new Map();
  const textCache = new Map();
  const ARABIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

  function toArabicDigits(n) {
    return String(n).replace(/[0-9]/g, (d) => ARABIC_DIGITS[d.charCodeAt(0) - 48]);
  }
  function normalizeForUthmanicFont(input) {
    if (!input) return "";
    return String(input).replace(/ࣰ/g, "ً").replace(/ࣱ/g, "ٌ").replace(/ࣲ/g, "ٍ");
  }
  function packWordOccKey(ayah, wordPos, occ) { return `${ayah}:${wordPos}:${occ}`; }
  function packWordKey(ayah, wordPos) { return `${ayah}:${wordPos}`; }

  function parseMp3QuranAyahs(rawAyahs) {
    const textMap = new Map();
    if (!Array.isArray(rawAyahs)) return textMap;
    for (const rawAyah of rawAyahs) {
      if (!Array.isArray(rawAyah) || rawAyah.length < 2 || !Array.isArray(rawAyah[1])) continue;
      const ayahNum = Number(rawAyah[0]) | 0;
      if (ayahNum <= 0) continue;
      const wordsForAyah = new Map();
      for (const rawWord of rawAyah[1]) {
        if (Array.isArray(rawWord) && rawWord.length >= 2 && rawWord[0] != null && rawWord[1] != null) {
          const pos = Number(rawWord[0]) | 0;
          const txt = normalizeForUthmanicFont(rawWord[1]);
          if (pos > 0 && txt) wordsForAyah.set(pos, txt);
        }
      }
      if (wordsForAyah.size > 0) textMap.set(ayahNum, wordsForAyah);
    }
    return textMap;
  }

  function buildCanonicalSurahData(surahNumber, textMap, flat, ayahBounds, flatLetters = []) {
    flat.sort((a, b) => (a.startMs - b.startMs) || (a.endMs - b.endMs));
    const firstTiming = new Map();
    for (const tw of flat) {
      let byPos = firstTiming.get(tw.ayah);
      if (!byPos) { byPos = new Map(); firstTiming.set(tw.ayah, byPos); }
      if (!byPos.has(tw.position)) byPos.set(tw.position, tw);
    }
    const ayahNumbers = Array.from(textMap.keys()).sort((a, b) => a - b);
    const ayahs = [];
    let lastAyahEnd = 0;
    for (const ayahNum of ayahNumbers) {
      const rawWords = textMap.get(ayahNum);
      const positions = Array.from(rawWords.keys()).sort((a, b) => a - b);
      const bounds = ayahBounds.get(ayahNum);
      const ayahStart = bounds ? bounds[0] : lastAyahEnd;
      const ayahEnd = bounds ? bounds[1] : ayahStart;
      if (ayahEnd > lastAyahEnd) lastAyahEnd = ayahEnd;
      const canonicalWords = [];
      let lastKnownStart = ayahStart;
      for (const pos of positions) {
        const timed = firstTiming.get(ayahNum)?.get(pos);
        const startMs = timed ? timed.startMs : lastKnownStart;
        const endMs = timed ? timed.endMs : startMs;
        if (timed) lastKnownStart = timed.startMs;
        canonicalWords.push({ ayah: ayahNum, position: pos, text: rawWords.get(pos), startMs, endMs, occurrence: 1 });
      }
      ayahs.push({ ayahNumber: ayahNum, startMs: ayahStart, endMs: ayahEnd, words: canonicalWords });
    }
    const maxLetterPerOcc = new Map();
    const maxLetterPerWord = new Map();
    const wordLetterSpans = new Map();
    const wordLetterSpansFallback = new Map();
    for (const l of flatLetters) {
      const kOcc = packWordOccKey(l.ayah, l.wordPosition, l.occurrence);
      if (l.letterIndex > (maxLetterPerOcc.get(kOcc) || 0)) maxLetterPerOcc.set(kOcc, l.letterIndex);
      const sOcc = wordLetterSpans.get(kOcc);
      if (!sOcc) wordLetterSpans.set(kOcc, { minStartMs: l.startMs, maxEndMs: l.endMs });
      else {
        if (l.startMs < sOcc.minStartMs) sOcc.minStartMs = l.startMs;
        if (l.endMs > sOcc.maxEndMs) sOcc.maxEndMs = l.endMs;
      }
      const kWord = packWordKey(l.ayah, l.wordPosition);
      if (l.letterIndex > (maxLetterPerWord.get(kWord) || 0)) maxLetterPerWord.set(kWord, l.letterIndex);
      const sWord = wordLetterSpansFallback.get(kWord);
      if (!sWord) wordLetterSpansFallback.set(kWord, { minStartMs: l.startMs, maxEndMs: l.endMs });
      else {
        if (l.startMs < sWord.minStartMs) sWord.minStartMs = l.startMs;
        if (l.endMs > sWord.maxEndMs) sWord.maxEndMs = l.endMs;
      }
    }
    return { surahNumber, ayahs, flatWords: flat, flatLetters, maxLetterPerOcc, maxLetterPerWord, wordLetterSpans, wordLetterSpansFallback };
  }

  function parseMinimalTiming(surahNumber, timingJson, textMap) {
    const blocks = timingJson.surahs;
    if (!Array.isArray(blocks) || !blocks.length) return null;
    const block = blocks.find((b) => b && (b.s | 0) === (surahNumber | 0)) || blocks[0];
    if (!block || !Array.isArray(block.a)) return null;

    const flat = [];
    const flatLetters = [];
    const ayahBounds = new Map();
    const wordOccCounts = new Map();

    for (const rawAyah of block.a) {
      if (!Array.isArray(rawAyah) || rawAyah.length < 3 || !Array.isArray(rawAyah[2])) continue;
      const ayah = rawAyah[0] | 0;
      const ayahStartTick = rawAyah[1] | 0;
      const rawWords = rawAyah[2];

      // Ayah 15:7 has 8 words in JSON (لَّوْ + مَا) vs 7 words in QPC (لَّوۡمَا).
      const remapQpc15_7 = (surahNumber | 0) === 15
        && ayah === 7
        && (textMap.get(7)?.size || 0) === 7
        && rawWords.some((w) => Array.isArray(w) && (w[0] | 0) === 8);

      for (const wt of rawWords) {
        if (!Array.isArray(wt) || wt.length < 3) continue;
        const rawPos = wt[0] | 0;
        let pos = rawPos;
        let letterShift = 0;
        let mergeIntoPrevWord1 = false;
        if (remapQpc15_7) {
          if (rawPos === 2) {
            pos = 1;
            letterShift = 2;
            mergeIntoPrevWord1 = flat.length > 0 && flat[flat.length - 1].ayah === 7 && flat[flat.length - 1].position === 1;
          } else if (rawPos >= 3) {
            pos = rawPos - 1;
          }
        }
        const wordText = textMap.get(ayah)?.get(pos);
        if (!wordText) continue;
        const wordStartTick = ayahStartTick + (wt[1] | 0);
        const wordEndTick = wordStartTick + Math.max(1, wt[2] | 0);
        const startMs = wordStartTick * 10;
        const endMs = wordEndTick * 10;

        let occ;
        if (mergeIntoPrevWord1) {
          const prevW = flat[flat.length - 1];
          occ = prevW.occurrence;
          prevW.startMs = Math.min(prevW.startMs, startMs);
          prevW.endMs = Math.max(prevW.endMs, endMs);
        } else {
          const wKey = packWordKey(ayah, pos);
          occ = (wordOccCounts.get(wKey) || 0) + 1;
          wordOccCounts.set(wKey, occ);
          flat.push({ ayah, position: pos, text: wordText, startMs, endMs, occurrence: occ });
        }
        const prev = ayahBounds.get(ayah);
        if (!prev) ayahBounds.set(ayah, [startMs, endMs]);
        else ayahBounds.set(ayah, [Math.min(startMs, prev[0]), Math.max(endMs, prev[1])]);

        const flatL = wt[3];
        if (Array.isArray(flatL) && flatL.length >= 3) {
          let prevLetterIdx = 0;
          let prevEndTick = 0;
          for (let i = 0; i + 2 < flatL.length; i += 3) {
            const delta = flatL[i] | 0;
            const gapTick = flatL[i + 1] | 0;
            const lDur = Math.max(1, flatL[i + 2] | 0);
            const letterIdx0 = i === 0 ? delta : (prevLetterIdx + delta);
            if (letterIdx0 < 0) continue;
            const lStartTick = i === 0 ? (wordStartTick + gapTick) : (prevEndTick + gapTick);
            const lEndTick = lStartTick + lDur;
            prevLetterIdx = letterIdx0;
            prevEndTick = lEndTick;
            flatLetters.push({
              ayah,
              wordPosition: pos,
              letterIndex: letterIdx0 + letterShift + 1,
              startMs: lStartTick * 10,
              endMs: lEndTick * 10,
              occurrence: occ,
            });
          }
        }
      }
    }
    if (!flat.length) return null;
    if (flatLetters.length) {
      flatLetters.sort((a, b) => (a.startMs - b.startMs) || (a.endMs - b.endMs) || (a.letterIndex - b.letterIndex));
    }
    return buildCanonicalSurahData(surahNumber, textMap, flat, ayahBounds, flatLetters);
  }

  function parseUnifiedTiming(surahNumber, timingJson, textMap) {
    if (!timingJson || typeof timingJson !== "object" || textMap.size === 0) return null;
    if (Array.isArray(timingJson.surahs)) {
      return parseMinimalTiming(surahNumber, timingJson, textMap);
    }
    const flatLetters = [];
    if (Array.isArray(timingJson.letters)) {
      for (const item of timingJson.letters) {
        if (Array.isArray(item) && item.length >= 5) {
          const occ = (item.length >= 6 && typeof item[5] === "number") ? (item[5] | 0) : 1;
          flatLetters.push({ ayah: item[0] | 0, wordPosition: item[1] | 0, letterIndex: item[2] | 0, startMs: item[3] | 0, endMs: item[4] | 0, occurrence: occ });
        }
      }
      flatLetters.sort((a, b) => (a.startMs - b.startMs) || (a.endMs - b.endMs) || (a.letterIndex - b.letterIndex));
    }
    const flat = [];
    const ayahBounds = new Map();
    const wordOccCounts = new Map();
    if (Array.isArray(timingJson.words)) {
      for (const item of timingJson.words) {
        if (!Array.isArray(item) || item.length < 4) continue;
        const ayah = item[0] | 0, pos = item[1] | 0, startMs = item[2] | 0, endMs = item[3] | 0;
        const wordText = textMap.get(ayah)?.get(pos);
        if (!wordText) continue;
        const wKey = packWordKey(ayah, pos);
        const explicitOcc = (item.length >= 5 && typeof item[4] === "number") ? (item[4] | 0) : 0;
        const nextOcc = (wordOccCounts.get(wKey) || 0) + 1;
        const occ = explicitOcc > 1 ? explicitOcc : nextOcc;
        wordOccCounts.set(wKey, Math.max(nextOcc, occ));
        flat.push({ ayah, position: pos, text: wordText, startMs, endMs, occurrence: occ });
        const prev = ayahBounds.get(ayah);
        if (!prev) ayahBounds.set(ayah, [startMs, endMs]);
        else ayahBounds.set(ayah, [Math.min(startMs, prev[0]), Math.max(endMs, prev[1])]);
      }
    }
    if (!flat.length) return null;
    return buildCanonicalSurahData(surahNumber, textMap, flat, ayahBounds, flatLetters);
  }

  function findActiveWord(flatWords, positionMs) {
    if (!flatWords || !flatWords.length) return null;
    let lo = 0, hi = flatWords.length - 1, candidate = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (flatWords[mid].startMs <= positionMs) { candidate = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    if (candidate < 0) return null;
    const w = flatWords[candidate];
    if (positionMs < w.endMs) return w;
    for (let j = candidate - 1; j >= 0 && j >= candidate - 4; j--) {
      const prev = flatWords[j];
      if (prev.startMs <= positionMs && positionMs < prev.endMs) return prev;
    }
    return positionMs <= w.endMs + 400 ? w : null;
  }

  function findLastStartedWord(flatWords, positionMs) {
    if (!flatWords || !flatWords.length) return null;
    let lo = 0, hi = flatWords.length - 1, candidate = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (flatWords[mid].startMs <= positionMs) { candidate = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    return candidate >= 0 ? flatWords[candidate] : null;
  }

  function findActiveAyah(ayahs, positionMs) {
    if (!ayahs || !ayahs.length) return null;
    let lo = 0, hi = ayahs.length - 1, candidate = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (ayahs[mid].startMs <= positionMs) { candidate = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    return candidate >= 0 ? ayahs[candidate].ayahNumber : null;
  }

  function findActiveLetter(flatLetters, positionMs) {
    if (!flatLetters || !flatLetters.length) return null;
    let lo = 0, hi = flatLetters.length - 1, candidate = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (flatLetters[mid].startMs <= positionMs) { candidate = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    if (candidate < 0) return null;
    const l = flatLetters[candidate];
    return positionMs <= l.endMs + 180 ? l : null;
  }

  const STANDALONE_SMALL = new Set(["\u0670", "\u06E5", "\u06E6", "\u06E7", "\u06E8", "\u0654"]);
  const isLetterChar = (ch) => /\p{Lo}/u.test(ch) || STANDALONE_SMALL.has(ch);

  function letterOffsets(word, isQpc = true) {
    const out = [];
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      if (!isLetterChar(ch)) continue;
      if (isQpc && ch === "\u0654" && i > 0 && word[i - 1] === "\u064a") continue;
      out.push(i);
      if (isQpc && ch === "\u0623" && word[i + 1] === "\u0653") out.push(i);
      if (isQpc && word === "لِيَسُـُٔواْ" && ch === "س") out.push(i);
    }
    return out;
  }

  function findActiveLetterGroup(flatLetters, ayah, wordPosition, occurrence, positionMs) {
    if (!flatLetters || !flatLetters.length) return null;
    let lo = 0, hi = flatLetters.length - 1, candidate = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (flatLetters[mid].startMs <= positionMs) { candidate = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    if (candidate < 0) return null;
    const l = flatLetters[candidate];
    if (positionMs > l.endMs + 180 || l.ayah !== ayah || l.wordPosition !== wordPosition || l.occurrence !== occurrence) {
      return null;
    }
    let firstIndex = l.letterIndex;
    let lastIndex = l.letterIndex;
    for (let j = candidate - 1; j >= 0; j--) {
      const prev = flatLetters[j];
      if (prev.ayah !== ayah || prev.wordPosition !== wordPosition || prev.occurrence !== occurrence
        || prev.startMs !== l.startMs || prev.endMs !== l.endMs) {
        break;
      }
      if (prev.letterIndex < firstIndex) firstIndex = prev.letterIndex;
      if (prev.letterIndex > lastIndex) lastIndex = prev.letterIndex;
    }
    return { firstIndex, lastIndex, startMs: l.startMs, endMs: l.endMs };
  }

  function computeLetterProgress(data, w, posMs, letterBounds = null) {
    if (!data || !data.flatLetters.length || !w) return null;
    const total = data.maxLetterPerOcc.get(packWordOccKey(w.ayah, w.position, w.occurrence))
      || data.maxLetterPerWord.get(packWordKey(w.ayah, w.position))
      || 0;
    if (total <= 0) return null;
    const g = findActiveLetterGroup(data.flatLetters, w.ayah, w.position, w.occurrence, posMs);
    if (!g) return null;
    const span = g.endMs - g.startMs;
    const withinGroup = span > 15 ? Math.max(0, Math.min(1, (posMs - g.startMs) / span)) : 1.0;
    const firstIdx = Math.max(1, Math.min(total, g.firstIndex));
    const lastIdx = Math.max(firstIdx, Math.min(total, g.lastIndex));
    let startFrac, endFrac;
    if (Array.isArray(letterBounds) && letterBounds.length === total + 1) {
      startFrac = letterBounds[firstIdx - 1];
      endFrac = letterBounds[lastIdx];
    } else {
      startFrac = (firstIdx - 1) / total;
      endFrac = lastIdx / total;
    }
    return Math.max(0, Math.min(1, startFrac + (endFrac - startFrac) * withinGroup));
  }

  async function fetchJsonSafe(url) {
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      return await res.json();
    } catch (_) { return null; }
  }

  async function fetchSurahTextMap(surahNum) {
    if (textCache.has(surahNum)) return textCache.get(surahNum);
    const apiBase = isHostedEdgeOrigin() ? "" : CANONICAL_API_BASE;
    const json = await fetchJsonSafe(`${apiBase}/api/v1/text/${surahNum}.json`);
    const map = parseMp3QuranAyahs(json?.data?.ayahs);
    if (map.size > 0) {
      if (textCache.size >= 8) textCache.delete(textCache.keys().next().value);
      textCache.set(surahNum, map);
    }
    return map;
  }

  function hasReciterTiming(rec, surahNum = null) {
    if (!rec) return false;
    const avail = Array.isArray(rec.timing_available_surahs) ? rec.timing_available_surahs : [];
    if (avail.length === 0) return false;
    if (surahNum != null) {
      return avail.includes(surahNum | 0);
    }
    return true;
  }

  function fetchSurahTiming(rec, surahNum) {
    if (!hasReciterTiming(rec, surahNum) || !surahNum) return Promise.resolve(null);
    const slug = getReciterSlug(rec);
    const key = `${slug}:${surahNum}`;
    if (memCache.has(key)) return Promise.resolve(memCache.get(key));
    if (inFlight.has(key)) return inFlight.get(key);
    const apiBase = isHostedEdgeOrigin() ? "" : CANONICAL_API_BASE;
    const timingUrl = `${apiBase}/timing/${encodeURIComponent(slug)}/${padSurah(surahNum)}`;
    const promise = (async () => {
      const [timingJson, textMap] = await Promise.all([
        fetchJsonSafe(timingUrl),
        fetchSurahTextMap(surahNum),
      ]);
      if (!timingJson || textMap.size === 0) return null;
      const parsed = parseUnifiedTiming(surahNum, timingJson, textMap);
      if (parsed && parsed.ayahs.length > 0) {
        if (memCache.size >= 4) memCache.delete(memCache.keys().next().value);
        memCache.set(key, parsed);
        return parsed;
      }
      return null;
    })().finally(() => inFlight.delete(key));
    inFlight.set(key, promise);
    return promise;
  }

  return {
    toArabicDigits, normalizeForUthmanicFont, parseMp3QuranAyahs,
    parseUnifiedTiming, hasReciterTiming, findActiveWord, findLastStartedWord, findActiveAyah,
    findActiveLetter, findActiveLetterGroup, letterOffsets, computeLetterProgress, fetchSurahTiming,
  };
})();

const quranTimeline = (() => {
  const MAX_CACHED_AYAHS = 12;
  let measureCtx = null;
  let data = null;
  let trackKey = "";
  let loadToken = 0;
  let measuredWidth = 0;
  let measuredFontSize = 0;
  let ayahByNumber = new Map();
  let ayahChunkCache = new Map();
  let displayedAyah = 1;
  let displayedChunkIdx = 0;
  let lastAyah = null;
  let lastWordPos = null;
  let lastWordOcc = null;
  let activeWordPos = null;
  let targetProgress = null;
  let smoothProgress = 0;
  let lastPaintedProgress = -1;
  let cachedWord = null;
  let cachedLetterGroup = null;
  let lastFrameTs = 0;
  let rafId = 0;
  let activeLineEl = null;
  let wordEls = new Map();

  function getFontSize() {
    if (window.innerWidth <= 420) return 20;
    if (window.innerWidth <= 640) return 22;
    return 27;
  }
  function getWordGap(fs) { return fs >= 35 ? 12 : (fs <= 20 ? 7 : (fs <= 22 ? 8 : 10)); }
  function getBadgeReserve(fs) { return fs >= 35 ? 36 : (fs <= 20 ? 26 : 30); }
  function measureWordWidth(text, fs) {
    if (!measureCtx) measureCtx = document.createElement("canvas").getContext("2d");
    measureCtx.font = `400 ${fs}px "UthmanicHafs", "Amiri", serif`;
    return measureCtx.measureText(text).width * 1.08 + 2.0;
  }

  // Measures exact HarfBuzz/CoreText RTL letter boundaries on the live DOM text node
  // (avoids Arabic final-form tail distortion from slicing prefixes on Canvas).
  function measureDomLetterBounds(entry) {
    if (!entry || entry.boundsMeasured) return entry?.letterBounds || null;
    const el = entry.el;
    const text = entry.pw?.word?.text || "";
    const expectedLetters = entry.pw?.maxApiLetters || 0;
    const textNode = el?.firstChild;
    if (!textNode || textNode.nodeType !== 3 || expectedLetters <= 0 || typeof document.createRange !== "function") {
      entry.boundsMeasured = true;
      return null;
    }
    const fullRect = el.getBoundingClientRect();
    if (!fullRect || fullRect.width <= 0.5) return null;
    entry.boundsMeasured = true;
    const offsets = QuranTiming.letterOffsets(text, true);
    if (offsets.length !== expectedLetters) return null;
    const bounds = new Array(expectedLetters + 1).fill(0);
    const range = document.createRange();
    let prev = 0;
    try {
      for (let i = 0; i < expectedLetters; i++) {
        const start = offsets[i];
        const end = (i + 1 < expectedLetters) ? offsets[i + 1] : text.length;
        if (end > start) {
          range.setStart(textNode, start);
          range.setEnd(textNode, end);
          const r = range.getBoundingClientRect();
          if (r && r.width > 0) {
            const frac = (fullRect.right - r.left) / fullRect.width;
            prev = Math.max(prev, Math.min(1, frac));
          }
        }
        bounds[i + 1] = prev;
      }
      bounds[expectedLetters] = 1;
      entry.letterBounds = bounds;
      return bounds;
    } catch (_) {
      return null;
    }
  }

  function chunksForAyah(ayahNumber) {
    const cached = ayahChunkCache.get(ayahNumber);
    if (cached) return cached;
    const ayah = ayahByNumber.get(ayahNumber);
    if (!data || !ayah || !ayah.words.length) return [];
    const fs = measuredFontSize || getFontSize();
    const wordGap = getWordGap(fs);
    const badgeReserve = getBadgeReserve(fs);
    const maxLineW = measuredWidth || 640;
    const hasLetters = data.flatLetters.length > 0;
    const prepared = [];
    for (const w of ayah.words) {
      const wPx = measureWordWidth(w.text, fs);
      const maxL = hasLetters ? (data.maxLetterPerWord.get(`${w.ayah}:${w.position}`) || 0) : 0;
      prepared.push({ word: w, pixelWidth: wPx, maxApiLetters: maxL });
    }
    const chunks = [];
    let idx = 0, part = 0;
    while (idx < prepared.length) {
      const lineWords = [];
      let usedW = 0;
      while (idx < prepared.length) {
        const wWidth = prepared[idx].pixelWidth;
        const gap = lineWords.length === 0 ? 0 : wordGap;
        const reserve = (idx === prepared.length - 1) ? badgeReserve : 0;
        if (lineWords.length > 0 && (usedW + gap + wWidth + reserve) > maxLineW) break;
        lineWords.push(prepared[idx]);
        usedW += gap + wWidth;
        idx++;
      }
      chunks.push({ ayahNumber: ayah.ayahNumber, chunkIndex: part++, isLastChunk: idx >= prepared.length, words: lineWords });
    }
    if (ayahChunkCache.size >= MAX_CACHED_AYAHS) ayahChunkCache.delete(ayahChunkCache.keys().next().value);
    ayahChunkCache.set(ayahNumber, chunks);
    return chunks;
  }

  function chunkIndexForWord(chunks, wordPosition) {
    for (let i = 0; i < chunks.length; i++) {
      const ws = chunks[i].words;
      if (ws.length && wordPosition >= ws[0].word.position && wordPosition <= ws[ws.length - 1].word.position) return i;
    }
    return 0;
  }

  function applyWordHighlight(el, pw, isActive, isPast, progress) {
    el.classList.toggle("is-active", isActive);
    el.classList.toggle("is-past", !isActive && isPast);
    if (isActive && pw.maxApiLetters > 0 && progress !== null) {
      const p = Math.max(0, Math.min(1, progress));
      el.classList.add("is-sweeping");
      if (p <= 0.001) {
        el.style.backgroundImage = "linear-gradient(to left, rgba(242, 239, 233, 0.42) 0%, rgba(242, 239, 233, 0.42) 100%)";
      } else if (p >= 0.999) {
        el.style.backgroundImage = "linear-gradient(to left, #FFFFFF 0%, #FFFFFF 100%)";
      } else {
        const edge = Math.min(1, p + 0.14);
        el.style.backgroundImage = `linear-gradient(to left, #FFFFFF 0%, #FFFFFF ${(p * 100).toFixed(2)}%, rgba(242, 239, 233, 0.42) ${(edge * 100).toFixed(2)}%, rgba(242, 239, 233, 0.42) 100%)`;
      }
    } else {
      el.classList.remove("is-sweeping");
      el.style.backgroundImage = "";
    }
  }

  function renderChunk(chunk, animate = true) {
    const stage = $("ayahStripStage");
    if (!stage || !chunk) return;
    if (activeLineEl) {
      const oldEl = activeLineEl;
      if (animate) {
        oldEl.classList.remove("is-entering");
        oldEl.classList.add("is-exiting");
        setTimeout(() => oldEl.remove(), 90);
      } else {
        oldEl.remove();
      }
    }
    const line = document.createElement("div");
    line.className = "ayah-line" + (animate ? " is-entering" : "");
    line.dataset.chunkKey = `${chunk.ayahNumber}_${chunk.chunkIndex}`;
    wordEls = new Map();
    for (const pw of chunk.words) {
      const span = document.createElement("span");
      span.className = "qtb-word";
      span.textContent = pw.word.text;
      const isActive = activeWordPos === pw.word.position;
      const isPast = activeWordPos !== null && pw.word.position < activeWordPos;
      applyWordHighlight(span, pw, isActive, isPast, isActive ? targetProgress : null);
      span.addEventListener("click", () => {
        lastAyah = pw.word.ayah;
        lastWordPos = pw.word.position;
        lastWordOcc = pw.word.occurrence;
        activeWordPos = pw.word.position;
        targetProgress = null;
        smoothProgress = 0;
        lastPaintedProgress = -1;
        cachedWord = null;
        cachedLetterGroup = null;
        player.seek(pw.word.startMs / 1000);
        updateWordClasses();
      });
      wordEls.set(pw.word.position, { el: span, pw });
      line.appendChild(span);
    }
    if (chunk.isLastChunk) {
      const badge = document.createElement("span");
      badge.className = "qtb-badge";
      badge.textContent = QuranTiming.toArabicDigits(chunk.ayahNumber);
      line.appendChild(badge);
    }
    stage.appendChild(line);
    activeLineEl = line;
    const availW = stage.clientWidth;
    const naturalW = line.offsetWidth || line.scrollWidth;
    if (availW > 0 && naturalW > availW) {
      line.style.setProperty("--qtb-scale", Math.max(0.65, (availW - 4) / naturalW).toFixed(3));
    }
  }

  function updateWordClasses() {
    for (const [pos, entry] of wordEls.entries()) {
      const isActive = activeWordPos === pos;
      const isPast = activeWordPos !== null && pos < activeWordPos;
      applyWordHighlight(entry.el, entry.pw, isActive, isPast, isActive ? smoothProgress : null);
    }
  }

  function updateVisibility() {
    const strip = $("ayahStrip");
    const btn = $("timingToggleBtn");
    const rec = state.playingReciter;
    const hasTiming = Boolean(state.playerActive && state.currentSurah && QuranTiming.hasReciterTiming(rec, state.currentSurah));
    if (btn) {
      btn.classList.toggle("is-hidden", !hasTiming);
      btn.classList.toggle("is-active", hasTiming && state.ayahStripOpen);
      btn.setAttribute("aria-pressed", state.ayahStripOpen ? "true" : "false");
    }
    if (!strip) return;
    if (!hasTiming) {
      strip.classList.add("is-hidden");
      document.body.classList.remove("has-ayah-strip");
      stopLoop();
      return;
    }
    const [pTop, pBot] = getReciterPalette(rec);
    strip.style.background = `linear-gradient(155deg, ${pTop} 0%, ${pBot} 100%)`;
    strip.classList.remove("is-hidden");
    strip.classList.toggle("is-collapsed", !state.ayahStripOpen);
    document.body.classList.toggle("has-ayah-strip", state.ayahStripOpen);
    if (state.ayahStripOpen && data) {
      if (!player.audio.paused) startLoop();
      else tick(performance.now());
    } else {
      stopLoop();
    }
  }

  function prepareLayout() {
    if (!data) return;
    // Fast-path: never force a synchronous clientWidth layout reflow during 60/120Hz rAF ticks.
    // onResize() and font-load listeners clear measuredWidth = 0 whenever geometry actually changes.
    if (measuredWidth > 0 && measuredFontSize > 0) return;
    const stage = $("ayahStripStage");
    const strip = $("ayahStrip");
    const rawW = stage?.clientWidth || ((strip?.clientWidth || window.innerWidth) - 24);
    measuredWidth = Math.max(180, Math.min(900, rawW - 12));
    measuredFontSize = getFontSize();
    ayahChunkCache.clear();
  }

  function computeCachedProgress(w, posMs, bounds, sameWord) {
    if (!data || !data.flatLetters.length || !w) return null;
    const occKey = `${w.ayah}:${w.position}:${w.occurrence}`;
    const wordKey = `${w.ayah}:${w.position}`;
    const total = data.maxLetterPerOcc.get(occKey)
      || data.maxLetterPerWord.get(wordKey)
      || 0;
    if (total <= 0) return null;
    const wordSpan = data.wordLetterSpans?.get(occKey) || data.wordLetterSpansFallback?.get(wordKey);
    if (wordSpan) {
      if (posMs <= wordSpan.minStartMs) return 0;
      if (posMs >= wordSpan.maxEndMs) return 1;
    }
    if (!sameWord || !cachedLetterGroup || posMs < cachedLetterGroup.startMs || posMs >= cachedLetterGroup.endMs) {
      cachedLetterGroup = QuranTiming.findActiveLetterGroup(data.flatLetters, w.ayah, w.position, w.occurrence, posMs);
    }
    const g = cachedLetterGroup;
    if (!g) {
      return sameWord && targetProgress !== null ? targetProgress : 0;
    }
    const span = g.endMs - g.startMs;
    const withinGroup = span > 15 ? Math.max(0, Math.min(1, (posMs - g.startMs) / span)) : 1.0;
    const firstIdx = Math.max(1, Math.min(total, g.firstIndex));
    const lastIdx = Math.max(firstIdx, Math.min(total, g.lastIndex));
    const hasBounds = Array.isArray(bounds) && bounds.length === total + 1;
    const startFrac = hasBounds ? bounds[firstIdx - 1] : (firstIdx - 1) / total;
    const endFrac = hasBounds ? bounds[lastIdx] : lastIdx / total;
    return Math.max(0, Math.min(1, startFrac + (endFrac - startFrac) * withinGroup));
  }

  function tick(ts) {
    rafId = 0;
    if (!data || !state.ayahStripOpen || !state.playerActive || document.hidden) return;
    prepareLayout();
    const posMs = Math.round((player.audio.currentTime || 0) * 1000);
    // O(1) word cursor fast-path
    const w = (cachedWord && posMs >= cachedWord.startMs && posMs < cachedWord.endMs)
      ? cachedWord
      : QuranTiming.findActiveWord(data.flatWords, posMs);
    cachedWord = w;

    const lastW = w || QuranTiming.findLastStartedWord(data.flatWords, posMs);
    const nextAyah = w ? w.ayah : (lastW ? lastW.ayah : QuranTiming.findActiveAyah(data.ayahs, posMs));
    const ayahForPause = nextAyah !== null ? ayahByNumber.get(nextAyah) : null;
    const nextPos = w
      ? w.position
      : (lastW
          ? lastW.position + 0.5
          : ((ayahForPause && ayahForPause.endMs > 0 && posMs > ayahForPause.endMs) ? 1000000 : null));
    const nextOcc = w ? w.occurrence : null;

    const sameWord = nextPos !== null && nextPos === lastWordPos && nextAyah === lastAyah && nextOcc === lastWordOcc;

    // Ultra-fast 60/120Hz path: same word on same active line — zero reflows, zero binary searches
    if (sameWord && w && nextAyah === displayedAyah && activeLineEl) {
      const entry = wordEls.get(activeWordPos);
      const activeBounds = entry ? measureDomLetterBounds(entry) : null;
      const nextProgress = computeCachedProgress(w, posMs, activeBounds, true);
      if (nextProgress !== null) {
        const dt = lastFrameTs ? Math.min(100, ts - lastFrameTs) : 16;
        targetProgress = Math.max(targetProgress ?? 0, nextProgress);
        smoothProgress = Math.max(smoothProgress, smoothProgress + (targetProgress - smoothProgress) * Math.min(1, dt / 22));
        if (entry && (Math.abs(smoothProgress - lastPaintedProgress) >= 0.003 || (smoothProgress >= 0.999 && lastPaintedProgress < 0.999))) {
          lastPaintedProgress = smoothProgress;
          applyWordHighlight(entry.el, entry.pw, true, false, smoothProgress);
        }
      }
      lastFrameTs = ts;
      if (!player.audio.paused) rafId = requestAnimationFrame(tick);
      return;
    }

    const targetAyah = (nextAyah !== null && ayahByNumber.has(nextAyah)) ? nextAyah : displayedAyah;
    const chunks = chunksForAyah(targetAyah);
    const liveEntry = (w && targetAyah === displayedAyah) ? wordEls.get(w.position) : null;
    const activeBounds = liveEntry ? measureDomLetterBounds(liveEntry) : null;
    let nextProgress = w ? computeCachedProgress(w, posMs, activeBounds, false) : null;
    if (sameWord && nextProgress === null && targetProgress !== null) nextProgress = targetProgress;

    const anchorWord = w || lastW;
    const targetChunk = (anchorWord && anchorWord.ayah === targetAyah && chunks.length)
      ? chunkIndexForWord(chunks, anchorWord.position)
      : (targetAyah !== displayedAyah ? 0 : displayedChunkIdx);

    if (targetAyah !== displayedAyah || targetChunk !== displayedChunkIdx || !activeLineEl) {
      const hadLine = Boolean(activeLineEl);
      lastAyah = nextAyah; lastWordPos = nextPos; lastWordOcc = nextOcc;
      activeWordPos = nextPos; targetProgress = nextProgress; smoothProgress = nextProgress ?? 0; lastPaintedProgress = -1;
      displayedAyah = targetAyah; displayedChunkIdx = targetChunk;
      renderChunk(chunks[Math.max(0, Math.min(chunks.length - 1, targetChunk))], hadLine);
    } else if (!sameWord) {
      lastAyah = nextAyah; lastWordPos = nextPos; lastWordOcc = nextOcc;
      activeWordPos = nextPos; targetProgress = nextProgress; smoothProgress = nextProgress ?? 0; lastPaintedProgress = -1;
      updateWordClasses();
    }
    lastFrameTs = ts;
    if (!player.audio.paused) rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    if (rafId || !data || !state.ayahStripOpen) return;
    lastFrameTs = 0;
    rafId = requestAnimationFrame(tick);
  }
  function stopLoop() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  }
  function clear() {
    stopLoop();
    data = null; trackKey = ""; ayahByNumber = new Map(); ayahChunkCache.clear();
    cachedWord = null; cachedLetterGroup = null; lastPaintedProgress = -1;
    activeLineEl = null; wordEls = new Map();
    const stage = $("ayahStripStage");
    if (stage) stage.innerHTML = "";
    updateVisibility();
  }
  async function syncTrack(rec, surahNum) {
    updateVisibility();
    if (!surahNum || !QuranTiming.hasReciterTiming(rec, surahNum)) { clear(); return; }
    const nextKey = `${getReciterSlug(rec)}:${surahNum}`;
    if (nextKey === trackKey && data) {
      if (!player.audio.paused && state.ayahStripOpen) startLoop();
      return;
    }
    trackKey = nextKey;
    const token = ++loadToken;
    stopLoop();
    data = null; ayahByNumber = new Map(); ayahChunkCache.clear();
    cachedWord = null; cachedLetterGroup = null; lastPaintedProgress = -1;
    activeLineEl = null; wordEls = new Map();
    displayedAyah = 1; displayedChunkIdx = 0;
    lastAyah = null; lastWordPos = null; lastWordOcc = null;
    activeWordPos = null; targetProgress = null; smoothProgress = 0;

    const stage = $("ayahStripStage");
    if (stage) stage.innerHTML = '<div class="qtb-spinner" aria-hidden="true"></div>';

    const loaded = await QuranTiming.fetchSurahTiming(rec, surahNum);
    if (token !== loadToken) return;
    if (!loaded || !loaded.ayahs.length) {
      if (stage) stage.innerHTML = "";
      $("ayahStrip")?.classList.add("is-hidden");
      $("timingToggleBtn")?.classList.add("is-hidden");
      return;
    }
    data = loaded;
    ayahByNumber = new Map(loaded.ayahs.map((a) => [a.ayahNumber, a]));
    displayedAyah = loaded.ayahs[0].ayahNumber;
    if (stage) stage.innerHTML = "";
    updateVisibility();
    tick(performance.now());
  }
  function onResize() {
    if (!data || !state.ayahStripOpen) return;
    ayahChunkCache.clear();
    measuredWidth = 0;
    if (activeLineEl) {
      activeLineEl.remove();
      activeLineEl = null;
    }
    tick(performance.now());
  }
  if (typeof document !== "undefined" && document.fonts) {
    document.fonts.ready.then(() => { if (data && state.ayahStripOpen) onResize(); }).catch(() => {});
    if (typeof document.fonts.addEventListener === "function") {
      document.fonts.addEventListener("loadingdone", () => { if (data && state.ayahStripOpen) onResize(); });
    }
  }
  function onSeek() {
    stopLoop();
    cachedWord = null;
    cachedLetterGroup = null;
    lastPaintedProgress = -1;
    targetProgress = null;
    smoothProgress = 0;
    if (!data || !state.ayahStripOpen || !state.playerActive || document.hidden) return;
    tick(performance.now());
  }
  return { syncTrack, clear, updateVisibility, startLoop, stopLoop, onResize, onSeek, tick };
})();

function bindEvents() {
  $("brandBtn").addEventListener("click", () => showView("home"));
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => showView(btn.dataset.nav));
  });
  $("langBtn").addEventListener("click", () => {
    state.lang = state.lang === "en" ? "ar" : "en";
    applyLang();
  });
  $("themeBtn").addEventListener("click", () => {
    state.theme = state.theme === "light" ? "dark" : "light";
    applyTheme(true);
  });
  if (window.matchMedia) {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemTheme = (e) => {
      if (!safeGet("l2q_theme")) {
        state.theme = e.matches ? "dark" : "light";
        applyTheme(false);
      }
    };
    if (mq.addEventListener) mq.addEventListener("change", onSystemTheme);
  }
  let recSearchTimer = 0;
  $("reciterSearch").addEventListener("input", () => {
    clearTimeout(recSearchTimer);
    recSearchTimer = setTimeout(() => {
      state.reciterLimit = null;
      renderReciters();
    }, 110);
  });
  document.querySelectorAll("[data-rec-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.reciterFilter = btn.dataset.recFilter || "all";
      state.reciterLimit = null;
      document.querySelectorAll("[data-rec-filter]").forEach((b) => b.classList.toggle("is-active", b === btn));
      renderReciters();
    });
  });
  $("reciterMoreBtn")?.addEventListener("click", () => {
    const grid = $("reciterGrid");
    const prevCount = grid ? grid.querySelectorAll(".reciter-card").length : 0;
    state.reciterLimit = Infinity;
    renderReciters({ appendFrom: prevCount });
  });
  if (typeof ResizeObserver !== "undefined" && $("reciterGrid")) {
    let lastCols = getReciterCols();
    const ro = new ResizeObserver(() => {
      const nextCols = getReciterCols();
      if (nextCols !== lastCols) {
        lastCols = nextCols;
        if (state.reciterLimit === null) renderReciters();
      }
    });
    ro.observe($("reciterGrid"));
  } else if (window.matchMedia) {
    const mobMq = window.matchMedia("(max-width: 760px)");
    const onMobChange = () => { if (state.reciterLimit === null) renderReciters(); };
    if (mobMq.addEventListener) mobMq.addEventListener("change", onMobChange);
  }
  let resizeRaf = 0;
  window.addEventListener("resize", () => {
    if (resizeRaf) return;
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      updateNavIndicator();
      if (state.view === "compare") {
        drawABOverview(true);
        startABVisualizer();
      }
      quranTimeline.onResize();
    });
  });
  $("backHomeBtn").addEventListener("click", () => showView("home"));
  $("recPlayFirst").addEventListener("click", () => {
    if (!state.viewedReciter) return;
    const avail = getAvailableSurahs(state.viewedReciter);
    playSurah(state.viewedReciter, avail[0]);
  });
  $("recCompareBtn").addEventListener("click", () => {
    if (state.viewedReciter) {
      state.compareReciterId = state.viewedReciter.id;
      if (state.playingReciter?.id === state.viewedReciter.id && state.currentSurah) {
        state.compareSurah = state.currentSurah;
      }
    }
    showView("compare", { preserveCompareSelection: true });
  });
  $("recDlAllBtn")?.addEventListener("click", (e) => bulkDownloader.handleClick(e, $("recDlAllBtn"), state.viewedReciter));
  let surahSearchTimer = 0;
  $("surahSearch").addEventListener("input", () => {
    clearTimeout(surahSearchTimer);
    surahSearchTimer = setTimeout(renderSurahs, 110);
  });

  $("resumeBtn").addEventListener("click", () => {
    try {
      const saved = state.resumeCandidate || JSON.parse(safeGet("l2q_last") || "null");
      const rec = saved && getReciterById(saved.recId);
      if (rec && saved.num) {
        state.resumeCandidate = null;
        if ($("resumeBar")) $("resumeBar").style.display = "none";
        playSurah(rec, saved.num, saved.time || 0);
      }
    } catch (_) {}
  });
  $("resumeDismissBtn")?.addEventListener("click", () => {
    state.resumeCandidate = null;
    if ($("resumeBar")) $("resumeBar").style.display = "none";
  });

  // Main player controls
  const seekEl = $("seekBar");
  const playBtn = $("playPauseBtn");

  function syncSeekFill() {
    const dur = Number.isFinite(player.audio.duration) ? player.audio.duration : 0;
    const cur = Number.isFinite(player.audio.currentTime) ? player.audio.currentTime : 0;
    if (dur <= 0) seekEl.value = "0";
    const pct = dur > 0 ? Math.min(100, Math.max(0, (cur / dur) * 100)) : 0;
    const pctStr = pct.toFixed(2) + "%";
    seekEl.style.setProperty("--seek-pct", pctStr);
    if (state.view === "reciter") {
      const playingRow = document.querySelector(".surah-card.is-playing");
      if (playingRow) playingRow.style.setProperty("--row-pct", pctStr);
    }
    let bufPct = pct;
    try {
      const b = player.audio.buffered;
      if (dur > 0 && b && b.length) {
        let bufEnd = cur;
        for (let i = 0; i < b.length; i++) {
          if (b.start(i) <= cur + 1 && b.end(i) >= cur - 0.5) {
            bufEnd = Math.max(bufEnd, b.end(i));
          }
        }
        bufPct = Math.max(pct, Math.min(100, (bufEnd / dur) * 100));
      }
    } catch (_) {}
    seekEl.style.setProperty("--buf-pct", bufPct.toFixed(2) + "%");
  }
  function setBuffering(on) {
    playBtn.classList.toggle("is-loading", on);
    if (on) playBtn.innerHTML = SVG_SPINNER;
    else renderPlayerUI();
  }

  playBtn.addEventListener("click", () => {
    if (!state.playingReciter && state.catalog?.reciters?.length) {
      const rec = getReciterById(state.catalog.default_reciter_id) || state.catalog.reciters[0];
      playSurah(rec, state.catalog.default_surah || getAvailableSurahs(rec)[0]);
      return;
    }
    if (state.playingReciter && state.currentSurah && !player.audio.src) {
      playSurah(state.playingReciter, state.currentSurah, 0);
      return;
    }
    player.togglePlay().then(renderPlayerUI).catch(() => showToast(t("audioError")));
  });
  $("prevBtn").addEventListener("click", () => stepSurah(-1));
  $("nextBtn").addEventListener("click", () => stepSurah(1));
  {
    const scrollTopBtn = $("scrollTopBtn");
    let scrollRaf = 0, wasScrolled = false, wasTopShown = false;
    window.addEventListener("scroll", () => {
      if (scrollRaf) return;
      scrollRaf = requestAnimationFrame(() => {
        scrollRaf = 0;
        const y = window.scrollY;
        const scrolled = y > 12;
        const topShown = y > 560;
        if (scrolled !== wasScrolled) {
          wasScrolled = scrolled;
          document.body.classList.toggle("is-scrolled", scrolled);
        }
        if (topShown !== wasTopShown) {
          wasTopShown = topShown;
          if (scrollTopBtn) scrollTopBtn.classList.toggle("is-show", topShown);
        }
      });
    }, { passive: true });
  }
  $("scrollTopBtn")?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  window.addEventListener("keydown", (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      const target = state.view === "reciter" ? $("surahSearch") : $("reciterSearch");
      if (target) { target.focus(); target.select(); }
    }
  });
  $("playerCloseBtn")?.addEventListener("click", () => {
    try { player.audio.pause(); } catch (_) {}
    state.pendingAutoplay = false;
    state.playerActive = false;
    state.currentSurah = null;
    state.playingReciter = null;
    renderPlayerUI();
    syncSurahPlayingCards();
    quranTimeline.clear();
    if (state.view === "reciter" && state.viewedReciter) {
      syncUrl(buildRoutePath("reciter", { reciter: state.viewedReciter, includeSurah: false }), { replace: true });
    }
  });
  $("loopBtn").addEventListener("click", () => {
    state.loop = !state.loop;
    player.audio.loop = state.loop;
    renderPlayerUI();
  });
  seekEl.addEventListener("input", (e) => {
    const pct = Math.min(100, Math.max(0, Number(e.target.value) / 10));
    seekEl.style.setProperty("--seek-pct", pct.toFixed(2) + "%");
    if (player.audio.duration) player.seek((Number(e.target.value) / 1000) * player.audio.duration);
    syncSeekFill();
  });
  $("playerDl")?.addEventListener("click", (e) => {
    if (!state.playingReciter || !state.currentSurah) return;
    e.preventDefault();
    downloadSurahDirect(state.playingReciter, state.currentSurah);
  });
  $("abShareBtn")?.addEventListener("click", () => {
    const rec = getReciterById(state.compareReciterId) || state.catalog?.reciters?.[0];
    if (!rec) return;
    const shareUrl = `${getCanonicalSiteOrigin()}${buildRoutePath("compare", { reciter: rec, surah: state.compareSurah })}`;
    if (navigator.share) {
      const sObj = SURAHS[(state.compareSurah || 1) - 1]; navigator.share({ title: `${state.lang === "ar" ? rec.name_ar : rec.name_en} — ${state.lang === "ar" ? sObj[1] : sObj[2]}`, url: shareUrl }).catch(() => {});
    } else {
      copyTextToClipboard(shareUrl).then((ok) => { if (ok) showToast(t("linkCopied")); });
    }
  });

  $("abDlLink")?.addEventListener("click", (e) => {
    const rec = getReciterById(state.compareReciterId) || state.catalog?.reciters?.[0];
    if (!rec || !state.compareSurah) return;
    e.preventDefault();
    downloadSurahDirect(rec, state.compareSurah);
  });
  $("shareBtn").addEventListener("click", () => {
    if (!state.playingReciter || !state.currentSurah) return;
    const shareUrl = `${getCanonicalSiteOrigin()}${buildRoutePath("reciter", { reciter: state.playingReciter, surah: state.currentSurah, includeSurah: true })}`;
    copyTextToClipboard(shareUrl).then((ok) => { if (ok) showToast(t("linkCopied")); });
  });

  document.querySelector(".player-meta")?.addEventListener("click", () => {
    if (!state.playingReciter) return;
    openReciter(state.playingReciter.id, { surah: state.currentSurah });
    setTimeout(() => {
      document.querySelector(".surah-card.is-playing")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  });

  let lastWarmedNextKey = "";
  let lastSavedSec = -1;
  let lastTimeStr = "";
  let lastAutoAdvancedTrack = "";
  let lastAutoAdvancedAt = 0;
  const timeReadoutEl = $("timeReadout");

  const advanceOnTrackEnd = () => {
    if (state.loop || !state.playingReciter || !state.currentSurah) return;
    const key = `${state.playingReciter.id}:${state.currentSurah}`;
    const now = Date.now();
    if (lastAutoAdvancedTrack === key && (now - lastAutoAdvancedAt) < 3000) return;
    lastAutoAdvancedTrack = key;
    lastAutoAdvancedAt = now;
    stepSurah(1, { replaceHistory: true, fromEnded: true });
  };

  player.audio.addEventListener("timeupdate", () => {
    const cur = Number.isFinite(player.audio.currentTime) ? player.audio.currentTime : 0;
    const dur = Number.isFinite(player.audio.duration) ? player.audio.duration : 0;
    const curSec = Math.floor(cur);

    // Clear stuck loading spinner if playback is actively progressing
    if (playBtn.classList.contains("is-loading") && !player.audio.paused && player.audio.readyState >= 3) {
      setBuffering(false);
    }

    // Background / screen-off seamless handoff: advance 0.65s before audio goes dry
    // (Android Chrome throttles screen-off timeupdate to ~0.5-1.0s) so the active audio
    // wake lock and foreground MediaSession never tear down before `ended` fires.
    if (document.hidden && !state.loop && !player.audio.paused && dur > 3 && cur > 1 && (dur - cur) <= 0.65) {
      advanceOnTrackEnd();
      return;
    }

    if (!document.hidden) {
      const timeStr = dur > 0 ? `${formatTime(cur)} / ${formatTime(dur)}` : "0:00 / 0:00";
      if (timeStr !== lastTimeStr) {
        lastTimeStr = timeStr;
        timeReadoutEl.textContent = timeStr;
      }
      seekEl.value = dur > 0 ? String(Math.round((cur / dur) * 1000)) : "0";
      syncSeekFill();
    }
    if (state.playingReciter && state.currentSurah && curSec > 3 && curSec % 5 === 0 && curSec !== lastSavedSec) {
      lastSavedSec = curSec;
      safeSet("l2q_last", JSON.stringify({ recId: state.playingReciter.id, num: state.currentSurah, time: curSec }));
    }
    // Preload next surah into browser HTTP cache during the final 20s while the audio wake lock
    // is active, so Android screen-off auto-advance starts immediately without network sleep.
    if (!state.loop && state.playingReciter && state.currentSurah && dur > 0 && cur >= 2 && (dur - cur) <= 20) {
      const avail = getAvailableSurahs(state.playingReciter);
      const idx = avail.indexOf(state.currentSurah);
      if (idx >= 0 && avail.length > 1) {
        const nextNum = avail[(idx + 1) % avail.length];
        const slug = state.playingReciter.slug || state.playingReciter.id;
        const warmKey = `${slug}:${nextNum}`;
        if (lastWarmedNextKey !== warmKey) {
          lastWarmedNextKey = warmKey;
          player.preloadNext(getStreamUrl(state.playingReciter, nextNum));
          if (isHostedEdgeOrigin()) {
            fetch(`/audio/${slug}/${padSurah(nextNum)}`, { method: "HEAD", redirect: "manual" }).catch(() => {});
          }
        }
      }
    }
  });
  player.audio.addEventListener("progress", () => { if (!document.hidden) syncSeekFill(); });
  player.audio.addEventListener("loadedmetadata", () => {
    if (!document.hidden) syncSeekFill();
    syncMediaSession(state.playingReciter, state.currentSurah, !player.audio.paused);
  });
  player.audio.addEventListener("waiting", () => { if (!document.hidden) setBuffering(true); });
  player.audio.addEventListener("playing", () => {
    syncMediaSession(state.playingReciter, state.currentSurah, true);
    setBuffering(false);
    if (!document.hidden) {
      if (state.view === "reciter") renderSurahs();
      quranTimeline.startLoop();
    }
  });
  player.audio.addEventListener("canplay", () => { setBuffering(false); });
  player.audio.addEventListener("canplaythrough", () => { setBuffering(false); });
  player.audio.addEventListener("pause", () => {
    if (player._isSwitchingTrack) return;
    syncMediaSession(state.playingReciter, state.currentSurah, false);
    setBuffering(false);
    if (!document.hidden) {
      if (state.view === "reciter") renderSurahs();
      quranTimeline.stopLoop();
    }
  });
  player.audio.addEventListener("seeked", () => {
    syncMediaSession(state.playingReciter, state.currentSurah, !player.audio.paused);
    if (!document.hidden) {
      syncSeekFill();
      quranTimeline.onSeek();
    }
  });
  player.audio.addEventListener("error", () => { setBuffering(false); });
  player.audio.addEventListener("ended", advanceOnTrackEnd);
  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        if (player.audio.paused) {
          player.togglePlay().then(() => {
            syncMediaSession(state.playingReciter, state.currentSurah, true);
            if (!document.hidden) renderPlayerUI();
          }).catch(() => {});
        }
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        if (!player.audio.paused) {
          player.togglePlay().then(() => {
            syncMediaSession(state.playingReciter, state.currentSurah, false);
            if (!document.hidden) renderPlayerUI();
          }).catch(() => {});
        }
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => stepSurah(-1, { replaceHistory: true }));
      navigator.mediaSession.setActionHandler("nexttrack", () => stepSurah(1, { replaceHistory: true }));
      navigator.mediaSession.setActionHandler("seekbackward", (d) => {
        const offset = (d && d.seekOffset) || 10;
        player.seek(Math.max(0, (player.audio.currentTime || 0) - offset));
      });
      navigator.mediaSession.setActionHandler("seekforward", (d) => {
        const offset = (d && d.seekOffset) || 10;
        const dur = player.audio.duration || 0;
        if (dur > 0) player.seek(Math.min(dur - 0.5, (player.audio.currentTime || 0) + offset));
      });
      navigator.mediaSession.setActionHandler("seekto", (d) => {
        if (d && Number.isFinite(d.seekTime)) player.seek(d.seekTime);
      });
    } catch (_) {}
  }

  // Compare Studio controls (dual-deck 0 ms crossfade + hold-to-peek + interactive canvas scrub)
  player.onABStateChange = () => updateCompareStatusUI();

  // Inline Hero A/B Sample Toggle (plays real Original vs Pure audio mid-sentence on homepage)
  {
    const playEl = $("heroSamplePlayBtn");
    const origEl = $("heroSampleOrigBtn");
    const pureEl = $("heroSamplePureBtn");
    const wrapEl = document.querySelector(".hero-ab-wrap");
    let heroSampleActive = false;

    const syncHeroSampleUI = () => {
      if (!playEl || !origEl || !pureEl) return;
      const isPlaying = heroSampleActive && player.abActive && !player.abAudio.paused;
      const isOrig = player.abPendingMode ? player.abPendingMode === "original" : player.abMode === "original";
      origEl.classList.toggle("is-active", isOrig);
      origEl.setAttribute("aria-selected", String(isOrig));
      pureEl.classList.toggle("is-active", !isOrig);
      pureEl.setAttribute("aria-selected", String(!isOrig));
      if (wrapEl) wrapEl.classList.toggle("is-playing", isPlaying);
      const iconSpan = playEl.querySelector(".hero-ab-icon");
      const lblSpan = playEl.querySelector("[data-i18n]");
      if (iconSpan) iconSpan.innerHTML = isPlaying ? SVG_PAUSE : SVG_PLAY;
      if (lblSpan) lblSpan.textContent = isPlaying ? t("heroSamplePause") : t("heroSamplePlay");
    };

    const ensureHeroSampleLoaded = () => {
      const recs = state.catalog?.reciters || [];
      const rec = recs.find((r) => r.slug === "minshawi" && r.original_base_url)
        || recs.find((r) => r.slug === "husary" && r.original_base_url)
        || recs.find((r) => r.original_base_url);
      if (!rec) return false;
      const surah = 1;
      const restUrl = getStreamUrl(rec, surah);
      const fallbackUrl = getFallbackAudioUrl(rec, surah, false);
      const origUrl = getOriginalUrl(rec, surah);
      if (!restUrl || !origUrl) return false;
      if (player.abUrls.restored === restUrl && player.abUrls.original === origUrl && !player.abError.restored) {
        return true;
      }
      player.loadAB(restUrl, origUrl, fallbackUrl);
      return true;
    };

    if (playEl && origEl && pureEl) {
      playEl.addEventListener("click", async () => {
        if (!ensureHeroSampleLoaded()) return;
        try { if (!player.audio.paused) player.audio.pause(); } catch (_) {}
        heroSampleActive = true;
        try { await player.toggleABPlay(); } catch (_) {}
        syncHeroSampleUI();
      });
      origEl.addEventListener("click", async () => {
        if (!ensureHeroSampleLoaded()) return;
        try { if (!player.audio.paused) player.audio.pause(); } catch (_) {}
        heroSampleActive = true;
        player.switchABMode("original");
        if (!player.abActive || player.abAudio.paused) {
          try { await player.toggleABPlay(); } catch (_) {}
        }
        syncHeroSampleUI();
      });
      pureEl.addEventListener("click", async () => {
        if (!ensureHeroSampleLoaded()) return;
        try { if (!player.audio.paused) player.audio.pause(); } catch (_) {}
        heroSampleActive = true;
        player.switchABMode("restored");
        if (!player.abActive || player.abAudio.paused) {
          try { await player.toggleABPlay(); } catch (_) {}
        }
        syncHeroSampleUI();
      });
      player.audio.addEventListener("play", () => {
        if (heroSampleActive) {
          heroSampleActive = false;
          syncHeroSampleUI();
        }
      });
      const prevABStateCb = player.onABStateChange;
      player.onABStateChange = () => {
        if (typeof prevABStateCb === "function") prevABStateCb();
        syncHeroSampleUI();
      };
      syncHeroSampleUI();
    }
  }

  player.onABTimeUpdate = (cur, dur) => updateCompareProgressUI(cur, dur);

  $("compareReciterSel").addEventListener("change", (e) => {
    const wasPlaying = player.abActive && !player.abAudio.paused;
    state.compareReciterId = e.target.value;
    if (typeof renderCompare === "function") renderCompare();
    syncUrl(buildRoutePath("compare"), { replace: true });
    if (wasPlaying) player.toggleABPlay().catch(() => {});
  });
  $("compareSurahSel").addEventListener("change", (e) => {
    const wasPlaying = player.abActive && !player.abAudio.paused;
    state.compareSurah = Number(e.target.value);
    if (typeof renderCompare === "function") renderCompare();
    syncUrl(buildRoutePath("compare"), { replace: true });
    if (wasPlaying) player.toggleABPlay().catch(() => {});
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopABVisualizer();
      quranTimeline.stopLoop();
    } else {
      if (player.abActive && player._abCtx && player._abCtx.state !== "running") {
        player._abCtx.resume().catch(() => {});
      }
      if (state.view === "compare") {
        drawABOverview(true);
        startABVisualizer();
      }
      if (state._pendingBgResume && state.playingReciter && state.currentSurah && player.audio.paused) {
        state._pendingBgResume = false;
        player.audio.play().catch(() => {});
      } else if (!state.loop && state.playerActive && player.audio.ended) {
        advanceOnTrackEnd();
      }
      if (state._needsUiSyncOnVisible && state.playingReciter && state.currentSurah) {
        state._needsUiSyncOnVisible = false;
        if (state.view === "reciter" && state.viewedReciter?.id === state.playingReciter.id) {
          syncUrl(buildRoutePath("reciter", { reciter: state.playingReciter, surah: state.currentSurah, includeSurah: true }), { replace: true });
        }
        renderPlayerUI();
        syncSurahPlayingCards();
        quranTimeline.syncTrack(state.playingReciter, state.currentSurah);
      }
      if (state.playerActive && !player.audio.paused && player.audio.readyState >= 3 && playBtn.classList.contains("is-loading")) {
        setBuffering(false);
      }
      if (state.playerActive && state.ayahStripOpen && !player.audio.paused) {
        quranTimeline.startLoop();
      }
    }
  });
  $("abPlayBtn").addEventListener("click", async () => {
    startABVisualizer();
    try {
      await player.toggleABPlay();
      updateCompareStatusUI();
      startABVisualizer();
    } catch (_) {
      showToast(t("audioError"));
      updateCompareStatusUI();
    }
  });
  $("abBackBtn")?.addEventListener("click", () => {
    const cur = player.abAudio.currentTime || 0;
    player.seekAB(Math.max(0, cur - 10));
    drawABOverview(true);
    startABVisualizer();
  });
  $("abFwdBtn")?.addEventListener("click", () => {
    const cur = player.abAudio.currentTime || 0;
    const dur = player.abAudio.duration || 0;
    if (dur > 0) {
      player.seekAB(Math.min(dur - 0.5, cur + 10));
      drawABOverview(true);
      startABVisualizer();
    }
  });
  $("timingToggleBtn")?.addEventListener("click", () => {
    state.ayahStripOpen = !state.ayahStripOpen;
    safeSet("l2q_ayah_strip", state.ayahStripOpen ? "1" : "0");
    quranTimeline.updateVisibility();
  });
  $("abVisToggle")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-vis]");
    if (!btn) return;
    const mode = btn.dataset.vis === "spectrum" ? "spectrum" : "wave";
    if (state.abVisMode === mode) return;
    state.abVisMode = mode;
    document.querySelectorAll("#abVisToggle .ab-vis-btn").forEach((b) => {
      const on = b.dataset.vis === mode;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    startABVisualizer();
  });
  $("abRestBtn").addEventListener("click", () => {
    player.switchABMode("restored");
    startABVisualizer();
  });
  $("abOrigBtn").addEventListener("click", () => {
    const ok = player.switchABMode("original");
    if (!ok) showToast(t("audioError"));
    else startABVisualizer();
  });

  // Hold-to-Hear-Original tactile peek (mouse + touch)
  const peekBtn = $("abPeekBtn");
  if (peekBtn) {
    let peekPriorMode = "restored";
    let isPeeking = false;
    const startPeek = (e) => {
      if (peekBtn.disabled || !player.abUrls.original) return;
      e.preventDefault();
      if (isPeeking) return;
      isPeeking = true;
      peekPriorMode = player.abMode;
      peekBtn.classList.add("is-peeking");
      player.switchABMode("original");
      startABVisualizer();
    };
    const endPeek = () => {
      if (!isPeeking) return;
      isPeeking = false;
      peekBtn.classList.remove("is-peeking");
      player.switchABMode(peekPriorMode === "original" ? "restored" : peekPriorMode);
      startABVisualizer();
    };
    peekBtn.addEventListener("pointerdown", startPeek);
    peekBtn.addEventListener("pointerup", endPeek);
    peekBtn.addEventListener("pointerleave", endPeek);
    peekBtn.addEventListener("pointercancel", endPeek);
    window.addEventListener("blur", endPeek);
  }

  $("abSeek").addEventListener("input", (e) => {
    const dur = player.abAudio.duration || 0;
    const ratio = Number(e.target.value) / 1000;
    if (dur > 0) {
      resetABWaveform();
      player.seekAB(ratio * dur);
    }
  });

  // Hover timestamp preview directly on the real timeline scrubber
  const abScrubber = $("abScrubber");
  const abHoverLine = $("abHoverLine");
  const abHoverTime = $("abHoverTime");
  if (abScrubber) {
    const ratioFromClientX = (clientX) => {
      const rect = abScrubber.getBoundingClientRect();
      if (!rect.width) return 0;
      let ratio = (clientX - rect.left) / rect.width;
      if (document.documentElement.dir === "rtl") ratio = 1 - ratio;
      return Math.max(0, Math.min(1, ratio));
    };
    abScrubber.addEventListener("pointermove", (e) => {
      const dur = player.abAudio.duration || 0;
      if (!dur) return;
      abScrubber.classList.add("is-hovering");
      const rect = abScrubber.getBoundingClientRect();
      const rawPx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
      if (abHoverLine) abHoverLine.style.left = `${rawPx}px`;
      if (abHoverTime) abHoverTime.textContent = formatTime(ratioFromClientX(e.clientX) * dur);
    });
    abScrubber.addEventListener("pointerleave", () => {
      abScrubber.classList.remove("is-hovering");
    });
    let scrubDown = false;
    const seekFromOverview = (clientX) => {
      const dur = (Number.isFinite(player.abAudio.duration) && player.abAudio.duration > 0) ? player.abAudio.duration : 0;
      if (!dur) return;
      const r = ratioFromClientX(clientX);
      player.seekAB(r * dur);
      drawABOverview();
      startABVisualizer();
    };
    abScrubber.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      scrubDown = true;
      abScrubber.setPointerCapture?.(e.pointerId);
      seekFromOverview(e.clientX);
    });
    abScrubber.addEventListener("pointermove", (e) => {
      if (scrubDown) seekFromOverview(e.clientX);
    });
    const endScrub = (e) => {
      if (!scrubDown) return;
      scrubDown = false;
      try { abScrubber.releasePointerCapture?.(e.pointerId); } catch (_) {}
    };
    abScrubber.addEventListener("pointerup", endScrub);
    abScrubber.addEventListener("pointercancel", endScrub);
  }

  // Drag-to-scrub directly on real waveform tape (click without drag toggles Play/Pause)
  const abStage = $("abStage");
  if (abStage) {
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startTime = 0;

    abStage.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      dragging = true;
      moved = false;
      startX = e.clientX;
      startTime = player.abAudio.currentTime || 0;
      abStage.setPointerCapture?.(e.pointerId);
    });

    abStage.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 5) {
        moved = true;
        abStage.classList.add("is-dragging");
      }
      if (!moved) return;
      const rect = abStage.getBoundingClientRect();
      if (!rect.width) return;
      const dir = document.documentElement.dir === "rtl" ? 1 : -1;
      const dt = (dx / rect.width) * AB_WINDOW_SEC * dir;
      const dur = (Number.isFinite(player.abAudio.duration) && player.abAudio.duration > 0) ? player.abAudio.duration : 0;
      if (dur > 0) {
        const nextT = Math.max(0, Math.min(dur - 0.1, startTime + dt));
        player.seekAB(nextT);
        startABVisualizer();
      }
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      abStage.classList.remove("is-dragging");
      try { abStage.releasePointerCapture?.(e.pointerId); } catch (_) {}
      if (!moved) $("abPlayBtn")?.click();
    };
    abStage.addEventListener("pointerup", endDrag);
    abStage.addEventListener("pointercancel", endDrag);
    abStage.addEventListener("keydown", (e) => {
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        $("abPlayBtn")?.click();
      }
    });
    abStage.addEventListener("wheel", (e) => {
      const dur = (Number.isFinite(player.abAudio.duration) && player.abAudio.duration > 0) ? player.abAudio.duration : 0;
      if (!dur) return;
      e.preventDefault();
      const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      const dir = document.documentElement.dir === "rtl" ? -1 : 1;
      const stepSec = Math.max(-2.5, Math.min(2.5, (raw / 100) * 0.65)) * dir;
      const nextT = Math.max(0, Math.min(dur - 0.1, (player.abAudio.currentTime || 0) + stepSec));
      player.seekAB(nextT);
      drawABOverview();
      startABVisualizer();
    }, { passive: false });
  }

  // Browser Back/Forward support driven directly by URL path
  window.addEventListener("popstate", () => {
    if (state.catalog) {
      applyRouteFromLocation({ fromPopState: true });
    } else {
      showView("home", { fromPopState: true, skipHistory: true });
    }
  });

  // Developer API Page controls (2026 Pro Workbench)
  $("view-api")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-api-ep]");
    if (!btn) return;
    state.apiEndpoint = btn.dataset.apiEp;
    syncUrl(buildRoutePath("api", { endpoint: state.apiEndpoint }), { replace: true });
    ensureApiModule().then(() => { if (typeof renderApi === "function") renderApi(); });
  });
  const closeAiMenu = () => {
    $("aiMenu")?.classList.remove("is-open");
    $("aiMenuToggle")?.setAttribute("aria-expanded", "false");
  };
  $("copyBaseBtn")?.addEventListener("click", () => {
    copyTextToClipboard(CANONICAL_API_BASE).then((ok) => { if (ok) showToast(t("copied")); });
  });
  $("apiCopyUrlBtn")?.addEventListener("click", () => {
    copyTextToClipboard($("apiInspUrl")?.textContent || "").then((ok) => { if (ok) showToast(t("copied")); });
  });
  $("apiCopyConsoleBtn")?.addEventListener("click", () => {
    const pre = $("apiConsolePre");
    copyTextToClipboard(pre?.dataset.raw || pre?.textContent || "").then((ok) => { if (ok) showToast(t("copied")); });
  });
  $("copyAiPromptBtn")?.addEventListener("click", () => {
    ensureApiModule().then(() => { if (typeof buildApiAiPrompt === "function") copyTextToClipboard(buildApiAiPrompt("full")).then((ok) => { if (ok) showToast(t("copied")); }); });
  });
  $("aiMenuToggle")?.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = $("aiMenu")?.classList.toggle("is-open");
    $("aiMenuToggle")?.setAttribute("aria-expanded", open ? "true" : "false");
  });
  document.addEventListener("click", (e) => {
    if ($("aiSplitWrap") && !$("aiSplitWrap").contains(e.target)) closeAiMenu();
  });
  document.querySelectorAll("[data-ai-action]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = btn.dataset.aiAction;
      closeAiMenu();
      if (act === "copy-full" || act === "copy-audio" || act === "copy-timing") {
        const sc = act.replace("copy-", "");
        ensureApiModule().then(() => { if (typeof buildApiAiPrompt === "function") copyTextToClipboard(buildApiAiPrompt(sc)).then((ok) => { if (ok) showToast(t("copied")); }); });
      }
      if (act === "copy-llms") copyTextToClipboard(`${CANONICAL_API_BASE}/llms.txt`).then((ok) => { if (ok) showToast(t("copied")); });
      if (act === "preview") {
        ensureApiModule().then(() => { if ($("apiModalPre") && typeof buildApiAiPrompt === "function") $("apiModalPre").textContent = buildApiAiPrompt(state.apiModalScope); });
        $("apiPromptModal")?.classList.add("is-open");
      }
    });
  });
  $("apiModalCloseBtn")?.addEventListener("click", () => $("apiPromptModal")?.classList.remove("is-open"));
  $("apiPromptModal")?.addEventListener("click", (e) => { if (e.target === $("apiPromptModal")) $("apiPromptModal").classList.remove("is-open"); });
  $("apiModalCopyBtn")?.addEventListener("click", () => {
    ensureApiModule().then(() => { if (typeof buildApiAiPrompt === "function") copyTextToClipboard(buildApiAiPrompt(state.apiModalScope)).then((ok) => { if (ok) showToast(t("copied")); }); });
  });
  document.querySelectorAll("[data-mscope]").forEach((b) => b.addEventListener("click", () => {
    state.apiModalScope = b.dataset.mscope;
    document.querySelectorAll("[data-mscope]").forEach((x) => x.classList.toggle("is-active", x === b));
    ensureApiModule().then(() => { if ($("apiModalPre") && typeof buildApiAiPrompt === "function") $("apiModalPre").textContent = buildApiAiPrompt(state.apiModalScope); });
  }));
  $("apiSendBtn")?.addEventListener("click", () => ensureApiModule().then(() => { if (typeof runApiLiveRequest === "function") runApiLiveRequest(); }));
  document.querySelectorAll(".api-c-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.apiConsoleTab = tab.dataset.ctab || "response";
      document.querySelectorAll(".api-c-tab").forEach((x) => x.classList.toggle("is-active", x === tab));
      if (typeof renderApi === "function") renderApi(true);
    });
  });
  document.querySelectorAll("[data-rmode]").forEach((b) => {
    b.addEventListener("click", () => {
      state.apiRespMode = b.dataset.rmode || "body";
      document.querySelectorAll("[data-rmode]").forEach((x) => x.classList.toggle("is-active", x === b));
      if (typeof renderApi === "function") renderApi(true);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (state.view === "api" && (e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      ensureApiModule().then(() => runApiLiveRequest());
    }
    if (e.key === "Escape") {
      closeAiMenu();
      $("apiPromptModal")?.classList.remove("is-open");
    }
  });

  // Standard audio player keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target && e.target.isContentEditable)) {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "/") {
      e.preventDefault();
      const target = state.view === "reciter" ? $("surahSearch") : $("reciterSearch");
      if (target) { target.focus(); target.select(); }
      return;
    }
    if (e.code === "Space" || e.key === "k" || e.key === "K") {
      e.preventDefault();
      if (state.view === "compare") $("abPlayBtn").click();
      else playBtn.click();
    } else if (state.view === "compare" && (e.key === "a" || e.key === "A" || e.key === "1")) {
      e.preventDefault();
      player.switchABMode("restored");
    } else if (state.view === "compare" && (e.key === "b" || e.key === "B" || e.key === "2")) {
      e.preventDefault();
      player.switchABMode("original");
      startABVisualizer();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (state.view === "compare") {
        const dur = player.abAudio.duration || 0;
        if (dur > 0) player.seekAB(Math.min(dur - 0.5, (player.abAudio.currentTime || 0) + 5));
      } else if (e.shiftKey) {
        $("nextBtn").click();
      } else if (player.audio.duration) {
        player.seek(Math.min(player.audio.duration, (player.audio.currentTime || 0) + 10));
      }
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      if (state.view === "compare") {
        player.seekAB(Math.max(0, (player.abAudio.currentTime || 0) - 5));
      } else if (e.shiftKey) {
        $("prevBtn").click();
      } else if (player.audio.duration) {
        player.seek(Math.max(0, (player.audio.currentTime || 0) - 10));
      }
    } else if ((e.key === "m" || e.key === "M") && state.view !== "compare") {
      player.audio.muted = !player.audio.muted;
      showToast(player.audio.muted ? t("mutedToast") : t("unmutedToast"));
    } else if ((e.key === "l" || e.key === "L") && state.view !== "compare") {
      $("loopBtn").click();
    }
  });
}

function readCachedCatalogSync() {
  try {
    const raw = safeGet("l2q_catalog_cache");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.reciters) && parsed.reciters.length) {
        return parsed;
      }
    }
  } catch (_) {}
  return null;
}

async function fetchLiveCatalog() {
  const catalogUrl = isHostedEdgeOrigin() ? "/api/v1/catalog.json" : `${CANONICAL_API_BASE}/api/v1/catalog.json`;
  try {
    const res = await fetch(catalogUrl);
    if (res.ok) {
      const live = await res.json();
      if (live && Array.isArray(live.reciters) && live.reciters.length) {
        try { safeSet("l2q_catalog_cache", JSON.stringify(live)); } catch (_) {}
        return live;
      }
    }
  } catch (_) {}
  return null;
}

function hydrateFromCatalog(catalog) {
  if (catalog && Array.isArray(catalog.reciters)) {
    for (const r of catalog.reciters) {
      if (r && r.name_en) r.name_en = normalizeDisplayNameEn(r.name_en);
    }
  }
  state.catalog = catalog;
  const defRec = getReciterById(catalog.default_reciter_id) || catalog.reciters[0];
  if (!state.compareReciterId || !getReciterById(state.compareReciterId)) {
    state.compareReciterId = defRec.id;
  }
  if (!state.apiReciterId || !getReciterById(state.apiReciterId)) {
    state.apiReciterId = defRec.id;
  }
  if (catalog.default_surah && !state.compareSurah) {
    state.compareSurah = catalog.default_surah;
  }
  applyLang();

  // Support clean SPA paths (/reciter, /reciter/surah, /compare/..., /api/...) + legacy query links
  const handledDeepRoute = applyRouteFromLocation({ isInitial: true });
  if (!handledDeepRoute) {
    try {
      const prevSaved = JSON.parse(safeGet("l2q_last") || "null");
      if (prevSaved && prevSaved.recId && prevSaved.num) {
        state.resumeCandidate = prevSaved;
      }
    } catch (_) {}
    renderResumeBar();
    if (!state.didAutoStart) {
      state.didAutoStart = true;
      const introRec = getReciterById("islam-sobhi") || getReciterById("islam-sobhi-murattal-hafs") || defRec;
      if (introRec) {
        const introAvail = getAvailableSurahs(introRec);
        const introSurah = introAvail.includes(20) ? 20 : introAvail[0];
        playSurah(introRec, introSurah, 0, { autoplay: true });
      }
    }
  }
}

async function init() {
  // Kick off live catalog fetch immediately on millisecond 0 (reuses <link rel="preload">)
  const liveCatalogPromise = fetchLiveCatalog();

  if (location.hash === "#/" || location.hash === "#") {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
  }
  applyTheme();
  preActivateInitialView();
  initCustomSelects();
  bindEvents();

  if ("serviceWorker" in navigator && (location.hostname === "listen2quran.app" || location.hostname === "listen2quraan.pages.dev")) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }

  const cached = readCachedCatalogSync();
  if (cached) {
    // Returning visitor: 0 ms instant paint from cached catalog, quiet background refresh
    hydrateFromCatalog(cached);
    liveCatalogPromise.then((fresh) => {
      if (!fresh) return;
      if (Array.isArray(fresh.reciters)) {
        for (const r of fresh.reciters) {
          if (r && r.name_en) r.name_en = normalizeDisplayNameEn(r.name_en);
        }
      }
      const timingSig = (r) => r
        ? `${r.has_timing ? 1 : 0}:${(r.timing_available_surahs || []).join(",")}`
        : "";
      const prevPlayingTiming = timingSig(state.playingReciter);
      const prevSig = `${state.catalog.version}|${state.catalog.updated || state.catalog.updated_at}|${state.catalog.reciters.length}`;
      const nextSig = `${fresh.version}|${fresh.updated || fresh.updated_at}|${fresh.reciters.length}`;
      state.catalog = fresh;
      if (state.viewedReciter) {
        state.viewedReciter = getReciterById(state.viewedReciter.id) || state.viewedReciter;
      }
      if (state.playingReciter) {
        state.playingReciter = getReciterById(state.playingReciter.id) || state.playingReciter;
      }
      const nextPlayingTiming = timingSig(state.playingReciter);
      if (prevSig !== nextSig || prevPlayingTiming !== nextPlayingTiming) {
        if (state.playingReciter && state.playerActive && state.currentSurah) {
          quranTimeline.syncTrack(state.playingReciter, state.currentSurah);
        }
        applyLang();
      }
    });
    return;
  }

  // First-time cold start: render shell UI immediately (0 ms) while live catalog finishes loading
  applyLang();
  const fresh = await liveCatalogPromise;
  if (fresh) {
    hydrateFromCatalog(fresh);
  } else if ($("reciterGrid")) {
    $("reciterGrid").innerHTML = `<div class="empty-state">${state.lang === "ar" ? "تعذر تحميل قائمة القراء. تحقق من الاتصال ثم أعد المحاولة." : "Unable to load catalog. Check your connection and reload."}</div>`;
  }
}

init();

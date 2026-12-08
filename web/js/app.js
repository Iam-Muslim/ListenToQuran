function safeGet(k, fb = null) {
  try { const v = safeGet(k); return v === null ? fb : v; } catch (_) { return fb; }
}
function safeSet(k, v) {
  try { safeSet(k, v); } catch (_) {}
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

class QuranAudioEngine {
  constructor() {
    this.audio = new Audio();
    this.audio.preload = "metadata";

    // Dual-deck synchronized A/B engine (equal-power Web Audio crossfade + dual analysers + level match)
    this.abRestored = new Audio();
    this.abRestored.crossOrigin = "anonymous";
    this.abRestored.preload = "metadata";

    this.abOriginal = new Audio();
    this.abOriginal.crossOrigin = "anonymous";
    this.abOriginal.preload = "metadata";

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

  get abAudio() {
    return this.abMode === "original" && this.abUrls.original ? this.abOriginal : this.abRestored;
  }

  _bindABDeckEvents() {
    const syncPlayingDeck = (deckName) => {
      const isActiveDeck = (deckName === "original") === (this.abMode === "original");
      if (isActiveDeck) this.onABStateChange?.();
    };

    const onDeckReady = (deckName) => {
      this.abReady[deckName] = true;
      this.abError[deckName] = false;
      const deck = deckName === "original" ? this.abOriginal : this.abRestored;
      const other = deckName === "original" ? this.abRestored : this.abOriginal;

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
        const other = deckName === "original" ? this.abRestored : this.abOriginal;
        if (!other.paused) other.pause();
      }
      syncPlayingDeck(deckName);
    };

    const onDeckPlaying = (deckName) => {
      const isActiveDeck = (deckName === "original") === (this.abMode === "original");
      if (isActiveDeck && this.abActive) {
        const active = deckName === "original" ? this.abOriginal : this.abRestored;
        const other = deckName === "original" ? this.abRestored : this.abOriginal;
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

    this.abOriginal.addEventListener("canplay", () => onDeckReady("original"));
    this.abOriginal.addEventListener("loadedmetadata", () => this.onABStateChange?.());
    this.abOriginal.addEventListener("waiting", () => onDeckWaiting("original"));
    this.abOriginal.addEventListener("playing", () => onDeckPlaying("original"));
    this.abOriginal.addEventListener("pause", () => syncPlayingDeck("original"));
    this.abOriginal.addEventListener("ended", () => {
      if (this.abMode === "original") this.stopAB();
    });
    this.abOriginal.addEventListener("timeupdate", () => handleTime("original", this.abOriginal));
    this.abOriginal.addEventListener("error", () => {
      if (!this._abCorsFallbackOrig && this.abOriginal.crossOrigin && !this._abNodes) {
        this._abCorsFallbackOrig = true;
        this._abGraphFailed = true;
        this.abOriginal.removeAttribute("crossorigin");
        this.abOriginal.crossOrigin = null;
        this.abOriginal.src = this.abUrls.original;
        this.abOriginal.load();
        return;
      }
      this.abError.original = true;
      this.abReady.original = false;
      if (this.abPendingMode === "original") this._clearPendingMode();
      this.onABStateChange?.();
    });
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
      anaRest.fftSize = 256;
      anaRest.smoothingTimeConstant = 0.78;
      anaOrig.fftSize = 256;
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

      // Pre-gain analysers allow live dual-overlay spectrum + vocal loudness matching
      srcRest.connect(anaRest);
      anaRest.connect(gainRest);
      gainRest.connect(trimRest);
      trimRest.connect(masterGain);

      srcOrig.connect(anaOrig);
      anaOrig.connect(gainOrig);
      gainOrig.connect(trimOrig);
      trimOrig.connect(masterGain);

      masterGain.connect(ctx.destination);

      this._abCtx = ctx;
      this._abNodes = { anaRest, anaOrig, gainRest, gainOrig, trimRest, trimOrig, masterGain };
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
      const active = isOrig ? this.abOriginal : this.abRestored;
      const inactive = isOrig ? this.abRestored : this.abOriginal;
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
    if (this.audio.src !== url) this.audio.src = url;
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
    return this.audio.play();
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
      this.abOriginal.src = this.abUrls.original;
      this.abOriginal.currentTime = 0;
      this.abOriginal.load();
    } else {
      this.abOriginal.removeAttribute("src");
    }
    this.onABStateChange?.();
  }

  async toggleABPlay() {
    this.audio.pause();
    const active = this.abAudio;
    const secondary = this.abMode === "original" ? this.abRestored : this.abOriginal;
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
        this.onABStateChange?.();
        throw err;
      }
    } else {
      this.abActive = false;
      this._stopDriftSync();
      this.abRestored.pause();
      this.abOriginal.pause();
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

    const outgoing = this.abMode === "original" ? this.abOriginal : this.abRestored;
    const incoming = mode === "original" ? this.abOriginal : this.abRestored;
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
    const dOrig = this.abUrls.original && Number.isFinite(this.abOriginal.duration) ? this.abOriginal.duration : Infinity;
    const maxSafe = Math.min(dRest, dOrig);
    const clamped = Number.isFinite(maxSafe) ? Math.max(0, Math.min(maxSafe - 0.15, sec)) : Math.max(0, sec);
    if (this.abRestored.readyState >= 1 && Number.isFinite(this.abRestored.duration)) {
      try { this.abRestored.currentTime = Math.min(this.abRestored.duration - 0.05, clamped); } catch (_) {}
    }
    if (this.abUrls.original && this.abOriginal.readyState >= 1 && Number.isFinite(this.abOriginal.duration)) {
      try { this.abOriginal.currentTime = Math.min(this.abOriginal.duration - 0.05, clamped); } catch (_) {}
    }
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

    const calcRms = (ana, buf) => {
      ana.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.sqrt(sum / buf.length);
      const db = rms > 0.00015 ? 20 * Math.log10(rms) : -72;
      const pct = rms < 0.003 ? 0 : Math.max(0, Math.min(100, Math.pow((rms - 0.003) / 0.34, 0.65) * 100));
      return { rms, db, pct };
    };

    const rest = calcRms(anaRest, this._abRestTimeBuf);
    const orig = this.abUrls.original ? calcRms(anaOrig, this._abOrigTimeBuf) : { rms: 0, db: -72, pct: 0 };
    this._updateLevelMatchTrim(rest.rms, orig.rms);
    return {
      freqRest: this._abFreqRestBuf,
      freqOrig: this.abUrls.original ? this._abFreqOrigBuf : null,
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
    this.abRestored.pause();
    this.abOriginal.pause();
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

const CANONICAL_API_BASE = "https://listen2quraan.pages.dev";
const SOURCE_DATASET_URL = "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text";
const SVG_PLAY = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const SVG_PAUSE = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
const SVG_DL = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>';
const SVG_BM = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
const SVG_BM_FILL = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
const SVG_LAMP_ON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e6be6a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>';
const SVG_LAMP_OFF = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
const SVG_SPINNER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';

const FALLBACK_CATALOG = {"api_version": "1.1", "project": "Listen2Quran", "domain": "https://listen2quran.app", "catalog_source": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/catalog.json", "updated_at": "2026-12-07", "default_reciter_id": "yasser-al-dosari", "default_surah": 76, "reciters": [{"id": "yasser-al-dosari-murattal-hafs", "published": true, "recommended": true, "version": "1.7", "name_en": "Yasser Al-Dosari", "name_ar": "ياسر الدوسري", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Yasser_Ad_Dussary_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Yasser_Ad_Dussary_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Yasser_Ad_Dussary_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Yasser_Ad_Dussary_Murattal", "download_all_zip_url": null, "original_source_name": "Quran.com", "original_source_page": "https://quran.com/reciters/174", "original_base_url": "https://download.quranicaudio.com/quran/yasser_ad-dussary", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/89", "slug": "yasser-al-dosari", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Yasser_Ad_Dussary_Murattal", "is_default": true, "channels": 1, "stream_available_surahs": [1, 13, 15, 25, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "islam-sobhi-murattal-hafs", "published": true, "recommended": true, "version": "1.7", "name_en": "Islam Sobhi", "name_ar": "إسلام صبحي", "country_en": "Egypt", "country_ar": "مصر", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "teal", "surah_count": 100, "available_surahs": [1, 8, 10, 12, 13, 14, 15, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 38, 41, 42, 43, 44, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/islam-sobhi/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/206", "slug": "islam-sobhi", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "teal", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 14, 15, 30, 31, 32, 35, 36, 38, 41, 44, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "mishary-alafasi-murattal-hafs", "published": true, "recommended": true, "version": "1.7", "name_en": "Mishary Rashid Alafasy", "name_ar": "مشاري راشد العفاسي", "country_en": "Kuwait", "country_ar": "الكويت", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Mishary_Alafasi_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mishary_Alafasi_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mishary_Alafasi_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Mishary_Alafasi_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/mishary-alafasy/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/118", "slug": "mishary-alafasi", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mishary_Alafasi_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 15, 25, 30, 31, 32, 34, 35, 36, 38, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "husary-murattal-hafs", "published": true, "recommended": true, "version": "1.7", "name_en": "Mahmoud Khalil Al-Husary", "name_ar": "محمود خليل الحصري", "country_en": "Egypt", "country_ar": "مصر", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "indigo", "surah_count": 110, "available_surahs": [1, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Mahmoud_Khalil_Al-Husary_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mahmoud_Khalil_Al-Husary_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mahmoud_Khalil_Al-Husary_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Mahmoud_Khalil_Al-Husary_Murattal", "download_all_zip_url": null, "original_source_name": "Quran.com", "original_source_page": "https://quran.com/reciters/6", "original_base_url": "https://download.quranicaudio.com/qdc/khalil_al_husary/murattal", "original_format": "mp3", "original_pad": 0, "timing_base_url": "https://api.quran.com/api/v4/chapter_recitations/6", "slug": "husary", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "indigo", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mahmoud_Khalil_Al-Husary_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 15, 31, 32, 35, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "hatem-farid-murattal-hafs", "published": true, "recommended": true, "version": "1.7", "name_en": "Hatem Farid Alwaer", "name_ar": "حاتم فريد الواعر", "country_en": "Egypt", "country_ar": "مصر", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "amber", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Hatem_Fareed_Alwaer_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Hatem_Fareed_Alwaer_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Hatem_Fareed_Alwaer_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Hatem_Fareed_Alwaer_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/hatem-waer/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/142", "slug": "hatem-farid", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "amber", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Hatem_Fareed_Alwaer_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "ahmad-al-ajmy-murattal-hafs", "published": true, "recommended": true, "version": "1.7", "name_en": "Ahmad Al-Ajmy", "name_ar": "أحمد العجمي", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "indigo", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Ahmad_Al-Ajmy_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Ahmad_Al-Ajmy_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Ahmad_Al-Ajmy_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Ahmad_Al-Ajmy_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/ahmad-ajmi/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/5", "slug": "ahmad-al-ajmy", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "indigo", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Ahmad_Al-Ajmy_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 30, 31, 32, 35, 36, 41, 42, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "mohammed-al-lohaidan-murattal-hafs", "published": true, "recommended": true, "version": "1.7", "name_en": "Mohammed Al-Lohaidan", "name_ar": "محمد اللحيدان", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "slate", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Mohammed_Al-Lohaidan_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohammed_Al-Lohaidan_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohammed_Al-Lohaidan_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Mohammed_Al-Lohaidan_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/muhammad-luhaidan/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/102", "slug": "mohammed-al-lohaidan", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "slate", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohammed_Al-Lohaidan_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 25, 30, 31, 32, 34, 35, 36, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "raad-al-kurdi-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Raad Al Kurdi", "name_ar": "رعد محمد الكردي", "country_en": "Iraq", "country_ar": "العراق", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "amber", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Raad_Al_Kurdi_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Raad_Al_Kurdi_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Raad_Al_Kurdi_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Raad_Al_Kurdi_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/raad-kurdi/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/184", "slug": "raad-al-kurdi", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "amber", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Raad_Al_Kurdi_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 15, 31, 32, 35, 36, 38, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "maher-al-muaiqly", "published": true, "recommended": false, "version": "1.7", "name_en": "Maher Al-Muaiqly", "name_ar": "ماهر المعيقلي", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Maher_Al_Meaqli_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Maher_Al_Meaqli_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Maher_Al_Meaqli_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Maher_Al_Meaqli_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net/eng/maher", "original_base_url": "https://cdn.mp3quran.net/audio/maher-muaiqly/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/97", "slug": "maher-al-muaiqly", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Maher_Al_Meaqli_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 23, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "minshawi-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Mohamed Siddiq al-Minshawi", "name_ar": "محمد صديق المنشاوي", "country_en": "Egypt", "country_ar": "مصر", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "slate", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Mohamed_Siddiq_al-Minshawi_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohamed_Siddiq_al-Minshawi_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohamed_Siddiq_al-Minshawi_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Mohamed_Siddiq_al-Minshawi_Murattal", "download_all_zip_url": null, "original_source_name": "Quran.com", "original_source_page": "https://quran.com/reciters/9", "original_base_url": "https://download.quranicaudio.com/qdc/siddiq_minshawi/murattal", "original_format": "mp3", "original_pad": 0, "timing_base_url": "https://api.quran.com/api/v4/chapter_recitations/9", "slug": "minshawi", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "slate", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohamed_Siddiq_al-Minshawi_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 23, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "nasser-alqatami-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Nasser Alqatami", "name_ar": "ناصر القطامي", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Nasser_Alqatami_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Nasser_Alqatami_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Nasser_Alqatami_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Nasser_Alqatami_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/nasser-qatami/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/83", "slug": "nasser-alqatami", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Nasser_Alqatami_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 15, 25, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "fares-abbad-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Fares Abbad", "name_ar": "فارس عباد", "country_en": "Yemen", "country_ar": "اليمن", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "slate", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Fares_Abbad_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Fares_Abbad_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Fares_Abbad_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Fares_Abbad_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/fares-abbad/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/78", "slug": "fares-abbad", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "slate", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Fares_Abbad_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 25, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "abu-bakr-al-shatri-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Abu Bakr al-Shatri", "name_ar": "أبو بكر الشاطري", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Abu_Bakr_al-Shatri_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Abu_Bakr_al-Shatri_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Abu_Bakr_al-Shatri_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Abu_Bakr_al-Shatri_Murattal", "download_all_zip_url": null, "original_source_name": "Quran.com", "original_source_page": "https://quran.com/reciters/4", "original_base_url": "https://download.quranicaudio.com/qdc/abu_bakr_shatri/murattal", "original_format": "mp3", "original_pad": 0, "timing_base_url": "https://api.quran.com/api/v4/chapter_recitations/4", "slug": "abu-bakr-al-shatri", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Abu_Bakr_al-Shatri_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 25, 29, 30, 31, 32, 34, 35, 36, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "bandar-balilah-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Bandar Balilah", "name_ar": "بندر بليلة", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "amber", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Bandar_Balilah_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Bandar_Balilah_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Bandar_Balilah_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Bandar_Balilah_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/bandar-baleela/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/181", "slug": "bandar-balilah", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "amber", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Bandar_Balilah_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 15, 19, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "mohammed-ayyub-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Mohammed Ayyub", "name_ar": "محمد أيوب", "country_en": "Saudi Arabia", "country_ar": "السعودية", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "indigo", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Mohammed_Ayyub_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohammed_Ayyub_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohammed_Ayyub_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Mohammed_Ayyub_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": "https://cdn.mp3quran.net/audio/muhammad-ayyub/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/104", "slug": "mohammed-ayyub", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "indigo", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mohammed_Ayyub_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 15, 19, 25, 30, 31, 32, 34, 35, 36, 38, 41, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "muhammad-ahmed-badr-murattal-hafs", "published": true, "recommended": false, "version": "1.7", "name_en": "Muhammad Ahmed Badr", "name_ar": "محمد أحمد بدر", "country_en": "Egypt", "country_ar": "مصر", "rewaya_en": "Hafs 'an Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "teal", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Muhammad_Ahmed_Badr", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Muhammad_Ahmed_Badr", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Muhammad_Ahmed_Badr/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Muhammad_Ahmed_Badr", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": "https://mp3quran.net", "original_base_url": null, "original_format": "mp3", "original_pad": 3, "timing_base_url": null, "slug": "muhammad-ahmed-badr", "rewayah": "Hafs 'an Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "teal", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Muhammad_Ahmed_Badr", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "mansour-al-salemi", "published": true, "recommended": false, "version": "1.7", "name_en": "Mansour Al Salemi", "name_ar": "منصور السالمي", "country_en": "", "country_ar": "", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 100, "available_surahs": [1, 8, 13, 14, 15, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/Mansour_Al-Salemi_Rewayat_Hafs_A_n_Assem_-_Murattal", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mansour_Al-Salemi_Rewayat_Hafs_A_n_Assem_-_Murattal", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mansour_Al-Salemi_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Mansour_Al-Salemi_Rewayat_Hafs_A_n_Assem_-_Murattal", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": null, "original_base_url": "https://cdn.mp3quran.net/audio/mansour-salimi/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/199", "slug": "mansour-al-salemi", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/Mansour_Al-Salemi_Rewayat_Hafs_A_n_Assem_-_Murattal", "is_default": false, "channels": 1, "stream_available_surahs": [1, 15, 31, 32, 38, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "abdullah-al-juhany", "published": true, "recommended": false, "version": "1.7", "name_en": "abdullah al juhany", "name_ar": "عبدالله عواد الجهني", "country_en": "", "country_ar": "", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/abdullah_al_juhany", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/abdullah_al_juhany", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/abdullah_al_juhany/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/abdullah_al_juhany", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": null, "original_base_url": "https://cdn.mp3quran.net/audio/abdullah-juhani/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/60", "slug": "abdullah-al-juhany", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/abdullah_al_juhany", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 21, 23, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "abdulrahman-al-sudais", "published": true, "recommended": false, "version": "1.7", "name_en": "abdulrahman al sudais", "name_ar": "عبدالرحمن السديس", "country_en": "", "country_ar": "", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 114, "available_surahs": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/abdulrahman_al_sudais", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/abdulrahman_al_sudais", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/abdulrahman_al_sudais/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/abdulrahman_al_sudais", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": null, "original_base_url": "https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/52", "slug": "abdulrahman-al-sudais", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/abdulrahman_al_sudais", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 23, 25, 27, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "ali-al-hudhaify", "published": true, "recommended": false, "version": "1.7", "name_en": "ali al hudhaify", "name_ar": "علي بن عبدالرحمن الحذيفي", "country_en": "", "country_ar": "", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 108, "available_surahs": [1, 5, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/ali_al_hudhaify", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/ali_al_hudhaify", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/ali_al_hudhaify/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/ali_al_hudhaify", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": null, "original_base_url": "https://cdn.mp3quran.net/audio/ali-hudhaifi/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/72", "slug": "ali-al-hudhaify", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/ali_al_hudhaify", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 23, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "ali-jaber", "published": true, "recommended": false, "version": "1.7", "name_en": "ali jaber", "name_ar": "علي جابر", "country_en": "", "country_ar": "", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 110, "available_surahs": [1, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/ali_jaber", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/ali_jaber", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/ali_jaber/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/ali_jaber", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": null, "original_base_url": "https://cdn.mp3quran.net/audio/ali-jaber/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/74", "slug": "ali-jaber", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/ali_jaber", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "idrees-abkar", "published": true, "recommended": false, "version": "1.7", "name_en": "idrees abkar", "name_ar": "إدريس أبكر", "country_en": "", "country_ar": "", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 100, "available_surahs": [1, 8, 13, 14, 15, 19, 20, 21, 22, 23, 24, 25, 26, 27, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/idrees_abkar", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/idrees_abkar", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/idrees_abkar/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/idrees_abkar", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": null, "original_base_url": "https://cdn.mp3quran.net/audio/idrees-abkar/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/12", "slug": "idrees-abkar", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/idrees_abkar", "is_default": false, "channels": 1, "stream_available_surahs": [1, 31, 32, 36, 38, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}, {"id": "mahmoud-ali-al-banna", "published": true, "recommended": false, "version": "1.7", "name_en": "mahmoud ali al banna", "name_ar": "محمود علي البنا", "country_en": "", "country_ar": "", "rewaya_en": "Hafs 'an 'Asim", "rewaya_ar": "حفص عن عاصم", "style_en": "Murattal", "style_ar": "مرتل", "tone": "emerald", "surah_count": 100, "available_surahs": [1, 8, 13, 14, 15, 19, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114], "restoration_engine": "SAWT V6.2 Pro (48 kHz)", "sample_rate_hz": 48000, "master_format": "flac", "stream_format": "m4a", "hf_folder": "Restored-Audios/mahmoud_ali_al_banna", "master_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/mahmoud_ali_al_banna", "stream_base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/mahmoud_ali_al_banna/m4a", "hf_tree_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/mahmoud_ali_al_banna", "download_all_zip_url": null, "original_source_name": "MP3Quran", "original_source_page": null, "original_base_url": "https://cdn.mp3quran.net/audio/mahmoud-banna/r1", "original_format": "mp3", "original_pad": 3, "timing_base_url": "https://api-staging.mp3quran.net/v4/recitations/116", "slug": "mahmoud-ali-al-banna", "rewayah": "Hafs 'an 'Asim", "rewayah_ar": "حفص عن عاصم", "style": "Murattal", "theme": "emerald", "base_url": "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/mahmoud_ali_al_banna", "is_default": false, "channels": 1, "stream_available_surahs": [1, 13, 14, 15, 19, 25, 29, 30, 31, 32, 34, 35, 36, 37, 38, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114]}], "version": "1.7", "updated": "2026-12-07"};

const I18N = {
  en: {
    brand: "Listen2Quran",
    statReciters: "Reciters",
    statSurahs: "Restored Surahs",
    navReciters: "Reciters",
    navCompare: "Before & After",
    navApi: "API",
    dirTitle: "Listen to the Great Quran",
    dirSub: "Unlike standard audio files shared online, these recordings are cleaned from microphone hiss, hum, and background noise—so you hear the reciter's voice clearly and comfortably.",
    heroCompareBtn: "Hear the Difference",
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
    dirSub: "بخلاف التسجيلات المنتشرة على الإنترنت، نُقّيت هذه الملفات الصوتية من ضوضاء التسجيل والتشويش الخلفي، لتسمع صوت القارئ بوضوحٍ تام وراحة للأذن.",
    heroCompareBtn: "اسمع الفرق",
    searchReciters: "ابحث عن قارئ...",
    resumeFrom: "استكمل من",
    resume: "متابعة",
    recommended: "مُختار",
    surahsCount: "سورة",
    featureTitle: "اسمع الفرق بنفسك",
    featureDesc: "بدّل في اللحظة نفسها بين التسجيل الأصلي والملف الصوتي المُنقّى، أو اربط تطبيقك بواجهة API المجانية.",
    compareBtn: "قبل وبعد",
    apiBtn: "واجهة المطورين",
    backReciters: "← كل القراء",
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
  currentSurah: null,
  loop: false,
  bookmarks: (() => { try { return JSON.parse(safeGet("l2q_bookmarks", "[]")); } catch (_) { return []; } })(),
  reciterFilter: "all",
  reciterLimit: null,
  compareReciterId: null,
  compareSurah: 76,
  abLoading: false,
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
function getReciterById(id) {
  return (state.catalog?.reciters || []).find((r) => r.id === id || r.slug === id) || null;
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
    return `${serverBase}/${pad}?download=1`;
  }
  return getDirectStreamUrl(rec, num);
}
function getStreamUrl(rec, num) {
  // On Cloudflare Pages, /audio/<slug>/<pad> returns an edge-cached 302 directly to the signed CDN URL
  // (skipping the slow huggingface.co origin hop); locally or on fallback, use the direct URL.
  if (isHostedEdgeOrigin()) {
    const slug = rec.slug || rec.id;
    return `/audio/${slug}/${padSurah(num)}`;
  }
  return getDirectStreamUrl(rec, num);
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
  const tree = (rec.hf_tree_url || "").replace(/\/$/, "");
  if (tree) {
    if (tree.endsWith("/m4a")) return tree;
    return rec.stream_base_url ? `${tree}/m4a` : tree;
  }
  return rec.stream_base_url || "#";
}
function downloadSurahDirect(rec, num) {
  if (!rec || !num) return;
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
  if ($("footerDate") && state.catalog?.updated) {
    $("footerDate").textContent = `${t("footerUpdated")} ${state.catalog.updated}`;
  }
  safeSet("l2q_lang", state.lang);
  renderReciters();
  if (state.viewedReciter) renderReciterHeader();
  renderSurahs();
  renderPlayerUI();
  renderCompareSelectors();
  renderComparePresets();
  if (state.view === "compare") {
    drawABOverview(true);
    startABVisualizer();
  }
  updateCompareStatusUI();
  renderApiReciterSelect();
  if (state.view === "api") renderApi();
  renderResumeBar();
  updateHeroStats();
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
  const recs = state.catalog?.reciters || [];
  const totalSurahs = recs.reduce((sum, r) => sum + getAvailableSurahs(r).length, 0);
  if ($("statReciters")) $("statReciters").textContent = String(recs.length);
  if ($("statSurahs")) $("statSurahs").textContent = totalSurahs.toLocaleString();
}

function showView(view, opts = {}) {
  const prevView = state.view;
  if (prevView !== view && !opts._inVT && typeof document.startViewTransition === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.startViewTransition(() => showView(view, { ...opts, _inVT: true }));
    return;
  }
  state.view = view;
  document.body.classList.toggle("is-compare-view", view === "compare");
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
    if (abDecodeAbort) {
      try { abDecodeAbort.abort(); } catch (_) {}
      abDecodeAbort = null;
      abDecodeBusy = false;
    }
  }
  if (view === "compare") {
    if (!opts.preserveCompareSelection && state.playingReciter && state.currentSurah) {
      state.compareReciterId = state.playingReciter.id;
      state.compareSurah = state.currentSurah;
    }
    renderCompare();
    startABVisualizer();
  }
  if (view === "api") renderApi();
  if (!opts.fromPopState && prevView !== view) {
    try {
      try { history.pushState({ view, reciterId: state.viewedReciter?.id || null }, "", location.pathname + location.search); } catch (_) {}
    } catch (_) {}
  }
  window.scrollTo({ top: 0, behavior: "instant" });
}

function openReciter(recId) {
  const rec = getReciterById(recId);
  if (!rec) return;
  state.viewedReciter = rec;
  $("surahSearch").value = "";
  renderReciterHeader();
  renderSurahs();
  showView("reciter");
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

function buildReciterCard(rec, idx, isAr, appendedOrder) {
  const avail = getAvailableSurahs(rec);
  const card = document.createElement("article");
  const isRecPlaying = state.playerActive && state.playingReciter?.id === rec.id && !player.audio.paused;
  const animClass = appendedOrder >= 0 ? " is-appended" : " is-entering";
  card.className = "reciter-card" + (isRecPlaying ? " is-now-playing" : "") + animClass;
  if (appendedOrder >= 0) {
    card.style.setProperty("--a", String(Math.min(appendedOrder, 6)));
    card.addEventListener("animationend", () => {
      card.classList.remove("is-appended");
      card.style.willChange = "auto";
    }, { once: true });
  } else {
    card.style.setProperty("--i", String(Math.min(idx, 12)));
    card.addEventListener("animationend", () => {
      card.classList.remove("is-entering");
    }, { once: true });
  }
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  const [pTop, pBot] = getReciterPalette(rec);
  card.innerHTML = `
    <div class="nameplate" style="background: linear-gradient(155deg, ${pTop} 0%, ${pBot} 100%);">
      <div class="nameplate-ar" lang="ar" dir="rtl">${rec.name_ar}</div>
      <button type="button" class="quick-play-btn" aria-label="Play ${rec.name_en}">${isRecPlaying ? '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>' : SVG_PLAY}</button>
    </div>
    ${isAr ? "" : `<div class="reciter-name">${rec.name_en}</div>`}
    <div class="reciter-meta">${(isAr ? (rec.country_ar || rec.country) : (rec.country_en || rec.country)) || ""} · ${avail.length} ${t("surahsCount")}</div>
  `;
  card.querySelector(".quick-play-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    const targetNum = avail.includes(76) ? 76 : avail[0];
    playSurah(rec, targetNum);
  });
  card.addEventListener("click", () => openReciter(rec.id));
  card.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openReciter(rec.id); }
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
    return normalizeAr(`${r.name_en} ${r.name_ar} ${r.country_en} ${r.country_ar}`).includes(q);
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
  const words = rec.name_ar.trim().split(/\s+/);
  $("recCrest").textContent = words[words.length - 1] || rec.name_ar;
  $("recName").textContent = isAr ? rec.name_ar : rec.name_en;
  $("recSubtitle").textContent = `${(isAr ? (rec.country_ar || rec.country) : (rec.country_en || rec.country)) || ""} · ${isAr ? (rec.rewayah_ar || rec.rewayah || "حفص عن عاصم") : (rec.rewayah || "Hafs")} · ${avail.length} ${t("surahsCount")} · 48 kHz`;
  if ($("recDlAllBtn")) $("recDlAllBtn").href = getReciterDownloadAllUrl(rec);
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
  }
}

function renderSurahs() {
  const rec = state.viewedReciter;
  const container = $("surahContainer");
  if (!rec || !container) return;
  const isAr = state.lang === "ar";
  const availSet = new Set(getAvailableSurahs(rec));
  const q = normalizeAr($("surahSearch").value || "");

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
    row.querySelector(".bm-btn").addEventListener("click", (e) => {
      e.stopPropagation();
      toggleBookmark(rec.id, num);
      renderSurahs();
    });
    row.querySelector(".dl-btn").addEventListener("click", (e) => {
      e.stopPropagation();
    });
    row.addEventListener("click", () => playSurah(rec, num));
    row.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); playSurah(rec, num); }
    });
    frag.appendChild(row);
  });
  container.appendChild(frag);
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
        art.innerHTML = `<span>${first}</span><span>${last}</span>`;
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
  if (rec && num) {
    const s = SURAHS[num - 1];
    const surahTitle = `${num}. ${isAr ? s[1] : s[2]}`;
    const recName = isAr ? rec.name_ar : rec.name_en;
    document.title = isPlaying ? `▶ ${surahTitle} · ${recName}` : (isAr ? "استمع للقرآن - استمع إلى القرآن العظيم" : "Listen2Quran - Listen to the Great Quran");
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.metadata = new MediaMetadata({
          title: surahTitle,
          artist: recName,
          album: "Listen2Quran · 48 kHz Restored",
          artwork: [{ src: "/assets/logo.png?v=36", sizes: "192x192", type: "image/png" }],
        });
        navigator.mediaSession.playbackState = isPlaying ? "playing" : "paused";
      } catch (_) {}
    }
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
  if (state.view === "compare") renderCompare();
  renderPlayerUI();
  renderSurahs();
  const streamUrl = getStreamUrl(rec, num);
  const fallbackUrl = getFallbackAudioUrl(rec, num, false);
  try {
    await player.playTrack(streamUrl, startAt);
    state.pendingAutoplay = false;
    renderPlayerUI();
    renderSurahs();
  } catch (err) {
    if ((err && err.name === "AbortError") || state.currentSurah !== num || state.playingReciter !== rec) return;
    if (err && err.name === "NotAllowedError" && opts.autoplay) {
      state.pendingAutoplay = true;
      renderPlayerUI();
      return;
    }
    if (streamUrl !== fallbackUrl) {
      try {
        await player.playTrack(fallbackUrl, startAt);
        state.pendingAutoplay = false;
        renderPlayerUI();
        renderSurahs();
        return;
      } catch (fallbackErr) {
        if ((fallbackErr && fallbackErr.name === "AbortError") || state.currentSurah !== num || state.playingReciter !== rec) return;
        if (fallbackErr && fallbackErr.name === "NotAllowedError" && opts.autoplay) {
          state.pendingAutoplay = true;
          renderPlayerUI();
          return;
        }
      }
    }
    if (!opts.autoplay) showToast(t("audioError"));
  }
}

function stepSurah(delta) {
  const rec = state.playingReciter;
  if (!rec || !state.currentSurah) return;
  const avail = getAvailableSurahs(rec);
  const idx = avail.indexOf(state.currentSurah);
  if (idx < 0) return;
  const nextIdx = (idx + delta + avail.length) % avail.length;
  playSurah(rec, avail[nextIdx]);
}

// ── Compare Page (Fixed Audio + Live Status Pill + Zero Button Jumping) ──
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
}

let abVisRaf = 0;
let abVisColorBlend = 0;
const AB_PEAK_RATE = 24;        // 24 real PCM samples per second (~41.6 ms resolution)
const AB_WINDOW_SEC = 12;       // 6s past + 6s upcoming centered around the 50% playhead dot
const AB_MAX_DECODE_BYTES = 12 * 1024 * 1024; // Cap full PCM decode at 12 MB to keep mobile RAM/data light
const AB_PEAK_CACHE_MAX = 6;    // Bounded FIFO cache (max 6 tracks in memory)
const abPeakCache = new Map();  // url -> { peaks: Float32Array, overview: Float32Array, duration: number, speechRms: number }
let abLastOverviewKey = "";
let abLastCenterSec = -1;
let abDecodedRest = null;
let abDecodedOrig = null;
let abDecodeAbort = null;
let abDecodeBusy = false;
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
  const refCeiling = p95 * 1.12;
  const peaks = new Float32Array(totalSlots);
  for (let i = 0; i < totalSlots; i++) {
    const level = rawLevels[i];
    if (level < 0.0025) {
      peaks[i] = 0;
    } else {
      peaks[i] = Math.min(1, Math.pow((level - 0.0025) / refCeiling, 0.65));
    }
  }

  const speechRms = speechCount > 0 ? Math.sqrt(speechSumSq / speechCount) : 0;
  return { peaks, overview: buildPeakOverview(peaks), duration: dur, speechRms };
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
    const rData = abDecodedRest || await decodeTrackPeaks(restUrl, signal);
    if (signal.aborted) return;
    if (rData) {
      abDecodedRest = rData;
      abLastOverviewKey = "";
      if (state.view === "compare") {
        drawABOverview(true);
        startABVisualizer();
      }
    }
    const oData = origUrl ? (abDecodedOrig || await decodeTrackPeaks(origUrl, signal)) : null;
    if (signal.aborted) return;
    if (oData) abDecodedOrig = oData;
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

  if (decoded && decoded.overview) {
    const ov = decoded.overview;
    const step = usableW / ov.length;
    const barW = Math.max(1.5 * dpr, step * 0.62);
    const maxH = h * 0.78;
    for (let i = 0; i < ov.length; i++) {
      const ratio = i / (ov.length - 1);
      const played = ratio <= progress;
      const x = isRtl
        ? (w - padX - (i + 0.5) * step - barW * 0.5)
        : (padX + i * step + (step - barW) * 0.5);
      const val = ov[i];
      if (val <= 0.005) continue;
      const bh = Math.max(2 * dpr, val * maxH);
      const y = midY - bh * 0.5;
      ctx.fillStyle = played
        ? `rgba(${activeCol[0]}, ${activeCol[1]}, ${activeCol[2]}, 0.92)`
        : (isDark ? "rgba(255,255,255,0.2)" : "rgba(20,25,24,0.18)");
      ctx.fillRect(x, y, barW, bh);
    }
  } else {
    const fillW = usableW * progress;
    ctx.fillStyle = `rgba(${activeCol[0]}, ${activeCol[1]}, ${activeCol[2]}, 0.85)`;
    const rx = isRtl ? (w - padX - fillW) : padX;
    ctx.fillRect(rx, midY - 1.5 * dpr, fillW, 3 * dpr);
  }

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
      const sx = sweep * (w + 180 * dpr) - 90 * dpr;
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
    if (centerTimeEl && curSec !== abLastCenterSec) {
      abLastCenterSec = curSec;
      centerTimeEl.textContent = formatTime(curTime);
    }

    const activeDecoded = isOrig ? abDecodedOrig : abDecodedRest;

    const meter = isPlayingAB ? player.getABMeterData() : null;
    let liveAmp = 0;

    if (activeDecoded && activeDecoded.peaks.length) {
      // ── MODE A: 100% REAL DECODED PCM WAVEFORM (true audio + real pauses/silence!) ──
      const pxPerSec = w / AB_WINDOW_SEC;
      const barStep = pxPerSec / AB_PEAK_RATE;
      const barW = Math.max(2 * dpr, Math.min(4.5 * dpr, barStep * 0.58));
      const radius = barW * 0.5;
      const dir = isRtl ? -1 : 1;

      const halfSec = AB_WINDOW_SEC * 0.5;
      const minIdx = Math.max(0, Math.floor((curTime - halfSec) * AB_PEAK_RATE) - 1);
      const maxIdx = Math.min(activeDecoded.peaks.length - 1, Math.ceil((curTime + halfSec) * AB_PEAK_RATE) + 1);

      const curIdx = Math.min(activeDecoded.peaks.length - 1, Math.max(0, Math.round(curTime * AB_PEAK_RATE)));
      liveAmp = activeDecoded.peaks[curIdx] || 0;

      // Subtle second-tick markers along the bottom
      const firstSec = Math.max(0, Math.ceil(curTime - halfSec));
      const lastSec = Math.floor(curTime + halfSec);
      ctx.fillStyle = isDark ? "rgba(255,255,255,0.16)" : "rgba(20,25,24,0.18)";
      ctx.font = `${Math.round(9.5 * dpr)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = "center";
      for (let s = firstSec; s <= lastSec; s += 2) {
        const sx = centerX + dir * (s - curTime) * pxPerSec;
        if (sx < 26 * dpr || sx > w - 26 * dpr) continue;
        ctx.fillRect(Math.round(sx), h - 18 * dpr, Math.max(1, Math.round(dpr)), 4 * dpr);
        ctx.fillText(formatTime(s), sx, h - 5 * dpr);
      }

      for (let i = minIdx; i <= maxIdx; i++) {
        const sampleTime = i / AB_PEAK_RATE;
        const dt = sampleTime - curTime;
        const x = centerX + dir * dt * pxPerSec - barW * 0.5;
        if (x < -barW || x > w + barW) continue;

        const edgeDist = Math.abs(x + barW * 0.5 - centerX) / (w * 0.5);
        const edgeFade = Math.max(0, 1 - Math.pow(Math.max(0, (edgeDist - 0.72) / 0.28), 1.6));
        const isPast = dt <= 0;

        // Active deck REAL peak (true silence = 0px, pure flat baseline!)
        const val = activeDecoded.peaks[i];
        if (val > 0.005) {
          const barH = Math.max(2.5 * dpr, val * maxAmp * 2);
          const y = midY - barH * 0.5;
          const alpha = (isPast ? 0.96 : (isDark ? 0.34 : 0.28)) * edgeFade;
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha})`;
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
      const pastDir = isRtl ? 1 : -1;
      const scrollFrac = (isPlayingAB && abLiveLastTs) ? Math.min(1, (ts - abLiveLastTs) / AB_LIVE_MS) : 0;

      for (let i = 0; i < AB_LIVE_SLOTS; i++) {
        const dist = ((AB_LIVE_SLOTS - 1 - i) + scrollFrac) * step;
        if (dist > halfW) continue;
        const edgeFade = Math.max(0, 1 - Math.pow(dist / halfW, 1.8));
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
function getApiReciter(slugOrId) {
  if (!state.catalog || !state.catalog.reciters?.length) return null;
  return state.catalog.reciters.find((r) => (r.slug || r.id) === slugOrId || r.id === slugOrId) || state.catalog.reciters[0];
}

function getApiReciterTimingInfo(rec) {
  const hasTiming = Boolean(rec && (rec.timing_base_url || rec.has_timing));
  const provider = !hasTiming
    ? null
    : (rec.timing_provider || (String(rec.timing_base_url || "").includes("quran.com") ? "quran_com_v4" : "mp3quran_v4"));
  return { hasTiming, provider };
}

function buildApiAiPrompt(scope) {
  const base = CANONICAL_API_BASE;
  const totalRecs = state.catalog?.reciters?.length || 23;
  const ver = state.catalog?.version || "1.7";
  const top = `# Listen2Quran Open API
Base URL: ${base}
Auth & CORS: Free, keyless, Access-Control-Allow-Origin: *, HTTP 206 byte-range seeking.
Docs index: ${base}/llms.txt

## Integration Rules
- Always use ${base} as the permanent API base URL in production apps.
- Never hardcode Hugging Face URLs (${SOURCE_DATASET_URL}); always route through /api/v1/ and /audio/.
- Bootstrap once via GET /api/v1/catalog (~15 KB gzipped) and cache locally; poll GET /api/v1/health to check \`version\` (currently ${ver}).
- Always check \`reciter.available_surahs\` before requesting a surah.`;

  const audio = `
## Audio Endpoints (${totalRecs} reciters)
- GET /api/v1/catalog (?lang=en|ar) — All reciters, url_templates, and all 114 suwar in 1 call.
- GET /api/v1/reciters (?lang=en|ar&recommended=true&rewayah=hafs) — Reciter list with \`slug\`, \`available_surahs\`, \`stream_available_surahs\`, \`has_timing\`, \`timing_provider\`.
- GET /api/v1/reciters/{slug} — Reciter profile + \`audio_files[]\`.
- GET /api/v1/suwar — All 114 surahs (number, name_ar, name_en, ayahs).
- GET /api/v1/surah/{slug}/{surah} — Returns \`audio_url\`, \`stream_url\` (fast-start M4A), \`download_url\`, \`timing_url\`.
- GET|HEAD /audio/{slug}/{surah} — HTTP 302 redirect to fast-start .m4a (append .flac for lossless 48 kHz master, or ?download=1).
- GET /api/v1/health — \`{ status, version, updated, total_reciters, total_surahs }\`.`;

  const timing = `
## Timing & Sync Endpoints
- Always guard with \`reciter.has_timing\` before calling timing endpoints; unavailable reciters return HTTP 404 \`{ error: "timing_unavailable", has_timing: false }\`.
- GET /api/v1/timing/{slug}/{surah}?level=letter|word|ayah
  - \`mp3quran_v4\` -> \`data.letters[] = [ayah, word_idx, letter_idx, start_ms, end_ms, aligned, conf]\`
  - \`quran_com_v4\` -> \`data.timestamps[].segments[] = [word_idx, start_ms, end_ms]\`
- GET /api/v1/text/{surah} — Official Hafs Uthmani text (\`data.ayahs[] = [ayah, [[word_idx, uthmani, clean, global_id], ...]]\`) aligned 1-to-1 with timing indices.`;

  if (scope === "audio") return `${top}\n${audio}`;
  if (scope === "timing") return `${top}\n${timing}`;
  return `${top}\n${audio}\n${timing}`;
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
      pathHtml: "/api/v1/catalog",
      title: "Catalog",
      note: "All reciters, url_templates & 114 suwar in one ~15 KB call.",
      desc: "Fetch once on app startup and cache locally for 0 ms navigation. Poll /api/v1/health to check catalog version updates.",
      params: ["lang"],
      buildUrl: (p) => `${base}/api/v1/catalog${p.lang === "ar" ? "?lang=ar" : ""}`,
      sample: (p, rec) => {
        const ti = getApiReciterTimingInfo(rec);
        return {
          version: state.catalog.version || "1.7",
          updated: state.catalog.updated,
          base_url: base,
          url_templates: { audio: `${base}/audio/{slug}/{surah_padded}`, timing: `${base}/api/v1/timing/{slug}/{surah}?level=letter`, text: `${base}/api/v1/text/{surah}` },
          reciters: [{ slug: rec.slug || rec.id, name_en: rec.name_en, name_ar: rec.name_ar, surah_total: getAvailableSurahs(rec).length, stream_format: "m4a", has_timing: ti.hasTiming, timing_provider: ti.provider }],
          suwar: SURAHS.slice(0, 2).map(([number, name_ar, name_en, ayahs]) => ({ number, name_ar, name_en, ayahs })),
        };
      },
    },
    {
      id: "audio", group: "core", method: "AUDIO", badge: "is-audio",
      pathHtml: "/audio/<em>{slug}</em>/<em>{surah}</em>",
      title: "Audio Stream",
      note: "Edge HTTP 302 redirect to fast-start M4A (or .flac) with HTTP 206 seeking.",
      desc: "Pass directly to HTML5 <audio>, Flutter just_audio, ExoPlayer, or AVPlayer. Supports GET/HEAD, .flac lossless master, and ?download=1.",
      params: ["reciter", "surah", "format"],
      buildUrl: (p) => {
        const pad = padSurah(p.surah);
        return `${base}/audio/${p.reciter}/${pad}${p.format === "flac" ? ".flac" : ""}${p.format === "download" ? "?download=1" : ""}`;
      },
      sample: (p) => ({
        status: "302 Found",
        location: `${SOURCE_DATASET_URL}/resolve/main/.../${padSurah(p.surah)}.${p.format === "flac" ? "flac" : "m4a"}`,
        headers: { "Accept-Ranges": "bytes", "Access-Control-Allow-Origin": "*" },
      }),
    },
    {
      id: "timing", group: "core", method: "TIMING", badge: "is-timing",
      pathHtml: "/api/v1/timing/<em>{slug}</em>/<em>{surah}</em>",
      title: "Timing",
      note: "Millisecond timestamps synced 1-to-1 with /api/v1/text/{surah}.",
      desc: "Unified timing over MP3Quran v4 (letter/word/ayah) and Quran.com v4 (word). Guard with reciter.has_timing; returns 404 { has_timing: false } if unavailable.",
      params: ["reciter", "surah", "level"],
      schema: (rec) => {
        const ti = getApiReciterTimingInfo(rec);
        if (!ti.hasTiming) return `404 -> { "error": "timing_unavailable", "has_timing": false }`;
        return ti.provider === "quran_com_v4"
          ? `quran_com_v4 -> data.timestamps[].segments[] = [word_idx, start_ms, end_ms]`
          : `mp3quran_v4 -> data.letters[] = [ayah, word_idx, letter_idx, start_ms, end_ms, aligned, conf]`;
      },
      buildUrl: (p) => `${base}/api/v1/timing/${p.reciter}/${p.surah}?level=${p.level}`,
      sample: (p, rec) => {
        const ti = getApiReciterTimingInfo(rec);
        const slug = rec.slug || rec.id;
        if (!ti.hasTiming) return { error: "timing_unavailable", has_timing: false, reciter: slug, surah: Number(p.surah) };
        if (ti.provider === "quran_com_v4") {
          return { reciter: slug, surah: Number(p.surah), has_timing: true, provider: "quran_com_v4", granularity: "word", data: { timestamps: [{ verse_key: `${p.surah}:1`, timestamp_from: 0, timestamp_to: 4820, segments: [[1, 120, 940], [2, 940, 2110]] }] } };
        }
        return { reciter: slug, surah: Number(p.surah), has_timing: true, provider: "mp3quran_v4", granularity: p.level, data: { surah: Number(p.surah), letters: [[1, 1, 1, 120, 340, 1, 0.98], [1, 1, 2, 340, 560, 1, 1]] } };
      },
    },
    {
      id: "text", group: "core", method: "TEXT", badge: "is-timing",
      pathHtml: "/api/v1/text/<em>{surah}</em>",
      title: "Surah Text",
      note: "1-indexed ayah & word arrays matching /api/v1/timing/.",
      desc: "Official Hafs Uthmani surah text aligned 1-to-1 with timing tuples. Edge-cached for 7 days.",
      params: ["surah"],
      schema: () => `data.ayahs[] = [ayah_num, [[word_idx, uthmani, clean, global_id], ...]]`,
      buildUrl: (p) => `${base}/api/v1/text/${p.surah}`,
      sample: (p) => ({
        surah: Number(p.surah), provider: "mp3quran_v4",
        data: { ayahs: [[1, [[1, "بِسْمِ", "بسم", 1], [2, "ٱللَّهِ", "الله", 2], [3, "ٱلرَّحْمَٰنِ", "الرحمن", 3], [4, "ٱلرَّحِيمِ", "الرحيم", 4]]]] },
      }),
    },
    {
      id: "reciters", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/reciters",
      title: "Reciters",
      note: "Filter by ?lang=ar, ?recommended=true, or ?rewayah=hafs.",
      desc: "Returns all published reciters with slugs, available_surahs, and timing flags.",
      params: ["lang", "recommended"],
      buildUrl: (p) => {
        const qs = new URLSearchParams();
        if (p.lang === "ar") qs.set("lang", "ar");
        if (p.recommended) qs.set("recommended", "true");
        const q = qs.toString();
        return `${base}/api/v1/reciters${q ? "?" + q : ""}`;
      },
      sample: () => ({
        version: state.catalog.version || "1.7",
        total_reciters: state.catalog.reciters.length,
        reciters: state.catalog.reciters.slice(0, 3).map((r) => {
          const ti = getApiReciterTimingInfo(r);
          return { slug: r.slug || r.id, name_en: r.name_en, name_ar: r.name_ar, surah_total: getAvailableSurahs(r).length, has_timing: ti.hasTiming, timing_provider: ti.provider };
        }),
      }),
    },
    {
      id: "reciter", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/reciters/<em>{slug}</em>",
      title: "Reciter Details",
      note: "Full reciter metadata + audio_files[] manifest.",
      desc: "Look up any reciter by slug or id to retrieve their complete per-surah URL list.",
      params: ["reciter", "lang"],
      buildUrl: (p) => `${base}/api/v1/reciters/${p.reciter}${p.lang === "ar" ? "?lang=ar" : ""}`,
      sample: (p, rec) => {
        const slug = rec.slug || rec.id;
        const avail = getAvailableSurahs(rec);
        return {
          slug, name_en: rec.name_en, name_ar: rec.name_ar, server: `${base}/audio/${slug}/`, surah_total: avail.length,
          audio_files: avail.slice(0, 2).map((n) => ({ surah_number: n, name_en: SURAHS[n - 1][2], audio_url: `${base}/audio/${slug}/${padSurah(n)}`, download_url: `${base}/audio/${slug}/${padSurah(n)}?download=1` })),
        };
      },
    },
    {
      id: "suwar", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/suwar",
      title: "Suwar",
      note: "Arabic/English names and ayah counts (24h edge cache).",
      desc: "Static 114-surah reference list.",
      params: [],
      buildUrl: () => `${base}/api/v1/suwar`,
      sample: () => ({ total: 114, suwar: SURAHS.slice(0, 3).map(([number, name_ar, name_en, ayahs]) => ({ number, name_ar, name_en, ayahs })) }),
    },
    {
      id: "surah", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/surah/<em>{slug}</em>/<em>{surah}</em>",
      title: "Surah Info",
      note: "Single surah stream_url, master_url, download_url & timing_url.",
      desc: "Resolves all media and timing endpoints for one reciter + surah (1–114).",
      params: ["reciter", "surah"],
      buildUrl: (p) => `${base}/api/v1/surah/${p.reciter}/${p.surah}`,
      sample: (p, rec) => {
        const slug = rec.slug || rec.id;
        const num = Number(p.surah);
        const pad = padSurah(num);
        const s = SURAHS[num - 1] || SURAHS[0];
        const ti = getApiReciterTimingInfo(rec);
        return { reciter_slug: slug, surah_number: num, surah: { number: num, name_ar: s[1], name_en: s[2], ayahs: s[3] }, audio_url: `${base}/audio/${slug}/${pad}`, download_url: `${base}/audio/${slug}/${pad}?download=1`, timing_url: ti.hasTiming ? `${base}/api/v1/timing/${slug}/${num}` : null, sample_rate_hz: 48000, channels: 1 };
      },
    },
    {
      id: "health", group: "ref", method: "GET", badge: "",
      pathHtml: "/api/v1/health",
      title: "Health",
      note: "Lightweight version check for local cache invalidation.",
      desc: "Compare version against your cached /api/v1/catalog to refresh only when the catalog updates.",
      params: [],
      buildUrl: () => `${base}/api/v1/health`,
      sample: () => ({
        status: "ok", base_url: base, version: state.catalog.version || "1.7", updated: state.catalog.updated,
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
  if (ep.params.includes("level")) {
    rows.push(`<div class="api-param-row"><div class="api-param-info"><span class="api-param-name">level</span><span class="api-param-type">query · enum</span></div><div class="api-seg-mini">${["letter", "word", "ayah"].map((l) => `<button type="button" data-api-plevel="${l}" class="${state.apiParams.level === l ? "is-active" : ""}">${l}</button>`).join("")}</div></div>`);
  }
  if (ep.params.includes("format")) {
    rows.push(`<div class="api-param-row"><div class="api-param-info"><span class="api-param-name">mode</span><span class="api-param-type">stream / master</span></div><div class="api-seg-mini">${[["m4a", ".m4a"], ["flac", ".flac"], ["download", "?download=1"]].map(([k, lbl]) => `<button type="button" data-api-pfmt="${k}" class="${state.apiParams.format === k ? "is-active" : ""}">${lbl}</button>`).join("")}</div></div>`);
  }
  if (ep.params.includes("lang")) {
    rows.push(`<div class="api-param-row"><div class="api-param-info"><span class="api-param-name">lang</span><span class="api-param-type">query · en | ar</span></div><div class="api-seg-mini">${["en", "ar"].map((l) => `<button type="button" data-api-plang="${l}" class="${state.apiParams.lang === l ? "is-active" : ""}">${l}</button>`).join("")}</div></div>`);
  }
  if (ep.params.includes("recommended")) {
    rows.push(`<div class="api-param-row"><div class="api-param-info"><span class="api-param-name">recommended</span><span class="api-param-type">query · boolean</span></div><input id="apiPRecOnly" type="checkbox" ${state.apiParams.recommended ? "checked" : ""} /></div>`);
  }
  tbl.innerHTML = rows.join("");

  $("apiPRec")?.addEventListener("change", (e) => { state.apiParams.reciter = e.target.value; renderApi(true); });
  $("apiPSurah")?.addEventListener("input", (e) => { state.apiParams.surah = Math.max(1, Math.min(114, parseInt(e.target.value || "1", 10) || 1)); renderApi(true); });
  $("apiPRecOnly")?.addEventListener("change", (e) => { state.apiParams.recommended = e.target.checked; renderApi(true); });
  tbl.querySelectorAll("[data-api-plevel]").forEach((b) => b.addEventListener("click", () => { state.apiParams.level = b.dataset.apiPlevel; renderApi(); }));
  tbl.querySelectorAll("[data-api-pfmt]").forEach((b) => b.addEventListener("click", () => { state.apiParams.format = b.dataset.apiPfmt; renderApi(); }));
  tbl.querySelectorAll("[data-api-plang]").forEach((b) => b.addEventListener("click", () => { state.apiParams.lang = b.dataset.apiPlang; renderApi(); }));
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
    coreEl.innerHTML = renderGrp("core");
    if ($("apiRefEpList")) $("apiRefEpList").innerHTML = renderGrp("ref");
    if ($("apiMobileRail")) {
      const shortName = {
        catalog: "/catalog", audio: "/audio", timing: "/timing", text: "/text",
        reciters: "/reciters", reciter: "/reciters/{slug}", suwar: "/suwar", surah: "/surah", health: "/health"
      };
      $("apiMobileRail").innerHTML = endpoints.map((item) => `
        <button type="button" class="api-rail-chip ${item.badge}" data-api-ep="${item.id}" role="tab" aria-selected="false">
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
    let data = JSON.parse(rawText);
    if (data?.data?.letters?.length > 10) data = { ...data, data: { ...data.data, letters: [...data.data.letters.slice(0, 6), `... (${data.data.letters.length} tuples)`] } };
    else if (data?.suwar?.length > 8) data = { ...data, suwar: [...data.suwar.slice(0, 4), `... (114 suwar)`] };
    else if (data?.reciters?.length > 5 && ep.id === "catalog") data = { ...data, reciters: [...data.reciters.slice(0, 3), `... (${data.reciters.length} reciters)`] };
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
      btn.innerHTML = `<span>${o.textContent}</span>${SVG_CHECK}`;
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

function bindEvents() {
  $("brandBtn").addEventListener("click", () => { try { if (location.search) history.replaceState(null, "", location.pathname); } catch (_) {} showView("home"); });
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
    const dur = player.audio.duration || 0;
    const cur = player.audio.currentTime || 0;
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
      if (dur > 0 && b && b.length) bufPct = Math.min(100, (b.end(b.length - 1) / dur) * 100);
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
    renderSurahs();
  });
  $("loopBtn").addEventListener("click", () => {
    state.loop = !state.loop;
    player.audio.loop = state.loop;
    renderPlayerUI();
  });
  seekEl.addEventListener("input", (e) => {
    seekEl.style.setProperty("--seek-pct", (Number(e.target.value) / 10).toFixed(2) + "%");
    if (player.audio.duration) player.seek((Number(e.target.value) / 1000) * player.audio.duration);
  });
  $("playerDl")?.addEventListener("click", (e) => {
    if (!state.playingReciter || !state.currentSurah) return;
    e.preventDefault();
    downloadSurahDirect(state.playingReciter, state.currentSurah);
  });
  $("abShareBtn")?.addEventListener("click", () => {
    const rec = getReciterById(state.compareReciterId) || state.catalog?.reciters?.[0];
    if (!rec) return;
    const shareUrl = `${location.origin}${location.pathname}?view=compare&reciter=${encodeURIComponent(rec.id)}&surah=${state.compareSurah}`;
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
    const slug = state.playingReciter.slug || state.playingReciter.id;
    const shareOrigin = (location.hostname === "listen2quran.app" || location.hostname === "listen2quraan.pages.dev")
      ? location.origin
      : CANONICAL_API_BASE;
    const shareUrl = `${shareOrigin}/?reciter=${encodeURIComponent(slug)}&surah=${state.currentSurah}`;
    copyTextToClipboard(shareUrl).then((ok) => { if (ok) showToast(t("linkCopied")); });
  });

  document.querySelector(".player-meta")?.addEventListener("click", () => {
    if (!state.playingReciter) return;
    openReciter(state.playingReciter.id);
    setTimeout(() => {
      document.querySelector(".surah-card.is-playing")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
  });

  let lastWarmedNextKey = "";
  let lastSavedSec = -1;
  let lastTimeStr = "";
  const timeReadoutEl = $("timeReadout");
  player.audio.addEventListener("timeupdate", () => {
    const cur = player.audio.currentTime || 0;
    const dur = player.audio.duration || 0;
    const curSec = Math.floor(cur);
    const timeStr = `${formatTime(cur)} / ${formatTime(dur)}`;
    if (timeStr !== lastTimeStr) {
      lastTimeStr = timeStr;
      timeReadoutEl.textContent = timeStr;
    }
    if (dur > 0) seekEl.value = String(Math.round((cur / dur) * 1000));
    syncSeekFill();
    if (state.playingReciter && state.currentSurah && curSec > 3 && curSec % 5 === 0 && curSec !== lastSavedSec) {
      lastSavedSec = curSec;
      safeSet("l2q_last", JSON.stringify({ recId: state.playingReciter.id, num: state.currentSurah, time: curSec }));
    }
    // Zero-bandwidth next-surah edge pre-warm: 1 lightweight HEAD in the final 15s (0 audio bytes)
    if (!state.loop && isHostedEdgeOrigin() && state.playingReciter && state.currentSurah && dur > 0 && cur >= 2 && (dur - cur) <= 15) {
      const avail = getAvailableSurahs(state.playingReciter);
      const idx = avail.indexOf(state.currentSurah);
      if (idx >= 0 && avail.length > 1) {
        const nextNum = avail[(idx + 1) % avail.length];
        const slug = state.playingReciter.slug || state.playingReciter.id;
        const warmKey = `${slug}:${nextNum}`;
        if (lastWarmedNextKey !== warmKey) {
          lastWarmedNextKey = warmKey;
          fetch(`/audio/${slug}/${padSurah(nextNum)}`, { method: "HEAD", redirect: "manual" }).catch(() => {});
        }
      }
    }
  });
  player.audio.addEventListener("progress", syncSeekFill);
  player.audio.addEventListener("loadedmetadata", syncSeekFill);
  player.audio.addEventListener("waiting", () => setBuffering(true));
  player.audio.addEventListener("playing", () => { setBuffering(false); if (state.view === "reciter") renderSurahs(); });
  player.audio.addEventListener("canplay", () => setBuffering(false));
  player.audio.addEventListener("pause", () => { setBuffering(false); if (state.view === "reciter") renderSurahs(); });
  player.audio.addEventListener("error", () => setBuffering(false));
  player.audio.addEventListener("ended", () => { if (!state.loop) stepSurah(1); });
  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => playBtn.click());
      navigator.mediaSession.setActionHandler("pause", () => playBtn.click());
      navigator.mediaSession.setActionHandler("previoustrack", () => stepSurah(-1));
      navigator.mediaSession.setActionHandler("nexttrack", () => stepSurah(1));
    } catch (_) {}
  }

  // Compare Studio controls (dual-deck 0 ms crossfade + hold-to-peek + interactive canvas scrub)
  player.onABStateChange = () => updateCompareStatusUI();
  player.onABTimeUpdate = (cur, dur) => updateCompareProgressUI(cur, dur);

  $("compareReciterSel").addEventListener("change", (e) => {
    const wasPlaying = player.abActive && !player.abAudio.paused;
    state.compareReciterId = e.target.value;
    renderCompare();
    if (wasPlaying) player.toggleABPlay().catch(() => {});
  });
  $("compareSurahSel").addEventListener("change", (e) => {
    const wasPlaying = player.abActive && !player.abAudio.paused;
    state.compareSurah = Number(e.target.value);
    renderCompare();
    if (wasPlaying) player.toggleABPlay().catch(() => {});
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopABVisualizer();
    } else {
      if (player.abActive && player._abCtx && player._abCtx.state !== "running") {
        player._abCtx.resume().catch(() => {});
      }
      if (state.view === "compare") {
        drawABOverview(true);
        startABVisualizer();
      }
    }
  });
  $("abPlayBtn").addEventListener("click", async () => {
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
      const decoded = abDecodedRest || abDecodedOrig;
      const dur = (Number.isFinite(player.abAudio.duration) && player.abAudio.duration > 0)
        ? player.abAudio.duration
        : (decoded?.duration || 0);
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
      const decoded = abDecodedRest || abDecodedOrig;
      const dur = (Number.isFinite(player.abAudio.duration) && player.abAudio.duration > 0)
        ? player.abAudio.duration
        : (decoded?.duration || 0);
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
      const decoded = abDecodedRest || abDecodedOrig;
      const dur = (Number.isFinite(player.abAudio.duration) && player.abAudio.duration > 0)
        ? player.abAudio.duration
        : (decoded?.duration || 0);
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

  // Browser Back-button support
  window.addEventListener("popstate", (e) => {
    const st = e.state;
    if (!st || !st.view) {
      showView("home", { fromPopState: true });
      return;
    }
    if (st.view === "reciter" && st.reciterId) {
      const rec = getReciterById(st.reciterId);
      if (rec) {
        state.viewedReciter = rec;
        renderReciterHeader();
        renderSurahs();
        showView("reciter", { fromPopState: true });
        return;
      }
    }
    showView(st.view, { fromPopState: true, preserveCompareSelection: true });
  });

  // Developer API Page controls (2026 Pro Workbench)
  $("view-api")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-api-ep]");
    if (!btn) return;
    state.apiEndpoint = btn.dataset.apiEp;
    try {
      const u = new URL(location.href);
      u.searchParams.set("view", "api");
      u.searchParams.set("ep", state.apiEndpoint);
      history.replaceState(history.state, "", u.pathname + u.search);
    } catch (_) {}
    renderApi();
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
    copyTextToClipboard(buildApiAiPrompt("full")).then((ok) => { if (ok) showToast(t("copied")); });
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
      if (act === "copy-full") copyTextToClipboard(buildApiAiPrompt("full")).then((ok) => { if (ok) showToast(t("copied")); });
      if (act === "copy-audio") copyTextToClipboard(buildApiAiPrompt("audio")).then((ok) => { if (ok) showToast(t("copied")); });
      if (act === "copy-timing") copyTextToClipboard(buildApiAiPrompt("timing")).then((ok) => { if (ok) showToast(t("copied")); });
      if (act === "copy-llms") copyTextToClipboard(`${CANONICAL_API_BASE}/llms.txt`).then((ok) => { if (ok) showToast(t("copied")); });
      if (act === "preview") {
        if ($("apiModalPre")) $("apiModalPre").textContent = buildApiAiPrompt(state.apiModalScope);
        $("apiPromptModal")?.classList.add("is-open");
      }
    });
  });
  $("apiModalCloseBtn")?.addEventListener("click", () => $("apiPromptModal")?.classList.remove("is-open"));
  $("apiPromptModal")?.addEventListener("click", (e) => { if (e.target === $("apiPromptModal")) $("apiPromptModal").classList.remove("is-open"); });
  $("apiModalCopyBtn")?.addEventListener("click", () => {
    copyTextToClipboard(buildApiAiPrompt(state.apiModalScope)).then((ok) => { if (ok) showToast(t("copied")); });
  });
  document.querySelectorAll("[data-mscope]").forEach((b) => b.addEventListener("click", () => {
    state.apiModalScope = b.dataset.mscope;
    document.querySelectorAll("[data-mscope]").forEach((x) => x.classList.toggle("is-active", x === b));
    if ($("apiModalPre")) $("apiModalPre").textContent = buildApiAiPrompt(state.apiModalScope);
  }));
  $("apiSendBtn")?.addEventListener("click", runApiLiveRequest);
  document.querySelectorAll(".api-c-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      state.apiConsoleTab = tab.dataset.ctab || "response";
      document.querySelectorAll(".api-c-tab").forEach((x) => x.classList.toggle("is-active", x === tab));
      renderApi(true);
    });
  });
  document.querySelectorAll("[data-rmode]").forEach((b) => {
    b.addEventListener("click", () => {
      state.apiRespMode = b.dataset.rmode || "body";
      document.querySelectorAll("[data-rmode]").forEach((x) => x.classList.toggle("is-active", x === b));
      renderApi(true);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (state.view === "api" && (e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      runApiLiveRequest();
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
  return FALLBACK_CATALOG;
}

async function fetchLiveCatalog() {
  try {
    const catalogUrl = isHostedEdgeOrigin() ? "/api/v1/catalog" : (CANONICAL_API_BASE + "/api/v1/catalog");
    const res = await fetch(catalogUrl);
    if (res.ok) {
      const live = await res.json();
      if (live && Array.isArray(live.reciters) && live.reciters.length) {
        const merged = live.reciters.map((lr) => {
          const fb = FALLBACK_CATALOG.reciters.find((f) => f.id === lr.id || f.slug === lr.slug) || {};
          return { ...fb, ...lr };
        });
        const full = { ...FALLBACK_CATALOG, ...live, reciters: merged };
        try { safeSet("l2q_catalog_cache", JSON.stringify(full)); } catch (_) {}
        return full;
      }
    }
  } catch (_) {}
  return null;
}

async function init() {
  // Strip any leftover #/ hash from older cached versions so the URL stays clean
  if (location.hash === "#/" || location.hash === "#") {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
  }
  applyTheme();
  initCustomSelects();
  bindEvents();

  // Paint immediately in 0 ms from localStorage/fallback (never block Frame 1 on network).
  state.catalog = readCachedCatalogSync();
  const defRec = getReciterById(state.catalog.default_reciter_id) || state.catalog.reciters[0];
  state.compareReciterId = defRec.id;
  state.apiReciterId = defRec.id;
  applyLang();

  // Refresh quietly from edge-cached /api/v1/catalog in background and re-render only if changed.
  fetchLiveCatalog().then((fresh) => {
    if (!fresh) return;
    const prevSig = `${state.catalog.version}|${state.catalog.updated}|${state.catalog.reciters.length}`;
    const nextSig = `${fresh.version}|${fresh.updated}|${fresh.reciters.length}`;
    state.catalog = fresh;
    if (prevSig !== nextSig) {
      if (state.viewedReciter) {
        state.viewedReciter = getReciterById(state.viewedReciter.id) || state.viewedReciter;
      }
      applyLang();
    }
  });

  // Support shareable clean links: ?reciter=husary&surah=76 or ?view=compare&reciter=...&surah=...
  const params = new URLSearchParams(location.search);
  const sharedViewParam = params.get("view");
  const sharedRecParam = params.get("reciter");
  const sharedSurahParam = Number(params.get("surah"));
  const sharedRec = sharedRecParam ? getReciterById(sharedRecParam) : null;

  if (sharedViewParam === "compare") {
    const targetRec = sharedRec || defRec;
    const avail = getAvailableSurahs(targetRec);
    const chosenSurah = (Number.isInteger(sharedSurahParam) && avail.includes(sharedSurahParam))
      ? sharedSurahParam
      : (avail.includes(76) ? 76 : avail[0]);
    state.compareReciterId = targetRec.id;
    state.compareSurah = chosenSurah;
    state.playingReciter = targetRec;
    state.currentSurah = chosenSurah;
    renderPlayerUI();
    showView("compare", { preserveCompareSelection: true, skipHistory: true });
  } else if (sharedRec) {
    const avail = getAvailableSurahs(sharedRec);
    const chosenSurah = (Number.isInteger(sharedSurahParam) && avail.includes(sharedSurahParam))
      ? sharedSurahParam
      : (avail.includes(76) ? 76 : avail[0]);
    state.playerActive = true;
    state.playingReciter = sharedRec;
    state.currentSurah = chosenSurah;
    openReciter(sharedRec.id);
    renderPlayerUI();
    renderSurahs();
    setTimeout(() => {
      document.querySelector(".surah-card.is-playing")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  } else {
    // Preserve previous listening position for the "Resume from ..." banner before default Surah Taha starts
    try {
      const prevSaved = JSON.parse(safeGet("l2q_last") || "null");
      if (prevSaved && prevSaved.recId && prevSaved.num) {
        state.resumeCandidate = prevSaved;
      }
    } catch (_) {}
    const islamRec = getReciterById("islam-sobhi") || getReciterById("islam-sobhi-murattal-hafs") || defRec;
    const availIslam = getAvailableSurahs(islamRec);
    const targetSurah = availIslam.includes(20) ? 20 : (state.catalog.default_surah || availIslam[0]);
    state.playerActive = true;
    state.playingReciter = islamRec;
    state.currentSurah = targetSurah;
    renderPlayerUI();
    renderResumeBar();
    // Attempt autoplay of Islam Sobhi — Surah Taha (20); if browser blocks until first click, unlock cleanly on first gesture
    playSurah(islamRec, targetSurah, 0, { autoplay: true });
    const unlockAutoplay = (ev) => {
      if (!state.pendingAutoplay) return;
      if (ev.target && ev.target.closest && ev.target.closest("#playerCloseBtn, #resumeBtn, .quick-play-btn, .surah-card, #playPauseBtn, [data-nav='compare']")) {
        state.pendingAutoplay = false;
        return;
      }
      state.pendingAutoplay = false;
      playSurah(islamRec, targetSurah, 0);
    };
    document.addEventListener("pointerdown", unlockAutoplay, { once: true, passive: true });
    document.addEventListener("keydown", unlockAutoplay, { once: true });
  }

  if ("serviceWorker" in navigator && (location.hostname === "listen2quran.app" || location.hostname === "listen2quraan.pages.dev")) {
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloaded) return;
      reloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  }
}

init();

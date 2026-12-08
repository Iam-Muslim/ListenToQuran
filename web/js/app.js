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
      const pct = rms < 0.001 ? 0 : Math.max(0, Math.min(100, Math.pow((rms - 0.001) / 0.34, 0.55) * 100));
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
const SVG_LAMP_ON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e6be6a" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2h8l4 10H4L8 2z" fill="rgba(230,190,106,0.22)"/><path d="M12 12v6"/><path d="M8 22v-2a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2H8z"/><path d="M9 15l-1 1.5"/><path d="M15 15l1 1.5"/></svg>';
const SVG_LAMP_OFF = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2h8l4 10H4L8 2z"/><path d="M12 12v6"/><path d="M8 22v-2a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2H8z"/></svg>';
const SVG_SPINNER = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>';

const _ALL_114 = Array.from({ length: 114 }, (_, i) => i + 1);
const _HF_BASE = "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/resolve/main/Restored-Audios/";
const FALLBACK_CATALOG = {
  api_version: "1.1", project: "Listen2Quran", domain: "https://listen2quran.app",
  updated_at: "2026-12-07", updated: "2026-12-07", version: "1.7",
  default_reciter_id: "yasser-al-dosari", default_surah: 76,
  reciters: [
    {
      id: "yasser-al-dosari-murattal-hafs", slug: "yasser-al-dosari", published: true, recommended: true, is_default: true,
      name_en: "Yasser Al-Dosari", name_ar: "ياسر الدوسري", country_en: "Saudi Arabia", country_ar: "السعودية",
      rewaya_en: "Hafs 'an Asim", rewaya_ar: "حفص عن عاصم", rewayah: "Hafs 'an Asim", rewayah_ar: "حفص عن عاصم",
      style_en: "Murattal", style_ar: "مرتل", style: "Murattal", tone: "emerald", theme: "emerald",
      surah_count: 114, available_surahs: _ALL_114, sample_rate_hz: 48000, channels: 1,
      master_format: "flac", stream_format: "m4a",
      master_base_url: _HF_BASE + "Yasser_Ad_Dussary_Murattal",
      stream_base_url: _HF_BASE + "Yasser_Ad_Dussary_Murattal/m4a",
      base_url: _HF_BASE + "Yasser_Ad_Dussary_Murattal",
      hf_tree_url: "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Yasser_Ad_Dussary_Murattal",
      original_source_name: "Quran.com", original_base_url: "https://download.quranicaudio.com/quran/yasser_ad-dussary",
      original_format: "mp3", original_pad: 3, timing_base_url: "https://api-staging.mp3quran.net/v4/recitations/89"
    },
    {
      id: "islam-sobhi-murattal-hafs", slug: "islam-sobhi", published: true, recommended: true, is_default: false,
      name_en: "Islam Sobhi", name_ar: "إسلام صبحي", country_en: "Egypt", country_ar: "مصر",
      rewaya_en: "Hafs 'an Asim", rewaya_ar: "حفص عن عاصم", rewayah: "Hafs 'an Asim", rewayah_ar: "حفص عن عاصم",
      style_en: "Murattal", style_ar: "مرتل", style: "Murattal", tone: "teal", theme: "teal",
      surah_count: 100, available_surahs: _ALL_114, sample_rate_hz: 48000, channels: 1,
      master_format: "flac", stream_format: "m4a",
      master_base_url: _HF_BASE + "Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal",
      stream_base_url: _HF_BASE + "Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal/m4a",
      base_url: _HF_BASE + "Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal",
      hf_tree_url: "https://huggingface.co/datasets/TheGreatQuran/Quran-recite2text/tree/main/Restored-Audios/Islam_Sobhi_Rewayat_Hafs_A_n_Assem_-_Murattal",
      original_source_name: "MP3Quran", original_base_url: "https://cdn.mp3quran.net/audio/islam-sobhi/r1",
      original_format: "mp3", original_pad: 3, timing_base_url: "https://api-staging.mp3quran.net/v4/recitations/206"
    }
  ]
};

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
  if (typeof renderApiReciterSelect === "function") renderApiReciterSelect();
  if (state.view === "api") openApiView();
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
  if (prevView !== view && !opts._inVT && window.innerWidth > 760 && typeof document.startViewTransition === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.startViewTransition(() => showView(view, { ...opts, _inVT: true }));
    return;
  }
  state.view = view;
  document.body.classList.toggle("is-compare-view", view === "compare");
  document.body.classList.toggle("is-reciter-view", view === "reciter");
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
    openCompareView();
  }
  if (prevView === "reciter" && view !== "reciter" && $("surahContainer")) $("surahContainer").innerHTML = "";
  if (view === "api") openApiView();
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

function buildReciterCard(rec, idx, isAr) {
  const avail = getAvailableSurahs(rec);
  const card = document.createElement("article");
  const isRecPlaying = state.playerActive && state.playingReciter?.id === rec.id && !player.audio.paused;
  card.className = "reciter-card" + (isRecPlaying ? " is-now-playing" : "");
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  card.dataset.recId = rec.id;
  const [pTop, pBot] = getReciterPalette(rec);
  const ctry = isAr ? (rec.country_ar || rec.country) : (rec.country_en || rec.country);
  const metaText = [ctry, `${avail.length} ${t("surahsCount")}`].filter(Boolean).join(" · ");
  card.innerHTML = `
    <div class="nameplate" style="background: linear-gradient(155deg, ${pTop} 0%, ${pBot} 100%);">
      <div class="nameplate-ar" lang="ar" dir="rtl">${rec.name_ar}</div>
      <button type="button" class="quick-play-btn" aria-label="Play ${rec.name_en}">${isRecPlaying ? '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>' : SVG_PLAY}</button>
    </div>
    ${isAr ? "" : `<div class="reciter-name">${rec.name_en}</div>`}
    <div class="reciter-meta">${metaText}</div>
  `;
  card.querySelector(".quick-play-btn").addEventListener("click", (e) => {
    e.stopPropagation();
    const targetNum = avail.includes(76) ? 76 : avail[0];
    openReciter(rec.id);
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
  const _ctry = isAr ? (rec.country_ar || rec.country) : (rec.country_en || rec.country);
  const _rew = isAr ? (rec.rewayah_ar || rec.rewayah || "حفص عن عاصم") : (rec.rewayah || "Hafs");
  const _parts = [_ctry, _rew, `${avail.length} ${t("surahsCount")}`].filter(Boolean);
  $("recSubtitle").innerHTML = `${_parts.join(" · ")} · <bdi dir="ltr" style="white-space:nowrap">48 kHz</bdi>`;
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
    frag.appendChild(row);
  });
  container.appendChild(frag);
  if (!container._delegated) {
    container._delegated = true;
    container.addEventListener("click", (e) => {
      const card = e.target.closest(".surah-card");
      if (!card || !state.viewedReciter) return;
      const num = Number(card.dataset.surah);
      if (e.target.closest(".dl-btn")) return;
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
  if (state.view === "compare") openCompareView();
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
// Shared Compare state + lazy loader for /js/compare.js
const AB_WINDOW_SEC = 12;
let abDecodedRest = null;
let abDecodedOrig = null;
let abDecodeAbort = null;
let abDecodeBusy = false;
let _compareModulePromise = null;
function renderCompareSelectors() {}
function renderComparePresets() {}
function updateCompareStatusUI() {}
function updateCompareProgressUI() {}
function resetABWaveform() {}
function drawABOverview() {}
function stopABVisualizer() {}
function startABVisualizer() {}
function ensureCompareModule() {
  if (typeof renderCompare === "function") return Promise.resolve();
  if (_compareModulePromise) return _compareModulePromise;
  _compareModulePromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/js/compare.js?v=77";
    s.onload = () => resolve();
    s.onerror = () => { _compareModulePromise = null; reject(new Error("compare.js failed")); };
    document.head.appendChild(s);
  });
  return _compareModulePromise;
}
function openCompareView() {
  ensureCompareModule().then(() => {
    if (typeof renderCompare === "function") renderCompare();
    startABVisualizer();
  }).catch(() => {});
}
let _apiModulePromise = null;
function ensureApiModule() {
  if (typeof renderApi === "function") return Promise.resolve();
  if (_apiModulePromise) return _apiModulePromise;
  _apiModulePromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/js/api.js?v=77";
    s.onload = () => resolve();
    s.onerror = () => { _apiModulePromise = null; reject(new Error("api.js failed")); };
    document.head.appendChild(s);
  });
  return _apiModulePromise;
}
function openApiView() {
  ensureApiModule().then(() => { if (typeof renderApi === "function") renderApi(); }).catch(() => {});
}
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
    if (typeof renderCompare === "function") renderCompare();
    if (wasPlaying) player.toggleABPlay().catch(() => {});
  });
  $("compareSurahSel").addEventListener("change", (e) => {
    const wasPlaying = player.abActive && !player.abAudio.paused;
    state.compareSurah = Number(e.target.value);
    if (typeof renderCompare === "function") renderCompare();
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
  return FALLBACK_CATALOG;
}

async function fetchLiveCatalog() {
  const urls = isHostedEdgeOrigin()
    ? ["/api/v1/catalog", "/api/v1/reciters.json"]
    : [CANONICAL_API_BASE + "/api/v1/catalog", "/api/v1/reciters.json"];
  for (const catalogUrl of urls) {
    try {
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
  }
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
    // Lightweight idle boot: zero eager audio fetch, zero forced autoplay; show Resume bar if saved
    renderResumeBar();
  }

  if ("serviceWorker" in navigator && (location.hostname === "listen2quran.app" || location.hostname === "listen2quraan.pages.dev")) {
    // Register SW quietly without forced location.reload()
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
}

init();

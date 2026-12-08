// Lazy-loaded Developer API Workbench module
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

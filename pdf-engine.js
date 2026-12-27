/* =====================================================================
   Squirrel.pdf — Unified PDF Engine Bridge (pdf-engine.js)
   Connects index.html & editor.js to:
   1. Pure browser engine (pdf.js embedded fonts + exact vector colors +
      pdf-lib/fontkit TTF/OTF vector embedding + 6× anti-fringe rendering)
   2. PyMuPDF compiled to WebAssembly (engine-worker.js + pdf_engine.py), no server
   ===================================================================== */
(() => {
  "use strict";

  const state = { connected: false, loading: false, version: null };

  // Persistent caches
  const pdfDocCache = new Map();       // sourceId -> Promise<pdfDoc> | pdfDoc
  const pyFontCache = new Map();       // fontKey -> Promise<loadedFamilyName>
  const glyphCache = new Map();        // `${family}\0${ch}` -> boolean
  const webFontLoaded = new Set();     // Google Font names already injected
  const customFonts = new Map();       // familyName -> { name, ext, mime, bytes, vectorCapable, category }

  let _glyphCanvas = null;
  let _glyphCtx = null;

  /* --------------------------------------------------------
     Curated 75+ Font Library (Latin + Cyrillic focus)
     -------------------------------------------------------- */
  const FONT_CATALOG = [
    // --- System / Classic ---
    { name: "Arial", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Helvetica", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Times New Roman", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Georgia", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Verdana", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Tahoma", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Trebuchet MS", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Segoe UI", category: "system", cyrillic: true, weights: [400, 600, 700] },
    { name: "Calibri", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Cambria", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Garamond", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Palatino", category: "system", cyrillic: false, weights: [400, 700] },
    { name: "Courier New", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "Consolas", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "DejaVu Sans", category: "system", cyrillic: true, weights: [400, 700] },
    { name: "DejaVu Serif", category: "system", cyrillic: true, weights: [400, 700] },

    // --- Sans-Serif (Google Fonts, Cyrillic-ready) ---
    { name: "Inter", category: "sans", cyrillic: true, googleSpec: "Inter:wght@300;400;500;600;700;800;900" },
    { name: "Roboto", category: "sans", cyrillic: true, googleSpec: "Roboto:ital,wght@0,300;0,400;0,500;0,700;0,900;1,400;1,700" },
    { name: "Open Sans", category: "sans", cyrillic: true, googleSpec: "Open+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Montserrat", category: "sans", cyrillic: true, googleSpec: "Montserrat:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700" },
    { name: "Manrope", category: "sans", cyrillic: true, googleSpec: "Manrope:wght@300;400;500;600;700;800" },
    { name: "Golos Text", category: "sans", cyrillic: true, googleSpec: "Golos+Text:wght@400;500;600;700;800;900" },
    { name: "Onest", category: "sans", cyrillic: true, googleSpec: "Onest:wght@300;400;500;600;700;800;900" },
    { name: "Geologica", category: "sans", cyrillic: true, googleSpec: "Geologica:wght@300;400;500;600;700;800;900" },
    { name: "PT Sans", category: "sans", cyrillic: true, googleSpec: "PT+Sans:ital,wght@0,400;0,700;1,400;1,700" },
    { name: "Noto Sans", category: "sans", cyrillic: true, googleSpec: "Noto+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700" },
    { name: "Source Sans 3", category: "sans", cyrillic: true, googleSpec: "Source+Sans+3:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "IBM Plex Sans", category: "sans", cyrillic: true, googleSpec: "IBM+Plex+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "Rubik", category: "sans", cyrillic: true, googleSpec: "Rubik:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Mulish", category: "sans", cyrillic: true, googleSpec: "Mulish:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Nunito", category: "sans", cyrillic: true, googleSpec: "Nunito:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Raleway", category: "sans", cyrillic: true, googleSpec: "Raleway:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Fira Sans", category: "sans", cyrillic: true, googleSpec: "Fira+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Ubuntu", category: "sans", cyrillic: true, googleSpec: "Ubuntu:ital,wght@0,300;0,400;0,500;0,700;1,400;1,700" },
    { name: "Commissioner", category: "sans", cyrillic: true, googleSpec: "Commissioner:wght@300;400;500;600;700;800" },
    { name: "Exo 2", category: "sans", cyrillic: true, googleSpec: "Exo+2:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Jost", category: "sans", cyrillic: true, googleSpec: "Jost:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Tenor Sans", category: "sans", cyrillic: true, googleSpec: "Tenor+Sans" },
    { name: "Lato", category: "sans", cyrillic: false, googleSpec: "Lato:ital,wght@0,300;0,400;0,700;0,900;1,400;1,700" },
    { name: "Work Sans", category: "sans", cyrillic: false, googleSpec: "Work+Sans:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Poppins", category: "sans", cyrillic: false, googleSpec: "Poppins:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },

    // --- Serif (Google Fonts) ---
    { name: "PT Serif", category: "serif", cyrillic: true, googleSpec: "PT+Serif:ital,wght@0,400;0,700;1,400;1,700" },
    { name: "Noto Serif", category: "serif", cyrillic: true, googleSpec: "Noto+Serif:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Source Serif 4", category: "serif", cyrillic: true, googleSpec: "Source+Serif+4:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Merriweather", category: "serif", cyrillic: true, googleSpec: "Merriweather:ital,wght@0,300;0,400;0,700;0,900;1,400;1,700" },
    { name: "Lora", category: "serif", cyrillic: true, googleSpec: "Lora:ital,wght@0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "Playfair Display", category: "serif", cyrillic: true, googleSpec: "Playfair+Display:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Cormorant Garamond", category: "serif", cyrillic: true, googleSpec: "Cormorant+Garamond:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "EB Garamond", category: "serif", cyrillic: true, googleSpec: "EB+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "IBM Plex Serif", category: "serif", cyrillic: true, googleSpec: "IBM+Plex+Serif:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "Roboto Slab", category: "serif", cyrillic: true, googleSpec: "Roboto+Slab:wght@300;400;500;600;700;800;900" },
    { name: "Spectral", category: "serif", cyrillic: true, googleSpec: "Spectral:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Bitter", category: "serif", cyrillic: true, googleSpec: "Bitter:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Literata", category: "serif", cyrillic: true, googleSpec: "Literata:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Vollkorn", category: "serif", cyrillic: true, googleSpec: "Vollkorn:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Alegreya", category: "serif", cyrillic: true, googleSpec: "Alegreya:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Libre Baskerville", category: "serif", cyrillic: false, googleSpec: "Libre+Baskerville:ital,wght@0,400;0,700;1,400" },

    // --- Monospace ---
    { name: "JetBrains Mono", category: "mono", cyrillic: true, googleSpec: "JetBrains+Mono:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400;1,700" },
    { name: "Fira Code", category: "mono", cyrillic: true, googleSpec: "Fira+Code:wght@300;400;500;600;700" },
    { name: "Source Code Pro", category: "mono", cyrillic: true, googleSpec: "Source+Code+Pro:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "IBM Plex Mono", category: "mono", cyrillic: true, googleSpec: "IBM+Plex+Mono:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "Roboto Mono", category: "mono", cyrillic: true, googleSpec: "Roboto+Mono:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400;1,700" },
    { name: "PT Mono", category: "mono", cyrillic: true, googleSpec: "PT+Mono" },
    { name: "Noto Sans Mono", category: "mono", cyrillic: true, googleSpec: "Noto+Sans+Mono:wght@300;400;500;600;700;800" },
    { name: "Anonymous Pro", category: "mono", cyrillic: true, googleSpec: "Anonymous+Pro:ital,wght@0,400;0,700;1,400;1,700" },
    { name: "DejaVu Sans Mono", category: "mono", cyrillic: true },

    // --- Display & Handwriting ---
    { name: "Unbounded", category: "display", cyrillic: true, googleSpec: "Unbounded:wght@300;400;500;600;700;800;900" },
    { name: "Oswald", category: "display", cyrillic: true, googleSpec: "Oswald:wght@300;400;500;600;700" },
    { name: "Russo One", category: "display", cyrillic: true, googleSpec: "Russo+One" },
    { name: "Comfortaa", category: "display", cyrillic: true, googleSpec: "Comfortaa:wght@300;400;500;600;700" },
    { name: "Yeseva One", category: "display", cyrillic: true, googleSpec: "Yeseva+One" },
    { name: "Forum", category: "display", cyrillic: true, googleSpec: "Forum" },
    { name: "Caveat", category: "display", cyrillic: true, googleSpec: "Caveat:wght@400;500;600;700" },
    { name: "Marck Script", category: "display", cyrillic: true, googleSpec: "Marck+Script" },
    { name: "Bad Script", category: "display", cyrillic: true, googleSpec: "Bad+Script" },
    { name: "Pacifico", category: "display", cyrillic: true, googleSpec: "Pacifico" },
    { name: "Neucha", category: "display", cyrillic: true, googleSpec: "Neucha" }
  ];

  const GOOGLE_FONT_ALLOWLIST = new Map();
  const FONT_CATEGORY_MAP = new Map();
  for (const f of FONT_CATALOG) {
    if (f.googleSpec) GOOGLE_FONT_ALLOWLIST.set(f.name, f.googleSpec);
    FONT_CATEGORY_MAP.set(f.name.toLowerCase(), f.category === "mono" ? "mono" : f.category === "serif" ? "serif" : "sans");
  }

  const KNOWN_FONT_MAP = [
    ["timesnewroman", "Times New Roman"],
    ["times-roman", "Times New Roman"],
    ["timesroman", "Times New Roman"],
    ["times", "Times New Roman"],
    ["helveticaneue", "Helvetica Neue"],
    ["helvetica", "Helvetica"],
    ["arial", "Arial"],
    ["calibri", "Calibri"],
    ["cambria", "Cambria"],
    ["georgia", "Georgia"],
    ["verdana", "Verdana"],
    ["tahoma", "Tahoma"],
    ["trebuchet", "Trebuchet MS"],
    ["segoeui", "Segoe UI"],
    ["couriernew", "Courier New"],
    ["courier", "Courier New"],
    ["consolas", "Consolas"],
    ["menlo", "Menlo"],
    ["dejavusansmono", "DejaVu Sans Mono"],
    ["dejavuserif", "DejaVu Serif"],
    ["dejavusans", "DejaVu Sans"],
    ["liberationsans", "Liberation Sans"],
    ["liberationserif", "Liberation Serif"],
    ["liberationmono", "Liberation Mono"],
    ["notosansmono", "Noto Sans Mono"],
    ["notosans", "Noto Sans"],
    ["notoserif", "Noto Serif"],
    ["opensans", "Open Sans"],
    ["ptsans", "PT Sans"],
    ["ptserif", "PT Serif"],
    ["ptmono", "PT Mono"],
    ["robotoslab", "Roboto Slab"],
    ["robotomono", "Roboto Mono"],
    ["roboto", "Roboto"],
    ["montserrat", "Montserrat"],
    ["manrope", "Manrope"],
    ["golostext", "Golos Text"],
    ["onest", "Onest"],
    ["geologica", "Geologica"],
    ["lato", "Lato"],
    ["inter", "Inter"],
    ["merriweather", "Merriweather"],
    ["sourcesanspro", "Source Sans 3"],
    ["sourcesans3", "Source Sans 3"],
    ["sourcesans", "Source Sans 3"],
    ["sourceserifpro", "Source Serif 4"],
    ["sourceserif4", "Source Serif 4"],
    ["sourcecodepro", "Source Code Pro"],
    ["firasans", "Fira Sans"],
    ["firacode", "Fira Code"],
    ["worksans", "Work Sans"],
    ["poppins", "Poppins"],
    ["mulish", "Mulish"],
    ["nunito", "Nunito"],
    ["rubik", "Rubik"],
    ["ubuntu", "Ubuntu"],
    ["raleway", "Raleway"],
    ["oswald", "Oswald"],
    ["unbounded", "Unbounded"],
    ["commissioner", "Commissioner"],
    ["exo2", "Exo 2"],
    ["jost", "Jost"],
    ["tenorsans", "Tenor Sans"],
    ["ibmplexsans", "IBM Plex Sans"],
    ["ibmplexserif", "IBM Plex Serif"],
    ["ibmplexmono", "IBM Plex Mono"],
    ["jetbrainsmono", "JetBrains Mono"],
    ["anonymouspro", "Anonymous Pro"],
    ["cormorantgaramond", "Cormorant Garamond"],
    ["ebgaramond", "EB Garamond"],
    ["garamond", "Garamond"],
    ["palatino", "Palatino"],
    ["playfairdisplay", "Playfair Display"],
    ["librebaskerville", "Libre Baskerville"],
    ["lora", "Lora"],
    ["spectral", "Spectral"],
    ["bitter", "Bitter"],
    ["literata", "Literata"],
    ["vollkorn", "Vollkorn"],
    ["alegreya", "Alegreya"],
    ["comfortaa", "Comfortaa"],
    ["russoone", "Russo One"],
    ["yesevaone", "Yeseva One"],
    ["forum", "Forum"],
    ["caveat", "Caveat"],
    ["marckscript", "Marck Script"],
    ["badscript", "Bad Script"],
    ["pacifico", "Pacifico"],
    ["neucha", "Neucha"]
  ];

  function getFontCatalog() {
    const customList = Array.from(customFonts.values()).map((cf) => ({
      name: cf.name,
      category: "custom",
      cyrillic: true,
      vectorCapable: cf.vectorCapable,
      custom: true
    }));
    return customList.concat(FONT_CATALOG);
  }

  function inferFontCategory(familyName) {
    const fam = String(familyName || "").trim();
    const low = fam.toLowerCase();
    if (customFonts.has(fam)) return customFonts.get(fam).category || "sans";
    if (FONT_CATEGORY_MAP.has(low)) return FONT_CATEGORY_MAP.get(low);
    if (/courier|mono|consolas|menlo|code/.test(low)) return "mono";
    if (/times|serif|georgia|garamond|palatino|cambria|baskerville|merriweather|lora|spectral|bitter|literata|vollkorn|alegreya|playfair|yeseva|forum/.test(low)) return "serif";
    return "sans";
  }

  async function registerCustomFontFile(file) {
    if (!file) throw new Error("No font file selected.");
    const rawName = String(file.name || "CustomFont");
    const extMatch = rawName.match(/\.(ttf|otf|woff2|woff)$/i);
    if (!extMatch) {
      throw new Error("Supported formats: .ttf, .otf, .woff, .woff2");
    }
    const ext = extMatch[1].toLowerCase();
    const baseName = rawName
      .replace(/\.(ttf|otf|woff2|woff)$/i, "")
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Custom Font";

    // Avoid colliding with built-in fonts unless user intentionally uploads a matching name
    let familyName = baseName;
    if (FONT_CATALOG.some((f) => f.name.toLowerCase() === familyName.toLowerCase())) {
      familyName = `${baseName} (Custom)`;
    }

    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    const ff = new FontFace(familyName, buffer.slice(0));
    await ff.load();
    document.fonts.add(ff);

    const mimeMap = {
      ttf: "font/ttf",
      otf: "font/otf",
      woff: "font/woff",
      woff2: "font/woff2"
    };
    const entry = {
      name: familyName,
      ext,
      mime: mimeMap[ext] || "application/octet-stream",
      bytes,
      vectorCapable: ext === "ttf" || ext === "otf",
      category: inferFontCategory(familyName)
    };
    customFonts.set(familyName, entry);
    if (state.connected && entry.vectorCapable) sendFont(`${familyName}.${ext}`, bytes).catch(() => {});
    return {
      name: familyName,
      ext,
      vectorCapable: entry.vectorCapable,
      category: entry.category
    };
  }

  function getCustomFontsPayload() {
    const out = {};
    for (const [name, entry] of customFonts.entries()) {
      if (entry.vectorCapable && entry.bytes && entry.bytes.byteLength <= 16 * 1024 * 1024) {
        out[name] = {
          name,
          ext: entry.ext,
          base64: uint8ToBase64(entry.bytes)
        };
      }
    }
    return out;
  }

  /* In-browser PyMuPDF engine (engine-worker.js) */
  let worker = null;
  let enginePromise = null;
  let jobSeq = 0;
  const jobs = new Map();

  function callEngine(op, data = {}) {
    return new Promise((resolve, reject) => {
      const id = ++jobSeq;
      jobs.set(id, { resolve, reject });
      worker.postMessage({ id, op, ...data });
    });
  }

  function publishState() {
    if (window.SquirrelApp && window.SquirrelApp.updateEngineBadges) window.SquirrelApp.updateEngineBadges(state);
  }

  function sendFont(name, bytes) {
    return callEngine("font", { name, bytes });
  }

  /* Engine files are plain <script> files: the only kind a page opened from disk may load */
  const WHEEL = "pymupdf-1.28.2-cp313-abi3-pyemscripten_2025_0_wasm32.whl";

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement("script");
      el.src = src;
      el.onload = () => { el.remove(); resolve(); };
      el.onerror = () => {
        el.remove();
        reject(new Error(`Error: не найден файл ${src}. Распакуйте архив целиком, вместе с папкой vendor.`));
      };
      document.head.appendChild(el);
    });
  }

  async function takeAssets(...scripts) {
    for (const script of scripts) await loadScript(script);
    const out = {};
    for (const [name, asset] of Object.entries(window.SquirrelAssets || {})) {
      const text = atob([].concat(asset.data).join("")); // large files come in parts
      const bytes = new Uint8Array(text.length);
      for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
      out[name] = asset.gz
        ? new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer())
        : bytes;
      delete window.SquirrelAssets[name];
    }
    return out;
  }

  // Free look-alike fonts, loaded only when a document needs them
  const BUNDLED = [
    [/georgia|gelasio/i, "extra", "Gelasio"],
    [/noto ?sans/i, "extra", "NotoSans"],
    [/dejavu ?sans(?! ?mono)/i, "dejavu", "DejaVuSans"],
    [/dejavu ?serif/i, "dejavu", "DejaVuSerif"],
    [/arial|helvetica|liberation ?sans/i, "liberation", "LiberationSans"],
    [/georgia|cambria|times|liberation ?serif/i, "liberation", "LiberationSerif"],
    [/courier|liberation ?mono/i, "liberation", "LiberationMono"],
    [/calibri|carlito/i, "crosextra", "Carlito"],
    [/cambria|caladea/i, "crosextra", "Caladea"]
  ];
  const loadedFonts = new Set();

  async function ensureFonts(names) {
    for (const [pattern, dir, family] of BUNDLED) {
      // Liberation Sans is also the last-resort fallback, so it is always present
      if (loadedFonts.has(family) || !(family === "LiberationSans" || pattern.test(names))) continue;
      const files = await takeAssets(`vendor/fonts/${family}.js`);
      for (const [name, bytes] of Object.entries(files)) await callEngine("font", { dir, name, bytes });
      loadedFonts.add(family);
    }
  }

  function detectBackend() {
    if (enginePromise) return enginePromise;
    state.loading = true;
    publishState();
    enginePromise = (async () => {
      if (!window.DecompressionStream) throw new Error("Error: браузер слишком старый, обновите его.");
      const files = {};
      for (const part of ["runtime", "stdlib", "python"]) {
        Object.assign(files, await takeAssets(`vendor/engine/${part}.js`));
      }
      // PyMuPDF is split so that every file can be uploaded through the GitHub website
      Object.assign(files, await takeAssets(...[1, 2, 3, 4, 5, 6, 7].map((n) => `vendor/engine/pymupdf-${n}.js`)));
      await loadScript("engine-worker.js");
      const source = new Blob(
        [files["pyodide.asm.js"], "\n;\n", files["pyodide.js"], "\n;(", window.SquirrelWorkerMain.toString(), ")();"],
        { type: "text/javascript" }
      );
      delete files["pyodide.asm.js"];
      delete files["pyodide.js"];
      worker = new Worker(URL.createObjectURL(source));
      worker.onmessage = ({ data }) => {
        const job = jobs.get(data.id);
        if (!job) return;
        jobs.delete(data.id);
        if (data.error) job.reject(new Error(data.error));
        else job.resolve(data.result);
      };
      worker.onerror = (event) => {
        jobs.forEach((job) => job.reject(new Error(`Error: движок не запустился. ${event.message || ""}`)));
        jobs.clear();
      };
      const info = await callEngine("init", { files });
      loadedFonts.clear();
      for (const f of customFonts.values()) {
        if (f.vectorCapable) await sendFont(`${f.name}.${f.ext}`, f.bytes);
      }
      Object.assign(state, { connected: true, loading: false, version: info.version });
      publishState();
      return true;
    })().catch((err) => {
      console.warn("PDF engine unavailable:", err);
      state.error = err.message;
      if (worker) worker.terminate();
      worker = null;
      enginePromise = null;
      state.connected = state.loading = false;
      publishState();
      return false;
    });
    return enginePromise;
  }

  // Chrome/Edge: the identical installed font supplies letters that the PDF subset lacks
  const askedFonts = new Set();
  async function loadLocalFont(rawName) {
    const psName = String(rawName || "").replace(/^[A-Z]{6}\+/, "");
    if (!window.queryLocalFonts || !psName || askedFonts.has(psName)) return;
    askedFonts.add(psName);
    try {
      const [font] = await window.queryLocalFonts({ postscriptNames: [psName] });
      if (!font) return;
      const bytes = new Uint8Array(await (await font.blob()).arrayBuffer());
      if (await detectBackend()) await sendFont(`${psName}.ttf`, bytes);
    } catch {}
  }

  function getBackendStatus() {
    return { ...state };
  }

  /* --------------------------------------------------------
     Persistent pdf.js Document Cache (keeps embedded FontFaces alive!)
     -------------------------------------------------------- */
  async function getCachedPdfDoc(source) {
    if (!source || source.type !== "pdf") return null;
    const existing = pdfDocCache.get(source.id);
    if (existing) return existing;

    const pdfjsLib = window.SquirrelApp.getPdfjs();
    const loadingTask = pdfjsLib.getDocument({
      data: source.bytes.slice(),
      disableFontFace: false,
      useSystemFonts: true
    });
    const prom = loadingTask.promise.catch((err) => {
      pdfDocCache.delete(source.id);
      throw err;
    });
    pdfDocCache.set(source.id, prom);
    return prom;
  }

  function releaseSource(sourceId) {
    const entry = pdfDocCache.get(sourceId);
    if (!entry) return;
    pdfDocCache.delete(sourceId);
    Promise.resolve(entry).then((doc) => {
      if (doc && typeof doc.destroy === "function") {
        try { doc.destroy(); } catch {}
      }
    }).catch(() => {});
  }

  function releaseAllSources() {
    const ids = Array.from(pdfDocCache.keys());
    ids.forEach(releaseSource);
  }

  async function renderPageToCanvas(pageObj, source, canvas, scale) {
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    if (source.type === "pdf") {
      const doc = await getCachedPdfDoc(source);
      const pdfPage = await doc.getPage(pageObj.pageIndex + 1);
      const vp = pdfPage.getViewport({ scale });
      await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
      return pdfPage;
    } else if (source.objectUrl) {
      const img = await loadImageEl(source.objectUrl);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }
    return null;
  }

  /* --------------------------------------------------------
     Color Normalization, Exact Operator-List Extraction & Sampling
     -------------------------------------------------------- */
  function rgbToHex(r, g, b) {
    const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
    return (
      "#" +
      clamp(r).toString(16).padStart(2, "0") +
      clamp(g).toString(16).padStart(2, "0") +
      clamp(b).toString(16).padStart(2, "0")
    );
  }

  function hexToRgb255(hex) {
    if (!hex || typeof hex !== "string") return { r: 255, g: 255, b: 255 };
    const clean = hex.replace("#", "").trim();
    if (clean.length === 3) {
      return {
        r: parseInt(clean[0] + clean[0], 16) || 0,
        g: parseInt(clean[1] + clean[1], 16) || 0,
        b: parseInt(clean[2] + clean[2], 16) || 0
      };
    }
    return {
      r: parseInt(clean.slice(0, 2), 16) || 0,
      g: parseInt(clean.slice(2, 4), 16) || 0,
      b: parseInt(clean.slice(4, 6), 16) || 0
    };
  }

  function hexToRgb01(hex) {
    const { r, g, b } = hexToRgb255(hex);
    return { r: r / 255, g: g / 255, b: b / 255 };
  }

  function normalizeColorHex(hex, isBg = false) {
    const { r, g, b } = hexToRgb255(hex);
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (isBg) {
      // Snap slight paper/compression tint on pure white pages to clean #ffffff
      if (lum >= 246 && chroma <= 8) return "#ffffff";
      if (lum <= 14 && chroma <= 10) return "#000000";
      if (chroma <= 5) {
        const v = Math.round((r + g + b) / 3);
        return rgbToHex(v, v, v);
      }
      return rgbToHex(r, g, b);
    }

    // Foreground text: snap near-black/gray subpixel fringe tints cleanly
    if (lum <= 22 && chroma <= 16) return "#000000";
    if (lum >= 242 && chroma <= 10) return "#ffffff";
    if (chroma <= 12) {
      const v = Math.round(lum);
      return rgbToHex(v, v, v);
    }
    return rgbToHex(r, g, b);
  }

  function median(arr) {
    if (!arr.length) return 255;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function parsePdfJsColorArg(fn, args, OPS) {
    if (fn === OPS.setFillRGBColor) {
      if (typeof args[0] === "string") {
        const s = args[0].trim();
        if (/^#[0-9a-f]{3,6}$/i.test(s)) return normalizeColorHex(s, false);
        const m = s.match(/rgb\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
        if (m) return normalizeColorHex(rgbToHex(+m[1], +m[2], +m[3]), false);
      } else if (args.length >= 3) {
        const isFloat01 = args[0] <= 1 && args[1] <= 1 && args[2] <= 1 && (args[0] % 1 !== 0 || args[1] % 1 !== 0 || args[2] % 1 !== 0 || (args[0] + args[1] + args[2]) <= 3 && args[0] <= 1);
        const mul = isFloat01 ? 255 : 1;
        return normalizeColorHex(rgbToHex(args[0] * mul, args[1] * mul, args[2] * mul), false);
      }
    } else if (fn === OPS.setFillGray && typeof args[0] === "number") {
      const g = args[0] <= 1 ? args[0] * 255 : args[0];
      return rgbToHex(g, g, g);
    } else if (fn === OPS.setFillCMYKColor && args.length >= 4) {
      const c = args[0], m = args[1], y = args[2], k = args[3];
      const r = 255 * (1 - c) * (1 - k);
      const g = 255 * (1 - m) * (1 - k);
      const b = 255 * (1 - y) * (1 - k);
      return normalizeColorHex(rgbToHex(r, g, b), false);
    }
    return null;
  }

  function extractTextColorMapFromOpList(pdfjsLib, opList, vp1) {
    const entries = [];
    if (!opList || !opList.fnArray || !pdfjsLib.OPS) return entries;
    const OPS = pdfjsLib.OPS;
    const Util = pdfjsLib.Util;
    const mulMat = (m1, m2) => Util.transform(m1, m2);

    let ctm = [1, 0, 0, 1, 0, 0];
    let fillHex = "#000000";
    let textMatrix = [1, 0, 0, 1, 0, 0];
    let textLineMatrix = [1, 0, 0, 1, 0, 0];
    let leading = 0;
    const stack = [];

    for (let i = 0; i < opList.fnArray.length; i++) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i] || [];

      if (fn === OPS.save) {
        stack.push({ ctm: ctm.slice(), fillHex });
      } else if (fn === OPS.restore) {
        const s = stack.pop();
        if (s) { ctm = s.ctm; fillHex = s.fillHex; }
      } else if (fn === OPS.transform) {
        ctm = mulMat(ctm, args);
      } else if (fn === OPS.setFillRGBColor || fn === OPS.setFillGray || fn === OPS.setFillCMYKColor) {
        const parsed = parsePdfJsColorArg(fn, args, OPS);
        if (parsed) fillHex = parsed;
      } else if (fn === OPS.beginText) {
        textMatrix = [1, 0, 0, 1, 0, 0];
        textLineMatrix = [1, 0, 0, 1, 0, 0];
      } else if (fn === OPS.setTextMatrix) {
        textMatrix = args.slice(0, 6);
        textLineMatrix = args.slice(0, 6);
      } else if (fn === OPS.setLeading) {
        leading = Number(args[0]) || 0;
      } else if (fn === OPS.moveText) {
        const m = [1, 0, 0, 1, args[0] || 0, args[1] || 0];
        textLineMatrix = mulMat(textLineMatrix, m);
        textMatrix = textLineMatrix.slice();
      } else if (fn === OPS.setLeadingMoveText) {
        leading = -(Number(args[1]) || 0);
        const m = [1, 0, 0, 1, args[0] || 0, args[1] || 0];
        textLineMatrix = mulMat(textLineMatrix, m);
        textMatrix = textLineMatrix.slice();
      } else if (fn === OPS.nextLine) {
        const m = [1, 0, 0, 1, 0, -leading];
        textLineMatrix = mulMat(textLineMatrix, m);
        textMatrix = textLineMatrix.slice();
      } else if (
        fn === OPS.showText ||
        fn === OPS.showSpacedText ||
        fn === OPS.nextLineShowText ||
        fn === OPS.nextLineSetSpacingShowText
      ) {
        if (fn === OPS.nextLineShowText || fn === OPS.nextLineSetSpacingShowText) {
          const m = [1, 0, 0, 1, 0, -leading];
          textLineMatrix = mulMat(textLineMatrix, m);
          textMatrix = textLineMatrix.slice();
        }
        const tx = mulMat(vp1.transform, mulMat(ctm, textMatrix));
        entries.push({ x: tx[4], y: tx[5], color: fillHex });
      }
    }
    return entries;
  }

  function matchVectorColor(colorEntries, bx, by) {
    if (!colorEntries || !colorEntries.length) return null;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < colorEntries.length; i++) {
      const e = colorEntries[i];
      const dy = Math.abs(e.y - by);
      if (dy > 6) continue;
      const dx = Math.abs(e.x - bx);
      if (dx > 28) continue;
      const d = dy * 2.5 + dx;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best ? best.color : null;
  }

  function sampleBgColor(canvas, rect, scale) {
    if (!canvas || !rect) return "#ffffff";
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const W = canvas.width;
      const H = canvas.height;
      const x0 = Math.max(0, Math.floor(rect.x * scale));
      const y0 = Math.max(0, Math.floor(rect.y * scale));
      const x1 = Math.min(W - 1, Math.ceil((rect.x + rect.w) * scale));
      const y1 = Math.min(H - 1, Math.ceil((rect.y + rect.h) * scale));
      const pad = Math.max(2, Math.round(3 * scale));

      const rs = [], gs = [], bs = [];
      const pushPx = (px, py) => {
        if (px < 0 || py < 0 || px >= W || py >= H) return;
        const d = ctx.getImageData(px, py, 1, 1).data;
        rs.push(d[0]); gs.push(d[1]); bs.push(d[2]);
      };

      const stepX = Math.max(1, Math.floor((x1 - x0 + 1) / 14));
      for (let x = x0; x <= x1; x += stepX) {
        pushPx(x, y0 - pad);
        pushPx(x, y1 + pad);
      }
      const stepY = Math.max(1, Math.floor((y1 - y0 + 1) / 8));
      for (let y = y0; y <= y1; y += stepY) {
        pushPx(x0 - pad, y);
        pushPx(x1 + pad, y);
      }

      if (!rs.length) return "#ffffff";
      return normalizeColorHex(rgbToHex(median(rs), median(gs), median(bs)), true);
    } catch {
      return "#ffffff";
    }
  }

  function sampleFgColor(canvas, rect, bgHex, scale) {
    if (!canvas || !rect) return "#000000";
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const W = canvas.width;
      const H = canvas.height;
      let x0 = Math.max(0, Math.floor(rect.x * scale));
      let y0 = Math.max(0, Math.floor(rect.y * scale));
      let w = Math.max(1, Math.min(W - x0, Math.ceil(rect.w * scale)));
      let h = Math.max(1, Math.min(H - y0, Math.ceil(rect.h * scale)));
      // Trim 1px outer border to avoid neighboring boxes/rules
      if (w > 6 && h > 6) {
        x0 += 1; y0 += 1; w -= 2; h -= 2;
      }

      const data = ctx.getImageData(x0, y0, w, h).data;
      const bg = hexToRgb255(bgHex || "#ffffff");
      const bgLum = 0.299 * bg.r + 0.587 * bg.g + 0.114 * bg.b;

      const candidates = [];
      const stride = Math.max(1, Math.floor((w * h) / 1400));
      for (let i = 0; i < w * h; i += stride) {
        const p = i * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const lumDiff = Math.abs(lum - bgLum);
        const rgbDiff = Math.hypot(r - bg.r, g - bg.g, b - bg.b);
        if (lumDiff > 28 || rgbDiff > 38) {
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          candidates.push({ score: lumDiff * 0.75 + rgbDiff * 0.25, r, g, b, chroma });
        }
      }
      if (!candidates.length) {
        return bgLum < 128 ? "#ffffff" : "#000000";
      }

      // Take core glyph pixels (25th..85th percentile of contrast — drops anti-alias edge halo AND extreme outlier fringes)
      candidates.sort((a, b) => a.score - b.score);
      const startIdx = Math.floor(candidates.length * 0.45);
      const endIdx = Math.max(startIdx + 1, Math.ceil(candidates.length * 0.92));
      const core = candidates.slice(startIdx, endIdx);

      // If majority of core pixels are achromatic, filter out stray colored subpixel fringes
      const medChroma = median(core.map((c) => c.chroma));
      const filtered = medChroma < 18 ? core.filter((c) => c.chroma <= 22) : core;
      const pool = filtered.length ? filtered : core;

      const mr = median(pool.map((c) => c.r));
      const mg = median(pool.map((c) => c.g));
      const mb = median(pool.map((c) => c.b));
      return normalizeColorHex(rgbToHex(mr, mg, mb), false);
    } catch {
      return "#000000";
    }
  }

  /* --------------------------------------------------------
     Font Loading, Identification, Embedded FontFace Registration
     -------------------------------------------------------- */
  function isFontLoadedInBrowser(familyName) {
    if (!familyName || !document.fonts) return false;
    const target = String(familyName).replace(/^['"]|['"]$/g, "");
    for (const f of document.fonts) {
      if (f.family.replace(/^['"]|['"]$/g, "") === target && f.status === "loaded") {
        return true;
      }
    }
    return false;
  }

  function ensureWebFontLoaded(family) {
    if (!family || webFontLoaded.has(family) || customFonts.has(family)) return;
    const spec = GOOGLE_FONT_ALLOWLIST.get(family);
    if (!spec) return;
    webFontLoaded.add(family);
    try {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = `https://fonts.googleapis.com/css2?family=${spec}&display=swap`;
      document.head.appendChild(link);
    } catch {}
  }

  async function ensureFontReadyForRender(item) {
    if (!document.fonts || !item || !item.fontFamily) return;
    const fam = item.fontFamily;
    ensureWebFontLoaded(fam);
    const weight = item.fontWeight || (item.bold ? 700 : 400);
    const style = item.italic ? "italic" : "normal";
    const sample = (item.text || "AaАб").slice(0, 24);
    try {
      await Promise.race([
        (async () => {
          await document.fonts.load(`${style} ${weight} 16px ${quoteFontName(fam)}`, sample);
          await document.fonts.ready;
        })(),
        new Promise((res) => setTimeout(res, 2200))
      ]);
    } catch {}
  }

  function cleanPdfFontName(rawFontName, styleObj, fontObj) {
    const raw = String((fontObj && fontObj.name) || rawFontName || "").trim();
    const stripped = raw.replace(/^[A-Z]{6}\+/, "");
    const hintStr = `${stripped} ${(styleObj && styleObj.fontFamily) || ""}`.toLowerCase();
    const compact = stripped.toLowerCase().replace(/[\s_-]+/g, "");

    let bold = !!(fontObj && (fontObj.bold || fontObj.black));
    let italic = !!(fontObj && fontObj.italic);
    if (/bold|black|heavy|semibold|demi|extrabold|ultrabold|\b700\b|\b800\b|\b900\b/.test(hintStr)) bold = true;
    if (/italic|oblique/.test(hintStr)) italic = true;

    let fontWeight = 400;
    if (/thin/.test(hintStr)) fontWeight = 100;
    else if (/extralight|ultralight/.test(hintStr)) fontWeight = 200;
    else if (/light/.test(hintStr)) fontWeight = 300;
    else if (/medium/.test(hintStr)) fontWeight = 500;
    else if (/semibold|demibold|demi/.test(hintStr)) fontWeight = 600;
    else if (/extrabold|ultrabold/.test(hintStr)) fontWeight = 800;
    else if (/black|heavy/.test(hintStr)) fontWeight = 900;
    else if (bold) fontWeight = 700;

    let category = "sans";
    if ((fontObj && fontObj.monospace) || /courier|mono|consolas|menlo|fixed|firacode|jetbrains|anonymouspro/.test(hintStr)) {
      category = "mono";
    } else if (/times|serif|georgia|garamond|palatino|cambria|minion|baskerville|merriweather|caladea|charter|bookman|lora|spectral|bitter|literata|vollkorn|alegreya/.test(hintStr)) {
      category = "serif";
    }

    let family = "";
    for (const [needle, display] of KNOWN_FONT_MAP) {
      if (compact.includes(needle)) {
        family = display;
        break;
      }
    }

    if (!family) {
      const looksSynthetic = /^g_d\d+_f\d+$/i.test(stripped);
      if (!looksSynthetic && stripped) {
        let base = stripped.split(",")[0];
        base = base.replace(/[-_ ]?(BoldItalic|BoldOblique|Regular|Roman|Medium|SemiBold|DemiBold|ExtraBold|UltraBold|Bold|Italic|Oblique|Light|Thin|Black|Heavy|Book|PSMT|MT|PS)$/i, "");
        base = base.replace(/[-_ ]?(BoldItalic|BoldOblique|Bold|Italic|Oblique)$/i, "");
        base = base.trim().replace(/^[-_,\s]+|[-_,\s]+$/g, "");
        if (base && !base.includes(" ") && /[a-z][A-Z]/.test(base)) {
          base = base.replace(/([a-z])([A-Z])/g, "$1 $2");
        }
        family = base;
      }
    }

    if (!family) {
      if (category === "mono") family = "Courier New";
      else if (category === "serif") family = "Times New Roman";
      else family = "Arial";
    }

    let ascent = 0.84;
    if (styleObj && typeof styleObj.ascent === "number" && styleObj.ascent > 0.5 && styleObj.ascent < 1.2) {
      ascent = styleObj.ascent;
    } else if (fontObj && typeof fontObj.ascent === "number" && fontObj.ascent > 0.5 && fontObj.ascent < 1.2) {
      ascent = fontObj.ascent;
    }

    return {
      family,
      rawFontName: stripped || raw,
      category,
      bold,
      italic,
      fontWeight,
      ascent: Number(ascent.toFixed(3))
    };
  }

  function quoteFontName(name) {
    const clean = String(name || "").replace(/['"]/g, "").trim();
    if (!clean) return "";
    return /[^a-zA-Z0-9-]/.test(clean) ? `"${clean}"` : clean;
  }

  function cssFontStack(family, loadedFontFamily = null, category = null) {
    const parts = [];
    if (loadedFontFamily && isFontLoadedInBrowser(loadedFontFamily)) {
      parts.push(quoteFontName(loadedFontFamily));
    }
    const fam = String(family || "").trim();
    const cat = category || inferFontCategory(fam);

    if (fam) parts.push(quoteFontName(fam));
    ensureWebFontLoaded(fam);

    if (cat === "mono") {
      parts.push('"Courier New"', "Consolas", '"Liberation Mono"', '"DejaVu Sans Mono"', "ui-monospace", "monospace");
    } else if (cat === "serif") {
      parts.push('"Times New Roman"', "Georgia", '"Liberation Serif"', '"DejaVu Serif"', "Times", "serif");
    } else {
      parts.push("Arial", "Helvetica", '"Liberation Sans"', '"DejaVu Sans"', "system-ui", "sans-serif");
    }

    const seen = new Set();
    return parts.filter((p) => {
      if (!p) return false;
      const k = p.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    }).join(", ");
  }

  function hasGlyphInFont(fontFamily, ch) {
    if (!fontFamily || !ch || /\s/.test(ch)) return true;
    if (!isFontLoadedInBrowser(fontFamily)) return false;
    const key = `${fontFamily}\0${ch}`;
    if (glyphCache.has(key)) return glyphCache.get(key);

    if (!_glyphCanvas) {
      _glyphCanvas = document.createElement("canvas");
      _glyphCanvas.width = 40;
      _glyphCanvas.height = 40;
      _glyphCtx = _glyphCanvas.getContext("2d", { willReadFrequently: true });
    }

    const ctx = _glyphCtx;
    const drawSig = (fallback) => {
      ctx.clearRect(0, 0, 40, 40);
      ctx.font = `24px ${quoteFontName(fontFamily)}, ${fallback}`;
      ctx.fillStyle = "#000000";
      ctx.textBaseline = "top";
      ctx.fillText(ch, 4, 4);
      const data = new Uint32Array(ctx.getImageData(0, 0, 40, 40).data.buffer);
      let hash = 0;
      let ink = 0;
      for (let i = 0; i < data.length; i++) {
        if (data[i]) {
          ink++;
          hash = ((hash << 5) - hash + data[i] + i) | 0;
        }
      }
      return { hash, ink };
    };

    const a = drawSig('"Times New Roman", serif');
    const b = drawSig('"Courier New", monospace');
    const ok = a.ink > 0 && a.ink === b.ink && a.hash === b.hash;
    glyphCache.set(key, ok);
    return ok;
  }

  async function registerPythonFonts(fontsDict) {
    const map = {};
    if (!fontsDict || typeof fontsDict !== "object" || !document.fonts || !window.FontFace) return map;

    const tasks = Object.entries(fontsDict).map(async ([fontKey, info]) => {
      if (!info || !info.base64) return;
      const cssName = `sq_py_${fontKey}`;
      if (pyFontCache.has(cssName)) {
        map[fontKey] = await pyFontCache.get(cssName);
        return;
      }
      const p = (async () => {
        try {
          const bin = atob(info.base64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          const ff = new FontFace(cssName, bytes.buffer, {
            style: "normal",
            weight: "normal"
          });
          await ff.load();
          document.fonts.add(ff);
          return cssName;
        } catch (err) {
          console.warn("Could not register embedded PDF font:", info.rawName, err);
          return null;
        }
      })();
      pyFontCache.set(cssName, p);
      const loaded = await p;
      if (loaded) map[fontKey] = loaded;
    });

    await Promise.all(tasks);
    return map;
  }

  function uint8ToBase64(bytes) {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }

  function dataUrlToUint8(dataUrl) {
    const parts = String(dataUrl).split(",");
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "image/png";
    const binary = atob(parts[1] || "");
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return { bytes: out, mime };
  }

  function isWinAnsiSafe(text) {
    return /^[\x20-\x7E\n\r\t\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]*$/.test(text || "");
  }

  /* --------------------------------------------------------
     Client-side PDF Page Text Extraction (pdf.js + Exact Vector Color)
     -------------------------------------------------------- */
  async function extractWithPdfJs(pdfDoc, pageIndex, baseCanvas, renderScale, mode = "lines") {
    const pdfjsLib = window.SquirrelApp.getPdfjs();
    const pdfPage = await pdfDoc.getPage(pageIndex + 1);
    const vp1 = pdfPage.getViewport({ scale: 1 });
    const textContent = await pdfPage.getTextContent({ includeMarkedContent: false });
    const styles = textContent.styles || {};

    let opList = null;
    try {
      opList = await pdfPage.getOperatorList();
    } catch {}
    const vecColorEntries = opList ? extractTextColorMapFromOpList(pdfjsLib, opList, vp1) : [];

    const resolveFontMeta = (fontName) => {
      const styleInfo = styles[fontName] || null;
      let fontObj = null;
      try {
        if (pdfPage.commonObjs && pdfPage.commonObjs.has(fontName)) {
          fontObj = pdfPage.commonObjs.get(fontName);
        }
      } catch {}
      const info = cleanPdfFontName(fontName, styleInfo, fontObj);
      const canUseLoaded =
        fontObj &&
        !fontObj.isType3Font &&
        !fontObj.missingFile &&
        fontObj.loadedName &&
        isFontLoadedInBrowser(fontObj.loadedName);
      info.loadedFontFamily = canUseLoaded ? fontObj.loadedName : null;
      if (!info.loadedFontFamily) {
        ensureWebFontLoaded(info.family);
      }
      return info;
    };

    const fontMetaCache = new Map();
    const getMeta = (fontName) => {
      if (!fontMetaCache.has(fontName)) {
        fontMetaCache.set(fontName, resolveFontMeta(fontName));
      }
      return fontMetaCache.get(fontName);
    };

    const rawItems = [];
    for (const item of textContent.items) {
      if (!item || typeof item.str !== "string") continue;
      if (!item.str.trim()) continue;
      const tx = pdfjsLib.Util.transform(vp1.transform, item.transform);
      const fontSize = Math.max(4, Math.hypot(tx[2], tx[3]) || Math.abs(item.height) || 10);
      const angleRad = Math.atan2(tx[1], tx[0]);
      const angleDeg = (angleRad * 180) / Math.PI;
      const baselineX = tx[4];
      const baselineY = tx[5];
      const fontMeta = getMeta(item.fontName);
      const x = baselineX;
      const y = baselineY - fontSize * fontMeta.ascent;
      const w = Math.max(4, item.width > 0 ? item.width : fontSize * item.str.length * 0.55);
      const h = Math.max(fontSize * 1.15, 6);
      const vecColor = matchVectorColor(vecColorEntries, baselineX, baselineY);

      rawItems.push({
        str: item.str,
        x, y, w, h,
        baselineX, baselineY,
        fontSize,
        vecColor,
        rotation: Math.abs(angleDeg) < 2 ? 0 : Math.round(angleDeg),
        fontFamily: fontMeta.family,
        rawFontName: fontMeta.rawFontName,
        fontCategory: fontMeta.category,
        loadedFontFamily: fontMeta.loadedFontFamily,
        fontWeight: fontMeta.fontWeight,
        bold: fontMeta.bold,
        italic: fontMeta.italic,
        ascent: fontMeta.ascent
      });
    }

    let grouped = [];
    if (mode === "words") {
      grouped = rawItems.map((it) => ({
        text: it.str,
        x: it.x, y: it.y, w: it.w, h: it.h,
        baselineY: it.baselineY,
        fontSize: it.fontSize,
        vecColor: it.vecColor,
        lineHeight: 1.0,
        fontFamily: it.fontFamily,
        rawFontName: it.rawFontName,
        fontCategory: it.fontCategory,
        loadedFontFamily: it.loadedFontFamily,
        fontWeight: it.fontWeight,
        bold: it.bold,
        italic: it.italic,
        ascent: it.ascent,
        rotation: it.rotation
      }));
    } else {
      const sorted = rawItems.slice().sort((a, b) => {
        if (Math.abs(a.baselineY - b.baselineY) <= Math.min(a.fontSize, b.fontSize) * 0.45) {
          return a.x - b.x;
        }
        return a.baselineY - b.baselineY;
      });

      const lines = [];
      for (const it of sorted) {
        const last = lines[lines.length - 1];
        if (
          last &&
          last.rotation === 0 &&
          it.rotation === 0 &&
          Math.abs(it.baselineY - last.baselineY) <= Math.min(it.fontSize, last.fontSize) * 0.48 &&
          it.x - (last.x + last.w) <= Math.max(last.fontSize * 1.25, 14) &&
          it.x >= last.x - 4 &&
          Math.abs(it.fontSize - last.fontSize) <= Math.max(last.fontSize * 0.25, 2)
        ) {
          const gap = it.x - (last.x + last.w);
          const needsSpace =
            gap > Math.max(last.fontSize * 0.14, 1.5) &&
            !last.text.endsWith(" ") &&
            !it.str.startsWith(" ");
          last.text += (needsSpace ? " " : "") + it.str;
          const right = Math.max(last.x + last.w, it.x + it.w);
          last.y = Math.min(last.y, it.y);
          last.h = Math.max(last.h, it.y + it.h - last.y);
          last.w = right - last.x;
          if (!last.vecColor && it.vecColor) last.vecColor = it.vecColor;
        } else {
          lines.push({
            text: it.str,
            x: it.x, y: it.y, w: it.w, h: it.h,
            baselineY: it.baselineY,
            fontSize: it.fontSize,
            vecColor: it.vecColor,
            lineHeight: 1.0,
            fontFamily: it.fontFamily,
            rawFontName: it.rawFontName,
            fontCategory: it.fontCategory,
            loadedFontFamily: it.loadedFontFamily,
            fontWeight: it.fontWeight,
            bold: it.bold,
            italic: it.italic,
            ascent: it.ascent,
            rotation: it.rotation
          });
        }
      }

      if (mode === "blocks") {
        const blocks = [];
        for (const ln of lines) {
          const prev = blocks[blocks.length - 1];
          const vGap = prev ? ln.y - (prev.y + prev.h) : Infinity;
          if (
            prev &&
            prev.rotation === 0 &&
            ln.rotation === 0 &&
            Math.abs(ln.x - prev.x) <= 18 &&
            vGap >= -4 &&
            vGap <= prev.fontSize * 1.35 &&
            Math.abs(ln.fontSize - prev.fontSize) <= Math.max(prev.fontSize * 0.2, 2) &&
            ln.bold === prev.bold &&
            ln.italic === prev.italic &&
            ln.fontFamily === prev.fontFamily
          ) {
            prev.text += "\n" + ln.text;
            prev._baselines.push(ln.baselineY);
            const right = Math.max(prev.x + prev.w, ln.x + ln.w);
            prev.w = right - prev.x;
            prev.h = ln.y + ln.h - prev.y;
          } else {
            blocks.push({ ...ln, _baselines: [ln.baselineY] });
          }
        }
        grouped = blocks.map((b) => {
          let lh = 1.2;
          if (b._baselines && b._baselines.length >= 2 && b.fontSize > 0) {
            const deltas = [];
            for (let i = 1; i < b._baselines.length; i++) {
              const d = b._baselines[i] - b._baselines[i - 1];
              if (d > 0) deltas.push(d);
            }
            if (deltas.length) {
              const avg = deltas.reduce((s, v) => s + v, 0) / deltas.length;
              lh = Number(Math.max(0.95, Math.min(2.4, avg / b.fontSize)).toFixed(2));
            }
          }
          delete b._baselines;
          b.lineHeight = lh;
          return b;
        });
      } else {
        grouped = lines;
      }
    }

    const blocks = grouped.map((g, idx) => {
      const rect = {
        x: Math.max(0, g.x),
        y: Math.max(0, g.y),
        w: Math.max(10, g.w + 2),
        h: Math.max(8, g.h)
      };
      const bgColor = sampleBgColor(baseCanvas, rect, renderScale);
      const color = g.vecColor || sampleFgColor(baseCanvas, rect, bgColor, renderScale);
      return {
        id: `tb-${pageIndex}-${idx + 1}`,
        origText: g.text,
        text: g.text,
        origRect: { ...rect },
        x: rect.x,
        y: rect.y,
        w: rect.w,
        h: rect.h,
        fontSize: Number(g.fontSize.toFixed(1)),
        origFontSize: Number(g.fontSize.toFixed(1)),
        fontFamily: g.fontFamily,
        origFontFamily: g.fontFamily,
        rawFontName: g.rawFontName,
        origRawFontName: g.rawFontName,
        fontCategory: g.fontCategory,
        origFontCategory: g.fontCategory,
        loadedFontFamily: g.loadedFontFamily || null,
        origLoadedFontFamily: g.loadedFontFamily || null,
        fontWeight: g.fontWeight || (g.bold ? 700 : 400),
        origFontWeight: g.fontWeight || (g.bold ? 700 : 400),
        bold: !!g.bold,
        origBold: !!g.bold,
        italic: !!g.italic,
        origItalic: !!g.italic,
        ascent: g.ascent || 0.84,
        color,
        origColor: color,
        bgColor,
        coverOriginal: false,
        align: "left",
        lineHeight: g.lineHeight || 1.0,
        origLineHeight: g.lineHeight || 1.0,
        rotation: g.rotation || 0,
        opacity: 1,
        deleted: false,
        modified: false,
        locked: false,
        zIndex: 10 + idx
      };
    });

    return { textBlocks: blocks, pdfImages: [], engine: "browser" };
  }

  /* --------------------------------------------------------
     Unified Page Inspection (Python PyMuPDF if connected, else pdf.js)
     -------------------------------------------------------- */
  async function inspectPage(pageObj, source, baseCanvas, renderScale, mode = "lines") {
    if (!source || source.type !== "pdf") {
      return { textBlocks: [], pdfImages: [], engine: "browser" };
    }

    if (mode === "off") {
      return { textBlocks: [], pdfImages: [], engine: state.connected ? "python" : "browser" };
    }

    if (await detectBackend()) {
      try {
        const data = await callEngine("inspect", {
          body: JSON.stringify({ pdf_base64: uint8ToBase64(source.bytes), page_index: pageObj.pageIndex, mode })
        });
        {
          if (data && data.ok) {
            const pyFontMap = await registerPythonFonts(data.fonts || {});
            const textBlocks = (data.textBlocks || []).map((tb, i) => {
              const rect = { x: tb.x, y: tb.y, w: tb.w, h: tb.h };
              const bgColor = sampleBgColor(baseCanvas, rect, renderScale);
              const fam = tb.fontFamily || "Arial";
              const cat = tb.fontCategory || "sans";
              const loadedFam = tb.fontKey && pyFontMap[tb.fontKey] ? pyFontMap[tb.fontKey] : null;
              if (!loadedFam) ensureWebFontLoaded(fam);
              const fsize = Number((tb.fontSize || 12).toFixed(1));
              const fweight = tb.fontWeight || (tb.bold ? 700 : 400);
              const lh = tb.lineHeight || (mode === "blocks" ? 1.2 : 1.0);
              const cleanCol = tb.color ? normalizeColorHex(tb.color, false) : sampleFgColor(baseCanvas, rect, bgColor, renderScale);
              return {
                id: tb.id || `tb-py-${pageObj.pageIndex}-${i + 1}`,
                origText: tb.text,
                text: tb.text,
                origRect: { ...rect },
                x: rect.x,
                y: rect.y,
                w: rect.w,
                h: rect.h,
                fontSize: fsize,
                origFontSize: fsize,
                fontFamily: fam,
                origFontFamily: fam,
                rawFontName: tb.rawFontName || fam,
                origRawFontName: tb.rawFontName || fam,
                fontCategory: cat,
                origFontCategory: cat,
                loadedFontFamily: loadedFam,
                origLoadedFontFamily: loadedFam,
                fontXref: tb.fontXref != null ? tb.fontXref : null,
                origFontXref: tb.fontXref != null ? tb.fontXref : null,
                fontWeight: fweight,
                origFontWeight: fweight,
                bold: !!tb.bold,
                origBold: !!tb.bold,
                italic: !!tb.italic,
                origItalic: !!tb.italic,
                ascent: tb.ascent || 0.84,
                color: cleanCol,
                origColor: cleanCol,
                bgColor,
                coverOriginal: false,
                align: "left",
                lineHeight: lh,
                origLineHeight: lh,
                rotation: tb.rotation || 0,
                opacity: 1,
                deleted: false,
                modified: false,
                locked: false,
                zIndex: 10 + i
              };
            });

            const pdfImages = (data.pdfImages || []).map((im, i) => {
              const rect = { x: im.x, y: im.y, w: im.w, h: im.h };
              const bgColor = sampleBgColor(baseCanvas, rect, renderScale);
              return {
                id: im.id || `pi-${pageObj.pageIndex}-${i + 1}`,
                xref: im.xref,
                origRect: { ...rect },
                x: rect.x,
                y: rect.y,
                w: rect.w,
                h: rect.h,
                dataUrl: im.dataUrl,
                bgColor,
                rotation: 0,
                opacity: 1,
                deleted: false,
                modified: false,
                locked: false,
                zIndex: 5 + i
              };
            });

            return { textBlocks, pdfImages, engine: "python" };
          }
        }
      } catch (err) {
        console.warn("Python inspect failed, falling back to pdf.js:", err);
      }
    }

    const pdfDoc = await getCachedPdfDoc(source);
    return extractWithPdfJs(pdfDoc, pageObj.pageIndex, baseCanvas, renderScale, mode);
  }

  /* --------------------------------------------------------
     High-DPI Anti-Fringe Canvas Text & Vector Overlay Renderer
     -------------------------------------------------------- */
  function splitLineIntoFontRuns(line, embeddedFamily) {
    const runs = [];
    for (const ch of Array.from(line)) {
      const useEmb = hasGlyphInFont(embeddedFamily, ch);
      const last = runs[runs.length - 1];
      if (last && last.useEmb === useEmb) {
        last.text += ch;
      } else {
        runs.push({ useEmb, text: ch });
      }
    }
    return runs;
  }

  function wrapParagraphsWithMeasure(text, maxW, measureStr) {
    const rawLines = (text || "").split("\n");
    const wrapped = [];
    for (const para of rawLines) {
      if (!para) {
        wrapped.push("");
        continue;
      }
      const words = para.split(" ");
      let cur = "";
      for (const word of words) {
        const test = cur ? `${cur} ${word}` : word;
        if (measureStr(test) > maxW * 1.02 && cur) {
          wrapped.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      wrapped.push(cur);
    }
    return wrapped;
  }

  function drawWrappedTextToCtx(ctx, item, scale = 1) {
    const text = item.text || "";
    const fontSize = (item.fontSize || 14) * scale;
    const weight = item.fontWeight || (item.bold ? 700 : 400);
    const style = item.italic ? "italic" : "normal";
    const sameAsOrigStyle =
      item.origBold === undefined ||
      (!!item.bold === !!item.origBold &&
       !!item.italic === !!item.origItalic &&
       item.fontFamily === item.origFontFamily &&
       (item.fontWeight || (item.bold ? 700 : 400)) === (item.origFontWeight || (item.origBold ? 700 : 400)));
    const embedded =
      sameAsOrigStyle &&
      item.loadedFontFamily &&
      isFontLoadedInBrowser(item.loadedFontFamily)
        ? item.loadedFontFamily
        : null;

    const fallbackStack = cssFontStack(item.fontFamily, null, item.fontCategory);
    const embFontStr = `normal normal ${fontSize}px ${quoteFontName(embedded || "")}, ${fallbackStack}`;
    const fbFontStr = `${style} ${weight} ${fontSize}px ${fallbackStack}`;

    ctx.fillStyle = item.color || "#000000";
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;

    const maxW = Math.max(8, item.w * scale);
    const lineH = fontSize * (item.lineHeight || 1.0);
    const ascent = item.ascent && item.ascent > 0.5 && item.ascent < 1.2 ? item.ascent : 0.84;
    const align = item.align || "left";

    const measureStr = (str) => {
      if (!embedded) {
        ctx.font = fbFontStr;
        return ctx.measureText(str).width;
      }
      let total = 0;
      for (const run of splitLineIntoFontRuns(str, embedded)) {
        ctx.font = run.useEmb ? embFontStr : fbFontStr;
        total += ctx.measureText(run.text).width;
      }
      return total;
    };

    const wrapped = wrapParagraphsWithMeasure(text, maxW, measureStr);

    const firstBaseY =
      wrapped.length === 1 && (item.lineHeight || 1.0) > 1.02
        ? ascent * fontSize + ((lineH - fontSize) / 2) * 0.5
        : ascent * fontSize;

    wrapped.forEach((ln, idx) => {
      const lw = measureStr(ln);
      let startX = 0;
      if (align === "center") startX = (maxW - lw) / 2;
      else if (align === "right") startX = maxW - lw;

      const by = firstBaseY + idx * lineH;
      if (!embedded) {
        ctx.font = fbFontStr;
        ctx.fillText(ln, startX, by);
      } else {
        let cx = startX;
        for (const run of splitLineIntoFontRuns(ln, embedded)) {
          ctx.font = run.useEmb ? embFontStr : fbFontStr;
          ctx.fillText(run.text, cx, by);
          cx += ctx.measureText(run.text).width;
        }
      }
    });
  }

  function renderTextToPngBytes(item, preferredDpiScale = 6) {
    const fsize = item.fontSize || 14;
    const padX = Math.max(6, Math.ceil(fsize * 0.35));
    const padY = Math.max(5, Math.ceil(fsize * 0.3));
    const drawW = Math.max(4, item.w) + padX * 2;
    const drawH = Math.max(4, item.h) + padY * 2;

    // Adaptive supersampling up to 6× (capped safely at 3800px max dimension)
    const maxAllowedScale = Math.max(2, Math.floor(3800 / Math.max(drawW, drawH)));
    const dpiScale = Math.min(preferredDpiScale, maxAllowedScale);

    const wPx = Math.max(16, Math.ceil(drawW * dpiScale));
    const hPx = Math.max(16, Math.ceil(drawH * dpiScale));
    const canvas = document.createElement("canvas");
    canvas.width = wPx;
    canvas.height = hPx;

    // Use opaque solid background when fillColor is set or item replaces un-moved original text
    // to completely prevent alpha-compositing halos/gray fringes
    const hasOpaqueFill = item.fillColor && item.fillColor !== "transparent";
    const isUnmovedOriginal =
      item.origRect &&
      (item.coverOriginal || item.modified) &&
      Math.abs(item.x - item.origRect.x) < 1.5 &&
      Math.abs(item.y - item.origRect.y) < 1.5 &&
      !item.rotation &&
      (item.opacity == null || item.opacity >= 0.99);
    const solidBg = hasOpaqueFill
      ? item.fillColor
      : (isUnmovedOriginal && item.bgColor ? item.bgColor : null);

    const ctx = canvas.getContext("2d", { alpha: !solidBg });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (solidBg) {
      ctx.fillStyle = solidBg;
      ctx.fillRect(0, 0, wPx, hPx);
    } else {
      ctx.clearRect(0, 0, wPx, hPx);
    }

    ctx.save();
    ctx.globalAlpha = item.opacity != null ? item.opacity : 1;
    // CRITICAL FIX: translate by (padX, padY) so text stays locked to (item.x, item.y)
    ctx.translate(padX * dpiScale, padY * dpiScale);
    drawWrappedTextToCtx(ctx, item, dpiScale);
    ctx.restore();

    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        resolve({
          bytes: new Uint8Array(await blob.arrayBuffer()),
          padX,
          padY,
          drawW,
          drawH
        });
      }, "image/png");
    });
  }

  function renderShapeToPngBytes(obj, dpiScale = 4) {
    const pad = Math.max(6, (obj.strokeWidth || 2) * 2 + 6);
    const wPt = Math.max(4, obj.w) + pad * 2;
    const hPt = Math.max(4, obj.h) + pad * 2;
    const maxAllowedScale = Math.max(2, Math.floor(3400 / Math.max(wPt, hPt)));
    const sc = Math.min(dpiScale, maxAllowedScale);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(8, Math.ceil(wPt * sc));
    canvas.height = Math.max(8, Math.ceil(hPt * sc));
    const ctx = canvas.getContext("2d");
    ctx.scale(sc, sc);
    ctx.translate(pad, pad);
    ctx.globalAlpha = obj.opacity != null ? obj.opacity : 1;
    drawShapeToCtx(ctx, obj, 0, 0, 1);
    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        resolve({
          bytes: new Uint8Array(await blob.arrayBuffer()),
          pad,
          drawW: wPt,
          drawH: hPt
        });
      }, "image/png");
    });
  }

  function drawShapeToCtx(ctx, obj, ox, oy, scale) {
    const w = obj.w * scale;
    const h = obj.h * scale;
    const sw = (obj.strokeWidth || 2) * scale;
    ctx.save();
    ctx.translate(ox, oy);

    if (obj.type === "rect") {
      if (obj.fillColor && obj.fillColor !== "transparent") {
        ctx.fillStyle = obj.fillColor;
        ctx.fillRect(0, 0, w, h);
      }
      if (sw > 0 && obj.strokeColor && obj.strokeColor !== "transparent") {
        ctx.strokeStyle = obj.strokeColor;
        ctx.lineWidth = sw;
        ctx.strokeRect(sw / 2, sw / 2, Math.max(0, w - sw), Math.max(0, h - sw));
      }
    } else if (obj.type === "ellipse") {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, Math.max(1, w / 2 - sw / 2), Math.max(1, h / 2 - sw / 2), 0, 0, Math.PI * 2);
      if (obj.fillColor && obj.fillColor !== "transparent") {
        ctx.fillStyle = obj.fillColor;
        ctx.fill();
      }
      if (sw > 0 && obj.strokeColor && obj.strokeColor !== "transparent") {
        ctx.strokeStyle = obj.strokeColor;
        ctx.lineWidth = sw;
        ctx.stroke();
      }
    } else if (obj.type === "arrow") {
      const x1 = obj.dirX < 0 ? w : 0;
      const y1 = obj.dirY < 0 ? h : 0;
      const x2 = obj.dirX < 0 ? 0 : w;
      const y2 = obj.dirY < 0 ? 0 : h;
      ctx.strokeStyle = obj.strokeColor || "#ef4444";
      ctx.fillStyle = obj.strokeColor || "#ef4444";
      ctx.lineWidth = sw;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      const ang = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(10 * scale, sw * 4.2);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(ang - Math.PI / 6), y2 - headLen * Math.sin(ang - Math.PI / 6));
      ctx.lineTo(x2 - headLen * Math.cos(ang + Math.PI / 6), y2 - headLen * Math.sin(ang + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if (obj.type === "path" && Array.isArray(obj.points) && obj.points.length > 1) {
      ctx.strokeStyle = obj.strokeColor || (obj.highlighter ? "#fde047" : "#2563eb");
      ctx.lineWidth = sw;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      obj.points.forEach((pt, idx) => {
        const px = pt.nx * w;
        const py = pt.ny * h;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  function loadImageEl(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  /* --------------------------------------------------------
     Composite Thumbnail Preview for Main Page Grid
     -------------------------------------------------------- */
  async function renderCompositePreview(pageObj, source) {
    const maxDim = 540;
    const scale = Math.min(2, maxDim / Math.max(pageObj.natW, pageObj.natH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(pageObj.natW * scale);
    canvas.height = Math.ceil(pageObj.natH * scale);
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await renderPageToCanvas(pageObj, source, canvas, scale);

    const edits = pageObj.edits;
    if (!edits) return canvas.toDataURL("image/png");

    for (const tb of edits.textBlocks || []) {
      if ((tb.coverOriginal || tb.deleted || tb.modified) && tb.origRect) {
        ctx.fillStyle = tb.bgColor || "#ffffff";
        ctx.fillRect(
          (tb.origRect.x - 1) * scale,
          (tb.origRect.y - 1) * scale,
          (tb.origRect.w + 2) * scale,
          (tb.origRect.h + 2) * scale
        );
      }
    }
    for (const pi of edits.pdfImages || []) {
      if ((pi.deleted || pi.modified) && pi.origRect) {
        ctx.fillStyle = pi.bgColor || "#ffffff";
        ctx.fillRect(pi.origRect.x * scale, pi.origRect.y * scale, pi.origRect.w * scale, pi.origRect.h * scale);
      }
    }
    for (const obj of edits.objects || []) {
      if (obj.type === "region" && obj.origRect) {
        ctx.fillStyle = obj.bgColor || "#ffffff";
        ctx.fillRect(obj.origRect.x * scale, obj.origRect.y * scale, obj.origRect.w * scale, obj.origRect.h * scale);
      }
    }

    const renderList = [];
    for (const pi of edits.pdfImages || []) {
      if (!pi.deleted && pi.modified) renderList.push({ kind: "pdfImage", item: pi });
    }
    for (const tb of edits.textBlocks || []) {
      if (!tb.deleted && (tb.modified || tb.coverOriginal)) renderList.push({ kind: "text", item: tb });
    }
    for (const obj of edits.objects || []) {
      renderList.push({
        kind: obj.type === "text" ? "text" : obj.type === "image" || obj.type === "region" ? "image" : "shape",
        item: obj
      });
    }
    renderList.sort((a, b) => (a.item.zIndex || 0) - (b.item.zIndex || 0));

    for (const entry of renderList) {
      const it = entry.item;
      ctx.save();
      ctx.globalAlpha = it.opacity != null ? it.opacity : 1;
      const cx = (it.x + it.w / 2) * scale;
      const cy = (it.y + it.h / 2) * scale;
      if (it.rotation) {
        ctx.translate(cx, cy);
        ctx.rotate((it.rotation * Math.PI) / 180);
        ctx.translate(-cx, -cy);
      }
      if (entry.kind === "text") {
        if (it.fillColor && it.fillColor !== "transparent") {
          ctx.fillStyle = it.fillColor;
          ctx.fillRect(it.x * scale, it.y * scale, it.w * scale, it.h * scale);
        }
        ctx.translate(it.x * scale, it.y * scale);
        drawWrappedTextToCtx(ctx, it, scale);
      } else if (entry.kind === "image" || entry.kind === "pdfImage") {
        if (it.dataUrl) {
          try {
            const img = await loadImageEl(it.dataUrl);
            ctx.drawImage(img, it.x * scale, it.y * scale, it.w * scale, it.h * scale);
          } catch {}
        }
      } else {
        drawShapeToCtx(ctx, it, it.x * scale, it.y * scale, scale);
      }
      ctx.restore();
    }

    return canvas.toDataURL("image/png");
  }

  /* --------------------------------------------------------
     PDF Export — in-browser PyMuPDF engine
     -------------------------------------------------------- */
  const ENGINE_FONTS = /^(arial|helvetica|times new roman|courier new|calibri|cambria|liberation (sans|serif|mono)|dejavu (sans|serif)|carlito|caladea)$/i;

  // Images the engine cannot take as-is (rotated, WebP, SVG) become upright PNGs
  async function uprightPng(it) {
    if (!it.dataUrl || (!it.rotation && /^data:image\/(png|jpe?g)/i.test(it.dataUrl))) return it;
    const img = await loadImageEl(it.dataUrl);
    const rad = ((it.rotation || 0) * Math.PI) / 180;
    const w = Math.abs(it.w * Math.cos(rad)) + Math.abs(it.h * Math.sin(rad));
    const h = Math.abs(it.w * Math.sin(rad)) + Math.abs(it.h * Math.cos(rad));
    const k = Math.min(4000 / Math.max(w, h), Math.max(3, img.naturalWidth / it.w));
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(w * k);
    canvas.height = Math.ceil(h * k);
    const ctx = canvas.getContext("2d");
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, (-it.w * k) / 2, (-it.h * k) / 2, it.w * k, it.h * k);
    return { ...it, dataUrl: canvas.toDataURL("image/png"), x: it.x + (it.w - w) / 2, y: it.y + (it.h - h) / 2, w, h, rotation: 0 };
  }

  // Web fonts have no TTF for the engine: keep them looking as chosen by drawing them as a picture
  async function prepareEdits(edits, rasterized) {
    if (!edits) return null;
    const textBlocks = [];
    const objects = [];
    const needsPicture = (t) => !ENGINE_FONTS.test(t.fontFamily || "Arial") &&
      !(customFonts.get(t.fontFamily) || {}).vectorCapable;
    const picture = async (t) => {
      await ensureFontReadyForRender(t);
      const r = await renderTextToPngBytes({ ...t, origRect: null }, 6);
      rasterized.add(t.fontFamily);
      return uprightPng({
        type: "image", dataUrl: "data:image/png;base64," + uint8ToBase64(r.bytes), zIndex: t.zIndex,
        x: t.x - r.padX, y: t.y - r.padY, w: r.drawW, h: r.drawH, rotation: t.rotation || 0
      });
    };
    for (const tb of edits.textBlocks || []) {
      const restyled = ["fontFamily", "fontWeight", "bold", "italic"].some((key) => {
        const orig = tb["orig" + key[0].toUpperCase() + key.slice(1)];
        return orig !== undefined && orig !== tb[key];
      });
      if (restyled && !tb.deleted && needsPicture(tb)) {
        textBlocks.push({ ...tb, deleted: true, modified: true });
        objects.push(await picture(tb));
      } else {
        textBlocks.push(tb);
      }
    }
    for (const obj of edits.objects || []) {
      if (obj.type === "text" && obj.text && needsPicture(obj)) objects.push(await picture(obj));
      else objects.push(obj.type === "image" || obj.type === "region" ? await uprightPng(obj) : obj);
    }
    const pdfImages = [];
    for (const im of edits.pdfImages || []) pdfImages.push(im.modified && !im.deleted ? await uprightPng(im) : im);
    return { textBlocks, objects, pdfImages };
  }

  async function exportViaEngine(pagesList, sourcesMap, onProgress) {
    if (onProgress) onProgress("Building PDF in your browser…");
    const usedIds = new Set(pagesList.map((p) => p.sourceId));
    const serializedSources = {};
    for (const sid of usedIds) {
      const src = sourcesMap.get(sid);
      if (!src) continue;
      serializedSources[sid] = {
        id: src.id,
        name: src.name,
        type: src.type,
        mimeType: src.mimeType,
        base64: uint8ToBase64(src.bytes)
      };
    }

    const rasterized = new Set();
    const names = [];
    const pages = [];
    for (const p of pagesList) {
      const edits = p.hasEdits ? await prepareEdits(p.edits, rasterized) : null;
      if (edits) {
        for (const t of [...edits.textBlocks, ...edits.objects]) {
          if (!(t.modified || t.type === "text")) continue;
          const generic = t.fontCategory === "serif" ? "times" : t.fontCategory === "mono" ? "courier" : "";
          names.push(t.rawFontName, t.fontFamily, generic);
        }
      }
      pages.push({
        id: p.id, sourceId: p.sourceId, pageIndex: p.pageIndex, rotation: p.rotation || 0,
        natW: p.natW, natH: p.natH, edits
      });
    }
    await ensureFonts(names.join(" "));
    const out = await callEngine("export", {
      body: JSON.stringify({ sources: serializedSources, customFonts: getCustomFontsPayload(), pages })
    });
    const notes = [out.warnings, rasterized.size ? `Шрифт ${[...rasterized].join(", ")} вставлен картинкой. Для векторного текста загрузите его .ttf.` : ""]
      .filter(Boolean).join("\n");
    if (notes && window.SquirrelApp) window.SquirrelApp.toast(notes, true, 9000);
    return { bytes: out.bytes, engine: "wasm" };
  }

  /* --------------------------------------------------------
     PDF Export — Pure Browser pdf-lib + fontkit Path
     -------------------------------------------------------- */
  async function rasterizeImageToPngBytes(objectUrl) {
    const img = await loadImageEl(objectUrl);
    const canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    canvas.getContext("2d").drawImage(img, 0, 0);
    const blob = await new Promise((res) => canvas.toBlob(res, "image/png"));
    return new Uint8Array(await blob.arrayBuffer());
  }

  async function pickStandardFont(outDoc, cache, family, bold, italic) {
    const { StandardFonts } = window.PDFLib;
    let key = "Helvetica";
    if (family === "Courier New") key = "Courier";
    else if (family === "Times New Roman") key = "TimesRoman";

    let enumName = key;
    if (key === "Helvetica") {
      if (bold && italic) enumName = "HelveticaBoldOblique";
      else if (bold) enumName = "HelveticaBold";
      else if (italic) enumName = "HelveticaOblique";
      else enumName = "Helvetica";
    } else if (key === "TimesRoman") {
      if (bold && italic) enumName = "TimesRomanBoldItalic";
      else if (bold) enumName = "TimesRomanBold";
      else if (italic) enumName = "TimesRomanItalic";
      else enumName = "TimesRoman";
    } else {
      if (bold && italic) enumName = "CourierBoldOblique";
      else if (bold) enumName = "CourierBold";
      else if (italic) enumName = "CourierOblique";
      else enumName = "Courier";
    }

    if (!cache.has(enumName)) {
      cache.set(enumName, await outDoc.embedFont(StandardFonts[enumName]));
    }
    return cache.get(enumName);
  }

  async function embedDataUrlImage(outDoc, dataUrl) {
    const { bytes, mime } = dataUrlToUint8(dataUrl);
    if (/jpe?g/i.test(mime)) {
      try { return await outDoc.embedJpg(bytes); } catch {}
    }
    try { return await outDoc.embedPng(bytes); } catch {}
    const pngBytes = await rasterizeImageToPngBytes(dataUrl);
    return outDoc.embedPng(pngBytes);
  }

  function isTrueBase14StandardFont(item) {
    if (item.loadedFontFamily && isFontLoadedInBrowser(item.loadedFontFamily)) {
      const raw = String(item.origRawFontName || item.rawFontName || "").toLowerCase();
      return /^(helvetica|times-?roman|times-?bold|times-?italic|courier)(-(bold|italic|oblique|bolditalic|boldoblique))?$/.test(raw);
    }
    return item.fontFamily === "Helvetica" || item.fontFamily === "Times New Roman" || item.fontFamily === "Courier New";
  }

  function drawVectorTextPdfLib(outPage, font, it, visH) {
    const { degrees, rgb } = window.PDFLib;
    const size = it.fontSize || 12;
    const ascent = it.ascent && it.ascent > 0.5 && it.ascent < 1.2 ? it.ascent : 0.84;
    const lineH = size * (it.lineHeight || 1.0);
    const c = hexToRgb01(it.color || "#000000");
    const opacity = it.opacity != null ? it.opacity : 1;
    const maxW = Math.max(20, it.w * 1.02);
    const align = it.align || "left";
    const wrapped = wrapParagraphsWithMeasure(it.text || "", maxW, (s) => font.widthOfTextAtSize(s, size));

    const firstBaseY =
      wrapped.length === 1 && (it.lineHeight || 1.0) > 1.02
        ? it.y + ascent * size + ((lineH - size) / 2) * 0.5
        : it.y + ascent * size;

    wrapped.forEach((ln, idx) => {
      if (!ln) return;
      const lw = font.widthOfTextAtSize(ln, size);
      let startX = it.x;
      if (align === "center") startX = it.x + (it.w - lw) / 2;
      else if (align === "right") startX = it.x + it.w - lw;
      const cy = firstBaseY + idx * lineH;

      const opts = {
        x: startX,
        y: visH - cy,
        size,
        font,
        color: rgb(c.r, c.g, c.b),
        opacity
      };
      if (it.rotation) {
        opts.rotate = degrees(-it.rotation);
      }
      outPage.drawText(ln, opts);
    });
  }

  async function exportViaBrowser(pagesList, sourcesMap, onProgress) {
    const { PDFDocument, degrees, rgb } = window.PDFLib;
    const outDoc = await PDFDocument.create();
    outDoc.setProducer("Squirrel.pdf (100% client-side)");
    outDoc.setCreator("Squirrel.pdf");

    const hasFontkit = typeof window.fontkit !== "undefined" && typeof outDoc.registerFontkit === "function";
    if (hasFontkit) {
      try { outDoc.registerFontkit(window.fontkit); } catch {}
    }

    const pdfCache = new Map();
    const imgCache = new Map();
    const fontCache = new Map();
    const customEmbeddedCache = new Map();

    const getEmbeddedCustomFont = async (familyName) => {
      if (!hasFontkit) return null;
      const entry = customFonts.get(familyName);
      if (!entry || !entry.vectorCapable || !entry.bytes) return null;
      if (customEmbeddedCache.has(familyName)) return customEmbeddedCache.get(familyName);
      try {
        const emb = await outDoc.embedFont(entry.bytes, { subset: true });
        customEmbeddedCache.set(familyName, emb);
        return emb;
      } catch (err) {
        console.warn("fontkit could not embed custom font:", familyName, err);
        customEmbeddedCache.set(familyName, null);
        return null;
      }
    };

    for (let i = 0; i < pagesList.length; i++) {
      const item = pagesList[i];
      const src = sourcesMap.get(item.sourceId);
      if (!src) continue;
      if (onProgress) onProgress(`Exporting page ${i + 1}/${pagesList.length}…`);

      let outPage;
      const visW = item.natW;
      const visH = item.natH;

      if (src.type === "pdf") {
        let srcDoc = pdfCache.get(src.id);
        if (!srcDoc) {
          srcDoc = await PDFDocument.load(src.bytes);
          pdfCache.set(src.id, srcDoc);
        }

        if (!item.hasEdits) {
          const [copiedPage] = await outDoc.copyPages(srcDoc, [item.pageIndex]);
          const currentAngle = copiedPage.getRotation().angle || 0;
          copiedPage.setRotation(degrees((currentAngle + (item.rotation || 0)) % 360));
          outDoc.addPage(copiedPage);
          continue;
        }

        const [embeddedBase] = await outDoc.embedPdf(srcDoc, [item.pageIndex]);
        outPage = outDoc.addPage([visW, visH]);
        outPage.drawPage(embeddedBase, { x: 0, y: 0, width: visW, height: visH });
      } else {
        let embedded = imgCache.get(src.id);
        if (!embedded) {
          if (src.mimeType === "image/jpeg") {
            try { embedded = await outDoc.embedJpg(src.bytes); }
            catch { embedded = await outDoc.embedPng(await rasterizeImageToPngBytes(src.objectUrl)); }
          } else {
            try { embedded = await outDoc.embedPng(src.bytes); }
            catch { embedded = await outDoc.embedPng(await rasterizeImageToPngBytes(src.objectUrl)); }
          }
          imgCache.set(src.id, embedded);
        }
        outPage = outDoc.addPage([visW, visH]);
        outPage.drawImage(embedded, { x: 0, y: 0, width: visW, height: visH });
      }

      const edits = item.edits;
      if (edits) {
        const drawCover = (r, bgHex) => {
          if (!r) return;
          const c = hexToRgb01(bgHex || "#ffffff");
          outPage.drawRectangle({
            x: r.x - 1,
            y: visH - (r.y + r.h + 1),
            width: r.w + 2,
            height: r.h + 2,
            color: rgb(c.r, c.g, c.b),
            borderWidth: 0
          });
        };

        for (const tb of edits.textBlocks || []) {
          if ((tb.coverOriginal || tb.deleted || tb.modified) && tb.origRect) {
            drawCover(tb.origRect, tb.bgColor);
          }
        }
        for (const pi of edits.pdfImages || []) {
          if ((pi.deleted || pi.modified) && pi.origRect) {
            drawCover(pi.origRect, pi.bgColor);
          }
        }
        for (const obj of edits.objects || []) {
          if (obj.type === "region" && obj.origRect) {
            drawCover(obj.origRect, obj.bgColor);
          }
        }

        const itemsToDraw = [];
        for (const pi of edits.pdfImages || []) {
          if (!pi.deleted && pi.modified) itemsToDraw.push({ kind: "image", item: pi });
        }
        for (const tb of edits.textBlocks || []) {
          if (!tb.deleted && (tb.modified || tb.coverOriginal)) itemsToDraw.push({ kind: "text", item: tb });
        }
        for (const obj of edits.objects || []) {
          itemsToDraw.push({
            kind: obj.type === "text" ? "text" : obj.type === "image" || obj.type === "region" ? "image" : "shape",
            item: obj
          });
        }
        itemsToDraw.sort((a, b) => (a.item.zIndex || 0) - (b.item.zIndex || 0));

        for (const entry of itemsToDraw) {
          const it = entry.item;
          const opacity = it.opacity != null ? it.opacity : 1;

          if (entry.kind === "text") {
            if (it.fillColor && it.fillColor !== "transparent") {
              const fc = hexToRgb01(it.fillColor);
              outPage.drawRectangle({
                x: it.x,
                y: visH - (it.y + it.h),
                width: it.w,
                height: it.h,
                color: rgb(fc.r, fc.g, fc.b),
                opacity
              });
            }

            // Tier 1: Uploaded custom TTF/OTF embedded as TRUE vector text via fontkit!
            const customVecFont = customFonts.has(it.fontFamily)
              ? await getEmbeddedCustomFont(it.fontFamily)
              : null;
            if (customVecFont && !it.rotation) {
              drawVectorTextPdfLib(outPage, customVecFont, it, visH);
              continue;
            }

            // Tier 2: Genuine Base14 Latin standard font as native vector text
            const useNativeVector =
              !it.rotation &&
              (!it.align || it.align === "left") &&
              isWinAnsiSafe(it.text || "") &&
              (!it.fontWeight || it.fontWeight === 400 || it.fontWeight === 700) &&
              isTrueBase14StandardFont(it);

            if (useNativeVector) {
              const font = await pickStandardFont(outDoc, fontCache, it.fontFamily, it.bold, it.italic);
              drawVectorTextPdfLib(outPage, font, it, visH);
            } else {
              // Tier 3: Await exact Google/custom font weight, render 6× anti-fringe PNG with fixed padX/padY alignment
              await ensureFontReadyForRender(it);
              const rendered = await renderTextToPngBytes(it, 6);
              const pngImg = await outDoc.embedPng(rendered.bytes);
              if (it.rotation) {
                const rad = (-it.rotation * Math.PI) / 180;
                const cx = it.x + it.w / 2;
                const cy = visH - (it.y + it.h / 2);
                const dx = -rendered.drawW / 2;
                const dy = -rendered.drawH / 2;
                outPage.drawImage(pngImg, {
                  x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
                  y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
                  width: rendered.drawW,
                  height: rendered.drawH,
                  rotate: degrees(-it.rotation)
                });
              } else {
                outPage.drawImage(pngImg, {
                  x: it.x - rendered.padX,
                  y: visH - (it.y - rendered.padY + rendered.drawH),
                  width: rendered.drawW,
                  height: rendered.drawH
                });
              }
            }
          } else if (entry.kind === "image" && it.dataUrl) {
            const emb = await embedDataUrlImage(outDoc, it.dataUrl);
            if (it.rotation) {
              const rad = (-it.rotation * Math.PI) / 180;
              const cx = it.x + it.w / 2;
              const cy = visH - (it.y + it.h / 2);
              const dx = -it.w / 2;
              const dy = -it.h / 2;
              outPage.drawImage(emb, {
                x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
                y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
                width: it.w,
                height: it.h,
                rotate: degrees(-it.rotation),
                opacity
              });
            } else {
              outPage.drawImage(emb, {
                x: it.x,
                y: visH - (it.y + it.h),
                width: it.w,
                height: it.h,
                opacity
              });
            }
          } else if (entry.kind === "shape") {
            if (it.type === "rect" && !it.rotation) {
              const hasFill = it.fillColor && it.fillColor !== "transparent";
              const hasStroke = (it.strokeWidth || 0) > 0 && it.strokeColor && it.strokeColor !== "transparent";
              const fc = hasFill ? hexToRgb01(it.fillColor) : null;
              const sc = hasStroke ? hexToRgb01(it.strokeColor) : null;
              outPage.drawRectangle({
                x: it.x,
                y: visH - (it.y + it.h),
                width: it.w,
                height: it.h,
                color: fc ? rgb(fc.r, fc.g, fc.b) : undefined,
                borderColor: sc ? rgb(sc.r, sc.g, sc.b) : undefined,
                borderWidth: hasStroke ? it.strokeWidth : 0,
                opacity: hasFill ? opacity : undefined,
                borderOpacity: hasStroke ? opacity : undefined
              });
            } else {
              const rendered = await renderShapeToPngBytes(it, 4);
              const pngImg = await outDoc.embedPng(rendered.bytes);
              if (it.rotation) {
                const rad = (-it.rotation * Math.PI) / 180;
                const cx = it.x + it.w / 2;
                const cy = visH - (it.y + it.h / 2);
                const dx = -rendered.drawW / 2;
                const dy = -rendered.drawH / 2;
                outPage.drawImage(pngImg, {
                  x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
                  y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
                  width: rendered.drawW,
                  height: rendered.drawH,
                  rotate: degrees(-it.rotation)
                });
              } else {
                outPage.drawImage(pngImg, {
                  x: it.x - rendered.pad,
                  y: visH - (it.y - rendered.pad + rendered.drawH),
                  width: rendered.drawW,
                  height: rendered.drawH
                });
              }
            }
          }
        }
      }

      if ((item.rotation || 0) % 360 !== 0) {
        outPage.setRotation(degrees(item.rotation % 360));
      }
    }

    const outBytes = await outDoc.save();
    return { bytes: outBytes, engine: "browser" };
  }

  async function exportPages(pagesList, sourcesMap, options = {}) {
    const hasAnyEdits = pagesList.some((p) => p.hasEdits);
    if (hasAnyEdits && (await detectBackend())) {
      try {
        return await exportViaEngine(pagesList, sourcesMap, options.onProgress);
      } catch (err) {
        console.warn("Engine export failed:", err);
        state.error = err.message;
        if (options.preview || (pagesList.some((p) => p.hasEdits && (p.edits.textBlocks || []).some((t) => t.modified || t.deleted)))) throw err;
      }
    }
    // Never produce a degraded file for edited PDF text (pictures, white patches, deleted text left inside)
    const touchesPdfText = pagesList.some((p) => p.hasEdits && (p.edits.textBlocks || []).some((t) => t.modified || t.deleted));
    if (touchesPdfText) {
      throw new Error(`Экспорт остановлен: PDF-движок не загрузился (${(String(state.error || "").match(/^\w*Error: .*$/gm) || [state.error || "неизвестная ошибка"]).pop().slice(0, 120)}). Обновите страницу (Ctrl+F5).`);
    }
    return exportViaBrowser(pagesList, sourcesMap, options.onProgress);
  }

  // Expose public engine API & auto-check local Python server on load
  window.SquirrelPdfEngine = {
    detectBackend,
    loadLocalFont,
    getBackendStatus,
    getCachedPdfDoc,
    releaseSource,
    releaseAllSources,
    renderPageToCanvas,
    sampleBgColor,
    sampleFgColor,
    inspectPage,
    renderCompositePreview,
    exportPages,
    cssFontStack,
    isFontLoadedInBrowser,
    ensureWebFontLoaded,
    getFontCatalog,
    inferFontCategory,
    registerCustomFontFile,
    getCustomFontsPayload
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(detectBackend, 250);
  });
})();

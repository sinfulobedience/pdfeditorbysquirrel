/* =====================================================================
   Squirrel.pdf — Unified PDF Engine Bridge (pdf-engine.js)
   Connects index.html & editor.js to:
     1. Pure browser engine (pdf.js text/geometry + pdf-lib export)
     2. Optional local Python PyMuPDF server (server.py + pdf_engine.py)
   ===================================================================== */
(() => {
  "use strict";

  const DEFAULT_PY_URL = "http://127.0.0.1:8765";

  const state = {
    connected: false,
    url: DEFAULT_PY_URL,
    version: null,
    fontName: null,
    lastChecked: 0
  };

  function getCandidateUrls() {
    const urls = [];
    if (window.location && /^https?:$/i.test(window.location.protocol)) {
      const origin = window.location.origin;
      if (/127\.0\.0\.1|localhost/i.test(origin)) {
        urls.push(origin);
      }
    }
    if (!urls.includes(DEFAULT_PY_URL)) urls.push(DEFAULT_PY_URL);
    return urls;
  }

  async function detectBackend(force = false) {
    if (!force && Date.now() - state.lastChecked < 5000) return state.connected;
    state.lastChecked = Date.now();

    for (const baseUrl of getCandidateUrls()) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 1100);
      try {
        const res = await fetch(`${baseUrl}/api/health`, {
          method: "GET",
          mode: "cors",
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok) {
            state.connected = true;
            state.url = baseUrl;
            state.version = data.version || "";
            state.fontName = data.cyrillic_font || "system default";
            if (window.SquirrelApp && window.SquirrelApp.updateEngineBadges) {
              window.SquirrelApp.updateEngineBadges(state);
            }
            return true;
          }
        }
      } catch {
        clearTimeout(timer);
      }
    }

    state.connected = false;
    state.version = null;
    state.fontName = null;
    if (window.SquirrelApp && window.SquirrelApp.updateEngineBadges) {
      window.SquirrelApp.updateEngineBadges(state);
    }
    return false;
  }

  function getBackendStatus() {
    return { ...state };
  }

  /* --------------------------------------------------------
     Color & Pixel Sampling Helpers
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

  function median(arr) {
    if (!arr.length) return 255;
    const s = arr.slice().sort((a, b) => a - b);
    const mid = Math.floor(s.length / 2);
    return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  }

  function colorDist(r1, g1, b1, r2, g2, b2) {
    return Math.hypot(r1 - r2, g1 - g2, b1 - b2);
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
      return rgbToHex(median(rs), median(gs), median(bs));
    } catch {
      return "#ffffff";
    }
  }

  function sampleFgColor(canvas, rect, bgHex, scale) {
    if (!canvas || !rect) return "#111111";
    try {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const W = canvas.width;
      const H = canvas.height;
      const x0 = Math.max(0, Math.floor(rect.x * scale));
      const y0 = Math.max(0, Math.floor(rect.y * scale));
      const w = Math.max(1, Math.min(W - x0, Math.ceil(rect.w * scale)));
      const h = Math.max(1, Math.min(H - y0, Math.ceil(rect.h * scale)));
      const data = ctx.getImageData(x0, y0, w, h).data;
      const bg = hexToRgb255(bgHex || "#ffffff");

      const candidates = [];
      const stride = Math.max(1, Math.floor((w * h) / 600));
      for (let i = 0; i < w * h; i += stride) {
        const p = i * 4;
        const r = data[p], g = data[p + 1], b = data[p + 2];
        const dist = colorDist(r, g, b, bg.r, bg.g, bg.b);
        if (dist > 32) {
          candidates.push({ dist, r, g, b });
        }
      }
      if (!candidates.length) {
        const lum = 0.299 * bg.r + 0.587 * bg.g + 0.114 * bg.b;
        return lum < 128 ? "#ffffff" : "#111111";
      }
      candidates.sort((a, b) => b.dist - a.dist);
      const top = candidates.slice(0, Math.max(1, Math.ceil(candidates.length * 0.35)));
      return rgbToHex(
        median(top.map((c) => c.r)),
        median(top.map((c) => c.g)),
        median(top.map((c) => c.b))
      );
    } catch {
      return "#111111";
    }
  }

  /* --------------------------------------------------------
     Font Classification & Encoding Helpers
     -------------------------------------------------------- */
  function classifyFont(rawFontName, styleObj) {
    const f = `${rawFontName || ""} ${(styleObj && styleObj.fontFamily) || ""}`.toLowerCase();
    let family = "Inter";
    if (/courier|mono|consolas|menlo|fixed/.test(f)) family = "Courier New";
    else if (/times|serif|georgia|garamond|palatino|cambria|minion/.test(f)) family = "Times New Roman";
    else if (/helvetica|arial|sans|inter|roboto|calibri/.test(f)) family = "Inter";

    const bold = /bold|black|heavy|semibold|demi|700|800|900|\bb\b/.test(f);
    const italic = /italic|oblique|\bi\b/.test(f);
    return { family, bold, italic };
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

  // Standard WinAnsi coverage check for safe pdf-lib StandardFonts vector drawing
  function isWinAnsiSafe(text) {
    return /^[\x20-\x7E\n\r\t\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]*$/.test(text || "");
  }

  function cssFontStack(family) {
    if (family === "Times New Roman") return '"Times New Roman", "Instrument Serif", Times, Georgia, serif';
    if (family === "Georgia") return 'Georgia, "Times New Roman", serif';
    if (family === "Courier New") return '"Courier New", ui-monospace, Menlo, monospace';
    if (family === "Helvetica") return 'Helvetica, Arial, "Inter", sans-serif';
    return '"Inter", Helvetica, Arial, system-ui, sans-serif';
  }

  /* --------------------------------------------------------
     Client-side PDF Page Text Extraction (pdf.js)
     -------------------------------------------------------- */
  async function extractWithPdfJs(pdfDoc, pageIndex, baseCanvas, renderScale, mode = "lines") {
    const pdfjsLib = window.SquirrelApp.getPdfjs();
    const pdfPage = await pdfDoc.getPage(pageIndex + 1);
    const vp1 = pdfPage.getViewport({ scale: 1 });
    const textContent = await pdfPage.getTextContent({ includeMarkedContent: false });
    const styles = textContent.styles || {};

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
      const x = baselineX;
      const y = baselineY - fontSize * 0.84;
      const w = Math.max(4, item.width > 0 ? item.width : fontSize * item.str.length * 0.55);
      const h = Math.max(fontSize * 1.15, 6);
      const styleInfo = styles[item.fontName] || null;
      const fontMeta = classifyFont(item.fontName, styleInfo);

      rawItems.push({
        str: item.str,
        x, y, w, h,
        baselineX, baselineY,
        fontSize,
        rotation: Math.abs(angleDeg) < 2 ? 0 : Math.round(angleDeg),
        fontFamily: fontMeta.family,
        bold: fontMeta.bold,
        italic: fontMeta.italic
      });
    }

    let grouped = [];
    if (mode === "words") {
      grouped = rawItems.map((it) => ({
        text: it.str,
        x: it.x, y: it.y, w: it.w, h: it.h,
        fontSize: it.fontSize,
        fontFamily: it.fontFamily,
        bold: it.bold,
        italic: it.italic,
        rotation: it.rotation
      }));
    } else {
      // Sort top-to-bottom, left-to-right for line merging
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
        } else {
          lines.push({
            text: it.str,
            x: it.x, y: it.y, w: it.w, h: it.h,
            baselineY: it.baselineY,
            fontSize: it.fontSize,
            fontFamily: it.fontFamily,
            bold: it.bold,
            italic: it.italic,
            rotation: it.rotation
          });
        }
      }

      if (mode === "blocks") {
        // Group stacked lines into editable paragraph blocks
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
            ln.italic === prev.italic
          ) {
            prev.text += "\n" + ln.text;
            const right = Math.max(prev.x + prev.w, ln.x + ln.w);
            prev.w = right - prev.x;
            prev.h = ln.y + ln.h - prev.y;
          } else {
            blocks.push({ ...ln });
          }
        }
        grouped = blocks;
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
      const color = sampleFgColor(baseCanvas, rect, bgColor, renderScale);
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
        fontFamily: g.fontFamily,
        bold: !!g.bold,
        italic: !!g.italic,
        color,
        origColor: color,
        bgColor,
        coverOriginal: false,
        align: "left",
        lineHeight: 1.2,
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

    if (state.connected) {
      try {
        const res = await fetch(`${state.url}/api/inspect`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            pdf_base64: uint8ToBase64(source.bytes),
            page_index: pageObj.pageIndex,
            mode
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok) {
            const textBlocks = (data.textBlocks || []).map((tb, i) => {
              const rect = { x: tb.x, y: tb.y, w: tb.w, h: tb.h };
              const bgColor = sampleBgColor(baseCanvas, rect, renderScale);
              return {
                id: tb.id || `tb-py-${pageObj.pageIndex}-${i + 1}`,
                origText: tb.text,
                text: tb.text,
                origRect: { ...rect },
                x: rect.x,
                y: rect.y,
                w: rect.w,
                h: rect.h,
                fontSize: Number((tb.fontSize || 12).toFixed(1)),
                fontFamily: tb.fontFamily || "Inter",
                bold: !!tb.bold,
                italic: !!tb.italic,
                color: tb.color || sampleFgColor(baseCanvas, rect, bgColor, renderScale),
                origColor: tb.color || "#111111",
                bgColor,
                coverOriginal: false,
                align: "left",
                lineHeight: 1.2,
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

    const pdfjsLib = window.SquirrelApp.getPdfjs();
    const loadingTask = pdfjsLib.getDocument({ data: source.bytes.slice() });
    const pdfDoc = await loadingTask.promise;
    try {
      return await extractWithPdfJs(pdfDoc, pageObj.pageIndex, baseCanvas, renderScale, mode);
    } finally {
      pdfDoc.destroy();
    }
  }

  /* --------------------------------------------------------
     High-DPI Canvas Text & Vector Overlay Renderer
     (Used for composite thumbnails + Cyrillic/Unicode PDF export!)
     -------------------------------------------------------- */
  function drawWrappedTextToCtx(ctx, item, scale = 1) {
    const text = item.text || "";
    const fontSize = (item.fontSize || 14) * scale;
    const weight = item.bold ? "700" : "400";
    const style = item.italic ? "italic" : "normal";
    ctx.font = `${style} ${weight} ${fontSize}px ${cssFontStack(item.fontFamily)}`;
    ctx.fillStyle = item.color || "#111111";
    ctx.textBaseline = "top";

    const maxW = Math.max(8, item.w * scale);
    const lineH = fontSize * (item.lineHeight || 1.2);
    const align = item.align || "left";
    ctx.textAlign = align;

    const rawLines = text.split("\n");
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
        if (ctx.measureText(test).width > maxW && cur) {
          wrapped.push(cur);
          cur = word;
        } else {
          cur = test;
        }
      }
      wrapped.push(cur);
    }

    const tx = align === "center" ? maxW / 2 : align === "right" ? maxW : 0;
    wrapped.forEach((ln, idx) => {
      ctx.fillText(ln, tx, idx * lineH);
    });
  }

  function renderTextToPngBytes(item, dpiScale = 4) {
    const wPx = Math.max(12, Math.ceil((item.w + 8) * dpiScale));
    const hPx = Math.max(12, Math.ceil((item.h + 8) * dpiScale));
    const canvas = document.createElement("canvas");
    canvas.width = wPx;
    canvas.height = hPx;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, wPx, hPx);
    ctx.save();
    ctx.globalAlpha = item.opacity != null ? item.opacity : 1;
    drawWrappedTextToCtx(ctx, item, dpiScale);
    ctx.restore();
    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        resolve({
          bytes: new Uint8Array(await blob.arrayBuffer()),
          drawW: (item.w + 8),
          drawH: (item.h + 8)
        });
      }, "image/png");
    });
  }

  function renderShapeToPngBytes(obj, dpiScale = 3) {
    const pad = Math.max(6, (obj.strokeWidth || 2) * 2 + 6);
    const wPt = Math.max(4, obj.w) + pad * 2;
    const hPt = Math.max(4, obj.h) + pad * 2;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(8, Math.ceil(wPt * dpiScale));
    canvas.height = Math.max(8, Math.ceil(hPt * dpiScale));
    const ctx = canvas.getContext("2d");
    ctx.scale(dpiScale, dpiScale);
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

    if (source.type === "pdf") {
      const pdfjsLib = window.SquirrelApp.getPdfjs();
      const doc = await pdfjsLib.getDocument({ data: source.bytes.slice() }).promise;
      const pdfPage = await doc.getPage(pageObj.pageIndex + 1);
      const vp = pdfPage.getViewport({ scale });
      await pdfPage.render({ canvasContext: ctx, viewport: vp }).promise;
      doc.destroy();
    } else if (source.objectUrl) {
      const img = await loadImageEl(source.objectUrl);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    }

    const edits = pageObj.edits;
    if (!edits) return canvas.toDataURL("image/png");

    // 1. Cover patches for modified/deleted/moved originals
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

    // 2. Render active items sorted by zIndex
    const renderList = [];
    for (const pi of edits.pdfImages || []) {
      if (!pi.deleted && pi.modified) renderList.push({ kind: "pdfImage", item: pi });
    }
    for (const tb of edits.textBlocks || []) {
      if (!tb.deleted && (tb.modified || tb.coverOriginal)) renderList.push({ kind: "text", item: tb });
    }
    for (const obj of edits.objects || []) {
      renderList.push({ kind: obj.type === "text" ? "text" : obj.type === "image" || obj.type === "region" ? "image" : "shape", item: obj });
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
     PDF Export — Python PyMuPDF Path
     -------------------------------------------------------- */
  async function exportViaPython(pagesList, sourcesMap, onProgress) {
    if (onProgress) onProgress("Sending edits to local Python PyMuPDF engine…");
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

    const payload = {
      sources: serializedSources,
      pages: pagesList.map((p) => ({
        id: p.id,
        sourceId: p.sourceId,
        pageIndex: p.pageIndex,
        rotation: p.rotation || 0,
        natW: p.natW,
        natH: p.natH,
        edits: p.hasEdits ? p.edits : null
      }))
    };

    const res = await fetch(`${state.url}/api/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "Unknown Python server error");
      throw new Error(errText || `HTTP ${res.status}`);
    }

    const buf = await res.arrayBuffer();
    return { bytes: new Uint8Array(buf), engine: "python" };
  }

  /* --------------------------------------------------------
     PDF Export — Pure Browser pdf-lib Path (Vector + 4×-DPI Cyrillic fallback)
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
    else if (family === "Times New Roman" || family === "Georgia") key = "TimesRoman";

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

  async function exportViaBrowser(pagesList, sourcesMap, onProgress) {
    const { PDFDocument, degrees, rgb } = window.PDFLib;
    const outDoc = await PDFDocument.create();
    outDoc.setProducer("Squirrel.pdf (100% client-side)");
    outDoc.setCreator("Squirrel.pdf");

    const pdfCache = new Map();
    const imgCache = new Map();
    const fontCache = new Map();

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

        // Embed upright page as crisp vector Form XObject so all coordinates map cleanly!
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

      // Apply page edits in PDF bottom-left coords from top-left (x, y, w, h)
      const edits = item.edits;
      if (edits) {
        // 1. Cover patches (hides original PDF text/images/lifted regions)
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

        // 2. Collect sorted active elements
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

            const useNativeVector =
              !it.rotation &&
              (!it.align || it.align === "left") &&
              isWinAnsiSafe(it.text || "") &&
              it.fontFamily !== "Inter" &&
              it.fontFamily !== "Georgia";

            if (useNativeVector) {
              const font = await pickStandardFont(outDoc, fontCache, it.fontFamily, it.bold, it.italic);
              const size = it.fontSize || 12;
              const lineH = size * (it.lineHeight || 1.2);
              const c = hexToRgb01(it.color || "#111111");
              const rawLines = (it.text || "").split("\n");
              let cy = it.y + size * 0.85;
              for (const para of rawLines) {
                const words = para.split(" ");
                let cur = "";
                for (const w of words) {
                  const test = cur ? `${cur} ${w}` : w;
                  if (font.widthOfTextAtSize(test, size) > Math.max(20, it.w) && cur) {
                    outPage.drawText(cur, {
                      x: it.x,
                      y: visH - cy,
                      size,
                      font,
                      color: rgb(c.r, c.g, c.b),
                      opacity
                    });
                    cy += lineH;
                    cur = w;
                  } else {
                    cur = test;
                  }
                }
                if (cur) {
                  outPage.drawText(cur, {
                    x: it.x,
                    y: visH - cy,
                    size,
                    font,
                    color: rgb(c.r, c.g, c.b),
                    opacity
                  });
                }
                cy += lineH;
              }
            } else {
              // Crisp 4x-DPI transparent canvas PNG (supports Cyrillic, Unicode, Inter, align, rotation!)
              const rendered = await renderTextToPngBytes(it, 4);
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
                  x: it.x,
                  y: visH - (it.y + rendered.drawH),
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
              // Crisp rasterized overlay preserves exact highlighter opacity, arrows, ellipses, rotation, & freehand paths
              const rendered = await renderShapeToPngBytes(it, 3);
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
    if (hasAnyEdits && state.connected) {
      try {
        return await exportViaPython(pagesList, sourcesMap, options.onProgress);
      } catch (err) {
        console.warn("Python export failed, using browser fallback:", err);
        if (window.SquirrelApp && window.SquirrelApp.toast) {
          window.SquirrelApp.toast("Python export returned an error — exported via browser engine instead.", true);
        }
      }
    }
    return exportViaBrowser(pagesList, sourcesMap, options.onProgress);
  }

  // Expose public engine API & auto-check local Python server on load
  window.SquirrelPdfEngine = {
    detectBackend,
    getBackendStatus,
    sampleBgColor,
    sampleFgColor,
    inspectPage,
    renderCompositePreview,
    exportPages,
    cssFontStack
  };

  window.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => detectBackend(true), 250);
  });
})();

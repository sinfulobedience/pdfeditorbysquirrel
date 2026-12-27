/* =====================================================================
   Squirrel.pdf — Interactive Page Content Editor Studio (editor.js)
   Inline text editing with exact PDF font matching, 75+ font library
   with search/categories/custom TTF/OTF/WOFF upload, GPU-smooth drag/
   resize/rotate, Cut & Move regions, draw/highlight/shapes/images,
   Undo/Redo, Layers, Snap guides, EN/RU UI
   ===================================================================== */
(() => {
  "use strict";

  const I18N = {
    en: {
      back: "Pages",
      textMode: "Text:",
      modeLines: "Lines",
      modeWords: "Spans",
      modeBlocks: "Blocks",
      modeOff: "Hidden",
      exportPage: "Page PDF",
      apply: "Apply & Done",
      toolSelect: "Select",
      toolText: "Text",
      toolRegion: "Cut/Move",
      toolImage: "Image",
      toolDraw: "Draw",
      toolHighlight: "Mark",
      toolCover: "Cover",
      toolRect: "Rect",
      toolEllipse: "Circle",
      toolArrow: "Arrow",
      tabProps: "Properties",
      tabLayers: "Layers",
      statusDefault: "Double-click text to edit inline · Drag to move · Delete to remove · Ctrl+Z undo",
      emptyTitle: "Page Editor Ready",
      emptyBody: "Click any detected text block to drag/style it, or double-click to rewrite it directly on the page.",
      emptyList: [
        "Text (T) — click anywhere to insert new text",
        "Cut/Move (C) — marquee-select any image/chart/area to lift & drag it",
        "Image (I) — place signatures, logos, or photos (or Ctrl+V paste)",
        "Draw (D) / Mark (H) / Cover (W) / Shapes (R, E, L)"
      ],
      bannerText: "Click anywhere on the page to place a new text box",
      bannerRegion: "Drag a rectangle around any region to cut & move it anywhere",
      bannerDraw: "Drag on the page to draw freehand",
      bannerHighlight: "Drag across text to highlight",
      bannerShape: "Drag on the page to draw shape (or click to place)",
      groupText: "Text & Typography",
      groupStyle: "Style & Fill",
      groupTransform: "Position & Size",
      groupActions: "Actions",
      labelContent: "Content",
      labelFont: "Font",
      labelOrigFont: "Original PDF",
      labelEmbedded: "embedded",
      labelWeight: "Weight",
      labelSize: "Size",
      labelAlign: "Align",
      labelLineHeight: "Line H",
      labelTextColor: "Text Color",
      labelBgCover: "Original Cover Fill",
      labelCoverOrig: "Cover original PDF ink",
      labelSampleBg: "Sample BG",
      labelFillColor: "Fill",
      labelStrokeColor: "Stroke",
      labelStrokeWidth: "Width",
      labelOpacity: "Opacity",
      btnDuplicate: "Duplicate",
      btnReset: "Reset Original",
      btnForward: "Front",
      btnBackward: "Back",
      btnLock: "Lock",
      btnUnlock: "Unlock",
      btnDelete: "Delete",
      noFill: "Transparent",
      layersEmpty: "No added objects yet. Use the dock tools or edit any detected text.",
      sectionObjects: "Added & Lifted Elements",
      sectionImages: "Embedded PDF Images",
      sectionText: "PDF Text Blocks",
      modified: "Edited",
      deleted: "Deleted",
      fontSearch: "Search font...",
      fontUpload: "Upload font (.ttf / .otf / .woff)",
      fontEmpty: "No fonts match your search",
      catAll: "All",
      catCustom: "My",
      catSystem: "System",
      catSans: "Sans",
      catSerif: "Serif",
      catMono: "Mono",
      catDisplay: "Display",
      fontSample: "Abc Абв 123"
    },
    ru: {
      back: "Страницы",
      textMode: "Текст:",
      modeLines: "Строки",
      modeWords: "Фрагменты",
      modeBlocks: "Абзацы",
      modeOff: "Скрыт",
      exportPage: "Эта стр.",
      apply: "Применить",
      toolSelect: "Курсор",
      toolText: "Текст",
      toolRegion: "Вырезать",
      toolImage: "Фото",
      toolDraw: "Кисть",
      toolHighlight: "Маркер",
      toolCover: "Ластик",
      toolRect: "Рамка",
      toolEllipse: "Овал",
      toolArrow: "Стрелка",
      tabProps: "Свойства",
      tabLayers: "Слои",
      statusDefault: "Двойной клик по тексту — правка · Перетащите элемент · Delete — удалить · Ctrl+Z отмена",
      emptyTitle: "Редактор страницы готов",
      emptyBody: "Кликните по любому тексту на странице, чтобы двигать и менять стиль, или дважды кликните для редактирования прямо в файле.",
      emptyList: [
        "Текст (T) — кликните в любое место для нового текста",
        "Вырезать (C) — обведите фото/график/блок и перетащите его куда угодно",
        "Фото (I) — вставьте подпись, логотип или картинку (или Ctrl+V)",
        "Кисть (D) / Маркер (H) / Ластик (W) / Фигуры (R, E, L)"
      ],
      bannerText: "Кликните по странице, чтобы добавить текстовый блок",
      bannerRegion: "Обведите любую область рамкой, чтобы вырезать и перетащить её",
      bannerDraw: "Зажмите и рисуйте прямо на странице",
      bannerHighlight: "Проведите по тексту для выделения маркером",
      bannerShape: "Потяните на странице, чтобы нарисовать фигуру",
      groupText: "Текст и шрифт",
      groupStyle: "Цвет и заливка",
      groupTransform: "Позиция и размер",
      groupActions: "Действия",
      labelContent: "Текст",
      labelFont: "Шрифт",
      labelOrigFont: "Из PDF",
      labelEmbedded: "встроен",
      labelWeight: "Толщина",
      labelSize: "Размер",
      labelAlign: "Выравн.",
      labelLineHeight: "Интервал",
      labelTextColor: "Цвет текста",
      labelBgCover: "Цвет фона (подложка)",
      labelCoverOrig: "Закрасить исходный текст",
      labelSampleBg: "Пипетка фона",
      labelFillColor: "Заливка",
      labelStrokeColor: "Обводка",
      labelStrokeWidth: "Толщина",
      labelOpacity: "Прозрачность",
      btnDuplicate: "Дубль",
      btnReset: "Сброс",
      btnForward: "Вперёд",
      btnBackward: "Назад",
      btnLock: "Заблок.",
      btnUnlock: "Разблок.",
      btnDelete: "Удалить",
      noFill: "Без заливки",
      layersEmpty: "Добавленных элементов пока нет. Используйте панель слева или измените текст.",
      sectionObjects: "Добавленные и вырезанные элементы",
      sectionImages: "Встроенные изображения PDF",
      sectionText: "Текстовые блоки PDF",
      modified: "Изм.",
      deleted: "Удал.",
      fontSearch: "Поиск шрифта...",
      fontUpload: "Загрузить шрифт (.ttf / .otf / .woff)",
      fontEmpty: "Шрифты не найдены",
      catAll: "Все",
      catCustom: "Мои",
      catSystem: "Сист.",
      catSans: "Sans",
      catSerif: "Serif",
      catMono: "Mono",
      catDisplay: "Display",
      fontSample: "Абв Abc 123"
    }
  };

  const WEIGHT_OPTIONS = [
    { v: 300, label: "300 Light" },
    { v: 400, label: "400 Regular" },
    { v: 500, label: "500 Medium" },
    { v: 600, label: "600 SemiBold" },
    { v: 700, label: "700 Bold" },
    { v: 800, label: "800 ExtraBold" },
    { v: 900, label: "900 Black" }
  ];

  let lang = /^ru/i.test(navigator.language || "") ? "ru" : "en";
  const t = (key) => (I18N[lang] && I18N[lang][key]) || I18N.en[key] || key;

  /* --------------------------------------------------------
     DOM References
     -------------------------------------------------------- */
  const overlay = document.getElementById("editorOverlay");
  const pageStrip = document.getElementById("edPageStrip");
  const stageWrap = document.getElementById("edStageWrap");
  const pageFrame = document.getElementById("edPageFrame");
  const baseCanvas = document.getElementById("edBaseCanvas");
  const objectsLayer = document.getElementById("edObjectsLayer");
  const drawingSvg = document.getElementById("edDrawingSvg");
  const snapV = document.getElementById("edSnapV");
  const snapH = document.getElementById("edSnapH");
  const marqueeEl = document.getElementById("edMarquee");
  const toolBanner = document.getElementById("edToolBanner");

  const inspectorBody = document.getElementById("edInspectorBody");
  const layersBody = document.getElementById("edLayersBody");
  const pageIndicator = document.getElementById("edPageIndicator");
  const docNameEl = document.getElementById("edDocName");
  const zoomLabel = document.getElementById("edZoomFitBtn");
  const textModeSelect = document.getElementById("edTextModeSelect");
  const undoBtn = document.getElementById("edUndoBtn");
  const redoBtn = document.getElementById("edRedoBtn");
  const langToggleBtn = document.getElementById("edLangToggle");
  const statusHint = document.getElementById("edStatusHint");
  const coordsReadout = document.getElementById("edCoordsReadout");
  const imageInput = document.getElementById("editorImageInput");
  const fontInput = document.getElementById("editorFontInput");

  /* --------------------------------------------------------
     Editor Runtime State
     -------------------------------------------------------- */
  let open = false;
  let currentPage = null;
  let currentSource = null;
  let baseRenderScale = 2;
  let pxPerPt = 1;
  let zoomFactor = 1;
  let activeTool = "select";
  let textMode = "lines";
  let selectedRef = null;
  let editingRef = null;
  let inspectorTab = "props";
  let seq = 1;

  // Font picker UI state
  let fontPickerOpen = false;
  let fontSearchQuery = "";
  let fontCategoryFilter = "all";
  let fontListObserver = null;

  let undoStack = [];
  let redoStack = [];
  let clipboardObj = null;
  let isDirty = false;
  let drawState = null;
  let lastCoordsText = "";
  let lastSnapV = false;
  let lastSnapH = false;

  function genId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${seq++}`;
  }

  function cloneItem(it) {
    if (!it || typeof it !== "object") return it;
    const copy = { ...it };
    if (it.origRect) copy.origRect = { ...it.origRect };
    if (Array.isArray(it.points)) copy.points = it.points.map((p) => ({ ...p }));
    return copy;
  }

  function cloneEdits(edits) {
    if (!edits) return edits;
    return {
      version: edits.version,
      initialized: edits.initialized,
      engine: edits.engine,
      textMode: edits.textMode,
      textBlocks: (edits.textBlocks || []).map(cloneItem),
      pdfImages: (edits.pdfImages || []).map(cloneItem),
      objects: (edits.objects || []).map(cloneItem)
    };
  }

  function pushUndo() {
    if (!currentPage || !currentPage.edits) return;
    undoStack.push(cloneEdits(currentPage.edits));
    if (undoStack.length > 50) undoStack.shift();
    redoStack = [];
    syncHistoryButtons();
  }

  function syncHistoryButtons() {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
  }

  function hasMeaningfulEdits(edits) {
    if (!edits) return false;
    if ((edits.objects || []).length > 0) return true;
    if ((edits.textBlocks || []).some((tb) => tb.modified || tb.deleted || tb.coverOriginal)) return true;
    if ((edits.pdfImages || []).some((pi) => pi.modified || pi.deleted)) return true;
    return false;
  }

  function markChanged() {
    if (!currentPage) return;
    isDirty = true;
    currentPage.hasEdits = hasMeaningfulEdits(currentPage.edits);
    updatePageStripActiveBadge();
  }

  function getItemByRef(ref) {
    if (!ref || !currentPage || !currentPage.edits) return null;
    const e = currentPage.edits;
    if (ref.kind === "textBlock") return (e.textBlocks || []).find((x) => x.id === ref.id) || null;
    if (ref.kind === "pdfImage") return (e.pdfImages || []).find((x) => x.id === ref.id) || null;
    return (e.objects || []).find((x) => x.id === ref.id) || null;
  }

  function maxZIndex() {
    let m = 50;
    if (!currentPage || !currentPage.edits) return m;
    for (const arr of [currentPage.edits.textBlocks, currentPage.edits.pdfImages, currentPage.edits.objects]) {
      for (const it of arr || []) {
        if ((it.zIndex || 0) > m) m = it.zIndex;
      }
    }
    return m;
  }

  function getDominantPageFont() {
    const blocks = (currentPage && currentPage.edits && currentPage.edits.textBlocks) || [];
    if (!blocks.length) return { fontFamily: "Arial", fontCategory: "sans", loadedFontFamily: null };
    const counts = new Map();
    for (const tb of blocks) {
      const k = tb.fontFamily || "Arial";
      counts.set(k, (counts.get(k) || 0) + (tb.text ? tb.text.length : 1));
    }
    let best = blocks[0];
    let bestScore = -1;
    for (const tb of blocks) {
      const sc = counts.get(tb.fontFamily || "Arial") || 0;
      if (sc > bestScore) { bestScore = sc; best = tb; }
    }
    return {
      fontFamily: best.fontFamily || "Arial",
      fontCategory: best.fontCategory || "sans",
      loadedFontFamily: null
    };
  }

  function getCatalog() {
    if (window.SquirrelPdfEngine && window.SquirrelPdfEngine.getFontCatalog) {
      return window.SquirrelPdfEngine.getFontCatalog();
    }
    return [
      { name: "Arial", category: "system", cyrillic: true },
      { name: "Times New Roman", category: "system", cyrillic: true },
      { name: "Courier New", category: "system", cyrillic: true }
    ];
  }

  /* --------------------------------------------------------
     Localization
     -------------------------------------------------------- */
  function applyI18n() {
    langToggleBtn.textContent = lang === "en" ? "RU" : "EN";
    overlay.querySelectorAll("[data-i18n]").forEach((el) => {
      const k = el.dataset.i18n;
      el.textContent = t(k);
    });
    statusHint.textContent = t("statusDefault");
    updateToolBanner();
    renderInspector();
    renderLayers();
  }

  /* --------------------------------------------------------
     Open / Close / Switch Pages
     -------------------------------------------------------- */
  async function openPage(pageId) {
    const app = window.SquirrelApp;
    const pageObj = app.getPageById(pageId);
    if (!pageObj) return;
    const source = app.getSourceById(pageObj.sourceId);
    if (!source) return;

    if (open && currentPage && currentPage.id !== pageId && isDirty) {
      await commitPreviewForCurrent();
    }

    currentPage = pageObj;
    currentSource = source;
    selectedRef = null;
    editingRef = null;
    fontPickerOpen = false;
    undoStack = [];
    redoStack = [];
    isDirty = false;
    syncHistoryButtons();

    open = true;
    document.body.classList.add("is-editor-open");
    overlay.classList.add("is-open");
    overlay.setAttribute("aria-hidden", "false");

    const allPages = app.getPages();
    const idx = allPages.findIndex((p) => p.id === pageId);
    pageIndicator.textContent = `${idx + 1} / ${allPages.length}`;
    docNameEl.textContent = source.name;
    docNameEl.title = source.name;

    setTool("select");
    applyI18n();
    renderPageStrip();

    app.showBusy(lang === "ru" ? "Загрузка редактора страницы…" : "Preparing page editor…");
    try {
      await renderBaseCanvas(pageObj, source);
      fitZoomToStage();
      await ensurePageEditsLoaded(pageObj, source, textMode);
      renderAllItems();
      renderInspector();
      renderLayers();
    } catch (err) {
      app.toast(err.message || "Could not open page editor.", true);
    } finally {
      app.hideBusy();
    }
  }

  async function renderBaseCanvas(pageObj, source) {
    const targetMax = 1600;
    baseRenderScale = Math.min(2.6, Math.max(1.25, targetMax / Math.max(pageObj.natW, pageObj.natH)));
    baseCanvas.width = Math.ceil(pageObj.natW * baseRenderScale);
    baseCanvas.height = Math.ceil(pageObj.natH * baseRenderScale);
    canvasSig = "";
    await window.SquirrelPdfEngine.renderPageToCanvas(pageObj, source, baseCanvas, baseRenderScale);
  }

  async function ensurePageEditsLoaded(pageObj, source, mode) {
    if (pageObj.edits && pageObj.edits.initialized && pageObj.edits.textMode === mode) {
      return;
    }

    const prevObjects = (pageObj.edits && pageObj.edits.objects) || [];
    const prevModifiedText = ((pageObj.edits && pageObj.edits.textBlocks) || []).filter(
      (tb) => tb.modified || tb.deleted || tb.coverOriginal
    );
    const prevPdfImages = (pageObj.edits && pageObj.edits.pdfImages) || [];

    const detected = await window.SquirrelPdfEngine.inspectPage(
      pageObj,
      source,
      baseCanvas,
      baseRenderScale,
      mode
    );

    const keptText = [...prevModifiedText];
    for (const fresh of detected.textBlocks || []) {
      const overlapsModified = prevModifiedText.some(
        (m) =>
          Math.abs(m.origRect.x - fresh.origRect.x) < 10 &&
          Math.abs(m.origRect.y - fresh.origRect.y) < 8
      );
      if (!overlapsModified) keptText.push(fresh);
    }

    pageObj.edits = {
      version: 1,
      initialized: true,
      engine: detected.engine,
      textMode: mode,
      textBlocks: keptText,
      pdfImages: prevPdfImages.length ? prevPdfImages : (detected.pdfImages || []),
      objects: prevObjects
    };
  }

  async function commitPreviewForCurrent() {
    if (!currentPage || !currentSource) return;
    currentPage.hasEdits = hasMeaningfulEdits(currentPage.edits);
    try {
      const url = await window.SquirrelPdfEngine.renderCompositePreview(currentPage, currentSource);
      currentPage.editedPreviewUrl = url;
      window.SquirrelApp.updateCardEditedState(currentPage.id, url);
    } catch (err) {
      console.warn("Preview render error:", err);
      window.SquirrelApp.updateCardEditedState(currentPage.id, null);
    }
  }

  async function closeEditor(applyChanges = true) {
    if (!open) return;
    finishInlineEdit();
    if (applyChanges && currentPage) {
      window.SquirrelApp.showBusy(lang === "ru" ? "Сохранение изменений…" : "Updating page preview…");
      await commitPreviewForCurrent();
      window.SquirrelApp.hideBusy();
      if (currentPage.hasEdits) {
        window.SquirrelApp.toast(
          lang === "ru"
            ? "Изменения применены к странице! Нажмите «Download PDF» для сохранения."
            : "Changes saved to page! Click Download PDF to export."
        );
      }
    }
    forceClose();
  }

  function forceClose() {
    open = false;
    currentPage = null;
    currentSource = null;
    selectedRef = null;
    editingRef = null;
    fontPickerOpen = false;
    if (fontListObserver) {
      fontListObserver.disconnect();
      fontListObserver = null;
    }
    document.body.classList.remove("is-editor-open");
    overlay.classList.remove("is-open");
    overlay.setAttribute("aria-hidden", "true");
    caret = readCaret();
    objectsLayer.innerHTML = "";
    drawingSvg.innerHTML = "";
  }

  /* --------------------------------------------------------
     Mini Page Strip
     -------------------------------------------------------- */
  function renderPageStrip() {
    const pages = window.SquirrelApp.getPages();
    pageStrip.innerHTML = "";
    pages.forEach((p, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ed-strip-item" + (currentPage && p.id === currentPage.id ? " is-active" : "") + (p.hasEdits ? " has-edits" : "");
      btn.dataset.pid = p.id;
      const cardCanvas = document.querySelector(`.page-card[data-id="${p.id}"] .thumb-el`);
      let thumbSrc = p.editedPreviewUrl || "";
      if (!thumbSrc && cardCanvas) {
        if (cardCanvas.tagName === "CANVAS") {
          try { thumbSrc = cardCanvas.toDataURL("image/png"); } catch {}
        } else if (cardCanvas.tagName === "IMG") {
          thumbSrc = cardCanvas.src;
        }
      }
      btn.innerHTML = `
        ${thumbSrc ? `<img class="ed-strip-thumb" src="${thumbSrc}" alt="Page ${idx + 1}" />` : `<div class="ed-strip-thumb"></div>`}
        <span class="ed-strip-num">#${idx + 1}</span>
      `;
      btn.addEventListener("click", () => {
        if (!currentPage || currentPage.id !== p.id) openPage(p.id);
      });
      pageStrip.appendChild(btn);
    });
  }

  function updatePageStripActiveBadge() {
    if (!currentPage) return;
    const item = pageStrip.querySelector(`.ed-strip-item[data-pid="${currentPage.id}"]`);
    if (item) item.classList.toggle("has-edits", !!currentPage.hasEdits);
  }

  /* --------------------------------------------------------
     Zoom & Stage Sizing
     -------------------------------------------------------- */
  function applyZoom() {
    if (!currentPage) return;
    const fitW = Math.max(240, stageWrap.clientWidth - 96);
    const fitH = Math.max(240, stageWrap.clientHeight - 96);
    const baseFit = Math.min(fitW / currentPage.natW, fitH / currentPage.natH, 2.2);
    pxPerPt = Math.max(0.25, baseFit * zoomFactor);

    const frameW = Math.round(currentPage.natW * pxPerPt);
    const frameH = Math.round(currentPage.natH * pxPerPt);
    pageFrame.style.width = `${frameW}px`;
    pageFrame.style.height = `${frameH}px`;
    zoomLabel.textContent = `${Math.round(zoomFactor * 100)}%`;

    renderAllItems();
  }

  function fitZoomToStage() {
    zoomFactor = 1;
    applyZoom();
  }

  function setZoom(next) {
    zoomFactor = Math.max(0.35, Math.min(3.5, Number(next.toFixed(2))));
    applyZoom();
  }

  /* --------------------------------------------------------
     Tool Selection
     -------------------------------------------------------- */
  function updateToolBanner() {
    const map = {
      text: t("bannerText"),
      region: t("bannerRegion"),
      draw: t("bannerDraw"),
      highlight: t("bannerHighlight"),
      whiteout: t("bannerShape"),
      rect: t("bannerShape"),
      ellipse: t("bannerShape"),
      arrow: t("bannerShape")
    };
    const msg = map[activeTool] || "";
    toolBanner.textContent = msg;
    toolBanner.classList.toggle("visible", !!msg);
  }

  function setTool(tool) {
    if (tool === "image") {
      imageInput.click();
      return;
    }
    finishInlineEdit();
    activeTool = tool;
    overlay.querySelectorAll(".ed-tool[data-tool]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.tool === tool);
    });
    stageWrap.className = `ed-stage-wrap tool-${tool}`;
    updateToolBanner();
  }

  /* --------------------------------------------------------
     Helper: inject a live original-area cover patch without rebuilding DOM
     -------------------------------------------------------- */
  function ensureLiveCoverPatch(kind, item) {
    if (!item || !item.origRect) return;
    const key = `${kind}:${item.id}`;
    if (objectsLayer.querySelector(`.ed-cover-patch[data-cover-for="${key}"]`)) return;
    const r = item.origRect;
    const patch = document.createElement("div");
    patch.className = "ed-cover-patch";
    patch.dataset.coverFor = key;
    patch.style.left = `${(r.x - 1) * pxPerPt}px`;
    patch.style.top = `${(r.y - 1) * pxPerPt}px`;
    patch.style.width = `${(r.w + 2) * pxPerPt}px`;
    patch.style.height = `${(r.h + 2) * pxPerPt}px`;
    patch.style.background = item.bgColor || "#ffffff";
    patch.style.zIndex = "2";
    objectsLayer.insertBefore(patch, objectsLayer.firstChild);
  }

  function revealMovedElementLive(kind, item, el) {
    if (kind === "pdfImage") {
      ensureLiveCoverPatch(kind, item);
      const img = el.querySelector("img.ed-img-content");
      if (img) img.style.opacity = "1";
      item.modified = true;
    } else if (kind === "textBlock") {
      ensureLiveCoverPatch(kind, item);
      const content = el.querySelector(".ed-text-content");
      if (content) content.style.color = item.color || "#000000";
      item.modified = true;
      item.coverOriginal = true;
    }
  }

  /* --------------------------------------------------------
     Rendering Objects, PDF Text Blocks, & Embedded Images
     -------------------------------------------------------- */
  let canvasSig = "";
  let syncing = false;
  let caret = null;

  function exactBlocks() {
    const all = (currentPage && currentPage.edits && currentPage.edits.textBlocks) || [];
    const skip = editingRef && editingRef.kind === "textBlock" ? editingRef.id : null;
    return all.filter((b) => b.id !== skip && (b.modified || b.deleted));
  }

  function exactSig() {
    const list = exactBlocks();
    return list.length ? currentPage.id + JSON.stringify(list) : "";
  }

  // Redraws the page canvas with the real PDF output, so the screen shows the exported font.
  async function syncCanvas() {
    const engine = window.SquirrelPdfEngine;
    if (syncing || !currentPage || !currentSource || currentSource.type !== "pdf") return;
    if (!engine.getBackendStatus().connected) return;
    const sig = exactSig();
    if (sig === canvasSig) return;
    syncing = true;
    let done = false;
    const page = currentPage;
    try {
      let source = currentSource;
      let target = page;
      if (sig) {
        const edits = { textBlocks: exactBlocks(), pdfImages: [], objects: [] };
        const out = await engine.exportPages([{ ...page, rotation: 0, hasEdits: true, edits }], new Map([[source.id, source]]), { preview: true });
        source = { id: `preview-${Date.now()}`, type: "pdf", bytes: out.bytes };
        target = { ...page, pageIndex: 0 };
      }
      const buffer = document.createElement("canvas");
      buffer.width = baseCanvas.width;
      buffer.height = baseCanvas.height;
      await engine.renderPageToCanvas(target, source, buffer, baseRenderScale);
      if (sig) engine.releaseSource(source.id);
      if (currentPage === page) {
        baseCanvas.getContext("2d").drawImage(buffer, 0, 0);
        canvasSig = sig;
      }
      done = true;
    } catch (err) {
      console.warn("Exact preview failed:", err);
      if (window.SquirrelApp) window.SquirrelApp.toast(err.message, true, 9000);
    } finally {
      syncing = false;
    }
    if (done) renderAllItems(); // also starts the next preview if something changed meanwhile
  }

  // A redraw during typing must keep the cursor where it was
  function readCaret() {
    const live = editingRef && objectsLayer.querySelector('[contenteditable="true"]');
    const sel = window.getSelection();
    if (!live || !sel.rangeCount || !live.contains(sel.anchorNode)) return null;
    const range = sel.getRangeAt(0);
    const before = range.cloneRange();
    before.selectNodeContents(live);
    before.setEnd(range.startContainer, range.startOffset);
    return { id: editingRef.id, start: before.toString().length, length: range.toString().length };
  }

  function renderAllItems() {
    objectsLayer.innerHTML = "";
    if (!currentPage || !currentPage.edits) return;
    const edits = currentPage.edits;
    const exact = canvasSig && canvasSig === exactSig() ? new Set(exactBlocks().map((b) => b.id)) : new Set();

    const addCover = (rect, color, coverFor) => {
      if (!rect) return;
      const patch = document.createElement("div");
      patch.className = "ed-cover-patch";
      if (coverFor) patch.dataset.coverFor = coverFor;
      patch.style.left = `${(rect.x - 1) * pxPerPt}px`;
      patch.style.top = `${(rect.y - 1) * pxPerPt}px`;
      patch.style.width = `${(rect.w + 2) * pxPerPt}px`;
      patch.style.height = `${(rect.h + 2) * pxPerPt}px`;
      patch.style.background = color || "#ffffff";
      patch.style.zIndex = "2";
      objectsLayer.appendChild(patch);
    };

    for (const tb of edits.textBlocks || []) {
      if ((tb.coverOriginal || tb.deleted || tb.modified) && tb.origRect && !exact.has(tb.id)) {
        addCover(tb.origRect, tb.bgColor, `textBlock:${tb.id}`);
      }
    }
    for (const pi of edits.pdfImages || []) {
      if ((pi.deleted || pi.modified) && pi.origRect) {
        addCover(pi.origRect, pi.bgColor, `pdfImage:${pi.id}`);
      }
    }
    for (const obj of edits.objects || []) {
      if (obj.type === "region" && obj.origRect) {
        addCover(obj.origRect, obj.bgColor, `object:${obj.id}`);
      }
    }

    const items = [];
    if (textMode !== "off") {
      for (const tb of edits.textBlocks || []) {
        if (!tb.deleted) items.push({ kind: "textBlock", item: tb });
      }
    } else {
      for (const tb of edits.textBlocks || []) {
        if (!tb.deleted && (tb.modified || tb.coverOriginal)) items.push({ kind: "textBlock", item: tb });
      }
    }
    for (const pi of edits.pdfImages || []) {
      if (!pi.deleted) items.push({ kind: "pdfImage", item: pi });
    }
    for (const obj of edits.objects || []) {
      items.push({ kind: "object", item: obj });
    }
    items.sort((a, b) => (a.item.zIndex || 0) - (b.item.zIndex || 0));

    for (const entry of items) {
      const el = buildItemElement(entry.kind, entry.item);
      if (entry.kind === "textBlock" && exact.has(entry.item.id)) {
        const text = el.querySelector(".ed-text-content");
        if (text) text.style.color = "transparent";
      }
      objectsLayer.appendChild(el);
    }
    syncCanvas();
  }

  function buildItemElement(kind, item) {
    const el = document.createElement("div");
    const isSel = selectedRef && selectedRef.kind === kind && selectedRef.id === item.id;
    const isEd = editingRef && editingRef.kind === kind && editingRef.id === item.id;
    const typeClass =
      kind === "textBlock" ? "ed-text-block" : kind === "pdfImage" ? "ed-pdf-image" : "ed-user-obj";

    el.className = `ed-item ${typeClass}` + (isSel ? " is-selected" : "") + (isEd ? " is-editing" : "") + (item.locked ? " is-locked" : "");
    el.dataset.kind = kind;
    el.dataset.id = item.id;
    el.style.left = `${item.x * pxPerPt}px`;
    el.style.top = `${item.y * pxPerPt}px`;
    el.style.width = `${Math.max(8, item.w * pxPerPt)}px`;
    el.style.height = `${Math.max(8, item.h * pxPerPt)}px`;
    el.style.zIndex = String(item.zIndex || 10);
    el.style.opacity = String(item.opacity != null ? item.opacity : 1);
    if (item.rotation) {
      el.style.transform = `rotate(${item.rotation}deg)`;
    }

    if (kind === "textBlock" || (kind === "object" && item.type === "text")) {
      const isModifiedPdfText = kind === "textBlock" && (item.modified || item.coverOriginal);
      const sameAsOrigStyle =
        item.origBold === undefined ||
        (!!item.bold === !!item.origBold &&
         !!item.italic === !!item.origItalic &&
         item.fontFamily === item.origFontFamily &&
         (item.fontWeight || (item.bold ? 700 : 400)) === (item.origFontWeight || (item.origBold ? 700 : 400)));
      const activeLoadedFont =
        sameAsOrigStyle &&
        item.loadedFontFamily &&
        window.SquirrelPdfEngine.isFontLoadedInBrowser(item.loadedFontFamily)
          ? item.loadedFontFamily
          : null;

      const content = document.createElement("div");
      content.className = "ed-text-content" + (activeLoadedFont ? " is-embedded-font" : "");
      content.style.fontFamily = window.SquirrelPdfEngine.cssFontStack(
        item.fontFamily,
        activeLoadedFont,
        item.fontCategory
      );
      content.style.fontSize = `${Math.max(6, (item.fontSize || 14) * pxPerPt)}px`;
      content.style.fontWeight = String(item.fontWeight || (item.bold ? 700 : 400));
      content.style.fontStyle = item.italic ? "italic" : "normal";
      content.style.lineHeight = String(item.lineHeight || 1.0);
      content.style.textAlign = item.align || "left";
      content.style.color = item.color || "#000000";

      if (kind === "textBlock" && !isModifiedPdfText && !isEd) {
        content.style.color = "transparent";
        el.style.background = "transparent";
      } else {
        if (item.fillColor && item.fillColor !== "transparent") {
          el.style.background = item.fillColor;
        } else {
          el.style.background = "transparent";
        }
      }

      content.textContent = item.text || "";
      if (isEd) {
        content.contentEditable = "true";
        content.spellcheck = false;
        const isOrigSingleLine = kind === "textBlock" && !(item.origText || "").includes("\n");
        content.addEventListener("input", () => {
          item.text = content.innerText.replace(/\r/g, "");
          if (kind === "textBlock") {
            item.modified = true;
            item.coverOriginal = true;
          }
          // measure the text itself: the element is stretched to the box, which would make the box grow on every key
          content.style.minHeight = "0";
          if (isOrigSingleLine && !item.text.includes("\n")) {
            const maxRightW = Math.max(item.w, currentPage.natW - item.x - 4);
            content.style.width = "max-content";
            content.style.whiteSpace = "pre";
            const neededW = Math.min(maxRightW, Math.ceil(content.offsetWidth / pxPerPt));
            content.style.width = "";
            content.style.whiteSpace = "";
            if (neededW > item.w + 1) {
              item.w = neededW;
              el.style.width = `${item.w * pxPerPt}px`;
            }
          }
          const neededH = Math.ceil(content.offsetHeight / pxPerPt);
          content.style.minHeight = "";
          if (neededH > item.h + 1) {
            item.h = neededH;
            el.style.height = `${item.h * pxPerPt}px`;
          }
          markChanged();
        });
        content.addEventListener("keydown", (ev) => {
          ev.stopPropagation();
          if (ev.key === "Escape" || (ev.key === "Enter" && (ev.ctrlKey || ev.metaKey))) {
            ev.preventDefault();
            finishInlineEdit();
          }
        });
        content.addEventListener("blur", () => {
          if (!content.isConnected) return; // removed by a redraw, not left by the user
          setTimeout(() => {
            if (content.isConnected && editingRef && editingRef.id === item.id && document.activeElement !== content) {
              finishInlineEdit();
            }
          }, 50);
        });
        setTimeout(() => {
          content.focus();
          const sel = window.getSelection();
          const range = document.createRange();
          range.selectNodeContents(content);
          const node = content.firstChild;
          if (caret && caret.id === item.id && node && node.nodeType === 3) {
            range.setStart(node, Math.min(caret.start, node.length));
            range.setEnd(node, Math.min(caret.start + caret.length, node.length));
          }
          sel.removeAllRanges();
          sel.addRange(range);
        }, 0);
      }

      el.appendChild(content);

      el.addEventListener("dblclick", (ev) => {
        ev.stopPropagation();
        if (item.locked) return;
        startInlineEdit(kind, item.id);
      });
    } else if (kind === "pdfImage" || item.type === "image" || item.type === "region") {
      const img = document.createElement("img");
      img.className = "ed-img-content";
      img.draggable = false;
      img.decoding = "async";
      img.src = item.dataUrl || "";
      img.alt = "Page image";
      if (kind === "pdfImage" && !item.modified) {
        img.style.opacity = "0";
      }
      el.appendChild(img);
    } else if (kind === "object") {
      el.appendChild(buildShapeSvg(item));
    }

    if (isSel && !isEd && !item.locked) {
      ["nw", "n", "ne", "e", "se", "s", "sw", "w"].forEach((h) => {
        const handle = document.createElement("div");
        handle.className = "ed-handle";
        handle.dataset.h = h;
        handle.addEventListener("pointerdown", (ev) => startResize(ev, kind, item, h, el));
        el.appendChild(handle);
      });
      const stem = document.createElement("div");
      stem.className = "ed-rot-stem";
      el.appendChild(stem);
      const rotH = document.createElement("div");
      rotH.className = "ed-rot-handle";
      rotH.title = "Rotate (hold Shift for 15° steps)";
      rotH.addEventListener("pointerdown", (ev) => startRotate(ev, kind, item, el));
      el.appendChild(rotH);
    }

    el.addEventListener("pointerdown", (ev) => {
      if (activeTool !== "select") return;
      if (ev.target.classList.contains("ed-handle") || ev.target.classList.contains("ed-rot-handle")) return;
      if (isEd) {
        ev.stopPropagation();
        return;
      }
      ev.stopPropagation();
      const alreadySel = selectedRef && selectedRef.kind === kind && selectedRef.id === item.id;
      let targetEl = el;
      if (!alreadySel) {
        selectItem(kind, item.id);
        targetEl = objectsLayer.querySelector(`.ed-item[data-kind="${kind}"][data-id="${item.id}"]`) || el;
      }
      if (!item.locked) {
        startDrag(ev, kind, item, targetEl);
      }
    });

    return el;
  }

  function buildShapeSvg(obj) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "ed-shape-content");
    const w = Math.max(2, obj.w * pxPerPt);
    const h = Math.max(2, obj.h * pxPerPt);
    const sw = (obj.strokeWidth || 2) * pxPerPt;
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.style.overflow = "visible";

    if (obj.type === "rect") {
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("x", sw / 2);
      r.setAttribute("y", sw / 2);
      r.setAttribute("width", Math.max(0, w - sw));
      r.setAttribute("height", Math.max(0, h - sw));
      r.setAttribute("fill", obj.fillColor && obj.fillColor !== "transparent" ? obj.fillColor : "none");
      r.setAttribute("stroke", obj.strokeColor && obj.strokeColor !== "transparent" ? obj.strokeColor : "none");
      r.setAttribute("stroke-width", sw);
      svg.appendChild(r);
    } else if (obj.type === "ellipse") {
      const e = document.createElementNS(NS, "ellipse");
      e.setAttribute("cx", w / 2);
      e.setAttribute("cy", h / 2);
      e.setAttribute("rx", Math.max(1, w / 2 - sw / 2));
      e.setAttribute("ry", Math.max(1, h / 2 - sw / 2));
      e.setAttribute("fill", obj.fillColor && obj.fillColor !== "transparent" ? obj.fillColor : "none");
      e.setAttribute("stroke", obj.strokeColor && obj.strokeColor !== "transparent" ? obj.strokeColor : "none");
      e.setAttribute("stroke-width", sw);
      svg.appendChild(e);
    } else if (obj.type === "arrow") {
      const x1 = obj.dirX < 0 ? w : 0;
      const y1 = obj.dirY < 0 ? h : 0;
      const x2 = obj.dirX < 0 ? 0 : w;
      const y2 = obj.dirY < 0 ? 0 : h;
      const col = obj.strokeColor || "#ef4444";

      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", x1); line.setAttribute("y1", y1);
      line.setAttribute("x2", x2); line.setAttribute("y2", y2);
      line.setAttribute("stroke", col);
      line.setAttribute("stroke-width", sw);
      line.setAttribute("stroke-linecap", "round");
      svg.appendChild(line);

      const ang = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(10 * pxPerPt, sw * 4.2);
      const p1 = `${x2},${y2}`;
      const p2 = `${x2 - headLen * Math.cos(ang - Math.PI / 6)},${y2 - headLen * Math.sin(ang - Math.PI / 6)}`;
      const p3 = `${x2 - headLen * Math.cos(ang + Math.PI / 6)},${y2 - headLen * Math.sin(ang + Math.PI / 6)}`;
      const tri = document.createElementNS(NS, "polygon");
      tri.setAttribute("points", `${p1} ${p2} ${p3}`);
      tri.setAttribute("fill", col);
      svg.appendChild(tri);
    } else if (obj.type === "path" && Array.isArray(obj.points)) {
      const poly = document.createElementNS(NS, "polyline");
      poly.setAttribute("fill", "none");
      poly.setAttribute("stroke", obj.strokeColor || "#2563eb");
      poly.setAttribute("stroke-width", sw);
      poly.setAttribute("stroke-linecap", "round");
      poly.setAttribute("stroke-linejoin", "round");
      poly.setAttribute("points", obj.points.map((pt) => `${pt.nx * w},${pt.ny * h}`).join(" "));
      svg.appendChild(poly);
    }
    return svg;
  }

  /* --------------------------------------------------------
     Selection, Inline Edit, GPU-Smooth Drag / Resize / Rotate
     -------------------------------------------------------- */
  function selectItem(kind, id) {
    if (editingRef && (editingRef.kind !== kind || editingRef.id !== id)) {
      finishInlineEdit();
    }
    const changed = !selectedRef || selectedRef.kind !== kind || selectedRef.id !== id;
    selectedRef = kind && id ? { kind, id } : null;
    if (changed) fontPickerOpen = false;
    renderAllItems();
    renderInspector();
    renderLayers();
    updateCoordsReadout();
  }

  function startInlineEdit(kind, id) {
    const item = getItemByRef({ kind, id });
    if (!item || item.locked) return;
    if (kind === "textBlock") window.SquirrelPdfEngine.loadLocalFont(item.rawFontName);
    pushUndo();
    selectedRef = { kind, id };
    editingRef = { kind, id };
    if (kind === "textBlock") {
      item.coverOriginal = true;
    }
    renderAllItems();
    renderInspector();
  }

  function finishInlineEdit() {
    if (!editingRef) return;
    const item = getItemByRef(editingRef);
    const kind = editingRef.kind;
    editingRef = null;
    if (item && kind === "textBlock" && item.text !== item.origText) {
      item.modified = true;
      item.coverOriginal = true;
      markChanged();
    } else if (item && kind === "textBlock" && !item.modified) {
      item.coverOriginal = false; // opened and closed without changes: leave the PDF untouched
    } else if (item && kind === "object" && item.type === "text" && !(item.text || "").trim()) {
      currentPage.edits.objects = currentPage.edits.objects.filter((o) => o.id !== item.id);
      selectedRef = null;
      markChanged();
    }
    renderAllItems();
    renderInspector();
    renderLayers();
  }

  function showSnap(v, h) {
    if (lastSnapV !== !!v) {
      lastSnapV = !!v;
      snapV.classList.toggle("visible", lastSnapV);
    }
    if (lastSnapH !== !!h) {
      lastSnapH = !!h;
      snapH.classList.toggle("visible", lastSnapH);
    }
  }

  function setCoordsText(text) {
    if (text !== lastCoordsText) {
      lastCoordsText = text;
      coordsReadout.textContent = text;
    }
  }

  function updateCoordsReadout() {
    const it = getItemByRef(selectedRef);
    if (!it) {
      setCoordsText(currentPage ? `${Math.round(currentPage.natW)} × ${Math.round(currentPage.natH)} pt` : "—");
      return;
    }
    setCoordsText(`X:${Math.round(it.x)} Y:${Math.round(it.y)} · ${Math.round(it.w)}×${Math.round(it.h)} pt · ${it.rotation || 0}°`);
  }

  function startDrag(ev, kind, item, el) {
    ev.preventDefault();
    const pointerId = ev.pointerId;
    const startX = ev.clientX;
    const startY = ev.clientY;
    const origX = item.x;
    const origY = item.y;
    const rotSuffix = item.rotation ? ` rotate(${item.rotation}deg)` : "";
    const pageCX = currentPage.natW / 2;
    const pageCY = currentPage.natH / 2;
    const tol = 5 / pxPerPt;
    const maxX = Math.max(0, currentPage.natW - 6);
    const maxY = Math.max(0, currentPage.natH - 6);

    const snapshot = cloneEdits(currentPage.edits);
    let moved = false;
    let revealed = false;
    let latestClientX = startX;
    let latestClientY = startY;
    let rafId = 0;

    try { el.setPointerCapture(pointerId); } catch {}

    const applyFrame = () => {
      rafId = 0;
      const dx = (latestClientX - startX) / pxPerPt;
      const dy = (latestClientY - startY) / pxPerPt;
      if (!moved && Math.hypot(dx, dy) < 1.5 / pxPerPt) return;

      if (!moved) {
        moved = true;
        el.classList.add("is-dragging");
      }

      if (!revealed && (kind === "pdfImage" || kind === "textBlock") && !item.modified) {
        revealed = true;
        revealMovedElementLive(kind, item, el);
      }

      let nx = origX + dx;
      let ny = origY + dy;

      let sv = false, sh = false;
      if (Math.abs(nx + item.w / 2 - pageCX) < tol) {
        nx = pageCX - item.w / 2;
        sv = true;
      }
      if (Math.abs(ny + item.h / 2 - pageCY) < tol) {
        ny = pageCY - item.h / 2;
        sh = true;
      }
      showSnap(sv, sh);

      nx = Math.max(0, Math.min(maxX, nx));
      ny = Math.max(0, Math.min(maxY, ny));
      item.x = nx;
      item.y = ny;

      const txPx = (nx - origX) * pxPerPt;
      const tyPx = (ny - origY) * pxPerPt;
      el.style.transform = `translate3d(${txPx.toFixed(2)}px, ${tyPx.toFixed(2)}px, 0)${rotSuffix}`;

      setCoordsText(`X:${Math.round(nx)} Y:${Math.round(ny)} · ${Math.round(item.w)}×${Math.round(item.h)} pt · ${item.rotation || 0}°`);
    };

    const onMove = (e) => {
      latestClientX = e.clientX;
      latestClientY = e.clientY;
      if (!rafId) rafId = requestAnimationFrame(applyFrame);
    };

    const finish = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        applyFrame();
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      try { el.releasePointerCapture(pointerId); } catch {}
      el.classList.remove("is-dragging");
      showSnap(false, false);

      if (moved) {
        el.style.left = `${item.x * pxPerPt}px`;
        el.style.top = `${item.y * pxPerPt}px`;
        el.style.transform = item.rotation ? `rotate(${item.rotation}deg)` : "";
        undoStack.push(snapshot);
        if (undoStack.length > 50) undoStack.shift();
        redoStack = [];
        syncHistoryButtons();
        if (kind === "textBlock") {
          item.modified = true;
          item.coverOriginal = true;
        } else if (kind === "pdfImage") {
          item.modified = true;
        }
        markChanged();
        renderInspector();
        renderLayers();
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function startResize(ev, kind, item, handle, el) {
    ev.stopPropagation();
    ev.preventDefault();
    const pointerId = ev.pointerId;
    const startX = ev.clientX;
    const startY = ev.clientY;
    const ox = item.x, oy = item.y, ow = item.w, oh = item.h;
    const aspect = ow / Math.max(1, oh);
    const snapshot = cloneEdits(currentPage.edits);
    let resized = false;
    let revealed = false;
    let latestE = ev;
    let rafId = 0;

    try { ev.target.setPointerCapture(pointerId); } catch {}
    el.classList.add("is-dragging");

    const applyFrame = () => {
      rafId = 0;
      const dx = (latestE.clientX - startX) / pxPerPt;
      const dy = (latestE.clientY - startY) / pxPerPt;
      resized = true;
      let nx = ox, ny = oy, nw = ow, nh = oh;

      if (handle.includes("e")) nw = Math.max(12, ow + dx);
      if (handle.includes("s")) nh = Math.max(10, oh + dy);
      if (handle.includes("w")) {
        const clamped = Math.min(dx, ow - 12);
        nx = ox + clamped;
        nw = ow - clamped;
      }
      if (handle.includes("n")) {
        const clamped = Math.min(dy, oh - 10);
        ny = oy + clamped;
        nh = oh - clamped;
      }
      if (latestE.shiftKey && handle.length === 2) {
        nh = Math.max(10, nw / aspect);
      }

      if (!revealed && (kind === "pdfImage" || kind === "textBlock") && !item.modified) {
        revealed = true;
        revealMovedElementLive(kind, item, el);
      }

      item.x = nx; item.y = ny; item.w = nw; item.h = nh;
      el.style.left = `${(nx * pxPerPt).toFixed(2)}px`;
      el.style.top = `${(ny * pxPerPt).toFixed(2)}px`;
      el.style.width = `${(nw * pxPerPt).toFixed(2)}px`;
      el.style.height = `${(nh * pxPerPt).toFixed(2)}px`;
      setCoordsText(`X:${Math.round(nx)} Y:${Math.round(ny)} · ${Math.round(nw)}×${Math.round(nh)} pt · ${item.rotation || 0}°`);
    };

    const onMove = (e) => {
      latestE = e;
      if (!rafId) rafId = requestAnimationFrame(applyFrame);
    };

    const finish = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        applyFrame();
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      el.classList.remove("is-dragging");
      if (resized) {
        undoStack.push(snapshot);
        if (undoStack.length > 50) undoStack.shift();
        redoStack = [];
        syncHistoryButtons();
        if (kind === "textBlock") {
          item.modified = true;
          item.coverOriginal = true;
        } else if (kind === "pdfImage") {
          item.modified = true;
        }
        markChanged();
        renderAllItems();
        renderInspector();
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function startRotate(ev, kind, item, el) {
    ev.stopPropagation();
    ev.preventDefault();
    const pointerId = ev.pointerId;
    const frameRect = pageFrame.getBoundingClientRect();
    const cx = frameRect.left + (item.x + item.w / 2) * pxPerPt;
    const cy = frameRect.top + (item.y + item.h / 2) * pxPerPt;
    const snapshot = cloneEdits(currentPage.edits);
    let rotated = false;
    let revealed = false;
    let latestE = ev;
    let rafId = 0;

    try { ev.target.setPointerCapture(pointerId); } catch {}
    el.classList.add("is-dragging");

    const applyFrame = () => {
      rafId = 0;
      rotated = true;
      if (!revealed && (kind === "pdfImage" || kind === "textBlock") && !item.modified) {
        revealed = true;
        revealMovedElementLive(kind, item, el);
      }
      let deg = (Math.atan2(latestE.clientY - cy, latestE.clientX - cx) * 180) / Math.PI + 90;
      if (latestE.shiftKey) deg = Math.round(deg / 15) * 15;
      else deg = Math.round(deg);
      item.rotation = ((deg % 360) + 360) % 360;
      el.style.transform = `rotate(${item.rotation}deg)`;
      setCoordsText(`X:${Math.round(item.x)} Y:${Math.round(item.y)} · ${Math.round(item.w)}×${Math.round(item.h)} pt · ${item.rotation}°`);
    };

    const onMove = (e) => {
      latestE = e;
      if (!rafId) rafId = requestAnimationFrame(applyFrame);
    };

    const finish = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        applyFrame();
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      el.classList.remove("is-dragging");
      if (rotated) {
        undoStack.push(snapshot);
        if (undoStack.length > 50) undoStack.shift();
        redoStack = [];
        syncHistoryButtons();
        if (kind === "textBlock") {
          item.modified = true;
          item.coverOriginal = true;
        } else if (kind === "pdfImage") {
          item.modified = true;
        }
        markChanged();
        renderInspector();
      }
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  /* --------------------------------------------------------
     Canvas Drawing / Region Cut-Move / Shape Creation
     -------------------------------------------------------- */
  function pointInPdf(ev) {
    const rect = pageFrame.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(currentPage.natW, (ev.clientX - rect.left) / pxPerPt)),
      y: Math.max(0, Math.min(currentPage.natH, (ev.clientY - rect.top) / pxPerPt))
    };
  }

  pageFrame.addEventListener("pointerdown", (ev) => {
    if (!open || !currentPage) return;
    if (activeTool === "select") {
      if (ev.target === pageFrame || ev.target === objectsLayer) {
        selectItem(null, null);
      }
      return;
    }

    ev.preventDefault();
    ev.stopPropagation();
    const start = pointInPdf(ev);

    if (activeTool === "text") {
      pushUndo();
      const bg = window.SquirrelPdfEngine.sampleBgColor(baseCanvas, { x: start.x, y: start.y, w: 120, h: 24 }, baseRenderScale);
      const rgb = parseInt(bg.slice(1, 3), 16) * 0.299 + parseInt(bg.slice(3, 5), 16) * 0.587 + parseInt(bg.slice(5, 7), 16) * 0.114;
      const domFont = getDominantPageFont();
      const obj = {
        id: genId("obj"),
        type: "text",
        x: Math.min(start.x, currentPage.natW - 140),
        y: Math.min(start.y, currentPage.natH - 28),
        w: 180,
        h: 32,
        text: lang === "ru" ? "Новый текст" : "New text",
        fontSize: 16,
        fontFamily: domFont.fontFamily,
        fontCategory: domFont.fontCategory,
        fontWeight: 400,
        bold: false,
        italic: false,
        color: rgb < 128 ? "#ffffff" : "#000000",
        fillColor: "transparent",
        align: "left",
        lineHeight: 1.2,
        rotation: 0,
        opacity: 1,
        locked: false,
        zIndex: maxZIndex() + 1
      };
      currentPage.edits.objects.push(obj);
      markChanged();
      setTool("select");
      startInlineEdit("object", obj.id);
      return;
    }

    if (activeTool === "draw" || activeTool === "highlight") {
      const isHi = activeTool === "highlight";
      const NS = "http://www.w3.org/2000/svg";
      const poly = document.createElementNS(NS, "polyline");
      poly.setAttribute("fill", "none");
      poly.setAttribute("stroke", isHi ? "#fde047" : "#2563eb");
      poly.setAttribute("stroke-opacity", isHi ? "0.42" : "1");
      poly.setAttribute("stroke-width", String((isHi ? 14 : 2.5) * pxPerPt));
      poly.setAttribute("stroke-linecap", "round");
      poly.setAttribute("stroke-linejoin", "round");
      drawingSvg.innerHTML = "";
      drawingSvg.appendChild(poly);

      drawState = { kind: activeTool, isHi, points: [start], poly };
      const onMove = (e) => {
        const pt = pointInPdf(e);
        drawState.points.push(pt);
        poly.setAttribute("points", drawState.points.map((p) => `${p.x * pxPerPt},${p.y * pxPerPt}`).join(" "));
      };
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        drawingSvg.innerHTML = "";
        const pts = drawState.points;
        drawState = null;
        if (pts.length < 2) return;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        pts.forEach((p) => {
          minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
        });
        const w = Math.max(6, maxX - minX);
        const h = Math.max(6, maxY - minY);
        pushUndo();
        const obj = {
          id: genId("obj"),
          type: "path",
          highlighter: isHi,
          x: minX, y: minY, w, h,
          strokeColor: isHi ? "#fde047" : "#2563eb",
          strokeWidth: isHi ? 14 : 2.5,
          opacity: isHi ? 0.42 : 1,
          points: pts.map((p) => ({ nx: (p.x - minX) / w, ny: (p.y - minY) / h })),
          rotation: 0,
          locked: false,
          zIndex: maxZIndex() + 1
        };
        currentPage.edits.objects.push(obj);
        markChanged();
        renderAllItems();
        renderLayers();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      return;
    }

    const toolName = activeTool;
    let cur = start;
    marqueeEl.classList.add("visible");
    const updateMarquee = () => {
      const x = Math.min(start.x, cur.x);
      const y = Math.min(start.y, cur.y);
      const w = Math.abs(cur.x - start.x);
      const h = Math.abs(cur.y - start.y);
      marqueeEl.style.left = `${x * pxPerPt}px`;
      marqueeEl.style.top = `${y * pxPerPt}px`;
      marqueeEl.style.width = `${w * pxPerPt}px`;
      marqueeEl.style.height = `${h * pxPerPt}px`;
    };
    updateMarquee();

    const onMove = (e) => {
      cur = pointInPdf(e);
      updateMarquee();
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      marqueeEl.classList.remove("visible");

      let x = Math.min(start.x, cur.x);
      let y = Math.min(start.y, cur.y);
      let w = Math.abs(cur.x - start.x);
      let h = Math.abs(cur.y - start.y);

      if (w < 6 && h < 6) {
        if (toolName === "region") return;
        w = 120; h = toolName === "arrow" ? 36 : 56;
      }

      if (toolName === "region") {
        cutAndLiftRegion({ x, y, w, h });
        return;
      }

      pushUndo();
      let obj;
      if (toolName === "whiteout") {
        const bg = window.SquirrelPdfEngine.sampleBgColor(baseCanvas, { x, y, w, h }, baseRenderScale);
        obj = {
          id: genId("obj"),
          type: "rect",
          x, y, w, h,
          fillColor: bg,
          strokeColor: "transparent",
          strokeWidth: 0,
          opacity: 1,
          rotation: 0,
          locked: false,
          zIndex: maxZIndex() + 1
        };
      } else if (toolName === "rect" || toolName === "ellipse") {
        obj = {
          id: genId("obj"),
          type: toolName,
          x, y, w, h,
          fillColor: "transparent",
          strokeColor: "#3b82f6",
          strokeWidth: 2,
          opacity: 1,
          rotation: 0,
          locked: false,
          zIndex: maxZIndex() + 1
        };
      } else if (toolName === "arrow") {
        obj = {
          id: genId("obj"),
          type: "arrow",
          x, y, w: Math.max(12, w), h: Math.max(12, h),
          dirX: cur.x < start.x ? -1 : 1,
          dirY: cur.y < start.y ? -1 : 1,
          strokeColor: "#ef4444",
          strokeWidth: 2.5,
          opacity: 1,
          rotation: 0,
          locked: false,
          zIndex: maxZIndex() + 1
        };
      }
      if (obj) {
        currentPage.edits.objects.push(obj);
        markChanged();
        setTool("select");
        selectItem("object", obj.id);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  });

  function cutAndLiftRegion(rect) {
    const sx = Math.max(0, Math.floor(rect.x * baseRenderScale));
    const sy = Math.max(0, Math.floor(rect.y * baseRenderScale));
    const sw = Math.max(2, Math.min(baseCanvas.width - sx, Math.ceil(rect.w * baseRenderScale)));
    const sh = Math.max(2, Math.min(baseCanvas.height - sy, Math.ceil(rect.h * baseRenderScale)));

    const crop = document.createElement("canvas");
    crop.width = sw;
    crop.height = sh;
    crop.getContext("2d").drawImage(baseCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
    const dataUrl = crop.toDataURL("image/png");
    const bgColor = window.SquirrelPdfEngine.sampleBgColor(baseCanvas, rect, baseRenderScale);

    pushUndo();
    const obj = {
      id: genId("obj"),
      type: "region",
      origRect: { ...rect },
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      bgColor,
      dataUrl,
      rotation: 0,
      opacity: 1,
      locked: false,
      zIndex: maxZIndex() + 1
    };
    currentPage.edits.objects.push(obj);
    markChanged();
    setTool("select");
    selectItem("object", obj.id);
    window.SquirrelApp.toast(
      lang === "ru"
        ? "Область вырезана! Перетаскивайте и меняйте её размер свободно."
        : "Region lifted! Drag or resize it anywhere on the page."
    );
  }

  /* --------------------------------------------------------
     Insert Image / Signature
     -------------------------------------------------------- */
  async function insertImageFromFile(file) {
    if (!currentPage || !file) return;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => {
        const el = new Image();
        el.onload = () => res(el);
        el.onerror = rej;
        el.src = url;
      });
      const maxDim = 1400;
      const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round((img.naturalWidth || 400) * ratio));
      c.height = Math.max(1, Math.round((img.naturalHeight || 400) * ratio));
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);

      const isJpeg = (file.type || "").toLowerCase() === "image/jpeg" || /\.jpe?g$/i.test(file.name || "");
      const dataUrl = isJpeg ? c.toDataURL("image/jpeg", 0.92) : c.toDataURL("image/png");

      const fitScale = Math.min(1, (currentPage.natW * 0.45) / c.width, (currentPage.natH * 0.45) / c.height);
      const w = Math.max(40, c.width * fitScale);
      const h = Math.max(40, c.height * fitScale);
      pushUndo();
      const obj = {
        id: genId("obj"),
        type: "image",
        x: (currentPage.natW - w) / 2,
        y: (currentPage.natH - h) / 2,
        w,
        h,
        dataUrl,
        rotation: 0,
        opacity: 1,
        locked: false,
        zIndex: maxZIndex() + 1
      };
      currentPage.edits.objects.push(obj);
      markChanged();
      setTool("select");
      selectItem("object", obj.id);
    } catch {
      window.SquirrelApp.toast("Could not load selected image.", true);
    } finally {
      URL.revokeObjectURL(url);
      imageInput.value = "";
    }
  }

  /* --------------------------------------------------------
     Searchable Font Picker Builder (lazy-loads Google Fonts!)
     -------------------------------------------------------- */
  function buildFontListHtml(item, isUsingOrig) {
    const esc = window.SquirrelApp.escapeHtml;
    const catalog = getCatalog();
    const q = fontSearchQuery.trim().toLowerCase();
    const cat = fontCategoryFilter;

    const rows = [];

    if (item.origFontFamily && (cat === "all" || !q)) {
      const origMatch = !q || item.origFontFamily.toLowerCase().includes(q) || t("labelOrigFont").toLowerCase().includes(q);
      if (origMatch && cat === "all") {
        rows.push(`
          <button type="button" class="ed-font-opt ${isUsingOrig ? "is-selected" : ""}" data-font-choice="__orig__">
            <div class="ed-font-opt-info">
              <span class="ed-font-opt-name">${esc(t("labelOrigFont"))}: ${esc(item.origFontFamily)}</span>
              <span class="ed-font-opt-sub">${esc(t("fontSample"))}</span>
            </div>
            <span class="ed-font-opt-tag">PDF</span>
          </button>
        `);
      }
    }

    const filtered = catalog.filter((f) => {
      if (cat !== "all" && f.category !== cat) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });

    filtered.forEach((f) => {
      const isSel = !isUsingOrig && item.fontFamily === f.name;
      const cssFam = f.category === "mono"
        ? `"${f.name}", monospace`
        : f.category === "serif"
          ? `"${f.name}", serif`
          : `"${f.name}", sans-serif`;
      const tagClass = f.custom && f.vectorCapable ? "is-vec" : "";
      const tagText = f.custom ? (f.vectorCapable ? "TTF" : "WEB") : (f.cyrillic ? "CYR" : "LAT");
      rows.push(`
        <button type="button" class="ed-font-opt ${isSel ? "is-selected" : ""}" data-font-choice="${esc(f.name)}" data-font-load="${esc(f.name)}">
          <div class="ed-font-opt-info">
            <span class="ed-font-opt-name" style="font-family:${esc(cssFam)}">${esc(f.name)}</span>
            <span class="ed-font-opt-sub" style="font-family:${esc(cssFam)}">${esc(t("fontSample"))}</span>
          </div>
          <span class="ed-font-opt-tag ${tagClass}">${tagText}</span>
        </button>
      `);
    });

    if (!rows.length) {
      return `<div class="ed-font-empty">${esc(t("fontEmpty"))}</div>`;
    }
    return rows.join("");
  }

  function observeFontRows(listEl) {
    if (fontListObserver) {
      fontListObserver.disconnect();
      fontListObserver = null;
    }
    const eng = window.SquirrelPdfEngine;
    if (!eng || !eng.ensureWebFontLoaded) return;

    const btns = Array.from(listEl.querySelectorAll("[data-font-load]"));
    // Immediately load first 12 visible entries
    btns.slice(0, 12).forEach((b) => eng.ensureWebFontLoaded(b.dataset.fontLoad));

    if (typeof IntersectionObserver !== "undefined") {
      fontListObserver = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (en.isIntersecting) {
            const name = en.target.dataset.fontLoad;
            if (name) eng.ensureWebFontLoaded(name);
            fontListObserver.unobserve(en.target);
          }
        });
      }, { root: listEl, rootMargin: "120px" });
      btns.forEach((b) => fontListObserver.observe(b));
    }
  }

  function applyFontSelection(kind, item, val) {
    pushUndo();
    if (val === "__orig__" && item.origFontFamily) {
      item.fontFamily = item.origFontFamily;
      item.fontCategory = item.origFontCategory || "sans";
      item.loadedFontFamily = item.origLoadedFontFamily || null;
      item.fontWeight = item.origFontWeight || (item.origBold ? 700 : 400);
      item.bold = !!item.origBold;
      item.italic = !!item.origItalic;
    } else {
      item.fontFamily = val;
      item.loadedFontFamily = null;
      if (window.SquirrelPdfEngine) {
        item.fontCategory = window.SquirrelPdfEngine.inferFontCategory(val);
        window.SquirrelPdfEngine.ensureWebFontLoaded(val);
      }
    }
    if (kind === "textBlock") {
      item.modified = true;
      item.coverOriginal = true;
    }
    fontPickerOpen = false;
    markChanged();
    renderAllItems();
    renderLayers();
    renderInspector();
  }

  function bindFontPickerEvents(kind, item, isUsingOrig) {
    const trigger = inspectorBody.querySelector("#inspFontTrigger");
    const panel = inspectorBody.querySelector("#inspFontPanel");
    const searchInput = inspectorBody.querySelector("#inspFontSearch");
    const listEl = inspectorBody.querySelector("#inspFontList");
    const uploadBtn = inspectorBody.querySelector("#inspFontUpload");

    if (trigger) {
      trigger.addEventListener("click", () => {
        fontPickerOpen = !fontPickerOpen;
        renderInspector();
        if (fontPickerOpen) {
          const inp = inspectorBody.querySelector("#inspFontSearch");
          if (inp) inp.focus();
        }
      });
    }

    if (uploadBtn) {
      uploadBtn.addEventListener("click", () => {
        if (fontInput) fontInput.click();
      });
    }

    const bindListClicks = () => {
      if (!listEl) return;
      listEl.querySelectorAll("[data-font-choice]").forEach((btn) => {
        btn.addEventListener("click", () => {
          applyFontSelection(kind, item, btn.dataset.fontChoice);
        });
      });
      observeFontRows(listEl);
    };

    if (panel && listEl) {
      bindListClicks();
      panel.querySelectorAll("[data-font-cat]").forEach((chip) => {
        chip.addEventListener("click", () => {
          fontCategoryFilter = chip.dataset.fontCat;
          panel.querySelectorAll("[data-font-cat]").forEach((c) => c.classList.toggle("is-active", c === chip));
          listEl.innerHTML = buildFontListHtml(item, isUsingOrig);
          bindListClicks();
        });
      });
      if (searchInput) {
        searchInput.addEventListener("input", () => {
          fontSearchQuery = searchInput.value;
          listEl.innerHTML = buildFontListHtml(item, isUsingOrig);
          bindListClicks();
        });
        searchInput.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            fontPickerOpen = false;
            renderInspector();
          }
        });
      }
    }
  }

  /* --------------------------------------------------------
     Inspector Panel & Layers Panel
     -------------------------------------------------------- */
  function renderInspector() {
    const item = getItemByRef(selectedRef);
    if (!item) {
      inspectorBody.innerHTML = `
        <div class="ed-insp-empty">
          <strong>${t("emptyTitle")}</strong>
          <p>${t("emptyBody")}</p>
          <ul>${t("emptyList").map((s) => `<li>${s}</li>`).join("")}</ul>
        </div>
      `;
      return;
    }

    const kind = selectedRef.kind;
    const isText = kind === "textBlock" || item.type === "text";
    const isShape = kind === "object" && ["rect", "ellipse", "arrow", "path"].includes(item.type);
    const hasBgCover = kind === "textBlock" || item.type === "region";

    const esc = window.SquirrelApp.escapeHtml;
    const parts = [];

    if (isText) {
      const hasOrig = !!item.origFontFamily;
      const isUsingOrig = hasOrig && item.fontFamily === item.origFontFamily && (!!item.origLoadedFontFamily ? item.loadedFontFamily === item.origLoadedFontFamily : true);
      const embLive = !!(item.origLoadedFontFamily && window.SquirrelPdfEngine.isFontLoadedInBrowser(item.origLoadedFontFamily));
      const hasCustomFonts = getCatalog().some((f) => f.custom);
      const curWeight = Number(item.fontWeight) || (item.bold ? 700 : 400);

      const badgeHtml = hasOrig
        ? `<div class="ed-font-badge" title="${esc(item.origRawFontName || item.origFontFamily)}">PDF: ${esc(item.origRawFontName || item.origFontFamily)}${embLive ? ` · ${esc(t("labelEmbedded"))}` : ""}</div>`
        : "";

      const cats = [
        { k: "all", label: t("catAll") },
        ...(hasCustomFonts ? [{ k: "custom", label: t("catCustom") }] : []),
        { k: "system", label: t("catSystem") },
        { k: "sans", label: t("catSans") },
        { k: "serif", label: t("catSerif") },
        { k: "mono", label: t("catMono") },
        { k: "display", label: t("catDisplay") }
      ];

      const triggerStyle = window.SquirrelPdfEngine.cssFontStack(
        item.fontFamily,
        isUsingOrig && embLive ? item.origLoadedFontFamily : null,
        item.fontCategory
      );

      const weightOptsHtml = WEIGHT_OPTIONS.map(
        (w) => `<option value="${w.v}" ${curWeight === w.v ? "selected" : ""}>${w.label}</option>`
      ).join("");

      const fontPickerHtml = `
        <div class="ed-font-picker">
          <button type="button" class="ed-font-trigger" id="inspFontTrigger">
            <div class="ed-font-trigger-main">
              <span class="ed-font-trigger-name" style="font-family:${esc(triggerStyle)}">${esc(isUsingOrig ? `${item.origFontFamily} (PDF)` : (item.fontFamily || "Arial"))}</span>
              <span class="ed-font-trigger-sample" style="font-family:${esc(triggerStyle)}">${esc(t("fontSample"))}</span>
            </div>
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><polyline points="${fontPickerOpen ? "18 15 12 9 6 15" : "6 9 12 15 18 9"}"/></svg>
          </button>
          ${fontPickerOpen ? `
            <div class="ed-font-panel" id="inspFontPanel">
              <input type="search" class="ed-font-search" id="inspFontSearch" placeholder="${esc(t("fontSearch"))}" value="${esc(fontSearchQuery)}" autocomplete="off" />
              <div class="ed-font-cats">
                ${cats.map((c) => `<button type="button" class="ed-font-cat ${fontCategoryFilter === c.k ? "is-active" : ""}" data-font-cat="${c.k}">${esc(c.label)}</button>`).join("")}
              </div>
              <div class="ed-font-list" id="inspFontList">
                ${buildFontListHtml(item, isUsingOrig)}
              </div>
            </div>
          ` : ""}
          <button type="button" class="ed-font-upload-btn" id="inspFontUpload">
            <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <span>${esc(t("fontUpload"))}</span>
          </button>
        </div>
      `;

      parts.push(`
        <div class="ed-group">
          <div class="ed-group-title">${t("groupText")}</div>
          <div class="ed-field">
            <label>${t("labelContent")}</label>
            <textarea class="ed-textarea" id="inspText">${esc(item.text || "")}</textarea>
          </div>
          ${badgeHtml}
          <div class="ed-field">
            <label>${t("labelFont")}</label>
            ${fontPickerHtml}
          </div>
          <div class="ed-field">
            <label>${t("labelWeight")}</label>
            <select class="ed-select" id="inspWeight">${weightOptsHtml}</select>
          </div>
          <div class="ed-grid-2">
            <div class="ed-field">
              <label>${t("labelSize")}</label>
              <input type="number" class="ed-input" id="inspFontSize" min="6" max="200" step="0.5" value="${item.fontSize || 14}" />
            </div>
            <div class="ed-field">
              <label>${t("labelLineHeight")}</label>
              <input type="number" class="ed-input" id="inspLineHeight" min="0.8" max="3" step="0.05" value="${item.lineHeight || 1.0}" />
            </div>
          </div>
          <div class="ed-toggle-group">
            <button type="button" class="ed-toggle-btn ${item.bold ? "is-active" : ""}" id="inspBold">B</button>
            <button type="button" class="ed-toggle-btn ${item.italic ? "is-active" : ""}" id="inspItalic"><em>I</em></button>
            <button type="button" class="ed-toggle-btn ${(item.align || "left") === "left" ? "is-active" : ""}" data-align="left">L</button>
            <button type="button" class="ed-toggle-btn ${item.align === "center" ? "is-active" : ""}" data-align="center">C</button>
            <button type="button" class="ed-toggle-btn ${item.align === "right" ? "is-active" : ""}" data-align="right">R</button>
          </div>
        </div>
      `);

      // Bind after DOM insert
      setTimeout(() => bindFontPickerEvents(kind, item, isUsingOrig), 0);
    }

    const styleRows = [];
    if (isText) {
      styleRows.push(`
        <div class="ed-field">
          <label>${t("labelTextColor")}</label>
          <div class="ed-color-row">
            <input type="color" class="ed-color-input" id="inspColor" value="${item.color || "#000000"}" />
            <input type="text" class="ed-input" id="inspColorHex" value="${item.color || "#000000"}" />
          </div>
        </div>
      `);
    }
    if (hasBgCover) {
      styleRows.push(`
        ${kind === "textBlock" ? `<label class="ed-check-row"><input type="checkbox" id="inspCoverOrig" ${item.coverOriginal ? "checked" : ""} /><span>${t("labelCoverOrig")}</span></label>` : ""}
        <div class="ed-field">
          <label>${t("labelBgCover")}</label>
          <div class="ed-color-row">
            <input type="color" class="ed-color-input" id="inspBgColor" value="${item.bgColor || "#ffffff"}" />
            <button type="button" class="ed-action-btn" id="inspSampleBg">${t("labelSampleBg")}</button>
          </div>
        </div>
      `);
    }
    if (isShape || item.type === "text") {
      if (["rect", "ellipse", "text"].includes(item.type)) {
        const isTrans = !item.fillColor || item.fillColor === "transparent";
        styleRows.push(`
          <div class="ed-field">
            <label>${t("labelFillColor")}</label>
            <div class="ed-color-row">
              <input type="color" class="ed-color-input" id="inspFillColor" value="${isTrans ? "#ffffff" : item.fillColor}" />
              <button type="button" class="ed-toggle-btn ${isTrans ? "is-active" : ""}" id="inspFillClear">${t("noFill")}</button>
            </div>
          </div>
        `);
      }
      if (isShape) {
        styleRows.push(`
          <div class="ed-grid-2">
            <div class="ed-field">
              <label>${t("labelStrokeColor")}</label>
              <input type="color" class="ed-color-input" id="inspStrokeColor" style="width:100%" value="${item.strokeColor || "#3b82f6"}" />
            </div>
            <div class="ed-field">
              <label>${t("labelStrokeWidth")}</label>
              <input type="number" class="ed-input" id="inspStrokeWidth" min="0" max="40" step="0.5" value="${item.strokeWidth != null ? item.strokeWidth : 2}" />
            </div>
          </div>
        `);
      }
    }

    styleRows.push(`
      <div class="ed-field">
        <label>${t("labelOpacity")}: ${Math.round((item.opacity != null ? item.opacity : 1) * 100)}%</label>
        <input type="range" class="ed-range" id="inspOpacity" min="0.05" max="1" step="0.05" value="${item.opacity != null ? item.opacity : 1}" />
      </div>
    `);
    parts.push(`<div class="ed-group"><div class="ed-group-title">${t("groupStyle")}</div>${styleRows.join("")}</div>`);

    parts.push(`
      <div class="ed-group">
        <div class="ed-group-title">${t("groupTransform")}</div>
        <div class="ed-grid-2">
          <div class="ed-field"><label>X (pt)</label><input type="number" class="ed-input" id="inspX" value="${Math.round(item.x)}" /></div>
          <div class="ed-field"><label>Y (pt)</label><input type="number" class="ed-input" id="inspY" value="${Math.round(item.y)}" /></div>
          <div class="ed-field"><label>W (pt)</label><input type="number" class="ed-input" id="inspW" min="8" value="${Math.round(item.w)}" /></div>
          <div class="ed-field"><label>H (pt)</label><input type="number" class="ed-input" id="inspH" min="8" value="${Math.round(item.h)}" /></div>
        </div>
        <div class="ed-field">
          <label>Rotation: ${item.rotation || 0}°</label>
          <input type="range" class="ed-range" id="inspRot" min="0" max="359" value="${item.rotation || 0}" />
        </div>
      </div>
    `);

    parts.push(`
      <div class="ed-group">
        <div class="ed-group-title">${t("groupActions")}</div>
        <div class="ed-row">
          <button type="button" class="ed-action-btn" id="inspForward">${t("btnForward")}</button>
          <button type="button" class="ed-action-btn" id="inspBackward">${t("btnBackward")}</button>
          <button type="button" class="ed-action-btn" id="inspLock">${item.locked ? t("btnUnlock") : t("btnLock")}</button>
        </div>
        <div class="ed-row">
          ${kind === "object" ? `<button type="button" class="ed-action-btn" id="inspDup">${t("btnDuplicate")}</button>` : ""}
          ${(kind === "textBlock" || kind === "pdfImage") ? `<button type="button" class="ed-action-btn" id="inspReset">${t("btnReset")}</button>` : ""}
          <button type="button" class="ed-action-btn danger" id="inspDelete">${t("btnDelete")}</button>
        </div>
      </div>
    `);

    inspectorBody.innerHTML = parts.join("");
    bindInspectorEvents(kind, item);
  }

  function bindInspectorEvents(kind, item) {
    const touch = (fn, withUndo = true) => {
      if (withUndo) pushUndo();
      fn();
      if (kind === "textBlock") {
        item.modified = true;
        item.coverOriginal = true;
      } else if (kind === "pdfImage") {
        item.modified = true;
      }
      markChanged();
      renderAllItems();
      renderLayers();
      updateCoordsReadout();
    };

    const $ = (id) => inspectorBody.querySelector(`#${id}`);
    const inspText = $("inspText");
    if (inspText) {
      inspText.addEventListener("focus", () => pushUndo(), { once: true });
      inspText.addEventListener("input", () => {
        item.text = inspText.value;
        if (kind === "textBlock") {
          item.modified = true;
          item.coverOriginal = true;
        }
        markChanged();
        renderAllItems();
        renderLayers();
      });
    }
    if ($("inspWeight")) {
      $("inspWeight").addEventListener("change", (e) => {
        const w = Number(e.target.value) || 400;
        touch(() => {
          item.fontWeight = w;
          item.bold = w >= 600;
        });
        renderInspector();
      });
    }
    if ($("inspFontSize")) $("inspFontSize").addEventListener("change", (e) => touch(() => (item.fontSize = Math.max(6, Number(e.target.value) || 12))));
    if ($("inspLineHeight")) $("inspLineHeight").addEventListener("change", (e) => touch(() => (item.lineHeight = Math.max(0.8, Number(e.target.value) || 1.0))));
    if ($("inspBold")) $("inspBold").addEventListener("click", () => {
      touch(() => {
        item.bold = !item.bold;
        item.fontWeight = item.bold ? 700 : 400;
      });
      renderInspector();
    });
    if ($("inspItalic")) $("inspItalic").addEventListener("click", () => {
      touch(() => {
        item.italic = !item.italic;
      });
      renderInspector();
    });
    inspectorBody.querySelectorAll("[data-align]").forEach((btn) => {
      btn.addEventListener("click", () => {
        touch(() => (item.align = btn.dataset.align));
        renderInspector();
      });
    });

    if ($("inspColor")) $("inspColor").addEventListener("input", (e) => {
      item.color = e.target.value;
      if ($("inspColorHex")) $("inspColorHex").value = e.target.value;
      touch(() => {}, false);
    });
    if ($("inspColorHex")) $("inspColorHex").addEventListener("change", (e) => {
      if (/^#[0-9a-f]{3,6}$/i.test(e.target.value.trim())) {
        touch(() => (item.color = e.target.value.trim()));
        renderInspector();
      }
    });

    if ($("inspCoverOrig")) $("inspCoverOrig").addEventListener("change", (e) => {
      pushUndo();
      item.coverOriginal = e.target.checked;
      markChanged();
      renderAllItems();
    });
    if ($("inspBgColor")) $("inspBgColor").addEventListener("input", (e) => {
      item.bgColor = e.target.value;
      touch(() => {}, false);
    });
    if ($("inspSampleBg")) $("inspSampleBg").addEventListener("click", () => {
      const r = item.origRect || { x: item.x, y: item.y, w: item.w, h: item.h };
      const bg = window.SquirrelPdfEngine.sampleBgColor(baseCanvas, r, baseRenderScale);
      touch(() => (item.bgColor = bg));
      renderInspector();
    });

    if ($("inspFillColor")) $("inspFillColor").addEventListener("input", (e) => {
      item.fillColor = e.target.value;
      touch(() => {}, false);
      renderInspector();
    });
    if ($("inspFillClear")) $("inspFillClear").addEventListener("click", () => {
      touch(() => (item.fillColor = "transparent"));
      renderInspector();
    });
    if ($("inspStrokeColor")) $("inspStrokeColor").addEventListener("input", (e) => {
      item.strokeColor = e.target.value;
      touch(() => {}, false);
    });
    if ($("inspStrokeWidth")) $("inspStrokeWidth").addEventListener("change", (e) => {
      touch(() => (item.strokeWidth = Math.max(0, Number(e.target.value) || 0)));
    });
    if ($("inspOpacity")) $("inspOpacity").addEventListener("input", (e) => {
      item.opacity = Number(e.target.value);
      const lbl = e.target.previousElementSibling;
      if (lbl) lbl.textContent = `${t("labelOpacity")}: ${Math.round(item.opacity * 100)}%`;
      touch(() => {}, false);
    });

    ["X", "Y", "W", "H"].forEach((axis) => {
      const input = $(`insp${axis}`);
      if (!input) return;
      input.addEventListener("change", () => {
        const val = Number(input.value);
        if (Number.isNaN(val)) return;
        touch(() => {
          if (axis === "X") item.x = val;
          if (axis === "Y") item.y = val;
          if (axis === "W") item.w = Math.max(8, val);
          if (axis === "H") item.h = Math.max(8, val);
        });
      });
    });

    if ($("inspRot")) $("inspRot").addEventListener("input", (e) => {
      item.rotation = Number(e.target.value) || 0;
      const lbl = e.target.previousElementSibling;
      if (lbl) lbl.textContent = `Rotation: ${item.rotation}°`;
      touch(() => {}, false);
    });

    if ($("inspForward")) $("inspForward").addEventListener("click", () => touch(() => (item.zIndex = maxZIndex() + 1)));
    if ($("inspBackward")) $("inspBackward").addEventListener("click", () => touch(() => (item.zIndex = Math.max(1, (item.zIndex || 10) - 5))));
    if ($("inspLock")) $("inspLock").addEventListener("click", () => { touch(() => (item.locked = !item.locked), false); renderInspector(); });
    if ($("inspDup")) $("inspDup").addEventListener("click", () => duplicateSelected());
    if ($("inspReset")) $("inspReset").addEventListener("click", () => resetSelectedOriginal());
    if ($("inspDelete")) $("inspDelete").addEventListener("click", () => deleteSelected());
  }

  function renderLayers() {
    if (!currentPage || !currentPage.edits) {
      layersBody.innerHTML = `<div class="ed-insp-empty">${t("layersEmpty")}</div>`;
      return;
    }
    const e = currentPage.edits;
    const esc = window.SquirrelApp.escapeHtml;
    const sections = [];

    const mkRow = (kind, it, badge, label) => {
      const sel = selectedRef && selectedRef.kind === kind && selectedRef.id === it.id;
      return `
        <div class="ed-layer-item ${sel ? "is-selected" : ""}" data-lkind="${kind}" data-lid="${it.id}">
          <span class="ed-layer-badge">${esc(badge)}</span>
          <span class="ed-layer-label">${esc(label)}</span>
          <button type="button" class="ed-layer-del" data-ldel="1" title="${t("btnDelete")}">×</button>
        </div>
      `;
    };

    if ((e.objects || []).length) {
      sections.push(`<div class="ed-group-title">${t("sectionObjects")}</div>`);
      e.objects.slice().reverse().forEach((o) => {
        const lbl = o.type === "text" ? (o.text || "Text") : o.type === "region" ? "Cut region" : o.type;
        sections.push(mkRow("object", o, o.type, lbl));
      });
    }

    const activeImgs = (e.pdfImages || []).filter((p) => !p.deleted);
    if (activeImgs.length) {
      sections.push(`<div class="ed-group-title" style="margin-top:8px">${t("sectionImages")}</div>`);
      activeImgs.forEach((pi, i) => {
        sections.push(mkRow("pdfImage", pi, pi.modified ? t("modified") : "IMG", `PDF Image #${i + 1}`));
      });
    }

    const activeTxt = (e.textBlocks || []).filter((tb) => !tb.deleted);
    if (activeTxt.length) {
      sections.push(`<div class="ed-group-title" style="margin-top:8px">${t("sectionText")}</div>`);
      activeTxt.forEach((tb) => {
        sections.push(mkRow("textBlock", tb, tb.modified ? t("modified") : "TXT", tb.text || "(empty)"));
      });
    }

    if (!sections.length) {
      layersBody.innerHTML = `<div class="ed-insp-empty">${t("layersEmpty")}</div>`;
      return;
    }

    layersBody.innerHTML = sections.join("");
    layersBody.querySelectorAll(".ed-layer-item").forEach((row) => {
      const kind = row.dataset.lkind;
      const id = row.dataset.lid;
      row.addEventListener("click", (ev) => {
        if (ev.target.dataset.ldel) {
          ev.stopPropagation();
          selectedRef = { kind, id };
          deleteSelected();
          return;
        }
        selectItem(kind, id);
      });
    });
  }

  /* --------------------------------------------------------
     Object Operations (Undo, Redo, Delete, Duplicate, Reset)
     -------------------------------------------------------- */
  function deleteSelected() {
    if (!selectedRef || !currentPage || !currentPage.edits) return;
    const { kind, id } = selectedRef;
    pushUndo();
    if (kind === "object") {
      currentPage.edits.objects = currentPage.edits.objects.filter((o) => o.id !== id);
    } else if (kind === "textBlock") {
      const tb = currentPage.edits.textBlocks.find((x) => x.id === id);
      if (tb) { tb.deleted = true; tb.coverOriginal = true; }
    } else if (kind === "pdfImage") {
      const pi = currentPage.edits.pdfImages.find((x) => x.id === id);
      if (pi) pi.deleted = true;
    }
    selectedRef = null;
    markChanged();
    renderAllItems();
    renderInspector();
    renderLayers();
  }

  function resetSelectedOriginal() {
    if (!selectedRef || !currentPage) return;
    const it = getItemByRef(selectedRef);
    if (!it || !it.origRect) return;
    pushUndo();
    it.x = it.origRect.x;
    it.y = it.origRect.y;
    it.w = it.origRect.w;
    it.h = it.origRect.h;
    it.rotation = 0;
    it.modified = false;
    it.deleted = false;
    if (selectedRef.kind === "textBlock") {
      it.text = it.origText;
      it.color = it.origColor || it.color;
      if (it.origFontFamily) it.fontFamily = it.origFontFamily;
      if (it.origRawFontName) it.rawFontName = it.origRawFontName;
      if (it.origFontCategory) it.fontCategory = it.origFontCategory;
      it.loadedFontFamily = it.origLoadedFontFamily || null;
      if (it.origFontSize != null) it.fontSize = it.origFontSize;
      if (it.origFontWeight != null) it.fontWeight = it.origFontWeight;
      if (it.origBold != null) it.bold = it.origBold;
      if (it.origItalic != null) it.italic = it.origItalic;
      if (it.origLineHeight != null) it.lineHeight = it.origLineHeight;
      it.coverOriginal = false;
    }
    markChanged();
    renderAllItems();
    renderInspector();
    renderLayers();
  }

  function duplicateSelected() {
    const it = getItemByRef(selectedRef);
    if (!it || selectedRef.kind !== "object") return;
    pushUndo();
    const copy = cloneItem(it);
    copy.id = genId("obj");
    copy.x = Math.min(currentPage.natW - copy.w, copy.x + 14);
    copy.y = Math.min(currentPage.natH - copy.h, copy.y + 14);
    delete copy.origRect;
    copy.zIndex = maxZIndex() + 1;
    currentPage.edits.objects.push(copy);
    selectedRef = { kind: "object", id: copy.id };
    markChanged();
    renderAllItems();
    renderInspector();
    renderLayers();
  }

  function undo() {
    if (!undoStack.length || !currentPage) return;
    redoStack.push(cloneEdits(currentPage.edits));
    currentPage.edits = undoStack.pop();
    selectedRef = null;
    editingRef = null;
    syncHistoryButtons();
    markChanged();
    renderAllItems();
    renderInspector();
    renderLayers();
  }

  function redo() {
    if (!redoStack.length || !currentPage) return;
    undoStack.push(cloneEdits(currentPage.edits));
    currentPage.edits = redoStack.pop();
    selectedRef = null;
    editingRef = null;
    syncHistoryButtons();
    markChanged();
    renderAllItems();
    renderInspector();
    renderLayers();
  }

  /* --------------------------------------------------------
     Event Wiring
     -------------------------------------------------------- */
  document.getElementById("edCloseBtn").addEventListener("click", () => closeEditor(true));
  document.getElementById("edApplyBtn").addEventListener("click", () => closeEditor(true));
  document.getElementById("edExportPageBtn").addEventListener("click", async () => {
    if (!currentPage) return;
    finishInlineEdit();
    await commitPreviewForCurrent();
    window.SquirrelApp.exportSinglePage(currentPage);
  });

  document.getElementById("edPrevPageBtn").addEventListener("click", () => {
    const pages = window.SquirrelApp.getPages();
    const idx = pages.findIndex((p) => currentPage && p.id === currentPage.id);
    if (idx > 0) openPage(pages[idx - 1].id);
  });
  document.getElementById("edNextPageBtn").addEventListener("click", () => {
    const pages = window.SquirrelApp.getPages();
    const idx = pages.findIndex((p) => currentPage && p.id === currentPage.id);
    if (idx >= 0 && idx < pages.length - 1) openPage(pages[idx + 1].id);
  });

  undoBtn.addEventListener("click", undo);
  redoBtn.addEventListener("click", redo);
  document.getElementById("edZoomInBtn").addEventListener("click", () => setZoom(zoomFactor + 0.15));
  document.getElementById("edZoomOutBtn").addEventListener("click", () => setZoom(zoomFactor - 0.15));
  document.getElementById("edZoomFitBtn").addEventListener("click", fitZoomToStage);

  textModeSelect.addEventListener("change", async (e) => {
    textMode = e.target.value;
    if (!currentPage || !currentSource) return;
    window.SquirrelApp.showBusy(lang === "ru" ? "Обновление текстовых блоков…" : "Detecting text blocks…");
    try {
      await ensurePageEditsLoaded(currentPage, currentSource, textMode);
      selectedRef = null;
      renderAllItems();
      renderInspector();
      renderLayers();
    } finally {
      window.SquirrelApp.hideBusy();
    }
  });

  langToggleBtn.addEventListener("click", () => {
    lang = lang === "en" ? "ru" : "en";
    applyI18n();
  });

  overlay.querySelectorAll(".ed-tool[data-tool]").forEach((btn) => {
    btn.addEventListener("click", () => setTool(btn.dataset.tool));
  });

  overlay.querySelectorAll(".ed-tab[data-insp-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      inspectorTab = btn.dataset.inspTab;
      overlay.querySelectorAll(".ed-tab").forEach((b) => b.classList.toggle("is-active", b === btn));
      inspectorBody.classList.toggle("ed-hidden", inspectorTab !== "props");
      layersBody.classList.toggle("ed-hidden", inspectorTab !== "layers");
    });
  });

  imageInput.addEventListener("change", (e) => {
    if (e.target.files && e.target.files[0]) insertImageFromFile(e.target.files[0]);
  });

  if (fontInput) {
    fontInput.addEventListener("change", async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f || !window.SquirrelPdfEngine || !window.SquirrelPdfEngine.registerCustomFontFile) return;
      try {
        const reg = await window.SquirrelPdfEngine.registerCustomFontFile(f);
        const item = getItemByRef(selectedRef);
        if (item && (selectedRef.kind === "textBlock" || item.type === "text")) {
          applyFontSelection(selectedRef.kind, item, reg.name);
        }
        window.SquirrelApp.toast(
          lang === "ru"
            ? `Шрифт «${reg.name}» добавлен${reg.vectorCapable ? " (векторный экспорт TTF/OTF)" : ""}!`
            : `Font "${reg.name}" loaded${reg.vectorCapable ? " (vector PDF export)" : ""}!`
        );
      } catch (err) {
        window.SquirrelApp.toast(err.message || "Could not load font file.", true);
      } finally {
        fontInput.value = "";
      }
    });
  }

  stageWrap.addEventListener("wheel", (e) => {
    if (!open || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    setZoom(zoomFactor + (e.deltaY < 0 ? 0.12 : -0.12));
  }, { passive: false });

  window.addEventListener("paste", (e) => {
    if (!open || !currentPage) return;
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (editingRef || tag === "INPUT" || tag === "TEXTAREA") return;
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.type && item.type.startsWith("image/")) {
        const f = item.getAsFile();
        if (f) {
          e.preventDefault();
          insertImageFromFile(f);
          return;
        }
      }
    }
  });

  window.addEventListener("keydown", (e) => {
    if (!open) return;
    const tag = (document.activeElement && document.activeElement.tagName) || "";
    if (editingRef || tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && key === "z" && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if ((mod && key === "y") || (mod && e.shiftKey && key === "z")) { e.preventDefault(); redo(); return; }
    if (mod && key === "d" && selectedRef && selectedRef.kind === "object") { e.preventDefault(); duplicateSelected(); return; }
    if (mod && key === "c" && selectedRef && selectedRef.kind === "object") {
      const it = getItemByRef(selectedRef);
      if (it) clipboardObj = cloneItem(it);
      return;
    }
    if (mod && key === "v" && clipboardObj) {
      e.preventDefault();
      pushUndo();
      const copy = cloneItem(clipboardObj);
      copy.id = genId("obj");
      copy.x = Math.min(currentPage.natW - copy.w, copy.x + 16);
      copy.y = Math.min(currentPage.natH - copy.h, copy.y + 16);
      delete copy.origRect;
      copy.zIndex = maxZIndex() + 1;
      currentPage.edits.objects.push(copy);
      selectedRef = { kind: "object", id: copy.id };
      markChanged();
      renderAllItems();
      renderInspector();
      renderLayers();
      return;
    }

    if (e.key === "Escape") {
      if (fontPickerOpen) { fontPickerOpen = false; renderInspector(); }
      else if (activeTool !== "select") setTool("select");
      else if (selectedRef) selectItem(null, null);
      else closeEditor(true);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      if (selectedRef) { e.preventDefault(); deleteSelected(); }
      return;
    }

    if (selectedRef && ["arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
      const it = getItemByRef(selectedRef);
      if (!it || it.locked) return;
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      pushUndo();
      if (key === "arrowleft") it.x = Math.max(0, it.x - step);
      if (key === "arrowright") it.x = Math.min(currentPage.natW - 6, it.x + step);
      if (key === "arrowup") it.y = Math.max(0, it.y - step);
      if (key === "arrowdown") it.y = Math.min(currentPage.natH - 6, it.y + step);
      if (selectedRef.kind === "textBlock") { it.modified = true; it.coverOriginal = true; }
      if (selectedRef.kind === "pdfImage") it.modified = true;
      markChanged();
      renderAllItems();
      updateCoordsReadout();
      return;
    }

    const toolMap = {
      v: "select", t: "text", c: "region", d: "draw", h: "highlight",
      w: "whiteout", r: "rect", e: "ellipse", l: "arrow", i: "image"
    };
    if (!mod && toolMap[key]) {
      e.preventDefault();
      setTool(toolMap[key]);
    } else if (e.key === "+" || e.key === "=") {
      setZoom(zoomFactor + 0.15);
    } else if (e.key === "-") {
      setZoom(zoomFactor - 0.15);
    }
  });

  window.addEventListener("resize", () => {
    if (open) applyZoom();
  });

  window.SquirrelEditor = {
    openPage,
    closeEditor,
    forceClose,
    isOpen: () => open
  };
})();

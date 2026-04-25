(function () {
  const TARGET_KEY = "hv_sim_manual_review_target_v1";
  const TOKEN_STORAGE_KEY = "hv_sim_api_token";
  const API_BASE_CACHE_KEY = "hv_sim_working_api_base";

  const titleEl = document.getElementById("reviewTitle");
  const metaEl = document.getElementById("reviewMeta");
  const hintEl = document.getElementById("reviewHint");
  const previewEl = document.getElementById("reviewPreview");
  const directScoreInput = document.getElementById("directScoreInput");
  const feedbackInput = document.getElementById("reviewFeedbackInput");
  const openOriginalBtn = document.getElementById("openOriginalBtn");
  const saveReviewBtn = document.getElementById("saveReviewBtn");
  const exportReviewBtn = document.getElementById("exportReviewBtn");
  const clearAnnotationsBtn = document.getElementById("clearAnnotationsBtn");
  const markTotalValueEl = document.getElementById("markTotalValue");
  const directTotalValueEl = document.getElementById("directTotalValue");
  const finalTotalValueEl = document.getElementById("finalTotalValue");

  const MARK_LABELS = {
    browse: "",
    correct: "√",
    wrong: "×",
    half: "半",
    underline: "下划线",
    score: "",
  };

  let target = null;
  let preview = null;
  let annotations = [];
  let activeTool = { kind: "browse", scoreValue: 0 };
  let drawingLine = null;
  let dragging = null;
  let overlayEnabled = false;

  function countAnnotatedPages() {
    return new Set(
      annotations
        .map((item) => Math.max(1, Number(item?.page) || 1))
        .filter((pageNumber) => Number.isFinite(pageNumber)),
    ).size;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function readTarget() {
    try {
      return JSON.parse(localStorage.getItem(TARGET_KEY) || "null");
    } catch {
      return null;
    }
  }

  function getToken() {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  }

  function getApiCandidates() {
    const cached = String(localStorage.getItem(API_BASE_CACHE_KEY) || "").replace(/\/+$/, "");
    const values = [""];
    if (cached && !values.includes(cached)) values.push(cached);
    return values;
  }

  async function apiFetch(path, options = {}) {
    const token = getToken();
    const headers = { ...(options.headers || {}) };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";

    let lastError = null;
    for (const base of getApiCandidates()) {
      try {
        const response = await fetch(`${base}${path}`, { ...options, headers });
        const contentType = response.headers.get("content-type") || "";
        const payload = contentType.includes("application/json") ? await response.json() : await response.text();
        if (response.ok) {
          localStorage.setItem(API_BASE_CACHE_KEY, base);
          return payload;
        }
        throw new Error(payload?.detail || payload?.error || payload || "请求失败。");
      } catch (error) {
        lastError = error;
      }
    }
    throw new Error(lastError?.message || "无法连接后端服务。");
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function getAttachmentHref(attachment) {
    const value = String(attachment?.url || "").trim();
    if (!value) return "";
    if (/^https?:\/\//i.test(value)) return value;
    if (value.startsWith("/")) return value;
    return `./${encodeURI(value.replace(/^\.?\//, ""))}`;
  }

  function sanitizeDownloadPart(value, fallback) {
    const cleaned = String(value || "")
      .trim()
      .replace(/[\\/:*?"<>|]+/g, "-");
    return cleaned || fallback;
  }

  function buildReviewExportFilename(ext = "pdf") {
    const stageLabel = target?.type === "report" ? "课程报告" : "课程作业";
    const studentId = sanitizeDownloadPart(preview?.studentId || target?.studentId, "未填写学号");
    const studentName = sanitizeDownloadPart(preview?.studentName || target?.studentName, "未命名");
    return `${studentId}-${studentName}-${stageLabel}.${String(ext || "pdf").replace(/^\./, "")}`;
  }

  function parseContentDispositionFilename(headerValue) {
    const value = String(headerValue || "");
    const utf8Match = value.match(/filename\*=UTF-8''([^;]+)/i);
    if (utf8Match?.[1]) {
      try {
        return decodeURIComponent(utf8Match[1]);
      } catch {}
    }
    const plainMatch = value.match(/filename="?([^"]+)"?/i);
    return plainMatch?.[1] ? plainMatch[1] : "";
  }

  function normalizeAnnotation(item) {
    return {
      id: String(item?.id || `ann-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`),
      kind: String(item?.kind || "correct"),
      scoreValue: Number(item?.scoreValue) || 0,
      x: Number(item?.x) || 0,
      y: Number(item?.y) || 0,
      width: Number(item?.width) || 0,
      height: Number(item?.height) || 0,
      page: Math.max(1, Number(item?.page) || 1),
      createdAt: item?.createdAt || new Date().toISOString(),
    };
  }

  function calculateMarkTotal() {
    return annotations.reduce((sum, item) => sum + (item.kind === "score" ? Number(item.scoreValue) || 0 : 0), 0);
  }

  function getDirectScoreValue() {
    const raw = String(directScoreInput?.value || "").trim();
    if (!raw) return null;
    const value = Number(raw);
    if (!Number.isFinite(value)) return null;
    return Math.max(0, Math.min(100, value));
  }

  function getFinalScoreValue() {
    const direct = getDirectScoreValue();
    return direct != null ? direct : Math.max(0, Math.min(100, calculateMarkTotal()));
  }

  function renderScoreSummary() {
    const markTotal = calculateMarkTotal();
    const direct = getDirectScoreValue();
    const finalScore = getFinalScoreValue();
    if (markTotalValueEl) markTotalValueEl.textContent = `${markTotal} 分`;
    if (directTotalValueEl) directTotalValueEl.textContent = direct == null ? "未填写" : `${direct} 分`;
    if (finalTotalValueEl) finalTotalValueEl.textContent = `${finalScore} 分`;
    if (directScoreInput) {
      directScoreInput.placeholder = markTotal ? `留空则按分项累计 ${markTotal} 分` : "留空则按分项累计";
    }
  }

  function annotationLabel(item) {
    if (item.kind === "score") return `${item.scoreValue}分`;
    return MARK_LABELS[item.kind] || item.kind;
  }

  function getPageOverlayElements() {
    return [...previewEl.querySelectorAll(".review-page__overlay")];
  }

  function setOverlayMode() {
    const browseMode = activeTool.kind === "browse" || !overlayEnabled;
    getPageOverlayElements().forEach((overlay) => {
      overlay.style.pointerEvents = browseMode ? "none" : "auto";
      overlay.style.cursor = browseMode ? "default" : activeTool.kind === "underline" ? "crosshair" : "pointer";
    });
  }

  function setActiveButtons() {
    document.querySelectorAll("[data-mark], [data-score-mark]").forEach((button) => {
      const active =
        (button.dataset.mark === "browse" && activeTool.kind === "browse") ||
        (button.dataset.mark && button.dataset.mark === activeTool.kind && activeTool.kind !== "browse" && activeTool.kind !== "score") ||
        (button.dataset.scoreMark && activeTool.kind === "score" && Number(button.dataset.scoreMark) === activeTool.scoreValue);
      button.classList.toggle("is-active", Boolean(active));
      if (!overlayEnabled && button.dataset.mark && button.dataset.mark !== "browse") {
        button.disabled = true;
      } else if (!overlayEnabled && button.dataset.scoreMark) {
        button.disabled = true;
      } else {
        button.disabled = false;
      }
    });
    setOverlayMode();
  }

  function renderAnnotations() {
    getPageOverlayElements().forEach((overlay) => {
      const pageNumber = Number(overlay.dataset.page || 1);
      overlay.innerHTML = annotations
        .filter((item) => Math.max(1, Number(item.page) || 1) === pageNumber)
        .map((item) => {
          if (item.kind === "underline") {
            return `
              <div class="review-line" data-id="${escapeHtml(item.id)}" style="left:${item.x}%;top:${item.y}%;width:${Math.max(0.5, item.width)}%;height:${Math.max(0.35, item.height || 0.4)}%;">
                <span class="review-line__handle review-line__handle--start" data-line-handle="start" data-id="${escapeHtml(item.id)}"></span>
                <span class="review-line__handle review-line__handle--end" data-line-handle="end" data-id="${escapeHtml(item.id)}"></span>
              </div>
            `;
          }
          return `
            <div class="review-mark" data-id="${escapeHtml(item.id)}" style="left:${item.x}%;top:${item.y}%;">
              ${escapeHtml(annotationLabel(item))}
            </div>
          `;
        })
        .join("");
    });
    renderScoreSummary();
  }

  function getOverlayFromEvent(event) {
    return event.target.closest(".review-page__overlay");
  }

  function getPointInOverlay(event, overlay) {
    const rect = overlay.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 100;
    const y = ((event.clientY - rect.top) / rect.height) * 100;
    return {
      x: Number(Math.max(0, Math.min(100, x)).toFixed(2)),
      y: Number(Math.max(0, Math.min(100, y)).toFixed(2)),
    };
  }

  function startUnderline(event, overlay) {
    const start = getPointInOverlay(event, overlay);
    const item = normalizeAnnotation({
      kind: "underline",
      x: start.x,
      y: start.y,
      width: 0.4,
      height: 0.45,
      page: Number(overlay.dataset.page || 1),
    });
    annotations.push(item);
    drawingLine = { id: item.id, startX: start.x, startY: start.y, overlay };
    renderAnnotations();
  }

  function updateUnderline(event) {
    if (!drawingLine) return;
    const point = getPointInOverlay(event, drawingLine.overlay);
    const item = annotations.find((entry) => entry.id === drawingLine.id);
    if (!item) return;
    item.x = Math.min(drawingLine.startX, point.x);
    item.y = Math.min(drawingLine.startY, point.y);
    item.width = Math.max(0.5, Math.abs(point.x - drawingLine.startX));
    item.height = Math.max(0.35, Math.abs(point.y - drawingLine.startY) || 0.4);
    renderAnnotations();
  }

  function finishUnderline() {
    drawingLine = null;
  }

  function startDraggingAnnotation(event, overlay) {
    const lineHandle = event.target.closest("[data-line-handle]");
    if (lineHandle) {
      const item = annotations.find((entry) => entry.id === lineHandle.dataset.id);
      if (!item) return;
      dragging = {
        mode: lineHandle.dataset.lineHandle,
        id: item.id,
        overlay,
        start: getPointInOverlay(event, overlay),
        snapshot: { ...item },
      };
      return;
    }
    const mark = event.target.closest("[data-id]");
    if (!mark) return;
    const item = annotations.find((entry) => entry.id === mark.dataset.id);
    if (!item) return;
    dragging = {
      mode: item.kind === "underline" ? "move-line" : "move-mark",
      id: item.id,
      overlay,
      start: getPointInOverlay(event, overlay),
      snapshot: { ...item },
    };
  }

  function moveDraggingAnnotation(event) {
    if (!dragging) return;
    const point = getPointInOverlay(event, dragging.overlay);
    const item = annotations.find((entry) => entry.id === dragging.id);
    if (!item) return;

    if (dragging.mode === "move-mark") {
      item.x = Math.max(0, Math.min(100, dragging.snapshot.x + (point.x - dragging.start.x)));
      item.y = Math.max(0, Math.min(100, dragging.snapshot.y + (point.y - dragging.start.y)));
    } else if (dragging.mode === "move-line") {
      item.x = Math.max(0, Math.min(100 - dragging.snapshot.width, dragging.snapshot.x + (point.x - dragging.start.x)));
      item.y = Math.max(0, Math.min(100 - dragging.snapshot.height, dragging.snapshot.y + (point.y - dragging.start.y)));
    } else if (dragging.mode === "start") {
      const right = dragging.snapshot.x + dragging.snapshot.width;
      item.x = Math.max(0, Math.min(right - 0.5, point.x));
      item.width = Math.max(0.5, right - item.x);
    } else if (dragging.mode === "end") {
      item.width = Math.max(0.5, point.x - dragging.snapshot.x);
    }
    renderAnnotations();
  }

  function stopDraggingAnnotation() {
    dragging = null;
  }

  function renderTextPreview(text) {
    overlayEnabled = true;
    previewEl.innerHTML = `
      <div class="review-page" data-page="1">
        <div class="review-page__text">${escapeHtml(text || "当前没有可供预览的正文内容。").replace(/\n/g, "<br>")}</div>
        <div class="review-page__overlay" data-page="1"></div>
      </div>
    `;
    renderAnnotations();
    setOverlayMode();
  }

  function renderEmbeddedPreview(attachment, frameType = "pdf", options = {}) {
    overlayEnabled = Boolean(options.allowOverlay);
    const href = getAttachmentHref(attachment);
    const suffix = frameType === "pdf" ? "#zoom=page-width&view=FitH" : "";
    const frameClass = frameType === "html" ? "review-preview__frame review-preview__frame--html" : "review-preview__frame";
    const overlayMarkup = overlayEnabled ? `<div class="review-page__overlay" data-page="1"></div>` : "";
    const noticeMarkup = options.notice
      ? `<div class="review-preview__notice">${escapeHtml(options.notice)}</div>`
      : "";
    previewEl.innerHTML = `
      <div class="review-page review-page--embed" data-page="1">
        <iframe class="${frameClass}" src="${href}${suffix}" allow="fullscreen"></iframe>
        ${overlayMarkup}
      </div>
      ${noticeMarkup}
    `;
    renderAnnotations();
    setOverlayMode();
  }

  function renderPdfPages(pages) {
    overlayEnabled = true;
    previewEl.innerHTML = (pages || [])
      .map(
        (page) => `
          <div class="review-page review-page--pdf" data-page="${page.page}">
            <img class="review-page__image" src="${page.src}" alt="PDF 第 ${page.page} 页">
            <div class="review-page__overlay" data-page="${page.page}"></div>
          </div>
        `,
      )
      .join("");
    renderAnnotations();
    setOverlayMode();
  }

  async function renderPreview() {
    const attachment = preview?.primaryAttachment || null;
    const ext = String(preview?.attachmentExt || "").toLowerCase();
    if (!attachment?.url) {
      renderTextPreview(preview?.previewText || preview?.textContent || "当前没有可供预览的附件。");
      hintEl.textContent = "";
      openOriginalBtn.disabled = true;
      return;
    }

    openOriginalBtn.disabled = false;
    if (ext === ".pdf") {
      try {
        const payload = await apiFetch(`/api/submissions/${target.type}/${encodeURIComponent(target.id)}/preview-pages`);
        if (Array.isArray(payload?.pages) && payload.pages.length) {
          renderPdfPages(payload.pages);
          hintEl.textContent = "当前为逐页 PDF 预览，可直接在页面上进行批注与评分。";
          return;
        }
      } catch (error) {
        renderEmbeddedPreview(attachment, "pdf", {
          allowOverlay: false,
          notice: "当前环境未启用逐页 PDF 预览。为避免多页批注错位，已临时关闭对号、半对、划线和分数定位批注；你仍可填写总分和评语。",
        });
        hintEl.textContent = `当前使用浏览器原始 PDF 预览：${error.message || "预览页生成失败。"} 多页 PDF 的精确批注需要后端逐页预览能力；未启用时，位置批注会全部落到第 1 页，因此本页已自动禁用该能力。`;
        return;
      }
      renderEmbeddedPreview(attachment, "pdf", {
        allowOverlay: false,
        notice: "当前 PDF 未能切换到逐页预览。为避免批注错位，位置批注已关闭；请先确认服务器端 PDF 逐页预览是否可用。",
      });
      hintEl.textContent = "当前使用浏览器原始 PDF 预览。由于这类预览无法稳定识别多页坐标，已禁用位置批注。";
      return;
    }

    if (ext === ".html" || ext === ".htm") {
      renderEmbeddedPreview(attachment, "html");
      hintEl.textContent = "当前提交为 HTML 文件，可直接在页面中运行查看。";
      return;
    }

    renderTextPreview(preview?.previewText || preview?.textContent || "当前没有可供预览的正文内容。");
    hintEl.textContent = "";
  }

  function bindToolbar() {
    document.querySelectorAll("[data-mark]").forEach((button) => {
      button.addEventListener("click", () => {
        activeTool = { kind: button.dataset.mark || "browse", scoreValue: 0 };
        setActiveButtons();
      });
    });

    document.querySelectorAll("[data-score-mark]").forEach((button) => {
      button.addEventListener("click", () => {
        activeTool = { kind: "score", scoreValue: Number(button.dataset.scoreMark) || 0 };
        setActiveButtons();
      });
    });

    clearAnnotationsBtn?.addEventListener("click", () => {
      if (!window.confirm("确定清空当前批注吗？")) return;
      annotations = [];
      renderAnnotations();
    });

    openOriginalBtn?.addEventListener("click", () => {
      const attachment = preview?.primaryAttachment;
      if (!attachment?.url) return;
      window.open(getAttachmentHref(attachment), "_blank", "noopener");
    });

    directScoreInput?.addEventListener("input", renderScoreSummary);
  }

  function bindOverlay() {
    previewEl.addEventListener("mousedown", (event) => {
      if (!overlayEnabled) return;
      const overlay = getOverlayFromEvent(event);
      if (!overlay || event.button !== 0 || activeTool.kind === "browse") return;
      event.preventDefault();

      const targetMark = event.target.closest("[data-id]");
      if (targetMark) {
        startDraggingAnnotation(event, overlay);
        return;
      }

      if (activeTool.kind === "underline") {
        startUnderline(event, overlay);
        return;
      }

      const point = getPointInOverlay(event, overlay);
      annotations.push(
        normalizeAnnotation({
          kind: activeTool.kind === "score" ? "score" : activeTool.kind,
          scoreValue: activeTool.scoreValue,
          x: point.x,
          y: point.y,
          page: Number(overlay.dataset.page || 1),
        }),
      );
      renderAnnotations();
    });

    previewEl.addEventListener("mousemove", (event) => {
      if (!overlayEnabled) return;
      if (drawingLine) {
        updateUnderline(event);
        return;
      }
      if (dragging) moveDraggingAnnotation(event);
    });

    window.addEventListener("mouseup", () => {
      finishUnderline();
      stopDraggingAnnotation();
    });
  }

  function drawCheck(page, x, y, size, color) {
    page.drawLine({ start: { x: x - size * 0.35, y: y - size * 0.02 }, end: { x: x - size * 0.08, y: y - size * 0.34 }, thickness: 2.2, color });
    page.drawLine({ start: { x: x - size * 0.08, y: y - size * 0.34 }, end: { x: x + size * 0.42, y: y + size * 0.26 }, thickness: 2.2, color });
  }

  function drawCross(page, x, y, size, color) {
    page.drawLine({ start: { x: x - size * 0.32, y: y - size * 0.32 }, end: { x: x + size * 0.32, y: y + size * 0.32 }, thickness: 2.1, color });
    page.drawLine({ start: { x: x - size * 0.32, y: y + size * 0.32 }, end: { x: x + size * 0.32, y: y - size * 0.32 }, thickness: 2.1, color });
  }

  function drawHalf(page, x, y, size, color) {
    drawCheck(page, x, y, size, color);
    page.drawLine({ start: { x: x - size * 0.34, y: y + size * 0.34 }, end: { x: x + size * 0.34, y: y + size * 0.34 }, thickness: 1.9, color });
  }

  async function exportAnnotatedPdfInBrowser() {
    if (!window.PDFLib) {
      throw new Error("当前页面未成功加载 PDF 导出组件，请刷新后重试。");
    }
    const attachment = preview?.primaryAttachment;
    if (!attachment?.url) throw new Error("当前没有可导出的 PDF 附件。");

    const response = await fetch(getAttachmentHref(attachment));
    if (!response.ok) throw new Error("无法读取原始 PDF 文件。");
    const bytes = await response.arrayBuffer();
    const pdfDoc = await window.PDFLib.PDFDocument.load(bytes);
    const pages = pdfDoc.getPages();
    const font = await pdfDoc.embedFont(window.PDFLib.StandardFonts.Helvetica);
    const colors = {
      orange: window.PDFLib.rgb(0.85, 0.45, 0.05),
      red: window.PDFLib.rgb(0.88, 0.17, 0.17),
      blue: window.PDFLib.rgb(0.12, 0.36, 0.82),
      white: window.PDFLib.rgb(1, 1, 1),
    };

    annotations.forEach((item) => {
      const page = pages[Math.max(0, (item.page || 1) - 1)];
      if (!page) return;
      const width = page.getWidth();
      const height = page.getHeight();
      const x = (item.x / 100) * width;
      const y = height - (item.y / 100) * height;

      if (item.kind === "underline") {
        const endX = ((item.x + item.width) / 100) * width;
        page.drawLine({
          start: { x, y: y - 2 },
          end: { x: endX, y: y - 2 },
          thickness: 2.4,
          color: colors.red,
        });
        page.drawCircle({ x, y: y - 2, size: 3.4, color: colors.red });
        page.drawCircle({ x: endX, y: y - 2, size: 3.4, color: colors.red });
        return;
      }

      if (item.kind === "score") {
        page.drawCircle({
          x,
          y,
          size: 16,
          color: colors.white,
          borderColor: colors.orange,
          borderWidth: 1.6,
          opacity: 0.96,
        });
        page.drawText(String(item.scoreValue || 0), {
          x: x - 7,
          y: y - 4,
          size: 12,
          font,
          color: colors.orange,
        });
        return;
      }

      if (item.kind === "correct") drawCheck(page, x, y, 22, colors.orange);
      if (item.kind === "wrong") drawCross(page, x, y, 18, colors.red);
      if (item.kind === "half") drawHalf(page, x, y, 18, colors.blue);
    });

    const firstPage = pages[0];
    if (firstPage) {
      firstPage.drawRectangle({
        x: firstPage.getWidth() - 132,
        y: firstPage.getHeight() - 38,
        width: 108,
        height: 24,
        color: colors.white,
        borderColor: colors.blue,
        borderWidth: 1,
      });
      firstPage.drawText(`Total ${getFinalScoreValue()}`, {
        x: firstPage.getWidth() - 118,
        y: firstPage.getHeight() - 30,
        size: 10,
        font,
        color: colors.blue,
      });
    }

    const annotatedPageCount = countAnnotatedPages();
    if (annotatedPageCount > 1 && firstPage) {
      firstPage.drawText(`Marks on ${annotatedPageCount} pages`, {
        x: firstPage.getWidth() - 118,
        y: firstPage.getHeight() - 44,
        size: 8,
        font,
        color: colors.blue,
      });
    }

    const outBytes = await pdfDoc.save();
    triggerDownload(new Blob([outBytes], { type: "application/pdf" }), buildReviewExportFilename("pdf"));
  }

  async function exportReviewDocument() {
    const ext = String(preview?.attachmentExt || "").toLowerCase();
    if (ext === ".pdf") {
      await exportAnnotatedPdfInBrowser();
      return;
    }
    const response = await fetch(`${getApiCandidates()[0]}/api/submissions/${target.type}/${encodeURIComponent(target.id)}/export`, {
      headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
    });
    if (!response.ok) {
      const text = await response.text();
      throw new Error(text || "导出失败。");
    }
    const blob = await response.blob();
    const isHtml = /html/i.test(response.headers.get("content-type") || blob.type || "");
    const filename = parseContentDispositionFilename(response.headers.get("content-disposition")) || buildReviewExportFilename(isHtml ? "html" : "pdf");
    triggerDownload(blob, filename);
  }

  async function init() {
    target = readTarget();
    if (!target?.id || !target?.type) {
      titleEl.textContent = "未找到批阅目标";
      metaEl.textContent = "请从批阅管理页面重新打开。";
      openOriginalBtn.disabled = true;
      saveReviewBtn.disabled = true;
      exportReviewBtn.disabled = true;
      return;
    }

    try {
      preview = await apiFetch(`/api/submissions/${target.type}/${encodeURIComponent(target.id)}/preview`);
    } catch (error) {
      titleEl.textContent = "加载失败";
      metaEl.textContent = error.message || "无法连接后端服务。";
      hintEl.textContent = "请先确认当前页面与后端接口位于同一站点，或浏览器缓存中的旧接口地址已被刷新。";
      openOriginalBtn.disabled = true;
      saveReviewBtn.disabled = true;
      exportReviewBtn.disabled = true;
      return;
    }

    annotations = Array.isArray(preview.review?.annotations) ? preview.review.annotations.map(normalizeAnnotation) : [];
    directScoreInput.value = preview.review?.directScore ?? "";
    feedbackInput.value = preview.score?.feedback || "";
    titleEl.textContent = `${target.type === "report" ? "课程报告" : "课程作业"}：${preview.projectTitle || "未命名"}`;
    metaEl.textContent = `${preview.studentName || "未命名"} / ${preview.studentId || "未填学号"} / ${preview.className || "未填班级"}`;

    try {
      await renderPreview();
    } catch (error) {
      titleEl.textContent = "加载失败";
      metaEl.textContent = error.message || "无法显示 PDF。";
      hintEl.textContent = "请确认学生提交的附件可访问，或点击“打开原文”直接查看。";
      return;
    }

    bindToolbar();
    bindOverlay();
    setActiveButtons();
    renderScoreSummary();

    saveReviewBtn.addEventListener("click", async () => {
      try {
        await apiFetch(`/api/submissions/${target.type}/${encodeURIComponent(target.id)}/manual-score`, {
          method: "POST",
          body: JSON.stringify({
            annotations,
            directScore: getDirectScoreValue(),
            feedback: feedbackInput.value.trim(),
          }),
        });
        alert(`批阅结果已保存。当前总分：${getFinalScoreValue()} 分。`);
      } catch (error) {
        alert(error.message || "保存失败。");
      }
    });

    exportReviewBtn.addEventListener("click", async () => {
      try {
        await exportReviewDocument();
      } catch (error) {
        alert(error.message || "导出失败。");
      }
    });
  }

  init();
})();

function isAccountApproved(user = getCurrentUser()) {
  return Boolean(user && user.approved !== false);
}

const approvalPageBtn = document.getElementById("approvalPageBtn");
const analyticsPageBtn = document.getElementById("analyticsPageBtn");
const reviewPageBtn = document.getElementById("reviewPageBtn");
const approvalModal = document.getElementById("approvalModal");
const analyticsModal = document.getElementById("analyticsModal");
const reviewModal = document.getElementById("reviewModal");
const approvalPageContent = document.getElementById("approvalPageContent");
const analyticsPageContent = document.getElementById("analyticsPageContent");
const reviewPageContent = document.getElementById("reviewPageContent");

function getPendingUsers() {
  return Array.isArray(state.pendingUsers) ? state.pendingUsers : [];
}

function approvedOnlyMessage() {
  return "请先登录并通过审核；审核前只能浏览知识图谱，暂不能查看课程资源、测试、虚拟仿真、提交心得或使用 AI 答疑。";
}

function isPrivilegedUser(user = getCurrentUser()) {
  return Boolean(user && (user.role === "admin" || user.role === "teacher"));
}

function roleLabel(role) {
  if (role === "admin") return "管理员";
  if (role === "teacher") return "教师";
  return "学生";
}

function normalizeAIChatMode(mode) {
  return String(mode || "").toLowerCase() === "fast" ? "fast" : "standard";
}

function createReasoningSimulator(steps, onUpdate, intervalMs = 900) {
  const queue = Array.isArray(steps) ? steps.filter(Boolean) : [];
  if (!queue.length) {
    return { finish() {}, fail() {} };
  }
  let index = 0;
  onUpdate(queue.slice(0, 1).join("\n"));
  const timer = window.setInterval(() => {
    index += 1;
    if (index >= queue.length) {
      window.clearInterval(timer);
      onUpdate(queue.join("\n"));
      return;
    }
    onUpdate(queue.slice(0, index + 1).join("\n"));
  }, intervalMs);
  return {
    finish(extraLine = "") {
      window.clearInterval(timer);
      const lines = extraLine ? [...queue, extraLine] : queue;
      onUpdate(lines.join("\n"));
    },
    fail(extraLine = "生成中断，请稍后重试。") {
      window.clearInterval(timer);
      onUpdate([...queue, extraLine].join("\n"));
    },
  };
}

function getDefaultAIChatMode(user = getCurrentUser()) {
  return user?.role === "student" ? "fast" : "standard";
}

function setAIChatMode(mode, options = {}) {
  state.aiChatMode = normalizeAIChatMode(mode || getDefaultAIChatMode());
  if (aiModeSelect) aiModeSelect.value = state.aiChatMode;
  if (aiModeHint) {
    aiModeHint.textContent =
      state.aiChatMode === "fast"
        ? "极速模式：压缩上下文与回答长度，更快开始返回文本；适合课堂即时答疑。"
        : "标准模式：保留更多历史对话与知识点背景，回答更完整。";
  }
  if (!options.skipRender) {
    renderAIChat();
  }
}

function getAIChatMode() {
  return normalizeAIChatMode(state.aiChatMode || getDefaultAIChatMode());
}

function cleanRequestError(error, fallback = "操作失败。", path = "") {
  const message = String(error?.message || error || fallback);
  if (path.includes("/api/ai/") && /AI\s*(接口调用|对话)失败|上游 AI|豆包|火山方舟|推理接入点/i.test(message)) {
    return message || fallback;
  }
  if (/<html[\s\S]*404 Not Found[\s\S]*nginx[\s\S]*<\/html>/i.test(message) || /<title>404 Not Found<\/title>/i.test(message)) {
    return getApiProxyErrorMessage(path);
  }
  return message || fallback;
}

const API_BASE_CACHE_KEY = "hv_sim_working_api_base";

function getApiProxyErrorMessage(path = "", triedBases = []) {
  const label = path.includes("/api/ai/") ? "AI 助教接口" : path.includes("/api/auth/") ? "登录/注册接口" : "后端接口";
  const triedText = triedBases.length
    ? ` 浏览器已尝试：${triedBases.map((item) => item || "当前站点 /api").join("、")}。`
    : "";
  return `${label}没有连接到 Node 后端服务。请确认 Node 服务已启动；如果通过 Nginx 部署，请把 /api/ 反向代理到 Node 服务地址。${triedText}服务器上线后，学生端应使用服务器域名或公网 IP，不要使用 127.0.0.1。`;
}

function forceAuthTab(tab) {
  state.authTab = tab;
  authTabLogin.classList.toggle("is-active", tab === "login");
  authTabRegister.classList.toggle("is-active", tab === "register");
  loginForm.hidden = tab !== "login";
  registerForm.hidden = tab !== "register";
  setMessage(authMessage, "");
}

function updateRegisterClassUI() {
  const role = registerRole?.value || "student";
  const classSelect = document.getElementById("registerClassSelect");
  const classOther = document.getElementById("registerClassOther");
  if (!classSelect || !classOther) return;
  const isStudent = role === "student";
  classSelect.closest(".field")?.toggleAttribute("hidden", !isStudent);
  classOther.hidden = !isStudent || classSelect.value !== "其他";
  classOther.required = isStudent && classSelect.value === "其他";
  if (!classOther.required) classOther.value = "";
}

function getRegisterClassValue(formData = new FormData(registerForm)) {
  const directValue = String(formData.get("class_name") || formData.get("className") || "").trim();
  if (directValue) return directValue;
  const selectedValue = String(formData.get("classNameSelect") || "").trim();
  const otherValue = String(formData.get("classNameOther") || "").trim();
  if (!selectedValue) return "";
  return selectedValue === "其他" ? otherValue : selectedValue;
}

function getApiBaseCandidates() {
  const configuredBase = window.HV_SIM_API_BASE || "";
  const cachedBase = localStorage.getItem(API_BASE_CACHE_KEY) || "";
  const candidates = [];
  candidates.push("");
  if (configuredBase) candidates.push(configuredBase.replace(/\/+$/, ""));
  if (cachedBase) candidates.push(cachedBase.replace(/\/+$/, ""));

  if (window.location.protocol.startsWith("http")) {
    if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
      const fallbackUrl = new URL(window.location.href);
      fallbackUrl.port = "8080";
      candidates.push(fallbackUrl.origin);
      candidates.push("http://127.0.0.1:8080");
      candidates.push("http://localhost:8080");
    }
  } else {
    candidates.push("http://127.0.0.1:8080");
    candidates.push("http://localhost:8080");
  }

  return [...new Set(candidates)];
}

function isNginx404Html(payload) {
  return typeof payload === "string" && /<title>404 Not Found<\/title>|<center><h1>404 Not Found<\/h1><\/center>|nginx/i.test(payload);
}

async function apiFetch(path, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  const token = getSession();
  if (token) headers.Authorization = `Bearer ${token}`;
  const isFormBody = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (options.body && !headers["Content-Type"] && !isFormBody) {
    headers["Content-Type"] = "application/json";
  }

  let lastNginx404 = false;
  let lastError = null;
  const triedBases = [];

  for (const base of getApiBaseCandidates()) {
    const url = `${base}${path}`;
    triedBases.push(base);
    let response;
    try {
      response = await fetch(url, Object.assign({}, options, { headers }));
    } catch (error) {
      lastError = error;
      continue;
    }

    const contentType = response.headers.get("content-type") || "";
    let payload = null;

    if (contentType.includes("application/json")) {
      payload = await response.json();
    } else if (contentType.includes("text/csv")) {
      payload = await response.blob();
    } else if (contentType.includes("text/") || contentType.includes("html")) {
      payload = await response.text();
    } else {
      payload = await response.blob();
    }

    if (response.ok) {
      localStorage.setItem(API_BASE_CACHE_KEY, base);
      return payload;
    }

    if (isNginx404Html(payload)) {
      lastNginx404 = true;
      continue;
    }

    lastError = new Error(
      (payload && typeof payload === "object" && (payload.detail || payload.error)) ||
      (typeof payload === "string" ? payload : `请求失败（${response.status}）`),
    );
    continue;
  }

  if (lastNginx404) {
    localStorage.removeItem(API_BASE_CACHE_KEY);
    throw new Error(getApiProxyErrorMessage(path, triedBases));
  }
  localStorage.removeItem(API_BASE_CACHE_KEY);
  throw new Error(
    `${lastError?.message || "无法连接后端服务，请确认 Node 服务已启动。"} 浏览器已尝试：${triedBases.map((item) => item || "当前站点 /api").join("、")}。`,
  );
}

function parseSseFrame(frame) {
  let eventName = "message";
  const dataLines = [];
  for (const rawLine of String(frame || "").split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (line.startsWith("event:")) eventName = line.slice(6).trim() || "message";
    if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
  }
  if (!dataLines.length) return null;
  try {
    return { eventName, data: JSON.parse(dataLines.join("\n")) };
  } catch {
    return { eventName, data: { content: dataLines.join("\n") } };
  }
}

async function apiStream(path, options = {}, onEvent = () => {}) {
  const headers = Object.assign({}, options.headers || {});
  const token = getSession();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  let lastNginx404 = false;
  let lastError = null;
  const triedBases = [];

  for (const base of getApiBaseCandidates()) {
    const url = `${base}${path}`;
    triedBases.push(base);
    let response;
    try {
      response = await fetch(url, Object.assign({}, options, { headers }));
    } catch (error) {
      lastError = error;
      continue;
    }

    if (!response.ok) {
      const text = await response.text();
      if (isNginx404Html(text)) {
        lastNginx404 = true;
        continue;
      }
      try {
        const payload = JSON.parse(text);
        lastError = new Error(payload.detail || payload.error || `请求失败（${response.status}）`);
      } catch (error) {
        if (error instanceof SyntaxError) {
          lastError = new Error(text || `请求失败（${response.status}）`);
        } else {
          lastError = error;
        }
      }
      continue;
    }

    if (!response.body?.getReader) {
      throw new Error("当前浏览器不支持流式读取，请升级浏览器或使用普通 AI 对话接口。");
    }

    localStorage.setItem(API_BASE_CACHE_KEY, base);
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let streamError = null;

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() || "";
      for (const frame of frames) {
        const parsed = parseSseFrame(frame);
        if (!parsed) continue;
        if (parsed.eventName === "error") {
          streamError = new Error(parsed.data.detail || parsed.data.error || "AI 流式输出失败。");
          break;
        }
        onEvent(parsed.eventName, parsed.data);
      }
      if (streamError) {
        try {
          await reader.cancel();
        } catch (error) {}
        throw streamError;
      }
    }

    const tail = decoder.decode();
    if (tail) buffer += tail;
    if (buffer.trim()) {
      const parsed = parseSseFrame(buffer);
      if (parsed?.eventName === "error") {
        throw new Error(parsed.data.detail || parsed.data.error || "AI 流式输出失败。");
      }
      if (parsed) onEvent(parsed.eventName, parsed.data);
    }
    return;
  }

  if (lastNginx404) {
    localStorage.removeItem(API_BASE_CACHE_KEY);
    throw new Error(getApiProxyErrorMessage(path, triedBases));
  }
  localStorage.removeItem(API_BASE_CACHE_KEY);
  throw new Error(
    `${lastError?.message || "无法连接后端服务，请确认 Node 服务已启动。"} 浏览器已尝试：${triedBases.map((item) => item || "当前站点 /api").join("、")}。`,
  );
}

async function streamJsonSse(path, options = {}, onChunk = () => {}) {
  await apiStream(path, options, (eventName, data) => {
    onChunk({ eventName, data });
  });
}

function getStreamChunkText(data) {
  if (data == null) return "";
  if (typeof data === "string") return data;
  return String(data.text || data.content || data.reply || data.message || "");
}

async function refreshServerState() {
  try {
    const payload = await apiFetch("/api/bootstrap");
    state.currentUser = payload.user || null;
    state.reflections = Array.isArray(payload.reflections) ? payload.reflections : [];
    state.launches = Array.isArray(payload.launches) ? payload.launches : [];
    state.quizAttempts = Array.isArray(payload.quizAttempts) ? payload.quizAttempts : [];
    state.aiUsage = Array.isArray(payload.aiUsage) ? payload.aiUsage : [];
    state.pendingUsers = Array.isArray(payload.pendingUsers) ? payload.pendingUsers : [];
    state.aiConfig = payload.aiConfig || { configured: false, baseUrl: "", model: "", canEdit: false };
  } catch (error) {
    clearSession();
    state.currentUser = null;
    state.reflections = [];
    state.launches = [];
    state.quizAttempts = [];
    state.aiUsage = [];
    state.pendingUsers = [];
    state.aiConfig = { configured: false, baseUrl: "", model: "", canEdit: false };
  }
}

function getQuizAttempts() {
  return Array.isArray(state.quizAttempts) ? state.quizAttempts : [];
}

function getAIUsage() {
  return Array.isArray(state.aiUsage) ? state.aiUsage : [];
}

function getNodeQuizAttempts(nodeId) {
  return getQuizAttempts().filter((item) => item.nodeId === nodeId);
}

function getPersonalQuizAttempt(nodeId, quizUrl, user = getCurrentUser()) {
  if (!user) return null;
  return latestQuizAttempts(getQuizAttempts()).find((item) => item.userId === user.id && item.nodeId === nodeId && item.quizUrl === quizUrl) || null;
}

function cssEscape(value) {
  if (window.CSS?.escape) return CSS.escape(String(value));
  return String(value).replace(/["\\]/g, "\\$&");
}

function renderUserState() {
  const user = getCurrentUser();
  const isLoggedIn = Boolean(user);
  loginBtn.hidden = isLoggedIn;
  registerBtn.hidden = isLoggedIn;
  logoutBtn.hidden = !isLoggedIn;
  const canUseTeacherPages = Boolean(user && isPrivilegedUser(user) && isAccountApproved(user));
  if (approvalPageBtn) approvalPageBtn.hidden = !canUseTeacherPages;
  if (analyticsPageBtn) analyticsPageBtn.hidden = !canUseTeacherPages;
  if (reviewPageBtn) reviewPageBtn.hidden = !canUseTeacherPages;

  if (!user) {
    userStatus.textContent = "";
    userStatus.hidden = true;
    if (teacherPanelCard) teacherPanelCard.hidden = true;
    return;
  }

  userStatus.hidden = false;

  if (!isAccountApproved(user)) {
    userStatus.textContent = `当前账号：${roleLabel(user.role)} ${user.name}，状态：待审核。审核前只能浏览知识图谱和资料。`;
    if (teacherPanelCard) teacherPanelCard.hidden = true;
    return;
  }

  if (isPrivilegedUser(user)) {
    const pendingCount = getPendingUsers().length;
    userStatus.textContent = `当前身份：${roleLabel(user.role)} ${user.name}（用户名：${user.username}）。可审核账号、配置 AI、查看心得、评分并导出成绩。${pendingCount ? `当前有 ${pendingCount} 个账号待审核。` : ""}`;
  } else {
    userStatus.textContent = `当前身份：学生 ${user.name}（${user.className || "未填写班级"} / ${user.studentId || "未填写学号"}）。账号已通过审核，可开展实验并提交心得。`;
  }
}

function renderAIConfig() {
  const config = getAIConfig();
  const user = getCurrentUser();
  const canEdit = Boolean(user && isPrivilegedUser(user) && isAccountApproved(user) && config.canEdit);
  const canChat = Boolean(user && isAccountApproved(user));
  const settingsPanel = document.querySelector(".ai-settings");
  const aiGrid = document.querySelector(".ai-grid");

  aiBaseUrlInput.value = config.baseUrl || "";
  aiModelInput.value = config.model || "";
  aiApiKeyInput.value = "";
  aiBaseUrlInput.readOnly = !canEdit;
  aiModelInput.readOnly = !canEdit;
  aiApiKeyInput.readOnly = !canEdit;
  saveAiConfigBtn.hidden = !canEdit;
  sendAiQuestionBtn.disabled = !canChat;
  injectNodePromptBtn.disabled = !canChat;
  if (resetAiChatBtn) resetAiChatBtn.disabled = !canChat;
  if (aiModeSelect) aiModeSelect.disabled = !canChat;
  aiQuestionInput.disabled = !canChat;
  if (settingsPanel) settingsPanel.hidden = !canEdit;
  if (aiGrid) aiGrid.classList.toggle("ai-grid--chat-only", !canEdit);
  if (!state.aiChatMode) {
    setAIChatMode(getDefaultAIChatMode(user), { skipRender: true });
  } else {
    setAIChatMode(state.aiChatMode, { skipRender: true });
  }

  aiConfigHint.textContent = canEdit
    ? "该设置保存在后端服务中，建议由管理员统一维护；已审核教师也可配置。当前后端按通用 OpenAI Chat Completions 方式调用，可适配豆包、通义千问、GLM、Kimi 及提供兼容接口的讯飞模型；填写基础地址或完整 chat/completions 地址均可。学生审核通过后可直接使用，无需输入 API Key。"
    : !user
      ? "请先登录。未登录状态只可浏览知识图谱和资料。"
      : !isAccountApproved(user)
        ? "账号尚未通过审核，当前只可浏览，暂不能使用 AI 答疑。"
        : config.configured
          ? "当前 AI 已由教师端完成配置，可直接使用。"
          : "当前尚未完成教师端 AI 配置，暂时无法使用在线答疑。";
}

function getNodeQuizzes(node) {
  return Array.isArray(node?.quizzes) ? node.quizzes : [];
}

function getNodeAssignments(node) {
  return Array.isArray(state.assignmentProjects) ? state.assignmentProjects.filter((item) => item.nodeId === node?.id) : [];
}

function getNodeReports(node) {
  return Array.isArray(state.reportProjects) ? state.reportProjects.filter((item) => item.nodeId === node?.id) : [];
}

function getAssignmentSubmissions() {
  return Array.isArray(state.assignmentSubmissions) ? state.assignmentSubmissions : [];
}

function getReportSubmissions() {
  return Array.isArray(state.reportSubmissions) ? state.reportSubmissions : [];
}

function renderQuizSection(node) {
  const quizzes = getNodeQuizzes(node);
  if (!quizzes.length) return "";
  const user = getCurrentUser();
  const attempts = getNodeQuizAttempts(node.id);
  const personalAttempts = user ? attempts.filter((item) => item.userId === user.id) : [];

  return `
    <div class="detail-block quiz-block">
      <h3>知识点自测</h3>
      ${
        user && isAccountApproved(user)
          ? `<div class="resource-list">
              ${quizzes
                .map((quiz, index) => {
                  const attempt = getPersonalQuizAttempt(node.id, quiz.url, user);
                  return `
                    <button class="resource-link" type="button" data-action="load-quiz" data-node-id="${escapeHtml(node.id)}" data-quiz-index="${index}">
                      <span class="resource-link__meta">
                        <strong>${escapeHtml(quiz.name || quiz.url || `测试题${index + 1}`)}</strong>
                        <span>${attempt ? `已完成：${escapeHtml(formatScoreDisplay(attempt.score, attempt.totalScore))} 分，可查看错题；教师删除成绩后可重做` : "支持 .docx / .txt / .json 客观题，完成后自动评分"}</span>
                      </span>
                      <small>${attempt ? "查看" : "自测"}</small>
                    </button>
                  `;
                })
                .join("")}
            </div>
            <div id="quizRuntime" class="quiz-runtime"></div>`
          : `<p class="empty-state">${user ? escapeHtml(approvedOnlyMessage()) : "请先登录并通过审核后进行知识点自测。"}</p>`
      }
      ${
        personalAttempts.length
          ? `<div class="student-reflection-list">
              <h4>我的自测记录</h4>
              ${personalAttempts
                .slice(0, 5)
                .map(
                  (item) => `
                    <article class="reflection-item">
                      <div class="reflection-item__head">
                        <strong>${escapeHtml(item.quizName || "知识点自测")}</strong>
                        <span class="score-pill">${escapeHtml(formatScoreDisplay(item.score, item.totalScore))} 分</span>
                      </div>
                      <div class="reflection-item__meta">正确 ${escapeHtml(item.correctCount)} / ${escapeHtml(item.total)} · 掌握率 ${escapeHtml(formatPercentValue(getQuizScoreRatio(item)))} · ${escapeHtml(formatDate(item.createdAt))}</div>
                    </article>
                  `,
                )
                .join("")}
            </div>`
          : ""
      }
    </div>
  `;
}

async function loadQuiz(nodeId, quizIndex) {
  const user = getCurrentUser();
  if (!user || !isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  const node = graph.nodeById.get(nodeId);
  const quiz = getNodeQuizzes(node)[Number(quizIndex || 0)];
  const runtime = document.getElementById("quizRuntime");
  if (!node || !quiz || !runtime) return;
  runtime.innerHTML = `<p class="muted-note">正在解析测试题，请稍候…</p>`;
  try {
    const payload = await apiFetch(`/api/quizzes/parse?url=${encodeURIComponent(quiz.url)}&name=${encodeURIComponent(quiz.name || "")}`);
    const existingAttempt = getPersonalQuizAttempt(node.id, quiz.url, user);
    if (existingAttempt) {
      state.activeQuiz = null;
      runtime.innerHTML = renderQuizAttemptReview(existingAttempt, payload);
      return;
    }
    state.activeQuiz = { nodeId: node.id, quizIndex: Number(quizIndex || 0), quiz, payload };
    runtime.innerHTML = renderQuizForm(payload);
  } catch (error) {
    runtime.innerHTML = `<p class="empty-state">${escapeHtml(cleanRequestError(error, "测试题解析失败。", "/api/quizzes/parse"))}</p>`;
  }
}

function formatAnswerTokens(tokens) {
  const values = Array.isArray(tokens) ? tokens : tokens ? [tokens] : [];
  return values.length ? values.join("、") : "未作答";
}

function renderQuizAttemptReview(attempt, quizPayload) {
  const questionMap = new Map((quizPayload?.questions || []).map((item) => [item.id, item]));
  const details = Array.isArray(attempt.details) ? attempt.details : [];
  return `
    <div class="quiz-review">
      <div class="reflection-item__head">
        <strong>${escapeHtml(attempt.quizName || quizPayload?.title || "知识点自测")}</strong>
        <span class="score-pill">${escapeHtml(formatScoreDisplay(attempt.score, attempt.totalScore))} 分</span>
      </div>
      <p class="muted-note">该测试已完成，每个学生每个测试只能提交一次；教师删除该成绩后才能重新作答。您仍可在这里查看作答与错题。</p>
      <div class="teacher-record__meta">正确 ${escapeHtml(attempt.correctCount)} / ${escapeHtml(attempt.total)} · 掌握率 ${escapeHtml(formatPercentValue(getQuizScoreRatio(attempt)))} · ${escapeHtml(formatDate(attempt.createdAt))}</div>
      <div class="quiz-review__list">
        ${details
          .map((detail, index) => {
            const question = questionMap.get(detail.id);
            return `
              <article class="quiz-question ${detail.correct ? "is-correct" : "is-wrong"}">
                <strong>${index + 1}. ${escapeHtml(detail.title || question?.title || "题目")}${question?.points ? `（${escapeHtml(String(question.points))}分）` : ""}</strong>
                <div class="teacher-record__meta">我的答案：${escapeHtml(formatAnswerTokens(detail.selected))} · 正确答案：${escapeHtml(formatAnswerTokens(detail.answer))} · ${detail.correct ? "正确" : "错误"}</div>
                ${
                  question?.options
                    ? `<div class="quiz-review__options">${Object.entries(question.options)
                        .map(([key, value]) => `<span>${escapeHtml(key)}. ${escapeHtml(value)}</span>`)
                        .join("")}</div>`
                    : ""
                }
              </article>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderQuizForm(quiz) {
  if (!quiz.questions?.length) {
    return `<p class="empty-state">未解析到客观题。建议 Word 格式为：题号、A/B/C/D 选项、答案：A。</p>`;
  }
  return `
    <form id="quizForm" class="quiz-form">
      <h4>${escapeHtml(quiz.title || "知识点自测")}（共 ${escapeHtml(quiz.total)} 题，满分 ${escapeHtml(quiz.totalScore)} 分）</h4>
      ${quiz.questions
        .map((question, index) => {
          const inputType = question.type === "multiple" ? "checkbox" : "radio";
          const typeHint = question.type === "multiple" ? "（不定向选择，全选对才得分）" : question.type === "judge" ? "（判断题）" : "";
          return `
            <fieldset class="quiz-question">
              <legend>${index + 1}. ${escapeHtml(question.title)}${question.points ? `（${escapeHtml(String(question.points))}分）` : ""} ${escapeHtml(typeHint)}</legend>
              ${Object.entries(question.options || {})
                .map(
                  ([key, value]) => `
                    <label class="quiz-option">
                      <input type="${inputType}" name="${escapeHtml(question.id)}" value="${escapeHtml(key)}">
                      <span>${question.type === "judge" ? escapeHtml(value) : `${escapeHtml(key)}. ${escapeHtml(value)}`}</span>
                    </label>
                  `,
                )
                .join("")}
            </fieldset>
          `;
        })
        .join("")}
      <div class="row-actions">
        <button class="primary-btn" type="button" data-action="submit-quiz">提交并自动评分</button>
      </div>
    </form>
  `;
}

async function submitQuiz() {
  const active = state.activeQuiz;
  const node = active ? graph.nodeById.get(active.nodeId) : null;
  const form = document.getElementById("quizForm");
  if (!active || !node || !form) return;
  if (getPersonalQuizAttempt(node.id, active.quiz.url)) {
    alert("该测试已完成，每个学生每个测试只能提交一次；如需重做，请联系教师删除该测试成绩。");
    renderDetails();
    return;
  }
  const answers = {};
  for (const question of active.payload.questions || []) {
    answers[question.id] = [...form.querySelectorAll(`[name="${cssEscape(question.id)}"]:checked`)].map((input) => input.value);
  }
  try {
    const payload = await apiFetch("/api/quizzes/attempts", {
      method: "POST",
      body: JSON.stringify({
        nodeId: node.id,
        nodeName: node.name,
        quizUrl: active.quiz.url,
        quizName: active.quiz.name || active.payload.title,
        answers,
      }),
    });
    await refreshServerState();
    renderDetails();
    renderAnalyticsPage();
    alert(`本次自测得分：${formatScoreDisplay(payload.attempt.score, payload.attempt.totalScore)} 分，掌握率 ${formatPercentValue(payload.attempt.mastery)}，正确 ${payload.attempt.correctCount}/${payload.attempt.total}。`);
  } catch (error) {
    alert(cleanRequestError(error, "测试提交失败。", "/api/quizzes/attempts"));
  }
}

function renderDetails() {
  const node = getSelectedNode();
  if (!node) {
    detailPanel.innerHTML = `<p class="empty-state">${escapeHtml(TEXT.pickNode)}</p>`;
    return;
  }

  detailPanel.innerHTML = `
    <div>
      <h2 class="detail-title">${escapeHtml(node.name)}</h2>
      <div class="detail-meta">
        <span class="chip">${escapeHtml(levelLabel(node.level))}</span>
        ${node.tags.map((tag) => `<span class="chip chip--muted">${escapeHtml(tag)}</span>`).join("")}
      </div>
    </div>
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.attr)}</h3>
      <ul>
        <li>${escapeHtml(TEXT.cognition)}: ${escapeHtml(node.cognition || TEXT.unmarked)}</li>
        <li>${escapeHtml(TEXT.category)}: ${escapeHtml(node.category || TEXT.unmarked)}</li>
        <li>${escapeHtml(TEXT.objective)}: ${escapeHtml(node.objective || TEXT.unmarked)}</li>
      </ul>
    </div>
      <h3>${escapeHtml(TEXT.desc)}</h3>
      <p>${escapeHtml(node.description || "暂无说明。")}</p>
    </div>
    ${resourceSection(TEXT.docsTitle, node.docs, TEXT.doc, node)}
    ${resourceSection(TEXT.simsTitle, node.sims, TEXT.sim, node)}
    ${renderQuizSection(node)}
    ${renderReflectionSection(node)}
  `;
}

function renderStudentReflectionSection(node, user) {
  const openedSims = getOpenedSimsForNode(node.id, user.id);
  const openedSimUrls = new Set(openedSims.map((item) => item.simUrl));
  const personalReflections = getNodeReflections(node.id).filter((item) => item.userId === user.id);
  const submittedSimUrls = new Set(personalReflections.map((item) => item.simUrl));
  const availableSims = node.sims.filter((sim) => openedSimUrls.has(sim.url) && !submittedSimUrls.has(sim.url));

  return `
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
      ${availableSims.length
        ? `<p class="muted-note">每个虚拟仿真实验只能提交一次心得。当前还有 ${availableSims.length} 个已开展实验可提交。</p>`
        : `<p class="muted-note">请先打开实验，且每个实验只能提交一次心得；已提交过的实验不会再次出现在选择框中。</p>`}
      <div class="reflection-form">
        <label class="field">
          <span>对应实验</span>
          <select id="reflectionSimSelect" ${availableSims.length ? "" : "disabled"}>
            ${
              availableSims.length
                ? availableSims
                    .map((sim) => `<option value="${escapeHtml(sim.url)}">${escapeHtml(sim.name || sim.url)}</option>`)
                    .join("")
                : `<option value="">暂无可提交实验</option>`
            }
          </select>
        </label>
        <label class="field">
          <span>实验心得</span>
          <textarea id="reflectionTextarea" rows="6" ${availableSims.length ? "" : "disabled"} placeholder="建议围绕实验过程、观察现象、原因分析、知识点理解和改进想法撰写"></textarea>
        </label>
        <div class="row-actions">
          <button class="primary-btn" type="button" data-action="submit-reflection" ${availableSims.length ? "" : "disabled"}>提交心得</button>
        </div>
      </div>

      <div class="student-reflection-list">
        <h4>我的已提交心得</h4>
        ${
          personalReflections.length
            ? personalReflections
                .map(
                  (item) => `
                    <article class="reflection-item">
                      <div class="reflection-item__head">
                        <strong>${escapeHtml(item.simName)}</strong>
                        <div class="reflection-item__meta">提交时间：${escapeHtml(formatDate(item.createdAt))}</div>
                      </div>
                      <p>${escapeHtml(item.content)}</p>
                      ${
                        item.score
                          ? `<div class="reflection-score">
                              <span>总分：${escapeHtml(item.score.totalScore)}</span>
                              <span>贴切程度：${escapeHtml(item.score.relevanceScore)}</span>
                              <span>理解程度：${escapeHtml(item.score.understandingScore)}</span>
                              <span>合理性：${escapeHtml(item.score.rationalityScore ?? "")}</span>
                              <span>评语：${escapeHtml(item.score.feedback || "")}</span>
                            </div>`
                          : item.scoringStatus === "failed"
                            ? `<div class="reflection-score">
                                <span>状态：AI评分失败</span>
                                <span>说明：${escapeHtml(item.autoScoreError || "请稍后刷新查看，或联系教师重新评分。")}</span>
                              </div>`
                            : `<div class="reflection-score">
                                <span>状态：AI评分中</span>
                                <span>说明：心得已提交，系统正在后台分析字数、相关性、理解深度和合理性，你可以继续进行其他操作。</span>
                              </div>`
                      }
                    </article>
                  `,
                )
                .join("")
            : `<p class="empty-state">您尚未提交该知识点的实验心得。</p>`
        }
      </div>
    </div>
  `;
}

function renderTeacherReflectionSection(node) {
  const reflections = getNodeReflections(node.id);
  const scored = reflections.filter((item) => item.score?.totalScore);
  const average = scored.length ? (scored.reduce((sum, item) => sum + item.score.totalScore, 0) / scored.length).toFixed(1) : "--";
  const selectedNodeScoring = state.reflectionScoringScope === `node:${node.id}`;
  const globalScoring = state.reflectionScoringScope === "all";

  return `
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
      <div class="summary-grid">
        <div class="summary-card"><span>提交数</span><strong>${reflections.length}</strong></div>
        <div class="summary-card"><span>已评分</span><strong>${scored.length}</strong></div>
        <div class="summary-card"><span>待评分</span><strong>${reflections.length - scored.length}</strong></div>
        <div class="summary-card"><span>平均分</span><strong>${average}</strong></div>
      </div>
      <div class="row-actions">
        <button class="ghost-btn" type="button" data-action="score-selected-node" ${state.reflectionScoringScope ? "disabled" : ""}>${selectedNodeScoring ? "当前知识点评分中..." : globalScoring ? "全局评分进行中..." : "一键 AI 评分当前知识点"}</button>
        <button class="ghost-btn" type="button" data-action="export-selected-node">导出当前知识点得分</button>
      </div>
      <div class="teacher-list">
        ${
          reflections.length
            ? reflections
                .map(
                  (item) => `
                    <article class="teacher-record">
                      <div class="teacher-record__head">
                        <div>
                          <strong>${escapeHtml(item.studentName)} / ${escapeHtml(item.className || "未填写班级")}</strong>
                          <div class="teacher-record__meta">学号：${escapeHtml(item.studentId || "未填写")} · 实验：${escapeHtml(item.simName)} · 提交：${escapeHtml(formatDate(item.createdAt))}</div>
                        </div>
                        <div class="teacher-record__actions">
                          <span class="score-pill">${escapeHtml(item.score?.totalScore ? `${item.score.totalScore} 分` : item.scoringStatus === "failed" ? "评分失败" : item.scoringStatus === "processing" || item.scoringStatus === "pending" ? "评分中" : "待评分")}</span>
                          <button class="ghost-btn" type="button" data-action="score-reflection" data-reflection-id="${escapeHtml(item.id)}" ${state.reflectionScoringScope ? "disabled" : ""}>${state.reflectionScoringScope === `reflection:${item.id}` ? "评分中..." : "AI评分"}</button>
                          <button class="ghost-btn" type="button" data-action="delete-reflection" data-reflection-id="${escapeHtml(item.id)}">删除成绩</button>
                        </div>
                      </div>
                      <p>${escapeHtml(item.content)}</p>
                      ${
                        item.score
                          ? `<div class="reflection-score">
                              <span>总分：${escapeHtml(item.score.totalScore)}</span>
                              <span>贴切程度：${escapeHtml(item.score.relevanceScore)}</span>
                              <span>理解程度：${escapeHtml(item.score.understandingScore)}</span>
                              <span>合理性：${escapeHtml(item.score.rationalityScore ?? "")}</span>
                              <span>评语：${escapeHtml(item.score.feedback || "")}</span>
                            </div>`
                          : item.scoringStatus === "failed"
                            ? `<div class="reflection-score"><span>AI评分失败：${escapeHtml(item.autoScoreError || "请手动重试")}</span></div>`
                            : item.scoringStatus === "processing" || item.scoringStatus === "pending"
                              ? `<div class="reflection-score"><span>AI 正在后台评分，学生端无需等待。</span></div>`
                              : ""
                      }
                    </article>
                  `,
                ).join("")
            : `<p class="empty-state">当前知识点还没有学生提交实验心得。</p>`
        }
      </div>
    </div>
  `;
}

function renderReflectionSection(node) {
  const user = getCurrentUser();
  if (!node.sims.length) {
    return `
      <div class="detail-block">
        <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
        <p class="empty-state">该知识点当前暂无虚拟仿真实验，因此暂不开放实验心得提交。</p>
      </div>
    `;
  }
  if (!user) return renderGuestReflectionSection(node);
  if (!isAccountApproved(user)) {
    return `
      <div class="detail-block">
        <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
        <p class="empty-state">${escapeHtml(approvedOnlyMessage())}</p>
      </div>
    `;
  }
  if (isPrivilegedUser(user)) return renderTeacherReflectionSection(node);
  return renderStudentReflectionSection(node, user);
}

function buildPendingUsersSection() {
  const pendingUsers = getPendingUsers();
  const pendingStudentCount = pendingUsers.filter((item) => item.role === "student").length;
  return `
    <div class="approval-section">
      <div class="approval-section__head">
        <h3>账号审核</h3>
        <div class="row-actions">
          ${pendingStudentCount ? `<button class="mini-btn" type="button" data-action="approve-all-students">一键审核学生（${pendingStudentCount}）</button>` : ""}
          <span>${pendingUsers.length ? `待审核 ${pendingUsers.length} 个` : "暂无待审核账号"}</span>
        </div>
      </div>
      ${
        pendingUsers.length
          ? `<div class="table-scroll">
              <table class="score-table">
                <thead>
                  <tr>
                    <th>角色</th><th>用户名</th><th>姓名</th><th>班级</th><th>学号</th><th>注册时间</th><th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${pendingUsers
                    .map(
                      (item) => `
                        <tr>
                          <td>${escapeHtml(roleLabel(item.role))}</td>
                          <td>${escapeHtml(item.username || "")}</td>
                          <td>${escapeHtml(item.name || "")}</td>
                          <td>${escapeHtml(item.className || "")}</td>
                          <td>${escapeHtml(item.studentId || "")}</td>
                          <td>${escapeHtml(formatDate(item.createdAt))}</td>
                          <td>
                            <button class="mini-btn" type="button" data-action="approve-user" data-user-id="${escapeHtml(item.id)}">通过</button>
                            <button class="mini-btn mini-btn--danger" type="button" data-action="reject-user" data-user-id="${escapeHtml(item.id)}">删除</button>
                          </td>
                        </tr>
                      `,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
          : `<p class="empty-state">学生或教师注册后，会先出现在这里；审核通过后才能使用互动功能。</p>`
      }
    </div>
  `;
}

function latestQuizAttempts(attempts = getQuizAttempts()) {
  const map = new Map();
  for (const item of [...attempts].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))) {
    map.set(`${item.userId}::${item.nodeId}::${item.quizUrl}`, item);
  }
  return [...map.values()];
}

function average(values) {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function getLearningRecords() {
  const quizRecords = latestQuizAttempts().map((item) => ({
    userId: item.userId,
    studentName: item.studentName,
    studentId: item.studentId,
    className: item.className,
    nodeId: item.nodeId,
    nodeName: item.nodeName || item.nodeId,
    score: Number(item.score) || 0,
    source: "测试题",
  }));
  const reflectionRecords = getReflections()
    .filter((item) => item.score?.totalScore)
    .map((item) => ({
      userId: item.userId,
      studentName: item.studentName,
      studentId: item.studentId,
      className: item.className,
      nodeId: item.nodeId,
      nodeName: item.nodeName || item.nodeId,
      score: Number(item.score.totalScore) || 0,
    source: "实验心得",
    }));
  return [...quizRecords, ...reflectionRecords];
}

function groupLearningRates(records, keyGetter) {
  const map = new Map();
  for (const item of records) {
    const key = keyGetter(item);
    if (!key) continue;
    if (!map.has(key)) map.set(key, { scores: [], quizCount: 0, reflectionCount: 0 });
    const bucket = map.get(key);
    bucket.scores.push(Number(item.score) || 0);
    if (item.source === "测试题") bucket.quizCount += 1;
    if (item.source === "实验心得") bucket.reflectionCount += 1;
  }
  return [...map.entries()]
    .map(([name, bucket]) => ({
      name,
      rate: Math.round(average(bucket.scores)),
      count: bucket.scores.length,
      quizCount: bucket.quizCount,
      reflectionCount: bucket.reflectionCount,
    }))
    .sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name, "zh-Hans-CN"));
}

function renderBars(items, emptyText) {
  if (!items.length) return `<p class="empty-state">${escapeHtml(emptyText)}</p>`;
  return `
    <div class="analytics-bars">
      ${items
        .map(
          (item) => `
            <div class="analytics-bar">
              <span class="analytics-bar__label">${escapeHtml(item.name)}</span>
              <span class="analytics-bar__track"><i style="width:${Math.max(4, Math.min(100, item.rate))}%"></i></span>
              <strong>${escapeHtml(item.rate)}%</strong>
              <small>${escapeHtml(item.count)}次</small>
              ${item.quizCount || item.reflectionCount ? `<em>测${escapeHtml(item.quizCount || 0)} / 心${escapeHtml(item.reflectionCount || 0)}</em>` : ""}
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function groupAIUsageCounts(records, keyGetter) {
  const map = new Map();
  for (const item of records) {
    const key = keyGetter(item);
    if (!key) continue;
    map.set(key, (map.get(key) || 0) + 1);
  }
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-Hans-CN"));
}

function renderCountBars(items, emptyText) {
  if (!items.length) return `<p class="empty-state">${escapeHtml(emptyText)}</p>`;
  const maxCount = Math.max(...items.map((item) => item.count), 1);
  return `
    <div class="analytics-bars">
      ${items
        .map(
          (item) => `
            <div class="analytics-bar analytics-bar--count">
              <span class="analytics-bar__label">${escapeHtml(item.name)}</span>
              <span class="analytics-bar__track"><i style="width:${Math.max(8, Math.round((item.count / maxCount) * 100))}%"></i></span>
              <strong>${escapeHtml(item.count)}娆?/strong>
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}

function formatSummaryHtml(text, emptyText, reasoning = "", isStreaming = false) {
  const content = sanitizeAIOutput(text || "");
  const reasoningBlock = isStreaming ? '<div class="ai-thinking-indicator">AI 正在整理分析结果…</div>' : "";
  if (!content) return `${reasoningBlock}<p class="empty-state">${escapeHtml(emptyText)}</p>`;
  return `${reasoningBlock}<div class="ai-summary-box">${escapeHtml(content)}</div>`;
}

function buildAIUsageStatsSection() {
  return `
    <div class="learning-section">
      <div class="analytics-card analytics-card--full">
        <div class="analytics-card__head">
          <h4>AI答疑记录分析</h4>
          <button class="mini-btn" type="button" data-action="summarize-ai-usage" ${state.aiUsageSummaryStreaming ? "disabled" : ""}>${state.aiUsageSummaryStreaming ? "生成中..." : "开始分析"}</button>
        </div>
        <p class="muted-note">保留 AI 助教答疑分析能力，但不再展示次数统计，页面会直接给出疑问集中知识点和教学建议。</p>
        ${formatSummaryHtml(state.aiUsageSummary, state.aiUsageSummaryStreaming ? "AI 正在流式总结学生答疑情况，请稍候…" : "点击“开始分析”后，将自动概括学生答疑集中问题和教学建议。", state.aiUsageSummaryReasoning, state.aiUsageSummaryStreaming)}
      </div>
    </div>
  `;
}

function renderUsageSummaryList(items, emptyText, suffix = "次") {
  if (!items.length) return `<p class="empty-state">${escapeHtml(emptyText)}</p>`;
  return `
    <div class="usage-summary-list">
      ${items
        .map(
          (item, index) => `
            <div class="usage-summary-item">
              <span class="usage-summary-item__index">${index + 1}</span>
              <div class="usage-summary-item__body">
                <strong>${escapeHtml(item.name)}</strong>
                <span>${escapeHtml(item.count)}${escapeHtml(suffix)}</span>
              </div>
            </div>
          `,
        )
        .join("")}
    </div>
  `;
}


function buildLearningAISummarySection() {
  return `
    <div class="learning-section">
      <div class="analytics-card analytics-card--full">
        <div class="analytics-card__head">
          <h4>一键 AI 学情分析</h4>
          <button class="mini-btn" type="button" data-action="summarize-learning" ${state.learningAISummaryStreaming ? "disabled" : ""}>${state.learningAISummaryStreaming ? "生成中..." : "一键学情分析"}</button>
        </div>
        <p class="muted-note">综合虚拟仿真、在线测试、课程作业、课程报告、实验心得与 AI 答疑记录，重点识别参与较少、得分偏低或疑问集中的学生、班级和知识点。</p>
        ${formatSummaryHtml(state.learningAISummary, state.learningAISummaryStreaming ? "AI 正在流式生成综合学情分析，请稍候…" : "点击“一键学情分析”后，将生成综合教学诊断。", state.learningAISummaryReasoning, state.learningAISummaryStreaming)}
      </div>
    </div>
  `;
}

function buildLearningAnalyticsSection() {
  const students = getApprovedStudents()
    .map((item) => ({ userId: item.id, studentName: item.name || item.username || "学生" }))
    .sort((a, b) => String(a.studentName || "").localeCompare(String(b.studentName || ""), "zh-Hans-CN"));
  const selectedStudentId = state.analysisStudentId || "";
  const metricNodes = graph.nodes.filter((node) => {
    const metrics = buildNodeMetrics(node);
    return metrics.quiz.participantCount || metrics.sim.participantCount || metrics.assignment.participantCount || metrics.report.participantCount;
  });
  const classByNode = metricNodes.map((node) => {
    const metrics = buildNodeMetrics(node);
    return {
      name: node.name,
      rate: Math.round((metrics.overall.mastery || 0) * 100),
      count: metrics.studentDetails.filter((item) => item.mastery != null).length,
    };
  });
  const studentByNode = selectedStudentId
    ? metricNodes.map((node) => {
        const metrics = buildNodeMetrics(node);
        const detail = metrics.studentDetails.find((item) => item.userId === selectedStudentId);
        return {
          name: node.name,
          rate: Math.round(((detail?.mastery || 0) * 100)),
          count: detail?.mastery != null ? 1 : 0,
        };
      }).filter((item) => item.count)
    : [];
  return `
    <div class="learning-section">
      <div class="approval-section__head">
        <h3>学情分析</h3>
        <p class="muted-note">综合在线测试、虚拟仿真、课程作业、课程报告与实验心得的完成情况和得分情况，辅助教师定位薄弱知识点与重点关注对象。</p>
      </div>
      <div class="analytics-card analytics-card--full">
        <div class="analytics-card__head">
          <h4>知识点掌握率概览</h4>
          <label class="field analytics-filter">
            <span>学生范围</span>
            <select id="analysisStudentSelect">
              <option value="">全体学生</option>
              ${students.map((item) => `<option value="${escapeHtml(item.userId)}" ${item.userId === selectedStudentId ? "selected" : ""}>${escapeHtml(item.studentName)}</option>`).join("")}
            </select>
          </label>
        </div>
        ${selectedStudentId
          ? renderBars(studentByNode, "暂无该学生的测试、仿真、作业或报告记录。")
          : renderBars(classByNode, "暂无班级测试、仿真、作业或报告记录。")}
      </div>
      ${buildAIUsageStatsSection()}
      ${buildLearningAISummarySection()}
    </div>
  `;
}

function buildTeacherScoreRows(reflections, quizAttempts) {
  const reflectionRows = reflections.map((item) => ({
    type: "虚拟仿真",
    className: item.className || "",
    studentId: item.studentId || "",
    studentName: item.studentName || "",
    nodeName: item.nodeName || "",
    projectName: item.simName || "",
    score: item.score?.totalScore ?? "待评分",
    createdAt: item.createdAt,
    actions: `
      ${item.score?.totalScore ? "" : `<button class="mini-btn" type="button" data-action="score-reflection" data-reflection-id="${escapeHtml(item.id)}">AI评分</button>`}
      <button class="mini-btn mini-btn--danger" type="button" data-action="delete-reflection" data-reflection-id="${escapeHtml(item.id)}">删除</button>
    `,
  }));
  const quizRows = quizAttempts.map((item) => ({
    type: "测试",
    className: item.className || "",
    studentId: item.studentId || "",
    studentName: item.studentName || "",
    nodeName: item.nodeName || "",
    projectName: item.quizName || "",
    score: item.score ?? "",
    createdAt: item.createdAt,
    actions: `<button class="mini-btn mini-btn--danger" type="button" data-action="delete-quiz-attempt" data-attempt-id="${escapeHtml(item.id)}">删除</button>`,
  }));
  return [...reflectionRows, ...quizRows]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.type)}</td>
          <td>${escapeHtml(item.className)}</td>
          <td>${escapeHtml(item.studentId)}</td>
          <td>${escapeHtml(item.studentName)}</td>
          <td>${escapeHtml(item.nodeName)}</td>
          <td>${escapeHtml(item.projectName)}</td>
          <td>${escapeHtml(item.score)}</td>
          <td>${escapeHtml(formatDate(item.createdAt))}</td>
          <td>${item.actions}</td>
        </tr>
      `,
    )
    .join("");
}

function renderTeacherPanel() {
  if (!teacherPanelCard || !teacherPanel) return;
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user) || !isAccountApproved(user)) {
    teacherPanelCard.hidden = true;
    teacherPanel.innerHTML = "";
    if (scorePendingBtn) {
      scorePendingBtn.disabled = false;
      scorePendingBtn.textContent = "一键AI评分";
    }
    return;
  }

  teacherPanelCard.hidden = false;
  if (scorePendingBtn) {
    scorePendingBtn.disabled = Boolean(state.reflectionScoringScope);
    scorePendingBtn.textContent = state.reflectionScoringScope ? "AI评分进行中..." : "一键AI评分";
  }
  const reflections = getReflections().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const quizAttempts = latestQuizAttempts(getQuizAttempts());
  const scored = reflections.filter((item) => item.score?.totalScore);
  const pending = reflections.filter((item) => !item.score?.totalScore);
  const pendingUsers = getPendingUsers();
  const average = scored.length ? (scored.reduce((sum, item) => sum + item.score.totalScore, 0) / scored.length).toFixed(1) : "--";
  const selectedNode = getSelectedNode();
  const selectedText = selectedNode ? `当前聚焦知识点：${selectedNode.name}` : "当前聚焦：全部知识点";

  teacherPanel.innerHTML = `
      <div class="summary-grid">
        <div class="summary-card"><span>心得总数</span><strong>${reflections.length}</strong></div>
        <div class="summary-card"><span>测试成绩</span><strong>${quizAttempts.length}</strong></div>
        <div class="summary-card"><span>待评分</span><strong>${pending.length}</strong></div>
        <div class="summary-card"><span>平均分</span><strong>${average}</strong></div>
        <div class="summary-card"><span>待审核账号</span><strong>${pendingUsers.length}</strong></div>
      </div>
      <p class="muted-note">${escapeHtml(selectedText)}。这里可查看、评分、导出或删除学生的虚拟仿真和测试成绩；删除后学生可重新提交对应项目。</p>
      ${
        reflections.length || quizAttempts.length
          ? `<div class="table-scroll">
            <table class="score-table">
              <thead>
                <tr>
                  <th>类型</th><th>班级</th><th>学号</th><th>姓名</th><th>知识点</th><th>项目</th><th>成绩</th><th>时间</th><th>操作</th>
                </tr>
              </thead>
              <tbody>${buildTeacherScoreRows(reflections, quizAttempts)}</tbody>
            </table>
          </div>`
          : `<p class="empty-state">还没有学生提交虚拟仿真实验心得或测试成绩。</p>`
      }
  `;
}

function renderApprovalPage() {
  if (!approvalPageContent) return;
  approvalPageContent.innerHTML = `
    <div class="summary-grid">
      <div class="summary-card"><span>待审核账号</span><strong>${getPendingUsers().length}</strong></div>
      <div class="summary-card"><span>管理说明</span><strong>审核后启用</strong></div>
    </div>
    ${buildPendingUsersSection()}
  `;
}

function renderAnalyticsPage() {
  if (!analyticsPageContent) return;
  analyticsPageContent.innerHTML = buildLearningAnalyticsSection();
}

function openApprovalPage() {
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user) || !isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  renderApprovalPage();
  openModal(approvalModal);
}

function openAnalyticsPage() {
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user) || !isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  renderAnalyticsPage();
  openModal(analyticsModal);
}

function openReviewPage() {
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user) || !isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  if (!state.reviewSection) state.reviewSection = "reflection";
  renderReviewPage();
  openModal(reviewModal);
}

function openResource(node, kind, index, openMode = "browser") {
  const items = kind === TEXT.sim ? node.sims : node.docs;
  const resource = items[index];
  if (!resource) return;
  const user = getCurrentUser();
  if (!user || !isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  if (kind === TEXT.sim) markSimLaunch(node, resource);
  const href = openMode === "office" ? officeHref(resource.url) : absoluteResourceHref(resource.url);
  openExternalHref(href);
  if (kind === TEXT.sim) renderDetails();
}

function markSimLaunch(node, sim) {
  const user = getCurrentUser();
  if (!user || user.role !== "student" || !isAccountApproved(user)) return;
  apiFetch("/api/launches", {
    method: "POST",
    body: JSON.stringify({ nodeId: node.id, nodeName: node.name, simUrl: sim.url, simName: sim.name || sim.url }),
  })
    .then((payload) => {
      if (Array.isArray(payload.launches)) {
        saveLaunches(payload.launches);
        renderDetails();
      }
    })
    .catch(() => {});
}

async function submitReflection() {
  const user = getCurrentUser();
  const node = getSelectedNode();
  if (!user || user.role !== "student" || !node) return;
  if (!isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  const simSelect = document.getElementById("reflectionSimSelect");
  const textarea = document.getElementById("reflectionTextarea");
  const submitButton = document.querySelector('[data-action="submit-reflection"]');
  const simUrl = simSelect?.value || "";
  const content = textarea?.value.trim() || "";
  const sim = (Array.isArray(node.sims) ? node.sims : []).find((item) => item.url === simUrl);
  if (!simUrl || !sim) {
    alert("请先选择已开展的虚拟仿真实验。");
    return;
  }
  if (!content || countTextUnits(content) < 20) {
    alert("心得内容过短，请至少结合实验过程写出较完整的心得。");
    return;
  }
  if (getNodeReflections(node.id).some((item) => item.userId === user.id && item.simUrl === simUrl)) {
    alert("该虚拟实验心得已提交过，每个学生每个实验只能提交一次；如需重交，请联系教师删除该记录。");
    renderDetails();
    return;
  }
  const temporaryReflectionId = `reflection-local-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const temporaryReflection = {
    id: temporaryReflectionId,
    userId: user.id,
    studentName: user.name,
    className: user.className,
    studentId: user.studentId,
    nodeId: node.id,
    nodeName: node.name,
    nodeDescription: node.description || "",
    simName: sim.name || sim.url,
    simUrl: sim.url,
    content,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    scoringStatus: "pending",
    autoScoreError: "",
    score: null,
    pendingLocal: true,
  };
  try {
    if (submitButton) {
      submitButton.disabled = true;
      submitButton.textContent = "提交中...";
    }
    state.reflections = [
      temporaryReflection,
      ...getReflections().filter(
        (item) => !(item.userId === user.id && item.nodeId === node.id && item.simUrl === simUrl),
      ),
    ];
    renderDetails();
    renderTeacherPanel();
    renderAnalyticsPage();
    const payload = await apiFetch("/api/reflections", {
      method: "POST",
      body: JSON.stringify({
        nodeId: node.id,
        nodeName: node.name,
        nodeDescription: node.description || "",
        simName: sim.name || sim.url,
        simUrl: sim.url,
        content,
      }),
    });
    state.reflections = [
      payload,
      ...getReflections().filter((item) => item.id !== temporaryReflectionId && item.id !== payload?.id),
    ];
    renderDetails();
    renderTeacherPanel();
    renderAnalyticsPage();
    const reflectionId = payload?.id || "";
    const pollReflectionScore = async (remaining = 8) => {
      if (!reflectionId || remaining <= 0) return;
      try {
        await refreshServerState();
        renderAll();
        const latest = getReflectionById(reflectionId);
        if (latest?.score || latest?.scoringStatus === "failed") return;
      } catch {}
      window.setTimeout(() => {
        pollReflectionScore(remaining - 1);
      }, 1500);
    };
    window.setTimeout(() => {
      pollReflectionScore();
    }, 1200);
    alert("实验心得已提交，页面已先显示本次记录；AI评分会在后台自动进行，你可以继续进行其他操作。");
  } catch (error) {
    state.reflections = getReflections().filter((item) => item.id !== temporaryReflectionId);
    renderDetails();
    renderTeacherPanel();
    renderAnalyticsPage();
    const restoredSimSelect = document.getElementById("reflectionSimSelect");
    const restoredTextarea = document.getElementById("reflectionTextarea");
    if (restoredSimSelect) restoredSimSelect.value = simUrl;
    if (restoredTextarea) restoredTextarea.value = content;
    alert(cleanRequestError(error, "提交失败。", "/api/reflections"));
  } finally {
    const latestSubmitButton = document.querySelector('[data-action="submit-reflection"]');
    if (latestSubmitButton) {
      latestSubmitButton.disabled = false;
      latestSubmitButton.textContent = "提交心得";
    }
  }
}

async function scoreReflectionById(reflectionId) {
  if (!isAccountApproved()) {
    alert(approvedOnlyMessage());
    return;
  }
  if (state.reflectionScoringScope) {
    alert("当前已有 AI 评分任务进行中，请等待完成后再继续。");
    return;
  }
  state.reflectionScoringScope = `reflection:${reflectionId}`;
  renderAll();
  renderAnalyticsPage();
  try {
    await apiFetch(`/api/reflections/${reflectionId}/score`, { method: "POST" });
    await refreshServerState();
    renderAll();
    alert("评分完成。");
  } catch (error) {
    alert(error.message || "评分失败。");
  } finally {
    state.reflectionScoringScope = "";
    renderAll();
    renderAnalyticsPage();
  }
}

async function scoreSelectedNodeReflections() {
  const node = getSelectedNode();
  if (!node) {
    alert("请先选中一个知识点。");
    return;
  }
  if (state.reflectionScoringScope) {
    alert("当前已有 AI 评分任务进行中，请等待完成后再继续。");
    return;
  }
  state.reflectionScoringScope = `node:${node.id}`;
  renderAll();
  renderAnalyticsPage();
  try {
    await apiFetch("/api/reflections/score-pending", {
      method: "POST",
      body: JSON.stringify({ nodeId: node.id }),
    });
    await refreshServerState();
    renderAll();
    renderAnalyticsPage();
    alert("当前知识点待评分记录已完成 AI 评分。");
  } catch (error) {
    alert(error.message || "评分失败。");
  } finally {
    state.reflectionScoringScope = "";
    renderAll();
    renderAnalyticsPage();
  }
}

async function scoreAllPendingReflections() {
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user)) return;
  if (!isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  if (state.reflectionScoringScope) {
    alert("当前已有 AI 评分任务进行中，请等待完成后再继续。");
    return;
  }
  state.reflectionScoringScope = "all";
  renderAll();
  renderAnalyticsPage();
  try {
    const payload = await apiFetch("/api/reflections/score-pending", { method: "POST", body: JSON.stringify({}) });
    await refreshServerState();
    renderAll();
    renderAnalyticsPage();
    alert(`批量评分完成，本次处理 ${payload?.scoredCount ?? payload?.updatedCount ?? payload?.updated ?? 0} 条记录。`);
  } catch (error) {
    alert(error.message || "评分失败。");
  } finally {
    state.reflectionScoringScope = "";
    renderAll();
    renderAnalyticsPage();
  }
}

async function scorePendingSubmissions(type) {
  if (state.reviewScoringType) {
    alert("当前已有评分任务正在进行中，请稍后再试。");
    return;
  }
  state.reviewScoringType = type;
  renderReviewPage();
  try {
    await apiFetch(`/api/submissions/${type}/score-pending`, {
      method: "POST",
      body: JSON.stringify({ nodeId: getSelectedNode()?.id || "" }),
    });
    await refreshServerState();
    renderAll();
    renderReviewPage();
  } catch (error) {
    alert(cleanRequestError(error, "批量 AI 评分失败。", `/api/submissions/${type}/score-pending`));
  } finally {
    state.reviewScoringType = "";
    renderReviewPage();
  }
}

async function scoreSubmissionByType(type, id) {
  try {
    await apiFetch(`/api/submissions/${type}/${encodeURIComponent(id)}/ai-score`, { method: "POST" });
    await refreshServerState();
    renderAll();
    renderReviewPage();
  } catch (error) {
    alert(cleanRequestError(error, "AI评分失败。", `/api/submissions/${type}/${id}/ai-score`));
  }
}

function openManualReviewWindow(type, id) {
  if (type === "assignment" || type === "report") {
    localStorage.setItem(
      "hv_sim_manual_review_target_v1",
      JSON.stringify({ type, id, openedAt: Date.now() }),
    );
    window.open("./review-editor.html", "_blank", "noopener");
    return;
  }
  const score = window.prompt("请输入本次手动评分总分（0-100）：", "");
  if (score == null) return;
  const targetPath =
    type === "reflection"
      ? `/api/reflections/${encodeURIComponent(id)}/manual-score`
      : `/api/submissions/${type}/${encodeURIComponent(id)}/manual-score`;
  apiFetch(targetPath, {
    method: "POST",
    body: JSON.stringify({ directScore: Number(score), annotations: [] }),
  })
    .then(async () => {
      await refreshServerState();
      renderAll();
      renderReviewPage();
    })
    .catch((error) => {
      alert(cleanRequestError(error, "手动评分失败。"));
    });
}

async function publishProject(type, nodeId) {
  const node = graph.nodeById.get(nodeId);
  const titleInput = document.getElementById(`${type}ProjectTitleInput`);
  const contentInput = document.getElementById(`${type}ProjectContentInput`);
  const visibleInput = document.getElementById(`${type}ProjectVisibleInput`);
  const fileInput = document.getElementById(`${type}ProjectFileInput`);
  const title = titleInput?.value.trim() || "";
  if (!title) {
    alert("标题不能为空。");
    return;
  }
  try {
    const attachments = await collectSelectedFiles(fileInput);
    await apiFetch(`/api/projects/${type}`, {
      method: "POST",
      body: JSON.stringify({
        nodeId,
        nodeName: node?.name || "",
        title,
        content: contentInput?.value.trim() || "",
        visible: visibleInput?.checked !== false,
        attachments,
      }),
    });
    if (titleInput) titleInput.value = "";
    if (contentInput) contentInput.value = "";
    if (fileInput) fileInput.value = "";
    await refreshServerState();
    renderAll();
    renderReviewPage();
  } catch (error) {
    alert(cleanRequestError(error, "发布失败。", `/api/projects/${type}`));
  }
}

function openProjectSubmit(projectType, projectId) {
  localStorage.setItem("hv_sim_project_submit_target_v1", JSON.stringify({ type: projectType, id: projectId, openedAt: Date.now() }));
  window.open("./project-submit.html", "_blank", "noopener");
}

function getReviewExportRecord(type, id) {
  return getReviewCategoryItems(type).find((item) => item.id === id) || null;
}

function buildReviewExportBaseName(type, id) {
  const item = getReviewExportRecord(type, id);
  const studentId = String(item?.studentId || "未填写学号").trim() || "未填写学号";
  const studentName = String(item?.studentName || "未命名").trim() || "未命名";
  const stageLabel =
    type === "reflection"
      ? "虚拟仿真"
      : type === "quiz"
        ? "线上测试"
        : type === "assignment"
          ? "课程作业"
          : "课程报告";
  return `${studentId}-${studentName}-${stageLabel}`;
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

function getReviewAttachmentHref(attachment) {
  const value = String(attachment?.url || "").trim();
  if (!value) return "";
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) return value;
  return `./${encodeURI(value.replace(/^\.?\//, ""))}`;
}

function clampReviewExportScore(value) {
  const score = Number(value);
  if (!Number.isFinite(score)) return null;
  return Math.max(0, Math.min(100, score));
}

function drawReviewExportCheck(page, x, y, size, color) {
  page.drawLine({
    start: { x: x - size * 0.35, y: y - size * 0.02 },
    end: { x: x - size * 0.08, y: y - size * 0.34 },
    thickness: 2.2,
    color,
  });
  page.drawLine({
    start: { x: x - size * 0.08, y: y - size * 0.34 },
    end: { x: x + size * 0.42, y: y + size * 0.26 },
    thickness: 2.2,
    color,
  });
}

function drawReviewExportCross(page, x, y, size, color) {
  page.drawLine({
    start: { x: x - size * 0.32, y: y - size * 0.32 },
    end: { x: x + size * 0.32, y: y + size * 0.32 },
    thickness: 2.1,
    color,
  });
  page.drawLine({
    start: { x: x - size * 0.32, y: y + size * 0.32 },
    end: { x: x + size * 0.32, y: y - size * 0.32 },
    thickness: 2.1,
    color,
  });
}

function drawReviewExportHalf(page, x, y, size, color) {
  drawReviewExportCheck(page, x, y, size, color);
  page.drawLine({
    start: { x: x - size * 0.34, y: y + size * 0.34 },
    end: { x: x + size * 0.34, y: y + size * 0.34 },
    thickness: 1.9,
    color,
  });
}

async function ensurePdfLibReady() {
  if (window.PDFLib?.PDFDocument) return window.PDFLib;
  const existing = document.querySelector('script[data-pdf-lib-loader="review-export"]');
  if (existing) {
    await new Promise((resolve, reject) => {
      if (window.PDFLib?.PDFDocument) {
        resolve();
        return;
      }
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", () => reject(new Error("PDF 导出组件加载失败。")), { once: true });
    });
    if (window.PDFLib?.PDFDocument) return window.PDFLib;
  }
  await new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "./pdf-lib.min.js?v=20260424-review-export-1";
    script.dataset.pdfLibLoader = "review-export";
    script.onload = resolve;
    script.onerror = () => reject(new Error("PDF 导出组件加载失败。"));
    document.head.appendChild(script);
  });
  if (!window.PDFLib?.PDFDocument) {
    throw new Error("当前页面未成功加载 PDF 导出组件。");
  }
  return window.PDFLib;
}

async function exportReviewedSubmissionPdfInBrowser(type, id, previewPayload = null) {
  const preview =
    previewPayload ||
    (await apiFetch(`/api/submissions/${type}/${encodeURIComponent(id)}/preview`));
  const primaryAttachment = preview?.primaryAttachment || null;
  const attachmentExt = String(preview?.attachmentExt || primaryAttachment?.ext || "").toLowerCase();
  if (attachmentExt !== ".pdf" || !primaryAttachment?.url) {
    throw new Error("当前提交没有可导出的 PDF 附件。");
  }

  const pdfLib = await ensurePdfLibReady();
  const response = await fetch(getReviewAttachmentHref(primaryAttachment), {
    headers: getSession() ? { Authorization: `Bearer ${getSession()}` } : {},
  });
  if (!response.ok) {
    throw new Error("无法读取原始 PDF 文件。");
  }
  const bytes = await response.arrayBuffer();
  const pdfDoc = await pdfLib.PDFDocument.load(bytes);
  const pages = pdfDoc.getPages();
  const font = await pdfDoc.embedFont(pdfLib.StandardFonts.Helvetica);
  const colors = {
    orange: pdfLib.rgb(0.85, 0.45, 0.05),
    red: pdfLib.rgb(0.88, 0.17, 0.17),
    blue: pdfLib.rgb(0.12, 0.36, 0.82),
    white: pdfLib.rgb(1, 1, 1),
  };
  const annotations = Array.isArray(preview?.review?.annotations) ? preview.review.annotations : [];

  annotations.forEach((item) => {
    const page = pages[Math.max(0, (Number(item?.page) || 1) - 1)];
    if (!page) return;
    const width = page.getWidth();
    const height = page.getHeight();
    const x = ((Number(item?.x) || 0) / 100) * width;
    const y = height - ((Number(item?.y) || 0) / 100) * height;

    if (item?.kind === "underline") {
      const endX = (((Number(item?.x) || 0) + (Number(item?.width) || 0)) / 100) * width;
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

    if (item?.kind === "score") {
      page.drawCircle({
        x,
        y,
        size: 16,
        color: colors.white,
        borderColor: colors.orange,
        borderWidth: 1.6,
        opacity: 0.96,
      });
      page.drawText(String(Number(item?.scoreValue) || 0), {
        x: x - 7,
        y: y - 4,
        size: 12,
        font,
        color: colors.orange,
      });
      return;
    }

    if (item?.kind === "correct") drawReviewExportCheck(page, x, y, 22, colors.orange);
    if (item?.kind === "wrong") drawReviewExportCross(page, x, y, 18, colors.red);
    if (item?.kind === "half") drawReviewExportHalf(page, x, y, 18, colors.blue);
  });

  const firstPage = pages[0];
  const annotationScore = annotations.reduce(
    (sum, item) => sum + (String(item?.kind || "") === "score" ? Number(item?.scoreValue) || 0 : 0),
    0,
  );
  const finalScore =
    clampReviewExportScore(preview?.review?.directScore) ??
    clampReviewExportScore(preview?.score?.totalScore) ??
    clampReviewExportScore(annotationScore) ??
    0;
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
    firstPage.drawText(`Total ${finalScore}`, {
      x: firstPage.getWidth() - 118,
      y: firstPage.getHeight() - 30,
      size: 10,
      font,
      color: colors.blue,
    });
  }

  const outBytes = await pdfDoc.save();
  const objectUrl = URL.createObjectURL(new Blob([outBytes], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `${buildReviewExportBaseName(type, id)}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

async function downloadApiFile(path, fallbackName) {
  const headers = {};
  const token = getSession();
  if (token) headers.Authorization = `Bearer ${token}`;
  let lastError = null;
  const triedBases = [];

  for (const base of getApiBaseCandidates()) {
    const url = `${base}${path}`;
    triedBases.push(base);
    try {
      const response = await fetch(url, { headers });
      if (response.ok) {
        localStorage.setItem(API_BASE_CACHE_KEY, base);
        const blob = await response.blob();
        const downloadName = parseContentDispositionFilename(response.headers.get("content-disposition")) || fallbackName;
        const objectUrl = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = downloadName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        return;
      }
      const contentType = response.headers.get("content-type") || "";
      const payload = contentType.includes("application/json") ? await response.json() : await response.text();
      if (isNginx404Html(payload)) {
        continue;
      }
      lastError = new Error((payload && typeof payload === "object" && (payload.detail || payload.error)) || String(payload || `请求失败（${response.status}）`));
    } catch (error) {
      lastError = error;
    }
  }

  throw new Error(cleanRequestError(lastError, "导出失败。", path || triedBases.join("、")));
}

async function exportReviewedSubmission(type, id) {
  const route = `/api/submissions/${type}/${encodeURIComponent(id)}/export`;
  const baseName = buildReviewExportBaseName(type, id);
  try {
    let preview = null;
    try {
      preview = await apiFetch(`/api/submissions/${type}/${encodeURIComponent(id)}/preview`);
    } catch {}
    const attachmentExt = String(preview?.attachmentExt || preview?.primaryAttachment?.ext || "").toLowerCase();
    if (attachmentExt === ".pdf") {
      try {
        await exportReviewedSubmissionPdfInBrowser(type, id, preview);
        return;
      } catch (error) {
        console.warn("Browser PDF export failed, falling back to server export.", error);
      }
    }
    await downloadApiFile(route, `${baseName}.${attachmentExt === ".pdf" ? "pdf" : "html"}`);
  } catch (error) {
    alert(cleanRequestError(error, "导出失败。"));
  }
}

async function exportReviewHtml(type, id) {
  const route =
    type === "reflection"
      ? `/api/reflections/${encodeURIComponent(id)}/export`
      : `/api/quizzes/attempts/${encodeURIComponent(id)}/export`;
  try {
    await downloadApiFile(route, `${buildReviewExportBaseName(type, id)}.html`);
  } catch (error) {
    alert(cleanRequestError(error, "导出失败。", route));
  }
}

async function exportAllReviewDocs() {
  const reflectionItems = getReviewCategoryItems("reflection");
  const quizItems = getReviewCategoryItems("quiz");
  const assignmentItems = getReviewCategoryItems("assignment");
  const reportItems = getReviewCategoryItems("report");
  const tasks = [
    ...reflectionItems.map((item) => ({ type: "reflection", id: item.id })),
    ...quizItems.map((item) => ({ type: "quiz", id: item.id })),
    ...assignmentItems.map((item) => ({ type: "assignment", id: item.id })),
    ...reportItems.map((item) => ({ type: "report", id: item.id })),
  ];
  if (!tasks.length) {
    alert("当前没有可导出的批阅文档。");
    return;
  }
  for (const task of tasks) {
    if (task.type === "assignment" || task.type === "report") {
      await exportReviewedSubmission(task.type, task.id);
    } else {
      await exportReviewHtml(task.type, task.id);
    }
    await new Promise((resolve) => window.setTimeout(resolve, 180));
  }
}

async function deleteReflectionScore(reflectionId) {
  if (!reflectionId || !isAccountApproved()) return;
  const confirmed = window.confirm("确定删除该学生的虚拟仿真成绩吗？删除后该学生可重新提交对应实验心得。");
  if (!confirmed) return;
  try {
    await apiFetch(`/api/reflections/${encodeURIComponent(reflectionId)}`, { method: "DELETE" });
    await refreshServerState();
    renderAll();
    renderTeacherPanel();
    renderAnalyticsPage();
    renderReviewPage();
    alert("虚拟仿真成绩已删除。");
  } catch (error) {
    alert(cleanRequestError(error, "删除虚拟仿真成绩失败。", "/api/reflections"));
  }
}

async function deleteQuizAttempt(attemptId) {
  if (!attemptId || !isAccountApproved()) return;
  const confirmed = window.confirm("确定删除该学生的测试成绩吗？删除后该学生可重新作答该测试。");
  if (!confirmed) return;
  try {
    await apiFetch(`/api/quizzes/attempts/${encodeURIComponent(attemptId)}`, { method: "DELETE" });
    await refreshServerState();
    renderAll();
    renderTeacherPanel();
    renderAnalyticsPage();
    renderReviewPage();
    alert("线上测试记录已删除。");
  } catch (error) {
    alert(cleanRequestError(error, "删除测试成绩失败。", "/api/quizzes/attempts"));
  }
}

async function deleteSubmissionRecord(type, submissionId) {
  if (!submissionId || !isAccountApproved()) return;
  const label = type === "report" ? "课程报告" : "课程作业";
  const confirmed = window.confirm(`确定删除该学生的${label}记录吗？删除后该学生可重新提交对应项目。`);
  if (!confirmed) return;
  try {
    await apiFetch(`/api/submissions/${type}/${encodeURIComponent(submissionId)}`, { method: "DELETE" });
    await refreshServerState();
    renderAll();
    renderTeacherPanel();
    renderAnalyticsPage();
    renderReviewPage();
    alert(`${label}记录已删除。`);
  } catch (error) {
    alert(cleanRequestError(error, `删除${label}记录失败。`, `/api/submissions/${type}/${encodeURIComponent(submissionId)}`));
  }
}

async function downloadReport(nodeId = "") {
  if (!isAccountApproved()) {
    alert(approvedOnlyMessage());
    return;
  }
  try {
    const suffix = nodeId ? `?nodeId=${encodeURIComponent(nodeId)}` : "";
    const blob = await apiFetch(`/api/reports/scores${suffix}`);
    const filename = nodeId ? `${getSelectedNode()?.name || "知识点"}-实验得分.csv` : "高电压技术实验得分汇总.csv";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    alert("成绩导出成功。");
  } catch (error) {
    alert(error.message || "导出失败。");
  }
}

function exportAllScores() {
  downloadReport("");
}

function exportSelectedNodeScores() {
  const node = getSelectedNode();
  if (!node) {
    alert("请先选中一个知识点。");
    return;
  }
  downloadReport(node.id);
}

async function clearStudentData() {
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user)) return;
  if (!isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  if (user.role !== "admin") {
    alert("只有管理员可以清除本学期学生数据，教师账号不能执行该操作。");
    return;
  }
  const firstConfirm = window.confirm("该操作将清除后端已保存的学生账号、实验开展记录、实验心得、评分与测试记录，且无法恢复。是否继续？");
  if (!firstConfirm) return;
  const secondConfirm = window.confirm("请再次确认：这会影响本学期所有学生数据汇总，确定立即清除吗？");
  if (!secondConfirm) return;
  const adminPassword = window.prompt("请输入管理员密码进行确认：", "");
  if (!adminPassword) return;
  try {
    await apiFetch("/api/students/data", { method: "DELETE", body: JSON.stringify({ adminPassword }) });
    clearAnalyticsCache();
    await refreshServerState();
    renderAll();
    renderAnalyticsPage();
    renderReviewPage();
    renderApprovalPage();
    alert("学生数据已清除。");
  } catch (error) {
    alert(error.message || "清除失败。");
  }
}

async function summarizeAIUsage() {
  if (state.aiUsageSummaryStreaming) return;
  state.aiUsageSummaryStreaming = true;
  state.aiUsageSummary = "";
  state.aiUsageSummaryReasoning = "";
  renderAnalyticsPage();
  const reasoning = createReasoningSimulator(
    [
      "正在整理近阶段学生 AI 答疑记录。",
      "正在归纳提问较集中的知识点与高频困惑。",
      "正在生成教学建议与课堂跟进重点。",
    ],
    (text) => {
      state.aiUsageSummaryReasoning = text;
      renderAnalyticsPage();
    },
    850,
  );
  try {
    await streamJsonSse("/api/ai/usage-summary-stream", { method: "POST" }, ({ eventName, data }) => {
      if (eventName === "chunk") {
        state.aiUsageSummary += getStreamChunkText(data);
        renderAnalyticsPage();
      } else if (eventName === "error") {
        throw new Error(String(data?.detail || data?.error || "AI 答疑统计总结失败。"));
      } else if (eventName === "done") {
        if (!state.aiUsageSummary.trim()) state.aiUsageSummary = getStreamChunkText(data) || "AI 未返回总结内容。";
        reasoning.finish("总结完成，思考过程已自动收起。");
        state.aiUsageSummaryStreaming = false;
        renderAnalyticsPage();
      }
    });
  } catch (error) {
    reasoning.fail();
    state.aiUsageSummaryStreaming = false;
    renderAnalyticsPage();
    alert(cleanRequestError(error, "AI 答疑统计总结失败。", "/api/ai/usage-summary-stream"));
  }
}

async function summarizeLearning() {
  if (state.learningAISummaryStreaming) return;
  state.learningAISummaryStreaming = true;
  state.learningAISummary = "";
  state.learningAISummaryReasoning = "";
  renderAnalyticsPage();
  const reasoning = createReasoningSimulator(
    [
      "正在汇总测试、虚拟实验、心得与答疑数据。",
      "正在识别参与度偏低的学生、班级与知识点。",
      "正在生成后续教学干预建议。",
    ],
    (text) => {
      state.learningAISummaryReasoning = text;
      renderAnalyticsPage();
    },
    850,
  );
  try {
    await streamJsonSse("/api/learning/ai-summary-stream", { method: "POST" }, ({ eventName, data }) => {
      if (eventName === "chunk") {
        state.learningAISummary += getStreamChunkText(data);
        renderAnalyticsPage();
      } else if (eventName === "error") {
        throw new Error(String(data?.detail || data?.error || "AI 学情分析失败。"));
      } else if (eventName === "done") {
        if (!state.learningAISummary.trim()) state.learningAISummary = getStreamChunkText(data) || "AI 未返回学情分析内容。";
        reasoning.finish("分析完成，思考过程已自动收起。");
        state.learningAISummaryStreaming = false;
        renderAnalyticsPage();
      }
    });
  } catch (error) {
    reasoning.fail();
    state.learningAISummaryStreaming = false;
    renderAnalyticsPage();
    alert(cleanRequestError(error, "AI 学情分析失败。", "/api/learning/ai-summary-stream"));
  }
}

function resetAIConversation() {
  state.aiMessages = [];
  aiQuestionInput.value = "";
  setMessage(aiMessage, "");
  renderAIChat();
}

function openAIAssistantForUser() {
  const user = getCurrentUser();
  const userKey = user?.id || "guest";
  const defaultMode = getDefaultAIChatMode(user);
  if (user?.role === "student" || state.aiSessionUserId !== userKey) {
    state.aiMessages = [];
  }
  if (user?.role === "student" || state.aiSessionUserId !== userKey || !state.aiChatMode) {
    setAIChatMode(defaultMode, { skipRender: true });
  } else {
    setAIChatMode(state.aiChatMode, { skipRender: true });
  }
  state.aiSessionUserId = userKey;
  renderAIConfig();
  renderAIChat();
  setMessage(aiMessage, "");
  openModal(aiModal);
}

async function sendAIQuestion() {
  const user = getCurrentUser();
  if (!user || !isAccountApproved(user)) {
    setMessage(aiMessage, approvedOnlyMessage(), "error");
    return;
  }
  const chatMode = getAIChatMode();
  const question = aiQuestionInput.value.trim();
  if (!question) {
    setMessage(aiMessage, "请输入问题后再发送。", "error");
    return;
  }
  const node = getSelectedNode();
  state.aiMessages.push({ role: "user", content: question });
  const outboundMessages = [...state.aiMessages];
  const assistantMessage = { role: "assistant", content: "", reasoning: "", preview: "", streaming: true };
  state.aiMessages.push(assistantMessage);
  renderAIChat();
  aiQuestionInput.value = "";
  setMessage(aiMessage, "AI 正在流式生成回答…");
  try {
    let finalModel = "";
    let finalReply = "";
    await apiStream(
      "/api/ai/chat-stream",
      {
        method: "POST",
        body: JSON.stringify({
          chatMode,
          messages: outboundMessages,
          nodeContext: node ? { id: node.id, name: node.name, description: node.description || "", objective: node.objective || "" } : null,
        }),
      },
      (eventName, payload) => {
        if (eventName === "chunk" && payload?.content) {
          assistantMessage.preview += payload.content;
          renderAIChat();
        }
        if (eventName === "done") {
          finalModel = payload?.model || "";
          finalReply = payload?.reply || "";
        }
      },
    );
    assistantMessage.content = finalReply || assistantMessage.preview;
    assistantMessage.streaming = false;
    renderAIChat();
    setMessage(aiMessage, `已完成回答${finalModel ? `，当前使用模型：${finalModel}` : ""}；本次模式：${chatMode === "fast" ? "极速模式" : "标准模式"}`);
    await refreshServerState();
  } catch (error) {
    if (!assistantMessage.preview) {
      state.aiMessages = state.aiMessages.filter((item) => item !== assistantMessage);
      renderAIChat();
    } else {
      assistantMessage.content = `${assistantMessage.preview}\n\n（流式输出中断，请稍后重试。）`;
      assistantMessage.streaming = false;
      renderAIChat();
    }
    setMessage(aiMessage, cleanRequestError(error, "AI 回答失败。", "/api/ai/chat-stream"), "error");
  }
}

async function saveAISettingsFromForm() {
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user) || !isAccountApproved(user)) {
    setMessage(aiMessage, "只有已审核通过的管理员或教师账号可以修改 AI 接口设置。", "error");
    return;
  }
  try {
    await apiFetch("/api/config/ai", {
      method: "PUT",
      body: JSON.stringify({
        baseUrl: aiBaseUrlInput.value.trim(),
        model: aiModelInput.value.trim(),
        apiKey: aiApiKeyInput.value.trim(),
      }),
    });
    setMessage(aiMessage, "教师端 AI 接口设置已保存，审核通过的学生端现在可通过后端统一使用。");
    renderAIConfig();
  } catch (error) {
    setMessage(aiMessage, cleanRequestError(error, "保存失败。", "/api/config/ai"), "error");
  }
}


async function handleLogin(event) {
  event.preventDefault();
  const formData = new FormData(loginForm);
  try {
    const payload = await apiFetch("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        role: String(formData.get("role") || ""),
        username: String(formData.get("username") || "").trim(),
        password: String(formData.get("password") || "").trim(),
      }),
    });
    setSession(payload.token);
    closeModal(authModal);
    loginForm.reset();
    await refreshServerState();
    renderAIConfig();
    renderAll();
    setMessage(authMessage, "");
    if (payload.user && payload.user.approved === false) {
      alert("账号已登录，但尚未通过教师审核；审核前只能浏览知识图谱和资料。");
    }
  } catch (error) {
    setMessage(authMessage, cleanRequestError(error, "登录失败。", "/api/auth/login"), "error");
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const formData = new FormData(registerForm);
  const role = String(formData.get("role") || "student");
  const className = getRegisterClassValue(formData);
  const studentId = String(formData.get("student_id") || formData.get("studentId") || "").trim();
  if (role === "student" && (!className || !studentId)) {
    setMessage(authMessage, "学生注册时必须填写班级和学号。", "error");
    return;
  }
  try {
    await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        role,
        username: String(formData.get("username") || "").trim(),
        password: String(formData.get("password") || "").trim(),
        name: String(formData.get("name") || "").trim(),
        className,
        studentId,
        email: String(formData.get("email") || "").trim(),
      }),
    });
    registerForm.reset();
    if (registerRole) registerRole.value = "student";
    const classSelect = document.getElementById("registerClassSelect");
    if (classSelect) classSelect.value = "实验班";
    updateRegisterClassUI();
    updateRegisterRoleUI();
    closeModal(authModal);
    await refreshServerState();
    renderAIConfig();
    alert("注册申请已提交，需教师审核通过后才能使用实验、心得、AI 与管理功能。审核前可浏览知识图谱和资料。");
    setMessage(authMessage, "");
  } catch (error) {
    setMessage(authMessage, cleanRequestError(error, "注册失败。", "/api/auth/register"), "error");
  }
}

function openForgotPasswordModal() {
  closeModal(authModal);
  forgotPasswordForm?.reset();
  setMessage(forgotPasswordMessage, "");
  openModal(forgotPasswordModal);
}

async function sendPasswordResetCode() {
  const formData = new FormData(forgotPasswordForm);
  try {
    const payload = await apiFetch("/api/auth/password-code", {
      method: "POST",
      body: JSON.stringify({
        role: String(formData.get("role") || "").trim(),
        username: String(formData.get("username") || "").trim(),
        email: String(formData.get("email") || "").trim(),
      }),
    });
    if (payload.delivery === "debug" && payload.debugCode) {
      setMessage(forgotPasswordMessage, `邮件服务尚未配置完成，当前调试验证码：${payload.debugCode}。服务器配置 SMTP 后将自动改为发邮件。`, "error");
      return;
    }
    setMessage(forgotPasswordMessage, "验证码已发送到注册邮箱，请查收后回填。");
  } catch (error) {
    setMessage(forgotPasswordMessage, cleanRequestError(error, "验证码发送失败。", "/api/auth/password-code"), "error");
  }
}

async function handleForgotPassword(event) {
  event.preventDefault();
  const formData = new FormData(forgotPasswordForm);
  try {
    await apiFetch("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({
        role: String(formData.get("role") || "").trim(),
        username: String(formData.get("username") || "").trim(),
        email: String(formData.get("email") || "").trim(),
        code: String(formData.get("code") || "").trim(),
        newPassword: String(formData.get("new_password") || formData.get("newPassword") || "").trim(),
      }),
    });
    setMessage(forgotPasswordMessage, "密码已修改，请返回登录并使用新密码。");
    window.setTimeout(() => {
      closeModal(forgotPasswordModal);
      openModal(authModal);
    }, 800);
  } catch (error) {
    setMessage(forgotPasswordMessage, cleanRequestError(error, "密码重置失败。", "/api/auth/reset-password"), "error");
  }
}

async function logout() {
  try {
    await apiFetch("/api/auth/logout", { method: "POST" });
  } catch (error) {}
  clearSession();
  state.currentUser = null;
  state.reflections = [];
  state.launches = [];
  state.quizAttempts = [];
  state.aiUsage = [];
  state.pendingUsers = [];
  state.aiConfig = { configured: false, baseUrl: "", model: "", canEdit: false };
  renderAIConfig();
  renderAll();
}

async function approveUser(userId) {
  if (!userId || !isAccountApproved()) return;
  try {
    await apiFetch(`/api/users/${encodeURIComponent(userId)}/approve`, { method: "POST" });
    await refreshServerState();
    renderAll();
    renderApprovalPage();
    alert("账号已审核通过。");
  } catch (error) {
    alert(cleanRequestError(error, "审核失败。"));
  }
}

async function approveAllStudents() {
  if (!isAccountApproved()) return;
  const pendingStudentCount = getPendingUsers().filter((item) => item.role === "student").length;
  if (!pendingStudentCount) {
    alert("当前没有待审核学生。");
    return;
  }
  const confirmed = window.confirm(`确定一键通过 ${pendingStudentCount} 个待审核学生账号吗？`);
  if (!confirmed) return;
  try {
    const payload = await apiFetch("/api/users/approve-students", { method: "POST" });
    await refreshServerState();
    renderAll();
    renderApprovalPage();
    alert(`已通过 ${payload.approvedCount || 0} 个学生账号。`);
  } catch (error) {
    alert(cleanRequestError(error, "一键审核学生失败。"));
  }
}

async function rejectUser(userId) {
  if (!userId || !isAccountApproved()) return;
  const confirmed = window.confirm("确定删除这个待审核账号吗？删除后该账号需要重新注册。");
  if (!confirmed) return;
  try {
    await apiFetch(`/api/users/${encodeURIComponent(userId)}/reject`, { method: "POST" });
    await refreshServerState();
    renderAll();
    renderApprovalPage();
    alert("待审核账号已删除。");
  } catch (error) {
    alert(cleanRequestError(error, "删除失败。"));
  }
}

function wireAuthOverrideEvents() {
  const interceptClick = (element, handler) => {
    element?.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        handler(event);
      },
      true,
    );
  };

  authTabLogin?.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      forceAuthTab("login");
    },
    true,
  );
  authTabRegister?.addEventListener(
    "click",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      forceAuthTab("register");
    },
    true,
  );
  loginForm?.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      handleLogin(event);
    },
    true,
  );
  registerForm?.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      handleRegister(event);
    },
    true,
  );
  registerRole?.addEventListener("change", () => {
    updateRegisterRoleUI();
    updateRegisterClassUI();
  });
  document.getElementById("registerClassSelect")?.addEventListener("change", updateRegisterClassUI);
  forgotPasswordForm?.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      handleForgotPassword(event);
    },
    true,
  );
  interceptClick(forgotPasswordBtn, openForgotPasswordModal);
  interceptClick(sendResetCodeBtn, sendPasswordResetCode);
  interceptClick(saveAiConfigBtn, saveAISettingsFromForm);
  interceptClick(aiAssistantBtn, openAIAssistantForUser);
  interceptClick(sendAiQuestionBtn, sendAIQuestion);
  interceptClick(resetAiChatBtn, resetAIConversation);
  aiModeSelect?.addEventListener("change", () => {
    setAIChatMode(aiModeSelect.value);
  });
  interceptClick(scorePendingBtn, scoreAllPendingReflections);
  interceptClick(exportScoresBtn, exportAllScores);
  interceptClick(clearStudentDataBtn, clearStudentData);
  interceptClick(approvalPageBtn, openApprovalPage);
  interceptClick(analyticsPageBtn, openAnalyticsPage);
  interceptClick(reviewPageBtn, openReviewPage);
  detailPanel?.addEventListener(
    "click",
    (event) => {
      const actionButton = event.target.closest("[data-action]");
      if (!actionButton) return;
      if (actionButton.dataset.action === "open-resource") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const node = graph.nodeById.get(actionButton.dataset.nodeId);
        const kind = actionButton.dataset.resourceKind;
        const index = Number(actionButton.dataset.resourceIndex || 0);
        const openMode = actionButton.dataset.openMode || "browser";
        if (node) openResource(node, kind, index, openMode);
      } else if (actionButton.dataset.action === "load-quiz") {
        event.preventDefault();
        event.stopImmediatePropagation();
        loadQuiz(actionButton.dataset.nodeId, actionButton.dataset.quizIndex);
      } else if (actionButton.dataset.action === "submit-quiz") {
        event.preventDefault();
        event.stopImmediatePropagation();
        submitQuiz();
      } else if (actionButton.dataset.action === "submit-reflection") {
        event.preventDefault();
        event.stopImmediatePropagation();
        submitReflection();
      } else if (actionButton.dataset.action === "save-node-extra") {
        event.preventDefault();
        event.stopImmediatePropagation();
        saveNodeExtra(actionButton.dataset.section, actionButton.dataset.nodeId);
      } else if (actionButton.dataset.action === "update-node-extra") {
        event.preventDefault();
        event.stopImmediatePropagation();
        updateNodeExtra(actionButton.dataset.nodeId, actionButton.dataset.section, actionButton.dataset.entryId);
      } else if (actionButton.dataset.action === "toggle-node-extra-edit") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setNodeExtraEditState(actionButton.dataset.section, actionButton.dataset.entryId, !getNodeExtraEditState(actionButton.dataset.section, actionButton.dataset.entryId));
        renderDetails();
      } else if (actionButton.dataset.action === "export-node-extra-section") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const node = getSelectedNode();
        if (node) exportNodeExtraSection(node, actionButton.dataset.section);
      } else if (actionButton.dataset.action === "delete-node-extra") {
        event.preventDefault();
        event.stopImmediatePropagation();
        deleteNodeExtra(actionButton.dataset.nodeId, actionButton.dataset.section, actionButton.dataset.entryId);
      } else if (actionButton.dataset.action === "delete-reflection") {
        event.preventDefault();
        event.stopImmediatePropagation();
        deleteReflectionScore(actionButton.dataset.reflectionId);
      } else if (actionButton.dataset.action === "publish-project") {
        event.preventDefault();
        event.stopImmediatePropagation();
        publishProject(actionButton.dataset.projectType, actionButton.dataset.nodeId);
      } else if (actionButton.dataset.action === "toggle-project-edit") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setProjectEditState(actionButton.dataset.projectType, actionButton.dataset.projectId, !getProjectEditState(actionButton.dataset.projectType, actionButton.dataset.projectId));
        renderDetails();
      } else if (actionButton.dataset.action === "update-project") {
        event.preventDefault();
        event.stopImmediatePropagation();
        updateProject(actionButton.dataset.projectType, actionButton.dataset.projectId);
      } else if (actionButton.dataset.action === "delete-project") {
        event.preventDefault();
        event.stopImmediatePropagation();
        deleteProject(actionButton.dataset.projectType, actionButton.dataset.projectId);
      } else if (actionButton.dataset.action === "open-project-submit") {
        event.preventDefault();
        event.stopImmediatePropagation();
        openProjectSubmit(actionButton.dataset.projectType, actionButton.dataset.projectId);
      } else if (actionButton.dataset.action === "switch-detail-tab") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const node = getSelectedNode();
        if (!node) return;
        setDetailTab(node.id, actionButton.dataset.tab || "docs");
        renderDetails();
      }
    },
    true,
  );
  teacherPanel?.addEventListener(
    "click",
    (event) => {
      const actionButton = event.target.closest("[data-action]");
      if (!actionButton) return;
      if (actionButton.dataset.action === "delete-reflection") {
        event.preventDefault();
        event.stopImmediatePropagation();
        deleteReflectionScore(actionButton.dataset.reflectionId);
      } else if (actionButton.dataset.action === "delete-quiz-attempt") {
        event.preventDefault();
        event.stopImmediatePropagation();
        deleteQuizAttempt(actionButton.dataset.attemptId);
      } else if (actionButton.dataset.action === "score-reflection") {
        event.preventDefault();
        event.stopImmediatePropagation();
        scoreReflectionById(actionButton.dataset.reflectionId);
      }
    },
    true,
  );
  teacherPanel?.addEventListener("change", (event) => {
    if (event.target?.id === "analysisStudentSelect") {
      state.analysisStudentId = event.target.value;
      renderTeacherPanel();
    }
  });
  analyticsPageContent?.addEventListener("change", (event) => {
    if (event.target?.id === "analysisStudentSelect") {
      state.analysisStudentId = event.target.value;
      renderAnalyticsPage();
    }
  });
  analyticsPageContent?.addEventListener(
    "click",
    (event) => {
      const actionButton = event.target.closest("[data-action]");
      if (!actionButton) return;
      if (actionButton.dataset.action === "summarize-ai-usage") {
        event.preventDefault();
        event.stopImmediatePropagation();
        summarizeAIUsage();
      } else if (actionButton.dataset.action === "summarize-learning") {
        event.preventDefault();
        event.stopImmediatePropagation();
        summarizeLearning();
      }
    },
    true,
  );
  reviewPageContent?.addEventListener(
    "click",
    (event) => {
      const actionButton = event.target.closest("[data-action]");
      if (!actionButton) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (actionButton.dataset.action === "switch-review-section") {
        state.reviewSection = actionButton.dataset.section || "reflection";
        renderReviewPage();
      } else if (actionButton.dataset.action === "score-submission-ai-batch") {
        if (actionButton.dataset.scoreType === "reflection") scoreAllPendingReflections();
        else scorePendingSubmissions(actionButton.dataset.scoreType);
      } else if (actionButton.dataset.action === "score-submission-ai") {
        if (actionButton.dataset.scoreType === "reflection") scoreReflectionById(actionButton.dataset.id);
        else scoreSubmissionByType(actionButton.dataset.scoreType, actionButton.dataset.id);
      } else if (actionButton.dataset.action === "delete-review-record") {
        if (actionButton.dataset.scoreType === "reflection") deleteReflectionScore(actionButton.dataset.id);
        else if (actionButton.dataset.scoreType === "quiz") deleteQuizAttempt(actionButton.dataset.id);
        else if (actionButton.dataset.scoreType === "assignment" || actionButton.dataset.scoreType === "report") deleteSubmissionRecord(actionButton.dataset.scoreType, actionButton.dataset.id);
      } else if (actionButton.dataset.action === "manual-review") {
        openManualReviewWindow(actionButton.dataset.scoreType, actionButton.dataset.id);
      } else if (actionButton.dataset.action === "export-review-doc") {
        if (actionButton.dataset.scoreType === "assignment" || actionButton.dataset.scoreType === "report") {
          exportReviewedSubmission(actionButton.dataset.scoreType, actionButton.dataset.id);
        } else {
          exportReviewHtml(actionButton.dataset.scoreType, actionButton.dataset.id);
        }
      } else if (actionButton.dataset.action === "export-reviewed-submission") {
        exportReviewedSubmission(actionButton.dataset.scoreType, actionButton.dataset.id);
      } else if (actionButton.dataset.action === "export-all-review-docs") {
        exportAllReviewDocs();
      } else if (actionButton.dataset.action === "export-all-review-scores") {
        exportAllScores();
      } else if (actionButton.dataset.action === "clear-student-data-secure") {
        clearStudentData();
      }
    },
    true,
  );
  approvalPageContent?.addEventListener(
    "click",
    (event) => {
      const actionButton = event.target.closest("[data-action]");
      if (!actionButton) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (actionButton.dataset.action === "approve-user") {
        approveUser(actionButton.dataset.userId);
      } else if (actionButton.dataset.action === "approve-all-students") {
        approveAllStudents();
      } else if (actionButton.dataset.action === "reject-user") {
        rejectUser(actionButton.dataset.userId);
      }
    },
    true,
  );
  document.querySelectorAll('[data-close-modal="approval"], [data-close-modal="analytics"], [data-close-modal="review"], [data-close-modal="forgot-password"], [data-close-modal="ai"]').forEach((button) => {
    button.addEventListener(
      "click",
      (event) => {
        event.preventDefault();
        event.stopImmediatePropagation();
        if (button.dataset.closeModal === "approval") closeModal(approvalModal);
        if (button.dataset.closeModal === "analytics") closeModal(analyticsModal);
        if (button.dataset.closeModal === "review") closeModal(reviewModal);
        if (button.dataset.closeModal === "forgot-password") closeModal(forgotPasswordModal);
        if (button.dataset.closeModal === "ai") closeModal(aiModal);
      },
      true,
    );
  });
  forceAuthTab(state.authTab === "register" ? "register" : "login");
  updateRegisterClassUI();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", wireAuthOverrideEvents, { once: true });
} else {
  wireAuthOverrideEvents();
}

const NODE_ANALYTICS_STORAGE_KEY = "hv_sim_node_analytics_payload_v2";
const FLOATING_AI_POSITION_KEY = "hv_sim_floating_ai_position_v1";

function getApprovedStudents() {
  if (Array.isArray(state.students) && state.students.length) return state.students;
  const user = getCurrentUser();
  return user && isAccountApproved(user) ? [user] : [];
}

const __baseRefreshServerState = refreshServerState;
refreshServerState = async function refreshServerStateWithStudents() {
  try {
    const payload = await apiFetch("/api/bootstrap");
    state.currentUser = payload.user || null;
    state.reflections = Array.isArray(payload.reflections) ? payload.reflections : [];
    state.launches = Array.isArray(payload.launches) ? payload.launches : [];
    state.quizAttempts = Array.isArray(payload.quizAttempts) ? payload.quizAttempts : [];
    state.aiUsage = Array.isArray(payload.aiUsage) ? payload.aiUsage : [];
    state.pendingUsers = Array.isArray(payload.pendingUsers) ? payload.pendingUsers : [];
    state.students = Array.isArray(payload.students) ? payload.students : [];
    state.nodeExtras = payload.nodeExtras && typeof payload.nodeExtras === "object" ? payload.nodeExtras : {};
    state.assignmentProjects = Array.isArray(payload.assignmentProjects) ? payload.assignmentProjects : [];
    state.reportProjects = Array.isArray(payload.reportProjects) ? payload.reportProjects : [];
    state.assignmentSubmissions = Array.isArray(payload.assignmentSubmissions) ? payload.assignmentSubmissions : [];
    state.reportSubmissions = Array.isArray(payload.reportSubmissions) ? payload.reportSubmissions : [];
    state.nodeLayouts = normalizeNodeLayoutState(payload.nodeLayouts);
    state.aiConfig = payload.aiConfig || { configured: false, baseUrl: "", model: "", canEdit: false };
  } catch (error) {
    clearSession();
    state.currentUser = null;
    state.reflections = [];
    state.launches = [];
    state.quizAttempts = [];
    state.aiUsage = [];
    state.pendingUsers = [];
    state.students = [];
    state.nodeExtras = {};
    state.assignmentProjects = [];
    state.reportProjects = [];
    state.assignmentSubmissions = [];
    state.reportSubmissions = [];
    state.nodeLayouts = emptyNodeLayoutState();
    state.aiConfig = { configured: false, baseUrl: "", model: "", canEdit: false };
  }
};

function getNodeScope(node) {
  if (!node) return [];
  const queue = [node];
  const result = [];
  const seen = new Set();
  while (queue.length) {
    const current = queue.shift();
    if (!current || seen.has(current.id)) continue;
    seen.add(current.id);
    result.push(current);
    (current.children || []).forEach((childId) => {
      const child = graph.nodeById.get(childId);
      if (child) queue.push(child);
    });
  }
  return result;
}

function buildScopeResources(node) {
  const scopeNodes = node ? getNodeScope(node) : graph.nodes.slice();
  const scopeIds = new Set(scopeNodes.map((item) => item.id));
  const scopeNames = new Set(scopeNodes.map((item) => normalizeMetricMatchValue(item.name)).filter(Boolean));
  const quizResources = [];
  const simResources = [];
  const assignmentResources = [];
  const reportResources = [];

  scopeNodes.forEach((item) => {
    getNodeQuizzes(item).forEach((quiz, index) => {
      quizResources.push({
        nodeId: item.id,
        nodeName: item.name,
        key: `${item.id}::quiz::${quiz.url || index}`,
        name: quiz.name || `测试${index + 1}`,
        url: quiz.url || "",
      });
    });
    (Array.isArray(item.sims) ? item.sims : []).forEach((sim, index) => {
      simResources.push({
        nodeId: item.id,
        nodeName: item.name,
        key: `${item.id}::sim::${sim.url || index}`,
        name: sim.name || `浠跨湡${index + 1}`,
        url: sim.url || "",
      });
    });
    getNodeAssignments(item).forEach((project, index) => {
      if (project.visible === false) return;
      assignmentResources.push({
        nodeId: item.id,
        nodeName: item.name,
        key: `${item.id}::assignment::${project.id || index}`,
        name: project.title || `作业${index + 1}`,
        url: project.id || "",
      });
    });
    getNodeReports(item).forEach((project, index) => {
      if (project.visible === false) return;
      reportResources.push({
        nodeId: item.id,
        nodeName: item.name,
        key: `${item.id}::report::${project.id || index}`,
        name: project.title || `报告${index + 1}`,
        url: project.id || "",
      });
    });
  });

  const ensureLegacyResource = (list, resource) => {
    if (!resource?.key) return;
    if (list.some((item) => item.key === resource.key)) return;
    list.push(resource);
  };
  const inScope = (record) => recordWithinNodeScope(record, scopeIds, scopeNames);

  latestQuizAttempts(getQuizAttempts())
    .filter(inScope)
    .forEach((item) => {
      const url = String(item.quizUrl || "").trim();
      const name = String(item.quizName || "历史线上测试").trim();
      if (!url && !name) return;
      ensureLegacyResource(quizResources, {
        nodeId: item.nodeId || "",
        nodeName: item.nodeName || "",
        key: `${item.nodeId || item.nodeName || "legacy"}::quiz::${url || name}`,
        name,
        url,
      });
    });

  [...getReflections(), ...getLaunches()]
    .filter(inScope)
    .forEach((item) => {
      const url = String(item.simUrl || "").trim();
      const name = String(item.simName || "历史虚拟仿真").trim();
      if (!url && !name) return;
      ensureLegacyResource(simResources, {
        nodeId: item.nodeId || "",
        nodeName: item.nodeName || "",
        key: `${item.nodeId || item.nodeName || "legacy"}::sim::${url || name}`,
        name,
        url,
      });
    });

  getAssignmentSubmissions()
    .filter(inScope)
    .forEach((item) => {
      const projectId = String(item.projectId || "").trim();
      const title = String(item.projectTitle || "历史课程作业").trim();
      if (!projectId && !title) return;
      ensureLegacyResource(assignmentResources, {
        nodeId: item.nodeId || "",
        nodeName: item.nodeName || "",
        key: `${item.nodeId || item.nodeName || "legacy"}::assignment::${projectId || title}`,
        name: title,
        url: projectId,
      });
    });

  getReportSubmissions()
    .filter(inScope)
    .forEach((item) => {
      const projectId = String(item.projectId || "").trim();
      const title = String(item.projectTitle || "历史课程报告").trim();
      if (!projectId && !title) return;
      ensureLegacyResource(reportResources, {
        nodeId: item.nodeId || "",
        nodeName: item.nodeName || "",
        key: `${item.nodeId || item.nodeName || "legacy"}::report::${projectId || title}`,
        name: title,
        url: projectId,
      });
    });

  return { scopeNodes, scopeIds, quizResources, simResources, assignmentResources, reportResources };
}

function buildLatestLaunchMap(scopeIds) {
  const map = new Map();
  (Array.isArray(state.launches) ? state.launches : []).forEach((item) => {
    if (!scopeIds.has(item.nodeId)) return;
    const key = `${item.userId}::${item.nodeId}::${item.simUrl}`;
    const previous = map.get(key);
    if (!previous || new Date(previous.createdAt || 0) <= new Date(item.createdAt || 0)) {
      map.set(key, item);
    }
  });
  return map;
}

function average(values) {
  if (!values.length) return null;
  return values.reduce((sum, item) => sum + item, 0) / values.length;
}

function formatPercentValue(value, options = {}) {
  if (value == null || Number.isNaN(value)) return options.emptyLabel || "无";
  return `${(value * 100).toFixed(1)}%`;
}

function buildScoreHistogram(records) {
  const bins = [
    { label: "0-59", min: 0, max: 0.6, count: 0 },
    { label: "60-69", min: 0.6, max: 0.7, count: 0 },
    { label: "70-79", min: 0.7, max: 0.8, count: 0 },
    { label: "80-89", min: 0.8, max: 0.9, count: 0 },
    { label: "90-100", min: 0.9, max: 1.000001, count: 0 },
  ];
  if (!records.length) {
    return bins.map((item) => ({ ...item, ratio: 0 }));
  }
  records.forEach((value) => {
    const score = Math.max(0, Math.min(1, Number(value) || 0));
    const target = bins.find((bin) => score >= bin.min && score < bin.max) || bins[bins.length - 1];
    target.count += 1;
  });
  return bins.map((item) => ({ ...item, ratio: item.count / records.length }));
}

function normalizeScoreRatio(score, totalScore) {
  const scoreValue = Number(score);
  const totalValue = Number(totalScore);
  if (!Number.isFinite(scoreValue)) return null;
  if (Number.isFinite(totalValue) && totalValue > 0) {
    return Math.max(0, Math.min(1, scoreValue / totalValue));
  }
  if (scoreValue >= 0 && scoreValue <= 100) {
    return Math.max(0, Math.min(1, scoreValue / 100));
  }
  return null;
}

function getQuizScoreRatio(record) {
  return normalizeScoreRatio(record?.score, record?.totalScore ?? record?.maxScore);
}

function getReflectionScoreRatio(record) {
  return normalizeScoreRatio(record?.score?.totalScore, 100);
}

function getSubmissionScoreRatio(record) {
  return normalizeScoreRatio(record?.score?.totalScore, 100);
}

function formatScoreDisplay(score, totalScore, emptyLabel = "未评分") {
  const scoreValue = Number(score);
  const totalValue = Number(totalScore);
  if (!Number.isFinite(scoreValue)) return emptyLabel;
  const scoreText = Number.isInteger(scoreValue) ? String(scoreValue) : scoreValue.toFixed(1);
  if (Number.isFinite(totalValue) && totalValue > 0) {
    const totalText = Number.isInteger(totalValue) ? String(totalValue) : totalValue.toFixed(1);
    return `${scoreText}/${totalText}`;
  }
  return scoreText;
}

function normalizeMetricMatchValue(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^\.?\//, "")
    .replace(/\\/g, "/")
    .replace(/\s+/g, "");
}

function buildMetricMatchCandidates(record, fields) {
  return [...new Set(fields.map((field) => normalizeMetricMatchValue(record?.[field])).filter(Boolean))];
}

function recordWithinNodeScope(record, scopeIds, scopeNames) {
  if (!record || typeof record !== "object") return false;
  if (record.nodeId && scopeIds.has(record.nodeId)) return true;
  const nodeName = normalizeMetricMatchValue(record.nodeName);
  return Boolean(nodeName && scopeNames.has(nodeName));
}

function findScopedResourceMatch(resources, record, options = {}) {
  const nodeId = String(record?.nodeId || "").trim();
  const nodeName = normalizeMetricMatchValue(record?.nodeName);
  const scopedResources = resources.filter((item) => {
    if (nodeId && item.nodeId === nodeId) return true;
    return Boolean(nodeName && normalizeMetricMatchValue(item.nodeName) === nodeName);
  });
  const candidates = scopedResources.length ? scopedResources : resources;
  if (!candidates.length) return null;

  const urlCandidates = buildMetricMatchCandidates(record, options.urlFields || []);
  if (urlCandidates.length) {
    const exactUrlMatch = candidates.find((item) => {
      const resourceUrl = normalizeMetricMatchValue(item.url);
      return resourceUrl && urlCandidates.includes(resourceUrl);
    });
    if (exactUrlMatch) return exactUrlMatch;
  }

  const nameCandidates = buildMetricMatchCandidates(record, options.nameFields || []);
  if (nameCandidates.length) {
    const exactNameMatch = candidates.find((item) => {
      const resourceName = normalizeMetricMatchValue(item.name);
      return resourceName && nameCandidates.includes(resourceName);
    });
    if (exactNameMatch) return exactNameMatch;
  }

  if (candidates.length === 1) return candidates[0];
  return null;
}

function matchScopedRecords(records, resources, options = {}) {
  return records
    .map((record) => {
      const resource = findScopedResourceMatch(resources, record, options);
      return resource ? { ...record, __resourceKey: resource.key } : null;
    })
    .filter(Boolean);
}

function dedupeLatestScopedRecords(records) {
  const map = new Map();
  records.forEach((item) => {
    const key = `${item.userId}::${item.__resourceKey}`;
    const previous = map.get(key);
    const previousTime = new Date(previous?.updatedAt || previous?.createdAt || 0).getTime();
    const currentTime = new Date(item.updatedAt || item.createdAt || 0).getTime();
    if (!previous || currentTime >= previousTime) {
      map.set(key, item);
    }
  });
  return [...map.values()];
}

function buildNodeMetrics(node) {
  const { scopeNodes, scopeIds, quizResources, simResources, assignmentResources, reportResources } = buildScopeResources(node);
  const scopeNames = new Set(scopeNodes.map((item) => normalizeMetricMatchValue(item.name)).filter(Boolean));
  const students = getApprovedStudents();
  const studentIds = new Set(students.map((item) => item.id));
  const latestAttempts = latestQuizAttempts(getQuizAttempts()).filter((item) => recordWithinNodeScope(item, scopeIds, scopeNames) && (!studentIds.size || studentIds.has(item.userId)));
  const latestLaunchMap = buildLatestLaunchMap(scopeIds);
  const launches = [...latestLaunchMap.values()].filter((item) => recordWithinNodeScope(item, scopeIds, scopeNames) && (!studentIds.size || studentIds.has(item.userId)));
  const reflections = getReflections().filter((item) => recordWithinNodeScope(item, scopeIds, scopeNames) && (!studentIds.size || studentIds.has(item.userId)));
  const assignmentSubmissions = getAssignmentSubmissions().filter((item) => recordWithinNodeScope(item, scopeIds, scopeNames) && (!studentIds.size || studentIds.has(item.userId)));
  const reportSubmissions = getReportSubmissions().filter((item) => recordWithinNodeScope(item, scopeIds, scopeNames) && (!studentIds.size || studentIds.has(item.userId)));

  const quizCompletions = dedupeLatestScopedRecords(
    matchScopedRecords(latestAttempts, quizResources, {
      urlFields: ["quizUrl"],
      nameFields: ["quizName"],
    }),
  );
  const simLaunchMatches = matchScopedRecords(launches, simResources, {
    urlFields: ["simUrl"],
    nameFields: ["simName"],
  });
  const simReflectionMatches = matchScopedRecords(reflections, simResources, {
    urlFields: ["simUrl"],
    nameFields: ["simName"],
  });
  const simCompletions = dedupeLatestScopedRecords([...simLaunchMatches, ...simReflectionMatches]);
  const assignmentCompletions = dedupeLatestScopedRecords(
    matchScopedRecords(assignmentSubmissions, assignmentResources, {
      urlFields: ["projectId"],
      nameFields: ["projectTitle", "title"],
    }),
  );
  const reportCompletions = dedupeLatestScopedRecords(
    matchScopedRecords(reportSubmissions, reportResources, {
      urlFields: ["projectId"],
      nameFields: ["projectTitle", "title"],
    }),
  );

  const simScoredRecords = dedupeLatestScopedRecords(
    matchScopedRecords(
      reflections.filter((item) => item.score?.totalScore != null),
      simResources,
      {
        urlFields: ["simUrl"],
        nameFields: ["simName"],
      },
    ),
  );
  const assignmentScoredRecords = assignmentCompletions.filter((item) => item.score?.totalScore != null);
  const reportScoredRecords = reportCompletions.filter((item) => item.score?.totalScore != null);

  const quizScores = quizCompletions.map(getQuizScoreRatio).filter((item) => item != null);
  const simScores = simScoredRecords.map(getReflectionScoreRatio).filter((item) => item != null);
  const assignmentScores = assignmentScoredRecords.map(getSubmissionScoreRatio).filter((item) => item != null);
  const reportScores = reportScoredRecords.map(getSubmissionScoreRatio).filter((item) => item != null);

  const totalQuizSlots = students.length * quizResources.length;
  const totalSimSlots = students.length * simResources.length;
  const totalAssignmentSlots = students.length * assignmentResources.length;
  const totalReportSlots = students.length * reportResources.length;
  const quizCompletion = totalQuizSlots ? quizCompletions.length / totalQuizSlots : null;
  const simCompletion = totalSimSlots ? simCompletions.length / totalSimSlots : null;
  const assignmentCompletion = totalAssignmentSlots ? assignmentCompletions.length / totalAssignmentSlots : null;
  const reportCompletion = totalReportSlots ? reportCompletions.length / totalReportSlots : null;
  const totalActivitySlots = totalQuizSlots + totalSimSlots + totalAssignmentSlots + totalReportSlots;
  const completedActivitySlots = quizCompletions.length + simCompletions.length + assignmentCompletions.length + reportCompletions.length;
  const overallCompletion = totalActivitySlots ? completedActivitySlots / totalActivitySlots : null;

  const nodeHasTasks = Boolean(quizResources.length || simResources.length || assignmentResources.length || reportResources.length);
  const allMasteryRatios = [...quizScores, ...simScores, ...assignmentScores, ...reportScores];
  const overallMastery = !nodeHasTasks ? null : allMasteryRatios.length ? average(allMasteryRatios) : 0;
  const quizMastery = quizResources.length ? (quizScores.length ? average(quizScores) : 0) : null;
  const simMastery = simResources.length ? (simScores.length ? average(simScores) : 0) : null;
  const assignmentMastery = assignmentResources.length ? (assignmentScores.length ? average(assignmentScores) : 0) : null;
  const reportMastery = reportResources.length ? (reportScores.length ? average(reportScores) : 0) : null;

  const quizStudentScores = [];
  const simStudentScores = [];
  const assignmentStudentScores = [];
  const reportStudentScores = [];
  const studentDetails = [];
  students.forEach((student) => {
    const studentQuizRecords = quizCompletions.filter((item) => item.userId === student.id);
    const studentSimCompletionRecords = simCompletions.filter((item) => item.userId === student.id);
    const studentReflectionRecords = simScoredRecords.filter((item) => item.userId === student.id);
    const studentAssignmentRecords = assignmentCompletions.filter((item) => item.userId === student.id);
    const studentReportRecords = reportCompletions.filter((item) => item.userId === student.id);
    const studentAssignmentScoredRecords = assignmentScoredRecords.filter((item) => item.userId === student.id);
    const studentReportScoredRecords = reportScoredRecords.filter((item) => item.userId === student.id);
    const quizValues = studentQuizRecords.map(getQuizScoreRatio).filter((item) => item != null);
    const simValues = studentReflectionRecords.map(getReflectionScoreRatio).filter((item) => item != null);
    const assignmentValues = studentAssignmentScoredRecords.map(getSubmissionScoreRatio).filter((item) => item != null);
    const reportValues = studentReportScoredRecords.map(getSubmissionScoreRatio).filter((item) => item != null);
    const quizCompletionRate = quizResources.length ? studentQuizRecords.length / quizResources.length : null;
    const simCompletionRate = simResources.length ? studentSimCompletionRecords.length / simResources.length : null;
    const assignmentCompletionRate = assignmentResources.length ? studentAssignmentRecords.length / assignmentResources.length : null;
    const reportCompletionRate = reportResources.length ? studentReportRecords.length / reportResources.length : null;
    const studentTotalSlots = quizResources.length + simResources.length + assignmentResources.length + reportResources.length;
    const studentCompletedSlots = studentQuizRecords.length + studentSimCompletionRecords.length + studentAssignmentRecords.length + studentReportRecords.length;
    const masterySources = [...quizValues, ...simValues, ...assignmentValues, ...reportValues];
    const detail = {
      userId: student.id,
      className: student.className || "",
      studentName: student.name || student.username || "瀛︾敓",
      studentId: student.studentId || "",
      completion: studentTotalSlots ? studentCompletedSlots / studentTotalSlots : null,
      mastery: studentTotalSlots ? (masterySources.length ? average(masterySources) : 0) : null,
      quizScore: quizResources.length ? (quizValues.length ? average(quizValues) : 0) : null,
      simScore: simResources.length ? (simValues.length ? average(simValues) : 0) : null,
      assignmentScore: assignmentResources.length ? (assignmentValues.length ? average(assignmentValues) : 0) : null,
      reportScore: reportResources.length ? (reportValues.length ? average(reportValues) : 0) : null,
      quizCompletion: quizCompletionRate,
      simCompletion: simCompletionRate,
      assignmentCompletion: assignmentCompletionRate,
      reportCompletion: reportCompletionRate,
    };
    studentDetails.push(detail);
    if (quizValues.length) quizStudentScores.push(average(quizValues));
    if (simValues.length) simStudentScores.push(average(simValues));
    if (assignmentValues.length) assignmentStudentScores.push(average(assignmentValues));
    if (reportValues.length) reportStudentScores.push(average(reportValues));
  });

  return {
    nodeId: node?.id || "__all__",
    nodeName: node?.name || "课程整体",
    scopeSize: scopeNodes.length,
    studentCount: students.length,
    quizCount: quizResources.length,
    simCount: simResources.length,
    assignmentCount: assignmentResources.length,
    reportCount: reportResources.length,
    nodeHasTasks,
    overall: {
      completion: overallCompletion,
      mastery: overallMastery,
    },
    quiz: {
      completion: quizCompletion,
      mastery: quizMastery,
      histogram: buildScoreHistogram(quizStudentScores),
      participantCount: quizStudentScores.length,
    },
    sim: {
      completion: simCompletion,
      mastery: simMastery,
      histogram: buildScoreHistogram(simStudentScores),
      participantCount: simStudentScores.length,
    },
    assignment: {
      completion: assignmentCompletion,
      mastery: assignmentMastery,
      histogram: buildScoreHistogram(assignmentStudentScores),
      participantCount: assignmentStudentScores.length,
    },
    report: {
      completion: reportCompletion,
      mastery: reportMastery,
      histogram: buildScoreHistogram(reportStudentScores),
      participantCount: reportStudentScores.length,
    },
    totalSlots: totalActivitySlots,
    completedSlots: completedActivitySlots,
    studentDetails,
    classNames: [...new Set(studentDetails.map((item) => item.className).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-Hans-CN")),
  };
}

function getSelectedMetrics() {
  return buildNodeMetrics(getSelectedNode());
}

function renderMetricCircle(label, value, options = {}) {
  const noData = value == null || Number.isNaN(value);
  const fill = noData ? 0 : Math.max(0, Math.min(1, value));
  const displayValue = noData ? (options.emptyLabel || "无") : `${(fill * 100).toFixed(1)}%`;
  const badgeClass = options.theme === "green" ? "metric-ring--green" : options.theme === "blue" ? "metric-ring--blue" : "";
  return `
    <button class="metric-widget ${options.compact ? "metric-widget--compact" : ""}" type="button" data-action="${escapeHtml(options.action || "open-node-analytics")}">
      <span class="metric-ring ${badgeClass}" style="--metric-fill:${fill}">
        <span class="metric-ring__shell">
          <span class="metric-ring__wave"></span>
          <span class="metric-ring__value">${displayValue}</span>
        </span>
      </span>
      <span class="metric-widget__label">${escapeHtml(label)}：<strong>${displayValue}</strong></span>
    </button>
  `;
}

function renderGraphMetricPanel() {
  document.querySelector("#graphMetricsPanel")?.remove();
}

async function saveNodeExtra(section, nodeId) {
  if (!hasTeacherNodeEditor()) {
    alert("仅教师端和管理员端可维护该内容。");
    return;
  }
  const title = document.getElementById(`${section}TitleInput`)?.value.trim() || "";
  const content = section === "docs" ? "" : document.getElementById(`${section}ContentInput`)?.value.trim() || "";
  const fileInput = document.getElementById(`${section}FileInput`);
  const selectedFiles = [...(fileInput?.files || [])];
  if (section === "docs" && !selectedFiles.length) {
    alert("课程资源至少需要上传一个附件。");
    return;
  }
  if (!title && !content && !selectedFiles.length) {
    alert("请至少填写标题、内容或上传附件。");
    return;
  }
  try {
    let payload = null;
    if (section === "docs") {
      const formData = new FormData();
      formData.append("nodeId", nodeId);
      formData.append("section", section);
      formData.append("title", title);
      formData.append("content", content);
      selectedFiles.forEach((file) => formData.append("attachments", file));
      try {
        payload = await apiFetch("/api/node-extras", {
          method: "POST",
          body: formData,
        });
      } catch (error) {
        const message = String(error?.message || error || "");
        if (/至少需要上传一个附件|请至少填写标题、内容或上传附件/i.test(message)) {
          const attachments = await collectSelectedFiles(fileInput);
          payload = await apiFetch("/api/node-extras", {
            method: "POST",
            body: JSON.stringify({
              nodeId,
              section,
              title,
              content,
              attachments,
            }),
          });
        } else {
          throw error;
        }
      }
    } else {
      const attachments = await collectSelectedFiles(fileInput);
      payload = await apiFetch("/api/node-extras", {
        method: "POST",
        body: JSON.stringify({
          nodeId,
          section,
          title,
          content,
          attachments,
        }),
      });
    }
    state.nodeExtras = payload.nodeExtras || state.nodeExtras || {};
    const titleInput = document.getElementById(`${section}TitleInput`);
    const contentInput = document.getElementById(`${section}ContentInput`);
    if (titleInput) titleInput.value = "";
    if (contentInput) contentInput.value = "";
    if (fileInput) fileInput.value = "";
    renderAll();
  } catch (error) {
    alert(cleanRequestError(error, "保存失败。", "/api/node-extras"));
  }
}

async function deleteNodeExtra(nodeId, section, entryId) {
  if (!hasTeacherNodeEditor()) {
    alert("仅教师端和管理员端可维护该内容。");
    return;
  }
  const sectionLabel = section === "docs" ? "课程资源" : section === "ideology" ? "课程思政" : "学科前沿";
  const confirmed = window.confirm(`确定删除这条${sectionLabel}吗？删除后学生端将无法继续查看。`);
  if (!confirmed) return;
  try {
    const payload = await apiFetch(`/api/node-extras/${encodeURIComponent(nodeId)}/${encodeURIComponent(section)}/${encodeURIComponent(entryId)}`, {
      method: "DELETE",
    });
    state.nodeExtras = payload.nodeExtras || state.nodeExtras || {};
    renderAll();
  } catch (error) {
    alert(cleanRequestError(error, "删除失败。", "/api/node-extras"));
  }
}

function getNodeExtraEditState(section, entryId) {
  state.nodeExtraEditing = state.nodeExtraEditing || {};
  return Boolean(state.nodeExtraEditing[`${section}:${entryId}`]);
}

function setNodeExtraEditState(section, entryId, editing) {
  state.nodeExtraEditing = state.nodeExtraEditing || {};
  const key = `${section}:${entryId}`;
  if (editing) state.nodeExtraEditing[key] = true;
  else delete state.nodeExtraEditing[key];
}

async function updateNodeExtra(nodeId, section, entryId) {
  if (!hasTeacherNodeEditor()) {
    alert("仅教师端和管理员端可维护该内容。");
    return;
  }
  const title = document.getElementById(`edit-${section}-title-${entryId}`)?.value.trim() || "";
  const content = section === "docs" ? "" : document.getElementById(`edit-${section}-content-${entryId}`)?.value.trim() || "";
  const filesInput = document.getElementById(`edit-${section}-files-${entryId}`);
  const files = filesInput?.files ? Array.from(filesInput.files) : [];
  if (section === "docs" && !title) {
    alert("课程资源标题不能为空。");
    return;
  }
  if (section !== "docs" && !title && !content && !files.length) {
    alert("请至少填写标题、内容或上传附件。");
    return;
  }
  try {
    const payload = await apiFetch(`/api/node-extras/${encodeURIComponent(nodeId)}/${encodeURIComponent(section)}/${encodeURIComponent(entryId)}`, {
      method: "PUT",
      body: JSON.stringify({ title, content, attachments: await readFilesAsDataUrls(files) }),
    });
    state.nodeExtras = payload.nodeExtras || state.nodeExtras || {};
    setNodeExtraEditState(section, entryId, false);
    renderAll();
  } catch (error) {
    alert(cleanRequestError(error, "更新失败。", "/api/node-extras"));
  }
}

function getProjectEditState(type, projectId) {
  state.projectEditing = state.projectEditing || {};
  return Boolean(state.projectEditing[`${type}:${projectId}`]);
}

function setProjectEditState(type, projectId, editing) {
  state.projectEditing = state.projectEditing || {};
  const key = `${type}:${projectId}`;
  if (editing) state.projectEditing[key] = true;
  else delete state.projectEditing[key];
}

async function updateProject(type, projectId) {
  if (!hasTeacherNodeEditor()) {
    alert("仅教师端和管理员端可维护该内容。");
    return;
  }
  const title = document.getElementById(`edit-project-title-${projectId}`)?.value.trim() || "";
  const content = document.getElementById(`edit-project-content-${projectId}`)?.value.trim() || "";
  const visible = Boolean(document.getElementById(`edit-project-visible-${projectId}`)?.checked);
  const files = await collectSelectedFiles(document.getElementById(`edit-project-files-${projectId}`));
  if (!title) {
    alert("标题不能为空。");
    return;
  }
  try {
    const payload = await apiFetch(`/api/projects/${encodeURIComponent(type)}/${encodeURIComponent(projectId)}`, {
      method: "PUT",
      body: JSON.stringify({
        title,
        content,
        visible,
        attachments: files,
      }),
    });
    if (type === "report") state.reportProjects = Array.isArray(payload.items) ? payload.items : state.reportProjects;
    else state.assignmentProjects = Array.isArray(payload.items) ? payload.items : state.assignmentProjects;
    setProjectEditState(type, projectId, false);
    renderAll();
  } catch (error) {
    alert(cleanRequestError(error, "更新失败。", `/api/projects/${type}`));
  }
}

async function deleteProject(type, projectId) {
  if (!hasTeacherNodeEditor()) {
    alert("仅教师端和管理员端可维护该内容。");
    return;
  }
  const confirmed = window.confirm(`确定删除这条${type === "report" ? "课程报告" : "课程作业"}吗？删除后学生端将无法继续查看与提交。`);
  if (!confirmed) return;
  try {
    const payload = await apiFetch(`/api/projects/${encodeURIComponent(type)}/${encodeURIComponent(projectId)}`, { method: "DELETE" });
    if (type === "report") state.reportProjects = Array.isArray(payload.items) ? payload.items : state.reportProjects;
    else state.assignmentProjects = Array.isArray(payload.items) ? payload.items : state.assignmentProjects;
    renderAll();
    renderReviewPage();
  } catch (error) {
    alert(cleanRequestError(error, "删除失败。", `/api/projects/${type}`));
  }
}

function downloadBlob(filename, content, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

function exportNodeExtraSection(node, section) {
  if (!hasTeacherNodeEditor()) {
    alert("仅教师端和管理员端可导出该内容。");
    return;
  }
  const label = section === "ideology" ? "课程思政" : "学科前沿";
  const items = section === "ideology" ? getNodeIdeologyEntries(node) : getNodeFrontierEntries(node);
  if (!items.length) {
    alert(`当前知识点暂无可导出的${label}内容。`);
    return;
  }
  const body = items
    .map((item, index) => {
      const attachments = asArray(item.attachments)
        .map((attachment, fileIndex) => `<li>${fileIndex + 1}. ${escapeHtml(attachment.name || "附件")}（${escapeHtml(absoluteResourceHref(attachment.url))}）</li>`)
        .join("");
      return `
        <h2>${index + 1}. ${escapeHtml(item.title || "未命名条目")}</h2>
        ${item.content ? `<p style="text-indent:2em;line-height:1.7;white-space:pre-wrap;">${escapeHtml(item.content)}</p>` : "<p>无正文内容。</p>"}
        ${attachments ? `<h3>附件</h3><ol>${attachments}</ol>` : "<p>无附件。</p>"}
      `;
    })
    .join("<hr>");
  const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>${escapeHtml(node.name)}-${label}</title></head><body style="font-family:'Microsoft YaHei','SimSun',sans-serif;padding:24px;color:#1f2f46;"><h1>${escapeHtml(node.name)}-${label}</h1>${body}</body></html>`;
  downloadBlob(`${node.name}-${label}.doc`, html, "application/msword;charset=utf-8");
}

const __baseGetNodeResourceBadges = getNodeResourceBadges;
getNodeResourceBadges = function getNodeResourceBadgesWithExtras(node) {
  const badges = __baseGetNodeResourceBadges(node).filter((item, index, list) => item.label !== "P" || list.findIndex((badge) => badge.label === "P") === index);
  if (getMergedDocs(node).length && !badges.some((item) => item.label === "P")) {
    badges.unshift({ label: "P", title: "课程资源", className: "resource-badge--ppt" });
  }
  const ideologyEntries = getNodeIdeologyEntries(node);
  const frontierEntries = getNodeFrontierEntries(node);
  if (getNodeAssignments(node).length) badges.push({ label: "Z", title: "课程作业", className: "resource-badge--assignment" });
  if (ideologyEntries.length) badges.push({ label: "S", title: "课程思政", className: "resource-badge--ideology" });
  if (frontierEntries.length) badges.push({ label: "Q", title: "学科前沿", className: "resource-badge--frontier" });
  return badges;
};

openResource = function openResourceWithExtras(node, kind, index, openMode = "browser") {
  const items = kind === TEXT.sim ? node.sims : getMergedDocs(node);
  const resource = items[index];
  if (!resource) return;
  const user = getCurrentUser();
  if (!user || !isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  if (kind === TEXT.sim) markSimLaunch(node, resource);
  const href = openMode === "office" ? officeHref(resource.url) : absoluteResourceHref(resource.url);
  openExternalHref(href);
  if (kind === TEXT.sim) renderDetails();
};

function setDetailTab(nodeId, tab) {
  state.detailTabs = state.detailTabs || {};
  state.detailTabs[nodeId] = tab;
}

function getDetailTab(nodeId) {
  state.detailTabs = state.detailTabs || {};
  return state.detailTabs[nodeId] || "docs";
}

function getNodeExtraBucket(nodeId) {
  const all = state.nodeExtras && typeof state.nodeExtras === "object" ? state.nodeExtras : {};
  const bucket = all[nodeId];
  return bucket && typeof bucket === "object" ? bucket : { docs: [], ideology: [], frontier: [] };
}

function normalizeNodeExtraEntryClient(entry) {
  if (!entry || typeof entry !== "object") return null;
  const attachments = asArray(entry.attachments)
    .filter((item) => item && typeof item === "object" && item.url)
    .map((item) => ({
      id: String(item.id || ""),
      name: String(item.name || item.title || item.url || "附件").trim(),
      url: String(item.url || "").trim(),
      type: String(item.type || "").trim(),
      ext: String(item.ext || "").trim(),
      createdAt: item.createdAt || "",
    }));
  return {
    id: String(entry.id || ""),
    title: String(entry.title || entry.name || "").trim(),
    content: String(entry.content || entry.description || entry.text || "").trim(),
    attachments,
    createdAt: entry.createdAt || "",
    createdBy: String(entry.createdBy || "").trim(),
  };
}

function getMergedDocs(node) {
  const bucket = getNodeExtraBucket(node.id);
  return [...(Array.isArray(node.docs) ? node.docs : []), ...asArray(bucket.docs)];
}

function isManualDocResource(node, item) {
  return asArray(getNodeExtraBucket(node.id).docs).some((doc) => String(doc?.id || "") === String(item?.id || ""));
}

function getNodeIdeologyEntries(node) {
  return asArray(getNodeExtraBucket(node.id).ideology)
    .map(normalizeNodeExtraEntryClient)
    .filter(Boolean);
}

function getNodeFrontierEntries(node) {
  return asArray(getNodeExtraBucket(node.id).frontier)
    .map(normalizeNodeExtraEntryClient)
    .filter(Boolean);
}

function hasTeacherNodeEditor() {
  const user = getCurrentUser();
  return Boolean(user && isPrivilegedUser(user) && isAccountApproved(user));
}

function fileAcceptText(section) {
  return section === "docs"
    ? ".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.txt,.mp4,.webm,.mov"
    : ".pdf,.ppt,.pptx,.doc,.docx,.txt,.mp4,.webm,.mov";
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, type: file.type, dataUrl: String(reader.result || "") });
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function collectSelectedFiles(input) {
  const files = [...(input?.files || [])];
  const results = [];
  for (const file of files) {
    results.push(await readFileAsDataUrl(file));
  }
  return results;
}

function renderNodeExtraList(title, items, emptyText) {
  const section = title === "课程思政" ? "ideology" : "frontier";
  const currentNodeId = getSelectedNode()?.id || "";
  if (!items.length) {
    return `<div class="detail-block"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(emptyText)}</p></div>`;
  }
  return `
    <div class="detail-block">
      <h3>${escapeHtml(title)}</h3>
      <div class="node-extra-list">
        ${items
          .map(
            (item) => `
              <article class="node-extra-item">
                <div class="node-extra-item__head">
                  <h4>${escapeHtml(item.title || "未命名条目")}</h4>
                  ${
                    hasTeacherNodeEditor()
                      ? `<div class="node-extra-item__actions">
                          <button class="mini-btn" type="button" data-action="toggle-node-extra-edit" data-node-id="${escapeHtml(currentNodeId)}" data-section="${section}" data-entry-id="${escapeHtml(item.id || "")}">${getNodeExtraEditState(section, item.id || "") ? "收起编辑" : "编辑"}</button>
                          <button class="mini-btn mini-btn--danger" type="button" data-action="delete-node-extra" data-node-id="${escapeHtml(currentNodeId)}" data-section="${section}" data-entry-id="${escapeHtml(item.id || "")}">删除</button>
                        </div>`
                      : ""
                  }
                </div>
                ${item.content ? `<div class="node-extra-item__content">${escapeHtml(item.content)}</div>` : ""}
                ${
                  asArray(item.attachments).length
                    ? `<div class="resource-list">
                        ${asArray(item.attachments)
                          .map(
                            (attachment, index) => `
                              <a class="resource-link" href="${escapeHtml(absoluteResourceHref(attachment.url))}" target="_blank" rel="noopener noreferrer">
                                <span class="resource-link__meta">
                                  <strong>${escapeHtml(attachment.name || `附件${index + 1}`)}</strong>
                                  <span>${escapeHtml(attachment.type || attachment.ext || "附件资源")}</span>
                                </span>
                                <small>查看</small>
                              </a>
                            `,
                          )
                          .join("")}
                      </div>`
                    : ""
                }
                ${
                  hasTeacherNodeEditor() && getNodeExtraEditState(section, item.id || "")
                    ? `<div class="detail-block node-extra-edit-form">
                        <label class="field">
                          <span>标题</span>
                          <input type="text" id="edit-${section}-title-${escapeHtml(item.id || "")}" value="${escapeHtml(item.title || "")}" placeholder="请输入标题">
                        </label>
                        <label class="field">
                          <span>内容</span>
                          <textarea id="edit-${section}-content-${escapeHtml(item.id || "")}" rows="6" placeholder="请输入正文内容">${escapeHtml(item.content || "")}</textarea>
                        </label>
                        <label class="field">
                          <span>追加附件</span>
                          <input type="file" id="edit-${section}-files-${escapeHtml(item.id || "")}" multiple accept="${fileAcceptText(section)}">
                        </label>
                        <div class="row-actions">
                          <button class="primary-btn" type="button" data-action="update-node-extra" data-node-id="${escapeHtml(currentNodeId)}" data-section="${section}" data-entry-id="${escapeHtml(item.id || "")}">保存修改</button>
                          <button class="ghost-btn" type="button" data-action="toggle-node-extra-edit" data-node-id="${escapeHtml(currentNodeId)}" data-section="${section}" data-entry-id="${escapeHtml(item.id || "")}">取消</button>
                        </div>
                      </div>`
                    : ""
                }
              </article>
            `,
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderTeacherExtraForm(node, section) {
  if (!hasTeacherNodeEditor()) return "";
  const sectionTitle = section === "docs" ? "添加课程资源" : section === "ideology" ? "添加课程思政" : "添加学科前沿";
  const hint = section === "docs" ? "可上传文档或视频，学生端可直接查看。" : "可填写标题、内容，并可附带文档或视频。正文默认首行缩进 2 字、接近 1.25 倍行距显示。";
  return `
    <div class="detail-block node-extra-form">
      <h3>${sectionTitle}</h3>
      <p class="muted-note">${hint}</p>
      <label class="field">
        <span>标题</span>
        <input type="text" id="${section}TitleInput" placeholder="请输入标题">
      </label>
      ${
        section === "docs"
          ? ""
          : `<label class="field">
              <span>内容</span>
              <textarea id="${section}ContentInput" rows="7" placeholder="请输入正文内容"></textarea>
            </label>`
      }
      <label class="field">
        <span>附件</span>
        <input type="file" id="${section}FileInput" multiple accept="${fileAcceptText(section)}">
      </label>
      <div class="row-actions">
        <button class="primary-btn" type="button" data-action="save-node-extra" data-section="${section}" data-node-id="${escapeHtml(node.id)}">保存${sectionTitle}</button>
      </div>
    </div>
  `;
}

function renderNodeCardOverview(node) {
  const metrics = buildNodeMetrics(node);
  const ideologyCount = getNodeIdeologyEntries(node).length;
  const frontierCount = getNodeFrontierEntries(node).length;
  const assignmentCount = getNodeAssignments(node).length;
  const reportCount = getNodeReports(node).length;
  return `
    <div class="knowledge-card">
      <div class="knowledge-card__hero">
        <div>
          <p class="knowledge-card__eyebrow">知识点概览</p>
          <h2 class="detail-title">${escapeHtml(node.name)}</h2>
        </div>
        <button class="knowledge-card__link" type="button" data-action="open-node-analytics">详情</button>
      </div>
      <div class="detail-meta">
        <span class="chip">${escapeHtml(levelLabel(node.level))}</span>
        ${node.tags.map((tag) => `<span class="chip chip--muted">${escapeHtml(tag)}</span>`).join("")}
      </div>
      <div class="resource-stat-row">
        <span>关联课程资源数：<strong>${getMergedDocs(node).length}</strong></span>
        <span>关联虚拟仿真数：<strong>${Array.isArray(node.sims) ? node.sims.length : 0}</strong></span>
        <span>关联测试数：<strong>${getNodeQuizzes(node).length}</strong></span>
        <span>课程作业数：<strong>${assignmentCount}</strong></span>
        <span>课程报告数：<strong>${reportCount}</strong></span>
        <span>课程思政数：<strong>${ideologyCount}</strong></span>
        <span>学科前沿数：<strong>${frontierCount}</strong></span>
      </div>
      <div class="overview-metrics">
        ${renderMetricCircle("平均完成率", metrics.overall.completion, { theme: "blue" })}
        ${renderMetricCircle("平均掌握率", metrics.overall.mastery, { theme: "green" })}
      </div>
      <div class="detail-block">
        <h3>${escapeHtml(TEXT.attr)}</h3>
        <ul>
          <li>${escapeHtml(TEXT.cognition)}: ${escapeHtml(node.cognition || TEXT.unmarked)}</li>
          <li>${escapeHtml(TEXT.category)}: ${escapeHtml(node.category || TEXT.unmarked)}</li>
          <li>${escapeHtml(TEXT.objective)}: ${escapeHtml(node.objective || TEXT.unmarked)}</li>
        </ul>
      </div>
      <div class="detail-block">
        <h3>${escapeHtml(TEXT.desc)}</h3>
        <p>${escapeHtml(node.description || "暂无说明。")}</p>
      </div>
    </div>
  `;
}

function renderDocCardSection(node) {
  const docs = getMergedDocs(node);
  return `
    <div class="detail-card-shell">
      <div class="detail-card-shell__head">
        <h3>课程资源</h3>
        <span>${docs.length} 项</span>
      </div>
      ${
        !docs.length
          ? `<div class="detail-block"><h3>${escapeHtml(TEXT.docsTitle)}</h3><p>${escapeHtml(TEXT.noResource)}</p></div>`
          : `
            <div class="detail-block">
              <h3>${escapeHtml(TEXT.docsTitle)}</h3>
              <div class="resource-list">
                ${docs
                  .map((item, index) => {
                    const extension = getFileExtension(item.url);
                    const isOfficeDoc = ["ppt", "pptx", "doc", "docx", "xls", "xlsx"].includes(extension);
                    const deleteButton =
                      isManualDocResource(node, item) && hasTeacherNodeEditor()
                        ? `<div class="node-extra-item__actions">
                            <button class="mini-btn" type="button" data-action="toggle-node-extra-edit" data-node-id="${escapeHtml(node.id)}" data-section="docs" data-entry-id="${escapeHtml(item.id || "")}">${getNodeExtraEditState("docs", item.id || "") ? "收起编辑" : "编辑"}</button>
                            <button class="mini-btn mini-btn--danger" type="button" data-action="delete-node-extra" data-node-id="${escapeHtml(node.id)}" data-section="docs" data-entry-id="${escapeHtml(item.id || "")}">删除</button>
                          </div>`
                        : "";
                    if (isOfficeDoc) {
                      return `
                        <div class="resource-link resource-link--doc">
                          <span class="resource-link__meta">
                            <strong>${escapeHtml(item.name || item.url || TEXT.doc)}</strong>
                            <span>可选择浏览器打开，或调用本机 Office 软件打开</span>
                          </span>
                          <div class="resource-link__actions">
                            <button class="mini-btn" type="button" data-action="open-resource" data-open-mode="browser" data-node-id="${escapeHtml(node.id)}" data-resource-index="${index}" data-resource-kind="${escapeHtml(TEXT.doc)}">浏览器打开</button>
                            <button class="mini-btn" type="button" data-action="open-resource" data-open-mode="office" data-node-id="${escapeHtml(node.id)}" data-resource-index="${index}" data-resource-kind="${escapeHtml(TEXT.doc)}">Office 打开</button>
                            ${deleteButton}
                          </div>
                        </div>
                        ${
                          isManualDocResource(node, item) && hasTeacherNodeEditor() && getNodeExtraEditState("docs", item.id || "")
                            ? `<div class="detail-block node-extra-edit-form">
                                <label class="field">
                                  <span>资源标题</span>
                                  <input type="text" id="edit-docs-title-${escapeHtml(item.id || "")}" value="${escapeHtml(item.name || "")}" placeholder="请输入资源标题">
                                </label>
                                <div class="row-actions">
                                  <button class="primary-btn" type="button" data-action="update-node-extra" data-node-id="${escapeHtml(node.id)}" data-section="docs" data-entry-id="${escapeHtml(item.id || "")}">保存修改</button>
                                  <button class="ghost-btn" type="button" data-action="toggle-node-extra-edit" data-node-id="${escapeHtml(node.id)}" data-section="docs" data-entry-id="${escapeHtml(item.id || "")}">取消</button>
                                </div>
                              </div>`
                            : ""
                        }
                      `;
                    }
                    return `
                      <div class="resource-link resource-link--doc">
                        <button
                          class="resource-link"
                          type="button"
                          data-action="open-resource"
                          data-open-mode="browser"
                          data-node-id="${escapeHtml(node.id)}"
                          data-resource-index="${index}"
                          data-resource-kind="${escapeHtml(TEXT.doc)}"
                        >
                          <span class="resource-link__meta">
                            <strong>${escapeHtml(item.name || item.url || TEXT.doc)}</strong>
                            <span>点击后打开文档资源</span>
                          </span>
                          <small>${escapeHtml(TEXT.doc)}</small>
                        </button>
                        ${deleteButton}
                      </div>
                      ${
                        isManualDocResource(node, item) && hasTeacherNodeEditor() && getNodeExtraEditState("docs", item.id || "")
                          ? `<div class="detail-block node-extra-edit-form">
                              <label class="field">
                                <span>资源标题</span>
                                <input type="text" id="edit-docs-title-${escapeHtml(item.id || "")}" value="${escapeHtml(item.name || "")}" placeholder="请输入资源标题">
                              </label>
                              <div class="row-actions">
                                <button class="primary-btn" type="button" data-action="update-node-extra" data-node-id="${escapeHtml(node.id)}" data-section="docs" data-entry-id="${escapeHtml(item.id || "")}">保存修改</button>
                                <button class="ghost-btn" type="button" data-action="toggle-node-extra-edit" data-node-id="${escapeHtml(node.id)}" data-section="docs" data-entry-id="${escapeHtml(item.id || "")}">取消</button>
                              </div>
                            </div>`
                          : ""
                      }
                    `;
                  })
                  .join("")}
              </div>
            </div>
          `
      }
      ${renderTeacherExtraForm(node, "docs")}
    </div>
  `;
}

function renderSimCardSection(node) {
  return `
    <div class="detail-card-shell">
      <div class="detail-card-shell__head">
        <h3>虚拟仿真</h3>
        <span>${Array.isArray(node.sims) ? node.sims.length : 0} 项</span>
      </div>
      ${resourceSection(TEXT.simsTitle, node.sims, TEXT.sim, node)}
      ${renderReflectionSection(node)}
    </div>
  `;
}

function renderQuizCardSection(node) {
  return `
    <div class="detail-card-shell">
      <div class="detail-card-shell__head">
        <h3>知识点自测</h3>
        <span>${getNodeQuizzes(node).length} 项</span>
      </div>
      ${renderQuizSection(node)}
    </div>
  `;
}

function getReviewCategoryItems(type) {
  if (type === "reflection") return getReflections();
  if (type === "quiz") return latestQuizAttempts(getQuizAttempts());
  if (type === "assignment") return getAssignmentSubmissions();
  if (type === "report") return getReportSubmissions();
  return [];
}

function getReviewCategoryLabel(type) {
  return type === "reflection" ? "虚拟仿真" : type === "quiz" ? "线上测验" : type === "assignment" ? "课程作业" : "课程报告";
}

function renderReviewRows(type) {
  const items = getReviewCategoryItems(type);
  if (!items.length) {
    return `<tr><td colspan="9" class="empty-state">当前暂无${getReviewCategoryLabel(type)}记录。</td></tr>`;
  }
  return items
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .map((item) => {
      const score =
        type === "quiz"
          ? formatScoreDisplay(item.score, item.totalScore, "未评分")
          : formatScoreDisplay(item.score?.totalScore, 100, "未评分");
      const aiButton =
        type === "quiz"
          ? ""
          : `<button class="mini-btn" type="button" data-action="score-submission-ai" data-score-type="${type}" data-id="${escapeHtml(item.id)}">AI评分</button>`;
      const manualButton =
        type === "quiz"
          ? ""
          : `<button class="mini-btn" type="button" data-action="manual-review" data-score-type="${type}" data-id="${escapeHtml(item.id)}">手动评分</button>`;
      const exportButton =
        type === "assignment" || type === "report"
          ? `<button class="mini-btn" type="button" data-action="export-reviewed-submission" data-score-type="${type}" data-id="${escapeHtml(item.id)}">导出</button>`
          : "";
      const deleteButton = `<button class="mini-btn mini-btn--danger" type="button" data-action="delete-review-record" data-score-type="${type}" data-id="${escapeHtml(item.id)}">删除</button>`;
      return `
        <tr>
          <td>${escapeHtml(item.className || "")}</td>
          <td>${escapeHtml(item.studentName || "")}</td>
          <td>${escapeHtml(item.studentId || "")}</td>
          <td>${escapeHtml(item.nodeName || "")}</td>
          <td>${escapeHtml(item.simName || item.quizName || item.projectTitle || "")}</td>
          <td>${escapeHtml(String(score || "未评分"))}</td>
          <td>${escapeHtml(formatDate(item.createdAt || item.updatedAt || ""))}</td>
          <td>${escapeHtml(type === "quiz" ? "系统自动批阅" : item.score?.source === "manual" ? "手动评分" : item.score?.source ? "AI评分" : "待评分")}</td>
          <td>${manualButton}${aiButton}${exportButton}${deleteButton}</td>
        </tr>
      `;
    })
    .join("");
}

function buildReviewSection(type) {
  const items = getReviewCategoryItems(type);
  const pending = type === "quiz" ? 0 : items.filter((item) => !(item.score?.totalScore != null || item.score != null)).length;
  return `
    <section class="analytics-card analytics-card--full ${state.reviewSection === type ? "is-active-review" : ""}">
      <div class="analytics-card__head">
        <h4>${getReviewCategoryLabel(type)}</h4>
        <div class="resource-link__actions">
          ${type === "quiz" ? `<span>系统自动批阅</span>` : `<button class="mini-btn" type="button" data-action="score-submission-ai-batch" data-score-type="${type}" ${state.reviewScoringType === type ? "disabled" : ""}>${state.reviewScoringType === type ? "评分中..." : "一键AI评分"}</button>`}
          <span>${items.length} 条 / 待评分 ${pending}</span>
        </div>
      </div>
      <div class="table-scroll">
        <table class="score-table">
          <thead>
            <tr><th>班级</th><th>姓名</th><th>学号</th><th>知识点</th><th>项目</th><th>成绩</th><th>提交时间</th><th>评分方式</th><th>操作</th></tr>
          </thead>
          <tbody>${renderReviewRows(type)}</tbody>
        </table>
      </div>
    </section>
  `;
}

function renderReviewExportRows(type) {
  const items = getReviewCategoryItems(type)
    .slice()
    .sort((a, b) => new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0));
  if (!items.length) {
    return `<tr><td colspan="7" class="empty-state">当前暂无${getReviewCategoryLabel(type)}可导出记录。</td></tr>`;
  }
  return items
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.className || "")}</td>
          <td>${escapeHtml(item.studentName || "")}</td>
          <td>${escapeHtml(item.studentId || "")}</td>
          <td>${escapeHtml(item.nodeName || "")}</td>
          <td>${escapeHtml(item.simName || item.quizName || item.projectTitle || "")}</td>
          <td>${escapeHtml(formatDate(item.createdAt || item.updatedAt || ""))}</td>
          <td><button class="mini-btn" type="button" data-action="export-review-doc" data-score-type="${type}" data-id="${escapeHtml(item.id)}">导出</button></td>
        </tr>
      `,
    )
    .join("");
}

function buildReviewExportSection() {
  const sections = ["reflection", "quiz", "assignment", "report"];
  return `
    <section class="analytics-card analytics-card--full">
      <div class="analytics-card__head">
        <h4>批阅文档导出</h4>
        <button class="mini-btn" type="button" data-action="export-all-review-docs">全部导出</button>
      </div>
      <p class="muted-note">线上测验、虚拟仿真导出为 HTML；课程作业、课程报告导出为带批注 PDF。作业与报告建议学生统一上传 PDF，以便导出留档。</p>
      ${sections
        .map(
          (type) => `
            <div class="detail-block">
              <div class="detail-card-shell__head">
                <h3>${escapeHtml(getReviewCategoryLabel(type))}</h3>
                <span>${getReviewCategoryItems(type).length} 条</span>
              </div>
              <div class="table-scroll">
                <table class="score-table">
                  <thead>
                    <tr><th>班级</th><th>姓名</th><th>学号</th><th>知识点</th><th>项目</th><th>时间</th><th>导出</th></tr>
                  </thead>
                  <tbody>${renderReviewExportRows(type)}</tbody>
                </table>
              </div>
            </div>
          `,
        )
        .join("")}
    </section>
  `;
}

function renderReviewPage() {
  if (!reviewPageContent) return;
  const sectionKeys = ["reflection", "quiz", "assignment", "report", "exports"];
  const summaryCards = sectionKeys
    .map((type) => {
      if (type === "exports") {
        return `
          <button class="review-summary-card ${state.reviewSection === type ? "is-active" : ""}" type="button" data-action="switch-review-section" data-section="${type}">
            <span class="review-summary-card__title">文档导出</span>
            <strong>${["reflection", "quiz", "assignment", "report"].reduce((sum, key) => sum + getReviewCategoryItems(key).length, 0)}</strong>
            <small>导出留档</small>
          </button>
        `;
      }
      const items = getReviewCategoryItems(type);
      const pending = type === "quiz" ? 0 : items.filter((item) => !(item.score?.totalScore != null || item.score != null)).length;
      return `
        <button class="review-summary-card ${state.reviewSection === type ? "is-active" : ""}" type="button" data-action="switch-review-section" data-section="${type}">
          <span class="review-summary-card__title">${escapeHtml(getReviewCategoryLabel(type))}</span>
          <strong>${items.length}</strong>
          <small>${type === "quiz" ? "系统自动批阅" : `待评分 ${pending}`}</small>
        </button>
      `;
    })
    .join("");
  reviewPageContent.innerHTML = `
    <div class="review-dashboard-head">
      <div class="panel-card__actions review-dashboard-actions">
        <button class="ghost-btn" type="button" data-action="export-all-review-scores">成绩导出</button>
        <button class="ghost-btn" type="button" data-action="clear-student-data-secure">清除学生数据</button>
      </div>
      <div class="review-summary-grid">
        ${summaryCards}
      </div>
      <div class="detail-tabs detail-tabs--cards">
        ${sectionKeys
          .map(
            (type) => `
              <button class="detail-tab ${state.reviewSection === type ? "is-active" : ""}" type="button" data-action="switch-review-section" data-section="${type}">
                ${escapeHtml(type === "exports" ? "文档导出" : getReviewCategoryLabel(type))}
              </button>
            `,
          )
          .join("")}
      </div>
    </div>
    ${state.reviewSection === "exports" ? buildReviewExportSection() : buildReviewSection(state.reviewSection || "reflection")}
  `;
}

function renderProjectEntries(node, type) {
  const isReport = type === "report";
  const projects = isReport ? getNodeReports(node) : getNodeAssignments(node);
  const submissions = isReport ? getReportSubmissions() : getAssignmentSubmissions();
  const user = getCurrentUser();
  const ownMap = new Map(
    submissions
      .filter((item) => item.nodeId === node.id && (!user || item.userId === user.id))
      .map((item) => [item.projectId, item]),
  );
  const teacherView = isPrivilegedUser(user) && isAccountApproved(user);
  return `
    <div class="detail-block">
      <div class="detail-card-shell__head">
        <h3>${isReport ? "课程报告" : "课程作业"}</h3>
        <span>${projects.length} 项</span>
      </div>
      ${
        !projects.length
          ? `<p class="empty-state">当前知识点暂无${isReport ? "课程报告" : "课程作业"}。</p>`
          : `<div class="resource-list">
              ${projects
                .map((project) => {
                  const own = ownMap.get(project.id);
                  const editing = teacherView && getProjectEditState(type, project.id);
                  return `
                    <div class="resource-link resource-link--doc resource-link--stack">
                      <div class="resource-link__meta">
                        <strong>${escapeHtml(project.title || (isReport ? "课程报告" : "课程作业"))}</strong>
                        <span>${escapeHtml(project.content || "请点击查看要求并提交内容。")}</span>
                      </div>
                      <div class="resource-link__actions">
                        <button class="mini-btn" type="button" data-action="open-project-submit" data-project-type="${type}" data-project-id="${escapeHtml(project.id)}">查看与提交</button>
                        ${teacherView ? `<button class="mini-btn" type="button" data-action="toggle-project-edit" data-project-type="${type}" data-project-id="${escapeHtml(project.id)}">编辑</button>` : ""}
                        ${teacherView ? `<button class="mini-btn mini-btn--danger" type="button" data-action="delete-project" data-project-type="${type}" data-project-id="${escapeHtml(project.id)}">删除</button>` : ""}
                        ${own ? `<span class="chip chip--muted">${escapeHtml(own.score?.totalScore != null ? `已评分 ${own.score.totalScore} 分` : "已提交")}</span>` : ""}
                      </div>
                    </div>
                    ${
                      editing
                        ? `<div class="detail-block node-extra-edit-form">
                            <label class="field">
                              <span>标题</span>
                              <input type="text" id="edit-project-title-${escapeHtml(project.id)}" value="${escapeHtml(project.title || "")}" placeholder="请输入标题">
                            </label>
                            <label class="field">
                              <span>正文内容</span>
                              <textarea id="edit-project-content-${escapeHtml(project.id)}" rows="6" placeholder="请输入要求说明">${escapeHtml(project.content || "")}</textarea>
                            </label>
                            <label class="field">
                              <span>补充附件</span>
                              <input type="file" id="edit-project-files-${escapeHtml(project.id)}" multiple accept=".doc,.docx,.pdf,.txt,.mp4,.webm">
                            </label>
                            <label class="field field--inline-check">
                              <input type="checkbox" id="edit-project-visible-${escapeHtml(project.id)}" ${project.visible === false ? "" : "checked"}>
                              <span>对学生发布</span>
                            </label>
                            <div class="row-actions">
                              <button class="primary-btn" type="button" data-action="update-project" data-project-type="${type}" data-project-id="${escapeHtml(project.id)}">保存修改</button>
                              <button class="ghost-btn" type="button" data-action="toggle-project-edit" data-project-type="${type}" data-project-id="${escapeHtml(project.id)}">取消</button>
                            </div>
                          </div>`
                        : ""
                    }
                  `;
                })
                .join("")}
            </div>`
      }
      ${
        teacherView
          ? `<div class="detail-block node-extra-form">
              <h3>${isReport ? "发布课程报告" : "发布课程作业"}</h3>
              <label class="field">
                <span>标题</span>
                <input type="text" id="${type}ProjectTitleInput" placeholder="请输入标题">
              </label>
              <label class="field">
                <span>正文内容</span>
                <textarea id="${type}ProjectContentInput" rows="6" placeholder="请输入要求说明"></textarea>
              </label>
              <label class="field">
                <span>附件</span>
                <input type="file" id="${type}ProjectFileInput" multiple accept=".doc,.docx,.pdf,.txt,.mp4,.webm">
              </label>
              <label class="field field--inline-check">
                <input type="checkbox" id="${type}ProjectVisibleInput" checked>
                <span>对学生发布</span>
              </label>
              <div class="row-actions">
                <button class="primary-btn" type="button" data-action="publish-project" data-project-type="${type}" data-node-id="${escapeHtml(node.id)}">发布${isReport ? "课程报告" : "课程作业"}</button>
              </div>
            </div>`
          : ""
      }
    </div>
  `;
}

function renderAssignmentCardSection(node) {
  return `<div class="detail-card-shell">${renderProjectEntries(node, "assignment")}</div>`;
}

function renderReportCardSection(node) {
  return `<div class="detail-card-shell">${renderProjectEntries(node, "report")}</div>`;
}

function renderIdeologyCardSection(node) {
  return `
    <div class="detail-card-shell">
      <div class="detail-card-shell__head">
        <h3>课程思政</h3>
        <div class="resource-link__actions">
          <span>${getNodeIdeologyEntries(node).length} 项</span>
          ${hasTeacherNodeEditor() ? `<button class="mini-btn" type="button" data-action="export-node-extra-section" data-section="ideology">导出</button>` : ""}
        </div>
      </div>
      ${renderNodeExtraList("课程思政", getNodeIdeologyEntries(node), "当前知识点暂未配置课程思政内容。")}
      ${renderTeacherExtraForm(node, "ideology")}
    </div>
  `;
}

function renderFrontierCardSection(node) {
  return `
    <div class="detail-card-shell">
      <div class="detail-card-shell__head">
        <h3>学科前沿</h3>
        <div class="resource-link__actions">
          <span>${getNodeFrontierEntries(node).length} 项</span>
          ${hasTeacherNodeEditor() ? `<button class="mini-btn" type="button" data-action="export-node-extra-section" data-section="frontier">导出</button>` : ""}
        </div>
      </div>
      ${renderNodeExtraList("学科前沿", getNodeFrontierEntries(node), "当前知识点暂未配置学科前沿内容。")}
      ${renderTeacherExtraForm(node, "frontier")}
    </div>
  `;
}

function ensureIntroNode() {
  if (!graph || !Array.isArray(graph.nodes) || graph.nodes.find((item) => item.name === "绪论")) return;
  const introSource = asArray(window.HV_SIM_KNOWLEDGE || []).find((item) => {
    const name = item?.[KEY_TOP_NAME] || item?.name || "";
    return normalizeName(name) === normalizeName("绪论");
  }) || null;
  const introNode = {
    id: "node-intro",
    name: "绪论",
    level: 1,
    index: -1,
    branchIndex: -1,
    parentId: null,
    parentName: "",
    topId: "node-intro",
    topName: "绪论",
    children: [],
    tags: [],
    cognition: "",
    category: "",
    objective: "",
    description: "绪论知识点可用于统一组织课程导学、课程资源、测试、虚拟仿真、作业、报告、课程思政与学科前沿内容。",
    docs: asArray(introSource?.docs).filter(hasResourceUrl),
    sims: asArray(introSource?.sims).filter(hasResourceUrl),
    quizzes: asArray(introSource?.quizzes || introSource?.tests || introSource?.quizDocs).filter(hasResourceUrl),
    relationNames: {
      prerequisite: [],
      postrequisite: [],
      related: [],
    },
    externalRelations: {
      prerequisite: [],
      postrequisite: [],
      related: [],
    },
  };
  graph.nodes.unshift(introNode);
  graph.topNodes.unshift(introNode);
  graph.nodeById.set(introNode.id, introNode);
}

function renderDetails() {
  const node = getSelectedNode();
  if (!node) {
    detailPanel.innerHTML = `<p class="empty-state">${escapeHtml(TEXT.pickNode)}</p>`;
    renderGraphMetricPanel();
    return;
  }

  const activeTab = getDetailTab(node.id);
  const tabs = [
    { key: "docs", label: "课程资源" },
    { key: "sims", label: "虚拟仿真" },
    { key: "quiz", label: "知识点自测" },
    { key: "assignment", label: "课程作业" },
    { key: "report", label: "课程报告" },
    { key: "ideology", label: "课程思政" },
    { key: "frontier", label: "学科前沿" },
  ];

  let content = renderDocCardSection(node);
  if (activeTab === "sims") content = renderSimCardSection(node);
  if (activeTab === "quiz") content = renderQuizCardSection(node);
  if (activeTab === "assignment") content = renderAssignmentCardSection(node);
  if (activeTab === "report") content = renderReportCardSection(node);
  if (activeTab === "ideology") content = renderIdeologyCardSection(node);
  if (activeTab === "frontier") content = renderFrontierCardSection(node);

  detailPanel.innerHTML = `
    ${renderNodeCardOverview(node)}
    <div class="detail-tabs">
      ${tabs
        .map(
          (tab) => `
            <button class="detail-tab ${activeTab === tab.key ? "is-active" : ""}" type="button" data-action="switch-detail-tab" data-tab="${escapeHtml(tab.key)}">
              ${escapeHtml(tab.label)}
            </button>
          `,
        )
        .join("")}
    </div>
    ${content}
  `;
  renderGraphMetricPanel();
}

function buildNodeAnalyticsPayload(node) {
  const metrics = buildNodeMetrics(node);
  return {
    generatedAt: new Date().toISOString(),
    metrics,
  };
}

function openNodeAnalyticsPage() {
  const user = getCurrentUser();
  if (!user || !isPrivilegedUser(user) || !isAccountApproved(user)) {
    alert("知识点得分分析仅对已审核通过的教师和管理员开放。");
    return;
  }
  const payload = buildNodeAnalyticsPayload(getSelectedNode());
  localStorage.setItem(NODE_ANALYTICS_STORAGE_KEY, JSON.stringify(payload));
  window.open("./node-analytics.html", "_blank", "noopener");
}

function hideTopAiButton() {
  if (!aiAssistantBtn) return;
  aiAssistantBtn.hidden = true;
  aiAssistantBtn.style.display = "none";
}

function getFloatingAIPosition() {
  try {
    const saved = JSON.parse(localStorage.getItem(FLOATING_AI_POSITION_KEY) || "null");
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return saved;
  } catch {}
  return { x: window.innerWidth - 140, y: window.innerHeight - 190 };
}

function saveFloatingAIPosition(position) {
  localStorage.setItem(FLOATING_AI_POSITION_KEY, JSON.stringify(position));
}

const __baseRenderAllOverride = renderAll;
renderAll = function renderAllWithIntroNode() {
  ensureIntroNode();
  if (state.selectedId && !graph.nodeById.has(state.selectedId)) state.selectedId = null;
  return __baseRenderAllOverride();
};

function ensureFloatingAIButton() {
  let button = document.getElementById("floatingAiLauncher");
  if (button) return button;
  button = document.createElement("button");
  button.id = "floatingAiLauncher";
  button.className = "floating-ai-launcher";
  button.innerHTML = `
    <span class="floating-ai-launcher__brain" aria-hidden="true">
      <svg viewBox="0 0 72 72" focusable="false">
        <defs>
          <linearGradient id="brainHalo" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#f2f8ff"></stop>
            <stop offset="55%" stop-color="#d3ebff"></stop>
            <stop offset="100%" stop-color="#85c9ff"></stop>
          </linearGradient>
          <linearGradient id="brainStroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#1d4ed8"></stop>
            <stop offset="100%" stop-color="#0f7ad8"></stop>
          </linearGradient>
        </defs>
        <circle cx="36" cy="36" r="30" fill="url(#brainHalo)" opacity="0.95"></circle>
        <path d="M26 20c-6 0-11 4.6-11 10.3 0 2 .6 3.8 1.7 5.3-3 2.1-4.7 5.2-4.7 8.8 0 6.3 5.5 11.6 12.4 11.6H33V20h-7z" fill="rgba(255,255,255,0.35)"></path>
        <path d="M46 20c6 0 11 4.6 11 10.3 0 2-.6 3.8-1.7 5.3 3 2.1 4.7 5.2 4.7 8.8 0 6.3-5.5 11.6-12.4 11.6H39V20h7z" fill="rgba(255,255,255,0.25)"></path>
        <path d="M33 17c-4.7-3.3-11.7-2.2-15 2.6-3.1.1-6 1.3-8 3.5-3.8 4.1-3.8 10.4-.3 14.5-2.3 2.6-3.3 6.1-2.4 9.6 1.4 5.8 7.2 9.5 13 8.3 2.4 4.3 7.6 6.4 12.3 4.7 1.4-.5 2.4-1.8 2.4-3.3V21.1c0-1.6-.8-3.1-2-4.1z" fill="none" stroke="url(#brainStroke)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path>
        <path d="M39 17c4.7-3.3 11.7-2.2 15 2.6 3.1.1 6 1.3 8 3.5 3.8 4.1 3.8 10.4.3 14.5 2.3 2.6 3.3 6.1 2.4 9.6-1.4 5.8-7.2 9.5-13 8.3-2.4 4.3-7.6 6.4-12.3 4.7-1.4-.5-2.4-1.8-2.4-3.3V21.1c0-1.6.8-3.1 2-4.1z" fill="none" stroke="url(#brainStroke)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path>
        <path d="M29 27c-2 1.2-3.2 3.3-3.2 5.7M28.6 42c-2.1 1.1-3.5 3.1-3.8 5.4M43 27c2 1.2 3.2 3.3 3.2 5.7M43.4 42c2.1 1.1 3.5 3.1 3.8 5.4M36 24v28M29 36h14" fill="none" stroke="url(#brainStroke)" stroke-width="2.6" stroke-linecap="round"></path>
        <circle cx="29" cy="36" r="2.6" fill="#1d4ed8"></circle>
        <circle cx="43" cy="36" r="2.6" fill="#1d4ed8"></circle>
      </svg>
    </span>
    <span class="floating-ai-launcher__label">AI助教</span>
  `;
  document.body.appendChild(button);

  let dragging = false;
  let moved = false;
  let offsetX = 0;
  let offsetY = 0;
  let startClientX = 0;
  let startClientY = 0;

  const clampAndApply = (x, y) => {
    const maxX = Math.max(16, window.innerWidth - button.offsetWidth - 16);
    const maxY = Math.max(16, window.innerHeight - button.offsetHeight - 16);
    const next = {
      x: Math.max(16, Math.min(maxX, x)),
      y: Math.max(16, Math.min(maxY, y)),
    };
    button.style.left = `${next.x}px`;
    button.style.top = `${next.y}px`;
    saveFloatingAIPosition(next);
  };

  button.addEventListener("pointerdown", (event) => {
    dragging = true;
    moved = false;
    startClientX = event.clientX;
    startClientY = event.clientY;
    const rect = button.getBoundingClientRect();
    offsetX = event.clientX - rect.left;
    offsetY = event.clientY - rect.top;
    button.setPointerCapture(event.pointerId);
    button.classList.add("is-dragging");
  });

  button.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    const distance = Math.hypot(event.clientX - startClientX, event.clientY - startClientY);
    if (!moved && distance < 10) return;
    moved = true;
    clampAndApply(event.clientX - offsetX, event.clientY - offsetY);
  });

  button.addEventListener("pointerup", (event) => {
    if (!dragging) return;
    dragging = false;
    button.releasePointerCapture(event.pointerId);
    button.classList.remove("is-dragging");
    if (!moved) openAIAssistantForUser();
  });

  button.addEventListener("click", (event) => {
    event.preventDefault();
    if (!moved && !dragging) openAIAssistantForUser();
  });

  const position = getFloatingAIPosition();
  window.requestAnimationFrame(() => clampAndApply(position.x, position.y));
  return button;
}

function refreshFloatingAIButton() {
  const button = ensureFloatingAIButton();
  const user = getCurrentUser();
  button.hidden = Boolean(user && !isAccountApproved(user));
}

const __baseRenderAll = renderAll;
renderAll = function renderAllWithMetrics() {
  __baseRenderAll();
  hideTopAiButton();
  renderGraphMetricPanel();
  refreshFloatingAIButton();
};

document.addEventListener(
  "click",
  (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    if (actionButton.dataset.action === "switch-detail-tab") {
      event.preventDefault();
      const node = getSelectedNode();
      if (!node) return;
      setDetailTab(node.id, actionButton.dataset.tab || "docs");
      renderDetails();
    } else if (actionButton.dataset.action === "open-node-analytics") {
      event.preventDefault();
      openNodeAnalyticsPage();
    }
  },
  true,
);

window.addEventListener("resize", () => {
  renderGraphMetricPanel();
  const launcher = document.getElementById("floatingAiLauncher");
  if (!launcher) return;
  const rect = launcher.getBoundingClientRect();
  const maxX = Math.max(16, window.innerWidth - launcher.offsetWidth - 16);
  const maxY = Math.max(16, window.innerHeight - launcher.offsetHeight - 16);
  const next = {
    x: Math.max(16, Math.min(maxX, rect.left)),
    y: Math.max(16, Math.min(maxY, rect.top)),
  };
  launcher.style.left = `${next.x}px`;
  launcher.style.top = `${next.y}px`;
  saveFloatingAIPosition(next);
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => renderAll(), { once: true });
} else {
  renderAll();
}

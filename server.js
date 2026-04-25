const http = require("http");
const https = require("https");
const net = require("net");
const tls = require("tls");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const zlib = require("zlib");
const os = require("os");
const { spawnSync } = require("child_process");
const { URL } = require("url");

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[index + 1];
    if (next && !next.startsWith("--")) {
      result[key] = next;
      index += 1;
    } else {
      result[key] = true;
    }
  }
  return result;
}

const args = parseArgs(process.argv.slice(2));
const rootPath = path.resolve(args.root || process.env.ROOT_DIR || __dirname);
const port = Number(args.port || process.env.PORT || 8080);
const aiRequestTimeoutMs = Number(process.env.AI_TIMEOUT_MS || 180000);
const dataDir = path.join(rootPath, "App_Data");
const uploadsDir = path.join(rootPath, "uploads");
const pdfAnnotatorScript = path.join(rootPath, "pdf_annotate.py");
const httpKeepAliveAgent = new http.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 32 });
const httpsKeepAliveAgent = new https.Agent({ keepAlive: true, keepAliveMsecs: 15000, maxSockets: 32 });
let reflectionScoringBusy = false;
let submissionScoringBusy = {
  assignment: false,
  report: false,
};
let reflectionAutoScoreQueue = Promise.resolve();

const FILES = {
  users: path.join(dataDir, "users.json"),
  sessions: path.join(dataDir, "sessions.json"),
  passwordCodes: path.join(dataDir, "password-reset-codes.json"),
  reflections: path.join(dataDir, "reflections.json"),
  launches: path.join(dataDir, "launches.json"),
  quizAttempts: path.join(dataDir, "quiz-attempts.json"),
  aiUsage: path.join(dataDir, "ai-usage.json"),
  aiConfig: path.join(dataDir, "ai-config.json"),
  nodeExtras: path.join(dataDir, "node-extras.json"),
  nodeLayouts: path.join(dataDir, "node-layouts.json"),
  assignmentProjects: path.join(dataDir, "assignment-projects.json"),
  reportProjects: path.join(dataDir, "report-projects.json"),
  assignmentSubmissions: path.join(dataDir, "assignment-submissions.json"),
  reportSubmissions: path.join(dataDir, "report-submissions.json"),
};

const DEFAULT_AI_CONFIG = {
  baseUrl: "",
  model: "",
  apiKey: "",
  updatedAt: null,
  updatedBy: null,
};

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".pdf": "application/pdf",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".txt": "text/plain; charset=utf-8",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".ogg": "video/ogg",
  ".mov": "video/quicktime",
};

function ensureDirectory(targetPath) {
  if (!fs.existsSync(targetPath)) {
    fs.mkdirSync(targetPath, { recursive: true });
  }
}

function readUtf8File(filePath) {
  if (!fs.existsSync(filePath)) return "";
  return fs.readFileSync(filePath, "utf8");
}

function writeUtf8File(filePath, content) {
  fs.writeFileSync(filePath, content, "utf8");
}

function ensureJsonFile(filePath, defaultValue) {
  if (!fs.existsSync(filePath)) {
    writeUtf8File(filePath, JSON.stringify(defaultValue, null, 2));
  }
}

function readJsonFile(filePath, fallback) {
  try {
    const text = readUtf8File(filePath).trim();
    if (!text) return fallback;
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function writeJsonFile(filePath, value) {
  writeUtf8File(filePath, JSON.stringify(value, null, 2));
}

function asJsonArray(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === "object") return [value];
  return [];
}

function getUsers() {
  return asJsonArray(readJsonFile(FILES.users, []));
}

function saveUsers(users) {
  writeJsonFile(FILES.users, Array.isArray(users) ? users : []);
}

function getSessions() {
  return asJsonArray(readJsonFile(FILES.sessions, []));
}

function saveSessions(sessions) {
  writeJsonFile(FILES.sessions, Array.isArray(sessions) ? sessions : []);
}

function getPasswordCodes() {
  return asJsonArray(readJsonFile(FILES.passwordCodes, []));
}

function savePasswordCodes(codes) {
  writeJsonFile(FILES.passwordCodes, Array.isArray(codes) ? codes : []);
}

function getReflections() {
  return asJsonArray(readJsonFile(FILES.reflections, []));
}

function saveReflections(reflections) {
  writeJsonFile(FILES.reflections, Array.isArray(reflections) ? reflections : []);
}

function getLaunches() {
  return asJsonArray(readJsonFile(FILES.launches, []));
}

function saveLaunches(launches) {
  writeJsonFile(FILES.launches, Array.isArray(launches) ? launches : []);
}

function getQuizAttempts() {
  const attempts = asJsonArray(readJsonFile(FILES.quizAttempts, []));
  let changed = false;
  const normalized = attempts.map((item) => {
    const next = normalizeQuizAttemptRecord(item);
    if (next !== item) changed = true;
    return next;
  });
  if (changed) saveQuizAttempts(normalized);
  return normalized;
}

function saveQuizAttempts(attempts) {
  writeJsonFile(FILES.quizAttempts, Array.isArray(attempts) ? attempts : []);
}

function getAIUsage() {
  return asJsonArray(readJsonFile(FILES.aiUsage, []));
}

function saveAIUsage(records) {
  writeJsonFile(FILES.aiUsage, Array.isArray(records) ? records : []);
}

function getAIConfig() {
  const config = readJsonFile(FILES.aiConfig, DEFAULT_AI_CONFIG);
  return {
    ...DEFAULT_AI_CONFIG,
    ...(config && typeof config === "object" ? config : {}),
  };
}

function saveAIConfig(config) {
  writeJsonFile(FILES.aiConfig, {
    ...DEFAULT_AI_CONFIG,
    ...config,
  });
}

function normalizeNodeLayouts(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {
    focus: {},
    overview: {},
    ring: {},
  };
  Object.keys(result).forEach((mode) => {
    const bucket = source[mode];
    if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) return;
    Object.entries(bucket).forEach(([nodeId, point]) => {
      const x = Number(point?.x);
      const y = Number(point?.y);
      if (!nodeId || !Number.isFinite(x) || !Number.isFinite(y)) return;
      result[mode][nodeId] = {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
      };
    });
  });
  return result;
}

function getNodeLayouts() {
  return normalizeNodeLayouts(readJsonFile(FILES.nodeLayouts, {}));
}

function saveNodeLayouts(value) {
  writeJsonFile(FILES.nodeLayouts, normalizeNodeLayouts(value));
}

function getNodeExtras() {
  const value = readJsonFile(FILES.nodeExtras, {});
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}

function saveNodeExtras(value) {
  writeJsonFile(FILES.nodeExtras, value && typeof value === "object" ? value : {});
}

function getAssignmentProjects() {
  return asJsonArray(readJsonFile(FILES.assignmentProjects, []));
}

function saveAssignmentProjects(items) {
  writeJsonFile(FILES.assignmentProjects, Array.isArray(items) ? items : []);
}

function getReportProjects() {
  return asJsonArray(readJsonFile(FILES.reportProjects, []));
}

function saveReportProjects(items) {
  writeJsonFile(FILES.reportProjects, Array.isArray(items) ? items : []);
}

function getAssignmentSubmissions() {
  return asJsonArray(readJsonFile(FILES.assignmentSubmissions, []));
}

function saveAssignmentSubmissions(items) {
  writeJsonFile(FILES.assignmentSubmissions, Array.isArray(items) ? items : []);
}

function getReportSubmissions() {
  return asJsonArray(readJsonFile(FILES.reportSubmissions, []));
}

function saveReportSubmissions(items) {
  writeJsonFile(FILES.reportSubmissions, Array.isArray(items) ? items : []);
}

function newId(prefix) {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
}

function newSalt() {
  return crypto.randomBytes(16).toString("hex");
}

function getPasswordHash(password, salt) {
  return crypto.createHash("sha256").update(`${salt}|${password}`, "utf8").digest("hex");
}

function newUserRecord(role, username, password, name, className, studentId, email = "", seeded = false) {
  const salt = newSalt();
  return {
    id: newId("user"),
    role,
    username,
    name,
    className,
    studentId,
    email,
    salt,
    passwordHash: getPasswordHash(password, salt),
    createdAt: new Date().toISOString(),
    approved: Boolean(seeded),
    approvedAt: seeded ? new Date().toISOString() : null,
    approvedBy: seeded ? "system" : null,
    seeded,
  };
}

function resetUserPassword(user, password) {
  const salt = newSalt();
  user.salt = salt;
  user.passwordHash = getPasswordHash(password, salt);
}

function verifyPassword(user, password) {
  if (!user) return false;
  return user.passwordHash === getPasswordHash(password, user.salt);
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    role: user.role,
    username: user.username,
    name: user.name,
    className: user.className,
    studentId: user.studentId,
    email: user.email || "",
    createdAt: user.createdAt,
    approved: user.approved !== false,
    approvedAt: user.approvedAt || null,
    approvedBy: user.approvedBy || null,
  };
}

function normalizeAIEndpoint(baseUrl) {
  let url = String(baseUrl || "").trim();
  if (!url) return "";
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url.replace(/^\/+/, "")}`;
  }
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }

  let pathname = parsed.pathname.replace(/\/+$/, "");
  pathname = pathname.replace(/\/responses\/chat\/completions$/i, "/chat/completions");
  pathname = pathname.replace(/\/responses$/i, "/chat/completions");
  if (/\/completions$/i.test(pathname) && !/\/chat\/completions$/i.test(pathname)) {
    pathname = pathname.replace(/\/completions$/i, "/chat/completions");
  }
  pathname = pathname.replace(/(\/chat){2,}\/completions$/i, "/chat/completions");
  pathname = pathname.replace(/(\/chat){2,}$/i, "/chat");

  if (/open\.bigmodel\.cn$/i.test(parsed.hostname)) {
    if (!pathname || /^\/api\/paas\/v4$/i.test(pathname) || /^\/api\/paas\/v4(\/chat)+$/i.test(pathname)) {
      pathname = "/api/paas/v4/chat/completions";
    }
  } else if (/api\.moonshot\.cn$/i.test(parsed.hostname)) {
    if (!pathname || /^\/v1$/i.test(pathname) || /^\/v1(\/chat)+$/i.test(pathname)) {
      pathname = "/v1/chat/completions";
    }
  } else if (/dashscope\.aliyuncs\.com$/i.test(parsed.hostname)) {
    if (!pathname || /^\/compatible-mode\/v1$/i.test(pathname) || /^\/compatible-mode\/v1(\/chat)+$/i.test(pathname)) {
      pathname = "/compatible-mode/v1/chat/completions";
    }
  } else if (/spark-api-open\.xf-yun\.com$/i.test(parsed.hostname)) {
    if (!pathname || /^\/v1$/i.test(pathname) || /^\/v1(\/chat)+$/i.test(pathname)) {
      pathname = "/v1/chat/completions";
    }
  }

  if (!/\/chat\/completions$/i.test(pathname)) {
    if (/volces\.com$/i.test(parsed.hostname) && /^\/api$/i.test(pathname || "/")) {
      pathname = "/api/v3/chat/completions";
    } else if (/dashscope\.aliyuncs\.com$/i.test(parsed.hostname) && !pathname) {
      pathname = "/compatible-mode/v1/chat/completions";
    } else if (/api\.moonshot\.cn$/i.test(parsed.hostname) && !pathname) {
      pathname = "/v1/chat/completions";
    } else if (/open\.bigmodel\.cn$/i.test(parsed.hostname) && !pathname) {
      pathname = "/api/paas/v4/chat/completions";
    } else if (/spark-api-open\.xf-yun\.com$/i.test(parsed.hostname) && !pathname) {
      pathname = "/v1/chat/completions";
    } else if (/\/chat$/i.test(pathname)) {
      pathname = `${pathname}/completions`;
    } else {
      pathname = `${pathname || ""}/chat/completions`;
    }
  }

  parsed.pathname = pathname.replace(/\/{2,}/g, "/");
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString();
}

function ensureDefaultAccount(users, defaults) {
  let user = users.find((item) => item.role === defaults.role && item.username === defaults.username);
  if (!user) {
    user = newUserRecord(defaults.role, defaults.username, defaults.password, defaults.name, "", "", "", true);
    user.id = defaults.id;
    users.push(user);
    return true;
  }

  user.id = user.id || defaults.id;
  user.name = user.name || defaults.name;
  user.className = user.className || "";
  user.studentId = user.studentId || "";
  user.approved = true;
  user.approvedAt = user.approvedAt || new Date().toISOString();
  user.approvedBy = user.approvedBy || "system";
  user.seeded = true;
  resetUserPassword(user, defaults.password);
  return true;
}

function ensureSeedData() {
  ensureDirectory(dataDir);
  ensureJsonFile(FILES.users, []);
  ensureJsonFile(FILES.sessions, []);
  ensureJsonFile(FILES.passwordCodes, []);
  ensureJsonFile(FILES.reflections, []);
  ensureJsonFile(FILES.launches, []);
  ensureJsonFile(FILES.quizAttempts, []);
  ensureJsonFile(FILES.aiUsage, []);
  ensureJsonFile(FILES.aiConfig, DEFAULT_AI_CONFIG);
  ensureJsonFile(FILES.nodeExtras, {});
  ensureJsonFile(FILES.nodeLayouts, {});
  ensureJsonFile(FILES.assignmentProjects, []);
  ensureJsonFile(FILES.reportProjects, []);
  ensureJsonFile(FILES.assignmentSubmissions, []);
  ensureJsonFile(FILES.reportSubmissions, []);
  ensureDirectory(uploadsDir);

  const users = getUsers();
  let changed = false;
  for (const user of users) {
    if (typeof user.approved === "undefined") {
      user.approved = true;
      user.approvedAt = user.approvedAt || new Date().toISOString();
      user.approvedBy = user.approvedBy || "migration";
      changed = true;
    }
    if (typeof user.email === "undefined") {
      user.email = "";
      changed = true;
    }
  }
  changed = ensureDefaultAccount(users, {
    id: "admin-demo",
    role: "admin",
    username: "admin",
    password: "123456",
    name: "绯荤粺绠＄悊鍛?",
  }) || changed;
  changed = ensureDefaultAccount(users, {
    id: "teacher-demo",
    role: "teacher",
    username: "teacher",
    password: "123456",
    name: "婕旂ず鏁欏笀",
  }) || changed;
  if (changed) saveUsers(users);
}

function send(res, statusCode, body, contentType, extraHeaders = {}) {
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(String(body), "utf8");
  res.writeHead(statusCode, {
    "Content-Type": contentType,
    "Content-Length": payload.length,
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    ...extraHeaders,
  });
  res.end(payload);
}

function sendJson(res, statusCode, body) {
  send(res, statusCode, JSON.stringify(body), "application/json; charset=utf-8");
}

function sendText(res, statusCode, text, contentType = "text/plain; charset=utf-8") {
  send(res, statusCode, text, contentType);
}

function failJson(res, statusCode, error, detail = "") {
  sendJson(res, statusCode, { error, detail });
}

function beginSse(res) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
  });
  res.write(": connected\n\n");
}

function writeSse(res, eventName, payload) {
  res.write(`event: ${eventName}\n`);
  res.write(`data: ${JSON.stringify(payload || {})}\n\n`);
}

function readRequestBuffer(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on("data", (chunk) => {
      total += chunk.length;
      if (total > 80 * 1024 * 1024) {
        reject(new Error("请求体过大。"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readRequestBody(req) {
  const buffer = await readRequestBuffer(req);
  return buffer.toString("utf8");
}

async function readRequestJson(req) {
  const text = await readRequestBody(req);
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("璇锋眰 JSON 鏍煎紡鏃犳晥銆?");
  }
}

function parseMultipartForm(buffer, contentType) {
  const boundaryMatch = String(contentType || "").match(/boundary=([^;]+)/i);
  if (!boundaryMatch) {
    throw new Error("上传表单缺少 boundary。");
  }
  const boundary = `--${boundaryMatch[1].replace(/^"|"$/g, "")}`;
  const raw = buffer.toString("latin1");
  const parts = raw.split(boundary).slice(1, -1);
  const fields = {};
  const files = [];

  for (let part of parts) {
    part = part.replace(/^\r\n/, "").replace(/\r\n$/, "");
    if (!part.trim()) continue;
    const separatorIndex = part.indexOf("\r\n\r\n");
    if (separatorIndex < 0) continue;
    const headerText = part.slice(0, separatorIndex);
    let bodyText = part.slice(separatorIndex + 4);
    bodyText = bodyText.replace(/\r\n$/, "");
    const disposition = headerText.match(/Content-Disposition:[^\r\n]*name="([^"]+)"(?:; filename="([^"]*)")?/i);
    if (!disposition) continue;
    const fieldName = disposition[1];
    const filename = disposition[2];
    const typeMatch = headerText.match(/Content-Type:\s*([^\r\n]+)/i);
    if (filename != null && filename !== "") {
      files.push({
        fieldName,
        name: filename,
        type: typeMatch ? typeMatch[1].trim() : "application/octet-stream",
        buffer: Buffer.from(bodyText, "latin1"),
      });
    } else {
      fields[fieldName] = Buffer.from(bodyText, "latin1").toString("utf8");
    }
  }

  return { fields, files };
}

function sanitizeFileName(name) {
  const raw = String(name || "file").trim() || "file";
  const ext = path.extname(raw).slice(0, 16);
  const base = path.basename(raw, ext).replace(/[^\w\u4e00-\u9fa5.-]+/g, "_").slice(0, 80) || "file";
  return `${base}${ext}`;
}

function buildReviewExportFileName(record, type, extension) {
  const stageLabel =
    type === "report"
      ? "课程报告"
      : type === "assignment"
        ? "课程作业"
        : type === "reflection"
          ? "虚拟仿真"
          : "线上测试";
  const studentId = sanitizeFileName(record?.studentId || "未填写学号").replace(/\.[^.]+$/, "");
  const studentName = sanitizeFileName(record?.studentName || "未命名").replace(/\.[^.]+$/, "");
  const ext = String(extension || "pdf").replace(/^\./, "");
  return `${studentId}-${studentName}-${stageLabel}.${ext}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function saveUploadedAttachment(file, nodeId, section) {
  let buffer = null;
  let contentType = String(file?.type || "").trim();
  if (Buffer.isBuffer(file?.buffer)) {
    buffer = file.buffer;
  } else {
    const match = String(file?.dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
    if (!match) throw new Error("附件编码无效。");
    contentType = contentType || String(match[1] || "").trim();
    buffer = Buffer.from(match[2], "base64");
  }
  const safeNode = sanitizeFileName(nodeId || "node").replace(/\./g, "_");
  const safeSection = sanitizeFileName(section || "section").replace(/\./g, "_");
  const dir = path.join(uploadsDir, safeNode, safeSection);
  ensureDirectory(dir);
  const safeName = sanitizeFileName(file?.name || "file");
  const storedName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeName}`;
  const absPath = path.join(dir, storedName);
  fs.writeFileSync(absPath, buffer);
  return {
    id: newId("attachment"),
    name: safeName,
    url: path.relative(rootPath, absPath).replace(/\\/g, "/"),
    type: contentType,
    ext: path.extname(safeName).toLowerCase(),
    createdAt: new Date().toISOString(),
  };
}

function normalizeNodeExtraRecord(record) {
  return {
    id: record.id || newId("node-extra"),
    title: String(record.title || "").trim(),
    content: String(record.content || "").trim(),
    attachments: asJsonArray(record.attachments)
      .filter((item) => item?.url)
      .map((item) => ({
        id: item.id || newId("attachment"),
        name: String(item.name || item.url).trim(),
        url: String(item.url || "").trim(),
        type: String(item.type || "").trim(),
        ext: String(item.ext || path.extname(String(item.url || ""))).trim(),
        createdAt: item.createdAt || new Date().toISOString(),
      })),
    createdAt: record.createdAt || new Date().toISOString(),
    createdBy: record.createdBy || "",
  };
}

function getProjectStore(type) {
  return type === "report"
    ? { get: getReportProjects, save: saveReportProjects }
    : { get: getAssignmentProjects, save: saveAssignmentProjects };
}

function getSubmissionStore(type) {
  return type === "report"
    ? { get: getReportSubmissions, save: saveReportSubmissions }
    : { get: getAssignmentSubmissions, save: saveAssignmentSubmissions };
}

function normalizeProjectRecord(record, type) {
  return {
    id: record.id || newId(type === "report" ? "report-project" : "assignment-project"),
    type,
    nodeId: String(record.nodeId || "").trim(),
    nodeName: String(record.nodeName || "").trim(),
    title: String(record.title || "").trim(),
    content: String(record.content || "").trim(),
    visible: record.visible !== false,
    attachments: asJsonArray(record.attachments)
      .filter((item) => item?.url)
      .map((item) => ({
        id: item.id || newId("attachment"),
        name: String(item.name || item.url || "").trim(),
        url: String(item.url || "").trim(),
        type: String(item.type || "").trim(),
        ext: String(item.ext || path.extname(String(item.name || item.url || ""))).trim(),
        createdAt: item.createdAt || new Date().toISOString(),
      })),
    createdAt: record.createdAt || new Date().toISOString(),
    createdBy: String(record.createdBy || "").trim(),
    updatedAt: record.updatedAt || record.createdAt || new Date().toISOString(),
  };
}

function saveSubmissionAttachment(file, projectId, type) {
  const match = String(file?.dataUrl || "").match(/^data:([^;]+);base64,(.+)$/);
  if (!match) throw new Error("闄勪欢缂栫爜鏃犳晥銆?");
  const dir = path.join(uploadsDir, "submissions", sanitizeFileName(type || "assignment"), sanitizeFileName(projectId || "project"));
  ensureDirectory(dir);
  const safeName = sanitizeFileName(file?.name || "file");
  const storedName = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}-${safeName}`;
  const absPath = path.join(dir, storedName);
  fs.writeFileSync(absPath, Buffer.from(match[2], "base64"));
  return {
    id: newId("attachment"),
    name: safeName,
    url: path.relative(rootPath, absPath).replace(/\\/g, "/"),
    type: String(file?.type || match[1] || "").trim(),
    ext: path.extname(safeName).toLowerCase(),
    createdAt: new Date().toISOString(),
  };
}

function estimatePdfPages(filePath) {
  try {
    const text = fs.readFileSync(filePath, "latin1");
    const matches = text.match(/\/Type\s*\/Page\b/g);
    return matches ? matches.length : 0;
  } catch {
    return 0;
  }
}

function estimateDocxPages(filePath) {
  try {
    const text = readDocxText(filePath);
    const units = countTextUnits(text);
    return Math.max(1, Math.round(units / 450));
  } catch {
    return 0;
  }
}

function extractAttachmentPreviewText(attachment) {
  const filePath = resolveProjectResource(attachment?.url || "");
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return { text: "", pages: 0, filePath: "" };
  }
  const ext = path.extname(filePath).toLowerCase();
  try {
    if (ext === ".docx") {
      const text = readDocxText(filePath);
      return { text, pages: estimateDocxPages(filePath), filePath };
    }
    if (ext === ".txt" || ext === ".md" || ext === ".json" || ext === ".html" || ext === ".htm") {
      const text = readUtf8File(filePath);
      return { text, pages: Math.max(1, Math.round(countTextUnits(text) / 500)), filePath };
    }
    if (ext === ".pdf") {
      return { text: "", pages: estimatePdfPages(filePath), filePath };
    }
  } catch {}
  return { text: "", pages: 0, filePath };
}

function normalizeSubmissionRecord(record, type) {
  return {
    id: record.id || newId(type === "report" ? "report-submission" : "assignment-submission"),
    type,
    projectId: String(record.projectId || "").trim(),
    projectTitle: String(record.projectTitle || "").trim(),
    nodeId: String(record.nodeId || "").trim(),
    nodeName: String(record.nodeName || "").trim(),
    userId: String(record.userId || "").trim(),
    studentName: String(record.studentName || "").trim(),
    className: String(record.className || "").trim(),
    studentId: String(record.studentId || "").trim(),
    textContent: String(record.textContent || "").trim(),
    attachments: asJsonArray(record.attachments),
    previewText: String(record.previewText || "").trim(),
    pageEstimate: Number(record.pageEstimate) || 0,
    createdAt: record.createdAt || new Date().toISOString(),
    updatedAt: record.updatedAt || record.createdAt || new Date().toISOString(),
    score: record.score || null,
    review: record.review || { annotations: [], directScore: null, totalFromMarks: 0, updatedAt: null, reviewedBy: "" },
  };
}

function getSubmissionPreviewPayload(submission) {
  const primaryAttachment = asJsonArray(submission.attachments)[0] || null;
  const attachmentExt = primaryAttachment?.ext || path.extname(String(primaryAttachment?.name || "")).toLowerCase();
  return {
    id: submission.id,
    type: submission.type,
    projectTitle: submission.projectTitle,
    studentName: submission.studentName,
    className: submission.className,
    studentId: submission.studentId,
    textContent: submission.textContent || "",
    previewText: submission.previewText || "",
    pageEstimate: submission.pageEstimate || 0,
    primaryAttachment,
    attachmentExt,
    score: submission.score || null,
    review: submission.review || { annotations: [], directScore: null, totalFromMarks: 0 },
  };
}

function getSmtpConfig() {
  return {
    host: String(process.env.SMTP_HOST || "").trim(),
    port: Number(process.env.SMTP_PORT || 465),
    user: String(process.env.SMTP_USER || "").trim(),
    pass: String(process.env.SMTP_PASS || "").trim(),
    from: String(process.env.SMTP_FROM || process.env.SMTP_USER || "").trim(),
    secure: String(process.env.SMTP_SECURE || "true").toLowerCase() !== "false",
  };
}

function cleanupExpiredPasswordCodes() {
  const now = Date.now();
  const active = getPasswordCodes().filter((item) => new Date(item.expiresAt).getTime() > now);
  savePasswordCodes(active);
  return active;
}

function createPasswordResetCode(user) {
  const code = String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const codes = cleanupExpiredPasswordCodes().filter((item) => item.userId !== user.id);
  codes.unshift({
    id: newId("pwd-code"),
    userId: user.id,
    role: user.role,
    username: user.username,
    email: user.email || "",
    code,
    expiresAt,
    createdAt: new Date().toISOString(),
  });
  savePasswordCodes(codes.slice(0, 500));
  return { code, expiresAt };
}

function consumePasswordResetCode(user, code) {
  const now = Date.now();
  const codes = cleanupExpiredPasswordCodes();
  const target = codes.find(
    (item) => item.userId === user.id && String(item.code || "").trim() === String(code || "").trim() && new Date(item.expiresAt).getTime() > now,
  );
  if (!target) return false;
  savePasswordCodes(codes.filter((item) => item.id !== target.id));
  return true;
}

function readSmtpResponse(socket, expectedPrefixes) {
  return new Promise((resolve, reject) => {
    let buffer = "";
    const onData = (chunk) => {
      buffer += chunk.toString("utf8");
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const lastLine = lines[lines.length - 1] || "";
      if (!/^\d{3}[ -]/.test(lastLine)) return;
      if (/\d{3}-/.test(lastLine)) return;
      socket.off("data", onData);
      if (!expectedPrefixes.some((prefix) => lastLine.startsWith(prefix))) {
        reject(new Error(`SMTP 鍝嶅簲寮傚父锛?{lastLine}`));
        return;
      }
      resolve(lastLine);
    };
    socket.on("data", onData);
    socket.once("error", reject);
  });
}

async function sendSmtpCommand(socket, command, expectedPrefixes) {
  socket.write(`${command}\r\n`);
  return readSmtpResponse(socket, expectedPrefixes);
}

async function sendMailBySmtp({ to, subject, text }) {
  const config = getSmtpConfig();
  if (!config.host || !config.from) {
    throw new Error("鏈嶅姟鍣ㄥ皻鏈厤缃?SMTP 鍙戜俊鍙傛暟銆?");
  }

  const headers = [
    `From: ${config.from}`,
    `To: ${to}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    `Subject: =?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`,
    "",
    text,
  ].join("\r\n");

  const connector = config.secure ? tls.connect : net.connect;
  const socket = await new Promise((resolve, reject) => {
    const client = connector(
      { host: config.host, port: config.port, servername: config.host },
      () => resolve(client),
    );
    client.setEncoding("utf8");
    client.once("error", reject);
  });

  try {
    await readSmtpResponse(socket, ["220"]);
    await sendSmtpCommand(socket, `EHLO ${config.host}`, ["250"]);
    if (config.user && config.pass) {
      await sendSmtpCommand(socket, "AUTH LOGIN", ["334"]);
      await sendSmtpCommand(socket, Buffer.from(config.user, "utf8").toString("base64"), ["334"]);
      await sendSmtpCommand(socket, Buffer.from(config.pass, "utf8").toString("base64"), ["235"]);
    }
    await sendSmtpCommand(socket, `MAIL FROM:<${config.from}>`, ["250"]);
    await sendSmtpCommand(socket, `RCPT TO:<${to}>`, ["250", "251"]);
    await sendSmtpCommand(socket, "DATA", ["354"]);
    socket.write(`${headers.replace(/\r?\n\./g, "\r\n..")}\r\n.\r\n`);
    await readSmtpResponse(socket, ["250"]);
    await sendSmtpCommand(socket, "QUIT", ["221"]);
  } finally {
    socket.end();
  }
}

function getBearerToken(req) {
  const header = req.headers.authorization || "";
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : "";
}

function getAuthState(req) {
  const token = getBearerToken(req);
  if (!token) {
    return { token: "", session: null, user: null };
  }

  const sessions = getSessions();
  const session = sessions.find((item) => item.token === token) || null;
  if (!session) {
    return { token, session: null, user: null };
  }

  const users = getUsers();
  const user = users.find((item) => item.id === session.userId) || null;
  return { token, session, user };
}

function ensureRole(res, authState, roles) {
  if (!authState.user) {
    failJson(res, 401, "璇峰厛鐧诲綍銆?");
    return false;
  }
  if (!roles.includes(authState.user.role)) {
    failJson(res, 403, "褰撳墠璐﹀彿鏃犳潈闄愭墽琛屾鎿嶄綔銆?");
    return false;
  }
  return true;
}

function ensureApproved(res, authState) {
  if (!authState.user) {
    failJson(res, 401, "璇峰厛鐧诲綍銆?");
    return false;
  }
  if (authState.user.approved === false) {
    failJson(res, 403, "璐﹀彿灏氭湭閫氳繃鏁欏笀瀹℃牳锛屽綋鍓嶅彧鑳芥祻瑙堢煡璇嗗浘璋卞拰璧勬枡銆?");
    return false;
  }
  return true;
}

function ensureRoleAndApproved(res, authState, roles) {
  return ensureRole(res, authState, roles) && ensureApproved(res, authState);
}

function canManageTargetUser(manager, target) {
  if (!manager || !target) return false;
  if (manager.role === "admin") return target.id !== manager.id;
  if (manager.role === "teacher") return target.role === "student";
  return false;
}

function canUseTeacherTools(user) {
  return Boolean(user && user.approved !== false && (user.role === "admin" || user.role === "teacher"));
}

function newSessionToken(userId) {
  const sessions = getSessions().filter((item) => item.userId !== userId);
  const token = crypto.randomBytes(24).toString("hex");
  sessions.push({
    token,
    userId,
    createdAt: new Date().toISOString(),
  });
  saveSessions(sessions);
  return token;
}

function removeSessionToken(token) {
  if (!token) return;
  const sessions = getSessions().filter((item) => item.token !== token);
  saveSessions(sessions);
}

function countTextUnits(text) {
  const cjkCount = (text.match(/[\u4e00-\u9fff]/g) || []).length;
  const wordCount = (text.replace(/[\u4e00-\u9fff]/g, " ").match(/[A-Za-z0-9_]+/g) || []).length;
  return cjkCount + wordCount;
}

function clampNumber(value, min, max) {
  const numberValue = Number(value);
  if (!Number.isFinite(numberValue)) return min;
  return Math.min(max, Math.max(min, Math.round(numberValue)));
}

function mapToTeachingScore(rawScore) {
  return clampNumber(70 + (clampNumber(rawScore, 0, 100) / 100) * 30, 70, 100);
}

function normalizeScoreObject(score) {
  const wordCount = Number(score?.wordCount) || 0;
  const lengthScore = clampNumber(score?.lengthScore ?? 20, 18, 27);
  const relevanceScore = clampNumber(score?.relevanceScore ?? 18, 17, 22);
  const understandingScore = clampNumber(score?.understandingScore ?? 19, 18, 25);
  const rationalityScore = clampNumber(score?.rationalityScore ?? 18, 17, 23);
  const totalScore = clampNumber(score?.totalScore ?? lengthScore + relevanceScore + understandingScore + rationalityScore, 70, 97);
  return {
    totalScore,
    lengthScore,
    relevanceScore,
    understandingScore,
    rationalityScore,
    feedback: String(score?.feedback || "已完成评分。").slice(0, 320),
    source: score?.source || "heuristic",
    wordCount,
  };
}

function resolveProjectResource(resourceUrl) {
  if (!resourceUrl) return null;
  const cleanUrl = String(resourceUrl).split("#")[0].split("?")[0].replace(/^\/+/, "");
  if (!cleanUrl) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(cleanUrl);
  } catch {
    decoded = cleanUrl;
  }
  const candidate = path.resolve(rootPath, decoded);
  const relativeCandidate = path.relative(rootPath, candidate);
  if (relativeCandidate.startsWith("..") || path.isAbsolute(relativeCandidate)) {
    return null;
  }
  return candidate;
}

function getExperimentHtmlContext(reflection) {
  const filePath = resolveProjectResource(reflection.simUrl);
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return {
      available: false,
      filePath: reflection.simUrl || "",
      excerpt: "鏈壘鍒板搴?HTML 瀹為獙鏂囦欢锛岃瘎鍒嗗彧鑳戒緷鎹疄楠屽悕绉般€佺煡璇嗙偣璇存槑鍜屽鐢熷績寰椼€?",
    };
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext !== ".html" && ext !== ".htm") {
    return {
      available: false,
      filePath,
      excerpt: "瀵瑰簲瀹為獙璧勬簮涓嶆槸 HTML 鏂囦欢锛屾棤娉曡鍙栦唬鐮佸疄鐜般€?",
    };
  }
  const source = readUtf8File(filePath);
  const compact = source
    .replace(/<script\b/gi, "\n<script")
    .replace(/<style\b/gi, "\n<style")
    .replace(/\r/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .slice(0, 14000);
  return {
    available: true,
    filePath: path.relative(rootPath, filePath),
    excerpt: compact,
  };
}

function escapeCsvValue(value) {
  return `"${String(value ?? "").replace(/"/g, "\"\"")}"`;
}

function decodeXmlEntities(value) {
  return String(value || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function getZipEntry(buffer, targetName) {
  let eocdOffset = -1;
  for (let offset = buffer.length - 22; offset >= 0; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) return null;
  const entryCount = buffer.readUInt16LE(eocdOffset + 10);
  const centralOffset = buffer.readUInt32LE(eocdOffset + 16);
  let cursor = centralOffset;
  for (let index = 0; index < entryCount; index += 1) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50) return null;
    const compressionMethod = buffer.readUInt16LE(cursor + 10);
    const compressedSize = buffer.readUInt32LE(cursor + 20);
    const nameLength = buffer.readUInt16LE(cursor + 28);
    const extraLength = buffer.readUInt16LE(cursor + 30);
    const commentLength = buffer.readUInt16LE(cursor + 32);
    const localOffset = buffer.readUInt32LE(cursor + 42);
    const name = buffer.slice(cursor + 46, cursor + 46 + nameLength).toString("utf8");
    if (name === targetName) {
      if (buffer.readUInt32LE(localOffset) !== 0x04034b50) return null;
      const localNameLength = buffer.readUInt16LE(localOffset + 26);
      const localExtraLength = buffer.readUInt16LE(localOffset + 28);
      const dataStart = localOffset + 30 + localNameLength + localExtraLength;
      const compressed = buffer.slice(dataStart, dataStart + compressedSize);
      if (compressionMethod === 0) return compressed;
      if (compressionMethod === 8) return zlib.inflateRawSync(compressed);
      return null;
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

function readDocxText(filePath) {
  const buffer = fs.readFileSync(filePath);
  const documentXml = getZipEntry(buffer, "word/document.xml");
  if (!documentXml) {
    throw new Error("未能读取 Word 正文内容，请确认文件为 .docx 格式。");
  }
  return decodeXmlEntities(
    documentXml
      .toString("utf8")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<[^>]+>/g, ""),
  );
}

function normalizeAnswerTokens(value) {
  const text = Array.isArray(value) ? value.join("") : String(value || "");
  const normalized = text
    .replace(/正确|对|√|true|yes/gi, "T")
    .replace(/错误|错|×|false|no/gi, "F")
    .toUpperCase();
  return [...new Set(normalized.match(/[A-H]|T|F/g) || [])];
}

function roundNumber(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round((Number(value) || 0) * factor) / factor;
}

function parsePositiveScore(value) {
  const score = Number(value);
  return Number.isFinite(score) && score > 0 ? score : null;
}

function extractQuestionPointInfo(rawTitle) {
  let title = String(rawTitle || "").trim();
  let points = null;
  const patterns = [
    /[（(【\[]\s*(\d+(?:\.\d+)?)\s*分(?:值)?\s*[）)】\]]\s*$/i,
    /(?:本题|分值|每题)\s*[：:]\s*(\d+(?:\.\d+)?)\s*分?\s*$/i,
    /(?:^|\s)(\d+(?:\.\d+)?)\s*分\s*$/i,
  ];
  for (const pattern of patterns) {
    const match = title.match(pattern);
    if (!match) continue;
    points = parsePositiveScore(match[1]);
    title = title.replace(match[0], "").trim();
    break;
  }
  return { title, points };
}

function detectQuizTotalScore(text) {
  const source = String(text || "");
  const patterns = [
    /(?:总分|满分|试卷总分|本测验总分)\s*[：: ]\s*(\d+(?:\.\d+)?)\s*分/iu,
    /(?:总分|满分|试卷总分|本测验总分)\s*(\d+(?:\.\d+)?)\s*分/iu,
    /(?:全卷|本卷|试卷|本试题|本测验)?共\s*(\d+(?:\.\d+)?)\s*分/iu,
  ];
  for (const pattern of patterns) {
    const match = source.match(pattern);
    if (match) return parsePositiveScore(match[1]);
  }
  return null;
}

function finalizeQuizStructure(questions, declaredTotalScore = null) {
  const normalizedQuestions = Array.isArray(questions) ? questions.slice() : [];
  const scoredQuestions = normalizedQuestions.filter((item) => parsePositiveScore(item.points));
  const unscoredQuestions = normalizedQuestions.filter((item) => !parsePositiveScore(item.points));
  const knownScore = roundNumber(scoredQuestions.reduce((sum, item) => sum + (parsePositiveScore(item.points) || 0), 0));
  const declared = parsePositiveScore(declaredTotalScore);

  if (declared && unscoredQuestions.length && declared >= knownScore) {
    const remaining = declared - knownScore;
    const distributed = remaining > 0 ? roundNumber(remaining / unscoredQuestions.length) : 0;
    unscoredQuestions.forEach((item) => {
      item.points = distributed > 0 ? distributed : 1;
    });
  } else if (scoredQuestions.length && unscoredQuestions.length) {
    const fallback = roundNumber(knownScore / scoredQuestions.length) || 1;
    unscoredQuestions.forEach((item) => {
      item.points = fallback;
    });
  } else if (!scoredQuestions.length) {
    if (declared && normalizedQuestions.length) {
      const averageScore = roundNumber(declared / normalizedQuestions.length) || 1;
      normalizedQuestions.forEach((item) => {
        item.points = averageScore;
      });
    } else {
      normalizedQuestions.forEach((item) => {
        item.points = 1;
      });
    }
  }

  const totalScore = roundNumber(
    normalizedQuestions.reduce((sum, item) => sum + (parsePositiveScore(item.points) || 0), 0),
  );

  return {
    questions: normalizedQuestions.map((item, index) => ({
      ...item,
      id: String(item.id || `q${index + 1}`),
      points: parsePositiveScore(item.points) || 1,
    })),
    totalScore: totalScore || (normalizedQuestions.length ? normalizedQuestions.length : 0),
  };
}

function getQuizAttemptTotalScore(attempt) {
  const direct = parsePositiveScore(attempt?.totalScore ?? attempt?.maxScore);
  if (direct) return direct;
  const numericScore = Number(attempt?.score);
  if (Number.isFinite(numericScore) && numericScore >= 0 && numericScore <= 100) return 100;
  return parsePositiveScore(attempt?.total) || 100;
}

function getQuizAttemptScoreRatio(attempt) {
  const totalScore = getQuizAttemptTotalScore(attempt);
  const score = Number(attempt?.score);
  if (!Number.isFinite(score) || !totalScore) return null;
  return Math.max(0, Math.min(1, score / totalScore));
}

function parseQuizText(text, quizName = "") {
  const declaredTotalScore = detectQuizTotalScore(text);
  const lines = String(text || "")
    .replace(/\r/g, "\n")
    .split(/\n+/)
    .flatMap((line) =>
      String(line || "")
        .replace(/([A-Ha-h])[\.、．\)]/g, "\n$1. ")
        .split(/\n+/),
    )
    .map((line) => line.trim())
    .filter(Boolean);
  const questions = [];
  let current = null;
  let sectionType = "single";

  const flush = () => {
    if (!current) return;
    if (current.type === "judge" && !Object.keys(current.options || {}).length) {
      current.options = { T: "正确", F: "错误" };
    }
    const optionKeys = Object.keys(current.options || {});
    if (current.title && optionKeys.length >= 2 && current.answer.length) {
      current.id = `q${questions.length + 1}`;
      current.type = current.type || (current.answer.length > 1 ? "multiple" : "single");
      questions.push(current);
    }
    current = null;
  };

  for (const line of lines) {
    if (/不定项选择|多项选择|多选/i.test(line)) {
      flush();
      sectionType = "multiple";
      continue;
    }
    if (/判断题|判断正误|正误判断/i.test(line)) {
      flush();
      sectionType = "judge";
      continue;
    }
    if (/单项选择|单选/i.test(line)) {
      flush();
      sectionType = "single";
      continue;
    }

    const questionMatch = line.match(/^((?:\d+)|(?:[一二三四五六七八九十]+))[\.、．\)）]\s*(.+)$/);
    const optionMatch = line.match(/^[（(]?([A-Ha-h])[)）\.、．:：]?\s*(.+)$/);
    const answerMatch = line.match(/^(?:答案|参考答案|正确答案|标准答案)[:：]?\s*(.+)$/);

    if (questionMatch) {
      flush();
      const pointInfo = extractQuestionPointInfo(questionMatch[2].replace(/(?:答案|参考答案|正确答案|标准答案)[:：].*$/, "").trim());
      current = {
        title: pointInfo.title,
        options: {},
        answer: [],
        type: sectionType,
        points: pointInfo.points,
      };
      const inlineAnswer = line.match(/(?:答案|参考答案|正确答案|标准答案)[:：]?\s*(.+)$/);
      if (inlineAnswer) {
        current.answer = normalizeAnswerTokens(inlineAnswer[1]);
      }
      continue;
    }

    if (!current) continue;
    if (optionMatch) {
      current.options[optionMatch[1].toUpperCase()] = optionMatch[2].trim();
      continue;
    }
    if (answerMatch) {
      current.answer = normalizeAnswerTokens(answerMatch[1]);
      continue;
    }
    if (!Object.keys(current.options).length && !current.answer.length) {
      current.title = `${current.title} ${line}`.trim();
    }
  }
  flush();

  const finalized = finalizeQuizStructure(questions, declaredTotalScore);

  return {
    title: quizName || "知识点自测",
    questions: finalized.questions,
    total: finalized.questions.length,
    totalScore: finalized.totalScore,
  };
}

function getPythonCommandCandidates() {
  const configured = String(process.env.PYTHON_BIN || "").trim();
  const candidates = [];
  if (configured) candidates.push([configured]);
  if (process.platform === "win32") {
    candidates.push(["py", "-3"]);
    candidates.push(["python"]);
  } else {
    candidates.push(["python3"]);
    candidates.push(["python"]);
  }
  return candidates;
}

function summarizeExternalToolError(text, fallback = "外部工具执行失败。") {
  const raw = String(text || "").trim();
  if (!raw) return fallback;
  const cleaned = raw.replace(/\r/g, "");
  const lines = cleaned.split("\n").map((item) => item.trim()).filter(Boolean);
  const importError = lines.find((line) => /ImportError|ModuleNotFoundError|RuntimeError|SyntaxError|No module named/i.test(line));
  if (importError) return importError;
  const tracebackIndex = lines.findIndex((line) => /Traceback/i.test(line));
  if (tracebackIndex >= 0 && lines[tracebackIndex + 1]) {
    return `${lines[tracebackIndex]} ${lines[tracebackIndex + 1]}`;
  }
  return lines.slice(0, 3).join(" ").slice(0, 280) || fallback;
}

function exportReviewedPdf(submission, type) {
  const attachment = asJsonArray(submission.attachments)[0] || null;
  const filePath = resolveProjectResource(attachment?.url || "");
  if (!attachment?.url || !filePath || !fs.existsSync(filePath)) {
    throw new Error("未找到可导出的 PDF 原文件。");
  }
  if (path.extname(filePath).toLowerCase() !== ".pdf") {
    throw new Error("当前仅支持导出带批注 PDF，请先上传 PDF 文件。");
  }
  if (!fs.existsSync(pdfAnnotatorScript)) {
    throw new Error("未找到 PDF 批注脚本。");
  }

  const tempDir = path.join(os.tmpdir(), "hv-sim-pdf-export");
  ensureDirectory(tempDir);
  const payloadPath = path.join(tempDir, `${newId("review-payload")}.json`);
  const outputPath = path.join(tempDir, `${sanitizeFileName(submission.projectTitle || "review")}-${Date.now()}.pdf`);
  const payload = {
    annotations: asJsonArray(submission.review?.annotations),
    feedback: String(submission.score?.feedback || ""),
    totalScore: submission.score?.totalScore ?? "",
    scoreSource: String(submission.score?.source || ""),
    typeLabel: type === "report" ? "课程报告" : "课程作业",
    nodeName: submission.nodeName || "",
    projectTitle: submission.projectTitle || "",
    studentName: submission.studentName || "",
    className: submission.className || "",
    studentId: submission.studentId || "",
  };
  fs.writeFileSync(payloadPath, JSON.stringify(payload), "utf8");

  let lastError = "";
  for (const candidate of getPythonCommandCandidates()) {
    const [command, ...baseArgs] = candidate;
    const result = spawnSync(command, [...baseArgs, pdfAnnotatorScript, filePath, outputPath, payloadPath], {
      cwd: rootPath,
      encoding: "utf8",
      windowsHide: true,
    });
    if (!result.error && result.status === 0 && fs.existsSync(outputPath)) {
      const buffer = fs.readFileSync(outputPath);
      try { fs.unlinkSync(payloadPath); } catch {}
      try { fs.unlinkSync(outputPath); } catch {}
      return buffer;
    }
    lastError = summarizeExternalToolError(result.error?.message || result.stderr || result.stdout, lastError || "PDF 批注导出失败。");
  }

  try { fs.unlinkSync(payloadPath); } catch {}
  try { if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath); } catch {}
  throw new Error(`PDF 批注导出失败：${String(lastError || "未找到可用的 Python 运行环境或依赖。").trim()}`);
}

function renderPdfPreviewPages(filePath) {
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error("未找到可预览的 PDF 文件。");
  }
  if (!fs.existsSync(pdfAnnotatorScript)) {
    throw new Error("未找到 PDF 预览脚本。");
  }

  let lastError = "";
  for (const candidate of getPythonCommandCandidates()) {
    const [command, ...baseArgs] = candidate;
    const result = spawnSync(command, [...baseArgs, pdfAnnotatorScript, "--preview", filePath], {
      cwd: rootPath,
      encoding: "utf8",
      windowsHide: true,
      maxBuffer: 256 * 1024 * 1024,
    });
    if (!result.error && result.status === 0) {
      try {
        const payload = JSON.parse(result.stdout || "{}");
        if (Array.isArray(payload?.pages) && payload.pages.length) {
          return payload;
        }
      } catch (error) {
        lastError = summarizeExternalToolError(error.message, lastError || "PDF 预览生成失败。");
      }
    }
    lastError = summarizeExternalToolError(result.error?.message || result.stderr || result.stdout, lastError || "PDF 预览生成失败。");
  }
  throw new Error(`PDF 预览生成失败：${String(lastError || "未找到可用的 Python 运行环境或依赖。").trim()}`);
}

function readQuizFromResource(resourceUrl, quizName = "") {
  const filePath = resolveProjectResource(resourceUrl);
  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    throw new Error("未找到测试题文件。");
  }
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".json") {
    const data = readJsonFile(filePath, null);
    const questions = Array.isArray(data?.questions) ? data.questions : Array.isArray(data) ? data : [];
    const finalized = finalizeQuizStructure(
      questions
        .map((item, index) => {
          const answer = normalizeAnswerTokens(item.answer);
          const type = item.type || (answer.some((value) => value === "T" || value === "F") ? "judge" : answer.length > 1 ? "multiple" : "single");
          const options = Array.isArray(item.options)
            ? Object.fromEntries(item.options.map((value, optionIndex) => [String.fromCharCode(65 + optionIndex), String(value)]))
            : item.options || (type === "judge" ? { T: "正确", F: "错误" } : {});
          const pointInfo = extractQuestionPointInfo(String(item.title || item.question || ""));
          return {
            id: String(item.id || `q${index + 1}`),
            title: pointInfo.title,
            options,
            answer,
            type,
            points: parsePositiveScore(item.points ?? item.score ?? pointInfo.points),
          };
        })
        .filter((item) => item.title && Object.keys(item.options || {}).length >= 2 && item.answer.length),
      parsePositiveScore(data?.totalScore ?? data?.totalPoints ?? data?.score),
    );
    return {
      title: data?.title || quizName || path.basename(filePath),
      questions: finalized.questions,
      total: finalized.questions.length,
      totalScore: finalized.totalScore,
    };
  }
  if (ext === ".docx") return parseQuizText(readDocxText(filePath), quizName || path.basename(filePath));
  if (ext === ".txt") return parseQuizText(readUtf8File(filePath), quizName || path.basename(filePath));
  if (ext === ".doc") {
    throw new Error("暂不支持旧版 .doc 二进制文档自动解析，请在 Word 中另存为 .docx 后再关联。");
  }
  throw new Error("测试题文件仅支持 .docx、.txt 或 .json。");
}

function publicQuizPayload(quiz) {
  return {
    title: quiz.title,
    total: quiz.questions.length,
    totalScore: quiz.totalScore,
    questions: quiz.questions.map((item) => ({
      id: item.id,
      title: item.title,
      type: item.type,
      options: item.options,
      points: item.points,
    })),
  };
}

function scoreQuizAttempt(quiz, answers) {
  const details = quiz.questions.map((question) => {
    const expected = normalizeAnswerTokens(question.answer).sort();
    const rawAnswer = answers?.[question.id];
    const rawItems = Array.isArray(rawAnswer) ? rawAnswer : rawAnswer ? [rawAnswer] : [];
    const actual = normalizeAnswerTokens(rawItems).sort();
    const correct = expected.length === actual.length && expected.every((item, index) => item === actual[index]);
    return {
      id: question.id,
      title: question.title,
      correct,
      points: parsePositiveScore(question.points) || 1,
      earnedScore: correct ? parsePositiveScore(question.points) || 1 : 0,
      answer: expected,
      selected: actual,
    };
  });
  const correctCount = details.filter((item) => item.correct).length;
  const total = quiz.questions.length || 1;
  const totalScore = roundNumber(quiz.totalScore || details.reduce((sum, item) => sum + (parsePositiveScore(item.points) || 0), 0) || total);
  const rawScore = roundNumber(details.reduce((sum, item) => sum + (Number(item.earnedScore) || 0), 0));
  return {
    score: rawScore,
    totalScore,
    mastery: totalScore ? rawScore / totalScore : null,
    correctCount,
    total,
    details,
  };
}

function normalizeQuizAttemptRecord(record) {
  if (!record || typeof record !== "object") return record;
  let changed = false;
  const next = { ...record };
  let parsedQuiz = null;

  const ensureParsedQuiz = () => {
    if (parsedQuiz !== null) return parsedQuiz;
    try {
      parsedQuiz = next.quizUrl ? readQuizFromResource(next.quizUrl, next.quizName || "") : undefined;
    } catch {
      parsedQuiz = undefined;
    }
    return parsedQuiz;
  };

  if (!parsePositiveScore(next.totalScore)) {
    const inferredQuiz = ensureParsedQuiz();
    const inferredTotalScore = parsePositiveScore(inferredQuiz?.totalScore);
    const numericScore = Number(next.score);
    if (inferredTotalScore) {
      next.totalScore = inferredTotalScore;
      if (Number.isFinite(numericScore) && numericScore >= 0 && numericScore <= 100) {
        next.score = roundNumber((numericScore / 100) * inferredTotalScore);
      }
      changed = true;
    } else if (Number.isFinite(numericScore) && numericScore >= 0 && numericScore <= 100) {
      next.totalScore = 100;
      changed = true;
    }
  }

  const expectedMastery = getQuizAttemptScoreRatio(next);
  if (expectedMastery != null && Math.abs(Number(next.mastery ?? -1) - expectedMastery) > 0.0001) {
    next.mastery = expectedMastery;
    changed = true;
  }

  if (!Number.isFinite(Number(next.total)) && Array.isArray(next.details)) {
    next.total = next.details.length;
    changed = true;
  }

  const parsedQuizForDetails = ensureParsedQuiz();
  if (parsedQuizForDetails?.questions?.length && Array.isArray(next.details) && next.details.length === parsedQuizForDetails.questions.length) {
    next.details = next.details.map((detail, index) => {
      const question = parsedQuizForDetails.questions[index];
      const points = parsePositiveScore(detail?.points ?? question?.points) || 1;
      const enriched = {
        ...detail,
        title: String(detail?.title || question?.title || ""),
        points,
        earnedScore: detail?.correct ? points : 0,
      };
      if (
        enriched.title !== detail?.title ||
        Number(enriched.points) !== Number(detail?.points) ||
        Number(enriched.earnedScore) !== Number(detail?.earnedScore)
      ) {
        changed = true;
      }
      return enriched;
    });
  }

  return changed ? next : record;
}

function getHeuristicScore(reflection) {
  const text = String(reflection.content || "");
  const wordCount = countTextUnits(text);

  let lengthScore = 18;
  if (wordCount >= 80) lengthScore = 21;
  if (wordCount >= 140) lengthScore = 24;
  if (wordCount >= 220) lengthScore = 27;

  const rawKeywords = [
    reflection.nodeName,
    reflection.simName,
    reflection.nodeDescription,
    "瀹為獙",
    "鐭ヨ瘑鐐?",
    "鐜拌薄",
    "鍘熷洜",
    "鍒嗘瀽",
    "杩囩▼",
    "缁撹",
  ].filter(Boolean);

  const keywords = [...new Set(
    rawKeywords
      .flatMap((item) => String(item).replace(/[锛屻€傦紱锛氥€佲€溾€濃€樷€欙紙锛?)銆愩€戙€娿€?.;:!?/\r\n\t]/g, " ").split(/\s+/))
      .map((item) => item.trim())
      .filter((item) => item.length >= 2 && item.length <= 18),
  )];

  const matchCount = keywords.reduce((count, keyword) => count + (text.includes(keyword) ? 1 : 0), 0);
  const reasoningCount = ["因为", "因此", "所以", "说明", "表明", "原因", "导致", "验证", "现象", "分析"].reduce(
    (count, keyword) => count + (text.includes(keyword) ? 1 : 0),
    0,
  );
  const relevanceScore = clampNumber(17 + matchCount * 0.9, 17, 22);
  const understandingScore = clampNumber(18 + matchCount * 1.0, 18, 25);
  const rationalityScore = clampNumber(17 + reasoningCount * 1.2, 17, 23);
  const totalScore = clampNumber(lengthScore + relevanceScore + understandingScore + rationalityScore, 70, 97);
  const inaccurateAspect =
    matchCount <= 1
      ? `对“${reflection.nodeName || reflection.simName || "当前实验"}”相关知识点的指向还不够明确`
      : reasoningCount <= 1
        ? "对实验现象与理论机理之间的因果说明还不够充分"
        : "部分术语和现象描述还可以再准确一些";
  const likelyReason =
    wordCount < 80
      ? "常见原因是心得偏短，实验现象、参数变化和结论之间没有展开写清楚"
      : matchCount <= 1
        ? "常见原因是更多写了操作经过，但没有把结果和知识点概念对应起来"
        : "常见原因是把仿真步骤、观察现象和理论分析混写，导致论证层次不够清楚";

  return normalizeScoreObject({
    totalScore,
    lengthScore,
    relevanceScore,
    understandingScore,
    rationalityScore,
    feedback: `系统自动评分认为：${inaccurateAspect}。可能原因：${likelyReason}。建议补充实验现象、关键参数变化及其与知识点的对应分析。`,
    source: "heuristic",
    wordCount,
  });
}

function applyReflectionScore(target, score) {
  target.score = {
    totalScore: score.totalScore,
    lengthScore: score.lengthScore,
    relevanceScore: score.relevanceScore,
    understandingScore: score.understandingScore,
    rationalityScore: score.rationalityScore,
    feedback: score.feedback,
    source: score.source,
    wordCount: score.wordCount,
    scoredAt: new Date().toISOString(),
  };
  target.scoringStatus = "done";
  target.autoScoreError = "";
  target.updatedAt = new Date().toISOString();
}

function queueReflectionAutoScore(reflectionId) {
  reflectionAutoScoreQueue = reflectionAutoScoreQueue
    .catch(() => {})
    .then(async () => {
      const reflections = getReflections();
      const target = reflections.find((item) => item.id === reflectionId);
      if (!target || target.score?.totalScore != null) return;
      target.scoringStatus = "processing";
      target.autoScoreError = "";
      target.updatedAt = new Date().toISOString();
      saveReflections(reflections);
      try {
        const score = await scoreReflectionRecord(target);
        applyReflectionScore(target, score);
      } catch (error) {
        target.scoringStatus = "failed";
        target.autoScoreError = String(error?.message || "AI评分失败").slice(0, 200);
        target.updatedAt = new Date().toISOString();
      }
      saveReflections(reflections);
    });
}

function tryParseJsonFromText(text) {
  if (!text) return null;
  const match = String(text).match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

function requestJson(urlString, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlString);
    const isHttps = url.protocol === "https:";
    const transport = isHttps ? https : http;
    const payload = options.body ? Buffer.from(options.body, "utf8") : null;
    const timeout = Number(options.timeout || 60000);

    const request = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        method: options.method || "GET",
        path: `${url.pathname}${url.search}`,
        agent: isHttps ? httpsKeepAliveAgent : httpKeepAliveAgent,
        headers: {
          Accept: "application/json",
          ...(options.headers || {}),
          ...(payload ? { "Content-Length": payload.length } : {}),
        },
        timeout,
      },
      (response) => {
        const chunks = [];
        response.on("data", (chunk) => chunks.push(chunk));
        response.on("end", () => {
          const text = Buffer.concat(chunks).toString("utf8");
          resolve({
            statusCode: response.statusCode || 500,
            headers: response.headers,
            text,
          });
        });
      },
    );

    request.on("timeout", () => {
      request.destroy(new Error(`请求超时（已等待 ${Math.round(timeout / 1000)} 秒）。`));
    });
    request.on("error", reject);
    if (payload) {
      request.write(payload);
    }
    request.end();
  });
}

function extractTextLikePayload(payload) {
  if (typeof payload === "string") return payload;
  if (typeof payload === "number") return String(payload);
  if (Array.isArray(payload)) {
    return payload
      .map((item) => {
        if (typeof item === "string") return item;
        if (!item || typeof item !== "object") return "";
        return item.text || item.content || item.output_text || "";
      })
      .join("")
      .trim();
  }
  if (payload && typeof payload === "object") {
    return payload.text || payload.content || payload.output_text || "";
  }
  return "";
}

function extractAIStreamContent(responseJson) {
  const choice = responseJson?.choices?.[0] || {};
  return (
    extractTextLikePayload(choice?.delta?.content) ||
    extractTextLikePayload(choice?.delta?.text) ||
    extractTextLikePayload(choice?.message?.content) ||
    extractTextLikePayload(choice?.message?.text) ||
    extractTextLikePayload(responseJson?.output_text) ||
    ""
  );
}

function invokeAIChatStream(messages, onChunk, options = {}) {
  const config = getAIConfig();
  if (!config.baseUrl || !config.model || !config.apiKey) {
    throw new Error("鏁欏笀绔皻鏈厤缃?AI 鎺ュ彛銆?");
  }

  const endpoint = normalizeAIEndpoint(config.baseUrl);
  const profile = getAIChatProfile(options.chatMode);
  const payload = JSON.stringify({
    model: config.model,
    messages,
    temperature: 0.2,
    max_tokens: profile.maxTokens,
    stream: true,
  });

  return new Promise((resolve, reject) => {
    const url = new URL(endpoint);
    const isHttps = url.protocol === "https:";
    const transport = isHttps ? https : http;
    const bodyBuffer = Buffer.from(payload, "utf8");
    const request = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        method: "POST",
        path: `${url.pathname}${url.search}`,
        agent: isHttps ? httpsKeepAliveAgent : httpKeepAliveAgent,
        headers: {
          Accept: "text/event-stream",
          Authorization: `Bearer ${config.apiKey}`,
          "Content-Type": "application/json",
          "Content-Length": bodyBuffer.length,
        },
        timeout: aiRequestTimeoutMs,
      },
      (response) => {
        let fullContent = "";
        let buffer = "";
        const errorChunks = [];

        if ((response.statusCode || 500) < 200 || (response.statusCode || 500) >= 300) {
          response.on("data", (chunk) => errorChunks.push(chunk));
          response.on("end", () => {
            reject(new Error(buildAIErrorMessage(response.statusCode || 500, Buffer.concat(errorChunks).toString("utf8"), config)));
          });
          return;
        }

        response.on("data", (chunk) => {
          buffer += chunk.toString("utf8");
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop() || "";
          for (const frame of frames) {
            const dataLines = frame
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trim());
            for (const dataLine of dataLines) {
              if (!dataLine || dataLine === "[DONE]") continue;
              try {
                const parsed = JSON.parse(dataLine);
                const text = extractAIStreamContent(parsed);
                if (text) {
                  fullContent += text;
                  onChunk(text);
                }
              } catch {
                // Ignore malformed keep-alive chunks from upstream stream.
              }
            }
          }
        });

        response.on("end", () => {
          if (buffer.trim()) {
            const dataLines = buffer
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter((line) => line.startsWith("data:"))
              .map((line) => line.slice(5).trim());
            for (const dataLine of dataLines) {
              if (!dataLine || dataLine === "[DONE]") continue;
              try {
                const parsed = JSON.parse(dataLine);
                const text = extractAIStreamContent(parsed);
                if (text) {
                  fullContent += text;
                  onChunk(text);
                }
              } catch {
                // Ignore malformed trailing chunks.
              }
            }
          }
          if (!fullContent) {
        reject(new Error("AI 接口返回内容为空。"));
            return;
          }
          resolve({ model: config.model, content: fullContent });
        });
      },
    );

    request.on("timeout", () => {
      request.destroy(
        new Error(`AI 接口请求超时。后端已等待 ${Math.round(aiRequestTimeoutMs / 1000)} 秒仍未收到响应。当前实际请求地址：${endpoint}`),
      );
    });
    request.on("error", (error) => {
      const message = String(error?.message || error || "未知网络错误");
      reject(new Error(`AI 接口请求未成功发出：${message}。当前实际请求地址：${endpoint}`));
    });
    request.write(bodyBuffer);
    request.end();
  });
}

function extractAIContent(responseJson) {
  const choice = responseJson?.choices?.[0] || {};
  return (
    extractTextLikePayload(choice?.message?.content) ||
    extractTextLikePayload(choice?.message?.text) ||
    extractTextLikePayload(choice?.delta?.content) ||
    extractTextLikePayload(choice?.delta?.text) ||
    extractTextLikePayload(responseJson?.output_text) ||
    ""
  );
}

function truncateText(value, maxLength) {
  const text = String(value || "").trim();
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength)}\n鈥︹€︼紙鍐呭宸叉埅鏂互閬垮厤璇锋眰瓒呮椂锛塦`;
}

function normalizeChatRole(role) {
  const value = String(role || "user").toLowerCase();
  return ["user", "assistant", "system"].includes(value) ? value : "user";
}

function compactChatMessages(items, maxMessages = 8, maxContentLength = 1200) {
  const source = Array.isArray(items) ? items.slice(-maxMessages) : [];
  return source
    .map((item) => ({
      role: normalizeChatRole(item?.role),
      content: truncateText(item?.content, maxContentLength),
    }))
    .filter((item) => item.content);
}

function normalizeAIChatMode(mode) {
  return String(mode || "").toLowerCase() === "fast" ? "fast" : "standard";
}

function getAIChatProfile(mode) {
  const normalizedMode = normalizeAIChatMode(mode);
  if (normalizedMode === "fast") {
    return {
      mode: "fast",
      maxMessages: 4,
      maxContentLength: 700,
      nodeDescriptionLength: 240,
      nodeObjectiveLength: 160,
      maxTokens: 420,
    };
  }
  return {
    mode: "standard",
    maxMessages: 8,
    maxContentLength: 1200,
    nodeDescriptionLength: 600,
    nodeObjectiveLength: 400,
    maxTokens: 900,
  };
}

function buildCourseAIMessages(body) {
  const profile = getAIChatProfile(body?.chatMode);
  const messages = [
    {
      role: "system",
      content:
        profile.mode === "fast"
          ? "你是《高电压技术》课程 AI 助教。当前为极速答疑模式，请优先快速给出核心结论，再用 3-5 条简短要点辅助说明。只输出最终中文答案，不要展示思考过程、推理步骤、提示词重写过程、英文草稿或元话语。涉及变量或公式时，优先使用常见 Unicode 符号和简洁表达；如必须使用 LaTeX，请用 \\( ... \\) 或 $$ ... $$ 包裹，避免输出编码乱码。"
          : "你是《高电压技术》课程 AI 助教。请用清晰、准确、适合高校学生理解的中文回答。只输出最终中文答案，不要展示思考过程、推理步骤、提示词重写过程、英文草稿或元话语。涉及变量或公式时，优先使用常见 Unicode 符号和简洁表达；如必须使用 LaTeX，请用 \\( ... \\) 或 $$ ... $$ 包裹，避免输出编码乱码。",
    },
  ];
  if (body?.nodeContext) {
    messages.push({
      role: "system",
      content: `褰撳墠鐭ヨ瘑鐐癸細${truncateText(body.nodeContext.name, 80)}\n鐭ヨ瘑鐐硅鏄庯細${truncateText(body.nodeContext.description, profile.nodeDescriptionLength)}\n鏁欏鐩爣锛?{truncateText(body.nodeContext.objective, profile.nodeObjectiveLength)}`,
    });
  }
  for (const item of compactChatMessages(body?.messages, profile.maxMessages, profile.maxContentLength)) {
    messages.push(item);
  }
  return messages;
}

function getLastUserQuestion(items) {
  const messages = Array.isArray(items) ? items : [];
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const item = messages[index];
    if (normalizeChatRole(item?.role) === "user" && String(item?.content || "").trim()) {
      return String(item.content).trim();
    }
  }
  return "";
}

function recordAIUsage(user, body, reply) {
  if (!user) return;
  const nodeContext = body?.nodeContext || {};
  const usage = getAIUsage();
  usage.unshift({
    id: newId("ai"),
    userId: user.id,
    role: user.role,
    username: user.username,
    studentName: user.name,
    className: user.className,
    studentId: user.studentId,
    nodeId: String(nodeContext.id || ""),
    nodeName: String(nodeContext.name || "未选择知识点"),
    question: truncateText(getLastUserQuestion(body?.messages), 800),
    reply: truncateText(reply, 1200),
    createdAt: new Date().toISOString(),
  });
  saveAIUsage(usage.slice(0, 3000));
}

function summarizeAIResponseText(responseText) {
  const text = String(responseText || "");
  if (!text) return "涓婃父 AI 鏈嶅姟娌℃湁杩斿洖閿欒璇︽儏銆?";
  if (/<html[\s\S]*404 Not Found[\s\S]*nginx[\s\S]*<\/html>/i.test(text) || /<title>404 Not Found<\/title>/i.test(text)) {
    return "涓婃父 AI 鏈嶅姟杩斿洖浜?404 Not Found HTML 椤甸潰锛岄€氬父琛ㄧず鎺ュ彛鍦板潃璺緞涓嶆纭紝鎴栬姹傛病鏈夋墦鍒拌眴鍖?Chat Completions 鎺ュ彛銆?";
  }
  return text.replace(/\s+/g, " ").slice(0, 260);
}

function buildAIErrorMessage(statusCode, responseText, config) {
  const detail = summarizeAIResponseText(responseText);
  const endpoint = normalizeAIEndpoint(config.baseUrl || "");
  const hints = [];
  if (statusCode === 404) {
    hints.push(`褰撳墠瀹為檯璇锋眰鍦板潃涓猴細${endpoint}`);
  }
  if (/InvalidAction|specified action is invalid|action is invalid/i.test(responseText)) {
    hints.push("褰撳墠璇锋眰璺緞琚笂娓告ā鍨嬫湇鍔″垽瀹氫负鏃犳晥 Action锛岃纭鎺ュ彛鍦板潃鏄惁鎸囧悜鍏煎 OpenAI 鐨?chat/completions 鎺ュ彛銆?");
  }
  if (/<html[\s\S]*404 Not Found[\s\S]*nginx[\s\S]*<\/html>/i.test(responseText) || /<title>404 Not Found<\/title>/i.test(responseText)) {
    hints.push("濡傛灉鎺ュ彛鍦板潃宸茬粡姝ｇ‘锛岃杩涗竴姝ユ鏌ユā鍨嬪悕绉版槸鍚︿笌璇ュ钩鍙拌姹備竴鑷达紝渚嬪妯″瀷鍚嶃€侀儴缃插悕鎴栨帹鐞嗘帴鍏ョ偣 ID銆?");
  }
  if (/unknown field "?messages"?/i.test(responseText)) {
    hints.push("褰撳墠鎺ュ彛涓嶈瘑鍒?messages 瀛楁锛岄€氬父琛ㄧず鎺ュ彛鍦板潃涓嶆槸 Chat Completions 瀵硅瘽鎺ュ彛锛屾垨鎵€閫夋ā鍨?鏈嶅姟涓嶆槸 OpenAI 鍏煎瀵硅瘽鎺ュ彛銆?");
  }
  if (!/\/chat\/completions\/?$/i.test(endpoint)) {
    hints.push("褰撳墠鎺ュ彛鍦板潃鏃犳硶鑷姩褰掍竴鍖栦负 /chat/completions锛岃鐩存帴濉啓瀹屾暣瀵硅瘽鎺ュ彛鍦板潃銆?");
  } else if (endpoint !== config.baseUrl) {
    hints.push(`绯荤粺宸插皢鎮ㄥ～鍐欑殑鎺ュ彛鍦板潃鑷姩褰掍竴鍖栦负锛?{endpoint}`);
  }
  const hintText = hints.length ? `\n閰嶇疆寤鸿锛?{hints.join(" ")}` : "";
  return `AI 鎺ュ彛璋冪敤澶辫触锛?{statusCode}锛夛細${detail}${hintText}`;
}

async function invokeAIChat(messages, options = {}) {
  const config = getAIConfig();
  if (!config.baseUrl || !config.model || !config.apiKey) {
    throw new Error("鏁欏笀绔皻鏈厤缃?AI 鎺ュ彛銆?");
  }

  const endpoint = normalizeAIEndpoint(config.baseUrl);
  const profile = getAIChatProfile(options.chatMode);
  const payload = JSON.stringify({
    model: config.model,
    messages,
    temperature: 0.2,
    max_tokens: profile.maxTokens,
    stream: false,
  });

  let response;
  try {
    response = await requestJson(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: payload,
      timeout: aiRequestTimeoutMs,
    });
  } catch (error) {
    const message = String(error?.message || error || "鏈煡缃戠粶閿欒");
    if (/瓒呮椂|timeout|ETIMEDOUT/i.test(message)) {
      throw new Error(`AI 鎺ュ彛璇锋眰瓒呮椂銆傚悗绔凡绛夊緟 ${Math.round(aiRequestTimeoutMs / 1000)} 绉掍粛鏈敹鍒板搷搴斻€傚綋鍓嶅疄闄呰姹傚湴鍧€锛?{endpoint}銆傝妫€鏌ヤ簯鏈嶅姟鍣ㄦ槸鍚﹁兘绋冲畾璁块棶鐏北鏂硅垷 443 绔彛銆佹ā鍨嬪悕绉版槸鍚︿负 ep- 寮€澶寸殑鎺ㄧ悊鎺ュ叆鐐?ID锛屾垨绋嶅悗閲嶈瘯銆俙`);
    }
    throw new Error(`AI 鎺ュ彛璇锋眰鏈垚鍔熷彂鍑猴細${message}銆傚綋鍓嶅疄闄呰姹傚湴鍧€锛?{endpoint}`);
  }

  if (response.statusCode < 200 || response.statusCode >= 300) {
    throw new Error(buildAIErrorMessage(response.statusCode, response.text, config));
  }

  let data;
  try {
    data = JSON.parse(response.text);
  } catch {
    throw new Error("AI 鎺ュ彛杩斿洖浜嗘棤娉曡В鏋愮殑 JSON銆?");
  }

  const content = extractAIContent(data);
  if (!content) {
    throw new Error("AI 鎺ュ彛杩斿洖鍐呭涓虹┖銆?");
  }

  return {
    model: config.model,
    content,
  };
}

async function scoreReflectionRecord(reflection) {
  const heuristic = getHeuristicScore(reflection);
  const config = getAIConfig();
  if (!config.baseUrl || !config.model || !config.apiKey) {
    return heuristic;
  }

  const htmlContext = getExperimentHtmlContext(reflection);
  const prompt = [
    "璇蜂綘浣滀负銆婇珮鐢靛帇鎶€鏈€嬭绋嬫暀甯堬紝瀵瑰鐢熻櫄鎷熶豢鐪熷疄楠屽績寰楄繘琛岃瘎鍒嗐€?",
    "璇勫垎鏃朵笉瑕佽仈缃戞悳绱紝涔熶笉瑕佸紩鐢ㄥ閮ㄧ綉缁滆祫鏂欙紱鍙兘渚濇嵁涓嬮潰缁欏嚭鐨勭煡璇嗙偣銆佸鐢熷績寰楋紝浠ュ強瀵瑰簲铏氭嫙瀹為獙 HTML 浠ｇ爜瀹炵幇鏉ュ垽鏂€?",
    "璇烽噸鐐瑰垎鏋愬鐢熷績寰楁槸鍚︽彁鍒颁簡 HTML 瀹為獙涓湡瀹炲瓨鍦ㄧ殑鐣岄潰銆佹寜閽€佸弬鏁般€佸姩鐢汇€佷氦浜掓祦绋嬨€佽绠楅€昏緫鎴栧疄楠岀幇璞°€?",
    "",
    "总分必须在 70-97 分之间，不允许低于 70 分，也不要给到 98-100 分。",
    "璇勫垎缁村害锛?",
    "1. 字数与完整度，18-27 分",
    "2. 与实验和知识点的相关性，17-22 分",
    "3. 对知识点的理解深度，18-25 分",
    "4. 分析合理性，17-23 分",
    "",
    "璇蜂弗鏍艰繑鍥?JSON锛屼笉瑕佽緭鍑?JSON 涔嬪鐨勬枃瀛楋細",
    "{",
    '  "lengthScore": 20,',
    '  "relevanceScore": 18,',
    '  "understandingScore": 19,',
    '  "rationalityScore": 18,',
    '  "totalScore": 70,',
    '  "feedback": "先指出学生对知识点理解不够准确的地方及可能原因，再给出简短建议，控制在120字内"',
    "}",
    "",
    `知识点：${reflection.nodeName || ""}`,
    `实验名称：${reflection.simName || ""}`,
    `知识点说明：${reflection.nodeDescription || ""}`,
    `实验 HTML 文件：${htmlContext.filePath || ""}`,
    `是否成功读取 HTML：${htmlContext.available ? "是" : "否"}`,
    "实验 HTML 代码摘录：",
    "```html",
    htmlContext.excerpt || "",
    "```",
    "",
    "学生心得：",
    reflection.content || "",
  ].join("\n");

  try {
    const result = await invokeAIChat([
      {
        role: "system",
        content: "浣犳槸涓€鍚嶄弗璋ㄧ殑楂樼數鍘嬫妧鏈绋嬫暀甯堬紝鎿呴暱缁撳悎瀹為獙椤甸潰 HTML 浠ｇ爜瀹炵幇瀵瑰鐢熷績寰楄繘琛岀粨鏋勫寲璇勫垎銆備笉寰楄仈缃戞悳绱㈡垨浣跨敤澶栭儴缃戠粶璧勬枡銆?",
      },
      {
        role: "user",
        content: prompt,
      },
    ]);
    const parsed = tryParseJsonFromText(result.content);
    if (!parsed) return heuristic;
    return normalizeScoreObject({
      totalScore: Number(parsed.totalScore) || heuristic.totalScore,
      lengthScore: Number(parsed.lengthScore) || heuristic.lengthScore,
      relevanceScore: Number(parsed.relevanceScore) || heuristic.relevanceScore,
      understandingScore: Number(parsed.understandingScore) || heuristic.understandingScore,
      rationalityScore: Number(parsed.rationalityScore) || heuristic.rationalityScore,
      feedback: String(parsed.feedback || "AI 已完成评分。").slice(0, 200),
      source: htmlContext.available ? "ai-html" : "ai",
      wordCount: heuristic.wordCount,
    });
  } catch {
    return heuristic;
  }
}

function clampScoreRange(value, min, max) {
  return Math.max(min, Math.min(max, Math.round(Number(value) || min)));
}

function summarizeSubmissionSource(submission) {
  const attachment = asJsonArray(submission.attachments)[0] || null;
  const preview = extractAttachmentPreviewText(attachment);
  const mergedText = [submission.textContent || "", preview.text || ""].filter(Boolean).join("\n\n");
  return {
    previewText: mergedText,
    pageEstimate: preview.pages || submission.pageEstimate || Math.max(1, Math.round(countTextUnits(mergedText) / 500)),
    attachment,
    filePath: preview.filePath || "",
  };
}

function heuristicAssignmentScore(submission) {
  const source = summarizeSubmissionSource(submission);
  const units = countTextUnits(source.previewText || submission.textContent || "");
  let total = 72;
  if (units >= 120) total = 78;
  if (units >= 220) total = 84;
  if (units >= 320) total = 88;
  return {
    totalScore: clampScoreRange(total, 70, 96),
    feedback: "宸蹭緷鎹綔涓氬唴瀹瑰畬鏁存€с€佺煡璇嗙偣璐村悎绋嬪害鍜岃〃杈炬儏鍐靛畬鎴愯瘎鍒嗐€?",
    source: "heuristic-assignment",
    pageEstimate: source.pageEstimate,
    wordCount: units,
  };
}

function heuristicReportScore(submission) {
  const source = summarizeSubmissionSource(submission);
  const text = source.previewText || submission.textContent || "";
  const units = countTextUnits(text);
  const pages = source.pageEstimate || 0;
  const hasAbstract = /鎽樿|abstract/i.test(text);
  const hasReference = /鍙傝€冩枃鐚畖references/i.test(text);
  const hasExperience = /浣撲細|蹇冨緱|鎬荤粨|缁撹/i.test(text);
  let total = 76;
  if (pages >= 5) total = 80;
  if (pages >= 8) total = 85;
  if (pages >= 12) total = 88;
  if (pages >= 15) total = 93;
  if (units >= 5000) total += 2;
  if (hasAbstract) total += 1;
  if (hasReference) total += 1;
  if (hasExperience) total += 1;
  return {
    totalScore: clampScoreRange(total, 70, 98),
    feedback: "宸蹭緷鎹绋嬫姤鍛婄瘒骞呫€佹憳瑕佽鑼冩€с€佹鏂囨€荤粨娣卞害銆佷釜浜轰綋浼氬強鍙傝€冩枃鐚儏鍐靛畬鎴愯瘎鍒嗐€?",
    source: "heuristic-report",
    pageEstimate: pages,
    wordCount: units,
  };
}

async function scoreSubmissionRecord(submission, type) {
  const heuristic = type === "report" ? heuristicReportScore(submission) : heuristicAssignmentScore(submission);
  const config = getAIConfig();
  if (!config.baseUrl || !config.model || !config.apiKey) return heuristic;

  const source = summarizeSubmissionSource(submission);
  const promptLines =
    type === "report"
      ? [
          "璇蜂綘浣滀负銆婇珮鐢靛帇鎶€鏈€嬭绋嬫暀甯堬紝瀵瑰鐢熻绋嬫姤鍛婅繘琛岃瘎鍒嗐€?",
          "璇勫垎鑼冨洿蹇呴』涓?70-98 鍒嗐€?",
          "璇勫垎鏃剁患鍚堣€冭檻锛氭姤鍛婄瘒骞呫€佹憳瑕佽鑼冩€с€佹鏂囧唴瀹规€荤粨娣卞害銆佷釜浜轰綋浼氬強鎬荤粨銆佸弬鑰冩枃鐚€?",
          "璇勫垎鍙傝€冿細15椤典互涓婁笖鍐呭鍏呭疄銆佹牸寮忚鑼冿紝閫氬父93鍒嗕互涓婏紱12椤典互涓婁笖杈冨厖瀹烇紝閫氬父88鍒嗕互涓婏紱8椤典互涓婂唴瀹瑰皻鍙紝閫氬父85鍒嗕互涓婏紱5椤靛乏鍙冲琛ュ厖杈冨厖瀹烇紝鍒?0鍒嗗乏鍙炽€?",
          "璇疯繑鍥?JSON锛歿\"totalScore\":95,\"feedback\":\"...\"}",
          `鐭ヨ瘑鐐癸細${submission.nodeName || ""}`,
          `鎶ュ憡鏍囬锛?{submission.projectTitle || ""}`,
          `浼扮畻椤垫暟锛?{source.pageEstimate || 0}`,
          "瀛︾敓姝ｆ枃鎴栨彁鍙栨枃鏈細",
          source.previewText || submission.textContent || "鏃犳鏂?",
        ]
      : [
          "璇蜂綘浣滀负銆婇珮鐢靛帇鎶€鏈€嬭绋嬫暀甯堬紝瀵瑰鐢熻绋嬩綔涓氳繘琛岃瘎鍒嗐€?",
          "璇勫垎鑼冨洿蹇呴』涓?70-98 鍒嗐€?",
          "璇勫垎閲嶇偣鑰冭檻浣滀笟瀹屾垚搴︺€佷笌瀵瑰簲鐭ヨ瘑鐐硅创鍒囩▼搴︺€佸唴瀹规繁搴︿笌涓汉鐞嗚В銆?",
          "璇疯繑鍥?JSON锛歿\"totalScore\":88,\"feedback\":\"...\"}",
          `鐭ヨ瘑鐐癸細${submission.nodeName || ""}`,
          `浣滀笟鏍囬锛?{submission.projectTitle || ""}`,
          "瀛︾敓姝ｆ枃鎴栨彁鍙栨枃鏈細",
          source.previewText || submission.textContent || "鏃犳鏂?",
        ];

  try {
    const result = await invokeAIChat([
      {
        role: "system",
        content:
          type === "report"
            ? "你是一名严谨的高电压技术课程教师，擅长对课程报告进行规范化评分。"
            : "你是一名严谨的高电压技术课程教师，擅长对课程作业进行规范化评分。",
      },
      {
        role: "user",
        content: promptLines.join("\n"),
      },
    ]);
    const parsed = tryParseJsonFromText(result.content);
    if (!parsed) return heuristic;
    return {
      totalScore: clampScoreRange(parsed.totalScore ?? heuristic.totalScore, 70, 98),
      feedback: String(parsed.feedback || heuristic.feedback).slice(0, 260),
      source: `ai-${type}`,
      pageEstimate: source.pageEstimate,
      wordCount: heuristic.wordCount,
    };
  } catch {
    return heuristic;
  }
}

function buildBootstrapPayload(authState) {
  const config = getAIConfig();
  const user = sanitizeUser(authState.user);
  const nodeLayouts = getNodeLayouts();
  let reflections = [];
  let launches = [];
  let pendingUsers = [];
  let quizAttempts = [];
  let aiUsage = [];
  let students = [];
  let assignmentProjects = [];
  let reportProjects = [];
  let assignmentSubmissions = [];
  let reportSubmissions = [];
  const nodeExtras = getNodeExtras();

  if (authState.user && authState.user.approved !== false) {
    const allReflections = getReflections();
    const allQuizAttempts = getQuizAttempts();
    const allLaunches = getLaunches();
    const allAIUsage = getAIUsage();
    const allAssignmentProjects = getAssignmentProjects();
    const allReportProjects = getReportProjects();
    const allAssignmentSubmissions = getAssignmentSubmissions();
    const allReportSubmissions = getReportSubmissions();
    if (authState.user.role === "admin" || authState.user.role === "teacher") {
      reflections = allReflections;
      quizAttempts = allQuizAttempts;
      launches = allLaunches;
      aiUsage = allAIUsage;
      assignmentProjects = allAssignmentProjects;
      reportProjects = allReportProjects;
      assignmentSubmissions = allAssignmentSubmissions;
      reportSubmissions = allReportSubmissions;
      students = getUsers()
        .filter((item) => item.role === "student" && item.approved !== false)
        .map(sanitizeUser);
      pendingUsers = getUsers()
        .filter((item) => item.approved === false && canManageTargetUser(authState.user, item))
        .map(sanitizeUser);
    } else {
      reflections = allReflections.filter((item) => item.userId === authState.user.id);
      launches = allLaunches.filter((item) => item.userId === authState.user.id);
      quizAttempts = allQuizAttempts.filter((item) => item.userId === authState.user.id);
      aiUsage = allAIUsage.filter((item) => item.userId === authState.user.id);
      assignmentProjects = allAssignmentProjects.filter((item) => item.visible !== false);
      reportProjects = allReportProjects.filter((item) => item.visible !== false);
      assignmentSubmissions = allAssignmentSubmissions.filter((item) => item.userId === authState.user.id);
      reportSubmissions = allReportSubmissions.filter((item) => item.userId === authState.user.id);
    }
  }

  return {
    user,
    reflections,
    launches,
    quizAttempts,
    aiUsage,
    assignmentProjects,
    reportProjects,
    assignmentSubmissions,
    reportSubmissions,
    students,
    nodeExtras,
    pendingUsers,
    nodeLayouts,
    aiConfig: {
      configured: Boolean(config.baseUrl && config.model && config.apiKey),
      baseUrl: config.baseUrl,
      model: config.model,
      canEdit: canUseTeacherTools(authState.user),
    },
  };
}

function latestQuizAttempts(attempts = getQuizAttempts()) {
  const map = new Map();
  for (const item of [...attempts].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))) {
    map.set(`${item.userId}::${item.nodeId}::${item.quizUrl}`, item);
  }
  return [...map.values()];
}

function buildCsvResponse(reflections, quizAttempts = []) {
  const rows = [
    ["班级", "学号", "姓名", "类型", "知识点", "项目", "时间", "总分", "字数", "字数与完整度", "贴切程度", "理解程度", "正确题数", "题目数", "评语"],
    ...reflections.map((item) => [
      item.className,
      item.studentId,
      item.studentName,
      "虚拟仿真实验心得",
      item.nodeName,
      item.simName,
      item.createdAt,
      item.score?.totalScore ?? "",
      item.score?.wordCount ?? "",
      item.score?.lengthScore ?? "",
      item.score?.relevanceScore ?? "",
      item.score?.understandingScore ?? "",
      "",
      "",
      item.score?.feedback ?? "",
    ]),
    ...quizAttempts.map((item) => [
      item.className,
      item.studentId,
      item.studentName,
      "知识点测试",
      item.nodeName,
      item.quizName,
      item.createdAt,
      item.score ?? "",
      "",
      "",
      "",
      "",
      item.correctCount ?? "",
      item.total ?? "",
      "",
    ]),
  ];

  return rows.map((row) => row.map(escapeCsvValue).join(",")).join("\r\n");
}

function buildWideScoreCsv(
  reflections,
  quizAttempts = [],
  students = getUsers().filter((item) => item.role === "student"),
  assignmentSubmissions = [],
  reportSubmissions = [],
) {
  const studentMap = new Map();
  for (const student of students) {
    studentMap.set(student.id, {
      userId: student.id,
      name: student.name || student.username || "",
      studentId: student.studentId || "",
      scores: new Map(),
    });
  }

  const simProjects = [];
  const quizProjects = [];
  const assignmentProjects = [];
  const reportProjects = [];
  const projectKeys = new Set();
  const ensureStudent = (item) => {
    if (!studentMap.has(item.userId)) {
      studentMap.set(item.userId, {
        userId: item.userId,
        name: item.studentName || "",
        studentId: item.studentId || "",
        scores: new Map(),
      });
    }
    const student = studentMap.get(item.userId);
    if (!student.name && item.studentName) student.name = item.studentName;
    if (!student.studentId && item.studentId) student.studentId = item.studentId;
    return student;
  };
  const ensureProject = (type, key, name) => {
    const normalizedKey = `${type}:${key || name}`;
    if (projectKeys.has(normalizedKey)) return normalizedKey;
    projectKeys.add(normalizedKey);
    const target =
      type === "sim"
        ? simProjects
        : type === "quiz"
          ? quizProjects
          : type === "assignment"
            ? assignmentProjects
            : reportProjects;
    target.push({ key: normalizedKey, name: name || key || "" });
    return normalizedKey;
  };

  for (const item of reflections) {
    const projectKey = ensureProject("sim", item.simUrl, item.simName || item.nodeName || "虚拟仿真");
    ensureStudent(item).scores.set(projectKey, item.score?.totalScore ?? "");
  }

  for (const item of quizAttempts) {
    const projectKey = ensureProject("quiz", item.quizUrl, item.quizName || item.nodeName || "线上测验");
    const ratio = getQuizAttemptScoreRatio(item);
    const hundredScore = Number.isFinite(ratio) ? Math.round(ratio * 1000) / 10 : "";
    ensureStudent(item).scores.set(projectKey, hundredScore);
  }

  for (const item of assignmentSubmissions) {
    const projectKey = ensureProject("assignment", item.projectId, item.projectTitle || item.nodeName || "课程作业");
    ensureStudent(item).scores.set(projectKey, item.score?.totalScore ?? "");
  }

  for (const item of reportSubmissions) {
    const projectKey = ensureProject("report", item.projectId, item.projectTitle || item.nodeName || "课程报告");
    ensureStudent(item).scores.set(projectKey, item.score?.totalScore ?? "");
  }

  const projects = [...simProjects, ...quizProjects, ...assignmentProjects, ...reportProjects];
  const header = [
    "姓名",
    "学号",
    ...simProjects.map((_, index) => `虚拟仿真${index + 1}成绩`),
    ...quizProjects.map((_, index) => `线上测验${index + 1}成绩`),
    ...assignmentProjects.map((_, index) => `课程作业${index + 1}成绩`),
    ...reportProjects.map((_, index) => `课程报告${index + 1}成绩`),
  ];
  const rows = [
    header,
    ...[...studentMap.values()]
      .sort((a, b) => String(a.studentId || "").localeCompare(String(b.studentId || ""), "zh-Hans-CN") || String(a.name || "").localeCompare(String(b.name || ""), "zh-Hans-CN"))
      .map((student) => [
        student.name,
        student.studentId,
        ...projects.map((project) => student.scores.get(project.key) ?? ""),
      ]),
  ];

  return rows.map((row) => row.map(escapeCsvValue).join(",")).join("\r\n");
}

function averageScore(values) {
  const numbers = values.map(Number).filter((value) => Number.isFinite(value));
  return numbers.length ? Math.round(numbers.reduce((sum, value) => sum + value, 0) / numbers.length) : null;
}

function buildLearningAnalyticsSnapshot() {
  const students = getUsers().filter((item) => item.role === "student");
  const launches = getLaunches();
  const quizAttempts = latestQuizAttempts();
  const reflections = getReflections().filter((item) => item.score?.totalScore);
  const assignmentSubmissions = getAssignmentSubmissions().filter((item) => item.score?.totalScore != null);
  const reportSubmissions = getReportSubmissions().filter((item) => item.score?.totalScore != null);
  const aiUsage = getAIUsage().filter((item) => item.role === "student");

  const studentMap = new Map(
    students.map((student) => [
      student.id,
      {
        userId: student.id,
        name: student.name || student.username || "学生",
        className: student.className || "",
        studentId: student.studentId || "",
        simCount: 0,
        quizCount: 0,
        assignmentCount: 0,
        reportCount: 0,
        aiCount: 0,
        scores: [],
      },
    ]),
  );
  const classMap = new Map();
  const ensureClass = (className) => {
    const key = className || "未填写班级";
    if (!classMap.has(key)) {
      classMap.set(key, {
        className: key,
        simCount: 0,
        quizCount: 0,
        assignmentCount: 0,
        reportCount: 0,
        aiCount: 0,
        scores: [],
      });
    }
    return classMap.get(key);
  };

  const nodeMap = new Map();
  const ensureNode = (nodeId, nodeName) => {
    const key = nodeId || nodeName || "未选择知识点";
    if (!nodeMap.has(key)) {
      nodeMap.set(key, {
        nodeId: nodeId || "",
        nodeName: nodeName || key,
        scores: [],
        quizCount: 0,
        reflectionCount: 0,
        assignmentCount: 0,
        reportCount: 0,
        aiCount: 0,
      });
    }
    return nodeMap.get(key);
  };

  for (const item of launches) {
    const student = studentMap.get(item.userId);
    if (student) student.simCount += 1;
    ensureClass(student?.className || item.className || "").simCount += 1;
  }
  for (const item of quizAttempts) {
    const normalizedQuizScore = getQuizAttemptScoreRatio(item);
    const scoreValue = normalizedQuizScore == null ? null : roundNumber(normalizedQuizScore * 100, 1);
    const student = studentMap.get(item.userId);
    if (student) {
      student.quizCount += 1;
      if (scoreValue != null) student.scores.push(scoreValue);
    }
    const classBucket = ensureClass(student?.className || item.className || "");
    classBucket.quizCount += 1;
    if (scoreValue != null) classBucket.scores.push(scoreValue);
    const node = ensureNode(item.nodeId, item.nodeName);
    node.quizCount += 1;
    if (scoreValue != null) node.scores.push(scoreValue);
  }
  for (const item of reflections) {
    const student = studentMap.get(item.userId);
    if (student) student.scores.push(Number(item.score.totalScore) || 0);
    ensureClass(student?.className || item.className || "").scores.push(Number(item.score.totalScore) || 0);
    const node = ensureNode(item.nodeId, item.nodeName);
    node.reflectionCount += 1;
    node.scores.push(Number(item.score.totalScore) || 0);
  }
  for (const item of assignmentSubmissions) {
    const student = studentMap.get(item.userId);
    if (student) {
      student.assignmentCount += 1;
      student.scores.push(Number(item.score.totalScore) || 0);
    }
    const classBucket = ensureClass(student?.className || item.className || "");
    classBucket.assignmentCount += 1;
    classBucket.scores.push(Number(item.score.totalScore) || 0);
    const node = ensureNode(item.nodeId, item.nodeName);
    node.assignmentCount += 1;
    node.scores.push(Number(item.score.totalScore) || 0);
  }
  for (const item of reportSubmissions) {
    const student = studentMap.get(item.userId);
    if (student) {
      student.reportCount += 1;
      student.scores.push(Number(item.score.totalScore) || 0);
    }
    const classBucket = ensureClass(student?.className || item.className || "");
    classBucket.reportCount += 1;
    classBucket.scores.push(Number(item.score.totalScore) || 0);
    const node = ensureNode(item.nodeId, item.nodeName);
    node.reportCount += 1;
    node.scores.push(Number(item.score.totalScore) || 0);
  }
  for (const item of aiUsage) {
    const student = studentMap.get(item.userId);
    if (student) student.aiCount += 1;
    ensureClass(student?.className || item.className || "").aiCount += 1;
    const node = ensureNode(item.nodeId, item.nodeName);
    node.aiCount += 1;
  }

  const studentRows = [...studentMap.values()].map((item) => ({
    ...item,
    avgScore: averageScore(item.scores),
  }));
  const nodeRows = [...nodeMap.values()].map((item) => ({
    ...item,
    avgScore: averageScore(item.scores),
  }));
  const classRows = [...classMap.values()].map((item) => ({
    ...item,
    avgScore: averageScore(item.scores),
  }));

  return {
    totals: {
      students: students.length,
      simLaunches: launches.length,
      quizAttempts: quizAttempts.length,
      reflections: reflections.length,
      assignmentSubmissions: assignmentSubmissions.length,
      reportSubmissions: reportSubmissions.length,
      aiQuestions: aiUsage.length,
    },
    lowParticipationStudents: [...studentRows]
      .sort((a, b) => a.simCount + a.quizCount + a.assignmentCount + a.reportCount + a.aiCount - (b.simCount + b.quizCount + b.assignmentCount + b.reportCount + b.aiCount) || String(a.name).localeCompare(String(b.name), "zh-Hans-CN"))
      .slice(0, 10),
    lowScoreStudents: [...studentRows]
      .filter((item) => item.avgScore !== null)
      .sort((a, b) => a.avgScore - b.avgScore || String(a.name).localeCompare(String(b.name), "zh-Hans-CN"))
      .slice(0, 10),
    lowScoreNodes: [...nodeRows]
      .filter((item) => item.avgScore !== null)
      .sort((a, b) => a.avgScore - b.avgScore || String(a.nodeName).localeCompare(String(b.nodeName), "zh-Hans-CN"))
      .slice(0, 10),
    highAIQuestionNodes: [...nodeRows]
      .filter((item) => item.aiCount > 0)
      .sort((a, b) => b.aiCount - a.aiCount || String(a.nodeName).localeCompare(String(b.nodeName), "zh-Hans-CN"))
      .slice(0, 10),
    studentRows,
    classRows,
    nodeRows,
  };
}

function compactForPrompt(value, maxLength = 6000) {
  return truncateText(JSON.stringify(value, null, 2), maxLength);
}

function fallbackLearningSummary(snapshot) {
  const lowStudents = snapshot.lowParticipationStudents
    .map((item) => `${item.name}（仿真${item.simCount}、测验${item.quizCount}、作业${item.assignmentCount || 0}、报告${item.reportCount || 0}、答疑${item.aiCount}）`)
    .join("；") || "暂无";
  const lowNodes = snapshot.lowScoreNodes
    .map((item) => `${item.nodeName}（均分${item.avgScore}）`)
    .join("；") || "暂无";
  const highAINodes = snapshot.highAIQuestionNodes
    .map((item) => `${item.nodeName}（答疑${item.aiCount}次）`)
    .join("；") || "暂无";
  const classSummary = (snapshot.classRows || [])
    .filter((item) => item.quizCount || item.simCount || item.assignmentCount || item.reportCount || item.aiCount)
    .sort((a, b) => (a.avgScore ?? 0) - (b.avgScore ?? 0) || String(a.className).localeCompare(String(b.className), "zh-Hans-CN"))
    .slice(0, 5)
    .map((item) => `${item.className}（均分${item.avgScore ?? "无"}、测验${item.quizCount}、仿真${item.simCount}、作业${item.assignmentCount || 0}、报告${item.reportCount || 0}、答疑${item.aiCount}）`)
    .join("；") || "暂无";
  return `规则分析摘要：参与较少的学生包括：${lowStudents}。得分偏低的知识点包括：${lowNodes}。AI答疑次数较多的知识点包括：${highAINodes}。班级整体表现方面：${classSummary}。建议教师优先关注低参与学生，并围绕低分或高频答疑知识点安排课堂讲解、实验演示和针对性练习。`;
}

async function buildAIUsageSummary() {
  const records = getAIUsage().filter((item) => item.role === "student").slice(0, 200);
  if (!records.length) return "暂无学生 AI 答疑记录。";
  const result = await invokeAIChat(buildAIUsageSummaryMessages(records));
  return result.content;
}

async function buildAILearningSummary() {
  const snapshot = buildLearningAnalyticsSnapshot();
  try {
    const result = await invokeAIChat(buildAILearningSummaryMessages(snapshot));
    return result.content;
  } catch {
    return fallbackLearningSummary(snapshot);
  }
}

function buildAIUsageSummaryMessages(records) {
  const prompt = [
    "请作为《高电压技术》课程教师，对学生 AI 答疑使用情况进行总结。",
    "请重点说明：使用 AI 答疑的学生、不同班级的答疑活跃情况、提问集中的知识点、常见困惑，以及后续教学建议。",
    "请输出 4-6 条简洁、正式的中文要点。",
    "只输出最终中文结论，不要输出英文，不要展示思考过程，不要出现 Refine、Condense、Usage Pattern、Knowledge Focus、Teaching Suggestion 等元提示文字。",
    "",
    "AI 答疑记录 JSON：",
    compactForPrompt(records.map((item) => ({
      student: item.studentName,
      className: item.className,
      studentId: item.studentId,
      nodeName: item.nodeName,
      question: item.question,
      createdAt: item.createdAt,
    })), 7000),
  ].join("\n");
  return [
    { role: "system", content: "你是一名高电压技术课程教师，擅长基于学生答疑日志进行教学诊断。只输出最终中文结论，不展示思考过程或英文改写过程。" },
    { role: "user", content: prompt },
  ];
}

function buildAILearningSummaryMessages(snapshot) {
  const prompt = [
    "请作为《高电压技术》课程教师，基于下列学情数据进行一键学情分析。",
    "重点总结：",
    "1. 虚拟仿真、线上测验、课程作业、课程报告、AI 答疑参与较少的学生；",
    "2. 虚拟仿真心得、线上测验、课程作业或课程报告得分较低的学生；",
    "3. 得分较低的知识点；",
    "4. AI 答疑次数较多的知识点及其可能说明的学习困难；",
    "5. 各班级整体参与度、平均表现及需要重点关注的班级；",
    "6. 下一步教学干预建议。",
    "请输出结构化中文摘要，避免泛泛而谈。",
    "只输出最终中文结论，不要输出英文，不要展示思考过程，不要出现 Refine、Condense、Usage Pattern、Knowledge Focus、Teaching Suggestion 等元提示文字。",
    "",
    "学情数据 JSON：",
    compactForPrompt(snapshot, 9000),
  ].join("\n");
  return [
    { role: "system", content: "你是一名严谨的高电压技术教学分析助手，擅长根据平台过程数据给出可执行的教学建议。只输出最终中文结论，不展示思考过程或英文改写过程。" },
    { role: "user", content: prompt },
  ];
}

async function streamAIUsageSummary(onChunk) {
  const records = getAIUsage().filter((item) => item.role === "student").slice(0, 200);
  if (!records.length) {
    const content = "暂无学生 AI 答疑记录。";
    onChunk(content);
    return { model: "system", content };
  }
  return invokeAIChatStream(buildAIUsageSummaryMessages(records), onChunk, { chatMode: "standard" });
}

async function streamAILearningSummary(onChunk) {
  const snapshot = buildLearningAnalyticsSnapshot();
  try {
    return await invokeAIChatStream(buildAILearningSummaryMessages(snapshot), onChunk, { chatMode: "standard" });
  } catch {
    const content = fallbackLearningSummary(snapshot);
    onChunk(content);
    return { model: "fallback", content };
  }
}

function getPublicAIConfig(authState) {
  const config = getAIConfig();
  return {
    configured: Boolean(config.baseUrl && config.model && config.apiKey),
    baseUrl: config.baseUrl,
    model: config.model,
    canEdit: canUseTeacherTools(authState.user),
  };
}

async function handleApiRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const method = req.method.toUpperCase();
  const authState = getAuthState(req);

  if (method === "GET" && pathname === "/api/health") {
    sendJson(res, 200, { ok: true, time: new Date().toISOString() });
    return;
  }

  if (method === "GET" && pathname === "/api/bootstrap") {
    sendJson(res, 200, buildBootstrapPayload(authState));
    return;
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    const body = await readRequestJson(req);
    const role = String(body?.role || "");
    const username = String(body?.username || "");
    const password = String(body?.password || "");
    const user = getUsers().find((item) => item.role === role && item.username === username);
    if (!verifyPassword(user, password)) {
      failJson(res, 401, "用户名、密码或角色不正确。");
      return;
    }
    const token = newSessionToken(user.id);
    sendJson(res, 200, { token, user: sanitizeUser(user) });
    return;
  }

  if (method === "POST" && pathname === "/api/auth/register") {
    const body = await readRequestJson(req);
    const role = String(body?.role || "");
    const username = String(body?.username || "").trim();
    const password = String(body?.password || "").trim();
    const name = String(body?.name || "").trim();
    const className = String(body?.className || "").trim();
    const studentId = String(body?.studentId || "").trim();
    const email = String(body?.email || "").trim();

    if (!["teacher", "student"].includes(role)) {
      failJson(res, 400, "注册角色只能选择教师或学生，管理员账号由系统初始化创建。");
      return;
    }
    if (!username || !password || !name || !email) {
      failJson(res, 400, "请完整填写注册信息，包括邮箱。");
      return;
    }
    if (!isValidEmail(email)) {
      failJson(res, 400, "请输入有效的邮箱地址。");
      return;
    }
    if (role === "student" && (!className || !studentId)) {
      failJson(res, 400, "学生注册时必须填写班级和学号。");
      return;
    }

    const users = getUsers();
    if (users.some((item) => item.role === role && item.username === username)) {
      failJson(res, 409, "该角色下用户名已存在。");
      return;
    }

    const newUser = newUserRecord(role, username, password, name, className, studentId, email);
    users.push(newUser);
    saveUsers(users);
    const token = newSessionToken(newUser.id);
    sendJson(res, 201, { token, user: sanitizeUser(newUser) });
    return;
  }

  if (method === "POST" && pathname === "/api/auth/password-code") {
    const body = await readRequestJson(req);
    const role = String(body?.role || "").trim();
    const username = String(body?.username || "").trim();
    const email = String(body?.email || "").trim();
    if (!role || !username || !email) {
      failJson(res, 400, "请填写角色、用户名和邮箱。");
      return;
    }
    const user = getUsers().find((item) => item.role === role && item.username === username && String(item.email || "").toLowerCase() === email.toLowerCase());
    if (!user) {
      failJson(res, 404, "未找到与该角色、用户名和邮箱匹配的账号。");
      return;
    }
    const { code, expiresAt } = createPasswordResetCode(user);
    let delivery = "email";
    let detail = "";
    try {
      await sendMailBySmtp({
        to: email,
        subject: "高电压技术平台密码重置验证码",
        text: `您好，您的验证码为：${code}\n该验证码 10 分钟内有效。如非本人操作，请忽略本邮件。`,
      });
    } catch (error) {
      delivery = "debug";
      detail = error.message || "SMTP 鍙戜俊澶辫触";
    }
    sendJson(res, 200, { ok: true, delivery, expiresAt, debugCode: delivery === "debug" ? code : "" , detail });
    return;
  }

  if (method === "POST" && pathname === "/api/auth/reset-password") {
    const body = await readRequestJson(req);
    const role = String(body?.role || "").trim();
    const username = String(body?.username || "").trim();
    const email = String(body?.email || "").trim();
    const code = String(body?.code || "").trim();
    const newPassword = String(body?.newPassword || "").trim();
    if (!role || !username || !email || !code || !newPassword) {
      failJson(res, 400, "请完整填写重置密码所需信息。");
      return;
    }
    const users = getUsers();
    const user = users.find((item) => item.role === role && item.username === username && String(item.email || "").toLowerCase() === email.toLowerCase());
    if (!user) {
      failJson(res, 404, "未找到与该角色、用户名和邮箱匹配的账号。");
      return;
    }
    if (!consumePasswordResetCode(user, code)) {
      failJson(res, 400, "验证码错误或已过期。");
      return;
    }
    resetUserPassword(user, newPassword);
    saveUsers(users);
    saveSessions(getSessions().filter((item) => item.userId !== user.id));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    removeSessionToken(authState.token);
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === "POST" && pathname === "/api/users/approve-students") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const users = getUsers();
    const now = new Date().toISOString();
    let approvedCount = 0;
    for (const user of users) {
      if (user.role !== "student" || user.approved !== false || !canManageTargetUser(authState.user, user)) continue;
      user.approved = true;
      user.approvedAt = now;
      user.approvedBy = authState.user.id;
      approvedCount += 1;
    }
    saveUsers(users);
    sendJson(res, 200, {
      ok: true,
      approvedCount,
      pendingUsers: users.filter((item) => item.approved === false && canManageTargetUser(authState.user, item)).map(sanitizeUser),
    });
    return;
  }

  const approveUserMatch = pathname.match(/^\/api\/users\/([^/]+)\/approve$/);
  if (method === "POST" && approveUserMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const targetId = decodeURIComponent(approveUserMatch[1]);
    const users = getUsers();
    const target = users.find((item) => item.id === targetId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板緟瀹℃牳璐﹀彿銆?");
      return;
    }
    if (!canManageTargetUser(authState.user, target)) {
      failJson(res, 403, "褰撳墠璐﹀彿鏃犳潈瀹℃牳璇ョ敤鎴枫€傛暀甯堝彧鑳藉鏍稿鐢熻处鍙凤紝绠＄悊鍛樺彲瀹℃牳鏁欏笀鍜屽鐢熻处鍙枫€?");
      return;
    }
    target.approved = true;
    target.approvedAt = new Date().toISOString();
    target.approvedBy = authState.user.id;
    saveUsers(users);
    sendJson(res, 200, { ok: true, user: sanitizeUser(target), pendingUsers: users.filter((item) => item.approved === false && canManageTargetUser(authState.user, item)).map(sanitizeUser) });
    return;
  }

  const rejectUserMatch = pathname.match(/^\/api\/users\/([^/]+)\/reject$/);
  if (method === "POST" && rejectUserMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const targetId = decodeURIComponent(rejectUserMatch[1]);
    const users = getUsers();
    const target = users.find((item) => item.id === targetId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板緟瀹℃牳璐﹀彿銆?");
      return;
    }
    if (target.id === authState.user.id || target.seeded) {
      failJson(res, 400, "涓嶈兘鍒犻櫎褰撳墠鏁欏笀璐﹀彿鎴栫郴缁熼粯璁よ处鍙枫€?");
      return;
    }
    if (!canManageTargetUser(authState.user, target)) {
      failJson(res, 403, "褰撳墠璐﹀彿鏃犳潈鍒犻櫎璇ョ敤鎴枫€傛暀甯堝彧鑳藉垹闄ゅ緟瀹℃牳瀛︾敓璐﹀彿锛岀鐞嗗憳鍙垹闄ゅ緟瀹℃牳鏁欏笀鍜屽鐢熻处鍙枫€?");
      return;
    }
    const remainingUsers = users.filter((item) => item.id !== targetId);
    saveUsers(remainingUsers);
    saveSessions(getSessions().filter((item) => item.userId !== targetId));
    saveReflections(getReflections().filter((item) => item.userId !== targetId));
    saveLaunches(getLaunches().filter((item) => item.userId !== targetId));
    saveQuizAttempts(getQuizAttempts().filter((item) => item.userId !== targetId));
    saveAIUsage(getAIUsage().filter((item) => item.userId !== targetId));
    sendJson(res, 200, { ok: true, pendingUsers: remainingUsers.filter((item) => item.approved === false && canManageTargetUser(authState.user, item)).map(sanitizeUser) });
    return;
  }

  if (method === "GET" && pathname === "/api/config/ai") {
    sendJson(res, 200, getPublicAIConfig(authState));
    return;
  }

  if (method === "PUT" && pathname === "/api/config/ai") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const body = await readRequestJson(req);
    const current = getAIConfig();
    const incomingBaseUrl = normalizeAIEndpoint(String(body?.baseUrl || "").trim());
    const incomingModel = String(body?.model || "").trim();
    const incomingApiKey = String(body?.apiKey || "").trim();
    const shouldClearConfig = !incomingBaseUrl && !incomingModel && !incomingApiKey;
    const config = {
      baseUrl: shouldClearConfig ? "" : incomingBaseUrl,
      model: shouldClearConfig ? "" : incomingModel,
      apiKey: shouldClearConfig ? "" : (incomingApiKey || current.apiKey),
      updatedAt: new Date().toISOString(),
      updatedBy: authState.user.id,
    };
    saveAIConfig(config);
    sendJson(res, 200, getPublicAIConfig(authState));
    return;
  }

  if (method === "PUT" && pathname === "/api/node-layouts") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const body = await readRequestJson(req);
    const mode = String(body?.mode || "").trim();
    const nodeId = String(body?.nodeId || "").trim();
    const x = Number(body?.x);
    const y = Number(body?.y);
    if (!["focus", "overview", "ring"].includes(mode) || !nodeId || !Number.isFinite(x) || !Number.isFinite(y)) {
      failJson(res, 400, "知识图谱布局参数无效。");
      return;
    }
    const layouts = getNodeLayouts();
    layouts[mode][nodeId] = {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    };
    saveNodeLayouts(layouts);
    sendJson(res, 200, { ok: true, nodeLayouts: layouts });
    return;
  }

  if (method === "POST" && pathname === "/api/node-extras") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const contentType = String(req.headers["content-type"] || "");
    let nodeId = "";
    let section = "";
    let title = "";
    let content = "";
    let attachments = [];
    if (contentType.includes("multipart/form-data")) {
      const parsed = parseMultipartForm(await readRequestBuffer(req), contentType);
      nodeId = String(parsed.fields?.nodeId || "").trim();
      section = String(parsed.fields?.section || "").trim();
      title = String(parsed.fields?.title || "").trim();
      content = String(parsed.fields?.content || "").trim();
      attachments = parsed.files || [];
    } else {
      const body = await readRequestJson(req);
      nodeId = String(body?.nodeId || "").trim();
      section = String(body?.section || "").trim();
      title = String(body?.title || "").trim();
      content = String(body?.content || "").trim();
      attachments = asJsonArray(body?.attachments);
    }
    if (!nodeId || !["docs", "ideology", "frontier"].includes(section)) {
      failJson(res, 400, "鏂板鍐呭鍙傛暟鏃犳晥銆?");
      return;
    }
    if ((!title && !content && !attachments.length) || (section === "docs" && !attachments.length)) {
      failJson(res, 400, section === "docs" ? "课程资源至少需要上传一个附件。" : "请至少填写标题、内容或上传附件。");
      return;
    }
    const savedAttachments = attachments.map((item) => saveUploadedAttachment(item, nodeId, section));
    const extras = getNodeExtras();
    const bucket = extras[nodeId] && typeof extras[nodeId] === "object" ? extras[nodeId] : { docs: [], ideology: [], frontier: [] };
    if (section === "docs") {
      bucket.docs = asJsonArray(bucket.docs);
      savedAttachments.forEach((item) => {
        bucket.docs.push({
          id: newId("resource"),
          name: title || item.name,
          url: item.url,
          type: item.type,
          ext: item.ext,
          createdAt: item.createdAt,
          createdBy: authState.user.username,
        });
      });
    } else {
      const entry = normalizeNodeExtraRecord({
        title,
        content,
        attachments: savedAttachments,
        createdBy: authState.user.username,
      });
      bucket[section] = asJsonArray(bucket[section]);
      bucket[section].push(entry);
    }
    extras[nodeId] = bucket;
      saveNodeExtras(extras);
      sendJson(res, 201, { ok: true, nodeExtras: extras });
      return;
    }

    const updateNodeExtraMatch = pathname.match(/^\/api\/node-extras\/([^/]+)\/([^/]+)\/([^/]+)$/);
    if (method === "PUT" && updateNodeExtraMatch) {
      if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
      const nodeId = decodeURIComponent(updateNodeExtraMatch[1]);
      const section = decodeURIComponent(updateNodeExtraMatch[2]);
      const entryId = decodeURIComponent(updateNodeExtraMatch[3]);
      const body = await readRequestJson(req);
      const title = String(body?.title || "").trim();
      const content = String(body?.content || "").trim();
      const attachments = asJsonArray(body?.attachments);
      if (!nodeId || !entryId || !["docs", "ideology", "frontier"].includes(section)) {
        failJson(res, 400, "缂栬緫鍐呭鍙傛暟鏃犳晥銆?");
        return;
      }
      const extras = getNodeExtras();
      const bucket = extras[nodeId] && typeof extras[nodeId] === "object" ? extras[nodeId] : null;
      if (!bucket) {
        failJson(res, 404, "鏈壘鍒板搴旂煡璇嗙偣鐨勬墿灞曞唴瀹广€?");
        return;
      }
      if (section === "docs") {
        const docs = asJsonArray(bucket.docs);
        const target = docs.find((item) => String(item?.id || "") === entryId);
        if (!target) {
          failJson(res, 404, "鏈壘鍒板緟缂栬緫鐨勮绋嬭祫婧愩€?");
          return;
        }
        if (!title) {
          failJson(res, 400, "璇剧▼璧勬簮鏍囬涓嶈兘涓虹┖銆?");
          return;
        }
        target.name = title;
      } else {
        const items = asJsonArray(bucket[section]);
        const target = items.find((item) => String(item?.id || "") === entryId);
        if (!target) {
          failJson(res, 404, "鏈壘鍒板緟缂栬緫鐨勫唴瀹广€?");
          return;
        }
        if (!title && !content && !attachments.length && !asJsonArray(target.attachments).length) {
          failJson(res, 400, "璇疯嚦灏戜繚鐣欐爣棰樸€佸唴瀹规垨闄勪欢銆?");
          return;
        }
        const savedAttachments = attachments.map((item) => saveUploadedAttachment(item, nodeId, section));
        target.title = title;
        target.content = content;
        target.attachments = [...asJsonArray(target.attachments), ...savedAttachments];
      }
      extras[nodeId] = bucket;
      saveNodeExtras(extras);
      sendJson(res, 200, { ok: true, nodeExtras: extras });
      return;
    }

    const deleteNodeExtraMatch = pathname.match(/^\/api\/node-extras\/([^/]+)\/([^/]+)\/([^/]+)$/);
    if (method === "DELETE" && deleteNodeExtraMatch) {
      if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
      const nodeId = decodeURIComponent(deleteNodeExtraMatch[1]);
      const section = decodeURIComponent(deleteNodeExtraMatch[2]);
      const entryId = decodeURIComponent(deleteNodeExtraMatch[3]);
      if (!nodeId || !entryId || !["docs", "ideology", "frontier"].includes(section)) {
        failJson(res, 400, "鍒犻櫎鍐呭鍙傛暟鏃犳晥銆?");
        return;
      }
      const extras = getNodeExtras();
      const bucket = extras[nodeId] && typeof extras[nodeId] === "object" ? extras[nodeId] : null;
      if (!bucket) {
        failJson(res, 404, "鏈壘鍒板搴旂煡璇嗙偣鐨勬墿灞曞唴瀹广€?");
        return;
      }
      const items = asJsonArray(bucket[section]);
      const nextItems = items.filter((item) => String(item?.id || "") !== entryId);
      if (nextItems.length === items.length) {
        failJson(res, 404, "鏈壘鍒板緟鍒犻櫎鐨勫唴瀹广€?");
        return;
      }
      bucket[section] = nextItems;
      extras[nodeId] = bucket;
      saveNodeExtras(extras);
      sendJson(res, 200, { ok: true, nodeExtras: extras });
      return;
    }

  if (method === "POST" && pathname === "/api/launches") {
    if (!ensureRoleAndApproved(res, authState, ["student"])) return;
    const body = await readRequestJson(req);
    const launches = getLaunches().filter(
      (item) => !(item.userId === authState.user.id && item.nodeId === body?.nodeId && item.simUrl === body?.simUrl),
    );
    launches.push({
      id: newId("launch"),
      userId: authState.user.id,
      nodeId: String(body?.nodeId || ""),
      nodeName: String(body?.nodeName || ""),
      simUrl: String(body?.simUrl || ""),
      simName: String(body?.simName || ""),
      openedAt: new Date().toISOString(),
    });
    saveLaunches(launches);
    sendJson(res, 201, {
      ok: true,
      launches: launches.filter((item) => item.userId === authState.user.id),
    });
    return;
  }

  if (method === "POST" && pathname === "/api/reflections") {
    if (!ensureRoleAndApproved(res, authState, ["student"])) return;
    const body = await readRequestJson(req);
    const nodeId = String(body?.nodeId || "");
    const simUrl = String(body?.simUrl || "");
    const content = String(body?.content || "").trim();
    if (!nodeId || !simUrl) {
      failJson(res, 400, "提交失败。", "缺少对应知识点或实验信息。");
      return;
    }
    if (countTextUnits(content) < 20) {
      failJson(res, 400, "提交失败。", "心得内容过短，请至少结合实验过程写出较完整的心得。");
      return;
    }
    const existing = getReflections().find(
      (item) => item.userId === authState.user.id && item.nodeId === nodeId && item.simUrl === simUrl,
    );
    if (existing) {
      failJson(res, 409, "璇ヨ櫄鎷熷疄楠屽凡鎻愪氦杩囧績寰楋紝姣忎釜瀛︾敓姣忎釜铏氭嫙瀹為獙鍙兘鎻愪氦涓€娆°€?");
      return;
    }
    const reflection = {
      id: newId("reflection"),
      userId: authState.user.id,
      studentName: authState.user.name,
      className: authState.user.className,
      studentId: authState.user.studentId,
      nodeId,
      nodeName: String(body?.nodeName || ""),
      nodeDescription: String(body?.nodeDescription || ""),
      simName: String(body?.simName || ""),
      simUrl,
      content,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      scoringStatus: "pending",
      autoScoreError: "",
      score: null,
    };
    const reflections = [reflection, ...getReflections()];
    saveReflections(reflections);
    sendJson(res, 201, reflection);
    queueReflectionAutoScore(reflection.id);
    return;
  }

  const reflectionDeleteMatch = pathname.match(/^\/api\/reflections\/([^/]+)$/);
  if (method === "DELETE" && reflectionDeleteMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const reflectionId = decodeURIComponent(reflectionDeleteMatch[1]);
    const reflections = getReflections();
    const target = reflections.find((item) => item.id === reflectionId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板搴旇櫄鎷熷疄楠屾垚缁┿€?");
      return;
    }
    saveReflections(reflections.filter((item) => item.id !== reflectionId));
    sendJson(res, 200, { ok: true });
    return;
  }

  const reflectionScoreMatch = pathname.match(/^\/api\/reflections\/([^/]+)\/score$/);
  if (method === "POST" && reflectionScoreMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    if (reflectionScoringBusy) {
      failJson(res, 409, "AI璇勫垎浠嶅湪澶勭悊涓紝璇风瓑寰呭綋鍓嶄换鍔″畬鎴愬悗鍐嶇户缁€?");
      return;
    }
    const reflectionId = reflectionScoreMatch[1];
    const reflections = getReflections();
    const target = reflections.find((item) => item.id === reflectionId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板搴斿績寰椼€?");
      return;
    }
    reflectionScoringBusy = true;
    try {
      const score = await scoreReflectionRecord(target);
      applyReflectionScore(target, score);
      saveReflections(reflections);
      sendJson(res, 200, target);
    } finally {
      reflectionScoringBusy = false;
    }
    return;
  }

  const reflectionManualScoreMatch = pathname.match(/^\/api\/reflections\/([^/]+)\/manual-score$/);
  if (method === "POST" && reflectionManualScoreMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const reflectionId = reflectionManualScoreMatch[1];
    const body = await readRequestJson(req);
    const reflections = getReflections();
    const target = reflections.find((item) => item.id === reflectionId);
    if (!target) {
      failJson(res, 404, "未找到对应心得。");
      return;
    }
    target.score = {
      totalScore: clampScoreRange(body?.directScore ?? 0, 0, 100),
      feedback: String(body?.feedback || "已按教师手动总分完成评分。").slice(0, 240),
      source: "manual",
      scoredAt: new Date().toISOString(),
      wordCount: countTextUnits(target.content || ""),
    };
    target.scoringStatus = "done";
    target.autoScoreError = "";
    target.updatedAt = new Date().toISOString();
    saveReflections(reflections);
    sendJson(res, 200, target);
    return;
  }

  if (method === "POST" && pathname === "/api/reflections/score-pending") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    if (reflectionScoringBusy) {
      failJson(res, 409, "AI璇勫垎浠嶅湪澶勭悊涓紝璇风瓑寰呭綋鍓嶄换鍔″畬鎴愬悗鍐嶇户缁€?");
      return;
    }
    const body = await readRequestJson(req);
    const nodeId = String(body?.nodeId || "");
    const reflections = getReflections();
    const targets = reflections.filter((item) => !item.score && (!nodeId || item.nodeId === nodeId));
    reflectionScoringBusy = true;
    try {
      for (const item of targets) {
        const score = await scoreReflectionRecord(item);
        applyReflectionScore(item, score);
      }
      saveReflections(reflections);
      sendJson(res, 200, { updated: targets.length, reflections });
    } finally {
      reflectionScoringBusy = false;
    }
    return;
  }

  const projectListMatch = pathname.match(/^\/api\/projects\/(assignment|report)$/);
  if (method === "POST" && projectListMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = projectListMatch[1];
    const body = await readRequestJson(req);
    const title = String(body?.title || "").trim();
    const nodeId = String(body?.nodeId || "").trim();
    if (!nodeId || !title) {
      failJson(res, 400, "鑺傜偣鍜屾爣棰樹笉鑳戒负绌恒€?");
      return;
    }
    const attachments = asJsonArray(body?.attachments).map((item) => saveUploadedAttachment(item, nodeId, `${type}-project`));
    const store = getProjectStore(type);
    const items = store.get();
    items.unshift(
      normalizeProjectRecord(
        {
          nodeId,
          nodeName: String(body?.nodeName || "").trim(),
          title,
          content: String(body?.content || "").trim(),
          attachments,
          visible: body?.visible !== false,
          createdBy: authState.user.username,
        },
        type,
      ),
    );
    store.save(items);
    sendJson(res, 201, { ok: true, items });
    return;
  }

  const projectItemMatch = pathname.match(/^\/api\/projects\/(assignment|report)\/([^/]+)$/);
  if (method === "PUT" && projectItemMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = projectItemMatch[1];
    const projectId = decodeURIComponent(projectItemMatch[2]);
    const body = await readRequestJson(req);
    const store = getProjectStore(type);
    const items = store.get();
    const target = items.find((item) => item.id === projectId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板搴斿彂甯冨唴瀹广€?");
      return;
    }
    const newAttachments = asJsonArray(body?.attachments).map((item) => saveUploadedAttachment(item, target.nodeId, `${type}-project`));
    target.title = String(body?.title ?? target.title).trim() || target.title;
    target.content = String(body?.content ?? target.content).trim();
    target.visible = body?.visible !== false;
    target.attachments = [...asJsonArray(target.attachments), ...newAttachments];
    target.updatedAt = new Date().toISOString();
    store.save(items);
    sendJson(res, 200, { ok: true, items });
    return;
  }

  const reflectionExportMatch = pathname.match(/^\/api\/reflections\/([^/]+)\/export$/);
  if (method === "GET" && reflectionExportMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const reflectionId = decodeURIComponent(reflectionExportMatch[1]);
    const target = getReflections().find((item) => item.id === reflectionId);
    if (!target) {
      failJson(res, 404, "未找到对应实验心得记录。");
      return;
    }
    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(target.simName || "虚拟仿真")}-批阅记录</title>
  <style>
    body { font-family: "Microsoft YaHei", sans-serif; line-height: 1.8; padding: 32px; color: #1f2937; }
    h1, h2 { color: #133c78; }
    .box { border: 1px solid #dbe4f0; border-radius: 16px; padding: 18px; margin: 18px 0; background: #f8fbff; }
  </style>
</head>
<body>
  <h1>${escapeHtml(target.simName || "虚拟仿真")}-批阅记录</h1>
  <div class="box">
    <strong>学生：</strong>${escapeHtml(target.studentName || "未命名")}（${escapeHtml(target.studentId || "未填写学号")} / ${escapeHtml(target.className || "未填写班级")}）<br>
    <strong>知识点：</strong>${escapeHtml(target.nodeName || "")}<br>
    <strong>提交时间：</strong>${escapeHtml(target.createdAt || "")}
  </div>
  <div class="box">
    <h2>实验心得</h2>
    <p style="white-space: pre-wrap;">${escapeHtml(target.content || "无")}</p>
  </div>
  <div class="box">
    <h2>评分结果</h2>
    <p><strong>总分：</strong>${escapeHtml(target.score?.totalScore ?? "未评分")}</p>
    <p><strong>贴切程度：</strong>${escapeHtml(target.score?.relevanceScore ?? "")}</p>
    <p><strong>理解程度：</strong>${escapeHtml(target.score?.understandingScore ?? "")}</p>
    <p><strong>评语：</strong>${escapeHtml(target.score?.feedback || "无")}</p>
  </div>
</body>
</html>`;
    send(res, 200, html, "text/html; charset=utf-8", {
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(htmlFileName)}`,
    });
    return;
  }

  if (method === "DELETE" && projectItemMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = projectItemMatch[1];
    const projectId = decodeURIComponent(projectItemMatch[2]);
    const store = getProjectStore(type);
    const items = store.get();
    const nextItems = items.filter((item) => item.id !== projectId);
    if (nextItems.length === items.length) {
      failJson(res, 404, "未找到对应的发布内容。");
      return;
    }
    store.save(nextItems);
    sendJson(res, 200, { ok: true, items: nextItems });
    return;
  }

  const submissionCollectionMatch = pathname.match(/^\/api\/submissions\/(assignment|report)$/);
  if (method === "POST" && submissionCollectionMatch) {
    if (!ensureRoleAndApproved(res, authState, ["student"])) return;
    const type = submissionCollectionMatch[1];
    const body = await readRequestJson(req);
    const projectId = String(body?.projectId || "").trim();
    if (!projectId) {
      failJson(res, 400, "鎻愪氦鍙傛暟鏃犳晥銆?");
      return;
    }
    const projectStore = getProjectStore(type);
    const project = projectStore.get().find((item) => item.id === projectId && item.visible !== false);
    if (!project) {
      failJson(res, 404, "鏈壘鍒板搴斾綔涓氭垨鎶ュ憡銆?");
      return;
    }
    const submissionStore = getSubmissionStore(type);
    const submissions = submissionStore.get();
    const existing = submissions.find((item) => item.projectId === projectId && item.userId === authState.user.id);
    if (existing) {
      failJson(res, 409, "姣忎釜瀛︾敓瀵瑰悓涓€椤逛綔涓氭垨璇剧▼鎶ュ憡鍙兘鎻愪氦涓€娆°€?");
      return;
    }
    const rawAttachments = asJsonArray(body?.attachments);
    if (rawAttachments.length !== 1) {
      failJson(res, 400, "请上传 1 个 PDF 或 HTML 文件后再提交。");
      return;
    }
    const originalName = String(rawAttachments[0]?.name || "").trim();
    const originalExt = path.extname(originalName).toLowerCase();
    if (![".pdf", ".html", ".htm"].includes(originalExt)) {
      failJson(res, 400, "课程作业和课程报告目前仅支持 PDF 或 HTML 格式提交。");
      return;
    }
    const textContent = "";
    const attachments = rawAttachments.map((item) => saveSubmissionAttachment(item, projectId, type));
    const previewSource = attachments[0] ? extractAttachmentPreviewText(attachments[0]) : { text: "", pages: 0 };
    const submission = normalizeSubmissionRecord(
      {
        projectId,
        projectTitle: project.title,
        nodeId: project.nodeId,
        nodeName: project.nodeName,
        userId: authState.user.id,
        studentName: authState.user.name,
        className: authState.user.className,
        studentId: authState.user.studentId,
        textContent,
        attachments,
        previewText: previewSource.text,
        pageEstimate: previewSource.pages,
      },
      type,
    );
    submissions.unshift(submission);
    submissionStore.save(submissions);
    sendJson(res, 201, { ok: true, submission });
    return;
  }

  const submissionPreviewMatch = pathname.match(/^\/api\/submissions\/(assignment|report)\/([^/]+)\/preview$/);
  if (method === "GET" && submissionPreviewMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = submissionPreviewMatch[1];
    const submissionId = decodeURIComponent(submissionPreviewMatch[2]);
    const store = getSubmissionStore(type);
    const submission = store.get().find((item) => item.id === submissionId);
    if (!submission) {
      failJson(res, 404, "鏈壘鍒板搴旀彁浜よ褰曘€?");
      return;
    }
    sendJson(res, 200, getSubmissionPreviewPayload(submission));
    return;
  }

  const submissionPreviewPagesMatch = pathname.match(/^\/api\/submissions\/(assignment|report)\/([^/]+)\/preview-pages$/);
  if (method === "GET" && submissionPreviewPagesMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = submissionPreviewPagesMatch[1];
    const submissionId = decodeURIComponent(submissionPreviewPagesMatch[2]);
    const store = getSubmissionStore(type);
    const submission = store.get().find((item) => item.id === submissionId);
    if (!submission) {
      failJson(res, 404, "未找到对应提交记录。");
      return;
    }
    const primaryAttachment = asJsonArray(submission.attachments)[0] || null;
    const filePath = resolveProjectResource(primaryAttachment?.url || "");
    if (!primaryAttachment?.url || !filePath || !fs.existsSync(filePath) || path.extname(filePath).toLowerCase() !== ".pdf") {
      failJson(res, 400, "当前提交没有可预览的 PDF 文件。");
      return;
    }
    try {
      sendJson(res, 200, renderPdfPreviewPages(filePath));
    } catch (error) {
      failJson(res, 500, "PDF 预览生成失败。", error.message || "未知错误");
    }
    return;
  }

  const manualScoreMatch = pathname.match(/^\/api\/submissions\/(assignment|report)\/([^/]+)\/manual-score$/);
  if (method === "POST" && manualScoreMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = manualScoreMatch[1];
    const submissionId = decodeURIComponent(manualScoreMatch[2]);
    const body = await readRequestJson(req);
    const store = getSubmissionStore(type);
    const submissions = store.get();
    const target = submissions.find((item) => item.id === submissionId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板搴旀彁浜よ褰曘€?");
      return;
    }
    const annotations = asJsonArray(body?.annotations).map((item) => ({
      id: item.id || newId("annotation"),
      kind: String(item.kind || "").trim(),
      scoreValue: Number(item.scoreValue) || 0,
      x: Number(item.x) || 0,
      y: Number(item.y) || 0,
      width: Number(item.width) || 0,
      height: Number(item.height) || 0,
      page: Number(item.page) || 1,
      createdAt: item.createdAt || new Date().toISOString(),
    }));
    const totalFromMarks = annotations.reduce((sum, item) => sum + (Number(item.scoreValue) || 0), 0);
    const directScore = body?.directScore == null || body?.directScore === "" ? null : clampScoreRange(body.directScore, 0, 100);
    const totalScore = clampScoreRange(directScore != null ? directScore : totalFromMarks, 0, 100);
    target.review = {
      annotations,
      directScore,
      totalFromMarks,
      updatedAt: new Date().toISOString(),
      reviewedBy: authState.user.username,
    };
    target.score = {
      totalScore,
      feedback: String(
        body?.feedback || (directScore != null ? "已按教师输入总分完成评分。" : "已按教师批注累计分值完成评分。"),
      ).slice(0, 260),
      source: "manual",
      reviewedAt: new Date().toISOString(),
    };
    target.updatedAt = new Date().toISOString();
    store.save(submissions);
    sendJson(res, 200, { ok: true, submission: target });
    return;
  }

  const submissionDeleteMatch = pathname.match(/^\/api\/submissions\/(assignment|report)\/([^/]+)$/);
  if (method === "DELETE" && submissionDeleteMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = submissionDeleteMatch[1];
    const submissionId = decodeURIComponent(submissionDeleteMatch[2]);
    const store = getSubmissionStore(type);
    const submissions = store.get();
    const target = submissions.find((item) => item.id === submissionId);
    if (!target) {
      failJson(res, 404, "未找到对应提交记录。");
      return;
    }
    store.save(submissions.filter((item) => item.id !== submissionId));
    sendJson(res, 200, { ok: true });
    return;
  }

  const exportSubmissionMatch = pathname.match(/^\/api\/submissions\/(assignment|report)\/([^/]+)\/export$/);
  if (method === "GET" && exportSubmissionMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = exportSubmissionMatch[1];
    const submissionId = decodeURIComponent(exportSubmissionMatch[2]);
    const store = getSubmissionStore(type);
    const submission = store.get().find((item) => item.id === submissionId);
    if (!submission) {
      failJson(res, 404, "鏈壘鍒板搴旀彁浜よ褰曘€?");
      return;
    }
    const primaryAttachment = asJsonArray(submission.attachments)[0] || null;
    const filePath = resolveProjectResource(primaryAttachment?.url || "");
    const pdfFileName = buildReviewExportFileName(submission, type, "pdf");
    const htmlFileName = buildReviewExportFileName(submission, type, "html");
    if (primaryAttachment?.url && filePath && fs.existsSync(filePath) && path.extname(filePath).toLowerCase() === ".pdf") {
      try {
        const pdfBuffer = exportReviewedPdf(submission, type);
        res.writeHead(200, {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(pdfFileName)}`,
        });
        res.end(pdfBuffer);
        return;
      } catch (error) {
        // Fall back to HTML archive export when PDF annotation tooling is unavailable.
      }
    }

    const review = submission.review || { annotations: [] };
    const annotationLabel = (item) => {
      if (item.kind === "correct") return "√";
      if (item.kind === "wrong") return "×";
      if (item.kind === "half") return "半";
      if (item.kind === "score") return `${item.scoreValue || ""}分`;
      return "批注";
    };
    const previewText = submission.textContent || submission.previewText || "无正文内容";
    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(submission.projectTitle)}-批阅存档</title>
  <style>
    body { font-family: "Microsoft YaHei", sans-serif; line-height: 1.7; padding: 32px; color: #1f2937; }
    h1, h2 { color: #133c78; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #e8f1ff; color: #1d4ed8; margin-right: 8px; }
    .box { border: 1px solid #dbe4f0; border-radius: 16px; padding: 18px; margin: 18px 0; background: #f8fbff; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #cfd8e3; padding: 8px; text-align: left; }
    .sheet { position: relative; min-height: 720px; border: 1px solid #dbe4f0; border-radius: 18px; background: #fff; overflow: hidden; }
    .sheet__content { padding: 26px; white-space: pre-wrap; line-height: 1.9; font-size: 15px; color: #1f2937; min-height: 720px; }
    .sheet__mark { position: absolute; transform: translate(-50%, -50%); min-width: 34px; min-height: 34px; display: inline-flex; align-items: center; justify-content: center; border-radius: 999px; background: rgba(255,255,255,0.96); border: 1px solid #f59e0b; color: #b45309; font-weight: 700; box-shadow: 0 12px 24px rgba(15,23,42,0.12); }
    .sheet__line { position: absolute; border-bottom: 3px solid #ef4444; min-width: 12px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(submission.projectTitle)}</h1>
  <p>
    <span class="badge">${type === "report" ? "课程报告" : "课程作业"}</span>
    <span class="badge">${escapeHtml(submission.nodeName || "未绑定知识点")}</span>
  </p>
  <div class="box">
    <strong>学生：</strong>${escapeHtml(submission.studentName || "未命名")}（${escapeHtml(submission.studentId || "未填写学号")} / ${escapeHtml(submission.className || "未填写班级")}）<br>
    <strong>总分：</strong>${escapeHtml(submission.score?.totalScore ?? "未评分")}<br>
    <strong>评分方式：</strong>${escapeHtml(submission.score?.source || "未评分")}
  </div>
  <div class="box">
    <h2>提交内容</h2>
    <div class="sheet">
      <div class="sheet__content">${escapeHtml(previewText)}</div>
      ${asJsonArray(review.annotations).map((item) => item.kind === "underline"
        ? `<div class="sheet__line" style="left:${item.x || 0}%;top:${item.y || 0}%;width:${item.width || 0.6}%;height:${Math.max(0.35, item.height || 0.4)}%;"></div>`
        : `<div class="sheet__mark" style="left:${item.x || 0}%;top:${item.y || 0}%;">${escapeHtml(annotationLabel(item))}</div>`).join("")}
    </div>
    ${
      asJsonArray(submission.attachments).length
        ? `<p><strong>原始附件：</strong>${asJsonArray(submission.attachments)
            .map((item) => `<a href="${escapeHtml(String(item.url || ""))}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name || "附件")}</a>`)
            .join("、")}</p>`
        : ""
    }
  </div>
  <div class="box">
    <h2>批改记录</h2>
    <table>
      <thead>
        <tr><th>序号</th><th>标记</th><th>分值</th><th>位置</th></tr>
      </thead>
      <tbody>
        ${asJsonArray(review.annotations).map((item, index) => `<tr><td>${index + 1}</td><td>${escapeHtml(annotationLabel(item))}</td><td>${item.scoreValue || ""}</td><td>(${item.x || 0}, ${item.y || 0})${item.width ? `，宽 ${item.width}` : ""}${item.height ? `，高 ${item.height}` : ""}</td></tr>`).join("") || "<tr><td colspan='4'>暂无批改痕迹</td></tr>"}
      </tbody>
    </table>
    <p><strong>教师评语：</strong>${escapeHtml(submission.score?.feedback || "无")}</p>
  </div>
</body>
</html>`;
    send(res, 200, html, "text/html; charset=utf-8", {
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(htmlFileName)}`,
    });
    return;
  }

  const aiScoreSubmissionMatch = pathname.match(/^\/api\/submissions\/(assignment|report)\/([^/]+)\/ai-score$/);
  if (method === "POST" && aiScoreSubmissionMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = aiScoreSubmissionMatch[1];
    const submissionId = decodeURIComponent(aiScoreSubmissionMatch[2]);
    if (submissionScoringBusy[type]) {
      failJson(res, 409, "褰撳墠宸叉湁 AI 璇勫垎浠诲姟鍦ㄨ繘琛屼腑锛岃绋嶅悗鍐嶈瘯銆?");
      return;
    }
    const store = getSubmissionStore(type);
    const submissions = store.get();
    const target = submissions.find((item) => item.id === submissionId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板搴旀彁浜よ褰曘€?");
      return;
    }
    submissionScoringBusy[type] = true;
    try {
      const score = await scoreSubmissionRecord(target, type);
      target.score = { ...score, reviewedAt: new Date().toISOString() };
      target.updatedAt = new Date().toISOString();
      store.save(submissions);
      sendJson(res, 200, { ok: true, submission: target });
    } finally {
      submissionScoringBusy[type] = false;
    }
    return;
  }

  const batchScoreSubmissionMatch = pathname.match(/^\/api\/submissions\/(assignment|report)\/score-pending$/);
  if (method === "POST" && batchScoreSubmissionMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const type = batchScoreSubmissionMatch[1];
    if (submissionScoringBusy[type]) {
      failJson(res, 409, "褰撳墠宸叉湁 AI 璇勫垎浠诲姟鍦ㄨ繘琛屼腑锛岃绋嶅悗鍐嶈瘯銆?");
      return;
    }
    const body = await readRequestJson(req);
    const nodeId = String(body?.nodeId || "").trim();
    const store = getSubmissionStore(type);
    const submissions = store.get();
    const targets = submissions.filter((item) => !item.score?.totalScore && (!nodeId || item.nodeId === nodeId));
    submissionScoringBusy[type] = true;
    try {
      for (const item of targets) {
        const score = await scoreSubmissionRecord(item, type);
        item.score = { ...score, reviewedAt: new Date().toISOString() };
        item.updatedAt = new Date().toISOString();
      }
      store.save(submissions);
      sendJson(res, 200, { ok: true, updated: targets.length, submissions });
    } finally {
      submissionScoringBusy[type] = false;
    }
    return;
  }

  if (method === "GET" && pathname === "/api/reports/scores") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const nodeId = String(url.searchParams.get("nodeId") || "");
    const reflectionRecords = getReflections().filter((item) => item.score && (!nodeId || item.nodeId === nodeId));
    const quizRecords = latestQuizAttempts().filter((item) => !nodeId || item.nodeId === nodeId);
    const assignmentRecords = getAssignmentSubmissions().filter((item) => item.score && (!nodeId || item.nodeId === nodeId));
    const reportRecords = getReportSubmissions().filter((item) => item.score && (!nodeId || item.nodeId === nodeId));
    const csv = `\ufeff${buildWideScoreCsv(reflectionRecords, quizRecords, getUsers().filter((item) => item.role === "student"), assignmentRecords, reportRecords)}`;
    sendText(res, 200, csv, "text/csv; charset=utf-8");
    return;
  }

  if (method === "DELETE" && pathname === "/api/students/data") {
    if (!ensureRoleAndApproved(res, authState, ["admin"])) return;
    const body = await readRequestJson(req);
    if (!verifyPassword(authState.user, String(body?.adminPassword || ""))) {
      failJson(res, 403, "绠＄悊鍛樺瘑鐮佷笉姝ｇ‘锛屾棤娉曟竻闄ゆ湰瀛︽湡瀛︾敓鏁版嵁銆?");
      return;
    }
    const users = getUsers().filter((item) => item.role !== "student");
    const allowedUserIds = new Set(users.map((item) => item.id));
    const sessions = getSessions().filter((item) => allowedUserIds.has(item.userId));
    saveUsers(users);
    saveSessions(sessions);
    saveReflections([]);
    saveLaunches([]);
    saveQuizAttempts([]);
    saveAIUsage([]);
    saveAssignmentSubmissions([]);
    saveReportSubmissions([]);
    const submissionUploadDir = path.join(uploadsDir, "submissions");
    if (fs.existsSync(submissionUploadDir)) {
      fs.rmSync(submissionUploadDir, { recursive: true, force: true });
    }
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === "GET" && pathname === "/api/quizzes/parse") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher", "student"])) return;
    try {
      const quiz = readQuizFromResource(url.searchParams.get("url") || "", url.searchParams.get("name") || "");
      sendJson(res, 200, publicQuizPayload(quiz));
    } catch (error) {
      failJson(res, 400, "测试题解析失败。", error.message || "未知错误");
    }
    return;
  }

  const quizAttemptExportMatch = pathname.match(/^\/api\/quizzes\/attempts\/([^/]+)\/export$/);
  if (method === "GET" && quizAttemptExportMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const attemptId = decodeURIComponent(quizAttemptExportMatch[1]);
    const target = getQuizAttempts().find((item) => item.id === attemptId);
    const htmlFileName = buildReviewExportFileName(target, "quiz", "html");
    if (!target) {
      failJson(res, 404, "未找到对应测试记录。");
      return;
    }
    const detailRows = asJsonArray(target.details)
      .map(
        (item, index) => `
          <tr>
            <td>${index + 1}</td>
            <td>${escapeHtml(item.title || "")}</td>
            <td>${escapeHtml(asJsonArray(item.selected).join("、") || "未作答")}</td>
            <td>${escapeHtml(asJsonArray(item.answer).join("、") || "")}</td>
            <td>${item.correct ? "正确" : "错误"}</td>
          </tr>
        `,
      )
      .join("");
    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(target.quizName || "线上测验")}-批阅记录</title>
  <style>
    body { font-family: "Microsoft YaHei", sans-serif; line-height: 1.8; padding: 32px; color: #1f2937; }
    h1, h2 { color: #133c78; }
    .box { border: 1px solid #dbe4f0; border-radius: 16px; padding: 18px; margin: 18px 0; background: #f8fbff; }
    table { border-collapse: collapse; width: 100%; }
    th, td { border: 1px solid #cfd8e3; padding: 8px; text-align: left; }
  </style>
</head>
<body>
  <h1>${escapeHtml(target.quizName || "线上测验")}-批阅记录</h1>
  <div class="box">
    <strong>学生：</strong>${escapeHtml(target.studentName || "未命名")}（${escapeHtml(target.studentId || "未填写学号")} / ${escapeHtml(target.className || "未填写班级")}）<br>
    <strong>知识点：</strong>${escapeHtml(target.nodeName || "")}<br>
    <strong>得分：</strong>${escapeHtml(target.score ?? "")} / ${escapeHtml(target.totalScore ?? 100)}<br>
    <strong>掌握率：</strong>${escapeHtml(target.mastery != null ? `${(Number(target.mastery) * 100).toFixed(1)}%` : "无")}<br>
    <strong>正确数：</strong>${escapeHtml(target.correctCount ?? "")} / ${escapeHtml(target.total ?? "")}
  </div>
  <div class="box">
    <h2>答题明细</h2>
    <table>
      <thead><tr><th>序号</th><th>题目</th><th>学生答案</th><th>正确答案</th><th>结果</th></tr></thead>
      <tbody>${detailRows || "<tr><td colspan='5'>暂无答题明细</td></tr>"}</tbody>
    </table>
  </div>
</body>
</html>`;
    send(res, 200, html, "text/html; charset=utf-8", {
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(htmlFileName)}`,
    });
    return;
  }

  if (method === "POST" && pathname === "/api/quizzes/attempts") {
    if (!ensureRoleAndApproved(res, authState, ["student"])) return;
    const body = await readRequestJson(req);
    try {
      const nodeId = String(body?.nodeId || "");
      const quizUrl = String(body?.quizUrl || "");
      const existing = getQuizAttempts().find(
        (item) => item.userId === authState.user.id && item.nodeId === nodeId && item.quizUrl === quizUrl,
      );
      if (existing) {
        failJson(res, 409, "璇ユ祴璇曞凡瀹屾垚锛屾瘡涓鐢熸瘡涓祴璇曞彧鑳芥彁浜や竴娆★紱濡傞渶閲嶅仛锛岃鑱旂郴鏁欏笀鍒犻櫎璇ユ祴璇曟垚缁┿€?");
        return;
      }
      const quiz = readQuizFromResource(quizUrl, String(body?.quizName || ""));
      const result = scoreQuizAttempt(quiz, body?.answers || {});
      const attempt = {
        id: newId("quiz"),
        userId: authState.user.id,
        studentName: authState.user.name,
        className: authState.user.className,
        studentId: authState.user.studentId,
        nodeId,
        nodeName: String(body?.nodeName || ""),
        quizUrl,
        quizName: String(body?.quizName || quiz.title || ""),
        score: result.score,
        totalScore: result.totalScore,
        mastery: result.mastery,
        correctCount: result.correctCount,
        total: result.total,
        answers: body?.answers || {},
        details: result.details,
        createdAt: new Date().toISOString(),
      };
      const attempts = [attempt, ...getQuizAttempts()];
      saveQuizAttempts(attempts);
      sendJson(res, 201, { attempt, quiz: publicQuizPayload(quiz) });
    } catch (error) {
      failJson(res, 400, "测试提交失败。", error.message || "未知错误");
    }
      return;
    }

  const quizAttemptDeleteMatch = pathname.match(/^\/api\/quizzes\/attempts\/([^/]+)$/);
  if (method === "DELETE" && quizAttemptDeleteMatch) {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    const attemptId = decodeURIComponent(quizAttemptDeleteMatch[1]);
    const attempts = getQuizAttempts();
    const target = attempts.find((item) => item.id === attemptId);
    if (!target) {
      failJson(res, 404, "鏈壘鍒板搴旀祴璇曟垚缁┿€?");
      return;
    }
    saveQuizAttempts(attempts.filter((item) => item.id !== attemptId));
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === "POST" && pathname === "/api/ai/usage-summary") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    try {
      const summary = await buildAIUsageSummary();
      sendJson(res, 200, { summary });
    } catch (error) {
      failJson(res, 500, "AI 答疑统计总结失败。", error.message || "未知错误");
    }
    return;
  }

  if (method === "POST" && pathname === "/api/learning/ai-summary") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    try {
      const summary = await buildAILearningSummary();
      sendJson(res, 200, { summary });
    } catch (error) {
      failJson(res, 500, "AI 学情分析失败。", error.message || "未知错误");
    }
    return;
  }

  if (method === "POST" && pathname === "/api/ai/usage-summary-stream") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    beginSse(res);
    try {
      const result = await streamAIUsageSummary((chunk) => writeSse(res, "chunk", { content: chunk }));
      writeSse(res, "done", { reply: result.content, model: result.model });
    } catch (error) {
      writeSse(res, "error", { error: "AI 答疑统计总结失败。", detail: error.message || "未知错误" });
    } finally {
      res.end();
    }
    return;
  }

  if (method === "POST" && pathname === "/api/learning/ai-summary-stream") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher"])) return;
    beginSse(res);
    try {
      const result = await streamAILearningSummary((chunk) => writeSse(res, "chunk", { content: chunk }));
      writeSse(res, "done", { reply: result.content, model: result.model });
    } catch (error) {
      writeSse(res, "error", { error: "AI 学情分析失败。", detail: error.message || "未知错误" });
    } finally {
      res.end();
    }
    return;
  }

  if (method === "POST" && pathname === "/api/ai/chat-stream") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher", "student"])) return;
    const body = await readRequestJson(req);
    beginSse(res);
    try {
      const messages = buildCourseAIMessages(body);
      const result = await invokeAIChatStream(messages, (chunk) => writeSse(res, "chunk", { content: chunk }), { chatMode: body?.chatMode });
      recordAIUsage(authState.user, body, result.content);
      writeSse(res, "done", { reply: result.content, model: result.model });
    } catch (error) {
      writeSse(res, "error", { error: "AI 对话失败。", detail: error.message || "未知错误" });
    } finally {
      res.end();
    }
    return;
  }

  if (method === "POST" && pathname === "/api/ai/chat") {
    if (!ensureRoleAndApproved(res, authState, ["admin", "teacher", "student"])) return;
    const body = await readRequestJson(req);
    try {
      const messages = buildCourseAIMessages(body);
      const result = await invokeAIChat(messages, { chatMode: body?.chatMode });
      recordAIUsage(authState.user, body, result.content);
      sendJson(res, 200, { reply: result.content, model: result.model });
    } catch (error) {
      failJson(res, 500, "AI 对话失败。", error.message || "未知错误");
    }
    return;
  }

  failJson(res, 404, "鏈壘鍒版帴鍙ｃ€?");
}

function getContentType(filePath) {
  return CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

function getStaticCacheHeaders(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if ([".html", ".css", ".js", ".json"].includes(ext)) {
    return {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
      Expires: "0",
    };
  }
  return {};
}

function resolveStaticPath(requestPath) {
  const decoded = decodeURIComponent(requestPath || "/");
  const relativePath = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const candidate = path.resolve(rootPath, relativePath);
  const relativeCandidate = path.relative(rootPath, candidate);
  if (relativeCandidate.startsWith("..") || path.isAbsolute(relativeCandidate)) {
    return null;
  }
  if (!fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
    return path.join(rootPath, "index.html");
  }
  return candidate;
}

function handleStaticRequest(req, res) {
  const candidate = resolveStaticPath(new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname);
  if (!candidate) {
    sendText(res, 403, "绂佹璁块棶銆?");
    return;
  }
  try {
    const fileBuffer = fs.readFileSync(candidate);
    send(res, 200, fileBuffer, getContentType(candidate), getStaticCacheHeaders(candidate));
  } catch (error) {
    sendText(res, 500, `闈欐€佹枃浠惰鍙栧け璐ワ細${error.message}`);
  }
}

ensureSeedData();

const server = http.createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-cache");

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    });
    res.end();
    return;
  }

  try {
    if (req.url.startsWith("/api/")) {
      await handleApiRequest(req, res);
    } else {
      handleStaticRequest(req, res);
    }
  } catch (error) {
    failJson(res, 500, "服务器内部错误。", error.message || "未知错误");
  }
});

server.listen(port, "0.0.0.0", () => {
  process.stdout.write(`HV Sim server running at http://0.0.0.0:${port}/ serving ${rootPath}\n`);
});


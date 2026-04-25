const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_WIDTH = 1600;
const VIEW_HEIGHT = 1080;
const RING_VIEW_HEIGHT = 1180;
const CANVAS_CENTER = { x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 - 20 };
const INTRO_NODE_NAME = "绪论";
const DEFAULT_INTRO_POSITION = { x: 190, y: 152 };

const KEY_TOP_NAME = "一级知识点内容";
const KEY_SECOND_GROUP = "二级知识点";
const KEY_SECOND_NAME = "二级知识点内容";
const KEY_THIRD_GROUP = "三级知识点";
const KEY_THIRD_NAME = "三级知识点内容";
const KEY_PRE = "前置知识点";
const KEY_POST = "后置知识点";
const KEY_RELATED = "关联知识点";
const KEY_TAGS = "标签";
const KEY_COGNITION = "认知维度";
const KEY_CATEGORY = "分类";
const KEY_OBJECTIVE = "教学目标";
const KEY_DESC = "知识点说明";

const STORAGE_KEYS = {
  users: "hv_sim_users",
  session: "hv_sim_session",
  reflections: "hv_sim_reflections",
  launches: "hv_sim_launches",
  aiConfig: "hv_sim_ai_config",
  analyticsCache: "hv_sim_analytics_cache",
};

const TEXT = {
  level1: "一级知识点",
  level2: "二级知识点",
  level3: "三级知识点",
  noResource: "暂无资源。",
  pickNode: "请选择知识点查看详情、实验资源与心得栏目。",
  path: "知识点路径",
  attr: "教学属性",
  desc: "知识点说明",
  docsTitle: "文档资源",
  simsTitle: "虚拟仿真实验",
  reflectionTitle: "虚拟仿真实验心得",
  doc: "文档",
  sim: "实验",
  unmarked: "未标注",
  noDesc: "暂无说明。",
  cognition: "认知维度",
  category: "分类",
  objective: "教学目标",
};

const svg = document.getElementById("graphSvg");
const graphViewport = document.getElementById("graphViewport");
const focusModeBtn = document.getElementById("focusModeBtn");
const overviewModeBtn = document.getElementById("overviewModeBtn");
const ringModeBtn = document.getElementById("ringModeBtn");
const aiAssistantBtn = document.getElementById("aiAssistantBtn");
let resetLayoutBtn = document.getElementById("graphLayoutResetBtn");
const loginBtn = document.getElementById("loginBtn");
const registerBtn = document.getElementById("registerBtn");
const logoutBtn = document.getElementById("logoutBtn");
const userStatus = document.getElementById("userStatus");
const detailPanel = document.getElementById("detailPanel");
const teacherPanelCard = document.getElementById("teacherPanelCard");
const teacherPanel = document.getElementById("teacherPanel");
const scorePendingBtn = document.getElementById("scorePendingBtn");
const exportScoresBtn = document.getElementById("exportScoresBtn");
const clearStudentDataBtn = document.getElementById("clearStudentDataBtn");
const relationFilterButtons = Array.from(document.querySelectorAll("[data-relation-toggle]"));

const authModal = document.getElementById("authModal");
const forgotPasswordModal = document.getElementById("forgotPasswordModal");
const aiModal = document.getElementById("aiModal");
const authTabLogin = document.getElementById("authTabLogin");
const authTabRegister = document.getElementById("authTabRegister");
const loginForm = document.getElementById("loginForm");
const registerForm = document.getElementById("registerForm");
const forgotPasswordForm = document.getElementById("forgotPasswordForm");
const registerRole = document.getElementById("registerRole");
const forgotPasswordBtn = document.getElementById("forgotPasswordBtn");
const sendResetCodeBtn = document.getElementById("sendResetCodeBtn");
const authMessage = document.getElementById("authMessage");
const forgotPasswordMessage = document.getElementById("forgotPasswordMessage");

const aiBaseUrlInput = document.getElementById("aiBaseUrl");
const aiModelInput = document.getElementById("aiModel");
const aiApiKeyInput = document.getElementById("aiApiKey");
const saveAiConfigBtn = document.getElementById("saveAiConfigBtn");
const aiChatLog = document.getElementById("aiChatLog");
const aiQuestionInput = document.getElementById("aiQuestionInput");
const aiModeSelect = document.getElementById("aiModeSelect");
const aiModeHint = document.getElementById("aiModeHint");
const injectNodePromptBtn = document.getElementById("injectNodePromptBtn");
const resetAiChatBtn = document.getElementById("resetAiChatBtn");
const sendAiQuestionBtn = document.getElementById("sendAiQuestionBtn");
const aiMessage = document.getElementById("aiMessage");
const aiConfigHint = document.getElementById("aiConfigHint");

const state = {
  mode: "focus",
  expandedTop: new Set(),
  expandedSecond: new Set(),
  selectedId: null,
  nodeLayouts: {
    focus: {},
    overview: {},
    ring: {},
  },
  draggingNodeId: null,
  graphLayoutResetting: false,
  tilt: { x: 0, y: 0 },
  animationTime: 0,
  authTab: "login",
  aiMessages: [],
  aiChatMode: "standard",
  aiUsageSummary: "",
  aiUsageSummaryStreaming: false,
  aiUsageSummaryReasoning: "",
  learningAISummary: "",
  learningAISummaryStreaming: false,
  learningAISummaryReasoning: "",
  relationVisibility: {
    hierarchy: true,
    sequence: true,
    related: true,
  },
};

const scene = {
  positions: new Map(),
  nodes: [],
  edges: [],
};

function emptyNodeLayoutState() {
  return {
    focus: {},
    overview: {},
    ring: {},
  };
}

function normalizeNodeLayoutState(layouts) {
  const source = layouts && typeof layouts === "object" ? layouts : {};
  const normalized = emptyNodeLayoutState();
  ["focus", "overview", "ring"].forEach((mode) => {
    const bucket = source[mode];
    if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) return;
    Object.entries(bucket).forEach(([nodeId, point]) => {
      const x = Number(point?.x);
      const y = Number(point?.y);
      if (!nodeId || !Number.isFinite(x) || !Number.isFinite(y)) return;
      normalized[mode][nodeId] = {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
      };
    });
  });
  return normalized;
}

function getViewHeightForMode(mode = state.mode) {
  return mode === "ring" ? RING_VIEW_HEIGHT : VIEW_HEIGHT;
}

function getGraphCenter(mode = state.mode) {
  if (mode === "ring") return { x: VIEW_WIDTH / 2, y: RING_VIEW_HEIGHT / 2 };
  return { ...CANVAS_CENTER };
}

function isIntroTopNode(node) {
  return node?.level === 1 && normalizeName(node.name) === normalizeName(INTRO_NODE_NAME);
}

function getActiveLayoutMode(mode = state.mode) {
  return mode === "focus" || mode === "overview" ? mode : null;
}

function getNodeLayoutBucket(mode = state.mode) {
  const activeMode = getActiveLayoutMode(mode);
  if (!activeMode) return null;
  if (!state.nodeLayouts || typeof state.nodeLayouts !== "object") state.nodeLayouts = emptyNodeLayoutState();
  if (!state.nodeLayouts[activeMode] || typeof state.nodeLayouts[activeMode] !== "object") {
    state.nodeLayouts[activeMode] = {};
  }
  return state.nodeLayouts[activeMode];
}

function getSavedNodeLayout(nodeId, mode = state.mode) {
  const bucket = getNodeLayoutBucket(mode);
  if (!bucket) return null;
  const point = bucket[nodeId];
  const x = Number(point?.x);
  const y = Number(point?.y);
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

function clampNodePosition(point, level, mode = state.mode) {
  const radius = nodeRadius(level, mode);
  const height = getViewHeightForMode(mode);
  return {
    x: clamp(point.x, radius + 48, VIEW_WIDTH - radius - 48),
    y: clamp(point.y, radius + 42, height - radius - 42),
  };
}

function shouldEnableTeacherGraphLayout() {
  const user = getCurrentUser();
  return Boolean(user && user.role === "teacher" && isAccountApproved(user) && getActiveLayoutMode());
}

function ensureGraphLayoutResetButton() {
  if (resetLayoutBtn?.isConnected) return resetLayoutBtn;
  if (!aiAssistantBtn?.parentElement) return null;
  resetLayoutBtn = document.createElement("button");
  resetLayoutBtn.id = "graphLayoutResetBtn";
  resetLayoutBtn.className = "ghost-btn";
  resetLayoutBtn.type = "button";
  resetLayoutBtn.hidden = true;
  resetLayoutBtn.textContent = "恢复默认布置";
  aiAssistantBtn.insertAdjacentElement("afterend", resetLayoutBtn);
  resetLayoutBtn.addEventListener("click", resetCurrentGraphLayout);
  return resetLayoutBtn;
}

function renderGraphLayoutResetButton() {
  const button = ensureGraphLayoutResetButton();
  if (!button) return;
  button.hidden = !shouldEnableTeacherGraphLayout();
  button.disabled = state.graphLayoutResetting;
  button.textContent = state.graphLayoutResetting ? "恢复中..." : "恢复默认布置";
}

async function persistNodeLayout(mode, nodeId, point) {
  if (!mode || !nodeId) return;
  const node = graph.nodeById.get(nodeId);
  const safePoint = clampNodePosition(point, node?.level || 3, mode);
  const bucket = getNodeLayoutBucket(mode);
  if (bucket) {
    bucket[nodeId] = {
      x: Math.round(safePoint.x * 10) / 10,
      y: Math.round(safePoint.y * 10) / 10,
    };
  }
  try {
    const payload = await apiFetch("/api/node-layouts", {
      method: "PUT",
      body: JSON.stringify({
        mode,
        nodeId,
        x: safePoint.x,
        y: safePoint.y,
      }),
    });
    state.nodeLayouts = normalizeNodeLayoutState(payload?.nodeLayouts);
  } catch (error) {
    console.error("保存知识图谱布局失败", error);
  }
}

async function resetCurrentGraphLayout() {
  const mode = getActiveLayoutMode();
  if (!mode || state.graphLayoutResetting) return;
  if (!window.confirm("将当前模式下的知识点位置恢复为系统默认布置，是否继续？")) return;

  const layoutSnapshot = normalizeNodeLayoutState(state.nodeLayouts);
  state.graphLayoutResetting = true;
  renderGraphLayoutResetButton();

  try {
    state.nodeLayouts[mode] = {};
    const defaultPositions = computeLayout(graph.nodes);
    const nextBucket = {};

    graph.nodes.forEach((node) => {
      const point = defaultPositions.get(node.id);
      if (!point) return;
      const safePoint = clampNodePosition(point, node.level, mode);
      nextBucket[node.id] = {
        x: Math.round(safePoint.x * 10) / 10,
        y: Math.round(safePoint.y * 10) / 10,
      };
    });

    state.nodeLayouts[mode] = nextBucket;
    renderAll();

    for (const [nodeId, point] of Object.entries(nextBucket)) {
      const payload = await apiFetch("/api/node-layouts", {
        method: "PUT",
        body: JSON.stringify({
          mode,
          nodeId,
          x: point.x,
          y: point.y,
        }),
      });
      state.nodeLayouts = normalizeNodeLayoutState(payload?.nodeLayouts);
    }

    renderAll();
  } catch (error) {
    console.error("恢复默认知识点布置失败", error);
    state.nodeLayouts = layoutSnapshot;
    renderAll();
  } finally {
    state.graphLayoutResetting = false;
    renderGraphLayoutResetButton();
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function splitTags(value) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, ";")
    .split(/[；;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeName(value) {
  return String(value ?? "")
    .replace(/\s+/g, "")
    .replace(/^[；;、，,。.．.\-]+|[；;、，,。.．.\-]+$/g, "")
    .trim();
}

function splitRelationNames(value) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, ";")
    .split(/[；;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function encodeRelativePath(value) {
  return String(value ?? "")
    .replace(/\\/g, "/")
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function resourceHref(url) {
  const value = String(url ?? "").trim();
  if (!value) return "#";
  if (/^https?:/i.test(value)) return encodeURI(value);
  if (/^file:/i.test(value)) return encodeURI(value);
  if (/^\//.test(value)) return encodeURI(value);
  return `./${encodeRelativePath(value.replace(/^\.?\//, ""))}`;
}

function absoluteResourceHref(url) {
  try {
    return new URL(resourceHref(url), window.location.href).href;
  } catch {
    return resourceHref(url);
  }
}

function getFileExtension(url) {
  const clean = String(url ?? "").split("?")[0].split("#")[0];
  const match = clean.match(/\.([A-Za-z0-9]+)$/);
  return match ? match[1].toLowerCase() : "";
}

function officeHref(url) {
  const absolute = absoluteResourceHref(url);
  const extension = getFileExtension(url);
  if (extension === "ppt" || extension === "pptx") {
    return `ms-powerpoint:ofe|u|${absolute}`;
  }
  if (extension === "doc" || extension === "docx") {
    return `ms-word:ofe|u|${absolute}`;
  }
  if (extension === "xls" || extension === "xlsx") {
    return `ms-excel:ofe|u|${absolute}`;
  }
  return absolute;
}

function openExternalHref(href) {
  const anchor = document.createElement("a");
  anchor.href = href;
  const isOfficeProtocol = /^ms-(powerpoint|word|excel):/i.test(href);
  anchor.target = isOfficeProtocol ? "_self" : "_blank";
  anchor.rel = isOfficeProtocol ? "" : "noopener noreferrer";
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

function wrapText(text, maxCharsPerLine) {
  const source = String(text ?? "").trim();
  if (!source) return [];
  const lines = [];
  let current = "";
  for (const char of source) {
    current += char;
    if (current.length >= maxCharsPerLine) {
      lines.push(current);
      current = "";
    }
  }
  if (current) lines.push(current);
  return lines;
}

function nodeRadius(level, mode = state.mode) {
  if (mode === "ring") return level === 1 ? 50 : level === 2 ? 34 : 26;
  return level === 1 ? 56 : level === 2 ? 40 : 31;
}

function levelLabel(level) {
  return level === 1 ? TEXT.level1 : level === 2 ? TEXT.level2 : TEXT.level3;
}

function textClass(level) {
  return level === 1 ? "node-text--l1" : level === 2 ? "node-text--l2" : "node-text--l3";
}

function nodeFill(node) {
  if (node.level === 1) return "hsl(37 86% 60%)";
  if (node.level === 2) return "hsl(209 84% 64%)";
  const hue = 118 + ((node.branchIndex * 17 + node.index * 9) % 46);
  return `hsl(${hue} 54% 58%)`;
}

function hasResourceUrl(item) {
  return Boolean(String(item?.url ?? "").trim());
}

function ensureExternalSimulationResource(rawKnowledge) {
  const targets = new Map([
    [
      "电气设备绝缘预防性试验",
      {
        name: "在线虚拟仿真：电气设备绝缘预防性试验",
        url: "https://www.ilab-x.com/details/page?id=4372&isView=true",
      },
    ],
    [
      "绝缘的高电压试验",
      {
        name: "在线虚拟仿真：绝缘的高电压试验",
        url: "https://www.ilab-x.com/details/page?id=4948&isView=true",
      },
    ],
  ]);

  function appendIfMatched(item) {
    if (!item || typeof item !== "object") return;
    const name = item?.[KEY_TOP_NAME] || item?.[KEY_SECOND_NAME] || item?.[KEY_THIRD_NAME] || "";
    const matched = targets.get(String(name || "").trim());
    if (!matched) return;
    const sims = asArray(item.sims);
    if (sims.some((sim) => String(sim?.url || "").trim() === matched.url)) return;
    item.sims = [...sims, matched];
  }

  asArray(rawKnowledge).forEach((topItem) => {
    appendIfMatched(topItem);
    asArray(topItem?.[KEY_SECOND_GROUP]).forEach((secondItem) => {
      appendIfMatched(secondItem);
      asArray(secondItem?.[KEY_THIRD_GROUP]).forEach((thirdItem) => appendIfMatched(thirdItem));
    });
  });

  return rawKnowledge;
}

function buildGraph(rawKnowledge) {
  const preparedKnowledge = ensureExternalSimulationResource(rawKnowledge);
  const nodes = [];
  const edges = [];
  const nodeById = new Map();
  const nodeByName = new Map();
  const edgeKeys = new Set();
  let counter = 0;

  function addNode(item, level, parentNode, topNode, index, branchIndex) {
    const name = item?.[KEY_TOP_NAME] || item?.[KEY_SECOND_NAME] || item?.[KEY_THIRD_NAME] || "";
    const node = {
      id: `node-${++counter}`,
      name,
      level,
      index,
      branchIndex,
      parentId: parentNode ? parentNode.id : null,
      parentName: parentNode?.name || "",
      topId: topNode ? topNode.id : null,
      topName: topNode?.name || name,
      children: [],
      tags: splitTags(item?.[KEY_TAGS]),
      cognition: item?.[KEY_COGNITION] || "",
      category: item?.[KEY_CATEGORY] || "",
      objective: item?.[KEY_OBJECTIVE] || "",
      description: item?.[KEY_DESC] || "",
      docs: asArray(item?.docs).filter(hasResourceUrl),
      sims: asArray(item?.sims).filter(hasResourceUrl),
      quizzes: asArray(item?.quizzes || item?.tests || item?.quizDocs || item?.测试题).filter(hasResourceUrl),
      relationNames: {
        prerequisite: splitRelationNames(item?.[KEY_PRE]),
        postrequisite: splitRelationNames(item?.[KEY_POST]),
        related: splitRelationNames(item?.[KEY_RELATED]),
      },
      externalRelations: {
        prerequisite: [],
        postrequisite: [],
        related: [],
      },
    };

    nodes.push(node);
    nodeById.set(node.id, node);
    const normalized = normalizeName(name);
    if (normalized && !nodeByName.has(normalized)) nodeByName.set(normalized, node);
    if (parentNode) parentNode.children.push(node.id);
    return node;
  }

  function addEdge(fromId, toId, type, bidirectional = false) {
    if (!fromId || !toId || fromId === toId) return;
    const key = bidirectional
      ? `${type}|${[fromId, toId].sort().join("|")}`
      : `${type}|${fromId}|${toId}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({
      id: `edge-${edges.length + 1}`,
      from: fromId,
      to: toId,
      type,
      bidirectional: Boolean(bidirectional),
    });
  }

  asArray(preparedKnowledge).forEach((topItem, topIndex) => {
    const topNode = addNode(topItem, 1, null, null, topIndex, topIndex);
    topNode.topId = topNode.id;
    topNode.topName = topNode.name;

    asArray(topItem?.[KEY_SECOND_GROUP]).forEach((secondItem, secondIndex) => {
      const secondNode = addNode(secondItem, 2, topNode, topNode, secondIndex, topIndex);
      asArray(secondItem?.[KEY_THIRD_GROUP]).forEach((thirdItem, thirdIndex) => {
        addNode(thirdItem, 3, secondNode, topNode, thirdIndex, topIndex);
      });
    });
  });

  nodes.forEach((node) => {
    if (node.parentId) addEdge(node.parentId, node.id, "hierarchy");

    [
      ["prerequisite", "prerequisite", false],
      ["postrequisite", "postrequisite", false],
      ["related", "related", true],
    ].forEach(([key, edgeType, bidirectional]) => {
      node.relationNames[key].forEach((relationName) => {
        const target = nodeByName.get(normalizeName(relationName));
        if (!target || target.id === node.id) return;
        node.externalRelations[key].push(target.id);
        addEdge(node.id, target.id, edgeType, bidirectional);
      });
    });
  });

  return {
    nodes,
    edges,
    nodeById,
    topNodes: nodes.filter((node) => node.level === 1),
  };
}

const graph = buildGraph(window.HV_SIM_KNOWLEDGE || []);

function collectHierarchyScope(nodeId, bucket) {
  let current = graph.nodeById.get(nodeId);
  while (current) {
    bucket.add(current.id);
    current = current.parentId ? graph.nodeById.get(current.parentId) : null;
  }
}

function collectDescendants(nodeId, bucket) {
  const queue = [nodeId];
  while (queue.length) {
    const currentId = queue.shift();
    const current = graph.nodeById.get(currentId);
    if (!current) continue;
    bucket.add(current.id);
    current.children.forEach((childId) => queue.push(childId));
  }
}

function getSelectionContext(selectedId = state.selectedId) {
  const focusIds = new Set();
  if (!selectedId) return focusIds;

  collectHierarchyScope(selectedId, focusIds);
  collectDescendants(selectedId, focusIds);

  graph.edges.forEach((edge) => {
    if (edge.from === selectedId || edge.to === selectedId) {
      collectHierarchyScope(edge.from, focusIds);
      collectHierarchyScope(edge.to, focusIds);
      focusIds.add(edge.from);
      focusIds.add(edge.to);
    }
  });

  return focusIds;
}

function getEdgeDisplayState(edge, selectionContext) {
  if (!state.selectedId || !selectionContext.size) return { active: false, faded: false };
  const active = selectionContext.has(edge.from) && selectionContext.has(edge.to);
  return { active, faded: !active };
}

function getRelationNodeIdsByHiddenFilters() {
  const muted = new Set();
  graph.edges.forEach((edge) => {
    if (isEdgeRelationVisible(edge)) return;
    muted.add(edge.from);
    muted.add(edge.to);
  });
  return muted;
}

function isEdgeRelationVisible(edge) {
  if (edge.type === "hierarchy") return state.relationVisibility.hierarchy !== false;
  if (edge.type === "prerequisite" || edge.type === "postrequisite") return state.relationVisibility.sequence !== false;
  if (edge.type === "related") return state.relationVisibility.related !== false;
  return true;
}

function areAllRelationTypesVisible() {
  return Boolean(
    state.relationVisibility.hierarchy &&
      state.relationVisibility.sequence &&
      state.relationVisibility.related,
  );
}

function renderRelationFilterButtons() {
  relationFilterButtons.forEach((button) => {
    const key = button.dataset.relationToggle;
    const active =
      key === "all"
        ? areAllRelationTypesVisible()
        : key === "hierarchy"
          ? state.relationVisibility.hierarchy !== false
          : key === "sequence"
            ? state.relationVisibility.sequence !== false
            : state.relationVisibility.related !== false;
    button.classList.toggle("is-active", active);
  });
}

function getNodeDisplayState(nodeId, selectionContext) {
  if (!state.selectedId || !selectionContext.size) return { related: false, faded: false };
  const related = selectionContext.has(nodeId);
  return { related, faded: !related };
}

function createNodeGradient(defs, node) {
  const gradientId = `node-gradient-${node.id}`;
  const gradient = createSvgElement("linearGradient", {
    id: gradientId,
    x1: "18%",
    y1: "10%",
    x2: "82%",
    y2: "90%",
  });

  let stops;
  if (node.level === 1) {
    stops = [
      { offset: "0%", color: "#ffe6af" },
      { offset: "48%", color: "#f8bc54" },
      { offset: "100%", color: "#d98918" },
    ];
  } else if (node.level === 2) {
    stops = [
      { offset: "0%", color: "#dceeff" },
      { offset: "50%", color: "#79b8ff" },
      { offset: "100%", color: "#3976c7" },
    ];
  } else {
    const hue = 118 + ((node.branchIndex * 17 + node.index * 9) % 46);
    stops = [
      { offset: "0%", color: `hsl(${hue} 74% 82%)` },
      { offset: "52%", color: `hsl(${hue} 54% 60%)` },
      { offset: "100%", color: `hsl(${hue} 48% 42%)` },
    ];
  }

  stops.forEach((stop) => {
    gradient.appendChild(
      createSvgElement("stop", {
        offset: stop.offset,
        "stop-color": stop.color,
      }),
    );
  });
  defs.appendChild(gradient);
  return gradientId;
}

function createEdgeFlowElement(edge, pathData, displayState) {
  const flow = createSvgElement("g", {
    class: `edge-flow edge-flow--${edge.type}${displayState.active ? " is-active" : ""}${displayState.faded ? " is-faded" : ""}`,
  });
  const headColor =
    edge.type === "hierarchy"
      ? "rgba(67, 100, 148, 0.96)"
      : edge.type === "prerequisite"
        ? "rgba(240, 166, 52, 0.98)"
        : edge.type === "postrequisite"
          ? "rgba(56, 125, 224, 0.98)"
          : "rgba(64, 182, 125, 0.98)";
  const durationSeconds =
    edge.type === "hierarchy" ? 2.6 : edge.type === "related" ? 2.1 : edge.type === "prerequisite" ? 2.25 : 2.35;
  const head = createSvgElement("path", {
    d: "M -18 -8 L 0 0 L -18 8 L -9.5 0 z",
    fill: headColor,
    stroke: "rgba(255,255,255,0.92)",
    "stroke-width": 1.4,
    opacity: 1,
  });
  head.appendChild(
    createSvgElement("animateMotion", {
      dur: `${durationSeconds}s`,
      repeatCount: "indefinite",
      rotate: "auto",
      begin: "0s",
      path: pathData,
    }),
  );
  flow.appendChild(head);
  flow.dataset.phase = String(((edge.from.length + edge.to.length + edge.id.length) % 17) / 17);
  flow.dataset.path = pathData;
  return flow;
}

function getEdgeFlowMotion(edge) {
  if (edge.type === "hierarchy") return { dashArray: "22 14", dashCycle: 144, dashSpeed: 0.046 };
  if (edge.type === "prerequisite") return { dashArray: "14 16", dashCycle: 120, dashSpeed: 0.058 };
  if (edge.type === "postrequisite") return { dashArray: "18 14", dashCycle: 128, dashSpeed: 0.054 };
  return { dashArray: "12 14", dashCycle: 104, dashSpeed: 0.062 };
}

function loadStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveStore(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getAnalyticsCache() {
  return loadStore(STORAGE_KEYS.analyticsCache, {
    aiUsageSummary: "",
    learningAISummary: "",
  });
}

function saveAnalyticsCache(cache) {
  saveStore(STORAGE_KEYS.analyticsCache, {
    aiUsageSummary: String(cache?.aiUsageSummary || ""),
    learningAISummary: String(cache?.learningAISummary || ""),
  });
}

function restoreAnalyticsCache() {
  const cache = getAnalyticsCache();
  state.aiUsageSummary = cache.aiUsageSummary || "";
  state.learningAISummary = cache.learningAISummary || "";
}

function persistAnalyticsCache() {
  saveAnalyticsCache({
    aiUsageSummary: state.aiUsageSummary,
    learningAISummary: state.learningAISummary,
  });
}

function clearAnalyticsCache() {
  saveAnalyticsCache({ aiUsageSummary: "", learningAISummary: "" });
  state.aiUsageSummary = "";
  state.learningAISummary = "";
  state.aiUsageSummaryReasoning = "";
  state.learningAISummaryReasoning = "";
}

function createId(prefix) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ensureSeedUsers() {
  const users = loadStore(STORAGE_KEYS.users, []);
  if (!users.some((user) => user.role === "teacher")) {
    users.push({
      id: "teacher-demo",
      role: "teacher",
      username: "teacher",
      password: "123456",
      name: "演示教师",
      createdAt: new Date().toISOString(),
      seeded: true,
    });
    saveStore(STORAGE_KEYS.users, users);
  }
}

function getUsers() {
  return loadStore(STORAGE_KEYS.users, []);
}

function saveUsers(users) {
  saveStore(STORAGE_KEYS.users, users);
}

function getSession() {
  return loadStore(STORAGE_KEYS.session, null);
}

function setSession(userId) {
  saveStore(STORAGE_KEYS.session, userId);
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEYS.session);
}

function getCurrentUser() {
  const sessionId = getSession();
  if (!sessionId) return null;
  return getUsers().find((user) => user.id === sessionId) || null;
}

function getReflections() {
  return loadStore(STORAGE_KEYS.reflections, []);
}

function saveReflections(reflections) {
  saveStore(STORAGE_KEYS.reflections, reflections);
}

function upsertReflection(reflection) {
  const reflections = getReflections();
  const index = reflections.findIndex((item) => item.id === reflection.id);
  if (index >= 0) reflections[index] = reflection;
  else reflections.unshift(reflection);
  saveReflections(reflections);
}

function getLaunches() {
  return loadStore(STORAGE_KEYS.launches, []);
}

function saveLaunches(launches) {
  saveStore(STORAGE_KEYS.launches, launches);
}

function markSimLaunch(node, sim) {
  const user = getCurrentUser();
  if (!user || user.role !== "student") return;
  const launches = getLaunches();
  const key = `${user.id}|${node.id}|${sim.url}`;
  const existing = launches.find((item) => item.key === key);
  if (existing) {
    existing.openedAt = new Date().toISOString();
  } else {
    launches.unshift({
      key,
      userId: user.id,
      nodeId: node.id,
      nodeName: node.name,
      simUrl: sim.url,
      simName: sim.name || sim.url,
      openedAt: new Date().toISOString(),
    });
  }
  saveLaunches(launches);
}

function getOpenedSimsForNode(nodeId, userId) {
  return getLaunches().filter((item) => item.nodeId === nodeId && item.userId === userId);
}

function getAIConfig() {
  return loadStore(STORAGE_KEYS.aiConfig, {
    baseUrl: "",
    model: "",
    apiKey: "",
  });
}

function saveAIConfig(config) {
  saveStore(STORAGE_KEYS.aiConfig, config);
}

function setMessage(element, message, tone = "info") {
  if (!element) return;
  element.textContent = message || "";
  element.dataset.tone = tone;
}

function openModal(modal) {
  modal.hidden = false;
}

function closeModal(modal) {
  modal.hidden = true;
}

function switchAuthTab(tab) {
  state.authTab = tab;
  authTabLogin.classList.toggle("is-active", tab === "login");
  authTabRegister.classList.toggle("is-active", tab === "register");
  loginForm.hidden = tab !== "login";
  registerForm.hidden = tab !== "register";
  setMessage(authMessage, "");
}

function updateRegisterRoleUI() {
  const isStudent = registerRole.value === "student";
  document.querySelectorAll(".student-only").forEach((field) => {
    field.hidden = !isStudent;
    field.querySelector("input")?.toggleAttribute("required", isStudent);
  });
}

function renderUserState() {
  const user = getCurrentUser();
  const isLoggedIn = Boolean(user);
  loginBtn.hidden = isLoggedIn;
  registerBtn.hidden = isLoggedIn;
  logoutBtn.hidden = !isLoggedIn;

  if (!user) {
    userStatus.textContent = "当前未登录，可通过登录/注册进入教师端或学生端。默认演示教师账号：teacher / 123456。";
    teacherPanelCard.hidden = true;
    return;
  }

  if (user.role === "teacher") {
    userStatus.textContent = `当前身份：教师 ${user.name}（用户名：${user.username}）。可查看学生心得、使用 AI 自动评分并导出全部实验成绩。`;
  } else {
    userStatus.textContent = `当前身份：学生 ${user.name}（${user.className || "未填写班级"} / ${user.studentId || "未填写学号"}）。请先打开对应实验，再在右侧提交心得。`;
  }
}

function isAccountApproved(user = getCurrentUser()) {
  return Boolean(user && user.approved !== false);
}

function getPendingUsers() {
  return Array.isArray(state.pendingUsers) ? state.pendingUsers : [];
}

function approvedOnlyMessage() {
  return "账号尚未通过教师审核，当前只能浏览知识图谱和资料。审核通过后才能开展虚拟实验、提交心得、使用 AI 答疑或教师端管理功能。";
}

async function refreshServerState() {
  try {
    const payload = await apiFetch("/api/bootstrap");
    state.currentUser = payload.user || null;
    state.reflections = Array.isArray(payload.reflections) ? payload.reflections : [];
    state.launches = Array.isArray(payload.launches) ? payload.launches : [];
    state.pendingUsers = Array.isArray(payload.pendingUsers) ? payload.pendingUsers : [];
    state.aiConfig = payload.aiConfig || { configured: false, baseUrl: "", model: "", canEdit: false };
  } catch (error) {
    clearSession();
    state.currentUser = null;
    state.reflections = [];
    state.launches = [];
    state.pendingUsers = [];
    state.aiConfig = { configured: false, baseUrl: "", model: "", canEdit: false };
  }
}

function renderUserState() {
  const user = getCurrentUser();
  const isLoggedIn = Boolean(user);
  loginBtn.hidden = isLoggedIn;
  registerBtn.hidden = isLoggedIn;
  logoutBtn.hidden = !isLoggedIn;

  if (!user) {
    userStatus.textContent = "当前未登录，可浏览知识图谱和资料。登录并通过教师审核后，可使用实验、心得、AI 与教师端管理功能。默认演示教师账号：teacher / 123456。";
    teacherPanelCard.hidden = true;
    return;
  }

  if (!isAccountApproved(user)) {
    userStatus.textContent = `当前账号：${user.role === "teacher" ? "教师" : "学生"} ${user.name}，状态：待教师审核。审核前只能浏览知识图谱和资料。`;
    teacherPanelCard.hidden = true;
    return;
  }

  if (user.role === "teacher") {
    const pendingCount = getPendingUsers().length;
    userStatus.textContent = `当前身份：教师 ${user.name}（用户名：${user.username}）。教师端可审核注册账号、配置 AI、查看心得、评分并导出成绩。${pendingCount ? `当前有 ${pendingCount} 个账号待审核。` : ""}`;
  } else {
    userStatus.textContent = `当前身份：学生 ${user.name}（${user.className || "未填写班级"} / ${user.studentId || "未填写学号"}）。账号已通过审核，可开展实验并提交心得。`;
  }
}

async function refreshServerState() {
  try {
    const payload = await apiFetch("/api/bootstrap");
    state.currentUser = payload.user || null;
    state.reflections = Array.isArray(payload.reflections) ? payload.reflections : [];
    state.launches = Array.isArray(payload.launches) ? payload.launches : [];
    state.pendingUsers = Array.isArray(payload.pendingUsers) ? payload.pendingUsers : [];
    state.aiConfig = payload.aiConfig || { configured: false, baseUrl: "", model: "", canEdit: false };
  } catch (error) {
    clearSession();
    state.currentUser = null;
    state.reflections = [];
    state.launches = [];
    state.pendingUsers = [];
    state.aiConfig = { configured: false, baseUrl: "", model: "", canEdit: false };
  }
}

function renderAIConfig() {
  const config = getAIConfig();
  const user = getCurrentUser();
  const canEdit = Boolean(user && user.role === "teacher" && isAccountApproved(user) && config.canEdit);
  const canChat = Boolean(user && isAccountApproved(user));

  aiBaseUrlInput.value = config.baseUrl || "";
  aiModelInput.value = config.model || "";
  aiApiKeyInput.value = "";
  aiBaseUrlInput.readOnly = !canEdit;
  aiModelInput.readOnly = !canEdit;
  aiApiKeyInput.readOnly = !canEdit;
  saveAiConfigBtn.hidden = !canEdit;
  sendAiQuestionBtn.disabled = !canChat;
  injectNodePromptBtn.disabled = !canChat;
  aiQuestionInput.disabled = !canChat;
  aiConfigHint.textContent = canEdit
    ? "该设置保存在后端服务中，由教师端统一维护。学生审核通过后可直接使用，无需输入 API Key。"
    : !user
      ? "请先登录。未登录状态只能浏览知识图谱和资料。"
      : !isAccountApproved(user)
        ? "账号尚未通过教师审核，当前只能浏览，暂不能使用 AI 答疑。"
        : config.configured
          ? "当前 AI 已由教师端完成配置，可直接使用。"
          : "当前尚未完成教师端 AI 配置，暂时无法使用在线答疑。";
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
  if (user.role === "teacher") return renderTeacherReflectionSection(node);
  return renderStudentReflectionSection(node, user);
}

function buildPendingUsersSection() {
  const pendingUsers = getPendingUsers();
  return `
    <div class="approval-section">
      <div class="approval-section__head">
        <h3>账号审核</h3>
        <span>${pendingUsers.length ? `待审核 ${pendingUsers.length} 个` : "暂无待审核账号"}</span>
      </div>
      ${
        pendingUsers.length
          ? `<div class="table-scroll">
              <table class="score-table">
                <thead>
                  <tr>
                    <th>角色</th>
                    <th>用户名</th>
                    <th>姓名</th>
                    <th>班级</th>
                    <th>学号</th>
                    <th>注册时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${pendingUsers
                    .map(
                      (item) => `
                        <tr>
                          <td>${escapeHtml(item.role === "teacher" ? "教师" : "学生")}</td>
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

function renderTeacherPanel() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher" || !isAccountApproved(user)) {
    teacherPanelCard.hidden = true;
    teacherPanel.innerHTML = "";
    return;
  }

  teacherPanelCard.hidden = false;
  const reflections = getReflections().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const scored = reflections.filter((item) => item.score?.totalScore);
  const pending = reflections.filter((item) => !item.score?.totalScore);
  const pendingUsers = getPendingUsers();
  const average = scored.length ? (scored.reduce((sum, item) => sum + item.score.totalScore, 0) / scored.length).toFixed(1) : "--";
  const selectedNode = getSelectedNode();
  const selectedText = selectedNode ? `当前聚焦知识点：${selectedNode.name}` : "当前聚焦：全部知识点";

  teacherPanel.innerHTML = `
    ${buildPendingUsersSection()}
    <div class="summary-grid">
      <div class="summary-card"><span>待审核账号</span><strong>${pendingUsers.length}</strong></div>
      <div class="summary-card"><span>心得总数</span><strong>${reflections.length}</strong></div>
      <div class="summary-card"><span>待评分</span><strong>${pending.length}</strong></div>
      <div class="summary-card"><span>平均分</span><strong>${average}</strong></div>
    </div>
    <p class="muted-note">${escapeHtml(selectedText)}。只有审核通过的账号才能使用虚拟实验、AI 答疑、心得提交和教师端评分导出功能。</p>
    ${
      reflections.length
        ? `<div class="table-scroll">
            <table class="score-table">
              <thead>
                <tr>
                  <th>班级</th><th>学号</th><th>姓名</th><th>知识点</th><th>实验</th>
                  <th>字数</th><th>总分</th><th>字数</th><th>贴切</th><th>理解</th>
                </tr>
              </thead>
              <tbody>${buildTeacherTableRows(reflections)}</tbody>
            </table>
          </div>`
        : `<p class="empty-state">还没有学生提交实验心得。</p>`
    }
  `;
}

function openResource(node, kind, index, openMode = "browser") {
  const items = kind === TEXT.sim ? node.sims : node.docs;
  const resource = items[index];
  if (!resource) return;
  if (kind === TEXT.sim && !isAccountApproved()) {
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
  const simUrl = simSelect?.value || "";
  const content = textarea?.value.trim() || "";
  const sim = node.sims.find((item) => item.url === simUrl);
  if (!simUrl || !sim) {
    alert("请先选择已开展的虚拟实验。");
    return;
  }
  if (!content || countTextUnits(content) < 20) {
    alert("心得内容过短，请至少结合实验过程写出较完整的心得。");
    return;
  }
  try {
    await apiFetch("/api/reflections", {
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
    textarea.value = "";
    await refreshServerState();
    renderAll();
    alert("实验心得已提交，教师端现在可以汇总查看并进行评分。");
  } catch (error) {
    alert(error.message || "提交失败。");
  }
}

async function scoreReflectionById(reflectionId) {
  if (!isAccountApproved()) {
    alert(approvedOnlyMessage());
    return;
  }
  try {
    await apiFetch(`/api/reflections/${reflectionId}/score`, { method: "POST" });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function scoreSelectedNodeReflections() {
  const node = getSelectedNode();
  if (!node) {
    alert("请先选中一个知识点。");
    return;
  }
  try {
    await apiFetch("/api/reflections/score-pending", {
      method: "POST",
      body: JSON.stringify({ nodeId: node.id }),
    });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function scoreAllPendingReflections() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") return;
  if (!isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  try {
    const payload = await apiFetch("/api/reflections/score-pending", { method: "POST", body: JSON.stringify({}) });
    await refreshServerState();
    renderAll();
    alert(`已完成 ${payload.updated || 0} 条未评分心得处理。`);
  } catch (error) {
    alert(error.message || "评分失败。");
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
    URL.revokeObjectURL(link.href);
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
  if (!user || user.role !== "teacher") return;
  if (!isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  const firstConfirm = window.confirm("该操作将清除后端已保存的学生账号、实验开展记录、实验心得与评分数据，且无法恢复。是否继续？");
  if (!firstConfirm) return;
  const secondConfirm = window.confirm("请再次确认：这会影响本学期所有学生数据汇总，确定立即清除吗？");
  if (!secondConfirm) return;
  try {
    await apiFetch("/api/students/data", { method: "DELETE" });
    await refreshServerState();
    renderAll();
    alert("学生数据已清除。教师账号、待审核教师账号与 AI 配置已保留。");
  } catch (error) {
    alert(error.message || "清除失败。");
  }
}

async function sendAIQuestion() {
  const user = getCurrentUser();
  if (!user || !isAccountApproved(user)) {
    setMessage(aiMessage, approvedOnlyMessage(), "error");
    return;
  }
  const question = aiQuestionInput.value.trim();
  if (!question) {
    setMessage(aiMessage, "请输入问题后再发送。", "error");
    return;
  }
  const node = getSelectedNode();
  state.aiMessages.push({ role: "user", content: question });
  renderAIChat();
  aiQuestionInput.value = "";
  setMessage(aiMessage, "AI 正在思考，请稍候……");
  try {
    const payload = await apiFetch("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: state.aiMessages,
        nodeContext: node ? { name: node.name, description: node.description || "", objective: node.objective || "" } : null,
      }),
    });
    state.aiMessages.push({ role: "assistant", content: payload.reply });
    renderAIChat();
    setMessage(aiMessage, `已完成回答，当前使用模型：${payload.model}`);
  } catch (error) {
    setMessage(aiMessage, error.message || "AI 回答失败。", "error");
  }
}

async function saveAISettingsFromForm() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher" || !isAccountApproved(user)) {
    setMessage(aiMessage, "只有已审核通过的教师账号可以修改 AI 接口设置。", "error");
    return;
  }
  try {
    const payload = await apiFetch("/api/config/ai", {
      method: "PUT",
      body: JSON.stringify({
        baseUrl: aiBaseUrlInput.value.trim(),
        model: aiModelInput.value.trim(),
        apiKey: aiApiKeyInput.value.trim(),
      }),
    });
    saveAIConfig(payload);
    renderAIConfig();
    setMessage(aiMessage, "教师端 AI 接口设置已保存，审核通过的学生端现在可通过后端统一使用。");
  } catch (error) {
    setMessage(aiMessage, error.message || "保存失败。", "error");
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
    setMessage(authMessage, error.message || "登录失败。", "error");
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const formData = new FormData(registerForm);
  try {
    const payload = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        role: String(formData.get("role") || ""),
        username: String(formData.get("username") || "").trim(),
        password: String(formData.get("password") || "").trim(),
        name: String(formData.get("name") || "").trim(),
        className: String(formData.get("className") || "").trim(),
        studentId: String(formData.get("studentId") || "").trim(),
      }),
    });
    setSession(payload.token);
    registerForm.reset();
    registerRole.value = "teacher";
    updateRegisterRoleUI();
    closeModal(authModal);
    await refreshServerState();
    renderAIConfig();
    renderAll();
    setMessage(authMessage, "");
    alert("注册申请已提交，需教师审核通过后才能使用实验、心得、AI 与管理功能。审核前可浏览知识图谱和资料。");
  } catch (error) {
    setMessage(authMessage, error.message || "注册失败。", "error");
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
  } catch (error) {
    alert(error.message || "审核失败。");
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
  } catch (error) {
    alert(error.message || "删除失败。");
  }
}

function renderAIConfig() {
  const config = getAIConfig();
  const user = getCurrentUser();
  const canEdit = Boolean(user && user.role === "teacher" && isAccountApproved(user) && config.canEdit);
  const canChat = Boolean(user && isAccountApproved(user));

  aiBaseUrlInput.value = config.baseUrl || "";
  aiModelInput.value = config.model || "";
  aiApiKeyInput.value = "";
  aiBaseUrlInput.readOnly = !canEdit;
  aiModelInput.readOnly = !canEdit;
  aiApiKeyInput.readOnly = !canEdit;
  saveAiConfigBtn.hidden = !canEdit;
  sendAiQuestionBtn.disabled = !canChat;
  injectNodePromptBtn.disabled = !canChat;
  aiQuestionInput.disabled = !canChat;

  aiConfigHint.textContent = canEdit
    ? "该设置保存在后端服务中，由教师端统一维护。学生审核通过后可直接使用，无需输入 API Key。"
    : !user
      ? "请先登录。未登录状态只能浏览知识图谱和资料。"
      : !isAccountApproved(user)
        ? "账号尚未通过教师审核，当前只能浏览，暂不能使用 AI 答疑。"
        : config.configured
          ? "当前 AI 已由教师端完成配置，可直接使用。"
          : "当前尚未完成教师端 AI 配置，暂时无法使用在线答疑。";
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
  if (user.role === "teacher") return renderTeacherReflectionSection(node);
  return renderStudentReflectionSection(node, user);
}

function buildPendingUsersSection() {
  const pendingUsers = getPendingUsers();
  return `
    <div class="approval-section">
      <div class="approval-section__head">
        <h3>账号审核</h3>
        <span>${pendingUsers.length ? `待审核 ${pendingUsers.length} 个` : "暂无待审核账号"}</span>
      </div>
      ${
        pendingUsers.length
          ? `<div class="table-scroll">
              <table class="score-table">
                <thead>
                  <tr>
                    <th>角色</th>
                    <th>用户名</th>
                    <th>姓名</th>
                    <th>班级</th>
                    <th>学号</th>
                    <th>注册时间</th>
                    <th>操作</th>
                  </tr>
                </thead>
                <tbody>
                  ${pendingUsers
                    .map(
                      (item) => `
                        <tr>
                          <td>${escapeHtml(item.role === "teacher" ? "教师" : "学生")}</td>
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

function renderTeacherPanel() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher" || !isAccountApproved(user)) {
    teacherPanelCard.hidden = true;
    teacherPanel.innerHTML = "";
    return;
  }

  teacherPanelCard.hidden = false;
  const reflections = getReflections().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const scored = reflections.filter((item) => item.score?.totalScore);
  const pending = reflections.filter((item) => !item.score?.totalScore);
  const pendingUsers = getPendingUsers();
  const average = scored.length ? (scored.reduce((sum, item) => sum + item.score.totalScore, 0) / scored.length).toFixed(1) : "--";
  const selectedNode = getSelectedNode();
  const selectedText = selectedNode ? `当前聚焦知识点：${selectedNode.name}` : "当前聚焦：全部知识点";

  teacherPanel.innerHTML = `
    ${buildPendingUsersSection()}
    <div class="summary-grid">
      <div class="summary-card">
        <span>待审核账号</span>
        <strong>${pendingUsers.length}</strong>
      </div>
      <div class="summary-card">
        <span>心得总数</span>
        <strong>${reflections.length}</strong>
      </div>
      <div class="summary-card">
        <span>待评分</span>
        <strong>${pending.length}</strong>
      </div>
      <div class="summary-card">
        <span>平均分</span>
        <strong>${average}</strong>
      </div>
    </div>
    <p class="muted-note">${escapeHtml(selectedText)}。只有审核通过的账号才能使用虚拟实验、AI 答疑、心得提交和教师端评分导出功能。</p>
    ${
      reflections.length
        ? `<div class="table-scroll">
            <table class="score-table">
              <thead>
                <tr>
                  <th>班级</th>
                  <th>学号</th>
                  <th>姓名</th>
                  <th>知识点</th>
                  <th>实验</th>
                  <th>字数</th>
                  <th>总分</th>
                  <th>字数</th>
                  <th>贴切</th>
                  <th>理解</th>
                </tr>
              </thead>
              <tbody>${buildTeacherTableRows(reflections)}</tbody>
            </table>
          </div>`
        : `<p class="empty-state">还没有学生提交实验心得。</p>`
    }
  `;
}

function openResource(node, kind, index, openMode = "browser") {
  const items = kind === TEXT.sim ? node.sims : node.docs;
  const resource = items[index];
  if (!resource) return;
  if (kind === TEXT.sim && !isAccountApproved()) {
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
    body: JSON.stringify({
      nodeId: node.id,
      nodeName: node.name,
      simUrl: sim.url,
      simName: sim.name || sim.url,
    }),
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
  const simUrl = simSelect?.value || "";
  const content = textarea?.value.trim() || "";
  const sim = node.sims.find((item) => item.url === simUrl);

  if (!simUrl || !sim) {
    alert("请先选择已开展的虚拟实验。");
    return;
  }
  if (!content || countTextUnits(content) < 20) {
    alert("心得内容过短，请至少结合实验过程写出较完整的心得。");
    return;
  }

  try {
    await apiFetch("/api/reflections", {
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
    textarea.value = "";
    await refreshServerState();
    renderAll();
    alert("实验心得已提交，教师端现在可以汇总查看并进行评分。");
  } catch (error) {
    alert(error.message || "提交失败。");
  }
}

async function scoreReflectionById(reflectionId) {
  if (!isAccountApproved()) {
    alert(approvedOnlyMessage());
    return;
  }
  try {
    await apiFetch(`/api/reflections/${reflectionId}/score`, { method: "POST" });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function scoreSelectedNodeReflections() {
  const node = getSelectedNode();
  if (!node) {
    alert("请先选中一个知识点。");
    return;
  }
  try {
    await apiFetch("/api/reflections/score-pending", {
      method: "POST",
      body: JSON.stringify({ nodeId: node.id }),
    });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function scoreAllPendingReflections() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") return;
  if (!isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  try {
    const payload = await apiFetch("/api/reflections/score-pending", {
      method: "POST",
      body: JSON.stringify({}),
    });
    await refreshServerState();
    renderAll();
    alert(`已完成 ${payload.updated || 0} 条未评分心得处理。`);
  } catch (error) {
    alert(error.message || "评分失败。");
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
    URL.revokeObjectURL(link.href);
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
  if (!user || user.role !== "teacher") return;
  if (!isAccountApproved(user)) {
    alert(approvedOnlyMessage());
    return;
  }
  const firstConfirm = window.confirm("该操作将清除后端已保存的学生账号、实验开展记录、实验心得与评分数据，且无法恢复。是否继续？");
  if (!firstConfirm) return;
  const secondConfirm = window.confirm("请再次确认：这会影响本学期所有学生数据汇总，确定立即清除吗？");
  if (!secondConfirm) return;

  try {
    await apiFetch("/api/students/data", { method: "DELETE" });
    await refreshServerState();
    renderAll();
    alert("学生数据已清除。教师账号、待审核教师账号与 AI 配置已保留。");
  } catch (error) {
    alert(error.message || "清除失败。");
  }
}

async function sendAIQuestion() {
  const user = getCurrentUser();
  if (!user || !isAccountApproved(user)) {
    setMessage(aiMessage, approvedOnlyMessage(), "error");
    return;
  }
  const question = aiQuestionInput.value.trim();
  if (!question) {
    setMessage(aiMessage, "请输入问题后再发送。", "error");
    return;
  }

  const node = getSelectedNode();
  state.aiMessages.push({ role: "user", content: question });
  renderAIChat();
  aiQuestionInput.value = "";
  setMessage(aiMessage, "AI 正在思考，请稍候……");

  try {
    const payload = await apiFetch("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: state.aiMessages,
        nodeContext: node
          ? {
              name: node.name,
              description: node.description || "",
              objective: node.objective || "",
            }
          : null,
      }),
    });
    state.aiMessages.push({ role: "assistant", content: payload.reply });
    renderAIChat();
    setMessage(aiMessage, `已完成回答，当前使用模型：${payload.model}`);
  } catch (error) {
    setMessage(aiMessage, error.message || "AI 回答失败。", "error");
  }
}

async function saveAISettingsFromForm() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher" || !isAccountApproved(user)) {
    setMessage(aiMessage, "只有已审核通过的教师账号可以修改 AI 接口设置。", "error");
    return;
  }
  try {
    const payload = await apiFetch("/api/config/ai", {
      method: "PUT",
      body: JSON.stringify({
        baseUrl: aiBaseUrlInput.value.trim(),
        model: aiModelInput.value.trim(),
        apiKey: aiApiKeyInput.value.trim(),
      }),
    });
    saveAIConfig(payload);
    renderAIConfig();
    setMessage(aiMessage, "教师端 AI 接口设置已保存，审核通过的学生端现在可通过后端统一使用。");
  } catch (error) {
    setMessage(aiMessage, error.message || "保存失败。", "error");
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
    setMessage(authMessage, error.message || "登录失败。", "error");
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const formData = new FormData(registerForm);
  try {
    const payload = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        role: String(formData.get("role") || ""),
        username: String(formData.get("username") || "").trim(),
        password: String(formData.get("password") || "").trim(),
        name: String(formData.get("name") || "").trim(),
        className: String(formData.get("className") || "").trim(),
        studentId: String(formData.get("studentId") || "").trim(),
      }),
    });
    setSession(payload.token);
    registerForm.reset();
    registerRole.value = "teacher";
    updateRegisterRoleUI();
    closeModal(authModal);
    await refreshServerState();
    renderAIConfig();
    renderAll();
    setMessage(authMessage, "");
    alert("注册申请已提交，需教师审核通过后才能使用实验、心得、AI 与管理功能。审核前可浏览知识图谱和资料。");
  } catch (error) {
    setMessage(authMessage, error.message || "注册失败。", "error");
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
  } catch (error) {
    alert(error.message || "审核失败。");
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
  } catch (error) {
    alert(error.message || "删除失败。");
  }
}

function renderAIConfig() {
  const config = getAIConfig();
  const user = getCurrentUser();
  const canEdit = Boolean(user && user.role === "teacher" && config.canEdit);
  aiBaseUrlInput.value = config.baseUrl || "";
  aiModelInput.value = config.model || "";
  aiApiKeyInput.value = "";
  aiBaseUrlInput.readOnly = !canEdit;
  aiModelInput.readOnly = !canEdit;
  aiApiKeyInput.readOnly = !canEdit;
  saveAiConfigBtn.hidden = !canEdit;
  aiConfigHint.textContent = canEdit
    ? "该设置保存在后端服务中，由教师端统一维护。建议填写完整 chat/completions 接口地址、模型或接入点名称，以及 API Key。"
    : config.configured
      ? "当前 AI 已由教师端完成配置，学生端可直接使用，无需再次输入接口信息。"
      : "当前尚未完成教师端 AI 配置，学生暂时无法使用在线答疑。";
}

function markSimLaunch(node, sim) {
  const user = getCurrentUser();
  if (!user || user.role !== "student") return;
  apiFetch("/api/launches", {
    method: "POST",
    body: JSON.stringify({
      nodeId: node.id,
      nodeName: node.name,
      simUrl: sim.url,
      simName: sim.name || sim.url,
    }),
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

  const simSelect = document.getElementById("reflectionSimSelect");
  const textarea = document.getElementById("reflectionTextarea");
  const simUrl = simSelect?.value || "";
  const content = textarea?.value.trim() || "";
  const sim = node.sims.find((item) => item.url === simUrl);

  if (!simUrl || !sim) {
    alert("请先选择已开展的虚拟实验。");
    return;
  }
  if (!content || countTextUnits(content) < 20) {
    alert("心得内容过短，请至少结合实验过程写出较完整的心得。");
    return;
  }

  try {
    await apiFetch("/api/reflections", {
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
    textarea.value = "";
    await refreshServerState();
    renderAll();
    alert("实验心得已提交，教师端现在可以汇总查看并进行评分。");
  } catch (error) {
    alert(error.message || "提交失败。");
  }
}

function getReflectionById(reflectionId) {
  return getReflections().find((item) => item.id === reflectionId) || null;
}

async function scoreReflectionById(reflectionId) {
  try {
    await apiFetch(`/api/reflections/${reflectionId}/score`, { method: "POST" });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function scoreSelectedNodeReflections() {
  const node = getSelectedNode();
  if (!node) {
    alert("请先选中一个知识点。");
    return;
  }
  try {
    await apiFetch("/api/reflections/score-pending", {
      method: "POST",
      body: JSON.stringify({ nodeId: node.id }),
    });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function scoreAllPendingReflections() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") return;
  try {
    await apiFetch("/api/reflections/score-pending", {
      method: "POST",
      body: JSON.stringify({}),
    });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function downloadReport(nodeId = "") {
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
    URL.revokeObjectURL(link.href);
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
  if (!user || user.role !== "teacher") return;
  const firstConfirm = window.confirm("该操作将清除后端已保存的学生账号、实验开展记录、实验心得与评分数据，且无法恢复。是否继续？");
  if (!firstConfirm) return;
  const secondConfirm = window.confirm("请再次确认：这会影响本学期所有学生数据汇总，确定立即清除吗？");
  if (!secondConfirm) return;

  try {
    await apiFetch("/api/students/data", { method: "DELETE" });
    await refreshServerState();
    renderAll();
    alert("学生数据已清除。教师账号与 AI 配置已保留。");
  } catch (error) {
    alert(error.message || "清除失败。");
  }
}

async function sendAIQuestion() {
  const question = aiQuestionInput.value.trim();
  if (!question) {
    setMessage(aiMessage, "请输入问题后再发送。", "error");
    return;
  }

  const node = getSelectedNode();
  state.aiMessages.push({ role: "user", content: question });
  renderAIChat();
  aiQuestionInput.value = "";
  setMessage(aiMessage, "AI 正在思考，请稍候……");

  try {
    const payload = await apiFetch("/api/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        messages: state.aiMessages,
        nodeContext: node
          ? {
              name: node.name,
              description: node.description || "",
              objective: node.objective || "",
            }
          : null,
      }),
    });
    state.aiMessages.push({ role: "assistant", content: payload.reply });
    renderAIChat();
    setMessage(aiMessage, `已完成回答，当前使用模型：${payload.model}`);
  } catch (error) {
    setMessage(aiMessage, error.message || "AI 回答失败。", "error");
  }
}

async function saveAISettingsFromForm() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") {
    setMessage(aiMessage, "只有教师端可以修改 AI 接口设置。", "error");
    return;
  }
  try {
    const payload = await apiFetch("/api/config/ai", {
      method: "PUT",
      body: JSON.stringify({
        baseUrl: aiBaseUrlInput.value.trim(),
        model: aiModelInput.value.trim(),
        apiKey: aiApiKeyInput.value.trim(),
      }),
    });
    saveAIConfig(payload);
    renderAIConfig();
    setMessage(aiMessage, "教师端 AI 接口设置已保存，学生端现在可通过后端统一使用。");
  } catch (error) {
    setMessage(aiMessage, error.message || "保存失败。", "error");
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
  } catch (error) {
    setMessage(authMessage, error.message || "登录失败。", "error");
  }
}

async function handleRegister(event) {
  event.preventDefault();
  const formData = new FormData(registerForm);
  try {
    const payload = await apiFetch("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        role: String(formData.get("role") || ""),
        username: String(formData.get("username") || "").trim(),
        password: String(formData.get("password") || "").trim(),
        name: String(formData.get("name") || "").trim(),
        className: String(formData.get("className") || "").trim(),
        studentId: String(formData.get("studentId") || "").trim(),
      }),
    });
    setSession(payload.token);
    registerForm.reset();
    registerRole.value = "teacher";
    updateRegisterRoleUI();
    closeModal(authModal);
    await refreshServerState();
    renderAIConfig();
    renderAll();
    setMessage(authMessage, "");
  } catch (error) {
    setMessage(authMessage, error.message || "注册失败。", "error");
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
  state.aiConfig = { configured: false, baseUrl: "", model: "", canEdit: false };
  renderAIConfig();
  renderAll();
}

async function init() {
  updateRegisterRoleUI();
  restoreAnalyticsCache();
  renderAIChat();
  await refreshServerState();
  renderAIConfig();
  renderAll();
  updateViewportTilt();
  if (!hasBoundEvents) {
    wireEvents();
    hasBoundEvents = true;
    requestAnimationFrame(animateScene);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  setTimeout(init, 0);
}

function spreadOffset(count, index, spread) {
  if (count <= 1) return 0;
  return -spread / 2 + (spread * index) / (count - 1);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getVisibleNodeIds() {
  if (state.mode === "ring") {
    const visible = new Set(graph.topNodes.map((node) => node.id));
    graph.nodes
      .filter((node) => node.level === 2)
      .forEach((node) => visible.add(node.id));
    state.expandedSecond.forEach((secondId) => {
      graph.nodeById.get(secondId)?.children.forEach((childId) => visible.add(childId));
    });
    return visible;
  }
  if (state.mode === "overview") return new Set(graph.nodes.map((node) => node.id));

  const visible = new Set(graph.topNodes.map((node) => node.id));
  state.expandedTop.forEach((topId) => {
    const topNode = graph.nodeById.get(topId);
    if (!topNode) return;
    topNode.children.forEach((childId) => {
      visible.add(childId);
      if (state.expandedSecond.has(childId)) {
        graph.nodeById.get(childId)?.children.forEach((grandChildId) => visible.add(grandChildId));
      }
    });
  });
  return visible;
}

function computeTopPositions(topNodes) {
  const positions = new Map();
  const introNode = topNodes.find((node) => isIntroTopNode(node));
  const otherTopNodes = topNodes.filter((node) => node.id !== introNode?.id);
  const count = otherTopNodes.length || 1;
  const ellipseCenter = introNode ? { x: CANVAS_CENTER.x + 110, y: CANVAS_CENTER.y + 30 } : CANVAS_CENTER;
  const radiusX = introNode ? 500 : 590;
  const radiusY = introNode ? 320 : 400;

  if (introNode) {
    const savedIntro = getSavedNodeLayout(introNode.id);
    const introPoint = clampNodePosition(savedIntro || DEFAULT_INTRO_POSITION, introNode.level, "focus");
    positions.set(introNode.id, {
      x: introPoint.x,
      y: introPoint.y,
      fixed: true,
    });
  }

  otherTopNodes.forEach((node, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / count;
    const saved = getSavedNodeLayout(node.id);
    const point = saved
      ? clampNodePosition(saved, node.level)
      : {
          x: ellipseCenter.x + Math.cos(angle) * radiusX,
          y: ellipseCenter.y + Math.sin(angle) * radiusY,
        };
    positions.set(node.id, {
      x: point.x,
      y: point.y,
      fixed: true,
    });
  });
  return positions;
}

function computeRingLayout(visibleNodes) {
  const positions = new Map();
  const topNodes = visibleNodes
    .filter((node) => node.level === 1)
    .sort((a, b) => (a.branchIndex - b.branchIndex) || a.index - b.index);
  const secondNodes = visibleNodes.filter((node) => node.level === 2);
  const thirdNodes = visibleNodes.filter((node) => node.level === 3);
  const center = getGraphCenter("ring");
  const topRadius = 200;
  const secondRadius = 370;
  const thirdRadius = 500;
  const totalTop = Math.max(1, topNodes.length);

  topNodes.forEach((node, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / totalTop;
    positions.set(node.id, {
      x: center.x + Math.cos(angle) * topRadius,
      y: center.y + Math.sin(angle) * topRadius,
      fixed: true,
      ringAngle: angle,
    });
  });

  topNodes.forEach((topNode, index) => {
    const topAngle = positions.get(topNode.id)?.ringAngle ?? (-Math.PI / 2 + (Math.PI * 2 * index) / totalTop);
    const sector = (Math.PI * 2) / totalTop;
    const secondForTop = secondNodes
      .filter((node) => node.parentId === topNode.id)
      .sort((a, b) => a.index - b.index);
    const secondSpread = Math.min(sector * 0.72, Math.max(0.36, secondForTop.length * 0.18));

    secondForTop.forEach((node, childIndex) => {
      const angle = topAngle + spreadOffset(secondForTop.length, childIndex, secondSpread);
      positions.set(node.id, {
        x: center.x + Math.cos(angle) * secondRadius,
        y: center.y + Math.sin(angle) * secondRadius,
        fixed: true,
        ringAngle: angle,
      });
    });
  });

  secondNodes.forEach((secondNode) => {
    if (!state.expandedSecond.has(secondNode.id)) return;
    const baseAngle = positions.get(secondNode.id)?.ringAngle;
    if (baseAngle === undefined) return;
    const children = thirdNodes
      .filter((node) => node.parentId === secondNode.id)
      .sort((a, b) => a.index - b.index);
    const spread = Math.min(0.46, Math.max(0.2, children.length * 0.1));
    children.forEach((node, childIndex) => {
      const angle = baseAngle + spreadOffset(children.length, childIndex, spread);
      positions.set(node.id, {
        x: center.x + Math.cos(angle) * thirdRadius,
        y: center.y + Math.sin(angle) * thirdRadius,
        fixed: true,
        ringAngle: angle,
      });
    });
  });

  return positions;
}

function computeLayout(visibleNodes) {
  if (state.mode === "ring") return computeRingLayout(visibleNodes);
  const positions = computeTopPositions(graph.topNodes);
  const basePositions = new Map(positions);
  const visibleTopIds = new Set(visibleNodes.filter((node) => node.level === 1).map((node) => node.id));
  const secondNodes = visibleNodes.filter((node) => node.level === 2);
  const thirdNodes = visibleNodes.filter((node) => node.level === 3);
  const layoutBucket = getNodeLayoutBucket();

  graph.topNodes.forEach((topNode) => {
    if (!visibleTopIds.has(topNode.id)) return;
    const topPosition = positions.get(topNode.id);
    const children = secondNodes.filter((node) => node.parentId === topNode.id);
    const inwardAngle = Math.atan2(CANVAS_CENTER.y - topPosition.y, CANVAS_CENTER.x - topPosition.x);
    const spread = Math.min(1.7, Math.max(0.8, children.length * 0.44));
    children.forEach((child, index) => {
      const angle = inwardAngle + spreadOffset(children.length, index, spread);
      const saved = layoutBucket?.[child.id];
      const point = saved
        ? { ...clampNodePosition(saved, child.level), fixed: true }
        : {
            x: topPosition.x + Math.cos(angle) * 220,
            y: topPosition.y + Math.sin(angle) * 220,
            fixed: false,
          };
      positions.set(child.id, point);
      basePositions.set(child.id, { ...point });
    });
  });

  secondNodes.forEach((secondNode) => {
    const secondPosition = positions.get(secondNode.id);
    if (!secondPosition) return;
    const children = thirdNodes.filter((node) => node.parentId === secondNode.id);
    const inwardAngle = Math.atan2(CANVAS_CENTER.y - secondPosition.y, CANVAS_CENTER.x - secondPosition.x);
    const spread = Math.min(1.35, Math.max(0.66, children.length * 0.42));
    children.forEach((child, index) => {
      const angle = inwardAngle + spreadOffset(children.length, index, spread);
      const saved = layoutBucket?.[child.id];
      const point = saved
        ? { ...clampNodePosition(saved, child.level), fixed: true }
        : {
            x: secondPosition.x + Math.cos(angle) * 150,
            y: secondPosition.y + Math.sin(angle) * 150,
            fixed: false,
          };
      positions.set(child.id, point);
      basePositions.set(child.id, { ...point });
    });
  });

  const orderedNodes = visibleNodes.slice();
  const iterations = state.mode === "overview" ? 320 : 200;

  for (let step = 0; step < iterations; step += 1) {
    for (let i = 0; i < orderedNodes.length; i += 1) {
      for (let j = i + 1; j < orderedNodes.length; j += 1) {
        const a = orderedNodes[i];
        const b = orderedNodes[j];
        const posA = positions.get(a.id);
        const posB = positions.get(b.id);
        if (!posA || !posB) continue;

        let dx = posB.x - posA.x;
        let dy = posB.y - posA.y;
        let dist = Math.hypot(dx, dy);
        if (!dist) {
          dx = 1;
          dy = 0;
          dist = 1;
        }

        const minDist = nodeRadius(a.level) + nodeRadius(b.level) + 44;
        if (dist >= minDist) continue;

        const push = (minDist - dist) / 2;
        const offsetX = (dx / dist) * push;
        const offsetY = (dy / dist) * push;

        if (!posA.fixed && !posB.fixed) {
          posA.x -= offsetX;
          posA.y -= offsetY;
          posB.x += offsetX;
          posB.y += offsetY;
        } else if (posA.fixed && !posB.fixed) {
          posB.x += offsetX * 1.2;
          posB.y += offsetY * 1.2;
        } else if (!posA.fixed && posB.fixed) {
          posA.x -= offsetX * 1.2;
          posA.y -= offsetY * 1.2;
        }
      }
    }

    orderedNodes.forEach((node) => {
      const position = positions.get(node.id);
      const base = basePositions.get(node.id);
      if (!position || position.fixed || !base) return;
      position.x += (base.x - position.x) * 0.08;
      position.y += (base.y - position.y) * 0.08;
      const safePoint = clampNodePosition(position, node.level);
      position.x = safePoint.x;
      position.y = safePoint.y;
    });
  }

  return positions;
}

function createRingCenterPath(toPoint) {
  const center = getGraphCenter("ring");
  const dx = toPoint.x - center.x;
  const dy = toPoint.y - center.y;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const start = {
    x: center.x + (dx / distance) * 86,
    y: center.y + (dy / distance) * 86,
  };
  const halfWidth = 53;
  const halfHeight = 53;
  const scale = Math.max(Math.abs(dx) / halfWidth, Math.abs(dy) / halfHeight, 1);
  const end = {
    x: toPoint.x - dx / scale,
    y: toPoint.y - dy / scale,
  };
  const control = {
    x: (start.x + end.x) / 2,
    y: (start.y + end.y) / 2 - 22,
  };
  return `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`;
}

function createSvgElement(name, attrs) {
  const element = document.createElementNS(SVG_NS, name);
  Object.entries(attrs || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null) element.setAttribute(key, String(value));
  });
  return element;
}

function buildMarkers(defs) {
  [
    { id: "arrow-hierarchy", color: "rgba(67,100,148,0.95)" },
    { id: "arrow-prerequisite", color: "rgba(240,166,52,0.98)" },
    { id: "arrow-postrequisite", color: "rgba(56,125,224,0.98)" },
    { id: "arrow-related", color: "rgba(64,182,125,0.98)" },
  ].forEach((marker) => {
    const markerNode = createSvgElement("marker", {
      id: marker.id,
      viewBox: "0 0 10 10",
      refX: 8,
      refY: 5,
      markerWidth: 7,
      markerHeight: 7,
      orient: "auto-start-reverse",
    });
    markerNode.appendChild(
      createSvgElement("path", {
        d: "M 0 0 L 10 5 L 0 10 z",
        fill: marker.color,
      }),
    );
    defs.appendChild(markerNode);
  });
}

function edgeGeometry(edge, positions) {
  const fromNode = graph.nodeById.get(edge.from);
  const toNode = graph.nodeById.get(edge.to);
  const from = positions.get(edge.from);
  const to = positions.get(edge.to);
  if (!fromNode || !toNode || !from || !to) return null;

  let dx = to.x - from.x;
  let dy = to.y - from.y;
  let distance = Math.hypot(dx, dy);
  if (!distance) {
    dx = 1;
    dy = 0;
    distance = 1;
  }

  const start = {
    x: from.x + (dx / distance) * nodeRadius(fromNode.level),
    y: from.y + (dy / distance) * nodeRadius(fromNode.level),
  };
  const end = {
    x: to.x - (dx / distance) * nodeRadius(toNode.level),
    y: to.y - (dy / distance) * nodeRadius(toNode.level),
  };
  const normal = { x: -dy / distance, y: dx / distance };
  const curvature =
    edge.type === "hierarchy"
      ? Math.min(22, distance * 0.05)
      : Math.min(58, Math.max(24, distance * 0.14));
  const sign = edge.type === "related" && edge.from > edge.to ? -1 : 1;
  const control = {
    x: (start.x + end.x) / 2 + normal.x * curvature * sign,
    y: (start.y + end.y) / 2 + normal.y * curvature * sign,
  };
  return {
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
  };
}

function getNodeResourceBadges(node) {
  const hasPpt = asArray(node.docs).some((item) => ["ppt", "pptx"].includes(getFileExtension(item.url)));
  const hasSim = asArray(node.sims).some(hasResourceUrl);
  const hasQuiz = asArray(node.quizzes).some(hasResourceUrl);
  return [
    hasPpt ? { label: "P", title: "PPT课件", className: "resource-badge--ppt" } : null,
    hasSim ? { label: "V", title: "虚拟仿真实验", className: "resource-badge--sim" } : null,
    hasQuiz ? { label: "T", title: "知识点测试", className: "resource-badge--test" } : null,
  ].filter(Boolean);
}

function appendNodeResourceBadges(group, node) {
  const badges = getNodeResourceBadges(node);
  if (!badges.length) return;

  const radius = nodeRadius(node.level);
  const gap = 18;
  const startX = -((badges.length - 1) * gap) / 2;
  badges.forEach((badge, index) => {
    const badgeGroup = createSvgElement("g", {
      class: `resource-badge ${badge.className}`,
      transform: `translate(${startX + index * gap} ${radius + 14})`,
    });
    const title = createSvgElement("title");
    title.textContent = badge.title;
    badgeGroup.appendChild(title);
    badgeGroup.appendChild(createSvgElement("circle", { r: 8 }));
    const text = createSvgElement("text", { y: 3 });
    text.textContent = badge.label;
    badgeGroup.appendChild(text);
    group.appendChild(badgeGroup);
  });
}

function renderGraph() {
  const visibleIds = getVisibleNodeIds();
  const selectionContext = getSelectionContext();
  const hiddenRelationNodeIds = getRelationNodeIdsByHiddenFilters();
  const canvasHeight = getViewHeightForMode();
  selectionContext.forEach((nodeId) => visibleIds.add(nodeId));
  const visibleNodes = graph.nodes.filter((node) => visibleIds.has(node.id));
  const visibleEdges = graph.edges.filter((edge) => {
    if (!(visibleIds.has(edge.from) && visibleIds.has(edge.to) && isEdgeRelationVisible(edge))) return false;
    if (state.mode === "ring") return edge.type === "hierarchy";
    return true;
  });
  const positions = computeLayout(visibleNodes);

  svg.setAttribute("viewBox", `0 0 ${VIEW_WIDTH} ${canvasHeight}`);
  svg.classList.toggle("is-ring", state.mode === "ring");
  svg.innerHTML = "";
  scene.positions = positions;
  scene.nodes = [];
  scene.edges = [];

  const defs = createSvgElement("defs");
  if (state.mode !== "ring") buildMarkers(defs);
  visibleNodes.forEach((node) => createNodeGradient(defs, node));
  if (state.mode === "ring") {
    const centerGradient = createSvgElement("linearGradient", {
      id: "ring-center-gradient",
      x1: "18%",
      y1: "10%",
      x2: "82%",
      y2: "90%",
    });
    [
      { offset: "0%", color: "#7f92ff" },
      { offset: "52%", color: "#4e60ea" },
      { offset: "100%", color: "#2b349f" },
    ].forEach((stop) => {
      centerGradient.appendChild(
        createSvgElement("stop", {
          offset: stop.offset,
          "stop-color": stop.color,
        }),
      );
    });
    defs.appendChild(centerGradient);
  }
  svg.appendChild(defs);

  svg.appendChild(
    createSvgElement("rect", {
      x: 18,
      y: 12,
      width: VIEW_WIDTH - 36,
      height: canvasHeight - 24,
      rx: 28,
      fill: "rgba(255,255,255,0.48)",
      stroke: "rgba(35,90,166,0.08)",
      "stroke-width": 2,
    }),
  );

  const edgeGroup = createSvgElement("g");
  if (state.mode === "ring") {
    graph.topNodes.forEach((node) => {
      if (!visibleIds.has(node.id)) return;
      const position = positions.get(node.id);
      if (!position) return;
      edgeGroup.appendChild(
        createSvgElement("path", {
          d: createRingCenterPath(position),
          class: "edge edge--hierarchy",
          "marker-end": "none",
        }),
      );
    });
  }
  visibleEdges.forEach((edge) => {
    const geometry = edgeGeometry(edge, positions);
    if (!geometry) return;
    const displayState = getEdgeDisplayState(edge, selectionContext);
    const motion = getEdgeFlowMotion(edge);
    const path = createSvgElement("path", {
      d: geometry.path,
      class: `edge edge--${edge.type}${displayState.active ? " is-active" : ""}${displayState.faded ? " is-faded" : ""}`,
    });
    path.style.strokeDasharray = motion.dashArray;
    path.setAttribute("marker-end", "none");
    edgeGroup.appendChild(path);
    const flow = state.mode === "ring" ? null : createEdgeFlowElement(edge, geometry.path, displayState);
    if (flow) edgeGroup.appendChild(flow);
    scene.edges.push({ edge, path, flow });
  });
  svg.appendChild(edgeGroup);

  const nodeGroup = createSvgElement("g");
  if (state.mode === "ring") {
    const ringCenter = getGraphCenter("ring");
    const centerGroup = createSvgElement("g", {
      class: "ring-center-node",
      transform: `translate(${ringCenter.x} ${ringCenter.y})`,
    });
    centerGroup.appendChild(
      createSvgElement("circle", {
        r: 86,
        fill: "url(#ring-center-gradient)",
        stroke: "rgba(69, 88, 214, 0.88)",
        "stroke-width": 5,
      }),
    );
    const centerText = createSvgElement("text", {
      class: "node-text node-text--l1",
      "text-anchor": "middle",
      y: 8,
      fill: "#ffffff",
    });
    centerText.textContent = "高电压技术";
    centerGroup.appendChild(centerText);
    nodeGroup.appendChild(centerGroup);
  }
  visibleNodes.forEach((node) => {
    const position = positions.get(node.id);
    if (!position) return;
    const displayState = getNodeDisplayState(node.id, selectionContext);
    const filterMuted = hiddenRelationNodeIds.has(node.id);

    const group = createSvgElement("g", {
      class: `node-group${state.selectedId === node.id ? " is-selected" : ""}${displayState.related ? " is-related" : ""}${displayState.faded ? " is-faded" : ""}${filterMuted ? " is-filter-muted" : ""}${shouldEnableTeacherGraphLayout() ? " is-draggable" : ""}${state.mode === "ring" ? ` node-group--ring-l${node.level}` : ""}`,
      transform: `translate(${position.x} ${position.y})`,
      "data-id": node.id,
    });

    group.appendChild(
      createSvgElement("ellipse", {
        class: "node-shine",
        cx: node.level === 1 ? -14 : -10,
        cy: node.level === 1 ? -18 : -13,
        rx: node.level === 1 ? 20 : 14,
        ry: node.level === 1 ? 12 : 9,
      }),
    );

    if (state.mode === "ring" && node.level === 1) {
      const size = 106;
      group.appendChild(
        createSvgElement("rect", {
          class: "node-circle",
          x: -size / 2,
          y: -size / 2,
          width: size,
          height: size,
          rx: 16,
          fill: `url(#node-gradient-${node.id})`,
        }),
      );
    } else {
      group.appendChild(
        createSvgElement("circle", {
          class: "node-circle",
          r: nodeRadius(node.level),
          fill: `url(#node-gradient-${node.id})`,
        }),
      );
    }

    const lines = wrapText(
      node.name,
      state.mode === "ring" ? (node.level === 1 ? 7 : node.level === 2 ? 8 : 8) : node.level === 1 ? 8 : node.level === 2 ? 8 : 7,
    );
    lines.forEach((line, index) => {
      const text = createSvgElement("text", {
        class: `node-text ${textClass(node.level)}${state.mode === "ring" ? ` node-text--ring-l${node.level}` : ""}`,
        y:
          (index - (lines.length - 1) / 2) *
          (state.mode === "ring"
            ? node.level === 1
              ? 20
              : node.level === 2
                ? 18
                : 16
            : node.level === 1
              ? 26
              : node.level === 2
                ? 22
                : 18),
      });
      text.textContent = line;
      group.appendChild(text);
    });

    appendNodeResourceBadges(group, node);

    if ((state.mode === "focus" || state.mode === "ring") && node.children.length) {
      const expanded = node.level === 1 ? state.expandedTop.has(node.id) : state.expandedSecond.has(node.id);
      group.appendChild(
        createSvgElement("circle", {
          class: "expand-badge",
          cx: nodeRadius(node.level) - 6,
          cy: -nodeRadius(node.level) + 6,
          r: 12,
        }),
      );
      const badgeText = createSvgElement("text", {
        class: "expand-text",
        x: nodeRadius(node.level) - 6,
        y: -nodeRadius(node.level) + 6,
      });
      badgeText.textContent = expanded ? "-" : "+";
      group.appendChild(badgeText);
    }

    group.addEventListener("click", () => onNodeClick(node.id));
    nodeGroup.appendChild(group);
    scene.nodes.push({ node, group, basePosition: position });
    attachNodeDragHandlers(group, node, position);
  });
  svg.appendChild(nodeGroup);
  updateDynamicScene();
}

function getAnimatedPosition(node, basePosition) {
  if (state.draggingNodeId === node.id) {
    return {
      x: basePosition.x,
      y: basePosition.y,
      scale: 1.02,
    };
  }
  const phase = node.index * 0.82 + node.branchIndex * 0.63 + node.level * 0.4;
  const depth = node.level === 1 ? 1 : node.level === 2 ? 0.68 : 0.42;
  const bobX = Math.sin(state.animationTime / 880 + phase) * (node.level === 1 ? 6 : 4);
  const bobY = Math.cos(state.animationTime / 1020 + phase) * (node.level === 1 ? 10 : node.level === 2 ? 7 : 5);
  const parallaxX = state.tilt.x * depth * 22;
  const parallaxY = state.tilt.y * depth * 18;
  const scale = 1 + depth * 0.018 + Math.sin(state.animationTime / 1180 + phase) * 0.02;
  return {
    x: basePosition.x + bobX + parallaxX,
    y: basePosition.y + bobY + parallaxY,
    scale,
  };
}

function clientPointToSvg(event) {
  if (!svg?.createSVGPoint) return null;
  const point = svg.createSVGPoint();
  point.x = event.clientX;
  point.y = event.clientY;
  const matrix = svg.getScreenCTM();
  return matrix ? point.matrixTransform(matrix.inverse()) : null;
}

function attachNodeDragHandlers(group, node, position) {
  if (!group || !node || !position || !shouldEnableTeacherGraphLayout()) return;

  let pointerActive = false;
  let dragReady = false;
  let moved = false;
  let pointerId = null;
  let armTimer = null;
  let startClientX = 0;
  let startClientY = 0;

  const clearArmTimer = () => {
    if (!armTimer) return;
    window.clearTimeout(armTimer);
    armTimer = null;
  };

  const finishDrag = () => {
    if (!pointerActive && !dragReady) return;
    clearArmTimer();
    pointerActive = false;
    const hadDrag = dragReady;
    dragReady = false;
    state.draggingNodeId = null;
    group.classList.remove("is-dragging");
    if (pointerId !== null) {
      try {
        group.releasePointerCapture(pointerId);
      } catch {}
    }
    const finalPoint = clampNodePosition(position, node.level);
    position.x = finalPoint.x;
    position.y = finalPoint.y;
    updateDynamicScene();
    if (hadDrag && moved) {
      persistNodeLayout(state.mode, node.id, finalPoint);
      window.setTimeout(() => {
        group.dataset.skipClick = "";
      }, 220);
    }
    pointerId = null;
  };

  group.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointerActive = true;
    dragReady = false;
    moved = false;
    pointerId = event.pointerId;
    startClientX = event.clientX;
    startClientY = event.clientY;
    group.dataset.skipClick = "0";
    try {
      group.setPointerCapture(pointerId);
    } catch {}
    clearArmTimer();
    armTimer = window.setTimeout(() => {
      if (!pointerActive) return;
      dragReady = true;
      state.draggingNodeId = node.id;
      group.dataset.skipClick = "1";
      group.classList.add("is-dragging");
    }, 900);
  });

  group.addEventListener("pointermove", (event) => {
    if (!pointerActive || event.pointerId !== pointerId) return;
    if (!dragReady) {
      const movedDistance = Math.hypot(event.clientX - startClientX, event.clientY - startClientY);
      if (movedDistance > 8) clearArmTimer();
      return;
    }
    const point = clientPointToSvg(event);
    if (!point) return;
    const nextPoint = clampNodePosition(point, node.level);
    position.x = nextPoint.x;
    position.y = nextPoint.y;
    position.fixed = true;
    moved = true;
    group.dataset.skipClick = "1";
    updateDynamicScene();
    event.preventDefault();
  });

  group.addEventListener("pointerup", finishDrag);
  group.addEventListener("pointercancel", finishDrag);
  group.addEventListener("lostpointercapture", finishDrag);

  group.addEventListener(
    "click",
    (event) => {
      if (group.dataset.skipClick === "1") {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
      group.dataset.skipClick = "";
    },
    true,
  );
}

function updateDynamicScene() {
  if (!scene.nodes.length) return;
  const animatedPositions = new Map();

  scene.nodes.forEach(({ node, group, basePosition }) => {
    const animated = getAnimatedPosition(node, basePosition);
    animatedPositions.set(node.id, animated);
    group.setAttribute("transform", `translate(${animated.x} ${animated.y}) scale(${animated.scale})`);
  });

  scene.edges.forEach(({ edge, path, flow }) => {
    const geometry = edgeGeometry(edge, animatedPositions);
    if (!geometry) return;
    const motion = getEdgeFlowMotion(edge);
    path.setAttribute("d", geometry.path);
    path.style.strokeDasharray = motion.dashArray;
    const dashPhase = Number(flow?.dataset.phase || 0);
    const dashOffset = (state.animationTime * motion.dashSpeed + dashPhase * motion.dashCycle) % motion.dashCycle;
    path.style.strokeDashoffset = `${-dashOffset}`;
    if (flow) {
      flow.dataset.path = geometry.path;
      Array.from(flow.children).forEach((head) => {
        const motion = head.querySelector("animateMotion");
        if (motion) motion.setAttribute("path", geometry.path);
      });
    }
  });
}

function resourceSection(title, items, typeLabel, node) {
  if (!items.length) {
    return `
      <div class="detail-block">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(TEXT.noResource)}</p>
      </div>
    `;
  }

  return `
    <div class="detail-block">
      <h3>${escapeHtml(title)}</h3>
      <div class="resource-list">
        ${items
          .map(
            (item, index) => {
              const extension = getFileExtension(item.url);
              const isOfficeDoc = ["ppt", "pptx", "doc", "docx", "xls", "xlsx"].includes(extension);
              if (typeLabel === TEXT.doc && isOfficeDoc) {
                return `
                  <div class="resource-link resource-link--doc">
                    <span class="resource-link__meta">
                      <strong>${escapeHtml(item.name || item.url || typeLabel)}</strong>
                      <span>可选择浏览器打开，或调用本机 Office 软件打开</span>
                    </span>
                    <div class="resource-link__actions">
                      <button class="mini-btn" type="button" data-action="open-resource" data-open-mode="browser" data-node-id="${escapeHtml(node.id)}" data-resource-index="${index}" data-resource-kind="${escapeHtml(typeLabel)}">浏览器打开</button>
                      <button class="mini-btn" type="button" data-action="open-resource" data-open-mode="office" data-node-id="${escapeHtml(node.id)}" data-resource-index="${index}" data-resource-kind="${escapeHtml(typeLabel)}">Office打开</button>
                    </div>
                  </div>
                `;
              }

              return `
                <button
                  class="resource-link"
                  type="button"
                  data-action="open-resource"
                  data-open-mode="browser"
                  data-node-id="${escapeHtml(node.id)}"
                  data-resource-index="${index}"
                  data-resource-kind="${escapeHtml(typeLabel)}"
                >
                  <span class="resource-link__meta">
                    <strong>${escapeHtml(item.name || item.url || typeLabel)}</strong>
                    <span>${escapeHtml(typeLabel === TEXT.sim ? "点击后将在新窗口打开实验页面" : "点击后打开文档资源")}</span>
                  </span>
                  <small>${escapeHtml(typeLabel)}</small>
                </button>
              `;
            },
          )
          .join("")}
      </div>
    </div>
  `;
}

function getSelectedNode() {
  return state.selectedId ? graph.nodeById.get(state.selectedId) : null;
}

function getSelectedNodePath(node) {
  if (!node) return [];
  return [node.topName, node.parentName && node.parentName !== node.topName ? node.parentName : "", node.name].filter(Boolean);
}

function getNodeReflections(nodeId) {
  return getReflections()
    .filter((item) => item.nodeId === nodeId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function formatDate(value) {
  if (!value) return "";
  try {
    return new Date(value).toLocaleString("zh-CN", { hour12: false });
  } catch {
    return value;
  }
}

function countTextUnits(text) {
  const source = String(text ?? "").trim();
  const cjk = (source.match(/[\u4E00-\u9FFF]/g) || []).length;
  const words = (source.replace(/[\u4E00-\u9FFF]/g, " ").match(/[A-Za-z0-9_]+/g) || []).length;
  return cjk + words;
}

function extractKeywords(...parts) {
  const pool = parts
    .join(" ")
    .replace(/[，。；：、“”‘’（）()【】《》,.;:!?/\\|\r\n\t]/g, " ")
    .split(/\s+/)
    .map((item) => item.trim())
    .filter((item) => item.length >= 2 && item.length <= 18);
  return [...new Set(pool)].slice(0, 20);
}

function heuristicScore(reflection, node) {
  const text = String(reflection.content ?? "");
  const wordCount = countTextUnits(text);
  const keywords = extractKeywords(node?.name || reflection.nodeName, node?.description || reflection.nodeDescription, reflection.simName);
  const matchedKeywords = keywords.filter((keyword) => text.includes(keyword));
  const coreTerms = ["实验", "过程", "现象", "原因", "理解", "知识点", "结论", "影响", "分析", "观察"];
  const coreMatches = coreTerms.filter((keyword) => text.includes(keyword));

  let lengthScore = 8;
  if (wordCount >= 80) lengthScore = 18;
  if (wordCount >= 140) lengthScore = 25;
  if (wordCount >= 220) lengthScore = 30;

  const relevanceRatio = keywords.length ? matchedKeywords.length / keywords.length : 0.35;
  const relevanceScore = Math.round(Math.min(35, 10 + relevanceRatio * 25));
  const understandingScore = Math.round(Math.min(35, 8 + coreMatches.length * 4 + Math.min(12, matchedKeywords.length * 2)));
  const totalScore = Math.min(100, lengthScore + relevanceScore + understandingScore);

  return {
    totalScore,
    lengthScore,
    relevanceScore,
    understandingScore,
    feedback: `基于本地规则评分：字数 ${wordCount}；匹配到关键词 ${matchedKeywords.length} 个；体现理解相关表达 ${coreMatches.length} 处。`,
    source: "heuristic",
    wordCount,
  };
}

function extractJsonObject(text) {
  const source = String(text ?? "").trim();
  const match = source.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

function normalizeAIEndpoint(baseUrl) {
  let url = String(baseUrl ?? "").trim();
  if (!url) return url;
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url.replace(/^\/+/, "")}`;
  }
  if (!/\/chat\/completions$/i.test(url)) {
    url = `${url.replace(/\/+$/, "")}/chat/completions`;
  }
  return url;
}

async function callAI(messages, options = {}) {
  const config = getAIConfig();
  if (!config.baseUrl || !config.model || !config.apiKey) {
    throw new Error("请先在 AI 助教窗口中配置接口地址、模型名称和 API Key。");
  }

  const endpoint = normalizeAIEndpoint(config.baseUrl);
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: options.temperature ?? 0.2,
      }),
    });
  } catch (error) {
    throw new Error(
      "AI 接口请求未成功发出。常见原因包括：接口地址不是完整的 chat/completions 地址、浏览器跨域限制、API Key 无效，或当前本地 file 页面被服务商拒绝访问。",
    );
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`AI 接口调用失败（${response.status}）。${detail.slice(0, 220)}`);
  }

  const data = await response.json();
  const content =
    data?.choices?.[0]?.message?.content ||
    data?.output_text ||
    data?.content?.[0]?.text ||
    "";

  if (!content) {
    throw new Error("AI 接口返回内容为空。");
  }

  return { content, model: config.model };
}

async function scoreReflection(reflection, { forceAI = false } = {}) {
  const node = graph.nodeById.get(reflection.nodeId) || null;
  const heuristic = heuristicScore(reflection, node);
  const config = getAIConfig();
  const canUseAI = Boolean(config.baseUrl && config.model && config.apiKey);

  if (!canUseAI && !forceAI) return heuristic;
  if (!canUseAI && forceAI) throw new Error("尚未配置 AI 评分接口。");

  const prompt = `
请你作为《高电压技术》课程教师，对学生虚拟仿真实验心得进行评分。

评分维度：
1. 字数与完整度，0-30 分
2. 与对应实验和知识点的贴切程度，0-35 分
3. 对知识点理解程度，0-35 分

请严格返回 JSON，不要输出 JSON 之外的文字，格式如下：
{
  "lengthScore": 0,
  "relevanceScore": 0,
  "understandingScore": 0,
  "totalScore": 0,
  "feedback": "不超过120字的评语"
}

知识点：${reflection.nodeName}
实验名称：${reflection.simName}
知识点说明：${node?.description || reflection.nodeDescription || ""}
教学目标：${node?.objective || ""}
学生心得：
${reflection.content}
`;

  const result = await callAI(
    [
      {
        role: "system",
        content: "你是一名严谨的高电压技术课程教师，擅长对实验心得进行结构化评分。",
      },
      { role: "user", content: prompt },
    ],
    { temperature: 0.1 },
  );

  const parsed = extractJsonObject(result.content);
  if (!parsed) throw new Error("AI 评分结果不是有效 JSON。");

  return {
    totalScore: clamp(Number(parsed.totalScore) || heuristic.totalScore, 0, 100),
    lengthScore: clamp(Number(parsed.lengthScore) || heuristic.lengthScore, 0, 30),
    relevanceScore: clamp(Number(parsed.relevanceScore) || heuristic.relevanceScore, 0, 35),
    understandingScore: clamp(Number(parsed.understandingScore) || heuristic.understandingScore, 0, 35),
    feedback: String(parsed.feedback || "").trim() || "AI 已完成评分。",
    source: `ai:${result.model}`,
    wordCount: heuristic.wordCount,
  };
}

function renderStudentReflectionSection(node, user) {
  const openedSims = getOpenedSimsForNode(node.id, user.id);
  const openedSimUrls = new Set(openedSims.map((item) => item.simUrl));
  const availableSims = node.sims.filter((sim) => openedSimUrls.has(sim.url));
  const personalReflections = getNodeReflections(node.id).filter((item) => item.userId === user.id);

  return `
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
      ${
        availableSims.length
          ? `<p class="muted-note">已检测到您已打开 ${availableSims.length} 个对应实验，可选择其中一个提交心得。</p>`
          : `<p class="muted-note">请先点击上方“虚拟仿真实验”资源打开实验，完成后即可在此提交心得。</p>`
      }
      <div class="reflection-form">
        <label class="field">
          <span>对应实验</span>
          <select id="reflectionSimSelect" ${availableSims.length ? "" : "disabled"}>
            ${
              availableSims.length
                ? availableSims
                    .map((sim) => `<option value="${escapeHtml(sim.url)}">${escapeHtml(sim.name || sim.url)}</option>`)
                    .join("")
                : `<option value="">暂无已开展实验</option>`
            }
          </select>
        </label>
        <label class="field">
          <span>实验心得</span>
          <textarea id="reflectionTextarea" rows="6" placeholder="建议围绕实验过程、观察现象、原因分析、知识点理解和改进想法撰写"></textarea>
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
                        <span class="score-pill">${escapeHtml(item.score?.totalScore ? `已评分 ${item.score.totalScore} 分` : "待评分")}</span>
                      </div>
                      <div class="reflection-item__meta">提交时间：${escapeHtml(formatDate(item.createdAt))}</div>
                      <p>${escapeHtml(item.content)}</p>
                      ${
                        item.score
                          ? `<div class="score-breakdown">
                              <span>字数/完整度：${escapeHtml(item.score.lengthScore)}</span>
                              <span>贴切程度：${escapeHtml(item.score.relevanceScore)}</span>
                              <span>理解程度：${escapeHtml(item.score.understandingScore)}</span>
                              <span>评语：${escapeHtml(item.score.feedback || "")}</span>
                            </div>`
                          : ""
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
  const average = scored.length
    ? (scored.reduce((sum, item) => sum + item.score.totalScore, 0) / scored.length).toFixed(1)
    : "--";

  return `
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
      <div class="summary-grid">
        <div class="summary-card">
          <span>提交人数</span>
          <strong>${reflections.length}</strong>
        </div>
        <div class="summary-card">
          <span>已评分</span>
          <strong>${scored.length}</strong>
        </div>
        <div class="summary-card">
          <span>平均分</span>
          <strong>${average}</strong>
        </div>
      </div>
      <div class="row-actions">
        <button class="ghost-btn" type="button" data-action="score-selected-node">AI评分当前知识点</button>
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
                          <div class="teacher-record__meta">学号：${escapeHtml(item.studentId || "未填写")} ｜ 实验：${escapeHtml(item.simName)} ｜ 提交：${escapeHtml(formatDate(item.createdAt))}</div>
                        </div>
                        <div class="teacher-record__actions">
                          <span class="score-pill">${escapeHtml(item.score?.totalScore ? `${item.score.totalScore} 分` : "待评分")}</span>
                          <button class="ghost-btn" type="button" data-action="score-reflection" data-reflection-id="${escapeHtml(item.id)}">AI评分</button>
                        </div>
                      </div>
                      <p>${escapeHtml(item.content)}</p>
                      ${
                        item.score
                          ? `<div class="score-breakdown">
                              <span>字数/完整度：${escapeHtml(item.score.lengthScore)}</span>
                              <span>贴切程度：${escapeHtml(item.score.relevanceScore)}</span>
                              <span>理解程度：${escapeHtml(item.score.understandingScore)}</span>
                              <span>评语：${escapeHtml(item.score.feedback || "")}</span>
                            </div>`
                          : ""
                      }
                    </article>
                  `,
                )
                .join("")
            : `<p class="empty-state">当前知识点还没有学生提交实验心得。</p>`
        }
      </div>
    </div>
  `;
}

function renderGuestReflectionSection(node) {
  return `
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
      ${
        node.sims.length
          ? `<p class="empty-state">请先登录。学生登录后可在完成实验后提交心得，教师登录后可查看汇总、自动评分并导出成绩。</p>`
          : `<p class="empty-state">该知识点暂无虚拟仿真实验与心得提交入口。</p>`
      }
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
  if (user.role === "teacher") return renderTeacherReflectionSection(node);
  return renderStudentReflectionSection(node, user);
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

    <div class="detail-block">
      <h3>${escapeHtml(TEXT.desc)}</h3>
      <p>${escapeHtml(node.description || TEXT.noDesc)}</p>
    </div>

    ${resourceSection(TEXT.docsTitle, node.docs, TEXT.doc, node)}
    ${resourceSection(TEXT.simsTitle, node.sims, TEXT.sim, node)}
    ${renderReflectionSection(node)}
  `;
}

function buildTeacherTableRows(reflections) {
  return reflections
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.className || "")}</td>
          <td>${escapeHtml(item.studentId || "")}</td>
          <td>${escapeHtml(item.studentName)}</td>
          <td>${escapeHtml(item.nodeName)}</td>
          <td>${escapeHtml(item.simName)}</td>
          <td>${escapeHtml(String(item.score?.wordCount || countTextUnits(item.content)))}</td>
          <td>${escapeHtml(item.score?.totalScore ?? "")}</td>
          <td>${escapeHtml(item.score?.lengthScore ?? "")}</td>
          <td>${escapeHtml(item.score?.relevanceScore ?? "")}</td>
          <td>${escapeHtml(item.score?.understandingScore ?? "")}</td>
        </tr>
      `,
    )
    .join("");
}

function renderTeacherPanel() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") {
    teacherPanelCard.hidden = true;
    teacherPanel.innerHTML = "";
    return;
  }

  teacherPanelCard.hidden = false;
  const reflections = getReflections().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const scored = reflections.filter((item) => item.score?.totalScore);
  const pending = reflections.filter((item) => !item.score?.totalScore);
  const average = scored.length
    ? (scored.reduce((sum, item) => sum + item.score.totalScore, 0) / scored.length).toFixed(1)
    : "--";
  const selectedNode = getSelectedNode();
  const selectedText = selectedNode ? `当前聚焦知识点：${selectedNode.name}` : "当前聚焦：全部知识点";

  teacherPanel.innerHTML = `
    <div class="summary-grid">
      <div class="summary-card">
        <span>心得总数</span>
        <strong>${reflections.length}</strong>
      </div>
      <div class="summary-card">
        <span>待评分</span>
        <strong>${pending.length}</strong>
      </div>
      <div class="summary-card">
        <span>平均分</span>
        <strong>${average}</strong>
      </div>
    </div>
    <p class="muted-note">${escapeHtml(selectedText)}。AI 接口配置完成后，可对未评分心得一键评分，并导出全部实验得分 CSV。</p>
    ${
      reflections.length
        ? `<div class="table-scroll">
            <table class="score-table">
              <thead>
                <tr>
                  <th>班级</th>
                  <th>学号</th>
                  <th>姓名</th>
                  <th>知识点</th>
                  <th>实验</th>
                  <th>字数</th>
                  <th>总分</th>
                  <th>字数</th>
                  <th>贴切</th>
                  <th>理解</th>
                </tr>
              </thead>
              <tbody>${buildTeacherTableRows(reflections)}</tbody>
            </table>
          </div>`
        : `<p class="empty-state">还没有学生提交实验心得。</p>`
    }
  `;
}

function renderAIConfig() {
  const config = getAIConfig();
  const user = getCurrentUser();
  const canEdit = Boolean(user && user.role === "teacher");
  aiBaseUrlInput.value = config.baseUrl || "";
  aiModelInput.value = config.model || "";
  aiApiKeyInput.value = config.apiKey || "";
  aiBaseUrlInput.readOnly = !canEdit;
  aiModelInput.readOnly = !canEdit;
  aiApiKeyInput.readOnly = !canEdit;
  saveAiConfigBtn.hidden = !canEdit;
  aiConfigHint.textContent = canEdit
    ? "该设置由教师端统一维护并保存在当前浏览器本地，用于 AI 答疑和教师端自动评分。豆包常见格式为完整接口地址 + 模型/接入点名称 + API Key。"
    : "当前为学生端或未登录状态，AI 配置由教师端统一维护。若无法答疑，请先由教师端完成接口设置。";
}

function normalizeAIText(value) {
  const replacements = {
    "Î±": "α",
    "Î²": "β",
    "Î³": "γ",
    "Î´": "δ",
    "Îµ": "ε",
    "Î»": "λ",
    "Î¼": "μ",
    "Ï€": "π",
    "Ïƒ": "σ",
    "Ï‰": "ω",
    "Î©": "Ω",
    "â‰¤": "≤",
    "â‰¥": "≥",
    "â‰ˆ": "≈",
    "â‰ ": "≠",
    "Ã—": "×",
    "Â·": "·",
    "Âµ": "μ",
    "Â°": "°",
  };
  return String(value ?? "").replace(/Î±|Î²|Î³|Î´|Îµ|Î»|Î¼|Ï€|Ïƒ|Ï‰|Î©|â‰¤|â‰¥|â‰ˆ|â‰ |Ã—|Â·|Âµ|Â°/g, (match) => replacements[match] || match);
}

function decodeHtmlEntities(value) {
  const text = String(value ?? "");
  if (!/[&][A-Za-z#0-9]+;/.test(text)) return text;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
}

function sanitizeAIOutput(value) {
  let text = decodeHtmlEntities(normalizeAIText(value));
  text = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<reasoning>[\s\S]*?<\/reasoning>/gi, "")
    .replace(/^(\*+\s*)?Refining for .*$/gim, "")
    .replace(/^(\*+\s*)?Condensing to .*$/gim, "")
    .replace(/^\d+\.\s+\*\*(Usage Pattern|Knowledge Focus|Confusion Types|Teaching Suggestion|General Advice).*$/gim, "")
    .replace(/^\d+\.\s+\*\*高频用户分析.*$/gim, "$&")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

function renderFormulaHtml(formula) {
  const commands = {
    alpha: "α",
    beta: "β",
    gamma: "γ",
    delta: "δ",
    epsilon: "ε",
    lambda: "λ",
    mu: "μ",
    pi: "π",
    sigma: "σ",
    omega: "ω",
    Omega: "Ω",
    times: "×",
    cdot: "·",
    le: "≤",
    ge: "≥",
    neq: "≠",
    approx: "≈",
    infty: "∞",
    degree: "°",
    propto: "∝",
    partial: "∂",
    nabla: "∇",
    to: "→",
    rightarrow: "→",
    leftarrow: "←",
    pm: "±",
    mp: "∓",
    sum: "Σ",
    prod: "Π",
    int: "∫",
  };
  let html = escapeHtml(sanitizeAIOutput(formula || "")).replace(/&nbsp;/g, " ");

  for (let loop = 0; loop < 6; loop += 1) {
    const next = html
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, top, bottom) => `<span class="math-frac"><span>${renderFormulaHtml(top).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span><span>${renderFormulaHtml(bottom).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span></span>`)
      .replace(/\\sqrt\{([^{}]+)\}/g, (_, inner) => `<span class="math-sqrt">√<span>${renderFormulaHtml(inner).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span></span>`)
      .replace(/\\(?:boldsymbol|mathbf|mathrm|operatorname|text)\{([^{}]+)\}/g, (_, inner) => `<span class="math-strong">${renderFormulaHtml(inner).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span>`)
      .replace(/\\left/g, "")
      .replace(/\\right/g, "")
      .replace(/\\,/g, " ")
      .replace(/\\!/g, "")
      .replace(/\\cdot/g, "·")
      .replace(/\\times/g, "×")
      .replace(/\\propto/g, "∝")
      .replace(/\\exp\b/g, "exp")
      .replace(/\\ln\b/g, "ln")
      .replace(/\\log\b/g, "log")
      .replace(/\\sin\b/g, "sin")
      .replace(/\\cos\b/g, "cos")
      .replace(/\\tan\b/g, "tan")
      .replace(/\\([A-Za-z]+)/g, (match, name) => commands[name] || name);
    if (next === html) break;
    html = next;
  }

  html = html
    .replace(/\{([^{}]+)\}/g, "$1")
    .replace(/_\{([^{}]+)\}/g, "<sub>$1</sub>")
    .replace(/\^\{([^{}]+)\}/g, "<sup>$1</sup>")
    .replace(/_([A-Za-z0-9+\-α-ωΑ-Ω]+)/g, "<sub>$1</sub>")
    .replace(/\^([A-Za-z0-9+\-α-ωΑ-Ω]+)/g, "<sup>$1</sup>")
    .replace(/\s+/g, " ")
    .trim();
  return `<span class="math-formula">${html}</span>`;
}

function renderChatContent(value) {
  let html = escapeHtml(sanitizeAIOutput(value));
  html = html
    .replace(/^###\s?(.*)$/gm, '<div class="chat-heading">$1</div>')
    .replace(/^######\s?(.*)$/gm, '<div class="chat-heading">$1</div>')
    .replace(/^#####\s?(.*)$/gm, '<div class="chat-heading">$1</div>')
    .replace(/^####\s?(.*)$/gm, '<div class="chat-heading">$1</div>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/^\s*---\s*$/gm, '<div class="chat-divider"></div>')
    .replace(/^- (.*)$/gm, "• $1")
    .replace(/```([\s\S]*?)```/g, '<pre class="chat-code">$1</pre>')
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, formula) => renderFormulaHtml(formula))
    .replace(/\$\$([\s\S]*?)\$\$/g, (_, formula) => renderFormulaHtml(formula))
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, formula) => renderFormulaHtml(formula))
    .replace(/\$([^$\n]{1,220})\$/g, (_, formula) => renderFormulaHtml(formula));
  return html.replace(/\n/g, "<br>");
}

function renderReasoningBlock(reasoning, isOpen = false) {
  const text = String(reasoning || "").trim();
  if (!text) {
    return isOpen ? '<div class="ai-thinking-indicator">AI 正在生成中…</div>' : "";
  }
  return `
    <details class="ai-reasoning"${isOpen ? " open" : ""}>
      <summary>${isOpen ? "生成中内容（完成后自动收起）" : "生成过程（已收起，可展开查看）"}</summary>
      <div class="ai-reasoning__body">${renderChatContent(text)}</div>
    </details>
  `;
}

function renderAIChat() {
  if (!state.aiMessages.length) {
    const modeText =
      state.aiChatMode === "fast"
        ? "当前为极速模式，我会优先快速给出核心结论。"
        : "当前为标准模式，我会尽量保留更多上下文并给出更完整的解释。";
    aiChatLog.innerHTML = `<div class="chat-bubble chat-bubble--assistant">您好，我是《高电压技术》课程 AI 助教。这里是新的空白对话，您可以围绕当前知识点、实验过程、理论理解或作业疑问向我提问。${modeText}</div>`;
    return;
  }

  aiChatLog.innerHTML = state.aiMessages
    .map(
      (item) => `
        <div class="chat-bubble chat-bubble--${escapeHtml(item.role === "assistant" ? "assistant" : "user")}">
          ${item.role === "assistant" ? renderReasoningBlock(item.preview || item.reasoning, Boolean(item.streaming)) : ""}
          ${item.role === "assistant" && item.streaming ? "" : renderChatContent(item.content)}
        </div>
      `,
    )
    .join("");
  aiChatLog.scrollTop = aiChatLog.scrollHeight;
}

function resetFocusMode() {
  state.mode = "focus";
  state.expandedTop.clear();
  state.expandedSecond.clear();
  state.selectedId = null;
  focusModeBtn.classList.add("is-active");
  overviewModeBtn.classList.remove("is-active");
  if (ringModeBtn) ringModeBtn.classList.remove("is-active");
}

function onNodeClick(nodeId) {
  const node = graph.nodeById.get(nodeId);
  if (!node) return;
  state.selectedId = nodeId;

  if (state.mode === "focus") {
    if (node.level === 1) {
      state.expandedTop.clear();
      state.expandedSecond.clear();
      state.expandedTop.add(nodeId);
      node.children.forEach((childId) => state.expandedSecond.add(childId));
    } else if (node.level === 2) {
      state.expandedTop.clear();
      state.expandedSecond.clear();
      state.expandedTop.add(node.parentId);
      graph.nodeById.get(node.parentId)?.children.forEach((childId) => state.expandedSecond.add(childId));
    }
  } else if (state.mode === "ring") {
    if (node.level === 2) {
      if (state.expandedSecond.has(node.id)) {
        state.expandedSecond.delete(node.id);
      } else {
        state.expandedSecond.clear();
        state.expandedSecond.add(node.id);
      }
    } else if (node.level === 1) {
      state.expandedSecond.clear();
    }
  }

  renderAll();
}

function setMode(mode) {
  if (mode === "focus") {
    resetFocusMode();
    renderAll();
    return;
  }

  state.mode = mode;
  focusModeBtn.classList.toggle("is-active", mode === "focus");
  overviewModeBtn.classList.toggle("is-active", mode === "overview");
  if (ringModeBtn) ringModeBtn.classList.toggle("is-active", mode === "ring");
  if (mode === "overview") {
    state.selectedId = null;
    graph.topNodes.forEach((topNode) => state.expandedTop.add(topNode.id));
    graph.nodes.filter((node) => node.level === 2).forEach((node) => state.expandedSecond.add(node.id));
  } else if (mode === "ring") {
    state.selectedId = null;
    state.expandedTop.clear();
    state.expandedSecond.clear();
  }
  renderAll();
}

function toggleRelationVisibility(key) {
  if (key === "all") {
    const nextValue = !areAllRelationTypesVisible();
    state.relationVisibility.hierarchy = nextValue;
    state.relationVisibility.sequence = nextValue;
    state.relationVisibility.related = nextValue;
  } else if (key === "hierarchy" || key === "sequence" || key === "related") {
    state.relationVisibility[key] = !state.relationVisibility[key];
  }
  renderAll();
}

function renderAll() {
  renderUserState();
  renderGraphLayoutResetButton();
  renderRelationFilterButtons();
  renderGraph();
  renderDetails();
  renderTeacherPanel();
}

function openResource(node, kind, index, openMode = "browser") {
  const items = kind === TEXT.sim ? node.sims : node.docs;
  const resource = items[index];
  if (!resource) return;
  if (kind === TEXT.sim) markSimLaunch(node, resource);

  const href = openMode === "office" ? officeHref(resource.url) : absoluteResourceHref(resource.url);
  openExternalHref(href);
  if (kind === TEXT.sim) renderDetails();
}

function submitReflection() {
  const user = getCurrentUser();
  const node = getSelectedNode();
  if (!user || user.role !== "student" || !node) return;

  const simSelect = document.getElementById("reflectionSimSelect");
  const textarea = document.getElementById("reflectionTextarea");
  const simUrl = simSelect?.value || "";
  const content = textarea?.value.trim() || "";
  const sim = node.sims.find((item) => item.url === simUrl);

  if (!simUrl || !sim) {
    alert("请先选择已开展的虚拟实验。");
    return;
  }
  if (!content || countTextUnits(content) < 20) {
    alert("心得内容过短，请至少结合实验过程写出较完整的心得。");
    return;
  }

  upsertReflection({
    id: createId("reflection"),
    userId: user.id,
    studentName: user.name,
    className: user.className || "",
    studentId: user.studentId || "",
    nodeId: node.id,
    nodeName: node.name,
    nodeDescription: node.description || "",
    simName: sim.name || sim.url,
    simUrl: sim.url,
    content,
    createdAt: new Date().toISOString(),
    score: null,
  });

  textarea.value = "";
  renderAll();
  alert("实验心得已提交，教师端现在可以汇总查看并进行评分。");
}

function getReflectionById(reflectionId) {
  return getReflections().find((item) => item.id === reflectionId) || null;
}

async function scoreReflectionById(reflectionId, options = {}) {
  const reflection = getReflectionById(reflectionId);
  if (!reflection) return;
  try {
    const score = await scoreReflection(reflection, options);
    reflection.score = { ...score, scoredAt: new Date().toISOString() };
    upsertReflection(reflection);
    renderAll();
  } catch (error) {
    alert(error.message || "评分失败。");
  }
}

async function scoreSelectedNodeReflections() {
  const node = getSelectedNode();
  if (!node) {
    alert("请先选中一个知识点。");
    return;
  }
  const reflections = getNodeReflections(node.id).filter((item) => !item.score?.totalScore);
  if (!reflections.length) {
    alert("当前知识点没有待评分心得。");
    return;
  }
  for (const reflection of reflections) {
    await scoreReflectionById(reflection.id);
  }
}

async function scoreAllPendingReflections() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") return;
  const pending = getReflections().filter((item) => !item.score?.totalScore);
  if (!pending.length) {
    alert("当前没有待评分心得。");
    return;
  }
  for (const reflection of pending) {
    await scoreReflectionById(reflection.id);
  }
}

function exportScores(reflections, filename) {
  const lines = [
    ["班级", "学号", "姓名", "知识点", "实验", "提交时间", "字数", "总分", "字数与完整度", "贴切程度", "理解程度", "评语"].join(","),
  ];

  reflections.forEach((item) => {
    lines.push(
      [
        item.className || "",
        item.studentId || "",
        item.studentName || "",
        item.nodeName || "",
        item.simName || "",
        formatDate(item.createdAt),
        item.score?.wordCount || countTextUnits(item.content),
        item.score?.totalScore || "",
        item.score?.lengthScore || "",
        item.score?.relevanceScore || "",
        item.score?.understandingScore || "",
        item.score?.feedback || "",
      ]
        .map((value) => `"${String(value ?? "").replace(/"/g, '""')}"`)
        .join(","),
    );
  });

  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

function exportAllScores() {
  exportScores(getReflections(), "高电压技术实验得分汇总.csv");
}

function exportSelectedNodeScores() {
  const node = getSelectedNode();
  if (!node) {
    alert("请先选中一个知识点。");
    return;
  }
  exportScores(getNodeReflections(node.id), `${node.name}-实验得分.csv`);
}

function clearStudentData() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") return;

  const firstConfirm = window.confirm(
    "该操作将清除当前浏览器中的学生账号、实验开展记录、实验心得与评分数据，且无法恢复。是否继续？",
  );
  if (!firstConfirm) return;

  const secondConfirm = window.confirm("请再次确认：这会影响本学期所有学生数据汇总，确定立即清除吗？");
  if (!secondConfirm) return;

  const teacherUsers = getUsers().filter((item) => item.role !== "student");
  saveUsers(teacherUsers);
  saveReflections([]);
  saveLaunches([]);
  renderAll();
  alert("学生数据已清除。教师账号与 AI 配置已保留。");
}

async function sendAIQuestion() {
  const question = aiQuestionInput.value.trim();
  if (!question) {
    setMessage(aiMessage, "请输入问题后再发送。", "error");
    return;
  }

  state.aiMessages.push({ role: "user", content: question });
  renderAIChat();
  aiQuestionInput.value = "";
  setMessage(aiMessage, "AI 正在思考，请稍候……");

  try {
    const selectedNode = getSelectedNode();
    const result = await callAI([
      {
        role: "system",
        content: "你是《高电压技术》课程 AI 助教。请用清晰、准确、适合高校学生理解的中文回答，必要时结合实验现象、知识点路径和应用场景。",
      },
      ...(selectedNode
        ? [{ role: "system", content: `当前知识点：${selectedNode.name}\n知识点说明：${selectedNode.description || "暂无"}\n教学目标：${selectedNode.objective || "暂无"}` }]
        : []),
      ...state.aiMessages,
    ]);
    state.aiMessages.push({ role: "assistant", content: result.content });
    renderAIChat();
    setMessage(aiMessage, `已完成回答，当前使用模型：${result.model}`);
  } catch (error) {
    setMessage(aiMessage, error.message || "AI 回答失败。", "error");
  }
}

function injectCurrentNodePrompt() {
  const node = getSelectedNode();
  if (!node) {
    setMessage(aiMessage, "请先选中一个知识点后再带入。", "error");
    return;
  }
  aiQuestionInput.value = `请结合知识点“${node.name}”帮助我理解：\n1. 核心概念\n2. 常见实验现象\n3. 易错点\n4. 复习建议`;
  aiQuestionInput.focus();
}

function saveAISettingsFromForm() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher") {
    setMessage(aiMessage, "只有教师端可以修改 AI 接口设置。", "error");
    return;
  }
  saveAIConfig({
    baseUrl: normalizeAIEndpoint(aiBaseUrlInput.value.trim()),
    model: aiModelInput.value.trim(),
    apiKey: aiApiKeyInput.value.trim(),
  });
  renderAIConfig();
  setMessage(aiMessage, "AI 接口设置已保存到当前浏览器。");
}

function handleLogin(event) {
  event.preventDefault();
  const formData = new FormData(loginForm);
  const role = String(formData.get("role") || "");
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "").trim();
  const user = getUsers().find((item) => item.role === role && item.username === username && item.password === password);
  if (!user) {
    setMessage(authMessage, "用户名、密码或角色不正确。", "error");
    return;
  }
  setSession(user.id);
  closeModal(authModal);
  loginForm.reset();
  setMessage(authMessage, "");
  renderAll();
}

function handleRegister(event) {
  event.preventDefault();
  const formData = new FormData(registerForm);
  const role = String(formData.get("role") || "");
  const username = String(formData.get("username") || "").trim();
  const password = String(formData.get("password") || "").trim();
  const name = String(formData.get("name") || "").trim();
  const className = String(formData.get("className") || "").trim();
  const studentId = String(formData.get("studentId") || "").trim();

  if (!username || !password || !name) {
    setMessage(authMessage, "请完整填写注册信息。", "error");
    return;
  }
  if (role === "student" && (!className || !studentId)) {
    setMessage(authMessage, "学生注册时必须填写班级和学号。", "error");
    return;
  }
  const users = getUsers();
  if (users.some((user) => user.role === role && user.username === username)) {
    setMessage(authMessage, "该角色下用户名已存在，请更换用户名。", "error");
    return;
  }
  const newUser = {
    id: createId("user"),
    role,
    username,
    password,
    name,
    className,
    studentId,
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);
  saveUsers(users);
  setSession(newUser.id);
  registerForm.reset();
  registerRole.value = "teacher";
  updateRegisterRoleUI();
  setMessage(authMessage, "");
  closeModal(authModal);
  renderAll();
}

function logout() {
  clearSession();
  renderAll();
}

function updateViewportTilt() {
  if (!graphViewport) return;
  graphViewport.style.setProperty("--tilt-x", `${-state.tilt.y * 4.8}deg`);
  graphViewport.style.setProperty("--tilt-y", `${state.tilt.x * 6.4}deg`);
}

function animateScene(timestamp) {
  state.animationTime = timestamp;
  updateDynamicScene();
  requestAnimationFrame(animateScene);
}

function wireEvents() {
  focusModeBtn.addEventListener("click", () => setMode("focus"));
  overviewModeBtn.addEventListener("click", () => setMode("overview"));
  if (ringModeBtn) ringModeBtn.addEventListener("click", () => setMode("ring"));
  relationFilterButtons.forEach((button) => {
    button.addEventListener("click", () => toggleRelationVisibility(button.dataset.relationToggle || ""));
  });
  loginBtn.addEventListener("click", () => {
    switchAuthTab("login");
    openModal(authModal);
  });
  registerBtn.addEventListener("click", () => {
    switchAuthTab("register");
    openModal(authModal);
  });
  logoutBtn.addEventListener("click", logout);
  aiAssistantBtn.addEventListener("click", () => {
    renderAIConfig();
    renderAIChat();
    openModal(aiModal);
  });
  authTabLogin.addEventListener("click", () => switchAuthTab("login"));
  authTabRegister.addEventListener("click", () => switchAuthTab("register"));
  registerRole.addEventListener("change", updateRegisterRoleUI);
  loginForm.addEventListener("submit", handleLogin);
  registerForm.addEventListener("submit", handleRegister);
  saveAiConfigBtn.addEventListener("click", saveAISettingsFromForm);
  sendAiQuestionBtn.addEventListener("click", sendAIQuestion);
  injectNodePromptBtn.addEventListener("click", injectCurrentNodePrompt);
  scorePendingBtn.addEventListener("click", scoreAllPendingReflections);
  exportScoresBtn.addEventListener("click", exportAllScores);
  clearStudentDataBtn?.addEventListener("click", clearStudentData);
  teacherPanel?.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    if (actionButton.dataset.action === "approve-user") {
      approveUser(actionButton.dataset.userId);
    } else if (actionButton.dataset.action === "reject-user") {
      rejectUser(actionButton.dataset.userId);
    }
  });

  detailPanel.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;

    const action = actionButton.dataset.action;
    if (action === "open-resource") {
      const node = graph.nodeById.get(actionButton.dataset.nodeId);
      const kind = actionButton.dataset.resourceKind;
      const index = Number(actionButton.dataset.resourceIndex || 0);
      const openMode = actionButton.dataset.openMode || "browser";
      if (node) openResource(node, kind, index, openMode);
    } else if (action === "submit-reflection") {
      submitReflection();
    } else if (action === "score-reflection") {
      scoreReflectionById(actionButton.dataset.reflectionId);
    } else if (action === "score-selected-node") {
      scoreSelectedNodeReflections();
    } else if (action === "export-selected-node") {
      exportSelectedNodeScores();
    }
  });

  document.querySelectorAll("[data-close-modal]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.closeModal === "auth") closeModal(authModal);
      if (button.dataset.closeModal === "ai") closeModal(aiModal);
    });
  });

  graphViewport?.addEventListener("mousemove", (event) => {
    const bounds = graphViewport.getBoundingClientRect();
    const ratioX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    const ratioY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    state.tilt.x = Math.max(-1, Math.min(1, ratioX));
    state.tilt.y = Math.max(-1, Math.min(1, ratioY));
    updateViewportTilt();
  });

  graphViewport?.addEventListener("mouseleave", () => {
    state.tilt.x = 0;
    state.tilt.y = 0;
    updateViewportTilt();
  });

  window.addEventListener("resize", renderGraph);
}

const TOKEN_STORAGE_KEY = "hv_sim_api_token";
let hasBoundEvents = false;

function getSession() {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
}

function setSession(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token || "");
}

function clearSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

function getUsers() {
  return [];
}

function saveUsers() {}

function getCurrentUser() {
  return state.currentUser || null;
}

function getReflections() {
  return Array.isArray(state.reflections) ? state.reflections : [];
}

function saveReflections(reflections) {
  state.reflections = Array.isArray(reflections) ? reflections : [];
}

function getLaunches() {
  return Array.isArray(state.launches) ? state.launches : [];
}

function saveLaunches(launches) {
  state.launches = Array.isArray(launches) ? launches : [];
}

function getAIConfig() {
  return state.aiConfig || { configured: false, baseUrl: "", model: "", canEdit: false };
}

function saveAIConfig(config) {
  state.aiConfig = config;
}

function ensureSeedUsers() {}

async function apiFetch(path, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  const token = getSession();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(path, Object.assign({}, options, { headers }));
  const contentType = response.headers.get("content-type") || "";
  let payload = null;

  if (contentType.includes("application/json")) {
    payload = await response.json();
  } else if (contentType.includes("text/csv")) {
    payload = await response.blob();
  } else if (contentType.includes("text/")) {
    payload = await response.text();
  } else {
    payload = await response.blob();
  }

  if (!response.ok) {
    const message =
      (payload && typeof payload === "object" && (payload.detail || payload.error)) ||
      (typeof payload === "string" ? payload : `请求失败（${response.status}）`);
    throw new Error(message);
  }

  return payload;
}

async function refreshServerState() {
  try {
    const payload = await apiFetch("/api/bootstrap");
    state.currentUser = payload.user || null;
    state.reflections = Array.isArray(payload.reflections) ? payload.reflections : [];
    state.launches = Array.isArray(payload.launches) ? payload.launches : [];
    state.nodeLayouts = normalizeNodeLayoutState(payload.nodeLayouts);
    state.aiConfig = payload.aiConfig || { configured: false, baseUrl: "", model: "", canEdit: false };
  } catch (error) {
    clearSession();
    state.currentUser = null;
    state.reflections = [];
    state.launches = [];
    state.nodeLayouts = emptyNodeLayoutState();
    state.aiConfig = { configured: false, baseUrl: "", model: "", canEdit: false };
  }
}

function renderUserState() {
  const user = getCurrentUser();
  const isLoggedIn = Boolean(user);
  loginBtn.hidden = isLoggedIn;
  registerBtn.hidden = isLoggedIn;
  logoutBtn.hidden = !isLoggedIn;

  if (!user) {
    userStatus.textContent = "当前未登录，可通过登录/注册进入教师端或学生端。默认演示教师账号：teacher / 123456。";
    teacherPanelCard.hidden = true;
    return;
  }

  if (user.role === "teacher") {
    userStatus.textContent = `当前身份：教师 ${user.name}（用户名：${user.username}）。教师端配置一次 AI 后，学生端将直接通过后端代理稳定调用。`;
  } else {
    userStatus.textContent = `当前身份：学生 ${user.name}（${user.className || "未填写班级"} / ${user.studentId || "未填写学号"}）。请先打开对应实验，再在右侧提交心得。`;
  }
}

function renderUserState() {
  const user = getCurrentUser();
  const isLoggedIn = Boolean(user);
  loginBtn.hidden = isLoggedIn;
  registerBtn.hidden = isLoggedIn;
  logoutBtn.hidden = !isLoggedIn;

  if (!user) {
    userStatus.textContent = "当前未登录，可浏览知识图谱和资料。登录并通过教师审核后，可使用实验、心得、AI 与教师端管理功能。默认演示教师账号：teacher / 123456。";
    teacherPanelCard.hidden = true;
    return;
  }

  if (!isAccountApproved(user)) {
    userStatus.textContent = `当前账号：${user.role === "teacher" ? "教师" : "学生"} ${user.name}，状态：待教师审核。审核前只能浏览知识图谱和资料。`;
    teacherPanelCard.hidden = true;
    return;
  }

  if (user.role === "teacher") {
    const pendingCount = getPendingUsers().length;
    userStatus.textContent = `当前身份：教师 ${user.name}（用户名：${user.username}）。教师端可审核注册账号、配置 AI、查看心得、评分并导出成绩。${pendingCount ? `当前有 ${pendingCount} 个账号待审核。` : ""}`;
  } else {
    userStatus.textContent = `当前身份：学生 ${user.name}（${user.className || "未填写班级"} / ${user.studentId || "未填写学号"}）。账号已通过审核，可开展实验并提交心得。`;
  }
}

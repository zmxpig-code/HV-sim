const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_WIDTH = 1600;
const VIEW_HEIGHT = 1080;
const CANVAS_CENTER = { x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 - 42 };
const COURSE_HUB_LABEL = "\u9ad8\u7535\u538b\u6280\u672f";
const COURSE_HUB = { x: 800, y: 800, label: COURSE_HUB_LABEL };

const KEY_TOP_NAME = "\u4e00\u7ea7\u77e5\u8bc6\u70b9\u5185\u5bb9";
const KEY_SECOND_GROUP = "\u4e8c\u7ea7\u77e5\u8bc6\u70b9";
const KEY_SECOND_NAME = "\u4e8c\u7ea7\u77e5\u8bc6\u70b9\u5185\u5bb9";
const KEY_THIRD_GROUP = "\u4e09\u7ea7\u77e5\u8bc6\u70b9";
const KEY_THIRD_NAME = "\u4e09\u7ea7\u77e5\u8bc6\u70b9\u5185\u5bb9";
const KEY_PRE = "\u524d\u7f6e\u77e5\u8bc6\u70b9";
const KEY_POST = "\u540e\u7f6e\u77e5\u8bc6\u70b9";
const KEY_RELATED = "\u5173\u8054\u77e5\u8bc6\u70b9";
const KEY_TAGS = "\u6807\u7b7e";
const KEY_COGNITION = "\u8ba4\u77e5\u7ef4\u5ea6";
const KEY_CATEGORY = "\u5206\u7c7b";
const KEY_OBJECTIVE = "\u6559\u5b66\u76ee\u6807";
const KEY_DESC = "\u77e5\u8bc6\u70b9\u8bf4\u660e";

const STORAGE_KEYS = {
  users: "hv_sim_users",
  session: "hv_sim_session",
  reflections: "hv_sim_reflections",
  launches: "hv_sim_launches",
  aiConfig: "hv_sim_ai_config",
  analyticsCache: "hv_sim_analytics_cache",
};

const TEXT = {
  level1: "\u4e00\u7ea7\u77e5\u8bc6\u70b9",
  level2: "\u4e8c\u7ea7\u77e5\u8bc6\u70b9",
  level3: "\u4e09\u7ea7\u77e5\u8bc6\u70b9",
  noResource: "\u6682\u65e0\u8d44\u6e90\u3002",
  pickNode: "\u8bf7\u9009\u62e9\u77e5\u8bc6\u70b9\u67e5\u770b\u8be6\u60c5\u3001\u5b9e\u9a8c\u8d44\u6e90\u4e0e\u5fc3\u5f97\u680f\u76ee\u3002",
  path: "\u77e5\u8bc6\u70b9\u8def\u5f84",
  attr: "\u6559\u5b66\u5c5e\u6027",
  desc: "\u77e5\u8bc6\u70b9\u8bf4\u660e",
  docsTitle: "\u8bfe\u7a0b\u8d44\u6e90",
  simsTitle: "\u865a\u62df\u4eff\u771f\u5b9e\u9a8c",
  reflectionTitle: "\u865a\u62df\u4eff\u771f\u5b9e\u9a8c\u5fc3\u5f97",
  doc: "\u6587\u6863",
  sim: "\u5b9e\u9a8c",
  unmarked: "\u672a\u6807\u6ce8",
  noDesc: "\u6682\u65e0\u8bf4\u660e\u3002",
  cognition: "\u8ba4\u77e5\u7ef4\u5ea6",
  category: "\u5206\u7c7b",
  objective: "\u6559\u5b66\u76ee\u6807",
};

const svg = document.getElementById("graphSvg");
const graphViewport = document.getElementById("graphViewport");
const focusModeBtn = document.getElementById("focusModeBtn");
const overviewModeBtn = document.getElementById("overviewModeBtn");
const ringModeBtn = document.getElementById("ringModeBtn");
const aiAssistantBtn = document.getElementById("aiAssistantBtn");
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

function createEmptyNodeLayouts() {
  return {
    focus: {},
    overview: {},
    ring: {},
  };
}

const state = {
  mode: "focus",
  expandedTop: new Set(),
  expandedSecond: new Set(),
  selectedId: null,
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
  nodeLayouts: createEmptyNodeLayouts(),
  drag: null,
};

const scene = {
  positions: new Map(),
  nodes: [],
  edges: [],
  hubEdges: [],
};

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
    .split(/[锛?]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function normalizeName(value) {
  return String(value ?? "")
    .replace(/\s+/g, "")
    .replace(/^[锛?銆侊紝,銆?锛?\-]+|[锛?銆侊紝,銆?锛?\-]+$/g, "")
    .trim();
}

function splitRelationNames(value) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, ";")
    .split(/[锛?]+/)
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

function nodeRadius(level) {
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

const RING_BRANCH_PALETTE = [
  { fill: "#ffb8d0", stroke: "#dd6f94", edge: "rgba(221,111,148,0.78)", soft: "rgba(255,184,208,0.16)" },
  { fill: "#ffc0b5", stroke: "#e77a67", edge: "rgba(231,122,103,0.78)", soft: "rgba(255,192,181,0.16)" },
  { fill: "#c8b9ff", stroke: "#8e75df", edge: "rgba(142,117,223,0.78)", soft: "rgba(200,185,255,0.16)" },
  { fill: "#adbeff", stroke: "#5f80e3", edge: "rgba(95,128,227,0.78)", soft: "rgba(173,190,255,0.16)" },
  { fill: "#8fd1ff", stroke: "#46a0df", edge: "rgba(70,160,223,0.78)", soft: "rgba(143,209,255,0.16)" },
  { fill: "#8be1d7", stroke: "#3db8aa", edge: "rgba(61,184,170,0.78)", soft: "rgba(139,225,215,0.16)" },
  { fill: "#92dfa0", stroke: "#3daf5e", edge: "rgba(61,175,94,0.78)", soft: "rgba(146,223,160,0.16)" },
  { fill: "#ffc99b", stroke: "#df9548", edge: "rgba(223,149,72,0.78)", soft: "rgba(255,201,155,0.16)" },
];

function getRingBranchPalette(node) {
  const index = Math.abs(Number(node?.branchIndex) || 0) % RING_BRANCH_PALETTE.length;
  return RING_BRANCH_PALETTE[index];
}

function getRingBranchIndexForEdge(edge) {
  const fromNode = graph.nodeById.get(edge.from);
  const toNode = graph.nodeById.get(edge.to);
  if (fromNode?.level === 1) return Math.abs(Number(fromNode.branchIndex) || 0) % RING_BRANCH_PALETTE.length;
  if (toNode?.level === 1) return Math.abs(Number(toNode.branchIndex) || 0) % RING_BRANCH_PALETTE.length;
  const topId = fromNode?.topId || toNode?.topId;
  const topNode = topId ? graph.nodeById.get(topId) : null;
  return Math.abs(Number(topNode?.branchIndex) || 0) % RING_BRANCH_PALETTE.length;
}

function hasResourceUrl(item) {
  return Boolean(String(item?.url ?? "").trim());
}

function ensureExternalSimulationResource(rawKnowledge) {
  const targets = new Map([
    [
      "鐢垫皵璁惧缁濈紭棰勯槻鎬ц瘯楠?",
      {
        name: "鍦ㄧ嚎铏氭嫙浠跨湡锛氱數姘旇澶囩粷缂橀闃叉€ц瘯楠?",
        url: "https://www.ilab-x.com/details/page?id=4372&isView=true",
      },
    ],
    [
      "缁濈紭鐨勯珮鐢靛帇璇曢獙",
      {
        name: "鍦ㄧ嚎铏氭嫙浠跨湡锛氱粷缂樼殑楂樼數鍘嬭瘯楠?",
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
      quizzes: asArray(item?.quizzes || item?.tests || item?.quizDocs).filter(hasResourceUrl),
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

let graph = buildGraph(window.HV_SIM_KNOWLEDGE || []);

function extractKnowledgeMeta(rawKnowledge, sourceLabel = "") {
  const safeKnowledge = Array.isArray(rawKnowledge) ? rawKnowledge : [];
  const topLevelNames = safeKnowledge
    .map((item) => String(item?.[KEY_TOP_NAME] || item?.name || "").trim())
    .filter(Boolean);
  return {
    source: sourceLabel || window.HV_SIM_KNOWLEDGE_META?.source || "",
    topLevelCount: topLevelNames.length,
    topLevelNames,
    loadedAt: new Date().toISOString(),
  };
}

function setGraphData(rawKnowledge, sourceLabel = "") {
  const safeKnowledge = Array.isArray(rawKnowledge) ? rawKnowledge : [];
  window.HV_SIM_KNOWLEDGE = safeKnowledge;
  window.HV_SIM_KNOWLEDGE_META = {
    ...(window.HV_SIM_KNOWLEDGE_META || {}),
    ...extractKnowledgeMeta(safeKnowledge, sourceLabel),
  };
  graph = buildGraph(safeKnowledge);
  if (state.selectedId && !graph.nodeById.has(state.selectedId)) {
    state.selectedId = null;
  }
}

async function refreshKnowledgeData() {
  try {
    const response = await fetch(`./Knowledge.json?v=${Date.now()}`, { cache: "no-store" });
    if (response.ok) {
      const payload = await response.json();
      setGraphData(payload, "Knowledge.json");
      return;
    }
  } catch {}
  setGraphData(window.HV_SIM_KNOWLEDGE || [], "knowledge-data.js");
}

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

function collectNodeScopeForVisibleRelations(nodeId, bucket) {
  const node = graph.nodeById.get(nodeId);
  if (!node) return;
  collectHierarchyScope(node.id, bucket);
  if (state.relationVisibility.hierarchy !== false) {
    collectDescendants(node.id, bucket);
  } else {
    bucket.add(node.id);
  }
}

function getSelectionContext(selectedId = state.selectedId) {
  const focusIds = new Set();
  if (!selectedId) return focusIds;

  collectNodeScopeForVisibleRelations(selectedId, focusIds);

  graph.edges.forEach((edge) => {
    if (!isEdgeRelationVisible(edge)) return;
    if (edge.from === selectedId || edge.to === selectedId) {
      collectNodeScopeForVisibleRelations(edge.from, focusIds);
      collectNodeScopeForVisibleRelations(edge.to, focusIds);
    }
  });

  return focusIds;
}

function getFocusVisibleNodeIds() {
  const visible = new Set(graph.topNodes.map((node) => node.id));
  const selectedNode = getSelectedNode();
  if (!selectedNode) return visible;

  const topAncestor =
    selectedNode.level === 1
      ? selectedNode
      : graph.nodeById.get(selectedNode.topId || selectedNode.parentId || "");
  if (topAncestor) {
    visible.add(topAncestor.id);
    collectDescendants(topAncestor.id, visible);
  } else {
    collectHierarchyScope(selectedNode.id, visible);
    collectDescendants(selectedNode.id, visible);
  }

  collectHierarchyScope(selectedNode.id, visible);
  collectDescendants(selectedNode.id, visible);
  graph.edges.forEach((edge) => {
    if (!isEdgeRelationVisible(edge)) return;
    if (edge.from !== selectedNode.id && edge.to !== selectedNode.id) return;
    collectNodeScopeForVisibleRelations(edge.from, visible);
    collectNodeScopeForVisibleRelations(edge.to, visible);
  });
  return visible;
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

function getNodeVisualStyle(node) {
  if (state.mode !== "ring") {
    if (node.level === 1) {
      return {
        fill: "#f3b354",
        stroke: "#d38d24",
        text: "#173054",
        halo: "rgba(243,179,84,0.14)",
      };
    }
    if (node.level === 2) {
      return {
        fill: "#79b8ff",
        stroke: "#3d7bc8",
        text: "#173054",
        halo: "rgba(121,184,255,0.14)",
      };
    }
    return {
      fill: "#6bc783",
      stroke: "#3d9a57",
      text: "#173054",
      halo: "rgba(107,199,131,0.14)",
    };
  }
  const palette = getRingBranchPalette(node);
  return {
    fill: palette.fill,
    stroke: palette.stroke,
    text: "#284a63",
    halo: palette.soft,
  };
}

function getNodeWrapLimit(node) {
  if (state.mode === "ring") {
    if (node.level === 1) return 8;
    if (node.level === 2) return 5;
    return 6;
  }
  if (node.level === 1) return 8;
  if (node.level === 2) return 7;
  return 6;
}

function getNodeLabelLines(node) {
  return wrapText(node.name, getNodeWrapLimit(node));
}

function getNodeShape(node) {
  const lines = getNodeLabelLines(node);
  const maxLineLength = Math.max(...lines.map((line) => line.length), 1);

  if (state.mode === "ring" && node.level === 1) {
    const side = Math.max(104, Math.min(122, Math.max(maxLineLength * 13 + 22, lines.length * 22 + 38)));
    return {
      type: "rect",
      width: side,
      height: side,
      radius: 16,
    };
  }
  if (state.mode === "ring" && node.level === 3) {
    return { type: "circle", radius: 18 };
  }
  if (state.mode === "ring" && node.level === 2) {
    return { type: "circle", radius: Math.max(30, Math.min(40, 24 + lines.length * 4 + maxLineLength * 1.05)) };
  }
  return { type: "circle", radius: nodeRadius(node.level) };
}

function getNodeVisualRadius(node) {
  const shape = getNodeShape(node);
  if (shape.type === "circle") return shape.radius;
  return Math.max(shape.width, shape.height) / 2;
}

function pointOnNodeBoundary(node, center, target) {
  const shape = getNodeShape(node);
  let dx = target.x - center.x;
  let dy = target.y - center.y;
  let distance = Math.hypot(dx, dy);
  if (!distance) {
    dx = 1;
    dy = 0;
    distance = 1;
  }

  if (shape.type === "rect" || shape.type === "bevel") {
    const halfWidth = shape.width / 2;
    const halfHeight = shape.height / 2;
    const scale = Math.max(Math.abs(dx) / halfWidth, Math.abs(dy) / halfHeight, 1);
    return {
      x: center.x + dx / scale,
      y: center.y + dy / scale,
    };
  }

  return {
    x: center.x + (dx / distance) * shape.radius,
    y: center.y + (dy / distance) * shape.radius,
  };
}

function createBevelPath(width, height, chamfer) {
  const halfWidth = width / 2;
  const halfHeight = height / 2;
  const cut = Math.min(chamfer, halfWidth * 0.45, halfHeight * 0.45);
  return [
    `M ${-halfWidth + cut} ${-halfHeight}`,
    `H ${halfWidth - cut}`,
    `L ${halfWidth} ${-halfHeight + cut}`,
    `V ${halfHeight - cut}`,
    `L ${halfWidth - cut} ${halfHeight}`,
    `H ${-halfWidth + cut}`,
    `L ${-halfWidth} ${halfHeight - cut}`,
    `V ${-halfHeight + cut}`,
    "Z",
  ].join(" ");
}

function normalizeNodeLayouts(layouts) {
  const source = layouts && typeof layouts === "object" && !Array.isArray(layouts) ? layouts : {};
  const result = createEmptyNodeLayouts();
  Object.keys(result).forEach((mode) => {
    const bucket = source[mode];
    if (!bucket || typeof bucket !== "object" || Array.isArray(bucket)) return;
    Object.entries(bucket).forEach(([nodeId, point]) => {
      const x = Number(point?.x);
      const y = Number(point?.y);
      if (!nodeId || !Number.isFinite(x) || !Number.isFinite(y)) return;
      result[mode][nodeId] = { x, y };
    });
  });
  return result;
}

function getLayoutModeKey(mode = state.mode) {
  if (mode === "overview") return "overview";
  if (mode === "ring") return "ring";
  return "focus";
}

function getModeLayoutBounds(mode = state.mode) {
  if (mode === "ring") {
    return { minX: 104, maxX: 1496, minY: 104, maxY: 1496 };
  }
  return { minX: 110, maxX: VIEW_WIDTH - 110, minY: 70, maxY: VIEW_HEIGHT - 110 };
}

function clampPointToModeBounds(point, mode = state.mode) {
  const bounds = getModeLayoutBounds(mode);
  return {
    ...point,
    x: clamp(point.x, bounds.minX, bounds.maxX),
    y: clamp(point.y, bounds.minY, bounds.maxY),
  };
}

function getManualLayoutBucket(mode = state.mode) {
  const key = getLayoutModeKey(mode);
  if (!state.nodeLayouts[key] || typeof state.nodeLayouts[key] !== "object") {
    state.nodeLayouts[key] = {};
  }
  return state.nodeLayouts[key];
}

function applyManualLayoutOverrides(positions, visibleNodes, mode = state.mode) {
  const bucket = getManualLayoutBucket(mode);
  visibleNodes.forEach((node) => {
    const point = bucket[node.id];
    if (!point) return;
    positions.set(
      node.id,
      clampPointToModeBounds(
        {
          x: Number(point.x),
          y: Number(point.y),
          fixed: true,
          manual: true,
        },
        mode,
      ),
    );
  });
  return positions;
}

function getExpandedSecondNodeId(selectedNode = getSelectedNode()) {
  if (!selectedNode) return null;
  if (selectedNode.level === 2) return selectedNode.id;
  if (selectedNode.level === 3) return selectedNode.parentId;
  return null;
}

function canDragGraphNodes() {
  const role = getCurrentUser()?.role;
  return role === "admin" || role === "teacher";
}

function createEdgeFlowElement(edge, pathData, displayState) {
  const flow = createSvgElement("path", {
    d: "M -8 -4 L 0 0 L -8 4",
    class: `edge-flow edge-flow--${edge.type}${displayState.active ? " is-active" : ""}${displayState.faded ? " is-faded" : ""}`,
  });
  flow.dataset.speed = edge.type === "hierarchy" ? "0.00011" : edge.type === "related" ? "0.0002" : "0.00017";
  flow.dataset.phase = String(((edge.from.length + edge.to.length + edge.id.length) % 17) / 17);
  flow.dataset.path = pathData;
  return flow;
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
      name: "婕旂ず鏁欏笀",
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
    userStatus.textContent = "????????????????????????????????????????AI ???????????";
    if (teacherPanelCard) teacherPanelCard.hidden = true;
    return;
  }

  if (!isAccountApproved(user)) {
    userStatus.textContent = `??${user.role === "teacher" ? "??" : "??"} ${user.name} ?????????????????????`;
    if (teacherPanelCard) teacherPanelCard.hidden = true;
    return;
  }

  if (user.role === "teacher" || user.role === "admin") {
    const pendingCount = getPendingUsers().length;
    userStatus.textContent = `??????${user.name}?${user.username || user.role}???????????????AI ?????????${pendingCount ? `???? ${pendingCount} ??????` : ""}?`;
  } else {
    userStatus.textContent = `??????${user.name}?${user.className || "?????"} / ${user.studentId || "?????"}????????????????? AI ?????`;
  }
}

function isAccountApproved(user = getCurrentUser()) {
  return Boolean(user && user.approved !== false);
}

function getPendingUsers() {
  return Array.isArray(state.pendingUsers) ? state.pendingUsers : [];
}

function approvedOnlyMessage() {
  return "?????????????????????????????????????AI ??????????";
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
      ? "请先登录。未登录状态仅可浏览知识图谱和资料。"
      : !isAccountApproved(user)
        ? "当前账号尚未通过教师审核，暂时只能浏览，不能使用 AI 答疑。"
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
        <p class="empty-state">璇ョ煡璇嗙偣褰撳墠鏆傛棤铏氭嫙浠跨湡瀹為獙锛屽洜姝ゆ殏涓嶅紑鏀惧疄楠屽績寰楁彁浜ゃ€?/p>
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
        <h3>璐﹀彿瀹℃牳</h3>
        <span>${pendingUsers.length ? `寰呭鏍?${pendingUsers.length} 涓猔 : "鏆傛棤寰呭鏍歌处鍙?"}</span>
      </div>
      ${
        pendingUsers.length
          ? `<div class="table-scroll">
              <table class="score-table">
                <thead>
                  <tr>
                    <th>瑙掕壊</th>
                    <th>鐢ㄦ埛鍚?/th>
                    <th>濮撳悕</th>
                    <th>鐝骇</th>
                    <th>瀛﹀彿</th>
                    <th>娉ㄥ唽鏃堕棿</th>
                    <th>鎿嶄綔</th>
                  </tr>
                </thead>
                <tbody>
                  ${pendingUsers
                    .map(
                      (item) => `
                        <tr>
                          <td>${escapeHtml(item.role === "teacher" ? "鏁欏笀" : "瀛︾敓")}</td>
                          <td>${escapeHtml(item.username || "")}</td>
                          <td>${escapeHtml(item.name || "")}</td>
                          <td>${escapeHtml(item.className || "")}</td>
                          <td>${escapeHtml(item.studentId || "")}</td>
                          <td>${escapeHtml(formatDate(item.createdAt))}</td>
                          <td>
                            <button class="mini-btn" type="button" data-action="approve-user" data-user-id="${escapeHtml(item.id)}">閫氳繃</button>
                            <button class="mini-btn mini-btn--danger" type="button" data-action="reject-user" data-user-id="${escapeHtml(item.id)}">鍒犻櫎</button>
                          </td>
                        </tr>
                      `,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
          : `<p class="empty-state">瀛︾敓鎴栨暀甯堟敞鍐屽悗锛屼細鍏堝嚭鐜板湪杩欓噷锛涘鏍搁€氳繃鍚庢墠鑳戒娇鐢ㄤ簰鍔ㄥ姛鑳姐€?/p>`
      }
    </div>
  `;
}

function renderTeacherPanel() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher" || !isAccountApproved(user)) {
    if (teacherPanelCard) teacherPanelCard.hidden = true;
    if (teacherPanel) teacherPanel.innerHTML = "";
    return;
  }

  if (teacherPanelCard) teacherPanelCard.hidden = false;
  const reflections = getReflections().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const scored = reflections.filter((item) => item.score?.totalScore);
  const pending = reflections.filter((item) => !item.score?.totalScore);
  const pendingUsers = getPendingUsers();
  const average = scored.length ? (scored.reduce((sum, item) => sum + item.score.totalScore, 0) / scored.length).toFixed(1) : "--";
  const selectedNode = getSelectedNode();
  const selectedText = selectedNode ? `褰撳墠鑱氱劍鐭ヨ瘑鐐癸細${selectedNode.name}` : "褰撳墠鑱氱劍锛氬叏閮ㄧ煡璇嗙偣";

  if (!teacherPanel) return;
  teacherPanel.innerHTML = `
    ${buildPendingUsersSection()}
    <div class="summary-grid">
      <div class="summary-card"><span>寰呭鏍歌处鍙?/span><strong>${pendingUsers.length}</strong></div>
      <div class="summary-card"><span>蹇冨緱鎬绘暟</span><strong>${reflections.length}</strong></div>
      <div class="summary-card"><span>寰呰瘎鍒?/span><strong>${pending.length}</strong></div>
      <div class="summary-card"><span>骞冲潎鍒?/span><strong>${average}</strong></div>
    </div>
    <p class="muted-note">${escapeHtml(selectedText)}銆傚彧鏈夊鏍搁€氳繃鐨勮处鍙锋墠鑳戒娇鐢ㄨ櫄鎷熷疄楠屻€丄I 绛旂枒銆佸績寰楁彁浜ゅ拰鏁欏笀绔瘎鍒嗗鍑哄姛鑳姐€?/p>
    ${
      reflections.length
        ? `<div class="table-scroll">
            <table class="score-table">
              <thead>
                <tr>
                  <th>鐝骇</th><th>瀛﹀彿</th><th>濮撳悕</th><th>鐭ヨ瘑鐐?/th><th>瀹為獙</th>
                  <th>瀛楁暟</th><th>鎬诲垎</th><th>瀛楁暟</th><th>璐村垏</th><th>鐞嗚В</th>
                </tr>
              </thead>
              <tbody>${buildTeacherTableRows(reflections)}</tbody>
            </table>
          </div>`
        : `<p class="empty-state">杩樻病鏈夊鐢熸彁浜ゅ疄楠屽績寰椼€?/p>`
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
    alert("???????????");
    return;
  }
  if (!content || countTextUnits(content) < 20) {
    alert("???????????");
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
    alert("???????????");
  } catch (error) {
    alert("???????????");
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
    alert("???????????");
  }
}

async function scoreSelectedNodeReflections() {
  const node = getSelectedNode();
  if (!node) {
    alert("???????????");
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
    alert("???????????");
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
    alert(`??? ${payload.updated || 0} ??????`);
  } catch (error) {
    alert("???????????");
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
    const filename = nodeId
      ? `${getSelectedNode()?.name || "???"}-????.csv`
      : "???????????.csv";
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(link.href);
  } catch (error) {
    alert("?????????????");
  }
}

function exportAllScores() {
  downloadReport("");
}

function exportSelectedNodeScores() {
  const node = getSelectedNode();
  if (!node) {
    alert("???????????");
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
  const firstConfirm = window.confirm("璇ユ搷浣滃皢娓呴櫎鍚庣宸蹭繚瀛樼殑瀛︾敓璐﹀彿銆佸疄楠屽紑灞曡褰曘€佸疄楠屽績寰椾笌璇勫垎鏁版嵁锛屼笖鏃犳硶鎭㈠銆傛槸鍚︾户缁紵");
  if (!firstConfirm) return;
  const secondConfirm = window.confirm("璇峰啀娆＄‘璁わ細杩欎細褰卞搷鏈鏈熸墍鏈夊鐢熸暟鎹眹鎬伙紝纭畾绔嬪嵆娓呴櫎鍚楋紵");
  if (!secondConfirm) return;
  try {
    await apiFetch("/api/students/data", { method: "DELETE" });
    await refreshServerState();
    renderAll();
    alert("???????????");
  } catch (error) {
    alert("???????????");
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
    setMessage(aiMessage, "???????????", "error");
    return;
  }
  const node = getSelectedNode();
  state.aiMessages.push({ role: "user", content: question });
  renderAIChat();
  aiQuestionInput.value = "";
  setMessage(aiMessage, "AI ?????????");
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
    setMessage(aiMessage, `宸插畬鎴愬洖绛旓紝褰撳墠浣跨敤妯″瀷锛?{payload.model}`);
  } catch (error) {
    setMessage(aiMessage, error.message || "???????????", "error");
  }
}

async function saveAISettingsFromForm() {
  const user = getCurrentUser();
  if (!user || user.role !== "teacher" || !isAccountApproved(user)) {
    setMessage(aiMessage, "???????????", "error");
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
    setMessage(aiMessage, "AI ??????????????", "error");
  } catch (error) {
    setMessage(aiMessage, error.message || "???????????", "error");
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
      alert("???????????");
    }
  } catch (error) {
    setMessage(authMessage, error.message || "???????????", "error");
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
    alert("???????????");
  } catch (error) {
    setMessage(authMessage, error.message || "???????????", "error");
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
    alert("???????????");
  }
}

async function rejectUser(userId) {
  if (!userId || !isAccountApproved()) return;
  const confirmed = window.confirm("??????????????????????????");
  if (!confirmed) return;
  try {
    await apiFetch(`/api/users/${encodeURIComponent(userId)}/reject`, { method: "POST" });
    await refreshServerState();
    renderAll();
  } catch (error) {
    alert("???????????");
  }
}

function getReflectionById(reflectionId) {
  return getReflections().find((item) => item.id === reflectionId) || null;
}

async function init() {
  updateRegisterRoleUI();
  restoreAnalyticsCache();
  renderAIChat();
  await refreshKnowledgeData();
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
  if (state.mode === "focus") {
    return getFocusVisibleNodeIds();
  }
  if (state.mode === "overview") {
    return new Set(graph.nodes.map((node) => node.id));
  }
  const visible = new Set(graph.nodes.filter((node) => node.level <= 2).map((node) => node.id));
  const expandedSecondId = getExpandedSecondNodeId();
  if (expandedSecondId) {
    graph.nodeById.get(expandedSecondId)?.children.forEach((childId) => visible.add(childId));
  }
  return visible;
}

function computeTopPositions(topNodes) {
  const positions = new Map();
  const introNode = topNodes.find((node) => node.name === "\u7eea\u8bba" || node.id === "node-intro");
  const regularTopNodes = topNodes.filter((node) => node !== introNode);
  const count = regularTopNodes.length || 1;
  const radiusX = 640;
  const radiusY = 300;
  if (introNode) {
    positions.set(introNode.id, {
      x: 160,
      y: 88,
      fixed: true,
    });
  }
  regularTopNodes.forEach((node, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / count;
    positions.set(node.id, {
      x: CANVAS_CENTER.x + Math.cos(angle) * radiusX,
      y: CANVAS_CENTER.y + Math.sin(angle) * radiusY,
      fixed: true,
    });
  });
  return positions;
}

function computeRingLayout(visibleNodes) {
  const positions = new Map();
  const visibleIds = new Set(visibleNodes.map((node) => node.id));
  const introNode = graph.topNodes.find((node) => node.name === "绪论" || node.id === "node-intro");
  const topNodes = graph.topNodes.filter((node) => visibleIds.has(node.id));
  const topAngles = new Map();
  const secondAngles = new Map();
  const count = topNodes.length || 1;
  const sectorWidth = (Math.PI * 2) / count;

  if (introNode && visibleIds.has(introNode.id)) {
    positions.set(introNode.id, {
      x: 160,
      y: 88,
      fixed: true,
    });
  }

  topNodes.forEach((node, index) => {
    const angle = -Math.PI / 2 + sectorWidth * index;
    topAngles.set(node.id, angle);
    positions.set(node.id, {
      x: COURSE_HUB.x + Math.cos(angle) * 252,
      y: COURSE_HUB.y + Math.sin(angle) * 252,
      fixed: true,
    });
  });

  topNodes.forEach((topNode) => {
    const angle = topAngles.get(topNode.id) || -Math.PI / 2;
    const children = visibleNodes.filter((node) => node.level === 2 && node.parentId === topNode.id);
    const spread = Math.min(sectorWidth * 0.72, Math.max(0.28, children.length * 0.16));
    children.forEach((child, index) => {
      const childAngle = angle + spreadOffset(children.length, index, spread);
      secondAngles.set(child.id, childAngle);
      positions.set(child.id, {
        x: COURSE_HUB.x + Math.cos(childAngle) * 435,
        y: COURSE_HUB.y + Math.sin(childAngle) * 435,
        fixed: true,
      });
    });
  });

  visibleNodes
    .filter((node) => node.level === 2)
    .forEach((secondNode) => {
      const angle = secondAngles.get(secondNode.id) || topAngles.get(secondNode.parentId) || -Math.PI / 2;
      const children = visibleNodes.filter((node) => node.level === 3 && node.parentId === secondNode.id);
      const spread = Math.min(0.42, Math.max(0.14, children.length * 0.11));
      children.forEach((child, index) => {
        const childAngle = angle + spreadOffset(children.length, index, spread);
        positions.set(child.id, {
          x: COURSE_HUB.x + Math.cos(childAngle) * 615,
          y: COURSE_HUB.y + Math.sin(childAngle) * 615,
          fixed: true,
        });
      });
    });

  visibleNodes.forEach((node) => {
    const point = positions.get(node.id);
    if (!point) return;
    point.x = clamp(point.x, 84, VIEW_WIDTH - 84);
    point.y = clamp(point.y, 58, VIEW_HEIGHT - 78);
  });

  return positions;
}

function computeRingLayoutV2(visibleNodes) {
  const positions = new Map();
  const visibleIds = new Set(visibleNodes.map((node) => node.id));
  const topNodes = graph.topNodes.filter((node) => visibleIds.has(node.id));
  const count = topNodes.length || 1;
  const sectorWidth = (Math.PI * 2) / count;
  const ringCenter = { ...COURSE_HUB };
  const startAngle = -Math.PI / 2;
  const topRadius = 246;
  const secondRadius = 476;
  const thirdRadius = 650;
  const sectorGap = Math.min(0.32, sectorWidth * 0.28);
  const usableSector = Math.max(0.54, sectorWidth - sectorGap);
  const topAngles = new Map();
  const secondAngles = new Map();

  topNodes.forEach((node, index) => {
    const angle = startAngle + sectorWidth * index;
    topAngles.set(node.id, angle);
    positions.set(node.id, {
      x: ringCenter.x + Math.cos(angle) * topRadius,
      y: ringCenter.y + Math.sin(angle) * topRadius,
      fixed: true,
    });

    const children = visibleNodes.filter((item) => item.level === 2 && item.parentId === node.id);
    const spread = Math.min(usableSector * 0.72, Math.max(0.22, 0.1 + children.length * 0.09));
    children.forEach((child, childIndex) => {
      const childAngle = angle + spreadOffset(children.length, childIndex, spread);
      secondAngles.set(child.id, childAngle);
      positions.set(child.id, {
        x: ringCenter.x + Math.cos(childAngle) * secondRadius,
        y: ringCenter.y + Math.sin(childAngle) * secondRadius,
        fixed: true,
      });

    });
  });

  visibleNodes
    .filter((item) => item.level === 2)
    .forEach((secondNode) => {
      const parentAngle = secondAngles.get(secondNode.id) ?? topAngles.get(secondNode.parentId) ?? startAngle;
      const thirdChildren = visibleNodes.filter((item) => item.level === 3 && item.parentId === secondNode.id);
      if (!thirdChildren.length) return;
      const thirdSpread = Math.min(0.34, Math.max(0.16, 0.08 + thirdChildren.length * 0.06));
      thirdChildren.forEach((grandChild, grandChildIndex) => {
        const grandChildAngle = parentAngle + spreadOffset(thirdChildren.length, grandChildIndex, thirdSpread);
        positions.set(grandChild.id, {
          x: ringCenter.x + Math.cos(grandChildAngle) * thirdRadius,
          y: ringCenter.y + Math.sin(grandChildAngle) * thirdRadius,
          fixed: true,
        });
      });
    });

  visibleNodes.forEach((node) => {
    const point = positions.get(node.id);
    if (!point) return;
    const nextPoint = clampPointToModeBounds(point, "ring");
    point.x = nextPoint.x;
    point.y = nextPoint.y;
  });

  return applyManualLayoutOverrides(positions, visibleNodes, "ring");
}

function computeLayout(visibleNodes) {
  if (state.mode === "ring") return computeRingLayoutV2(visibleNodes);
  const positions = computeTopPositions(graph.topNodes);
  const basePositions = new Map(positions);
  const visibleTopIds = new Set(visibleNodes.filter((node) => node.level === 1).map((node) => node.id));
  const secondNodes = visibleNodes.filter((node) => node.level === 2);
  const thirdNodes = visibleNodes.filter((node) => node.level === 3);

  graph.topNodes.forEach((topNode) => {
    if (!visibleTopIds.has(topNode.id)) return;
    const topPosition = positions.get(topNode.id);
    const children = secondNodes.filter((node) => node.parentId === topNode.id);
    const inwardAngle = Math.atan2(CANVAS_CENTER.y - topPosition.y, CANVAS_CENTER.x - topPosition.x);
    const spread = Math.min(1.7, Math.max(0.8, children.length * 0.44));
    children.forEach((child, index) => {
      const angle = inwardAngle + spreadOffset(children.length, index, spread);
      const point = {
        x: topPosition.x + Math.cos(angle) * 188,
        y: topPosition.y + Math.sin(angle) * 188,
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
      const point = {
        x: secondPosition.x + Math.cos(angle) * 134,
        y: secondPosition.y + Math.sin(angle) * 134,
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
      position.x = clamp(position.x, 110, VIEW_WIDTH - 110);
      position.y = clamp(position.y, 70, VIEW_HEIGHT - 110);
    });

    orderedNodes
      .filter((node) => node.parentId)
      .forEach((node) => {
        const childPos = positions.get(node.id);
        const parentPos = positions.get(node.parentId);
        if (!childPos || !parentPos) return;
        const dx = parentPos.x - childPos.x;
        const dy = parentPos.y - childPos.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const targetDistance = node.level === 2 ? 186 : 132;
        const delta = dist - targetDistance;
        const force = delta * 0.032;
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        if (!childPos.fixed) {
          childPos.x += fx;
          childPos.y += fy;
        }
        if (!parentPos.fixed) {
          parentPos.x -= fx * 0.22;
          parentPos.y -= fy * 0.22;
        }
      });
  }

  return applyManualLayoutOverrides(positions, visibleNodes, state.mode);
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

  const start = pointOnNodeBoundary(fromNode, from, to);
  const end = pointOnNodeBoundary(toNode, to, from);
  const normal = { x: -dy / distance, y: dx / distance };
  if (state.mode === "ring" && edge.type === "hierarchy") {
    const midpoint = {
      x: (start.x + end.x) / 2,
      y: (start.y + end.y) / 2,
    };
    const radialVector = {
      x: midpoint.x - COURSE_HUB.x,
      y: midpoint.y - COURSE_HUB.y,
    };
    const radialLength = Math.hypot(radialVector.x, radialVector.y) || 1;
    const radialUnit = {
      x: radialVector.x / radialLength,
      y: radialVector.y / radialLength,
    };
    const tangent = {
      x: -radialUnit.y,
      y: radialUnit.x,
    };
    const tangentSign = normal.x * tangent.x + normal.y * tangent.y >= 0 ? 1 : -1;
    const curvature =
      fromNode.level >= 2 || toNode.level >= 3
        ? Math.min(14, Math.max(7, distance * 0.035))
        : Math.min(20, Math.max(10, distance * 0.05));
    const control = {
      x: midpoint.x + tangent.x * curvature * tangentSign,
      y: midpoint.y + tangent.y * curvature * tangentSign,
    };
    return {
      path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    };
  }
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
  const hasPpt = asArray(node.docs).some(hasResourceUrl);
  const hasSim = asArray(node.sims).some(hasResourceUrl);
  const hasQuiz = asArray(node.quizzes).some(hasResourceUrl);
  return [
    hasPpt ? { label: "P", title: "璇剧▼璧勬簮", className: "resource-badge--ppt" } : null,
    hasSim ? { label: "V", title: "铏氭嫙浠跨湡瀹為獙", className: "resource-badge--sim" } : null,
    hasQuiz ? { label: "T", title: "鐭ヨ瘑鐐规祴璇?, className: "resource-badge--test" } : null",
  ].filter(Boolean);
}

function appendNodeResourceBadges(group, node) {
  const badges = getNodeResourceBadges(node);
  if (!badges.length) return;

  const radius = getNodeVisualRadius(node);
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

async function persistNodeLayout(mode, nodeId, position) {
  const bucket = getManualLayoutBucket(mode);
  bucket[nodeId] = {
    x: Math.round(position.x * 10) / 10,
    y: Math.round(position.y * 10) / 10,
  };
  try {
    const payload = await apiFetch("/api/node-layouts", {
      method: "PUT",
      body: JSON.stringify({
        mode: getLayoutModeKey(mode),
        nodeId,
        x: bucket[nodeId].x,
        y: bucket[nodeId].y,
      }),
    });
    state.nodeLayouts = normalizeNodeLayouts(payload?.nodeLayouts);
  } catch (error) {
    console.error(error);
  }
}

function endNodeDrag(event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag.group.classList.remove("is-dragging");
  drag.group.releasePointerCapture?.(drag.pointerId);
  window.removeEventListener("pointermove", handleNodeDrag);
  window.removeEventListener("pointerup", endNodeDrag);
  window.removeEventListener("pointercancel", endNodeDrag);
  state.drag = null;

  if (!drag.moved) {
    onNodeClick(drag.nodeId);
    return;
  }

  const point = scene.positions.get(drag.nodeId);
  if (point) {
    persistNodeLayout(drag.mode, drag.nodeId, point);
  }
}

function handleNodeDrag(event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const bounds = svg.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;

  const viewBox = svg.viewBox.baseVal;
  const scaleX = viewBox.width / bounds.width;
  const scaleY = viewBox.height / bounds.height;
  const dx = (event.clientX - drag.startClientX) * scaleX;
  const dy = (event.clientY - drag.startClientY) * scaleY;
  const moved = Math.abs(dx) > 3 || Math.abs(dy) > 3;
  drag.moved = drag.moved || moved;

  const point = scene.positions.get(drag.nodeId);
  const sceneNode = scene.nodes.find((item) => item.node.id === drag.nodeId);
  if (!point || !sceneNode) return;

  const nextPoint = clampPointToModeBounds(
    {
      x: drag.origin.x + dx,
      y: drag.origin.y + dy,
      fixed: true,
      manual: true,
    },
    drag.mode,
  );
  point.x = nextPoint.x;
  point.y = nextPoint.y;
  sceneNode.basePosition = point;
  updateDynamicScene();
}

function bindNodeInteraction(group, node) {
  if (!canDragGraphNodes()) {
    group.addEventListener("click", () => onNodeClick(node.id));
    return;
  }

  group.classList.add("is-draggable");
  group.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    const point = scene.positions.get(node.id);
    if (!point) return;
    event.preventDefault();
    state.drag = {
      pointerId: event.pointerId,
      nodeId: node.id,
      group,
      mode: state.mode,
      startClientX: event.clientX,
      startClientY: event.clientY,
      origin: { x: point.x, y: point.y },
      moved: false,
    };
    group.classList.add("is-dragging");
    group.setPointerCapture?.(event.pointerId);
    window.addEventListener("pointermove", handleNodeDrag);
    window.addEventListener("pointerup", endNodeDrag);
    window.addEventListener("pointercancel", endNodeDrag);
  });
}

function renderGraph() {
  const visibleIds = getVisibleNodeIds();
  const selectionContext = getSelectionContext();
  const hiddenRelationNodeIds = getRelationNodeIdsByHiddenFilters();
  const visibleNodes = graph.nodes.filter((node) => visibleIds.has(node.id));
  const visibleEdges = graph.edges.filter(
    (edge) => visibleIds.has(edge.from) && visibleIds.has(edge.to) && isEdgeRelationVisible(edge),
  );
  const graphEdges = state.mode === "ring" ? visibleEdges.filter((edge) => edge.type === "hierarchy") : visibleEdges;
  const positions = computeLayout(visibleNodes);

  svg.setAttribute("viewBox", state.mode === "ring" ? "0 0 1600 1600" : "0 0 1600 1080");
  graphViewport?.classList.toggle("is-ring", state.mode === "ring");
  svg.classList.toggle("is-ring", state.mode === "ring");

  svg.innerHTML = "";
  scene.positions = positions;
  scene.nodes = [];
  scene.edges = [];
  scene.hubEdges = [];

  const defs = createSvgElement("defs");
  buildMarkers(defs);
  svg.appendChild(defs);

  svg.appendChild(
    createSvgElement("rect", {
      x: 18,
      y: 8,
      width: VIEW_WIDTH - 36,
      height: state.mode === "ring" ? 1564 : VIEW_HEIGHT - 16,
      rx: 28,
      fill: "rgba(255,255,255,0.48)",
      stroke: "rgba(35,90,166,0.08)",
      "stroke-width": 2,
    }),
  );

  if (state.mode === "ring") {
    const hubEdgeGroup = createSvgElement("g", { class: "course-hub-edges" });
    graph.topNodes
      .filter((node) => positions.has(node.id))
      .forEach((node) => {
        const position = positions.get(node.id);
        const paletteIndex = Math.abs(Number(node.branchIndex) || 0) % RING_BRANCH_PALETTE.length;
        const angle = Math.atan2(position.y - COURSE_HUB.y, position.x - COURSE_HUB.x);
        const startRadius = 72;
        const start = {
          x: COURSE_HUB.x + Math.cos(angle) * startRadius,
          y: COURSE_HUB.y + Math.sin(angle) * startRadius,
        };
        const end = pointOnNodeBoundary(node, position, COURSE_HUB);
        const tangent = { x: -Math.sin(angle), y: Math.cos(angle) };
        const curve = 16;
        const midRadius = (startRadius + Math.hypot(end.x - COURSE_HUB.x, end.y - COURSE_HUB.y)) / 2;
        const control = {
          x: COURSE_HUB.x + Math.cos(angle) * midRadius + tangent.x * curve,
          y: COURSE_HUB.y + Math.sin(angle) * midRadius + tangent.y * curve,
        };
        const edgePath = createSvgElement("path", {
          class: `course-hub-edge course-hub-edge--${paletteIndex}`,
          d: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
        });
        hubEdgeGroup.appendChild(edgePath);
        scene.hubEdges.push({ nodeId: node.id, path: edgePath, branchIndex: paletteIndex });
      });
    svg.appendChild(hubEdgeGroup);
  }

  const edgeGroup = createSvgElement("g");
  graphEdges.forEach((edge) => {
    const geometry = edgeGeometry(edge, positions);
    if (!geometry) return;
    const displayState = getEdgeDisplayState(edge, selectionContext);
    const ringBranchIndex = state.mode === "ring" ? getRingBranchIndexForEdge(edge) : null;
    const path = createSvgElement("path", {
      d: geometry.path,
      class: `${state.mode === "ring" ? `edge edge--ring-hierarchy edge--ring-branch-${ringBranchIndex}` : `edge edge--${edge.type}`}${displayState.active ? " is-active" : ""}${displayState.faded ? " is-faded" : ""}`,
    });
    edgeGroup.appendChild(path);
    let flow = null;
    if (state.mode !== "ring") {
      flow = createEdgeFlowElement(edge, geometry.path, displayState);
      edgeGroup.appendChild(flow);
    }
    scene.edges.push({ edge, path, flow });
  });
  svg.appendChild(edgeGroup);

  const nodeGroup = createSvgElement("g");
  if (state.mode === "ring") {
    const hubGroup = createSvgElement("g", {
      class: "course-hub",
      transform: `translate(${COURSE_HUB.x} ${COURSE_HUB.y})`,
    });
    hubGroup.appendChild(createSvgElement("circle", { class: "course-hub__glow", r: 86 }));
    hubGroup.appendChild(
      createSvgElement("circle", {
        class: "course-hub__circle",
        r: 74,
        fill: "#4657e2",
        stroke: "#d5ddff",
        "stroke-width": 5,
      }),
    );
    const hubText = createSvgElement("text", { class: "course-hub__text" });
    hubText.textContent = COURSE_HUB_LABEL;
    hubGroup.appendChild(hubText);
    hubGroup.addEventListener("click", () => {
      state.selectedId = null;
      renderAll();
    });
    nodeGroup.appendChild(hubGroup);
  }
  visibleNodes.forEach((node) => {
    const position = positions.get(node.id);
    if (!position) return;
    const displayState = getNodeDisplayState(node.id, selectionContext);
    const filterMuted = hiddenRelationNodeIds.has(node.id) && state.selectedId !== node.id && !displayState.related;
    const nodeStyle = getNodeVisualStyle(node);

    const group = createSvgElement("g", {
      class: `node-group${state.mode === "ring" ? ` node-group--ring node-group--ring-l${node.level}` : ""}${state.selectedId === node.id ? " is-selected" : ""}${displayState.related ? " is-related" : ""}${displayState.faded ? " is-faded" : ""}${filterMuted ? " is-filter-muted" : ""}`,
      transform: `translate(${position.x} ${position.y})`,
      "data-id": node.id,
    });

    const nodeShape = getNodeShape(node);
    group.appendChild(
      createSvgElement("ellipse", {
        class: "node-shine",
        cx: node.level === 1 ? -16 : -10,
        cy: node.level === 1 ? -18 : -13,
        rx: node.level === 1 ? 22 : 14,
        ry: node.level === 1 ? 12 : 9,
      }),
    );

    if (nodeShape.type === "rect") {
      const rectClass = state.mode === "ring" && node.level === 1 ? "node-circle node-square" : "node-circle node-pill";
      group.appendChild(
        createSvgElement("rect", {
          class: "node-pill-glow",
          x: -nodeShape.width / 2 - 6,
          y: -nodeShape.height / 2 - 6,
          width: nodeShape.width + 12,
          height: nodeShape.height + 12,
          rx: nodeShape.radius + 8,
        }),
      );
      group.appendChild(
        createSvgElement("rect", {
          class: rectClass,
          x: -nodeShape.width / 2,
          y: -nodeShape.height / 2,
          width: nodeShape.width,
          height: nodeShape.height,
          rx: nodeShape.radius,
          fill: nodeStyle.fill,
          stroke: nodeStyle.stroke,
          "stroke-width": node.level === 1 ? 4 : 3.4,
        }),
      );
    } else if (nodeShape.type === "bevel") {
      const glowPath = createBevelPath(nodeShape.width + 12, nodeShape.height + 12, nodeShape.chamfer + 4);
      const bodyPath = createBevelPath(nodeShape.width, nodeShape.height, nodeShape.chamfer);
      group.appendChild(
        createSvgElement("path", {
          class: "node-square-glow",
          d: glowPath,
        }),
      );
      group.appendChild(
        createSvgElement("path", {
          class: "node-circle node-square",
          d: bodyPath,
          fill: nodeStyle.fill,
          stroke: nodeStyle.stroke,
          "stroke-width": state.mode === "ring" ? 3.2 : 3.6,
        }),
      );
    } else {
      if (state.mode === "ring" && node.level === 3) {
        group.appendChild(
          createSvgElement("circle", {
            class: "node-ring-halo",
            r: nodeShape.radius + 7,
            fill: nodeStyle.halo,
          }),
        );
      }
      group.appendChild(
        createSvgElement("circle", {
          class: "node-circle",
          r: nodeShape.radius,
          fill: nodeStyle.fill,
          stroke: nodeStyle.stroke,
          "stroke-width": state.mode === "ring" && node.level === 3 ? 2.6 : node.level === 1 ? 4 : 3.4,
        }),
      );
    }

    if (state.mode === "ring" && node.level === 3) {
      const angle = Math.atan2(position.y - COURSE_HUB.y, position.x - COURSE_HUB.x);
      const connectorStartRadius = getNodeShape(node).radius + 4;
      const connectorEndRadius = getNodeShape(node).radius + 24;
      const labelRadius = getNodeShape(node).radius + 34;
      const anchor = Math.cos(angle) > 0.2 ? "start" : Math.cos(angle) < -0.2 ? "end" : "middle";
      const labelX = Math.cos(angle) * labelRadius;
      const labelY = Math.sin(angle) * labelRadius;
      group.appendChild(
        createSvgElement("line", {
          class: "node-label-line",
          x1: Math.cos(angle) * connectorStartRadius,
          y1: Math.sin(angle) * connectorStartRadius,
          x2: Math.cos(angle) * connectorEndRadius,
          y2: Math.sin(angle) * connectorEndRadius,
        }),
      );
      const lines = getNodeLabelLines(node);
      lines.forEach((line, index) => {
        const text = createSvgElement("text", {
          class: "node-text node-text--ring-l3",
          x: labelX + (anchor === "start" ? 4 : anchor === "end" ? -4 : 0),
          y: labelY + (index - (lines.length - 1) / 2) * 15,
          fill: nodeStyle.text,
          "text-anchor": anchor,
        });
        text.textContent = line;
        group.appendChild(text);
      });
    } else {
      const lines = getNodeLabelLines(node);
      lines.forEach((line, index) => {
        const text = createSvgElement("text", {
          class: `node-text ${
            state.mode === "ring" && node.level === 1
              ? "node-text--ring-l1"
              : state.mode === "ring" && node.level === 2
                ? "node-text--ring-l2"
                : textClass(node.level)
          }`,
          y:
            (index - (lines.length - 1) / 2) *
            (state.mode === "ring" && node.level === 1 ? 22 : state.mode === "ring" && node.level === 2 ? 18 : node.level === 1 ? 26 : node.level === 2 ? 21 : 18),
          fill: nodeStyle.text,
        });
        text.textContent = line;
        group.appendChild(text);
      });
    }

    if (!(state.mode === "ring" && node.level === 3)) {
      appendNodeResourceBadges(group, node);
    }

    if (state.mode === "ring" && node.level === 2 && node.children.length) {
      const expanded = getExpandedSecondNodeId() === node.id;
      const badgeOffsetX = nodeShape.type === "bevel" ? nodeShape.width / 2 - 8 : getNodeVisualRadius(node) - 4;
      const badgeOffsetY = nodeShape.type === "bevel" ? -nodeShape.height / 2 + 8 : -(getNodeVisualRadius(node) - 4);
      group.appendChild(
        createSvgElement("circle", {
          class: "expand-badge",
          cx: badgeOffsetX,
          cy: badgeOffsetY,
          r: 12,
        }),
      );
      const badgeText = createSvgElement("text", {
        class: "expand-text",
        x: badgeOffsetX,
        y: badgeOffsetY,
      });
      badgeText.textContent = expanded ? "-" : "+";
      group.appendChild(badgeText);
    }

    bindNodeInteraction(group, node);
    nodeGroup.appendChild(group);
    scene.nodes.push({ node, group, basePosition: position });
  });
  svg.appendChild(nodeGroup);
  updateDynamicScene();
}

function getAnimatedPosition(node, basePosition) {
  if (state.drag?.nodeId === node.id) {
    return {
      x: basePosition.x,
      y: basePosition.y,
      scale: 1.03,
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
    path.setAttribute("d", geometry.path);
    if (path.classList.contains("is-active")) {
      path.style.strokeDashoffset = `${-(state.animationTime / 24) % 240}`;
    } else {
      path.style.strokeDashoffset = "0";
    }
    if (flow) {
      flow.dataset.path = geometry.path;
      let totalLength = 0;
      try {
        totalLength = path.getTotalLength();
      } catch {
        totalLength = 0;
      }
      if (totalLength > 0) {
        const phase = Number(flow.dataset.phase || 0);
        const speed = Number(flow.dataset.speed || 0.00018);
        const progress = ((state.animationTime * speed + phase) % 1) * totalLength;
        const currentPoint = path.getPointAtLength(progress);
        const nextPoint = path.getPointAtLength(Math.min(totalLength, progress + 1));
        const angle = (Math.atan2(nextPoint.y - currentPoint.y, nextPoint.x - currentPoint.x) * 180) / Math.PI;
        flow.setAttribute("transform", `translate(${currentPoint.x} ${currentPoint.y}) rotate(${angle})`);
      }
    }
  });

  scene.hubEdges.forEach(({ nodeId, path }) => {
    const position = animatedPositions.get(nodeId);
    const node = graph.nodeById.get(nodeId);
    if (!position || !node) return;
    const angle = Math.atan2(position.y - COURSE_HUB.y, position.x - COURSE_HUB.x);
    const startRadius = 72;
    const start = {
      x: COURSE_HUB.x + Math.cos(angle) * startRadius,
      y: COURSE_HUB.y + Math.sin(angle) * startRadius,
    };
    const end = pointOnNodeBoundary(node, position, COURSE_HUB);
    const tangent = { x: -Math.sin(angle), y: Math.cos(angle) };
    const curve = 16;
    const midRadius = (startRadius + Math.hypot(end.x - COURSE_HUB.x, end.y - COURSE_HUB.y)) / 2;
    const control = {
      x: COURSE_HUB.x + Math.cos(angle) * midRadius + tangent.x * curve,
      y: COURSE_HUB.y + Math.sin(angle) * midRadius + tangent.y * curve,
    };
    path.setAttribute("d", `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`);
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
                      <span>鍙€夋嫨娴忚鍣ㄦ墦寮€锛屾垨璋冪敤鏈満 Office 杞欢鎵撳紑</span>
                    </span>
                    <div class="resource-link__actions">
                      <button class="mini-btn" type="button" data-action="open-resource" data-open-mode="browser" data-node-id="${escapeHtml(node.id)}" data-resource-index="${index}" data-resource-kind="${escapeHtml(typeLabel)}">娴忚鍣ㄦ墦寮€</button>
                      <button class="mini-btn" type="button" data-action="open-resource" data-open-mode="office" data-node-id="${escapeHtml(node.id)}" data-resource-index="${index}" data-resource-kind="${escapeHtml(typeLabel)}">Office鎵撳紑</button>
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
                    <span>${escapeHtml(typeLabel === TEXT.sim ? "鐐瑰嚮鍚庡皢鍦ㄦ柊绐楀彛鎵撳紑瀹為獙椤甸潰" : "鐐瑰嚮鍚庢墦寮€鏂囨。璧勬簮")}</span>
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
    .replace(/[锛屻€傦紱锛氥€佲€溾€濃€樷€欙紙锛?)銆愩€戙€娿€?.;:!?/\\|\r\n\t]/g, " ")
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
    feedback: `鍩轰簬鏈湴瑙勫垯璇勫垎锛氬瓧鏁?${wordCount}锛涘尮閰嶅埌鍏抽敭璇?${matchedKeywords.length} 涓紱浣撶幇鐞嗚В鐩稿叧琛ㄨ揪 ${coreMatches.length} 澶勩€俙,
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
    throw new Error("??? AI ????????????????? API Key?");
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
    throw new Error("AI ??????????????????????? API Key ?????");
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`AI ???????${response.status}??${detail.slice(0, 220)}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content || data?.output_text || data?.content?.[0]?.text || "";
  if (!content) {
    throw new Error("AI ?????????");
  }
  return { content, model: config.model };
}

async function scoreReflection(reflection, { forceAI = false } = {}) {
  const node = graph.nodeById.get(reflection.nodeId) || null;
  const heuristic = heuristicScore(reflection, node);
  const config = getAIConfig();
  const canUseAI = Boolean(config.baseUrl && config.model && config.apiKey);

  if (!canUseAI && !forceAI) return heuristic;
  if (!canUseAI && forceAI) throw new Error("???? AI ?????");

  const prompt = `
????????????????????????????????
?????
1. ???????0-30??
2. ???????????????0-35??
3. ?????????0-35??

????? JSON????? JSON ?????????????
{
  "lengthScore": 0,
  "relevanceScore": 0,
  "understandingScore": 0,
  "totalScore": 0,
  "feedback": "???20????"
}

????${reflection.nodeName}
?????${reflection.simName}
??????${node?.description || reflection.nodeDescription || ""}
?????${node?.objective || ""}
?????${reflection.content}
`;

  const result = await callAI(
    [
      { role: "system", content: "????????????????????????????????" },
      { role: "user", content: prompt },
    ],
    { temperature: 0.1 },
  );

  const parsed = extractJsonObject(result.content);
  if (!parsed) throw new Error("AI ???????? JSON?");

  return {
    totalScore: clamp(Number(parsed.totalScore) || heuristic.totalScore, 0, 100),
    lengthScore: clamp(Number(parsed.lengthScore) || heuristic.lengthScore, 0, 30),
    relevanceScore: clamp(Number(parsed.relevanceScore) || heuristic.relevanceScore, 0, 35),
    understandingScore: clamp(Number(parsed.understandingScore) || heuristic.understandingScore, 0, 35),
    feedback: String(parsed.feedback || "").trim() || "AI ??????",
    source: `ai:${result.model}`,
    wordCount: heuristic.wordCount,
  };
}

function renderStudentReflectionSection(node, user) {
  const openedSims = getOpenedSimsForNode(node.id, user.id);
  const openedSimUrls = new Set(openedSims.map((item) => item.simUrl));
  const availableSims = node.sims.filter((sim) => openedSimUrls.has(sim.url));
  const personalReflections = getNodeReflections(node.id).filter((item) => item.userId === user.id);

  const optionsHtml = availableSims
    .map((sim) => `<option value="${escapeHtml(sim.url)}">${escapeHtml(sim.name)}</option>`)
    .join("");

  const listHtml = personalReflections.length
    ? personalReflections.map((item) => {
        const scoreText = item.score?.totalScore ? `??? ${item.score.totalScore} ?` : "???";
        return `
          <article class="reflection-item">
            <div class="reflection-item__head">
              <strong>${escapeHtml(item.simName)}</strong>
              <span class="score-pill">${escapeHtml(scoreText)}</span>
            </div>
            <div class="reflection-item__meta">?????${escapeHtml(formatDate(item.createdAt))}</div>
            <p>${escapeHtml(item.content)}</p>
          </article>
        `;
      }).join("")
    : '<p class="empty-state">???????????????</p>';

  return `
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
      ${availableSims.length
        ? '<p class="muted-note">???????????????????????????</p>'
        : '<p class="muted-note">?????????????????????????</p>'}
      <div class="reflection-form">
        <label class="field">
          <span>????</span>
          <select class="reflection-sim-select">
            <option value="">?????</option>
            ${optionsHtml}
          </select>
        </label>
        <label class="field">
          <span>????</span>
          <textarea class="reflection-textarea" rows="5" placeholder="?????????????????????"></textarea>
        </label>
        <div class="row-actions">
          <button class="primary-btn" type="button" data-action="submit-reflection" ${availableSims.length ? '' : 'disabled'}>????</button>
        </div>
      </div>
      <div class="student-reflection-list">
        <h4>???????</h4>
        ${listHtml}
      </div>
    </div>
  `;
}

function renderTeacherReflectionSection(node) {
  const reflections = getNodeReflections(node.id);
  const listHtml = reflections.length
    ? reflections.map((item) => {
        const studentLabel = `${item.studentName || '?????'} / ${item.className || '?????'}`;
        const scoreText = item.score?.totalScore ? `${item.score.totalScore} ?` : '???';
        return `
          <article class="teacher-record">
            <div class="teacher-record__head">
              <strong>${escapeHtml(studentLabel)}</strong>
              <span class="score-pill">${escapeHtml(scoreText)}</span>
            </div>
            <div class="teacher-record__meta">???${escapeHtml(item.studentId || '???')} ? ?????${escapeHtml(formatDate(item.createdAt))}</div>
            <p>${escapeHtml(item.content)}</p>
          </article>
        `;
      }).join("")
    : '<p class="empty-state">?????????????????</p>';

  return `
    <div class="detail-block">
      <h3>${escapeHtml(TEXT.reflectionTitle)}</h3>
      <div class="teacher-reflection-list">
        ${listHtml}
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
          ? `<p class="empty-state">璇峰厛鐧诲綍銆傚鐢熺櫥褰曞悗鍙湪瀹屾垚瀹為獙鍚庢彁浜ゅ績寰楋紝鏁欏笀鐧诲綍鍚庡彲鏌ョ湅姹囨€汇€佽嚜鍔ㄨ瘎鍒嗗苟瀵煎嚭鎴愮哗銆?/p>`
          : `<p class="empty-state">璇ョ煡璇嗙偣鏆傛棤铏氭嫙浠跨湡瀹為獙涓庡績寰楁彁浜ゅ叆鍙ｃ€?/p>`
      }
    </div>
  `;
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

function normalizeAIText(value) {
  const replacements = {
    "脦卤": "伪",
    "脦虏": "尾",
    "脦鲁": "纬",
    "脦麓": "未",
    "脦碌": "蔚",
    "脦禄": "位",
    "脦录": "渭",
    "脧鈧?: "蟺"",
    "脧茠": "蟽",
    "脧鈥?: "蠅"",
    "脦漏": "惟",
    "芒鈥奥?: "鈮?,
    "芒鈥奥?: "鈮?,
    "芒鈥八?: "鈮?,
    "芒鈥?": "鈮?",
    "脙鈥?: "脳"",
    "脗路": "路",
    "脗碌": "渭",
    "脗掳": "掳",
  };
  return String(value ?? "").replace(/脦卤|脦虏|脦鲁|脦麓|脦碌|脦禄|脦录|脧鈧瑋脧茠|脧鈥皘脦漏|芒鈥奥芒鈥奥芒鈥八唡芒鈥?|脙鈥攟脗路|脗碌|脗掳/g, (match) => replacements[match] || match);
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
    .replace(/^\d+\.\s+\*\*楂橀鐢ㄦ埛鍒嗘瀽.*$/gim, "$&")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

function renderFormulaHtml(formula) {
  const commands = {
    alpha: "伪",
    beta: "尾",
    gamma: "纬",
    delta: "未",
    epsilon: "蔚",
    lambda: "位",
    mu: "渭",
    pi: "蟺",
    sigma: "蟽",
    omega: "蠅",
    Omega: "惟",
    times: "脳",
    cdot: "路",
    le: "鈮?",
    ge: "鈮?",
    neq: "鈮?",
    approx: "鈮?",
    infty: "鈭?",
    degree: "掳",
    propto: "鈭?",
    partial: "鈭?",
    nabla: "鈭?",
    to: "鈫?",
    rightarrow: "鈫?",
    leftarrow: "鈫?",
    pm: "卤",
    mp: "鈭?",
    sum: "危",
    prod: "螤",
    int: "鈭?",
  };
  let html = escapeHtml(sanitizeAIOutput(formula || "")).replace(/&nbsp;/g, " ");

  for (let loop = 0; loop < 6; loop += 1) {
    const next = html
      .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, (_, top, bottom) => `<span class="math-frac"><span>${renderFormulaHtml(top).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span><span>${renderFormulaHtml(bottom).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span></span>`)
      .replace(/\\sqrt\{([^{}]+)\}/g, (_, inner) => `<span class="math-sqrt">鈭?span>${renderFormulaHtml(inner).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span></span>`)
      .replace(/\\(?:boldsymbol|mathbf|mathrm|operatorname|text)\{([^{}]+)\}/g, (_, inner) => `<span class="math-strong">${renderFormulaHtml(inner).replace(/^<span class="math-formula">|<\/span>$/g, "")}</span>`)
      .replace(/\\left/g, "")
      .replace(/\\right/g, "")
      .replace(/\\,/g, " ")
      .replace(/\\!/g, "")
      .replace(/\\cdot/g, "路")
      .replace(/\\times/g, "脳")
      .replace(/\\propto/g", "鈭?)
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
    .replace(/_([A-Za-z0-9+\-伪-蠅螒-惟]+)/g, "<sub>$1</sub>")
    .replace(/\^([A-Za-z0-9+\-伪-蠅螒-惟]+)/g, "<sup>$1</sup>")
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
    .replace(/^- (.*)$/gm, "鈥?$1")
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
    return isOpen ? '<div class="ai-thinking-indicator">AI ??????</div>' : "";
  }
  return `
    <details class="ai-reasoning"${isOpen ? " open" : ""}>
      <summary>${isOpen ? "??????????????" : "???????????????"}</summary>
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
    aiChatLog.innerHTML = `<div class="chat-bubble chat-bubble--assistant">鎮ㄥソ锛屾垜鏄€婇珮鐢靛帇鎶€鏈€嬭绋?AI 鍔╂暀銆傝繖閲屾槸鏂扮殑绌虹櫧瀵硅瘽锛屾偍鍙互鍥寸粫褰撳墠鐭ヨ瘑鐐广€佸疄楠岃繃绋嬨€佺悊璁虹悊瑙ｆ垨浣滀笟鐤戦棶鍚戞垜鎻愰棶銆?{modeText}</div>`;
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
  state.selectedId = null;
  state.expandedSecond.clear();
  focusModeBtn.classList.add("is-active");
  overviewModeBtn.classList.remove("is-active");
  ringModeBtn?.classList.remove("is-active");
}

function onNodeClick(nodeId) {
  const node = graph.nodeById.get(nodeId);
  if (!node) return;
  state.selectedId = nodeId;
  if (node.level === 2) {
    state.expandedSecond = new Set([node.id]);
  } else if (node.level === 3 && node.parentId) {
    state.expandedSecond = new Set([node.parentId]);
  } else {
    state.expandedSecond.clear();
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
  ringModeBtn?.classList.toggle("is-active", mode === "ring");
  if (state.selectedId && !graph.nodeById.has(state.selectedId)) state.selectedId = null;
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
  renderRelationFilterButtons();
  renderGraph();
  renderDetails();
  renderTeacherPanel();
}

function formatCsvValue(value) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function exportScores(reflections, filename) {
  const lines = [
    ["??", "??", "??", "???", "??", "????", "??", "??", "??????", "????", "????", "??"]
      .map(formatCsvValue)
      .join(","),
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
        .map(formatCsvValue)
        .join(","),
    );
  });

  const blob = new Blob(["﻿" + lines.join("

")], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}

function injectCurrentNodePrompt() {
  const node = getSelectedNode();
  if (!node) {
    setMessage(aiMessage, "??????????", "error");
    return;
  }
  aiQuestionInput.value = `???????${node.name}???????
1. ????
2. ??????
3. ???
4. ????`;
  aiQuestionInput.focus();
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
  focusModeBtn?.addEventListener("click", () => setMode("focus"));
  overviewModeBtn?.addEventListener("click", () => setMode("overview"));
  ringModeBtn?.addEventListener("click", () => setMode("ring"));

  relationFilterButtons.forEach((button) => {
    button.addEventListener("click", () => toggleRelationVisibility(button.dataset.relationToggle || ""));
  });

  loginBtn?.addEventListener("click", () => {
    switchAuthTab("login");
    openModal(authModal);
  });
  registerBtn?.addEventListener("click", () => {
    switchAuthTab("register");
    openModal(authModal);
  });
  logoutBtn?.addEventListener("click", logout);
  aiAssistantBtn?.addEventListener("click", () => {
    renderAIConfig();
    renderAIChat();
    openModal(aiModal);
  });

  authTabLogin?.addEventListener("click", () => switchAuthTab("login"));
  authTabRegister?.addEventListener("click", () => switchAuthTab("register"));
  registerRole?.addEventListener("change", updateRegisterRoleUI);
  loginForm?.addEventListener("submit", handleLogin);
  registerForm?.addEventListener("submit", handleRegister);
  saveAiConfigBtn?.addEventListener("click", saveAISettingsFromForm);
  sendAiQuestionBtn?.addEventListener("click", sendAIQuestion);
  injectNodePromptBtn?.addEventListener("click", injectCurrentNodePrompt);
  scorePendingBtn?.addEventListener("click", scoreAllPendingReflections);
  exportScoresBtn?.addEventListener("click", exportAllScores);
  clearStudentDataBtn?.addEventListener("click", clearStudentData);

  teacherPanel?.addEventListener("click", (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    if (actionButton.dataset.action === "approve-user") approveUser(actionButton.dataset.userId);
    if (actionButton.dataset.action === "reject-user") rejectUser(actionButton.dataset.userId);
  });

  detailPanel?.addEventListener("click", (event) => {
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
      if (button.dataset.closeModal === "forgot-password") closeModal(forgotPasswordModal);
    });
  });

  graphViewport?.addEventListener("mousemove", (event) => {
    if (state.drag) return;
    const bounds = graphViewport.getBoundingClientRect();
    const ratioX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    const ratioY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    state.tilt.x = Math.max(-1, Math.min(1, ratioX));
    state.tilt.y = Math.max(-1, Math.min(1, ratioY));
    updateViewportTilt();
  });

  graphViewport?.addEventListener("mouseleave", () => {
    if (state.drag) return;
    state.tilt.x = 0;
    state.tilt.y = 0;
    updateViewportTilt();
  });

  window.addEventListener("resize", renderGraph);
}

const TOKEN_STORAGE_KEY = "hv_sim_api_token";
let hasBoundEvents = false;

async function apiFetch(path, options = {}) {
  const headers = Object.assign({}, options.headers || {});
  const token = getSession();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body && !headers["Content-Type"]) headers["Content-Type"] = "application/json";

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
      (typeof payload === "string" ? payload : `?????${response.status}?`);
    throw new Error(message);
  }

  return payload;
}

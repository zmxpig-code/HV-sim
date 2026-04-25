const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_WIDTH = 1600;
const VIEW_HEIGHT = 980;
const CANVAS_CENTER = { x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 };

const KEY_TOP_NAME = "\u4E00\u7EA7\u77E5\u8BC6\u70B9\u5185\u5BB9";
const KEY_SECOND_GROUP = "\u4E8C\u7EA7\u77E5\u8BC6\u70B9";
const KEY_SECOND_NAME = "\u4E8C\u7EA7\u77E5\u8BC6\u70B9\u5185\u5BB9";
const KEY_THIRD_GROUP = "\u4E09\u7EA7\u77E5\u8BC6\u70B9";
const KEY_THIRD_NAME = "\u4E09\u7EA7\u77E5\u8BC6\u70B9\u5185\u5BB9";
const KEY_PRE = "\u524D\u7F6E\u77E5\u8BC6\u70B9";
const KEY_POST = "\u540E\u7F6E\u77E5\u8BC6\u70B9";
const KEY_RELATED = "\u5173\u8054\u77E5\u8BC6\u70B9";
const KEY_TAGS = "\u6807\u7B7E";
const KEY_COGNITION = "\u8BA4\u77E5\u7EF4\u5EA6";
const KEY_CATEGORY = "\u5206\u7C7B";
const KEY_OBJECTIVE = "\u6559\u5B66\u76EE\u6807";
const KEY_DESC = "\u77E5\u8BC6\u70B9\u8BF4\u660E";

const TEXT = {
  level1: "\u4E00\u7EA7\u77E5\u8BC6\u70B9",
  level2: "\u4E8C\u7EA7\u77E5\u8BC6\u70B9",
  level3: "\u4E09\u7EA7\u77E5\u8BC6\u70B9",
  noResource: "\u6682\u65E0\u8D44\u6E90\u3002",
  pickNode: "\u8BF7\u9009\u62E9\u77E5\u8BC6\u70B9\u67E5\u770B\u8BE6\u60C5\u3002",
  path: "\u77E5\u8BC6\u70B9\u8DEF\u5F84",
  attr: "\u6559\u5B66\u5C5E\u6027",
  desc: "\u77E5\u8BC6\u70B9\u8BF4\u660E",
  docsTitle: "\u6587\u6863\u8D44\u6E90",
  simsTitle: "\u865A\u62DF\u4EFF\u771F\u5B9E\u9A8C",
  doc: "\u6587\u6863",
  sim: "\u5B9E\u9A8C",
  unmarked: "\u672A\u6807\u6CE8",
  noDesc: "\u6682\u65E0\u8BF4\u660E\u3002",
  cognition: "\u8BA4\u77E5\u7EF4\u5EA6",
  category: "\u5206\u7C7B",
  objective: "\u6559\u5B66\u76EE\u6807",
  resetHint:
    "\u70B9\u51FB\u201C\u9ED8\u8BA4\u6A21\u5F0F\u201D\u53EF\u968F\u65F6\u56DE\u5230\u521D\u59CB\u72B6\u6001\u3002",
};

const svg = document.getElementById("graphSvg");
const graphViewport = document.getElementById("graphViewport");
const focusModeBtn = document.getElementById("focusModeBtn");
const overviewModeBtn = document.getElementById("overviewModeBtn");
const detailPanel = document.getElementById("detailPanel");

const state = {
  mode: "focus",
  expandedTop: new Set(),
  expandedSecond: new Set(),
  selectedId: null,
  tilt: { x: 0, y: 0 },
  animationTime: 0,
};

const scene = {
  positions: new Map(),
  nodes: [],
  edges: [],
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

function normalizeName(value) {
  return String(value ?? "")
    .replace(/\s+/g, "")
    .replace(/^[\uFF1B;\u3001\uFF0C,\u3002.\-]+|[\uFF1B;\u3001\uFF0C,\u3002.\-]+$/g, "")
    .trim();
}

function splitRelationNames(value) {
  return String(value ?? "")
    .replace(/[\r\n]+/g, ";")
    .split(/[\uFF1B;]+/)
    .map((item) => item.trim())
    .filter(Boolean);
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

function resourceHref(url) {
  const value = String(url ?? "").trim();
  if (!value) return "#";
  if (/^(https?:|file:|\/)/i.test(value)) return value;
  return `./${value.replace(/^\.?\//, "").replace(/\\/g, "/")}`;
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

function buildGraph(rawKnowledge) {
  const nodes = [];
  const edges = [];
  const nodeById = new Map();
  const nodeByName = new Map();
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
      topId: topNode ? topNode.id : null,
      children: [],
      tags: splitRelationNames(item?.[KEY_TAGS]),
      cognition: item?.[KEY_COGNITION] || "",
      category: item?.[KEY_CATEGORY] || "",
      objective: item?.[KEY_OBJECTIVE] || "",
      description: item?.[KEY_DESC] || "",
      docs: asArray(item?.docs),
      sims: asArray(item?.sims),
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
    if (!nodeByName.has(normalizeName(name))) nodeByName.set(normalizeName(name), node);
    if (parentNode) parentNode.children.push(node.id);
    return node;
  }

  asArray(rawKnowledge).forEach((topItem, topIndex) => {
    const topNode = addNode(topItem, 1, null, null, topIndex, topIndex);
    topNode.topId = topNode.id;

    asArray(topItem?.[KEY_SECOND_GROUP]).forEach((secondItem, secondIndex) => {
      const secondNode = addNode(secondItem, 2, topNode, topNode, secondIndex, topIndex);
      asArray(secondItem?.[KEY_THIRD_GROUP]).forEach((thirdItem, thirdIndex) => {
        addNode(thirdItem, 3, secondNode, topNode, thirdIndex, topIndex);
      });
    });
  });

  const edgeKeys = new Set();

  function addEdge(fromId, toId, type, label, bidirectional) {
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
      label,
      bidirectional: Boolean(bidirectional),
    });
  }

  nodes.forEach((node) => {
    if (node.parentId) addEdge(node.parentId, node.id, "hierarchy", "hierarchy", false);
  });

  return {
    nodes,
    edges,
    nodeById,
    topNodes: nodes.filter((node) => node.level === 1),
  };
}

const graph = buildGraph(window.HV_SIM_KNOWLEDGE || []);

function spreadOffset(count, index, spread) {
  if (count <= 1) return 0;
  return -spread / 2 + (spread * index) / (count - 1);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getVisibleNodeIds() {
  if (state.mode === "overview") return new Set(graph.nodes.map((node) => node.id));

  const visible = new Set(graph.topNodes.map((node) => node.id));
  state.expandedTop.forEach((topId) => {
    const topNode = graph.nodeById.get(topId);
    if (!topNode) return;
    topNode.children.forEach((childId) => {
      visible.add(childId);
      if (state.expandedSecond.has(childId)) {
        const secondNode = graph.nodeById.get(childId);
        secondNode?.children.forEach((grandChildId) => visible.add(grandChildId));
      }
    });
  });
  return visible;
}

function computeTopPositions(topNodes) {
  const positions = new Map();
  const count = topNodes.length || 1;
  const radiusX = 520;
  const radiusY = 320;
  topNodes.forEach((node, index) => {
    const angle = -Math.PI / 2 + (Math.PI * 2 * index) / count;
    positions.set(node.id, {
      x: CANVAS_CENTER.x + Math.cos(angle) * radiusX,
      y: CANVAS_CENTER.y + Math.sin(angle) * radiusY,
      fixed: true,
    });
  });
  return positions;
}

function computeLayout(visibleNodes) {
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
        x: topPosition.x + Math.cos(angle) * 175,
        y: topPosition.y + Math.sin(angle) * 175,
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
        x: secondPosition.x + Math.cos(angle) * 118,
        y: secondPosition.y + Math.sin(angle) * 118,
        fixed: false,
      };
      positions.set(child.id, point);
      basePositions.set(child.id, { ...point });
    });
  });

  const orderedNodes = visibleNodes.slice();
  const iterations = state.mode === "overview" ? 240 : 140;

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

        const minDist = nodeRadius(a.level) + nodeRadius(b.level) + 26;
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
      position.x = clamp(position.x, 90, VIEW_WIDTH - 90);
      position.y = clamp(position.y, 90, VIEW_HEIGHT - 90);
    });
  }

  return positions;
}

function quadraticPoint(start, control, end, t) {
  const oneMinusT = 1 - t;
  return {
    x: oneMinusT * oneMinusT * start.x + 2 * oneMinusT * t * control.x + t * t * end.x,
    y: oneMinusT * oneMinusT * start.y + 2 * oneMinusT * t * control.y + t * t * end.y,
  };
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
    { id: "arrow-hierarchy", color: "rgba(120,139,171,0.85)" },
    { id: "arrow-prerequisite", color: "rgba(239,155,45,1)" },
    { id: "arrow-postrequisite", color: "rgba(63,135,222,1)" },
    { id: "arrow-related", color: "rgba(57,169,109,1)" },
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
      ? Math.min(18, distance * 0.05)
      : Math.min(54, Math.max(22, distance * 0.14));
  const sign = edge.type === "related" && edge.from > edge.to ? -1 : 1;
  const control = {
    x: (start.x + end.x) / 2 + normal.x * curvature * sign,
    y: (start.y + end.y) / 2 + normal.y * curvature * sign,
  };

  return {
    path: `M ${start.x} ${start.y} Q ${control.x} ${control.y} ${end.x} ${end.y}`,
    labelPoint: quadraticPoint(start, control, end, 0.5),
  };
}

function renderGraph() {
  const visibleIds = getVisibleNodeIds();
  const visibleNodes = graph.nodes.filter((node) => visibleIds.has(node.id));
  const visibleEdges = graph.edges.filter(
    (edge) => edge.type === "hierarchy" && visibleIds.has(edge.from) && visibleIds.has(edge.to),
  );
  const positions = computeLayout(visibleNodes);

  svg.innerHTML = "";
  scene.positions = positions;
  scene.nodes = [];
  scene.edges = [];

  const defs = createSvgElement("defs");
  buildMarkers(defs);
  svg.appendChild(defs);

  svg.appendChild(
    createSvgElement("rect", {
      x: 24,
      y: 24,
      width: VIEW_WIDTH - 48,
      height: VIEW_HEIGHT - 48,
      rx: 28,
      fill: "rgba(255,255,255,0.48)",
      stroke: "rgba(35,90,166,0.08)",
      "stroke-width": 2,
    }),
  );

  const edgeGroup = createSvgElement("g");
  visibleEdges.forEach((edge) => {
    const geometry = edgeGeometry(edge, positions);
    if (!geometry) return;

    const path = createSvgElement("path", {
      d: geometry.path,
      class: `edge edge--${edge.type}`,
      "marker-end": `url(#arrow-${edge.type})`,
    });
    edgeGroup.appendChild(path);
    scene.edges.push({ edge, path });
  });
  svg.appendChild(edgeGroup);

  const nodeGroup = createSvgElement("g");
  visibleNodes.forEach((node) => {
    const position = positions.get(node.id);
    if (!position) return;

    const group = createSvgElement("g", {
      class: `node-group${state.selectedId === node.id ? " is-selected" : ""}`,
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

    group.appendChild(
      createSvgElement("circle", {
        class: "node-circle",
        r: nodeRadius(node.level),
        fill: nodeFill(node),
      }),
    );

    const lines = wrapText(node.name, node.level === 1 ? 8 : node.level === 2 ? 8 : 7);
    lines.forEach((line, index) => {
      const text = createSvgElement("text", {
        class: `node-text ${textClass(node.level)}`,
        y: (index - (lines.length - 1) / 2) * (node.level === 1 ? 26 : node.level === 2 ? 22 : 18),
      });
      text.textContent = line;
      group.appendChild(text);
    });

    if (state.mode === "focus" && node.children.length) {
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
  });
  svg.appendChild(nodeGroup);
  updateDynamicScene();
}

function getAnimatedPosition(node, basePosition) {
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

  scene.edges.forEach(({ edge, path }) => {
    const geometry = edgeGeometry(edge, animatedPositions);
    if (!geometry) return;
    path.setAttribute("d", geometry.path);
  });
}

function resourceSection(title, items, typeLabel) {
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
            (item) => `
              <a class="resource-link" href="${escapeHtml(resourceHref(item.url))}" target="_blank" rel="noreferrer">
                <span>${escapeHtml(item.name || item.url || typeLabel)}</span>
                <small>${escapeHtml(typeLabel)}</small>
              </a>
            `,
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderDetails() {
  const node = graph.nodeById.get(state.selectedId);
  if (!node) {
    detailPanel.innerHTML = `<p class="empty-state">${escapeHtml(TEXT.pickNode)}</p>`;
    return;
  }

  const parent = node.parentId ? graph.nodeById.get(node.parentId) : null;
  const top = node.topId ? graph.nodeById.get(node.topId) : null;
  const path = [top?.name, parent && parent.id !== top?.id ? parent.name : "", node.name].filter(Boolean);

  detailPanel.innerHTML = `
    <div>
      <h2 class="detail-title">${escapeHtml(node.name)}</h2>
      <div class="detail-meta">
        <span class="chip">${escapeHtml(levelLabel(node.level))}</span>
        ${node.tags.map((tag) => `<span class="chip chip--muted">${escapeHtml(tag)}</span>`).join("")}
      </div>
    </div>

    <div class="detail-block">
      <h3>${escapeHtml(TEXT.path)}</h3>
      <p>${escapeHtml(path.join(" / "))}</p>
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

    ${resourceSection(TEXT.docsTitle, node.docs, TEXT.doc)}
    ${resourceSection(TEXT.simsTitle, node.sims, TEXT.sim)}
  `;
}

function resetFocusMode() {
  state.mode = "focus";
  state.expandedTop.clear();
  state.expandedSecond.clear();
  state.selectedId = null;
  focusModeBtn.classList.add("is-active");
  overviewModeBtn.classList.remove("is-active");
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
  if (mode === "overview") {
    state.selectedId = state.selectedId || graph.topNodes[0]?.id || null;
    graph.topNodes.forEach((topNode) => state.expandedTop.add(topNode.id));
    graph.nodes.filter((node) => node.level === 2).forEach((node) => state.expandedSecond.add(node.id));
  }
  renderAll();
}

function renderAll() {
  renderGraph();
  renderDetails();
}

focusModeBtn.addEventListener("click", () => setMode("focus"));
overviewModeBtn.addEventListener("click", () => setMode("overview"));
window.addEventListener("resize", renderGraph);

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

renderAll();
updateViewportTilt();
requestAnimationFrame(animateScene);

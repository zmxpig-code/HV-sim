(async function () {
  const STORAGE_KEY = "hv_sim_node_analytics_payload_v2";
  const FILTER_KEY = "hv_sim_node_analytics_filter_v2";
  const TOKEN_STORAGE_KEY = "hv_sim_api_token";
  const API_BASE_CACHE_KEY = "hv_sim_working_api_base";

  const title = document.getElementById("analyticsTitle");
  const meta = document.getElementById("analyticsMeta");
  const kpiGrid = document.getElementById("analyticsKpiGrid");
  const topFilter = document.getElementById("analyticsTopFilter");
  const tableBox = document.getElementById("analyticsStudentTable");
  const quizDistribution = document.getElementById("quizDistribution");
  const simDistribution = document.getElementById("simDistribution");
  const assignmentDistribution = document.getElementById("assignmentDistribution");
  const reportDistribution = document.getElementById("reportDistribution");

  function readPayload() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
  }

  function readFilter() {
    try { return JSON.parse(localStorage.getItem(FILTER_KEY) || '{"className":""}'); } catch { return { className: "" }; }
  }

  function saveFilter(filter) {
    localStorage.setItem(FILTER_KEY, JSON.stringify(filter));
  }

  function getToken() { return localStorage.getItem(TOKEN_STORAGE_KEY) || ""; }

  function getApiCandidates() {
    const cachedBase = localStorage.getItem(API_BASE_CACHE_KEY) || "";
    const candidates = [];
    if (cachedBase) candidates.push(cachedBase.replace(/\/+$/, ""));
    candidates.push("");
    if (window.location.protocol.startsWith("http")) {
      const fallback = new URL(window.location.href);
      fallback.port = "8080";
      candidates.push(fallback.origin);
    } else {
      candidates.push("http://127.0.0.1:8080");
    }
    return [...new Set(candidates)];
  }

  async function fetchBootstrap() {
    const token = getToken();
    if (!token) return null;
    for (const base of getApiCandidates()) {
      try {
        const response = await fetch(`${base}/api/bootstrap`, { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) continue;
        const payload = await response.json();
        localStorage.setItem(API_BASE_CACHE_KEY, base);
        return payload;
      } catch {}
    }
    return null;
  }

  function formatPercent(value) {
    if (value == null || Number.isNaN(value)) return "无";
    return `${(value * 100).toFixed(1)}%`;
  }

  function average(values) {
    const valid = values.filter((item) => item != null && !Number.isNaN(item));
    return valid.length ? valid.reduce((sum, item) => sum + item, 0) / valid.length : null;
  }

  function buildHistogram(values) {
    const bins = [
      { label: "0-59", min: 0, max: 0.6, count: 0 },
      { label: "60-69", min: 0.6, max: 0.7, count: 0 },
      { label: "70-79", min: 0.7, max: 0.8, count: 0 },
      { label: "80-89", min: 0.8, max: 0.9, count: 0 },
      { label: "90-100", min: 0.9, max: 1.000001, count: 0 },
    ];
    const valid = values.filter((item) => item != null && !Number.isNaN(item));
    if (!valid.length) return bins.map((item) => ({ ...item, ratio: 0 }));
    valid.forEach((score) => {
      const normalized = Math.max(0, Math.min(1, Number(score) || 0));
      const target = bins.find((bin) => normalized >= bin.min && normalized < bin.max) || bins[bins.length - 1];
      target.count += 1;
    });
    return bins.map((item) => ({ ...item, ratio: item.count / valid.length }));
  }

  function metricCircle(label, value, theme) {
    const fill = value == null || Number.isNaN(value) ? 0 : Math.max(0, Math.min(1, value));
    return `
      <div class="metric-widget">
        <span class="metric-ring ${theme === "green" ? "metric-ring--green" : "metric-ring--blue"}" style="--metric-fill:${fill}">
          <span class="metric-ring__shell">
            <span class="metric-ring__wave"></span>
            <span class="metric-ring__value">${formatPercent(value)}</span>
          </span>
        </span>
        <span class="metric-widget__label">${label}<strong>${formatPercent(value)}</strong></span>
      </div>
    `;
  }

  function renderDistribution(container, histogram, type) {
    const list = Array.isArray(histogram) ? histogram : [];
    if (!list.length || !list.some((item) => item.count > 0)) {
      container.innerHTML = `<p class="empty-state">暂无成绩数据。</p>`;
      return;
    }
    container.innerHTML = `
      <div class="distribution-bars">
        ${list.map((item) => `
          <div class="distribution-bar ${type ? `distribution-bar--${type}` : ""}">
            <span class="distribution-bar__value">${(Number(item.ratio || 0) * 100).toFixed(1)}%</span>
            <div class="distribution-bar__outer">
              <div class="distribution-bar__inner" style="height:${Math.max(8, Number(item.ratio || 0) * 100)}%"></div>
            </div>
            <span class="distribution-bar__label">${item.label}</span>
          </div>
        `).join("")}
      </div>
    `;
  }

  function renderStudentTable(records) {
    if (!records.length) {
      tableBox.innerHTML = `<p class="empty-state">当前筛选条件下暂无学生记录。</p>`;
      return;
    }
    tableBox.innerHTML = `
      <div class="analytics-table-wrap">
        <table class="analytics-student-table">
          <thead>
            <tr>
              <th>班级</th>
              <th>姓名</th>
              <th>学号</th>
              <th>完成率</th>
              <th>掌握率</th>
              <th>自测成绩</th>
              <th>虚拟仿真成绩</th>
              <th>课程作业成绩</th>
              <th>课程报告成绩</th>
            </tr>
          </thead>
          <tbody>
            ${records.map((item) => `
              <tr>
                <td>${item.className || "未填写"}</td>
                <td>${item.studentName || "学生"}</td>
                <td>${item.studentId || "未填写"}</td>
                <td>${formatPercent(item.completion)}</td>
                <td>${formatPercent(item.mastery)}</td>
                <td>${formatPercent(item.quizScore)}</td>
                <td>${formatPercent(item.simScore)}</td>
                <td>${formatPercent(item.assignmentScore)}</td>
                <td>${formatPercent(item.reportScore)}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  const bootstrap = await fetchBootstrap();
  const currentUser = bootstrap?.user || null;
  if (!currentUser || currentUser.approved === false || !["admin", "teacher"].includes(currentUser.role)) {
    title.textContent = "知识点得分分析";
    meta.textContent = "当前页面仅对已审核通过的教师和管理员开放。";
    kpiGrid.innerHTML = `<p class="empty-state">无权查看。</p>`;
    return;
  }

  const payload = readPayload();
  if (!payload?.metrics) {
    title.textContent = "未找到分析数据";
    meta.textContent = "请先在主界面知识点概览中点击“详情”进入本页。";
    return;
  }

  const metrics = payload.metrics;
  const filterState = readFilter();
  const details = Array.isArray(metrics.studentDetails) ? metrics.studentDetails : [];
  const visibleDetails = filterState.className ? details.filter((item) => item.className === filterState.className) : details;

  title.textContent = `${metrics.nodeName} 得分分析`;
  meta.textContent = `统计范围：${filterState.className || "全部学生"}；共 ${visibleDetails.length || metrics.studentCount || 0} 名学生。`;

  topFilter.innerHTML = `
    <div class="analytics-filter-row analytics-filter-row--top">
      <label>
        <span>查看范围</span>
        <select id="analyticsClassFilter">
          <option value="">全部学生</option>
          ${(metrics.classNames || []).map((item) => `<option value="${item}" ${item === filterState.className ? "selected" : ""}>${item}</option>`).join("")}
        </select>
      </label>
    </div>
  `;

  const avg = (field) => average(visibleDetails.map((item) => item[field]));
  kpiGrid.innerHTML = [
    metricCircle("虚拟仿真掌握率", avg("simScore"), "green"),
    metricCircle("线上测试掌握率", avg("quizScore"), "blue"),
    metricCircle("课程作业掌握率", avg("assignmentScore"), "green"),
    metricCircle("课程报告掌握率", avg("reportScore"), "blue"),
  ].join("");

  renderDistribution(quizDistribution, buildHistogram(visibleDetails.map((item) => item.quizScore)), "quiz");
  renderDistribution(simDistribution, buildHistogram(visibleDetails.map((item) => item.simScore)), "sim");
  renderDistribution(assignmentDistribution, buildHistogram(visibleDetails.map((item) => item.assignmentScore)), "assignment");
  renderDistribution(reportDistribution, buildHistogram(visibleDetails.map((item) => item.reportScore)), "report");
  renderStudentTable(visibleDetails);

  document.getElementById("analyticsClassFilter")?.addEventListener("change", (event) => {
    saveFilter({ className: event.target.value || "" });
    window.location.reload();
  });
})();

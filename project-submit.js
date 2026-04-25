(async function () {
  const TARGET_KEY = "hv_sim_project_submit_target_v1";
  const TOKEN_STORAGE_KEY = "hv_sim_api_token";
  const API_BASE_CACHE_KEY = "hv_sim_working_api_base";

  const titleEl = document.getElementById("projectSubmitTitle");
  const metaEl = document.getElementById("projectSubmitMeta");
  const contentEl = document.getElementById("projectSubmitContent");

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

  async function filesToPayload(input) {
    const files = [...(input?.files || [])];
    return Promise.all(
      files.map(
        (file) =>
          new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () =>
              resolve({
                name: file.name,
                type: file.type,
                dataUrl: String(reader.result || ""),
              });
            reader.onerror = reject;
            reader.readAsDataURL(file);
          }),
      ),
    );
  }

  function getAttachmentHref(item) {
    const url = String(item?.url || "").trim();
    if (!url) return "";
    if (/^https?:\/\//i.test(url)) return url;
    if (url.startsWith("/")) return url;
    return `./${encodeURI(url.replace(/^\.?\//, ""))}`;
  }

  function setFatalState(title, message) {
    titleEl.textContent = title;
    metaEl.textContent = message;
    contentEl.innerHTML = "";
  }

  function renderProject(project, existing, target) {
    titleEl.textContent = `${target.type === "report" ? "课程报告" : "课程作业"}：${project.title || "未命名"}`;
    metaEl.textContent = `${project.nodeName || "未绑定知识点"} | ${existing ? "您已提交，可查看附件与成绩" : "尚未提交"}`;

    const attachmentsHtml = (project.attachments || []).length
      ? `<div class="resource-list">
          ${(project.attachments || [])
            .map(
              (item) => `<a class="resource-link" href="${getAttachmentHref(item)}" target="_blank" rel="noopener">
                <span class="resource-link__meta"><strong>${escapeHtml(item.name || "附件")}</strong><span>点击查看附件</span></span>
                <small>查看</small>
              </a>`,
            )
            .join("")}
        </div>`
      : `<p class="empty-state">当前未附带参考文件。</p>`;

    const existingHtml = existing
      ? `<div class="detail-block">
          <h3>我的已提交文件</h3>
          <div class="resource-list">
            ${(existing.attachments || [])
              .map(
                (item) => `<a class="resource-link" href="${getAttachmentHref(item)}" target="_blank" rel="noopener">
                  <span class="resource-link__meta"><strong>${escapeHtml(item.name || "提交文件")}</strong><span>点击查看已提交文件</span></span>
                  <small>查看</small>
                </a>`,
              )
              .join("")}
          </div>
          <p class="muted-note">${escapeHtml(
            existing.score?.totalScore != null ? `当前成绩：${existing.score.totalScore} 分` : "当前尚未评分。",
          )}</p>
        </div>`
      : `<div class="detail-block">
          <h3>提交窗口</h3>
          <label class="field">
            <span>上传 PDF 或 HTML</span>
            <input id="submissionFiles" type="file" accept=".pdf,.html,.htm,application/pdf,text/html">
          </label>
          <p class="muted-note">当前课程作业与课程报告支持上传 1 个 PDF 或 HTML 文件。提交后不可重复上传，如需重提请联系教师删除本次记录。</p>
          <div class="row-actions">
            <button id="submitProjectBtn" class="primary-btn" type="button">提交文件</button>
          </div>
        </div>`;

    contentEl.innerHTML = `
      <div class="detail-block">
        <h3>任务说明</h3>
        <p style="white-space:pre-wrap;">${escapeHtml(project.content || "请按要求完成后上传 PDF 或 HTML 文件。")}</p>
        ${attachmentsHtml}
      </div>
      ${existingHtml}
    `;
  }

  async function bindSubmit(project, target) {
    const button = document.getElementById("submitProjectBtn");
    if (!button) return;
    button.addEventListener("click", async () => {
      const attachments = await filesToPayload(document.getElementById("submissionFiles"));
      if (attachments.length !== 1) {
        alert("请上传 1 个 PDF 或 HTML 文件后再提交。");
        return;
      }
      const fileName = String(attachments[0].name || "").toLowerCase();
      if (!(fileName.endsWith(".pdf") || fileName.endsWith(".html") || fileName.endsWith(".htm"))) {
        alert("当前仅支持 PDF 或 HTML 格式提交。");
        return;
      }

      button.disabled = true;
      const oldText = button.textContent;
      button.textContent = "提交中...";
      try {
        await apiFetch(`/api/submissions/${target.type}`, {
          method: "POST",
          body: JSON.stringify({
            projectId: project.id,
            attachments,
          }),
        });
        alert("提交成功。");
        window.location.reload();
      } catch (error) {
        alert(error.message || "提交失败。");
      } finally {
        button.disabled = false;
        button.textContent = oldText;
      }
    });
  }

  try {
    const target = readTarget();
    if (!target?.id || !target?.type) {
      setFatalState("未找到提交目标", "请从知识点详情中重新打开课程作业或课程报告提交窗口。");
      return;
    }

    const bootstrap = await apiFetch("/api/bootstrap");
    const user = bootstrap.user;
    if (!user || user.role !== "student" || user.approved === false) {
      setFatalState("仅学生可提交", "请使用已审核通过的学生账号打开本页面。");
      return;
    }

    const projects = target.type === "report" ? bootstrap.reportProjects || [] : bootstrap.assignmentProjects || [];
    const submissions = target.type === "report" ? bootstrap.reportSubmissions || [] : bootstrap.assignmentSubmissions || [];
    const project = projects.find((item) => item.id === target.id);
    if (!project) {
      setFatalState("未找到发布内容", "该课程作业或课程报告可能尚未发布，或已被教师撤回。");
      return;
    }

    const existing = submissions.find((item) => item.projectId === target.id && item.userId === user.id);
    renderProject(project, existing, target);
    await bindSubmit(project, target);
  } catch (error) {
    setFatalState("加载失败", error.message || "无法连接后端服务。");
  }
})();

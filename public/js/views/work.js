import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, showToast } from '../state.js';

const STAGE_LABELS = { planning: '规划中', prototype: '原型验证', building: '开发中', launched: '已上线' };
const LEARN_STATUS = { todo: '待探索', learning: '学习中', mastered: '已掌握' };

export async function renderWorkView(container, navigate) {
  container.className = 'view-container';
  const { projects, learningItems } = await api('/api/work');

  container.innerHTML = `
    <div class="page-max">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">工作 · AI 项目与 AI 学习</h1>
          <div style="font-size:13px;color:var(--text-secondary);">追踪正在推进的个人 AI 项目进度与前沿技术学习路线</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-secondary" id="btn-new-ai-learn">${icon('plus', 'icon icon-sm')} 添加 AI 学习项</button>
          <button type="button" class="btn btn-primary" id="btn-new-ai-proj">${icon('plus', 'icon icon-sm')} 新建 AI 项目</button>
        </div>
      </div>

      <section style="margin-bottom:22px;">
        <h2 style="font-size:14px;font-weight:600;margin:0 0 12px;color:var(--text-secondary);">正在进行的 AI 项目 (${projects.length})</h2>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(310px, 1fr));gap:14px;">
          ${
            projects.length
              ? projects
                  .map(
                    (p) => `
                <div class="card" style="padding:16px;display:flex;flex-direction:column;gap:12px;">
                  <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                    <div style="font-weight:600;font-size:14.5px;">${escapeHtml(p.name)}</div>
                    <span class="pill priority-medium">${STAGE_LABELS[p.stage] || p.stage}</span>
                  </div>
                  <div>
                    <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-bottom:5px;">
                      <span>完成进度</span>
                      <span style="font-weight:600;color:var(--text-primary);">${p.progress}%</span>
                    </div>
                    <div style="height:7px;border-radius:99px;background:var(--bg-subtle);overflow:hidden;">
                      <div style="height:100%;width:${p.progress}%;background:var(--accent);border-radius:99px;"></div>
                    </div>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:5px;">
                    ${(p.stack || []).map((s) => `<span class="pill">${escapeHtml(s)}</span>`).join('')}
                  </div>
                  ${p.next_action ? `<div style="font-size:12.5px;color:var(--text-secondary);">下一步：${escapeHtml(p.next_action)}</div>` : ''}
                  <div style="display:flex;align-items:center;justify-content:space-between;padding-top:8px;border-top:1px solid var(--border-subtle);margin-top:auto;">
                    <button type="button" class="btn btn-primary btn-sm" data-proj-checkin="${p.id}">今日推进 +5%</button>
                    <button type="button" class="btn-icon" data-del-proj="${p.id}" title="删除项目">${icon('trash', 'icon icon-sm')}</button>
                  </div>
                </div>`
                  )
                  .join('')
              : '<div class="card empty-state">还没有 AI 项目，点击右上角「新建 AI 项目」</div>'
          }
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">AI 学习与研究路线 (${learningItems.length})</h2>
        </div>
        <div class="card-body" style="padding:8px 12px;">
          ${
            learningItems.length
              ? learningItems
                  .map(
                    (it) => `
                <div class="task-row" style="align-items:flex-start;padding:10px 8px;border-bottom:1px solid var(--border-subtle);">
                  <div class="task-row-main">
                    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span class="pill">${escapeHtml(it.category)}</span>
                      <span style="font-weight:600;font-size:13.5px;${it.status === 'mastered' ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${escapeHtml(it.topic)}</span>
                    </div>
                    ${it.notes ? `<div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px;">${escapeHtml(it.notes)}</div>` : ''}
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">
                    <select class="select" style="width:auto;padding:4px 8px;font-size:12px;" data-learn-status="${it.id}">
                      ${Object.entries(LEARN_STATUS)
                        .map(([k, l]) => `<option value="${k}" ${it.status === k ? 'selected' : ''}>${l}</option>`)
                        .join('')}
                    </select>
                    <button type="button" class="btn-icon" data-del-learn="${it.id}">${icon('trash', 'icon icon-sm')}</button>
                  </div>
                </div>`
                  )
                  .join('')
              : '<div class="empty-state">暂无 AI 学习条目</div>'
          }
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-proj-checkin]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/work/projects/${btn.dataset.projCheckin}/checkin`, { method: 'POST', body: { minutes: 45 } });
      showToast('项目推进已记录，工作热力图已点亮！');
      renderWorkView(container, navigate);
    });
  });

  container.querySelectorAll('[data-del-proj]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm('确定删除该 AI 项目吗？')) return;
      await api(`/api/work/projects/${btn.dataset.delProj}`, { method: 'DELETE' });
      renderWorkView(container, navigate);
    });
  });

  container.querySelectorAll('[data-learn-status]').forEach((sel) => {
    sel.addEventListener('change', async () => {
      await api(`/api/work/learning/${sel.dataset.learnStatus}`, { method: 'PATCH', body: { status: sel.value } });
      if (sel.value === 'mastered') showToast('已标记掌握，工作热力图已更新！');
      renderWorkView(container, navigate);
    });
  });

  container.querySelectorAll('[data-del-learn]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/work/learning/${btn.dataset.delLearn}`, { method: 'DELETE' });
      renderWorkView(container, navigate);
    });
  });

  container.querySelector('#btn-new-ai-proj').addEventListener('click', async () => {
    const name = window.prompt('输入新 AI 项目名称：');
    if (!name || !name.trim()) return;
    const stackStr = window.prompt('技术栈（逗号分隔，例如 Python, Agent, RAG）：', 'Python, LLM, Agent') || '';
    const nextAction = window.prompt('下一步最关键的行动：', '搭建最小可用原型') || '';
    await api('/api/work/projects', {
      method: 'POST',
      body: {
        name: name.trim(),
        stack: stackStr.split(/[,，]/).map((s) => s.trim()).filter(Boolean),
        next_action: nextAction.trim(),
      },
    });
    showToast('AI 项目已创建');
    renderWorkView(container, navigate);
  });

  container.querySelector('#btn-new-ai-learn').addEventListener('click', async () => {
    const topic = window.prompt('输入 AI 学习主题（如：MCP 协议与工具编排）：');
    if (!topic || !topic.trim()) return;
    const category = window.prompt('分类（如 Agent / RAG / 微调 / Prompt / 工程实践）：', 'Agent') || 'Agent';
    const notes = window.prompt('核心笔记或目标（可选）：', '') || '';
    await api('/api/work/learning', {
      method: 'POST',
      body: { topic: topic.trim(), category: category.trim(), notes: notes.trim() },
    });
    showToast('AI 学习条目已添加');
    renderWorkView(container, navigate);
  });
}

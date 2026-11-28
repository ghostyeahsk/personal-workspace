import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, showToast } from '../state.js';

const STAGES = [
  { key: 'idea', label: '选题池', color: '#64748b' },
  { key: 'script', label: '脚本/提纲', color: '#2563eb' },
  { key: 'recording', label: '待录制', color: '#d97706' },
  { key: 'editing', label: '剪辑中', color: '#0284c7' },
  { key: 'published', label: '已发布', color: '#0d9488' },
];

let activeCategory = '';

export async function renderMediaView(container, navigate) {
  container.className = 'view-container';
  const { topics } = await api('/api/media/topics');
  const categories = Array.from(new Set(['AI与效率', '语言与成长', '薄肌自律', ...topics.map((t) => t.category)]));
  const filtered = activeCategory ? topics.filter((t) => t.category === activeCategory) : topics;

  container.innerHTML = `
    <div class="page-max" style="max-width:1280px;">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">媒体 · 个人口播与剪辑</h1>
          <div style="font-size:13px;color:var(--text-secondary);">共 ${topics.length} 个口播选题 · 随时追加主题、打磨钩子与跟进剪辑进度</div>
        </div>
        <button type="button" class="btn btn-primary" id="btn-new-topic">${icon('plus', 'icon icon-sm')} 追加口播选题</button>
      </div>

      <div class="project-chips" style="margin-bottom:16px;">
        <button type="button" class="chip ${!activeCategory ? 'active' : ''}" data-mcat="">全部主题</button>
        ${categories
          .map(
            (c) => `<button type="button" class="chip ${activeCategory === c ? 'active' : ''}" data-mcat="${escapeHtml(c)}">${escapeHtml(c)}</button>`
          )
          .join('')}
      </div>

      <div style="display:grid;grid-template-columns:repeat(5, minmax(210px, 1fr));gap:12px;overflow-x:auto;padding-bottom:8px;">
        ${STAGES.map((st) => {
          const items = filtered.filter((t) => t.status === st.key);
          return `
            <div class="kanban-col" data-mstage="${st.key}" style="min-height:380px;">
              <div class="kanban-col-header">
                <span style="display:flex;align-items:center;gap:6px;"><span class="dot" style="background:${st.color};"></span>${st.label}</span>
                <span class="pill">${items.length}</span>
              </div>
              <div class="kanban-cards">
                ${
                  items.length
                    ? items
                        .map((t) => {
                          const doneEdit = (t.edit_checklist || []).filter((c) => c.done).length;
                          const totalEdit = (t.edit_checklist || []).length;
                          return `
                            <div class="kanban-card" draggable="true" data-topic-id="${t.id}">
                              <span class="pill" style="margin-bottom:6px;">${escapeHtml(t.category)}</span>
                              <div class="kanban-card-title">${escapeHtml(t.title)}</div>
                              ${t.hook ? `<div style="font-size:12px;color:var(--text-muted);margin-bottom:8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(t.hook)}</div>` : ''}
                              <div class="kanban-card-footer">
                                <span style="font-size:11.5px;color:var(--text-muted);">剪辑清单 ${doneEdit}/${totalEdit}</span>
                              </div>
                            </div>`;
                        })
                        .join('')
                    : '<div class="empty-state" style="padding:18px 6px;">拖拽至此列</div>'
                }
              </div>
            </div>`;
        }).join('')}
      </div>
    </div>
  `;

  container.querySelectorAll('[data-mcat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.mcat;
      renderMediaView(container, navigate);
    });
  });

  container.querySelector('#btn-new-topic').addEventListener('click', () => {
    openTopicDrawer(null, () => renderMediaView(container, navigate));
  });

  container.querySelectorAll('[data-topic-id]').forEach((card) => {
    card.addEventListener('click', () => {
      const topic = topics.find((x) => x.id === card.dataset.topicId);
      if (topic) openTopicDrawer(topic, () => renderMediaView(container, navigate));
    });
    card.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', card.dataset.topicId));
  });

  container.querySelectorAll('[data-mstage]').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const id = e.dataTransfer.getData('text/plain');
      if (!id) return;
      await api(`/api/media/topics/${id}`, { method: 'PATCH', body: { status: col.dataset.mstage } });
      showToast('口播进度已更新');
      renderMediaView(container, navigate);
    });
  });
}

function openTopicDrawer(topic, onSaved) {
  const root = document.getElementById('modal-root');
  const isNew = !topic;
  const checklist = topic?.edit_checklist || [
    { label: '粗剪去除口癖与空白气口', done: false },
    { label: '添加字幕与关键词高亮动效', done: false },
    { label: '补充录屏 / B-roll 画面与轻配乐', done: false },
    { label: '设计高点击率封面与标题', done: false },
  ];

  root.innerHTML = `
    <div class="drawer-backdrop" id="mt-bg">
      <div class="drawer-panel" style="width:480px;">
        <div class="drawer-header">
          <h2 style="font-size:15px;font-weight:600;margin:0;">${isNew ? '追加口播主题' : '口播主题与剪辑清单'}</h2>
          <button type="button" class="btn-icon" id="mt-close">${icon('close', 'icon')}</button>
        </div>
        <form id="mt-form" class="drawer-body">
          <div class="field-group">
            <label class="field-label">口播标题 / 主题</label>
            <input id="mt-title" class="input" value="${escapeHtml(topic?.title || '')}" placeholder="例如：普通人如何用 AI 提升 3 倍学习效率？" required autofocus />
          </div>
          <div class="field-row-2">
            <div class="field-group">
              <label class="field-label">专栏分类</label>
              <input id="mt-cat" class="input" value="${escapeHtml(topic?.category || 'AI与效率')}" placeholder="AI与效率 / 薄肌自律 / 语言与成长" />
            </div>
            <div class="field-group">
              <label class="field-label">当前阶段</label>
              <select id="mt-status" class="select">
                ${STAGES.map((s) => `<option value="${s.key}" ${(topic?.status || 'idea') === s.key ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field-group">
            <label class="field-label">黄金前 3 秒钩子（Hook）</label>
            <textarea id="mt-hook" class="textarea" style="min-height:68px;" placeholder="写下最抓人眼球的第一句话...">${escapeHtml(topic?.hook || '')}</textarea>
          </div>
          <div class="field-group">
            <label class="field-label">口播提纲 / 逐字稿要点</label>
            <textarea id="mt-outline" class="textarea" style="min-height:130px;" placeholder="1. 痛点引入&#10;2. 核心干货/演示&#10;3. 结尾引导互动">${escapeHtml(topic?.outline || '')}</textarea>
          </div>
          <div class="field-group">
            <label class="field-label">后期剪辑 Check 清单</label>
            <div style="display:flex;flex-direction:column;gap:6px;">
              ${checklist
                .map(
                  (c, i) => `
                <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
                  <input type="checkbox" data-edit-idx="${i}" ${c.done ? 'checked' : ''} />
                  <span>${escapeHtml(c.label)}</span>
                </label>`
                )
                .join('')}
            </div>
          </div>
        </form>
        <div class="drawer-footer">
          ${!isNew ? `<button type="button" class="btn btn-danger btn-sm" id="mt-del">${icon('trash', 'icon icon-sm')} 删除</button>` : '<span></span>'}
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary" id="mt-cancel">取消</button>
            <button type="submit" form="mt-form" class="btn btn-primary">${isNew ? '添加到选题池' : '保存更改'}</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const close = () => { root.innerHTML = ''; };
  root.querySelector('#mt-bg').addEventListener('click', (e) => { if (e.target.id === 'mt-bg') close(); });
  root.querySelector('#mt-close').addEventListener('click', close);
  root.querySelector('#mt-cancel').addEventListener('click', close);

  if (!isNew) {
    root.querySelector('#mt-del').addEventListener('click', async () => {
      await api(`/api/media/topics/${topic.id}`, { method: 'DELETE' });
      close();
      showToast('选题已删除');
      onSaved();
    });
  }

  root.querySelector('#mt-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const nextChecklist = checklist.map((c, i) => ({
      ...c,
      done: Boolean(root.querySelector(`[data-edit-idx="${i}"]`)?.checked),
    }));
    const payload = {
      title: root.querySelector('#mt-title').value.trim(),
      category: root.querySelector('#mt-cat').value.trim() || 'AI与效率',
      status: root.querySelector('#mt-status').value,
      hook: root.querySelector('#mt-hook').value,
      outline: root.querySelector('#mt-outline').value,
      edit_checklist: nextChecklist,
    };
    if (!payload.title) return;
    if (isNew) {
      await api('/api/media/topics', { method: 'POST', body: payload });
      showToast('新口播选题已追加');
    } else {
      await api(`/api/media/topics/${topic.id}`, { method: 'PATCH', body: payload });
      showToast('口播选题已更新');
    }
    close();
    onSaved();
  });
}

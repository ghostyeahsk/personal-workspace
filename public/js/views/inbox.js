import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, formatRelativeTime, showToast, state } from '../state.js';

let currentFilter = 'open';

export async function renderInboxView(container, navigate, params = {}) {
  container.className = 'view-container';
  const [{ items }, { projects }] = await Promise.all([
    api(`/api/inbox?status=${currentFilter}`),
    api('/api/projects'),
  ]);

  if (currentFilter === 'open') {
    state.openInboxCount = items.length;
  }

  container.innerHTML = `
    <div class="page-max" style="max-width:860px;">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">灵感速记</h1>
          <div style="font-size:13px;color:var(--text-secondary);">先快速捕获，再集中整理为可执行任务或知识库笔记</div>
        </div>
        <div class="segmented" role="tablist">
          <button type="button" class="${currentFilter === 'open' ? 'active' : ''}" data-filter="open">待处理</button>
          <button type="button" class="${currentFilter === 'converted' ? 'active' : ''}" data-filter="converted">已转换</button>
          <button type="button" class="${currentFilter === 'all' ? 'active' : ''}" data-filter="all">全部</button>
        </div>
      </div>

      <form id="inbox-form" class="card" style="padding:14px;margin-bottom:18px;">
        <textarea id="inbox-input" class="textarea" style="min-height:76px;border:none;padding:2px 0;box-shadow:none;" placeholder="写下此刻的想法、链接、待办或会议要点... (Ctrl/Cmd + Enter 快速保存)"></textarea>
        <div style="display:flex;align-items:center;justify-content:space-between;padding-top:10px;border-top:1px solid var(--border-subtle);margin-top:8px;">
          <span style="font-size:12px;color:var(--text-muted);">支持一键转为任务或 Markdown 笔记</span>
          <button type="submit" class="btn btn-primary btn-sm">${icon('plus', 'icon icon-sm')} 保存灵感</button>
        </div>
      </form>

      <div class="card">
        ${
          items.length
            ? items
                .map(
                  (item) => `
              <div style="padding:14px 16px;border-bottom:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:10px;">
                <div style="white-space:pre-wrap;font-size:14px;line-height:1.6;">${escapeHtml(item.content)}</div>
                <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
                  <div style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--text-muted);">
                    <span>${formatRelativeTime(item.created_at)}</span>
                    ${
                      item.status === 'converted'
                        ? `<span class="pill" style="background:var(--success-soft);color:var(--success);">已转为${item.converted_type === 'note' ? '笔记' : '任务'}</span>`
                        : ''
                    }
                  </div>
                  <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                    ${
                      item.status === 'open'
                        ? `
                      <button type="button" class="btn btn-secondary btn-sm" data-to-task="${item.id}">${icon('tasks', 'icon icon-sm')} 转为任务</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-to-note="${item.id}">${icon('notes', 'icon icon-sm')} 转为笔记</button>
                    `
                        : ''
                    }
                    ${
                      item.converted_id && item.converted_type === 'note'
                        ? `<button type="button" class="btn btn-ghost btn-sm" data-jump-note="${item.converted_id}">查看笔记</button>`
                        : ''
                    }
                    ${
                      item.converted_id && item.converted_type === 'task'
                        ? `<button type="button" class="btn btn-ghost btn-sm" data-jump-task="${item.converted_id}">查看任务</button>`
                        : ''
                    }
                    <button type="button" class="btn btn-icon" data-del-inbox="${item.id}" title="删除">${icon('trash', 'icon icon-sm')}</button>
                  </div>
                </div>
              </div>`
                )
                .join('')
            : '<div class="empty-state">收件箱很清爽！随时在上方记录新灵感</div>'
        }
      </div>
    </div>
  `;

  const input = container.querySelector('#inbox-input');
  if (params.focusInput) input.focus();

  async function submitInbox() {
    const content = input.value.trim();
    if (!content) return;
    await api('/api/inbox', { method: 'POST', body: { content } });
    input.value = '';
    showToast('灵感已存入收件箱');
    currentFilter = 'open';
    renderInboxView(container, navigate);
  }

  container.querySelector('#inbox-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitInbox();
  });

  input.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      submitInbox();
    }
  });

  container.querySelectorAll('[data-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      renderInboxView(container, navigate);
    });
  });

  container.querySelectorAll('[data-to-task]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const defaultProject = projects[0]?.id || null;
      await api(`/api/inbox/${btn.dataset.toTask}/convert`, {
        method: 'POST',
        body: { target: 'task', project_id: defaultProject },
      });
      showToast('已一键转化为任务');
      renderInboxView(container, navigate);
    });
  });

  container.querySelectorAll('[data-to-note]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const res = await api(`/api/inbox/${btn.dataset.toNote}/convert`, {
        method: 'POST',
        body: { target: 'note' },
      });
      showToast('已转化为笔记并打开');
      navigate('notes', { noteId: res.note.id });
    });
  });

  container.querySelectorAll('[data-jump-note]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('notes', { noteId: btn.dataset.jumpNote }));
  });
  container.querySelectorAll('[data-jump-task]').forEach((btn) => {
    btn.addEventListener('click', () => navigate('tasks', { taskId: btn.dataset.jumpTask }));
  });

  container.querySelectorAll('[data-del-inbox]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/inbox/${btn.dataset.delInbox}`, { method: 'DELETE' });
      showToast('已删除');
      renderInboxView(container, navigate);
    });
  });
}

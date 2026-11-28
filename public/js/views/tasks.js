import { api } from '../api.js';
import { icon } from '../icons.js';
import {
  escapeHtml,
  PRIORITY_LABELS,
  showToast,
  STATUS_LABELS,
} from '../state.js';

let viewMode = 'board'; // board | list
let activeProjectId = ''; // '' = all

export async function renderTasksView(container, navigate, params = {}) {
  container.className = 'view-container';
  if (params.projectId !== undefined) activeProjectId = params.projectId;

  const query = activeProjectId ? `?projectId=${encodeURIComponent(activeProjectId)}` : '';
  const [{ projects }, { tasks }] = await Promise.all([
    api('/api/projects'),
    api(`/api/tasks${query}`),
  ]);

  const byStatus = {
    todo: tasks.filter((t) => t.status === 'todo'),
    in_progress: tasks.filter((t) => t.status === 'in_progress'),
    done: tasks.filter((t) => t.status === 'done'),
  };

  container.innerHTML = `
    <div class="page-max">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">任务与项目</h1>
          <div style="font-size:13px;color:var(--text-secondary);">共 ${tasks.length} 项任务 · 支持列表与看板拖拽流转</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div class="segmented">
            <button type="button" class="${viewMode === 'board' ? 'active' : ''}" data-mode="board">看板视图</button>
            <button type="button" class="${viewMode === 'list' ? 'active' : ''}" data-mode="list">列表视图</button>
          </div>
          <button type="button" class="btn btn-secondary" id="btn-new-project">${icon('folder', 'icon icon-sm')} 新建项目</button>
          <button type="button" class="btn btn-primary" id="btn-new-task">${icon('plus', 'icon icon-sm')} 新建任务</button>
        </div>
      </div>

      <div class="project-chips" style="margin-bottom:18px;">
        <button type="button" class="chip ${activeProjectId === '' ? 'active' : ''}" data-proj="">全部项目</button>
        ${projects
          .map(
            (p) => `
          <button type="button" class="chip ${activeProjectId === p.id ? 'active' : ''}" data-proj="${p.id}">
            <span class="dot" style="background:${escapeHtml(p.color)};"></span>
            ${escapeHtml(p.name)}
            <span style="color:var(--text-muted);font-size:11.5px;">${p.done_tasks}/${p.total_tasks}</span>
          </button>`
          )
          .join('')}
        <button type="button" class="chip ${activeProjectId === 'none' ? 'active' : ''}" data-proj="none">未归类</button>
      </div>

      ${viewMode === 'board' ? renderBoardHtml(byStatus) : renderListHtml(tasks)}
    </div>
  `;

  // Bind controls
  container.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      viewMode = btn.dataset.mode;
      renderTasksView(container, navigate);
    });
  });

  container.querySelectorAll('[data-proj]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeProjectId = btn.dataset.proj;
      renderTasksView(container, navigate);
    });
  });

  container.querySelector('#btn-new-task').addEventListener('click', () => {
    openTaskDrawer(null, projects, () => renderTasksView(container, navigate));
  });

  container.querySelector('#btn-new-project').addEventListener('click', () => {
    openProjectModal(() => renderTasksView(container, navigate));
  });

  container.querySelectorAll('[data-open-task]').forEach((el) => {
    el.addEventListener('click', () => {
      const task = tasks.find((t) => t.id === el.dataset.openTask);
      if (task) openTaskDrawer(task, projects, () => renderTasksView(container, navigate));
    });
  });

  container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.toggleTask;
      const task = tasks.find((t) => t.id === id);
      if (!task) return;
      const nextStatus = task.status === 'done' ? 'todo' : 'done';
      await api(`/api/tasks/${id}`, { method: 'PATCH', body: { status: nextStatus } });
      renderTasksView(container, navigate);
    });
  });

  // Kanban Drag & Drop
  container.querySelectorAll('.kanban-card').forEach((card) => {
    card.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', card.dataset.openTask);
      card.style.opacity = '0.5';
    });
    card.addEventListener('dragend', () => {
      card.style.opacity = '1';
    });
  });

  container.querySelectorAll('.kanban-col').forEach((col) => {
    col.addEventListener('dragover', (e) => {
      e.preventDefault();
      col.classList.add('drag-over');
    });
    col.addEventListener('dragleave', () => col.classList.remove('drag-over'));
    col.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drag-over');
      const taskId = e.dataTransfer.getData('text/plain');
      const nextStatus = col.dataset.statusCol;
      if (!taskId || !nextStatus) return;
      await api(`/api/tasks/${taskId}`, { method: 'PATCH', body: { status: nextStatus } });
      showToast(`已移动至「${STATUS_LABELS[nextStatus]}」`);
      renderTasksView(container, navigate);
    });
  });

  // Auto-open drawer if routed with params
  if (params.openNew) {
    openTaskDrawer(null, projects, () => renderTasksView(container, navigate));
  } else if (params.taskId) {
    const target = tasks.find((t) => t.id === params.taskId);
    if (target) openTaskDrawer(target, projects, () => renderTasksView(container, navigate));
  }
}

function renderBoardHtml(byStatus) {
  const cols = [
    { key: 'todo', label: '待办', color: '#64748b' },
    { key: 'in_progress', label: '进行中', color: '#2563eb' },
    { key: 'done', label: '已完成', color: '#0d9488' },
  ];

  return `
    <div class="kanban-board">
      ${cols
        .map(
          (col) => `
        <div class="kanban-col" data-status-col="${col.key}">
          <div class="kanban-col-header">
            <span style="display:flex;align-items:center;gap:7px;">
              <span class="dot" style="background:${col.color};"></span>
              ${col.label}
            </span>
            <span class="pill">${byStatus[col.key].length}</span>
          </div>
          <div class="kanban-cards">
            ${
              byStatus[col.key].length
                ? byStatus[col.key]
                    .map(
                      (t) => `
                  <div class="kanban-card" draggable="true" data-open-task="${t.id}">
                    <div class="kanban-card-title" style="${t.status === 'done' ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${escapeHtml(t.title)}</div>
                    <div class="kanban-card-footer">
                      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                        <span class="pill priority-${t.priority}">${PRIORITY_LABELS[t.priority] || t.priority}</span>
                        ${
                          t.project_name
                            ? `<span class="pill"><span class="dot" style="background:${escapeHtml(t.project_color || '#2563EB')};width:6px;height:6px;"></span>${escapeHtml(t.project_name)}</span>`
                            : ''
                        }
                      </div>
                      ${t.due_date ? `<span style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(t.due_date)}</span>` : ''}
                    </div>
                  </div>`
                    )
                    .join('')
                : '<div class="empty-state" style="padding:20px 8px;">拖拽任务卡片到此处</div>'
            }
          </div>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function renderListHtml(tasks) {
  if (!tasks.length) {
    return '<div class="card"><div class="empty-state">当前筛选下暂无任务，点击右上角「新建任务」开始</div></div>';
  }
  return `
    <div class="card" style="padding:8px;">
      ${tasks
        .map(
          (t) => `
        <div class="task-row" data-open-task="${t.id}">
          <button type="button" class="checkbox-btn ${t.status === 'done' ? 'checked' : ''}" data-toggle-task="${t.id}">
            ${icon('check', 'icon icon-sm')}
          </button>
          <div class="task-row-main">
            <div class="task-row-title ${t.status === 'done' ? 'done' : ''}">${escapeHtml(t.title)}</div>
            <div class="task-row-meta">
              <span>${STATUS_LABELS[t.status] || t.status}</span>
              ${t.project_name ? `<span>· ${escapeHtml(t.project_name)}</span>` : ''}
              ${t.due_date ? `<span>· 截止 ${escapeHtml(t.due_date)}</span>` : ''}
            </div>
          </div>
          <span class="pill priority-${t.priority}">${PRIORITY_LABELS[t.priority] || t.priority}</span>
        </div>`
        )
        .join('')}
    </div>
  `;
}

function openTaskDrawer(task, projects, onSaved) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  const isNew = !task;

  root.innerHTML = `
    <div class="drawer-backdrop" id="task-drawer-backdrop">
      <div class="drawer-panel" role="dialog" aria-label="${isNew ? '新建任务' : '编辑任务'}">
        <div class="drawer-header">
          <h2 style="font-size:15px;font-weight:600;margin:0;">${isNew ? '新建任务' : '任务详情'}</h2>
          <button type="button" class="btn-icon" id="drawer-close">${icon('close', 'icon')}</button>
        </div>
        <form id="task-drawer-form" class="drawer-body">
          <div class="field-group">
            <label class="field-label" for="tf-title">任务标题</label>
            <input id="tf-title" class="input" value="${escapeHtml(task?.title || '')}" placeholder="输入清晰可执行的目标..." required autofocus />
          </div>
          <div class="field-row-2">
            <div class="field-group">
              <label class="field-label" for="tf-status">状态</label>
              <select id="tf-status" class="select">
                <option value="todo" ${(task?.status || 'todo') === 'todo' ? 'selected' : ''}>待办</option>
                <option value="in_progress" ${task?.status === 'in_progress' ? 'selected' : ''}>进行中</option>
                <option value="done" ${task?.status === 'done' ? 'selected' : ''}>已完成</option>
              </select>
            </div>
            <div class="field-group">
              <label class="field-label" for="tf-priority">优先级</label>
              <select id="tf-priority" class="select">
                <option value="urgent" ${task?.priority === 'urgent' ? 'selected' : ''}>紧急</option>
                <option value="high" ${task?.priority === 'high' ? 'selected' : ''}>高</option>
                <option value="medium" ${(task?.priority || 'medium') === 'medium' ? 'selected' : ''}>中</option>
                <option value="low" ${task?.priority === 'low' ? 'selected' : ''}>低</option>
              </select>
            </div>
          </div>
          <div class="field-row-2">
            <div class="field-group">
              <label class="field-label" for="tf-project">所属项目</label>
              <select id="tf-project" class="select">
                <option value="">无所属项目</option>
                ${projects
                  .map(
                    (p) =>
                      `<option value="${p.id}" ${(task?.project_id || activeProjectId) === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="field-group">
              <label class="field-label" for="tf-due">截止日期</label>
              <input id="tf-due" type="date" class="input" value="${escapeHtml(task?.due_date || '')}" />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label" for="tf-tags">标签（逗号分隔）</label>
            <input id="tf-tags" class="input" value="${escapeHtml((task?.tags || []).join(', '))}" placeholder="例如：周计划, 深度工作" />
          </div>
          <div class="field-group">
            <label class="field-label" for="tf-desc">任务说明</label>
            <textarea id="tf-desc" class="textarea" style="min-height:140px;" placeholder="补充背景、验收标准或拆解步骤...">${escapeHtml(task?.description || '')}</textarea>
          </div>
        </form>
        <div class="drawer-footer">
          ${!isNew ? `<button type="button" class="btn btn-danger btn-sm" id="tf-delete">${icon('trash', 'icon icon-sm')} 删除</button>` : '<span></span>'}
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-secondary" id="tf-cancel">取消</button>
            <button type="submit" form="task-drawer-form" class="btn btn-primary">${isNew ? '创建任务' : '保存更改'}</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const close = () => {
    root.innerHTML = '';
  };

  root.querySelector('#task-drawer-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'task-drawer-backdrop') close();
  });
  root.querySelector('#drawer-close').addEventListener('click', close);
  root.querySelector('#tf-cancel').addEventListener('click', close);

  if (!isNew) {
    root.querySelector('#tf-delete').addEventListener('click', async () => {
      await api(`/api/tasks/${task.id}`, { method: 'DELETE' });
      close();
      showToast('任务已删除');
      onSaved();
    });
  }

  root.querySelector('#task-drawer-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      title: root.querySelector('#tf-title').value.trim(),
      status: root.querySelector('#tf-status').value,
      priority: root.querySelector('#tf-priority').value,
      project_id: root.querySelector('#tf-project').value || null,
      due_date: root.querySelector('#tf-due').value || null,
      tags: root
        .querySelector('#tf-tags')
        .value.split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean),
      description: root.querySelector('#tf-desc').value,
    };
    if (!payload.title) return;
    if (isNew) {
      await api('/api/tasks', { method: 'POST', body: payload });
      showToast('任务已创建');
    } else {
      await api(`/api/tasks/${task.id}`, { method: 'PATCH', body: payload });
      showToast('任务已更新');
    }
    close();
    onSaved();
  });
}

function openProjectModal(onSaved) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  const colors = ['#2563EB', '#0D9488', '#D97706', '#DC2626', '#0284C7', '#475569'];

  root.innerHTML = `
    <div class="modal-backdrop" id="proj-modal-bg">
      <div class="modal-card">
        <div class="card-header">
          <h2 class="card-title">新建项目</h2>
          <button type="button" class="btn-icon" id="pm-close">${icon('close', 'icon')}</button>
        </div>
        <form id="pm-form" class="card-body" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field-group">
            <label class="field-label" for="pm-name">项目名称</label>
            <input id="pm-name" class="input" placeholder="例如：Q4 产品迭代" required autofocus />
          </div>
          <div class="field-group">
            <label class="field-label" for="pm-desc">简介（可选）</label>
            <input id="pm-desc" class="input" placeholder="一句话说明项目目标" />
          </div>
          <div class="field-group">
            <label class="field-label">项目颜色</label>
            <div style="display:flex;gap:8px;">
              ${colors
                .map(
                  (c, idx) =>
                    `<label style="cursor:pointer;display:flex;align-items:center;"><input type="radio" name="pm-color" value="${c}" ${idx === 0 ? 'checked' : ''} style="display:none;" /><span class="dot" style="width:22px;height:22px;background:${c};border:2px solid var(--bg-surface);box-shadow:0 0 0 1px var(--border-strong);"></span></label>`
                )
                .join('')}
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px;">
            <button type="button" class="btn btn-secondary" id="pm-cancel">取消</button>
            <button type="submit" class="btn btn-primary">创建项目</button>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => {
    root.innerHTML = '';
  };
  root.querySelector('#proj-modal-bg').addEventListener('click', (e) => {
    if (e.target.id === 'proj-modal-bg') close();
  });
  root.querySelector('#pm-close').addEventListener('click', close);
  root.querySelector('#pm-cancel').addEventListener('click', close);
  root.querySelector('#pm-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = root.querySelector('#pm-name').value.trim();
    if (!name) return;
    const description = root.querySelector('#pm-desc').value.trim();
    const color = root.querySelector('input[name="pm-color"]:checked')?.value || '#2563EB';
    await api('/api/projects', { method: 'POST', body: { name, description, color } });
    close();
    showToast('项目已创建');
    onSaved();
  });
}

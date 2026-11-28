import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, showToast, startPomodoro, toggleTheme } from '../state.js';

let isOpen = false;
let navigateFn = null;

export function initCommandPalette(navigate) {
  navigateFn = navigate;
  window.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (isOpen) closeCommandPalette();
      else openCommandPalette();
    } else if (e.key === 'Escape' && isOpen) {
      closeCommandPalette();
    }
  });
}

export function closeCommandPalette() {
  isOpen = false;
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = '';
}

export function openCommandPalette() {
  if (isOpen) return;
  isOpen = true;
  const root = document.getElementById('modal-root');
  if (!root) return;

  root.innerHTML = `
    <div class="modal-backdrop" id="cmd-backdrop">
      <div class="cmd-dialog" role="dialog" aria-label="全局命令面板">
        <div class="cmd-input-row">
          ${icon('search', 'icon')}
          <input id="cmd-input" class="cmd-input" placeholder="搜索笔记、任务、项目、日程，或执行快捷操作..." autocomplete="off" />
          <span class="kbd">ESC</span>
        </div>
        <div id="cmd-list" class="cmd-list"></div>
      </div>
    </div>
  `;

  const backdrop = root.querySelector('#cmd-backdrop');
  const input = root.querySelector('#cmd-input');
  const listEl = root.querySelector('#cmd-list');
  let flatItems = [];
  let selectedIdx = 0;
  let timer = null;

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeCommandPalette();
  });

  const staticActions = [
    {
      group: '快捷指令',
      label: '新建任务',
      hint: '任务与项目',
      ic: 'plus',
      run: () => navigateFn('tasks', { openNew: true }),
    },
    {
      group: '快捷指令',
      label: '新建笔记',
      hint: '笔记知识库',
      ic: 'notes',
      run: async () => {
        const res = await api('/api/notes', { method: 'POST', body: { title: '未命名笔记', content: '' } });
        navigateFn('notes', { noteId: res.note.id });
      },
    },
    {
      group: '快捷指令',
      label: '记录一条灵感',
      hint: '灵感速记',
      ic: 'inbox',
      run: () => navigateFn('inbox', { focusInput: true }),
    },
    {
      group: '快捷指令',
      label: '开始 25 分钟番茄专注',
      hint: '专注工具',
      ic: 'focus',
      run: () => {
        startPomodoro();
        showToast('番茄钟已启动');
        navigateFn('focus');
      },
    },
    {
      group: '快捷指令',
      label: '切换深色 / 浅色主题',
      hint: '外观',
      ic: 'moon',
      run: () => toggleTheme(),
    },
    {
      group: '快捷指令',
      label: '导出全部数据备份 (JSON)',
      hint: '设置与备份',
      ic: 'download',
      run: () => {
        window.location.href = '/api/export?format=json';
      },
    },
  ];

  function renderList(results, query) {
    const q = query.trim().toLowerCase();
    const groups = [];

    const matchedActions = q
      ? staticActions.filter((a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q))
      : staticActions;

    if (q) {
      groups.push({
        title: '快速捕获',
        items: [
          {
            label: `保存灵感：「${query.trim()}」`,
            hint: '写入 Inbox',
            ic: 'inbox',
            run: async () => {
              await api('/api/inbox', { method: 'POST', body: { content: query.trim() } });
              showToast('灵感已保存到收件箱');
              navigateFn('inbox');
            },
          },
          {
            label: `创建任务：「${query.trim()}」`,
            hint: '新建待办',
            ic: 'tasks',
            run: async () => {
              await api('/api/tasks', { method: 'POST', body: { title: query.trim() } });
              showToast('任务已创建');
              navigateFn('tasks');
            },
          },
        ],
      });
    }

    if (results.notes?.length) {
      groups.push({
        title: '笔记',
        items: results.notes.map((n) => ({
          label: n.title,
          hint: '笔记',
          ic: 'notes',
          run: () => navigateFn('notes', { noteId: n.id }),
        })),
      });
    }
    if (results.tasks?.length) {
      groups.push({
        title: '任务',
        items: results.tasks.map((t) => ({
          label: t.title,
          hint: t.due_date || t.status,
          ic: 'tasks',
          run: () => navigateFn('tasks', { taskId: t.id }),
        })),
      });
    }
    if (results.projects?.length) {
      groups.push({
        title: '项目',
        items: results.projects.map((p) => ({
          label: p.name,
          hint: '项目',
          ic: 'folder',
          run: () => navigateFn('tasks', { projectId: p.id }),
        })),
      });
    }
    if (results.events?.length) {
      groups.push({
        title: '日程',
        items: results.events.map((ev) => ({
          label: ev.title,
          hint: (ev.start_at || '').slice(0, 10),
          ic: 'calendar',
          run: () => navigateFn('calendar'),
        })),
      });
    }
    if (matchedActions.length) {
      groups.push({ title: '快捷指令', items: matchedActions });
    }

    flatItems = [];
    let html = '';
    for (const g of groups) {
      html += `<div class="cmd-group-label">${escapeHtml(g.title)}</div>`;
      for (const item of g.items) {
        const idx = flatItems.length;
        flatItems.push(item);
        html += `
          <button type="button" class="cmd-item ${idx === selectedIdx ? 'selected' : ''}" data-idx="${idx}">
            <span style="display:flex;align-items:center;gap:9px;min-width:0;">
              ${icon(item.ic || 'search', 'icon icon-sm')}
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(item.label)}</span>
            </span>
            <span style="font-size:12px;color:var(--text-muted);flex-shrink:0;">${escapeHtml(item.hint || '')}</span>
          </button>
        `;
      }
    }

    if (!flatItems.length) {
      html = '<div class="empty-state">没有找到匹配项</div>';
    }
    listEl.innerHTML = html;

    listEl.querySelectorAll('.cmd-item').forEach((btn) => {
      btn.addEventListener('click', () => executeItem(Number(btn.dataset.idx)));
    });
  }

  async function executeItem(idx) {
    const item = flatItems[idx];
    if (!item) return;
    closeCommandPalette();
    await item.run();
  }

  async function fetchResults(q) {
    try {
      const data = await api(`/api/search?q=${encodeURIComponent(q)}`);
      selectedIdx = 0;
      renderList(data, q);
    } catch {
      // ignore
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => fetchResults(input.value), 120);
  });

  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatItems.length) {
        selectedIdx = (selectedIdx + 1) % flatItems.length;
        updateHighlight();
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatItems.length) {
        selectedIdx = (selectedIdx - 1 + flatItems.length) % flatItems.length;
        updateHighlight();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(selectedIdx);
    }
  });

  function updateHighlight() {
    listEl.querySelectorAll('.cmd-item').forEach((el, idx) => {
      el.classList.toggle('selected', idx === selectedIdx);
      if (idx === selectedIdx) el.scrollIntoView({ block: 'nearest' });
    });
  }

  input.focus();
  fetchResults('');
}

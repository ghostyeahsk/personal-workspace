import { api } from '../api.js';
import { icon } from '../icons.js';
import {
  escapeHtml,
  formatRelativeTime,
  PRIORITY_LABELS,
  showToast,
  state,
} from '../state.js';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 6) return '夜深了，注意休息';
  if (h < 12) return '早上好';
  if (h < 18) return '下午好';
  return '晚上好';
}

function formatChineseDate() {
  const d = new Date();
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日 · ${weekdays[d.getDay()]}`;
}

export async function renderDashboardView(container, navigate) {
  container.className = 'view-container';
  container.innerHTML = '<div class="page-max"><div class="empty-state">加载今日工作台...</div></div>';

  const data = await api('/api/dashboard');
  state.openInboxCount = data.stats.openInboxCount;

  const { stats, focusTasks, upcomingEvents, recentNotes, habits } = data;

  container.innerHTML = `
    <div class="page-max">
      <section class="dash-hero">
        <div>
          <h1 class="dash-greeting">${getGreeting()}</h1>
          <div class="dash-date">${formatChineseDate()}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary" id="dash-new-note">${icon('notes', 'icon icon-sm')} 新建笔记</button>
          <button type="button" class="btn btn-primary" id="dash-new-task">${icon('plus', 'icon icon-sm')} 新建任务</button>
        </div>
      </section>

      <form id="dash-quick-inbox" class="quick-capture-bar">
        <input id="dash-inbox-input" class="input" placeholder="随时记录一条灵感、想法或待办，回车即存入灵感收件箱..." autocomplete="off" />
        <button type="submit" class="btn btn-secondary">${icon('inbox', 'icon icon-sm')} 速记</button>
      </form>

      <section class="metrics-row" aria-label="今日概览">
        <div class="metric-card">
          <span class="metric-label">今日已完成任务</span>
          <span class="metric-value">${stats.todayDoneCount}</span>
          <span class="metric-sub">待推进 ${stats.totalOpenTasks} 项</span>
        </div>
        <div class="metric-card">
          <span class="metric-label">今日专注时长</span>
          <span class="metric-value">${stats.todayFocusMinutes} <span style="font-size:13px;font-weight:500;color:var(--text-secondary);">分钟</span></span>
          <span class="metric-sub">已完成 ${stats.todayFocusSessions} 个番茄钟</span>
        </div>
        <div class="metric-card">
          <span class="metric-label">今日习惯打卡</span>
          <span class="metric-value">${stats.habitsDoneToday} / ${stats.habitsTotal}</span>
          <span class="metric-sub">${stats.habitsTotal ? Math.round((stats.habitsDoneToday / stats.habitsTotal) * 100) : 0}% 完成率</span>
        </div>
        <div class="metric-card" style="cursor:pointer;" id="metric-inbox-card">
          <span class="metric-label">待整理灵感</span>
          <span class="metric-value">${stats.openInboxCount}</span>
          <span class="metric-sub">点击前往收件箱处理</span>
        </div>
      </section>

      <div class="dash-grid">
        <div class="dash-col">
          <section class="card">
            <div class="card-header">
              <h2 class="card-title">${icon('tasks', 'icon icon-sm')} 今日焦点任务</h2>
              <button type="button" class="btn btn-ghost btn-sm" id="dash-all-tasks">全部任务 ${icon('arrowRight', 'icon icon-sm')}</button>
            </div>
            <div class="card-body" style="padding:8px;">
              ${
                focusTasks.length
                  ? focusTasks
                      .map(
                        (t) => `
                    <div class="task-row" data-task-id="${t.id}">
                      <button type="button" class="checkbox-btn ${t.status === 'done' ? 'checked' : ''}" data-toggle-task="${t.id}" aria-label="完成任务">
                        ${icon('check', 'icon icon-sm')}
                      </button>
                      <div class="task-row-main" data-open-task="${t.id}">
                        <div class="task-row-title ${t.status === 'done' ? 'done' : ''}">${escapeHtml(t.title)}</div>
                        <div class="task-row-meta">
                          ${t.project_name ? `<span style="display:inline-flex;align-items:center;gap:4px;"><span class="dot" style="background:${escapeHtml(t.project_color || '#2563EB')};"></span>${escapeHtml(t.project_name)}</span>` : ''}
                          ${t.due_date ? `<span>截止 ${escapeHtml(t.due_date)}</span>` : ''}
                        </div>
                      </div>
                      <span class="pill priority-${t.priority}">${PRIORITY_LABELS[t.priority] || t.priority}</span>
                    </div>`
                      )
                      .join('')
                  : '<div class="empty-state">今日暂无待办焦点，享受轻松的一天或新建一个任务吧</div>'
              }
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title">${icon('notes', 'icon icon-sm')} 最近编辑笔记</h2>
              <button type="button" class="btn btn-ghost btn-sm" id="dash-all-notes">知识库 ${icon('arrowRight', 'icon icon-sm')}</button>
            </div>
            <div class="card-body" style="padding:8px;">
              ${
                recentNotes.length
                  ? recentNotes
                      .map(
                        (n) => `
                    <div class="task-row" style="cursor:pointer;" data-open-note="${n.id}">
                      ${icon(n.is_pinned ? 'pin' : 'notes', 'icon icon-sm')}
                      <div class="task-row-main">
                        <div class="task-row-title">${escapeHtml(n.title)}</div>
                        <div class="task-row-meta">
                          <span>更新于 ${formatRelativeTime(n.updated_at)}</span>
                          ${n.tags.slice(0, 2).map((tag) => `<span class="pill">#${escapeHtml(tag)}</span>`).join('')}
                        </div>
                      </div>
                    </div>`
                      )
                      .join('')
                  : '<div class="empty-state">还没有笔记，点击上方「新建笔记」开始沉淀知识</div>'
              }
            </div>
          </section>
        </div>

        <div class="dash-col">
          <section class="card">
            <div class="card-header">
              <h2 class="card-title">${icon('calendar', 'icon icon-sm')} 近期日程</h2>
              <button type="button" class="btn btn-ghost btn-sm" id="dash-all-cal">日历视图 ${icon('arrowRight', 'icon icon-sm')}</button>
            </div>
            <div class="card-body" style="padding:10px 14px;">
              ${
                upcomingEvents.length
                  ? upcomingEvents
                      .map(
                        (ev) => `
                    <div style="display:flex;align-items:flex-start;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-subtle);">
                      <span class="dot" style="background:${escapeHtml(ev.color || '#2563EB')};margin-top:6px;"></span>
                      <div style="min-width:0;flex:1;">
                        <div style="font-weight:500;font-size:13.5px;">${escapeHtml(ev.title)}</div>
                        <div style="font-size:12px;color:var(--text-muted);">${escapeHtml(ev.start_at.replace('T', ' '))}</div>
                      </div>
                    </div>`
                      )
                      .join('')
                  : '<div class="empty-state">未来 3 天暂无安排日程</div>'
              }
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title">${icon('flame', 'icon icon-sm')} 今日习惯打卡</h2>
              <button type="button" class="btn btn-ghost btn-sm" id="dash-all-focus">专注与习惯 ${icon('arrowRight', 'icon icon-sm')}</button>
            </div>
            <div class="card-body" style="padding:8px;">
              ${
                habits.length
                  ? habits
                      .map(
                        (h) => `
                    <div class="task-row">
                      <button type="button" class="checkbox-btn ${h.completedToday ? 'checked' : ''}" data-toggle-habit="${h.id}" style="${h.completedToday ? `background:${escapeHtml(h.color)};border-color:${escapeHtml(h.color)};` : ''}">
                        ${icon('check', 'icon icon-sm')}
                      </button>
                      <div class="task-row-main">
                        <div class="task-row-title">${escapeHtml(h.name)}</div>
                        <div class="task-row-meta">连续 ${h.currentStreak} 天 · 近 7 天 ${h.completedLast7}/${h.target_per_week}</div>
                      </div>
                    </div>`
                      )
                      .join('')
                  : '<div class="empty-state">暂无习惯，前往「专注与习惯」添加</div>'
              }
            </div>
          </section>
        </div>
      </div>
    </div>
  `;

  // Wire events
  container.querySelector('#dash-new-task').addEventListener('click', () => navigate('tasks', { openNew: true }));
  container.querySelector('#dash-new-note').addEventListener('click', async () => {
    const res = await api('/api/notes', { method: 'POST', body: { title: '未命名笔记', content: '' } });
    navigate('notes', { noteId: res.note.id });
  });
  container.querySelector('#dash-all-tasks').addEventListener('click', () => navigate('tasks'));
  container.querySelector('#dash-all-notes').addEventListener('click', () => navigate('notes'));
  container.querySelector('#dash-all-cal').addEventListener('click', () => navigate('calendar'));
  container.querySelector('#dash-all-focus').addEventListener('click', () => navigate('focus'));
  container.querySelector('#metric-inbox-card').addEventListener('click', () => navigate('inbox'));

  container.querySelector('#dash-quick-inbox').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = container.querySelector('#dash-inbox-input');
    const content = input.value.trim();
    if (!content) return;
    await api('/api/inbox', { method: 'POST', body: { content } });
    input.value = '';
    showToast('已记录到灵感收件箱');
    renderDashboardView(container, navigate);
  });

  container.querySelectorAll('[data-toggle-task]').forEach((btn) => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const id = btn.dataset.toggleTask;
      const isDone = btn.classList.contains('checked');
      await api(`/api/tasks/${id}`, { method: 'PATCH', body: { status: isDone ? 'todo' : 'done' } });
      showToast(isDone ? '已恢复为待办' : '任务已完成');
      renderDashboardView(container, navigate);
    });
  });

  container.querySelectorAll('[data-open-task]').forEach((el) => {
    el.addEventListener('click', () => navigate('tasks', { taskId: el.dataset.openTask }));
  });

  container.querySelectorAll('[data-open-note]').forEach((el) => {
    el.addEventListener('click', () => navigate('notes', { noteId: el.dataset.openNote }));
  });

  container.querySelectorAll('[data-toggle-habit]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/habits/${btn.dataset.toggleHabit}/toggle`, { method: 'POST', body: {} });
      renderDashboardView(container, navigate);
    });
  });
}

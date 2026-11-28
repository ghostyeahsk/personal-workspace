import { api } from '../api.js';
import { icon } from '../icons.js';
import {
  escapeHtml,
  formatClock,
  pausePomodoro,
  resetPomodoro,
  setPomodoroMode,
  showToast,
  startPomodoro,
  state,
} from '../state.js';

export async function renderFocusView(container, navigate) {
  container.className = 'view-container';
  const [focusData, habitsData, tasksData] = await Promise.all([
    api('/api/focus'),
    api('/api/habits'),
    api('/api/tasks'),
  ]);

  const openTasks = tasksData.tasks.filter((t) => t.status !== 'done');
  const pomo = state.pomodoro;

  container.innerHTML = `
    <div class="page-max">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">专注与习惯</h1>
          <div style="font-size:13px;color:var(--text-secondary);">今日已专注 ${focusData.stats.todayMinutes} 分钟 · 本周累计 ${focusData.stats.weekMinutes} 分钟</div>
        </div>
      </div>

      <div class="focus-grid">
        <div style="display:flex;flex-direction:column;gap:16px;">
          <section class="card pomo-card">
            <div class="segmented">
              <button type="button" class="${pomo.mode === 'focus' ? 'active' : ''}" data-pomo-mode="focus">专注 25m</button>
              <button type="button" class="${pomo.mode === 'short_break' ? 'active' : ''}" data-pomo-mode="short_break">短休 5m</button>
              <button type="button" class="${pomo.mode === 'long_break' ? 'active' : ''}" data-pomo-mode="long_break">长休 15m</button>
            </div>

            <div id="pomo-clock-display" class="pomo-clock">${formatClock(pomo.remainingSec)}</div>

            <div class="field-group" style="width:100%;text-align:left;">
              <label class="field-label" for="pomo-task-select">绑定当前任务（可选）</label>
              <select id="pomo-task-select" class="select">
                <option value="">自由专注（不绑定任务）</option>
                ${openTasks
                  .map(
                    (t) => `<option value="${t.id}" ${pomo.taskId === t.id ? 'selected' : ''}>${escapeHtml(t.title)}</option>`
                  )
                  .join('')}
              </select>
            </div>

            <div style="display:flex;gap:10px;">
              <button type="button" class="btn btn-primary" id="pomo-toggle" style="min-width:120px;">
                ${pomo.running ? `${icon('pause', 'icon icon-sm')} 暂停` : `${icon('play', 'icon icon-sm')} 开始专注`}
              </button>
              <button type="button" class="btn btn-secondary" id="pomo-reset">${icon('rotate', 'icon icon-sm')} 重置</button>
              <button type="button" class="btn btn-ghost btn-sm" id="pomo-log-now" title="直接记录一次已完成专注">手动打卡</button>
            </div>
          </section>

          <section class="card">
            <div class="card-header">
              <h2 class="card-title">最近专注记录</h2>
              <span class="pill">今日 ${focusData.stats.todaySessions} 次</span>
            </div>
            <div class="card-body" style="padding:8px 14px;">
              ${
                focusData.sessions.length
                  ? focusData.sessions
                      .slice(0, 6)
                      .map(
                        (s) => `
                    <div style="display:flex;align-items:center;justify-content:space-between;padding:7px 0;border-bottom:1px solid var(--border-subtle);font-size:13px;">
                      <div style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                        ${s.task_title ? escapeHtml(s.task_title) : s.mode === 'focus' ? '自由专注' : '休息时段'}
                      </div>
                      <span class="pill">${s.duration_minutes} 分钟</span>
                    </div>`
                      )
                      .join('')
                  : '<div class="empty-state">还没有专注记录，启动你的第一个番茄钟吧</div>'
              }
            </div>
          </section>
        </div>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">${icon('flame', 'icon icon-sm')} 每日习惯打卡</h2>
            <button type="button" class="btn btn-primary btn-sm" id="btn-new-habit">${icon('plus', 'icon icon-sm')} 新建习惯</button>
          </div>
          <div>
            ${
              habitsData.habits.length
                ? habitsData.habits
                    .map((h) => {
                      const last7 = h.stats.last30Days.slice(-7);
                      return `
                        <div class="habit-card">
                          <div class="habit-top">
                            <div style="display:flex;align-items:center;gap:10px;min-width:0;">
                              <span class="dot" style="background:${escapeHtml(h.color)};width:10px;height:10px;"></span>
                              <div>
                                <div style="font-weight:600;font-size:14px;">${escapeHtml(h.name)}</div>
                                <div style="font-size:12px;color:var(--text-muted);">
                                  当前连续 ${h.stats.currentStreak} 天 · 最佳 ${h.stats.bestStreak} 天 · 本周 ${h.stats.completedLast7}/${h.target_per_week}
                                </div>
                              </div>
                            </div>
                            <div style="display:flex;align-items:center;gap:8px;">
                              <div class="habit-week-strip">
                                ${last7
                                  .map((day) => {
                                    const label = day.date.slice(8);
                                    return `
                                      <button type="button" class="habit-day-btn ${day.completed ? 'done' : ''}"
                                        style="${day.completed ? `background:${escapeHtml(h.color)};` : ''}"
                                        data-habit-toggle="${h.id}" data-habit-date="${day.date}"
                                        title="${day.date}">
                                        ${label}
                                      </button>`;
                                  })
                                  .join('')}
                              </div>
                              <button type="button" class="btn-icon" data-habit-del="${h.id}" title="删除习惯">${icon('trash', 'icon icon-sm')}</button>
                            </div>
                          </div>
                          <div class="heat-strip" title="近 30 天打卡趋势">
                            ${h.stats.last30Days
                              .map(
                                (d) =>
                                  `<div class="heat-cell" style="${d.completed ? `background:${escapeHtml(h.color)};` : ''}" title="${d.date} ${d.completed ? '已完成' : '未打卡'}"></div>`
                              )
                              .join('')}
                          </div>
                        </div>`;
                    })
                    .join('')
                : '<div class="empty-state">还没有添加习惯，点击右上角「新建习惯」开始持续积累</div>'
            }
          </div>
        </section>
      </div>
    </div>
  `;

  // Pomodoro controls
  container.querySelectorAll('[data-pomo-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setPomodoroMode(btn.dataset.pomoMode);
      renderFocusView(container, navigate);
    });
  });

  container.querySelector('#pomo-task-select').addEventListener('change', (e) => {
    state.pomodoro.taskId = e.target.value;
  });

  container.querySelector('#pomo-toggle').addEventListener('click', () => {
    if (state.pomodoro.running) pausePomodoro();
    else startPomodoro();
    renderFocusView(container, navigate);
  });

  container.querySelector('#pomo-reset').addEventListener('click', () => {
    resetPomodoro();
    renderFocusView(container, navigate);
  });

  container.querySelector('#pomo-log-now').addEventListener('click', async () => {
    const dur = state.pomodoro.durations[state.pomodoro.mode];
    await api('/api/focus', {
      method: 'POST',
      body: { mode: state.pomodoro.mode, duration_minutes: dur, task_id: state.pomodoro.taskId || null },
    });
    showToast(`已记录 ${dur} 分钟专注`);
    renderFocusView(container, navigate);
  });

  // Habit controls
  container.querySelector('#btn-new-habit').addEventListener('click', () => {
    openNewHabitModal(() => renderFocusView(container, navigate));
  });

  container.querySelectorAll('[data-habit-toggle]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/habits/${btn.dataset.habitToggle}/toggle`, {
        method: 'POST',
        body: { date: btn.dataset.habitDate },
      });
      renderFocusView(container, navigate);
    });
  });

  container.querySelectorAll('[data-habit-del]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!window.confirm('确定删除该习惯及其打卡记录吗？')) return;
      await api(`/api/habits/${btn.dataset.habitDel}`, { method: 'DELETE' });
      showToast('习惯已删除');
      renderFocusView(container, navigate);
    });
  });
}

function openNewHabitModal(onSaved) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" id="hb-bg">
      <div class="modal-card">
        <div class="card-header">
          <h2 class="card-title">新建习惯</h2>
          <button type="button" class="btn-icon" id="hb-close">${icon('close', 'icon')}</button>
        </div>
        <form id="hb-form" class="card-body" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field-group">
            <label class="field-label" for="hb-name">习惯名称</label>
            <input id="hb-name" class="input" placeholder="例如：每日写作 500 字" required autofocus />
          </div>
          <div class="field-row-2">
            <div class="field-group">
              <label class="field-label" for="hb-target">每周目标天数</label>
              <input id="hb-target" type="number" min="1" max="7" class="input" value="7" />
            </div>
            <div class="field-group">
              <label class="field-label" for="hb-color">主题色</label>
              <select id="hb-color" class="select">
                <option value="#0D9488">青绿</option>
                <option value="#2563EB">钴蓝</option>
                <option value="#D97706">琥珀</option>
                <option value="#0284C7">天蓝</option>
              </select>
            </div>
          </div>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="btn btn-secondary" id="hb-cancel">取消</button>
            <button type="submit" class="btn btn-primary">创建习惯</button>
          </div>
        </form>
      </div>
    </div>
  `;
  const close = () => {
    root.innerHTML = '';
  };
  root.querySelector('#hb-bg').addEventListener('click', (e) => {
    if (e.target.id === 'hb-bg') close();
  });
  root.querySelector('#hb-close').addEventListener('click', close);
  root.querySelector('#hb-cancel').addEventListener('click', close);
  root.querySelector('#hb-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = root.querySelector('#hb-name').value.trim();
    if (!name) return;
    await api('/api/habits', {
      method: 'POST',
      body: {
        name,
        target_per_week: Number(root.querySelector('#hb-target').value) || 7,
        color: root.querySelector('#hb-color').value,
      },
    });
    close();
    showToast('习惯已创建');
    onSaved();
  });
}

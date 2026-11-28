import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, formatDateISO, showToast } from '../state.js';

let calMode = 'month'; // month | week | day
let anchorDate = new Date();

function addDays(date, n) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
  return d;
}

export async function renderCalendarView(container, navigate) {
  container.className = 'view-container';
  const todayStr = formatDateISO(new Date());

  const { fromStr, toStr, titleLabel, days } = computeRange(anchorDate, calMode);
  const { events, dueTasks } = await api(`/api/events?from=${fromStr}&to=${toStr}`);

  // Group by YYYY-MM-DD
  const eventsByDay = new Map();
  for (const ev of events) {
    const key = (ev.start_at || '').slice(0, 10);
    if (!eventsByDay.has(key)) eventsByDay.set(key, []);
    eventsByDay.get(key).push(ev);
  }
  const tasksByDay = new Map();
  for (const t of dueTasks) {
    const key = t.due_date;
    if (!key) continue;
    if (!tasksByDay.has(key)) tasksByDay.set(key, []);
    tasksByDay.get(key).push(t);
  }

  container.innerHTML = `
    <div class="page-max">
      <div class="toolbar-row">
        <div style="display:flex;align-items:center;gap:12px;">
          <h1 style="font-size:20px;font-weight:700;margin:0;letter-spacing:-0.02em;">${escapeHtml(titleLabel)}</h1>
          <div style="display:flex;align-items:center;gap:4px;">
            <button type="button" class="btn btn-secondary btn-sm" id="cal-prev">${icon('chevronLeft', 'icon icon-sm')}</button>
            <button type="button" class="btn btn-secondary btn-sm" id="cal-today">今天</button>
            <button type="button" class="btn btn-secondary btn-sm" id="cal-next">${icon('chevronRight', 'icon icon-sm')}</button>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <div class="segmented">
            <button type="button" class="${calMode === 'month' ? 'active' : ''}" data-cal-mode="month">月</button>
            <button type="button" class="${calMode === 'week' ? 'active' : ''}" data-cal-mode="week">周</button>
            <button type="button" class="${calMode === 'day' ? 'active' : ''}" data-cal-mode="day">日</button>
          </div>
          <button type="button" class="btn btn-primary" id="cal-new-event">${icon('plus', 'icon icon-sm')} 新建日程</button>
        </div>
      </div>

      ${
        calMode === 'month'
          ? renderMonthHtml(days, anchorDate.getMonth(), todayStr, eventsByDay, tasksByDay)
          : calMode === 'week'
          ? renderWeekHtml(days, todayStr, eventsByDay, tasksByDay)
          : renderDayHtml(days[0], todayStr, eventsByDay, tasksByDay)
      }
    </div>
  `;

  container.querySelector('#cal-prev').addEventListener('click', () => {
    if (calMode === 'month') anchorDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1);
    else if (calMode === 'week') anchorDate = addDays(anchorDate, -7);
    else anchorDate = addDays(anchorDate, -1);
    renderCalendarView(container, navigate);
  });

  container.querySelector('#cal-next').addEventListener('click', () => {
    if (calMode === 'month') anchorDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1);
    else if (calMode === 'week') anchorDate = addDays(anchorDate, 7);
    else anchorDate = addDays(anchorDate, 1);
    renderCalendarView(container, navigate);
  });

  container.querySelector('#cal-today').addEventListener('click', () => {
    anchorDate = new Date();
    renderCalendarView(container, navigate);
  });

  container.querySelectorAll('[data-cal-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      calMode = btn.dataset.calMode;
      renderCalendarView(container, navigate);
    });
  });

  container.querySelector('#cal-new-event').addEventListener('click', () => {
    openEventModal(null, formatDateISO(anchorDate), () => renderCalendarView(container, navigate));
  });

  container.querySelectorAll('[data-cal-date]').forEach((cell) => {
    cell.addEventListener('click', (e) => {
      if (e.target.closest('[data-event-id]') || e.target.closest('[data-task-id]')) return;
      openEventModal(null, cell.dataset.calDate, () => renderCalendarView(container, navigate));
    });
  });

  container.querySelectorAll('[data-event-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      const ev = events.find((x) => x.id === el.dataset.eventId);
      if (ev) openEventModal(ev, ev.start_at.slice(0, 10), () => renderCalendarView(container, navigate));
    });
  });

  container.querySelectorAll('[data-task-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      navigate('tasks', { taskId: el.dataset.taskId });
    });
  });
}

function computeRange(anchor, mode) {
  if (mode === 'month') {
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const gridStart = addDays(first, -startOffset);
    const days = Array.from({ length: 42 }, (_, idx) => addDays(gridStart, idx));
    return {
      fromStr: formatDateISO(days[0]),
      toStr: formatDateISO(days[41]),
      titleLabel: `${anchor.getFullYear()} 年 ${anchor.getMonth() + 1} 月`,
      days,
    };
  }
  if (mode === 'week') {
    const startOffset = (anchor.getDay() + 6) % 7;
    const monday = addDays(anchor, -startOffset);
    const days = Array.from({ length: 7 }, (_, idx) => addDays(monday, idx));
    return {
      fromStr: formatDateISO(days[0]),
      toStr: formatDateISO(days[6]),
      titleLabel: `${formatDateISO(days[0])} ~ ${formatDateISO(days[6])}`,
      days,
    };
  }
  const d = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate());
  return {
    fromStr: formatDateISO(d),
    toStr: formatDateISO(d),
    titleLabel: `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日`,
    days: [d],
  };
}

function renderMonthHtml(days, currentMonth, todayStr, eventsByDay, tasksByDay) {
  const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  return `
    <div class="cal-grid-month">
      ${weekdays.map((w) => `<div class="cal-weekday">${w}</div>`).join('')}
      ${days
        .map((d) => {
          const iso = formatDateISO(d);
          const evs = eventsByDay.get(iso) || [];
          const tks = tasksByDay.get(iso) || [];
          return `
            <div class="cal-cell ${d.getMonth() !== currentMonth ? 'other-month' : ''}" data-cal-date="${iso}">
              <span class="cal-day-num ${iso === todayStr ? 'today' : ''}">${d.getDate()}</span>
              ${evs
                .slice(0, 3)
                .map(
                  (ev) =>
                    `<div class="cal-item cal-event-item" style="background:${escapeHtml(ev.color || '#2563EB')};" data-event-id="${ev.id}">${escapeHtml(ev.start_at.slice(11, 16) ? ev.start_at.slice(11, 16) + ' ' : '')}${escapeHtml(ev.title)}</div>`
                )
                .join('')}
              ${tks
                .slice(0, 2)
                .map(
                  (t) =>
                    `<div class="cal-item cal-task-item ${t.status === 'done' ? 'done' : ''}" data-task-id="${t.id}">✓ ${escapeHtml(t.title)}</div>`
                )
                .join('')}
            </div>`;
        })
        .join('')}
    </div>
  `;
}

function renderWeekHtml(days, todayStr, eventsByDay, tasksByDay) {
  const names = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return `
    <div class="cal-week-grid">
      ${days
        .map((d) => {
          const iso = formatDateISO(d);
          const evs = eventsByDay.get(iso) || [];
          const tks = tasksByDay.get(iso) || [];
          return `
            <div class="cal-day-col ${iso === todayStr ? 'is-today' : ''}" data-cal-date="${iso}">
              <div style="display:flex;align-items:center;justify-content:space-between;padding-bottom:6px;border-bottom:1px solid var(--border-subtle);">
                <span style="font-size:12.5px;font-weight:600;color:var(--text-secondary);">${names[d.getDay()]}</span>
                <span class="cal-day-num ${iso === todayStr ? 'today' : ''}">${d.getDate()}</span>
              </div>
              ${evs
                .map(
                  (ev) =>
                    `<div class="cal-item cal-event-item" style="background:${escapeHtml(ev.color || '#2563EB')};padding:6px 8px;white-space:normal;" data-event-id="${ev.id}">
                      <div style="font-size:11px;opacity:0.9;">${escapeHtml(ev.start_at.slice(11, 16) || '全天')}</div>
                      <div>${escapeHtml(ev.title)}</div>
                    </div>`
                )
                .join('')}
              ${tks
                .map(
                  (t) =>
                    `<div class="cal-item cal-task-item ${t.status === 'done' ? 'done' : ''}" style="padding:5px 7px;white-space:normal;" data-task-id="${t.id}">✓ ${escapeHtml(t.title)}</div>`
                )
                .join('')}
              ${!evs.length && !tks.length ? '<div style="font-size:12px;color:var(--text-muted);text-align:center;margin-top:24px;">空闲</div>' : ''}
            </div>`;
        })
        .join('')}
    </div>
  `;
}

function renderDayHtml(day, todayStr, eventsByDay, tasksByDay) {
  const iso = formatDateISO(day);
  const evs = eventsByDay.get(iso) || [];
  const tks = tasksByDay.get(iso) || [];
  return `
    <div class="dash-grid">
      <div class="card">
        <div class="card-header">
          <h2 class="card-title">日程安排 (${evs.length})</h2>
          <button type="button" class="btn btn-secondary btn-sm" data-cal-date="${iso}">+ 添加日程</button>
        </div>
        <div class="card-body">
          ${
            evs.length
              ? evs
                  .map(
                    (ev) => `
                <div style="padding:10px 12px;border-radius:8px;border:1px solid var(--border-subtle);margin-bottom:8px;cursor:pointer;display:flex;gap:10px;" data-event-id="${ev.id}">
                  <span class="dot" style="background:${escapeHtml(ev.color || '#2563EB')};margin-top:6px;"></span>
                  <div>
                    <div style="font-weight:600;">${escapeHtml(ev.title)}</div>
                    <div style="font-size:12.5px;color:var(--text-secondary);">${escapeHtml(ev.start_at.replace('T', ' '))} ~ ${escapeHtml(ev.end_at.replace('T', ' '))}</div>
                    ${ev.description ? `<div style="font-size:12.5px;color:var(--text-muted);margin-top:4px;">${escapeHtml(ev.description)}</div>` : ''}
                  </div>
                </div>`
                  )
                  .join('')
              : '<div class="empty-state">当日暂无日程事件</div>'
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <h2 class="card-title">当日截止任务 (${tks.length})</h2>
        </div>
        <div class="card-body">
          ${
            tks.length
              ? tks
                  .map(
                    (t) => `
                <div class="task-row" data-task-id="${t.id}">
                  <div class="task-row-main">
                    <div class="task-row-title ${t.status === 'done' ? 'done' : ''}">${escapeHtml(t.title)}</div>
                    <div class="task-row-meta">${t.project_name ? escapeHtml(t.project_name) : '未归类'}</div>
                  </div>
                </div>`
                  )
                  .join('')
              : '<div class="empty-state">当日无截止任务</div>'
          }
        </div>
      </div>
    </div>
  `;
}

function openEventModal(ev, defaultDate, onSaved) {
  const root = document.getElementById('modal-root');
  if (!root) return;
  const isNew = !ev;
  const defaultStart = ev?.start_at || `${defaultDate}T09:00`;
  const defaultEnd = ev?.end_at || `${defaultDate}T10:00`;

  root.innerHTML = `
    <div class="modal-backdrop" id="ev-modal-bg">
      <div class="modal-card">
        <div class="card-header">
          <h2 class="card-title">${isNew ? '新建日程' : '编辑日程'}</h2>
          <button type="button" class="btn-icon" id="ev-close">${icon('close', 'icon')}</button>
        </div>
        <form id="ev-form" class="card-body" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field-group">
            <label class="field-label" for="ev-title">日程标题</label>
            <input id="ev-title" class="input" value="${escapeHtml(ev?.title || '')}" placeholder="例如：深度工作 / 产品评审" required autofocus />
          </div>
          <div class="field-row-2">
            <div class="field-group">
              <label class="field-label" for="ev-start">开始时间</label>
              <input id="ev-start" type="datetime-local" class="input" value="${escapeHtml(defaultStart.slice(0, 16))}" required />
            </div>
            <div class="field-group">
              <label class="field-label" for="ev-end">结束时间</label>
              <input id="ev-end" type="datetime-local" class="input" value="${escapeHtml(defaultEnd.slice(0, 16))}" required />
            </div>
          </div>
          <div class="field-group">
            <label class="field-label" for="ev-color">标识色</label>
            <select id="ev-color" class="select">
              <option value="#2563EB" ${(ev?.color || '#2563EB') === '#2563EB' ? 'selected' : ''}>钴蓝（默认）</option>
              <option value="#0D9488" ${ev?.color === '#0D9488' ? 'selected' : ''}>青绿（复盘/学习）</option>
              <option value="#D97706" ${ev?.color === '#D97706' ? 'selected' : ''}>琥珀（重要会议）</option>
              <option value="#DC2626" ${ev?.color === '#DC2626' ? 'selected' : ''}>赤红（截止/紧急）</option>
            </select>
          </div>
          <div class="field-group">
            <label class="field-label" for="ev-desc">备注</label>
            <textarea id="ev-desc" class="textarea" style="min-height:72px;">${escapeHtml(ev?.description || '')}</textarea>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;">
            ${!isNew ? `<button type="button" class="btn btn-danger btn-sm" id="ev-del">${icon('trash', 'icon icon-sm')} 删除</button>` : '<span></span>'}
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-secondary" id="ev-cancel">取消</button>
              <button type="submit" class="btn btn-primary">${isNew ? '创建日程' : '保存'}</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  `;

  const close = () => {
    root.innerHTML = '';
  };
  root.querySelector('#ev-modal-bg').addEventListener('click', (e) => {
    if (e.target.id === 'ev-modal-bg') close();
  });
  root.querySelector('#ev-close').addEventListener('click', close);
  root.querySelector('#ev-cancel').addEventListener('click', close);

  if (!isNew) {
    root.querySelector('#ev-del').addEventListener('click', async () => {
      await api(`/api/events/${ev.id}`, { method: 'DELETE' });
      close();
      showToast('日程已删除');
      onSaved();
    });
  }

  root.querySelector('#ev-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      title: root.querySelector('#ev-title').value.trim(),
      start_at: root.querySelector('#ev-start').value,
      end_at: root.querySelector('#ev-end').value,
      color: root.querySelector('#ev-color').value,
      description: root.querySelector('#ev-desc').value,
    };
    if (!payload.title) return;
    if (isNew) {
      await api('/api/events', { method: 'POST', body: payload });
      showToast('日程已创建');
    } else {
      await api(`/api/events/${ev.id}`, { method: 'PATCH', body: payload });
      showToast('日程已更新');
    }
    close();
    onSaved();
  });
}

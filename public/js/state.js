import { api } from './api.js';

export const state = {
  route: 'dashboard',
  routeParams: {},
  authEnabled: false,
  authenticated: true,
  theme: document.documentElement.getAttribute('data-theme') || 'light',
  sidebarOpen: false,
  openInboxCount: 0,

  // Persistent Pomodoro timer across views
  pomodoro: {
    mode: 'focus', // focus | short_break | long_break
    durations: { focus: 25, short_break: 5, long_break: 15 },
    remainingSec: 25 * 60,
    running: false,
    startedAt: null,
    taskId: '',
    intervalId: null,
  },
};

const listeners = new Set();

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(event = 'update') {
  for (const fn of listeners) fn(event);
}

export function showToast(message) {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.2s';
    setTimeout(() => el.remove(), 220);
  }, 2400);
}

export function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatRelativeTime(ts) {
  if (!ts) return '';
  const diff = Date.now() - ts;
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

export function formatClock(sec) {
  const m = Math.floor(Math.max(0, sec) / 60);
  const s = Math.max(0, sec) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PRIORITY_LABELS = {
  urgent: '紧急',
  high: '高',
  medium: '中',
  low: '低',
};

export const STATUS_LABELS = {
  todo: '待办',
  in_progress: '进行中',
  done: '已完成',
};

export function setTheme(nextTheme) {
  state.theme = nextTheme;
  document.documentElement.setAttribute('data-theme', nextTheme);
  try {
    localStorage.setItem('pw-theme', nextTheme);
  } catch {
    // ignore
  }
  notify('theme');
}

export function toggleTheme() {
  setTheme(state.theme === 'dark' ? 'light' : 'dark');
}

// Pomodoro controls
export function setPomodoroMode(mode) {
  pausePomodoro();
  state.pomodoro.mode = mode;
  state.pomodoro.remainingSec = state.pomodoro.durations[mode] * 60;
  state.pomodoro.startedAt = null;
  notify('pomodoro');
}

export function startPomodoro() {
  if (state.pomodoro.running) return;
  state.pomodoro.running = true;
  if (!state.pomodoro.startedAt) state.pomodoro.startedAt = Date.now();
  state.pomodoro.intervalId = setInterval(async () => {
    state.pomodoro.remainingSec -= 1;
    if (state.pomodoro.remainingSec <= 0) {
      pausePomodoro();
      const dur = state.pomodoro.durations[state.pomodoro.mode];
      try {
        await api('/api/focus', {
          method: 'POST',
          body: {
            mode: state.pomodoro.mode,
            duration_minutes: dur,
            task_id: state.pomodoro.taskId || null,
            started_at: state.pomodoro.startedAt,
          },
        });
        showToast(state.pomodoro.mode === 'focus' ? `已完成 ${dur} 分钟专注，已记录！` : '休息结束，准备开始下一轮专注');
      } catch {
        // ignore
      }
      state.pomodoro.remainingSec = dur * 60;
      state.pomodoro.startedAt = null;
      notify('pomodoro-complete');
    } else {
      notify('pomodoro');
    }
  }, 1000);
  notify('pomodoro');
}

export function pausePomodoro() {
  state.pomodoro.running = false;
  if (state.pomodoro.intervalId) {
    clearInterval(state.pomodoro.intervalId);
    state.pomodoro.intervalId = null;
  }
  notify('pomodoro');
}

export function resetPomodoro() {
  pausePomodoro();
  state.pomodoro.remainingSec = state.pomodoro.durations[state.pomodoro.mode] * 60;
  state.pomodoro.startedAt = null;
  notify('pomodoro');
}

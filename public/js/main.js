import { api, setUnauthorizedHandler } from './api.js';
import { icon } from './icons.js';
import {
  formatClock,
  state,
  subscribe,
  toggleTheme,
} from './state.js';
import { initCommandPalette, openCommandPalette } from './components/command-palette.js';
import { renderLoginView } from './components/login-view.js';
import { renderOverviewView } from './views/overview.js';
import { renderLearningView } from './views/learning.js';
import { renderMediaView } from './views/media.js';
import { renderWorkView } from './views/work.js';
import { renderFitnessView } from './views/fitness.js';
import { renderDashboardView } from './views/dashboard.js';
import { renderInboxView } from './views/inbox.js';
import { renderTasksView } from './views/tasks.js';
import { renderNotesView } from './views/notes.js';
import { renderCalendarView } from './views/calendar.js';
import { renderFocusView } from './views/focus.js';
import { renderSettingsView } from './views/settings.js';

const PILLAR_ITEMS = [
  { key: 'overview', label: '总览热力图', icon: 'overview' },
  { key: 'learning', label: '学习（英/日/汉）', icon: 'learning' },
  { key: 'media', label: '媒体（口播剪辑）', icon: 'media' },
  { key: 'work', label: '工作（AI 项目）', icon: 'work' },
  { key: 'fitness', label: '健身（薄肌打卡）', icon: 'fitness' },
];

const TOOL_ITEMS = [
  { key: 'dashboard', label: '每日仪表盘', icon: 'dashboard' },
  { key: 'inbox', label: '灵感速记', icon: 'inbox', badge: true },
  { key: 'tasks', label: '任务与项目', icon: 'tasks' },
  { key: 'notes', label: '笔记知识库', icon: 'notes' },
  { key: 'calendar', label: '日程时间线', icon: 'calendar' },
  { key: 'focus', label: '专注与习惯', icon: 'focus' },
];

const VIEW_MAP = {
  overview: { title: '总览热力图', render: renderOverviewView },
  learning: { title: '学习 · 英语 / 日语 / 汉语', render: renderLearningView },
  media: { title: '媒体 · 个人口播与剪辑', render: renderMediaView },
  work: { title: '工作 · AI 项目与学习', render: renderWorkView },
  fitness: { title: '健身 · 每周薄肌 Check', render: renderFitnessView },
  dashboard: { title: '每日仪表盘', render: renderDashboardView },
  inbox: { title: '灵感速记', render: renderInboxView },
  tasks: { title: '任务与项目', render: renderTasksView },
  notes: { title: '笔记知识库', render: renderNotesView },
  calendar: { title: '日程时间线', render: renderCalendarView },
  focus: { title: '专注与习惯', render: renderFocusView },
  settings: { title: '设置与备份', render: renderSettingsView },
};

const appEl = document.getElementById('app');

function renderShell() {
  appEl.innerHTML = `
    <div class="app-shell">
      <div id="sidebar-overlay" class="sidebar-overlay"></div>
      <aside id="sidebar" class="sidebar" aria-label="主导航">
        <div class="sidebar-header">
          <div class="brand">
            <img src="/icon.svg" alt="个人工作台" class="brand-logo" />
            <span>个人工作台</span>
          </div>
          <button type="button" class="btn-icon" id="btn-theme-toggle" title="切换深色/浅色主题">
            ${icon(state.theme === 'dark' ? 'sun' : 'moon', 'icon icon-sm')}
          </button>
        </div>

        <button type="button" class="sidebar-search-btn" id="btn-open-cmd">
          <span class="sidebar-search-left">
            ${icon('search', 'icon icon-sm')}
            <span>全局搜索 / 指令</span>
          </span>
          <span class="kbd">⌘K</span>
        </button>

        <nav class="sidebar-nav">
          <div class="nav-section-label">核心领域</div>
          ${PILLAR_ITEMS.map(
            (item) => `
            <button type="button" class="nav-item ${state.route === item.key ? 'active' : ''}" data-nav="${item.key}">
              <span class="nav-item-left">
                ${icon(item.icon, 'icon icon-sm')}
                <span>${item.label}</span>
              </span>
            </button>`
          ).join('')}

          <div class="nav-section-label" style="margin-top:8px;">通用工具</div>
          ${TOOL_ITEMS.map(
            (item) => `
            <button type="button" class="nav-item ${state.route === item.key ? 'active' : ''}" data-nav="${item.key}">
              <span class="nav-item-left">
                ${icon(item.icon, 'icon icon-sm')}
                <span>${item.label}</span>
              </span>
              ${item.badge ? `<span class="nav-badge" id="nav-inbox-badge" style="display:none;">0</span>` : ''}
            </button>`
          ).join('')}

          <div class="nav-section-label" style="margin-top:8px;">系统</div>
          <button type="button" class="nav-item ${state.route === 'settings' ? 'active' : ''}" data-nav="settings">
            <span class="nav-item-left">
              ${icon('settings', 'icon icon-sm')}
              <span>设置与备份</span>
            </span>
          </button>
        </nav>

        <div class="sidebar-footer">
          <span style="font-size:11.5px;color:var(--text-muted);">SQLite 本地私有存储</span>
          <a href="/api/export?format=json" download class="btn-icon" title="快速导出 JSON 备份">
            ${icon('download', 'icon icon-sm')}
          </a>
        </div>
      </aside>

      <div class="main-area">
        <header class="topbar">
          <div class="topbar-left">
            <button type="button" class="mobile-menu-btn" id="btn-mobile-menu" aria-label="打开导航">
              ${icon('menu', 'icon')}
            </button>
            <h2 id="topbar-title" class="topbar-title">${VIEW_MAP[state.route]?.title || '个人工作台'}</h2>
          </div>
          <div class="topbar-right">
            <button type="button" id="topbar-pomo-pill" class="focus-mini-pill" style="display:none;" title="点击进入专注视图"></button>
            <button type="button" class="btn btn-secondary btn-sm" id="topbar-cmd-btn">
              ${icon('search', 'icon icon-sm')} <span class="hide-sm">搜索</span> <span class="kbd">⌘K</span>
            </button>
          </div>
        </header>
        <main id="view-root" class="view-container"></main>
      </div>
    </div>
  `;

  // Wire shell events
  const sidebar = appEl.querySelector('#sidebar');
  const overlay = appEl.querySelector('#sidebar-overlay');
  const closeMobileSidebar = () => {
    sidebar.classList.remove('open');
    overlay.classList.remove('open');
  };

  appEl.querySelector('#btn-mobile-menu').addEventListener('click', () => {
    sidebar.classList.toggle('open');
    overlay.classList.toggle('open');
  });
  overlay.addEventListener('click', closeMobileSidebar);

  appEl.querySelector('#btn-theme-toggle').addEventListener('click', () => {
    toggleTheme();
    appEl.querySelector('#btn-theme-toggle').innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon', 'icon icon-sm');
  });

  appEl.querySelector('#btn-open-cmd').addEventListener('click', openCommandPalette);
  appEl.querySelector('#topbar-cmd-btn').addEventListener('click', openCommandPalette);
  appEl.querySelector('#topbar-pomo-pill').addEventListener('click', () => navigate('focus'));

  appEl.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeMobileSidebar();
      navigate(btn.dataset.nav);
    });
  });
}

function updateChrome() {
  const titleEl = document.getElementById('topbar-title');
  if (titleEl) titleEl.textContent = VIEW_MAP[state.route]?.title || '个人工作台';

  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.nav === state.route);
  });

  const badge = document.getElementById('nav-inbox-badge');
  if (badge) {
    badge.textContent = String(state.openInboxCount || 0);
    badge.style.display = state.openInboxCount > 0 ? 'inline-block' : 'none';
  }

  const themeBtn = document.getElementById('btn-theme-toggle');
  if (themeBtn) {
    themeBtn.innerHTML = icon(state.theme === 'dark' ? 'sun' : 'moon', 'icon icon-sm');
  }

  updatePomoDisplays();
}

function updatePomoDisplays() {
  const pill = document.getElementById('topbar-pomo-pill');
  if (pill) {
    if (state.pomodoro.running) {
      pill.style.display = 'inline-flex';
      pill.innerHTML = `${icon('focus', 'icon icon-sm')} ${formatClock(state.pomodoro.remainingSec)}`;
    } else {
      pill.style.display = 'none';
    }
  }
  const clockEl = document.getElementById('pomo-clock-display');
  if (clockEl) {
    clockEl.textContent = formatClock(state.pomodoro.remainingSec);
  }
}

export async function navigate(route, params = {}) {
  const target = VIEW_MAP[route] ? route : 'dashboard';
  state.route = target;
  state.routeParams = params;
  if (window.location.hash !== `#${target}`) {
    history.replaceState(null, '', `#${target}`);
  }
  document.title = `${VIEW_MAP[target].title} · 个人工作台`;
  updateChrome();

  const viewRoot = document.getElementById('view-root');
  if (!viewRoot) return;
  try {
    await VIEW_MAP[target].render(viewRoot, navigate, params);
    updateChrome();
  } catch (err) {
    if (state.authenticated) {
      viewRoot.innerHTML = `<div class="page-max"><div class="empty-state">加载失败：${err.message}</div></div>`;
    }
  }
}

subscribe((event) => {
  if (event === 'pomodoro') {
    updatePomoDisplays();
  } else if (event === 'pomodoro-complete') {
    updatePomoDisplays();
    if (state.route === 'focus' || state.route === 'dashboard') {
      navigate(state.route);
    }
  } else if (event === 'theme') {
    updateChrome();
  }
});

async function bootstrap() {
  setUnauthorizedHandler(() => {
    state.authenticated = false;
    renderLoginView(appEl, () => bootstrap());
  });

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  try {
    const authStatus = await api('/api/auth/status');
    state.authEnabled = authStatus.authEnabled;
    state.authenticated = authStatus.authenticated;

    if (authStatus.authEnabled && !authStatus.authenticated) {
      renderLoginView(appEl, () => bootstrap());
      return;
    }

    initCommandPalette(navigate);
    renderShell();
    const initialHash = window.location.hash.replace(/^#/, '');
    await navigate(VIEW_MAP[initialHash] ? initialHash : 'overview');
  } catch (err) {
    appEl.innerHTML = `<div class="login-screen"><div class="login-card">无法连接到工作台服务：${err.message}</div></div>`;
  }
}

window.addEventListener('hashchange', () => {
  if (!state.authenticated) return;
  const next = window.location.hash.replace(/^#/, '');
  if (VIEW_MAP[next] && next !== state.route) {
    navigate(next);
  }
});

bootstrap();

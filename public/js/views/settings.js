import { api } from '../api.js';
import { icon } from '../icons.js';
import { setTheme, showToast, state } from '../state.js';

export async function renderSettingsView(container, navigate) {
  container.className = 'view-container';

  container.innerHTML = `
    <div class="page-max" style="max-width:780px;">
      <div style="margin-bottom:20px;">
        <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">设置与数据备份</h1>
        <div style="font-size:13px;color:var(--text-secondary);">管理外观主题、PWA 独立窗口安装、隐私锁状态与全量数据导出</div>
      </div>

      <div style="display:flex;flex-direction:column;gap:16px;">
        <section class="card">
          <div class="card-header"><h2 class="card-title">外观与主题</h2></div>
          <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:12px;">
            <div>
              <div style="font-weight:500;">界面配色模式</div>
              <div style="font-size:12.5px;color:var(--text-muted);">支持极简浅色与沉静深色模式实时切换</div>
            </div>
            <div class="segmented">
              <button type="button" class="${state.theme === 'light' ? 'active' : ''}" data-set-theme="light">浅色</button>
              <button type="button" class="${state.theme === 'dark' ? 'active' : ''}" data-set-theme="dark">深色</button>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header"><h2 class="card-title">${icon('download', 'icon icon-sm')} 数据主权与一键备份</h2></div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:14px;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div>
                <div style="font-weight:500;">导出全量结构化备份（JSON）</div>
                <div style="font-size:12.5px;color:var(--text-muted);">包含全部项目、任务、笔记、双向链接、日程、灵感、专注与习惯记录</div>
              </div>
              <a class="btn btn-secondary" href="/api/export?format=json" download>${icon('download', 'icon icon-sm')} 导出 JSON</a>
            </div>
            <div style="border-top:1px solid var(--border-subtle);padding-top:14px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
              <div>
                <div style="font-weight:500;">导出 Markdown 知识库压缩包（ZIP）</div>
                <div style="font-size:12.5px;color:var(--text-muted);">按文件夹目录导出标准 .md 文件（含 YAML Frontmatter），可直接导入 Obsidian 等工具</div>
              </div>
              <a class="btn btn-primary" href="/api/export?format=markdown" download>${icon('download', 'icon icon-sm')} 导出 Markdown ZIP</a>
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header"><h2 class="card-title">PWA 独立桌面软件模式</h2></div>
          <div class="card-body" style="font-size:13.5px;color:var(--text-secondary);line-height:1.7;">
            本工作台已内置 PWA（Web App Manifest + Service Worker）支持：
            <ul style="margin:6px 0 0;padding-left:1.3em;">
              <li><strong>Chrome / Edge 桌面端</strong>：点击地址栏右侧的「安装个人工作台」图标，即可生成无地址栏的独立桌面软件窗口。</li>
              <li><strong>Safari（macOS / iOS）</strong>：点击分享按钮选择「添加到程序坞」或「添加到主屏幕」。</li>
            </ul>
          </div>
        </section>

        <section class="card">
          <div class="card-header"><h2 class="card-title">${icon('lock', 'icon icon-sm')} 隐私与访问控制</h2></div>
          <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:500;">单密码锁状态：${state.authEnabled ? '<span style="color:var(--success);">已开启</span>' : '<span style="color:var(--text-muted);">未开启（免登录模式）</span>'}</div>
              <div style="font-size:12.5px;color:var(--text-muted);">部署到公网服务器时，在环境变量中设置 <code>APP_PASSWORD</code> 即可自动启用登录保护。</div>
            </div>
            ${
              state.authEnabled
                ? `<button type="button" class="btn btn-secondary" id="btn-logout">${icon('logout', 'icon icon-sm')} 退出登录</button>`
                : ''
            }
          </div>
        </section>

        <section class="card">
          <div class="card-header"><h2 class="card-title">工作台数据初始化</h2></div>
          <div class="card-body" style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
            <div>
              <div style="font-weight:500;">清理示例数据或恢复演示数据</div>
              <div style="font-size:12.5px;color:var(--text-muted);">清空后工作台将变为纯空白状态，建议操作前先导出 JSON 备份。</div>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-secondary btn-sm" id="btn-reset-demo">恢复示例数据</button>
              <button type="button" class="btn btn-danger btn-sm" id="btn-clear-all">清空全部数据</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(btn.dataset.setTheme);
      renderSettingsView(container, navigate);
    });
  });

  container.querySelector('#btn-logout')?.addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    window.location.reload();
  });

  container.querySelector('#btn-reset-demo').addEventListener('click', async () => {
    if (!window.confirm('将清空当前数据并重新生成引导示例数据，确定继续吗？')) return;
    await api('/api/settings/reset-demo', { method: 'POST' });
    showToast('已恢复示例数据');
    navigate('dashboard');
  });

  container.querySelector('#btn-clear-all').addEventListener('click', async () => {
    if (!window.confirm('确定清空工作台中的全部数据（任务、笔记、日程、灵感、习惯）吗？此操作不可撤销！')) return;
    await api('/api/settings/clear-data', { method: 'POST' });
    showToast('全部数据已清空');
    navigate('dashboard');
  });
}

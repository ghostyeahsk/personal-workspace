import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml } from '../state.js';

export function renderLoginView(container, onSuccess) {
  container.innerHTML = `
    <main class="login-screen">
      <div class="login-card">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
          <img src="/icon.svg" alt="个人工作台" style="width:32px;height:32px;border-radius:8px;" />
          <div>
            <h1 style="font-size:18px;font-weight:700;margin:0;letter-spacing:-0.02em;">个人工作台</h1>
            <div style="font-size:12.5px;color:var(--text-secondary);">已开启单密码锁保护</div>
          </div>
        </div>
        <form id="login-form" style="display:flex;flex-direction:column;gap:14px;">
          <div class="field-group">
            <label class="field-label" for="login-password">访问密码</label>
            <input id="login-password" type="password" class="input" placeholder="请输入工作台密码" autocomplete="current-password" required autofocus />
          </div>
          <div id="login-error" style="display:none;font-size:12.5px;color:var(--danger);"></div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:9px 14px;">
            ${icon('lock', 'icon icon-sm')} 解锁进入工作台
          </button>
        </form>
      </div>
    </main>
  `;

  const form = container.querySelector('#login-form');
  const input = container.querySelector('#login-password');
  const errEl = container.querySelector('#login-error');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errEl.style.display = 'none';
    try {
      await api('/api/auth/login', { method: 'POST', body: { password: input.value } });
      onSuccess();
    } catch (err) {
      errEl.textContent = escapeHtml(err.message || '密码错误');
      errEl.style.display = 'block';
      input.select();
    }
  });
}

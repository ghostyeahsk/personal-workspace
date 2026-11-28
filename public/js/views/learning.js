import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, showToast } from '../state.js';

let activeLang = 'en'; // en | ja | zh
const LANGS = {
  en: { label: '英语 English', placeholderTerm: '例如：compound effect', placeholderReading: '音标（可选）' },
  ja: { label: '日语 日本語', placeholderTerm: '例如：継続は力なり', placeholderReading: '假名读音（可选）' },
  zh: { label: '汉语 中文表达', placeholderTerm: '例如：删繁就简', placeholderReading: '拼音 / 出处（可选）' },
};
const SKILL_LABELS = { listening: '听', speaking: '说', reading: '读', writing: '写' };

export async function renderLearningView(container, navigate) {
  container.className = 'view-container';
  const data = await api(`/api/learning?lang=${activeLang}`);
  const meta = LANGS[activeLang];

  container.innerHTML = `
    <div class="page-max">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">语言学习</h1>
          <div style="font-size:13px;color:var(--text-secondary);">自由切换英语、日语、汉语，每次打卡自动点亮总览热力图</div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <div class="segmented">
            ${Object.entries(LANGS)
              .map(
                ([k, v]) =>
                  `<button type="button" class="${activeLang === k ? 'active' : ''}" data-lang="${k}">${v.label}</button>`
              )
              .join('')}
          </div>
        </div>
      </div>

      <section class="card" style="padding:14px 16px;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;">
        <div>
          <div style="font-weight:600;font-size:14px;">今日 ${meta.label} 快捷打卡</div>
          <div style="font-size:12.5px;color:var(--text-muted);">记录今日学习时长，立即计入总览学习热力图</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          ${[15, 30, 45, 60]
            .map(
              (m) =>
                `<button type="button" class="btn btn-secondary btn-sm" data-checkin-min="${m}">+${m} 分钟</button>`
            )
            .join('')}
        </div>
      </section>

      <div class="dash-grid">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">个人词句 / 表达本 (${data.vocab.length})</h2>
          </div>
          <div class="card-body">
            <form id="vocab-form" style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px;">
              <input id="v-term" class="input" placeholder="${meta.placeholderTerm}" required />
              <input id="v-reading" class="input" placeholder="${meta.placeholderReading}" />
              <input id="v-meaning" class="input" placeholder="中文释义 / 核心用法" required />
              <input id="v-example" class="input" placeholder="例句（可选）" />
              <button type="submit" class="btn btn-primary btn-sm" style="grid-column:span 2;">${icon('plus', 'icon icon-sm')} 收藏到 ${meta.label} 表达本</button>
            </form>

            <div style="display:flex;flex-direction:column;gap:8px;">
              ${
                data.vocab.length
                  ? data.vocab
                      .map(
                        (v) => `
                    <div style="padding:10px 12px;border-radius:8px;border:1px solid var(--border-subtle);display:flex;align-items:flex-start;justify-content:space-between;gap:10px;">
                      <div style="min-width:0;">
                        <div style="display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;">
                          <span style="font-weight:600;font-size:14px;${v.mastered ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${escapeHtml(v.term)}</span>
                          ${v.reading ? `<span style="font-size:12px;color:var(--text-muted);">${escapeHtml(v.reading)}</span>` : ''}
                        </div>
                        <div style="font-size:13px;color:var(--text-secondary);margin-top:2px;">${escapeHtml(v.meaning)}</div>
                        ${v.example ? `<div style="font-size:12px;color:var(--text-muted);margin-top:3px;">“${escapeHtml(v.example)}”</div>` : ''}
                      </div>
                      <div style="display:flex;gap:4px;flex-shrink:0;">
                        <button type="button" class="btn btn-sm ${v.mastered ? 'btn-secondary' : 'btn-ghost'}" data-toggle-vocab="${v.id}" data-mastered="${v.mastered ? 1 : 0}">
                          ${v.mastered ? '已掌握' : '标记掌握'}
                        </button>
                        <button type="button" class="btn-icon" data-del-vocab="${v.id}">${icon('trash', 'icon icon-sm')}</button>
                      </div>
                    </div>`
                      )
                      .join('')
                  : '<div class="empty-state">暂无收藏表达，在上方添加第一条吧</div>'
              }
            </div>
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">听 / 说 / 读 / 写 阶段清单</h2>
          </div>
          <div class="card-body">
            <form id="goal-form" style="display:flex;gap:6px;margin-bottom:14px;">
              <select id="g-skill" class="select" style="width:74px;">
                <option value="listening">听</option>
                <option value="speaking">说</option>
                <option value="reading">读</option>
                <option value="writing">写</option>
              </select>
              <input id="g-title" class="input" placeholder="添加一个学习小目标..." required />
              <button type="submit" class="btn btn-primary btn-sm">添加</button>
            </form>

            ${
              data.goals.length
                ? data.goals
                    .map(
                      (g) => `
                  <div class="task-row">
                    <button type="button" class="checkbox-btn ${g.done ? 'checked' : ''}" data-toggle-goal="${g.id}" data-done="${g.done ? 1 : 0}">
                      ${icon('check', 'icon icon-sm')}
                    </button>
                    <span class="pill">${SKILL_LABELS[g.skill] || g.skill}</span>
                    <div class="task-row-main">
                      <div class="task-row-title ${g.done ? 'done' : ''}">${escapeHtml(g.title)}</div>
                    </div>
                    <button type="button" class="btn-icon" data-del-goal="${g.id}">${icon('trash', 'icon icon-sm')}</button>
                  </div>`
                    )
                    .join('')
                : '<div class="empty-state">暂无阶段清单</div>'
            }
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeLang = btn.dataset.lang;
      renderLearningView(container, navigate);
    });
  });

  container.querySelectorAll('[data-checkin-min]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const minutes = Number(btn.dataset.checkinMin);
      await api('/api/learning/checkin', { method: 'POST', body: { language: activeLang, minutes } });
      showToast(`已记录 ${meta.label} ${minutes} 分钟学习，热力图已更新！`);
    });
  });

  container.querySelector('#vocab-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/learning/vocab', {
      method: 'POST',
      body: {
        language: activeLang,
        term: container.querySelector('#v-term').value.trim(),
        reading: container.querySelector('#v-reading').value.trim(),
        meaning: container.querySelector('#v-meaning').value.trim(),
        example: container.querySelector('#v-example').value.trim(),
      },
    });
    showToast('已收藏到表达本');
    renderLearningView(container, navigate);
  });

  container.querySelectorAll('[data-toggle-vocab]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const mastered = btn.dataset.mastered !== '1';
      await api(`/api/learning/vocab/${btn.dataset.toggleVocab}`, { method: 'PATCH', body: { mastered } });
      renderLearningView(container, navigate);
    });
  });

  container.querySelectorAll('[data-del-vocab]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/learning/vocab/${btn.dataset.delVocab}`, { method: 'DELETE' });
      renderLearningView(container, navigate);
    });
  });

  container.querySelector('#goal-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    await api('/api/learning/goals', {
      method: 'POST',
      body: {
        language: activeLang,
        skill: container.querySelector('#g-skill').value,
        title: container.querySelector('#g-title').value.trim(),
      },
    });
    renderLearningView(container, navigate);
  });

  container.querySelectorAll('[data-toggle-goal]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const done = btn.dataset.done !== '1';
      await api(`/api/learning/goals/${btn.dataset.toggleGoal}`, { method: 'PATCH', body: { done } });
      if (done) showToast('学习清单已完成，热力图已点亮！');
      renderLearningView(container, navigate);
    });
  });

  container.querySelectorAll('[data-del-goal]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await api(`/api/learning/goals/${btn.dataset.delGoal}`, { method: 'DELETE' });
      renderLearningView(container, navigate);
    });
  });
}

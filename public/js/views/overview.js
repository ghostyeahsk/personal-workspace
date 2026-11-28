import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, formatRelativeTime } from '../state.js';

let activeCat = 'all'; // all | learning | media | work | fitness

const CAT_META = {
  all: { label: '全部综合', color: '#2563EB' },
  learning: { label: '学习', color: '#2563EB' },
  media: { label: '媒体', color: '#D97706' },
  work: { label: '工作', color: '#0284C7' },
  fitness: { label: '健身', color: '#0D9488' },
};

function cellColor(score, baseHex) {
  if (!score || score <= 0) return 'var(--bg-subtle)';
  if (score === 1) return `${baseHex}44`;
  if (score === 2) return `${baseHex}88`;
  if (score === 3) return `${baseHex}CC`;
  return baseHex;
}

function renderProgressRing(pct, color) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const clamped = Math.min(100, Math.max(0, pct));
  const offset = c - (clamped / 100) * c;
  return `
    <svg width="56" height="56" viewBox="0 0 56 56" style="transform:rotate(-90deg);flex-shrink:0;">
      <circle cx="28" cy="28" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="5" />
      <circle cx="28" cy="28" r="${r}" fill="none" stroke="${color}" stroke-width="5"
        stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}" stroke-linecap="round" />
    </svg>
  `;
}

export async function renderOverviewView(container, navigate) {
  container.className = 'view-container';
  const data = await api('/api/overview?days=91');
  const baseColor = CAT_META[activeCat].color;

  // Group 91 days into 13 columns of 7 days (GitHub style)
  const weeks = [];
  for (let i = 0; i < data.heatmap.length; i += 7) {
    weeks.push(data.heatmap.slice(i, i + 7));
  }

  const maxWeekly = Math.max(1, ...data.pillars.map((p) => p.count));

  container.innerHTML = `
    <div class="page-max">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:22px;font-weight:700;margin:0 0 3px;letter-spacing:-0.02em;">个人成长总览</h1>
          <div style="font-size:13px;color:var(--text-secondary);">
            近 90 天累计活跃 <strong>${data.totalActiveDays}</strong> 天 · 当前连续推进 <strong>${data.streak}</strong> 天
          </div>
        </div>
        <div class="segmented">
          ${Object.entries(CAT_META)
            .map(
              ([k, m]) =>
                `<button type="button" class="${activeCat === k ? 'active' : ''}" data-hm-cat="${k}">${m.label}</button>`
            )
            .join('')}
        </div>
      </div>

      <section class="card" style="margin-bottom:20px;">
        <div class="card-header">
          <h2 class="card-title">${icon('flame', 'icon icon-sm')} ${CAT_META[activeCat].label}完成热力图（近 13 周）</h2>
          <div style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-muted);">
            <span>少</span>
            ${[0, 1, 2, 3, 4]
              .map(
                (lvl) =>
                  `<span style="width:12px;height:12px;border-radius:3px;display:inline-block;background:${cellColor(lvl, baseColor)};"></span>`
              )
              .join('')}
            <span>多</span>
          </div>
        </div>
        <div class="card-body" style="overflow-x:auto;">
          <div style="display:flex;gap:5px;min-width:560px;justify-content:space-between;">
            ${weeks
              .map(
                (week) => `
              <div style="display:flex;flex-direction:column;gap:5px;flex:1;">
                ${week
                  .map((day) => {
                    const val = activeCat === 'all' ? day.total : day[activeCat];
                    const tip = `${day.date} · ${CAT_META[activeCat].label}强度 ${val}（学习:${day.learning} 媒体:${day.media} 工作:${day.work} 健身:${day.fitness}）`;
                    return `<div title="${escapeHtml(tip)}" style="aspect-ratio:1/1;min-width:14px;border-radius:4px;background:${cellColor(val, baseColor)};border:1px solid var(--border-subtle);"></div>`;
                  })
                  .join('')}
              </div>`
              )
              .join('')}
          </div>
        </div>
      </section>

      <section class="metrics-row" style="margin-bottom:20px;">
        ${data.pillars
          .map((p) => {
            const pct = Math.min(100, Math.round((p.activeDays / Math.max(1, p.target)) * 100));
            return `
              <div class="card" style="padding:14px 16px;cursor:pointer;display:flex;align-items:center;justify-content:space-between;gap:12px;" data-go-pillar="${p.key}">
                <div>
                  <div style="font-size:12px;color:var(--text-secondary);font-weight:600;display:flex;align-items:center;gap:6px;">
                    <span class="dot" style="background:${p.color};"></span>${p.label}
                  </div>
                  <div style="font-size:20px;font-weight:700;margin-top:4px;">${p.activeDays} / ${p.target} <span style="font-size:12px;font-weight:500;color:var(--text-muted);">天</span></div>
                  <div style="font-size:11.5px;color:var(--text-muted);">本周打卡 ${p.count} 次 →</div>
                </div>
                <div style="position:relative;display:flex;align-items:center;justify-content:center;">
                  ${renderProgressRing(pct, p.color)}
                  <span style="position:absolute;font-size:11px;font-weight:700;">${pct}%</span>
                </div>
              </div>`;
          })
          .join('')}
      </section>

      <div class="dash-grid">
        <section class="card">
          <div class="card-header">
            <h2 class="card-title">本周四大分类投入分布</h2>
          </div>
          <div class="card-body" style="display:flex;flex-direction:column;gap:14px;">
            ${data.pillars
              .map(
                (p) => `
              <div>
                <div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:5px;">
                  <span style="font-weight:600;">${p.label}</span>
                  <span style="color:var(--text-muted);">${p.count} 次活动 · 活跃 ${p.activeDays} 天</span>
                </div>
                <div style="height:8px;border-radius:99px;background:var(--bg-subtle);overflow:hidden;">
                  <div style="height:100%;width:${Math.round((p.count / maxWeekly) * 100)}%;background:${p.color};border-radius:99px;"></div>
                </div>
              </div>`
              )
              .join('')}
          </div>
        </section>

        <section class="card">
          <div class="card-header">
            <h2 class="card-title">最近推进记录</h2>
          </div>
          <div class="card-body" style="padding:8px 14px;">
            ${
              data.recentActivities.length
                ? data.recentActivities
                    .slice(0, 8)
                    .map((a) => {
                      const meta = CAT_META[a.category] || CAT_META.all;
                      return `
                        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px solid var(--border-subtle);font-size:13px;">
                          <div style="display:flex;align-items:center;gap:8px;min-width:0;">
                            <span class="dot" style="background:${meta.color};"></span>
                            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(a.title || meta.label + '打卡')}</span>
                          </div>
                          <span style="font-size:11.5px;color:var(--text-muted);flex-shrink:0;">${a.date}</span>
                        </div>`;
                    })
                    .join('')
                : '<div class="empty-state">完成任意分类打卡后将在此汇总</div>'
            }
          </div>
        </section>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-hm-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCat = btn.dataset.hmCat;
      renderOverviewView(container, navigate);
    });
  });

  container.querySelectorAll('[data-go-pillar]').forEach((card) => {
    card.addEventListener('click', () => navigate(card.dataset.goPillar));
  });
}

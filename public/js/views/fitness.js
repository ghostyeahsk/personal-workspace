import { api } from '../api.js';
import { icon } from '../icons.js';
import { escapeHtml, showToast } from '../state.js';

const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
let activeMode = 'home'; // home | gym
let selectedWeekday = ((new Date().getDay() + 6) % 7) + 1; // 1=Mon .. 7=Sun

export async function renderFitnessView(container, navigate) {
  container.className = 'view-container';
  const data = await api('/api/fitness/plan');
  const todayWeekday = ((new Date().getDay() + 6) % 7) + 1;

  const weekPlans = data.workouts[activeMode] || [];
  const currentPlan = weekPlans.find((w) => w.weekday === selectedWeekday) || weekPlans[0];
  const todayCompleted = new Set(data.todayCheckin?.completed_exercises || []);

  container.innerHTML = `
    <div class="page-max">
      <div class="toolbar-row">
        <div>
          <h1 style="font-size:20px;font-weight:700;margin:0 0 2px;letter-spacing:-0.02em;">健身 · 每周薄肌训练 Check</h1>
          <div style="font-size:13px;color:var(--text-secondary);">本周已完成 <strong>${data.weekCompletedDays} / 5</strong> 天薄肌训练 · 勾选动作自动点亮总览热力图</div>
        </div>
        <div class="segmented">
          <button type="button" class="${activeMode === 'home' ? 'active' : ''}" data-fit-mode="home">居家徒手 / 哑铃</button>
          <button type="button" class="${activeMode === 'gym' ? 'active' : ''}" data-fit-mode="gym">健身房器械</button>
        </div>
      </div>

      <div class="project-chips" style="margin-bottom:16px;">
        ${WEEKDAYS.map((name, idx) => {
          const wd = idx + 1;
          const isToday = wd === todayWeekday;
          return `
            <button type="button" class="chip ${selectedWeekday === wd ? 'active' : ''}" data-fit-wd="${wd}">
              ${name}${isToday ? '（今天）' : ''}
            </button>`;
        }).join('')}
      </div>

      <section class="card" style="margin-bottom:22px;">
        <div class="card-header">
          <div>
            <h2 class="card-title">${WEEKDAYS[selectedWeekday - 1]} · ${escapeHtml(currentPlan.focus_area)}</h2>
            <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">模式：${activeMode === 'home' ? '居家薄肌分化' : '健身房薄肌分化'} · 点击左侧复选框逐项完成今日 Check</div>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-check-all-fit">${icon('check', 'icon icon-sm')} 全部完成打卡</button>
        </div>
        <div class="card-body" style="padding:8px 14px;">
          ${currentPlan.exercises
            .map((ex) => {
              const checked = todayCompleted.has(ex.id);
              return `
                <div class="task-row" style="align-items:flex-start;padding:11px 8px;border-bottom:1px solid var(--border-subtle);">
                  <button type="button" class="checkbox-btn ${checked ? 'checked' : ''}" data-ex-id="${ex.id}" style="margin-top:2px;${checked ? 'background:var(--success);border-color:var(--success);' : ''}">
                    ${icon('check', 'icon icon-sm')}
                  </button>
                  <div class="task-row-main">
                    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                      <span style="font-weight:600;font-size:14px;${checked ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${escapeHtml(ex.name)}</span>
                      <span class="pill">${escapeHtml(ex.sets)}</span>
                    </div>
                    <div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">发力提示：${escapeHtml(ex.tip)}</div>
                  </div>
                </div>`;
            })
            .join('')}
        </div>
      </section>

      <section>
        <h2 style="font-size:15px;font-weight:700;margin:0 0 12px;">著名薄肌 / 循证健身教练训练方法库</h2>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(340px, 1fr));gap:14px;">
          ${data.coaches
            .map(
              (c) => `
            <article class="card" style="padding:16px;display:flex;flex-direction:column;gap:10px;">
              <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
                <div>
                  <h3 style="font-size:15px;font-weight:700;margin:0;">${escapeHtml(c.name)}</h3>
                  <div style="font-size:12px;color:var(--text-secondary);margin-top:2px;">${escapeHtml(c.tagline)}</div>
                </div>
                <span class="pill" style="background:var(--success-soft);color:var(--success);flex-shrink:0;">目标体脂 ${escapeHtml(c.bodyFatTarget)}</span>
              </div>
              <ul style="margin:0;padding-left:1.25em;font-size:13px;color:var(--text-primary);display:flex;flex-direction:column;gap:4px;">
                ${c.principles.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}
              </ul>
              <div style="display:flex;flex-wrap:wrap;gap:5px;">
                ${c.signatureMoves.map((m) => `<span class="pill">${escapeHtml(m)}</span>`).join('')}
              </div>
              <div style="font-size:12px;color:var(--text-muted);padding-top:8px;border-top:1px solid var(--border-subtle);">
                <strong>饮食建议：</strong>${escapeHtml(c.nutritionTip)}
              </div>
            </article>`
            )
            .join('')}
        </div>
      </section>
    </div>
  `;

  container.querySelectorAll('[data-fit-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMode = btn.dataset.fitMode;
      renderFitnessView(container, navigate);
    });
  });

  container.querySelectorAll('[data-fit-wd]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedWeekday = Number(btn.dataset.fitWd);
      renderFitnessView(container, navigate);
    });
  });

  async function saveCompletedSet(nextSet) {
    await api('/api/fitness/checkin', {
      method: 'POST',
      body: {
        date: data.today,
        mode: activeMode,
        weekday: selectedWeekday,
        completed_exercises: Array.from(nextSet),
        duration_minutes: nextSet.size * 8,
      },
    });
    renderFitnessView(container, navigate);
  }

  container.querySelectorAll('[data-ex-id]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.exId;
      const next = new Set(todayCompleted);
      if (next.has(id)) next.delete(id);
      else {
        next.add(id);
        if (todayCompleted.size === 0) showToast('今日薄肌锻炼已打卡，热力图已点亮！');
      }
      await saveCompletedSet(next);
    });
  });

  container.querySelector('#btn-check-all-fit').addEventListener('click', async () => {
    const next = new Set(todayCompleted);
    for (const ex of currentPlan.exercises) next.add(ex.id);
    showToast('今日薄肌训练全部完成！');
    await saveCompletedSet(next);
  });
}

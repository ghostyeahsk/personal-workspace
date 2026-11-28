import crypto from 'node:crypto';
import { readJsonBody, safeJsonParse, sendError, sendJson } from '../lib/http-utils.mjs';
import { addDaysISO, formatDateISO } from '../lib/streaks.mjs';
import { DEFAULT_WEEKLY_WORKOUTS, LEAN_MUSCLE_COACHES } from '../lib/fitness-methods.mjs';

const VALID_CATEGORIES = new Set(['learning', 'media', 'work', 'fitness']);
const VALID_LANGS = new Set(['en', 'ja', 'zh']);
const VALID_MEDIA_STATUS = new Set(['idea', 'script', 'recording', 'editing', 'published']);

function logActivity(db, { category, date = formatDateISO(), title = '', minutes = 0, weight = 1 }) {
  if (!VALID_CATEGORIES.has(category)) return;
  db.prepare(
    `INSERT INTO activity_logs (id, category, date, title, minutes, weight, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(crypto.randomUUID(), category, date, title, Number(minutes) || 0, Number(weight) || 1, Date.now());
}

/**
 * Handle V2 personal pillar routes:
 * - /api/overview & /api/activity
 * - /api/learning/*
 * - /api/media/*
 * - /api/work/*
 * - /api/fitness/*
 * Returns true if handled, false otherwise.
 */
export async function handleV2ApiRequest(req, res, url, { db }) {
  const method = req.method;
  const pathname = url.pathname;

  // ---------------------------------------------------------------------------
  // 1. Overview Heatmap & 4-Pillar Analytics
  // ---------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/overview') {
    const today = formatDateISO();
    const daysCount = Math.min(365, Math.max(30, Number(url.searchParams.get('days')) || 91));
    const startDate = addDaysISO(today, -(daysCount - 1));
    const weekStart = addDaysISO(today, -6);

    const rows = db
      .prepare(
        `SELECT date, category, COUNT(*) AS count, COALESCE(SUM(weight), 0) AS score, COALESCE(SUM(minutes), 0) AS minutes
         FROM activity_logs
         WHERE date >= ? AND date <= ?
         GROUP BY date, category
         ORDER BY date ASC`
      )
      .all(startDate, today);

    const byDate = new Map();
    for (const r of rows) {
      if (!byDate.has(r.date)) {
        byDate.set(r.date, { date: r.date, total: 0, minutes: 0, learning: 0, media: 0, work: 0, fitness: 0 });
      }
      const entry = byDate.get(r.date);
      entry[r.category] = (entry[r.category] || 0) + r.score;
      entry.total += r.score;
      entry.minutes += r.minutes;
    }

    const heatmap = [];
    for (let i = daysCount - 1; i >= 0; i -= 1) {
      const d = addDaysISO(today, -i);
      heatmap.push(byDate.get(d) || { date: d, total: 0, minutes: 0, learning: 0, media: 0, work: 0, fitness: 0 });
    }

    // Active streak across any category
    let streak = 0;
    let cursor = byDate.has(today) ? today : addDaysISO(today, -1);
    while (byDate.has(cursor) && byDate.get(cursor).total > 0) {
      streak += 1;
      cursor = addDaysISO(cursor, -1);
    }

    // Weekly targets per pillar
    const targets = { learning: 5, media: 2, work: 5, fitness: 5 };
    const weekly = { learning: 0, media: 0, work: 0, fitness: 0 };
    const weeklyDays = { learning: new Set(), media: new Set(), work: new Set(), fitness: new Set() };
    for (const r of rows) {
      if (r.date >= weekStart && VALID_CATEGORIES.has(r.category)) {
        weekly[r.category] += r.count;
        weeklyDays[r.category].add(r.date);
      }
    }

    const pillars = [
      { key: 'learning', label: '学习', color: '#2563EB', activeDays: weeklyDays.learning.size, count: weekly.learning, target: targets.learning },
      { key: 'media', label: '媒体', color: '#D97706', activeDays: weeklyDays.media.size, count: weekly.media, target: targets.media },
      { key: 'work', label: '工作', color: '#0284C7', activeDays: weeklyDays.work.size, count: weekly.work, target: targets.work },
      { key: 'fitness', label: '健身', color: '#0D9488', activeDays: weeklyDays.fitness.size, count: weekly.fitness, target: targets.fitness },
    ];

    const recentActivities = db
      .prepare('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 12')
      .all();

    sendJson(res, 200, {
      today,
      daysCount,
      streak,
      totalActiveDays: heatmap.filter((h) => h.total > 0).length,
      heatmap,
      pillars,
      recentActivities,
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/activity') {
    const body = await readJsonBody(req);
    if (!VALID_CATEGORIES.has(body.category)) {
      sendError(res, 400, '无效的活动分类');
      return true;
    }
    logActivity(db, {
      category: body.category,
      date: body.date ? String(body.date).slice(0, 10) : formatDateISO(),
      title: String(body.title || '').trim(),
      minutes: Number(body.minutes) || 0,
      weight: Number(body.weight) || 1,
    });
    sendJson(res, 201, { ok: true });
    return true;
  }

  // ---------------------------------------------------------------------------
  // 2. Learning (English / Japanese / Chinese)
  // ---------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/learning') {
    const lang = VALID_LANGS.has(url.searchParams.get('lang')) ? url.searchParams.get('lang') : 'en';
    const vocab = db.prepare('SELECT * FROM learning_vocab WHERE language = ? ORDER BY mastered ASC, created_at DESC').all(lang);
    const goals = db.prepare('SELECT * FROM learning_goals WHERE language = ? ORDER BY done ASC, created_at ASC').all(lang);
    const recentLogs = db
      .prepare("SELECT * FROM activity_logs WHERE category = 'learning' ORDER BY created_at DESC LIMIT 10")
      .all();
    sendJson(res, 200, { language: lang, vocab, goals, recentLogs });
    return true;
  }

  if (method === 'POST' && pathname === '/api/learning/checkin') {
    const body = await readJsonBody(req);
    const lang = VALID_LANGS.has(body.language) ? body.language : 'en';
    const langNames = { en: '英语', ja: '日语', zh: '汉语' };
    const minutes = Math.max(5, Math.min(300, Number(body.minutes) || 30));
    const note = String(body.note || '').trim();
    logActivity(db, {
      category: 'learning',
      title: `${langNames[lang]}学习 ${minutes} 分钟${note ? ' · ' + note : ''}`,
      minutes,
      weight: minutes >= 45 ? 2 : 1,
    });
    sendJson(res, 201, { ok: true });
    return true;
  }

  if (pathname === '/api/learning/vocab') {
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const lang = VALID_LANGS.has(body.language) ? body.language : 'en';
      const term = String(body.term || '').trim();
      if (!term) {
        sendError(res, 400, '词条不能为空');
        return true;
      }
      const id = crypto.randomUUID();
      db.prepare(
        `INSERT INTO learning_vocab (id, language, term, reading, meaning, example, mastered, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      ).run(id, lang, term, String(body.reading || ''), String(body.meaning || ''), String(body.example || ''), Date.now());
      sendJson(res, 201, { item: db.prepare('SELECT * FROM learning_vocab WHERE id = ?').get(id) });
      return true;
    }
  }

  const vocabMatch = pathname.match(/^\/api\/learning\/vocab\/([^/]+)$/);
  if (vocabMatch) {
    const id = decodeURIComponent(vocabMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM learning_vocab WHERE id = ?').get(id);
      if (!existing) {
        sendError(res, 404, '词条不存在');
        return true;
      }
      const body = await readJsonBody(req);
      const mastered = body.mastered !== undefined ? (body.mastered ? 1 : 0) : existing.mastered;
      db.prepare('UPDATE learning_vocab SET mastered = ? WHERE id = ?').run(mastered, id);
      sendJson(res, 200, { item: db.prepare('SELECT * FROM learning_vocab WHERE id = ?').get(id) });
      return true;
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM learning_vocab WHERE id = ?').run(id);
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  if (pathname === '/api/learning/goals' && method === 'POST') {
    const body = await readJsonBody(req);
    const lang = VALID_LANGS.has(body.language) ? body.language : 'en';
    const title = String(body.title || '').trim();
    if (!title) {
      sendError(res, 400, '目标内容不能为空');
      return true;
    }
    const id = crypto.randomUUID();
    db.prepare('INSERT INTO learning_goals (id, language, skill, title, done, created_at) VALUES (?, ?, ?, ?, 0, ?)')
      .run(id, lang, String(body.skill || 'speaking'), title, Date.now());
    sendJson(res, 201, { goal: db.prepare('SELECT * FROM learning_goals WHERE id = ?').get(id) });
    return true;
  }

  const goalMatch = pathname.match(/^\/api\/learning\/goals\/([^/]+)$/);
  if (goalMatch) {
    const id = decodeURIComponent(goalMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM learning_goals WHERE id = ?').get(id);
      if (!existing) {
        sendError(res, 404, '目标不存在');
        return true;
      }
      const body = await readJsonBody(req);
      const done = body.done !== undefined ? (body.done ? 1 : 0) : existing.done;
      db.prepare('UPDATE learning_goals SET done = ? WHERE id = ?').run(done, id);
      if (done && !existing.done) {
        logActivity(db, { category: 'learning', title: `完成学习清单：${existing.title}`, minutes: 20, weight: 1 });
      }
      sendJson(res, 200, { goal: db.prepare('SELECT * FROM learning_goals WHERE id = ?').get(id) });
      return true;
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM learning_goals WHERE id = ?').run(id);
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Media (Personal Talking-Head Topics & Editing Pipeline)
  // ---------------------------------------------------------------------------
  if (pathname === '/api/media/topics') {
    if (method === 'GET') {
      const topics = db
        .prepare('SELECT * FROM media_topics ORDER BY updated_at DESC')
        .all()
        .map((r) => ({ ...r, edit_checklist: safeJsonParse(r.edit_checklist_json, []) }));
      sendJson(res, 200, { topics });
      return true;
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) {
        sendError(res, 400, '口播主题不能为空');
        return true;
      }
      const status = VALID_MEDIA_STATUS.has(body.status) ? body.status : 'idea';
      const defaultChecklist = [
        { label: '粗剪去除口癖与气口', done: false },
        { label: '添加字幕与重点金句高亮', done: false },
        { label: '补充 B-roll / 录屏画面与配乐', done: false },
        { label: '制作高点击封面与标题文案', done: false },
      ];
      const checklist = Array.isArray(body.edit_checklist) ? body.edit_checklist : defaultChecklist;
      const id = crypto.randomUUID();
      const now = Date.now();
      db.prepare(
        `INSERT INTO media_topics (id, category, title, status, hook, outline, edit_checklist_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        String(body.category || 'AI与效率'),
        title,
        status,
        String(body.hook || ''),
        String(body.outline || ''),
        JSON.stringify(checklist),
        now,
        now
      );
      logActivity(db, { category: 'media', title: `新增口播选题：${title}`, minutes: 15, weight: 1 });
      const row = db.prepare('SELECT * FROM media_topics WHERE id = ?').get(id);
      sendJson(res, 201, { topic: { ...row, edit_checklist: safeJsonParse(row.edit_checklist_json, []) } });
      return true;
    }
  }

  const mediaMatch = pathname.match(/^\/api\/media\/topics\/([^/]+)$/);
  if (mediaMatch) {
    const id = decodeURIComponent(mediaMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM media_topics WHERE id = ?').get(id);
      if (!existing) {
        sendError(res, 404, '选题不存在');
        return true;
      }
      const body = await readJsonBody(req);
      const title = body.title !== undefined ? String(body.title).trim() : existing.title;
      const category = body.category !== undefined ? String(body.category) : existing.category;
      const status = body.status !== undefined && VALID_MEDIA_STATUS.has(body.status) ? body.status : existing.status;
      const hook = body.hook !== undefined ? String(body.hook) : existing.hook;
      const outline = body.outline !== undefined ? String(body.outline) : existing.outline;
      const checklistJson = Array.isArray(body.edit_checklist)
        ? JSON.stringify(body.edit_checklist)
        : existing.edit_checklist_json;

      db.prepare(
        `UPDATE media_topics SET category = ?, title = ?, status = ?, hook = ?, outline = ?, edit_checklist_json = ?, updated_at = ? WHERE id = ?`
      ).run(category, title, status, hook, outline, checklistJson, Date.now(), id);

      if (status !== existing.status && ['recording', 'editing', 'published'].includes(status)) {
        const statusNames = { recording: '录制中', editing: '剪辑中', published: '已发布' };
        logActivity(db, {
          category: 'media',
          title: `口播「${title}」进入${statusNames[status]}`,
          minutes: status === 'published' ? 60 : 30,
          weight: status === 'published' ? 2 : 1,
        });
      }
      const row = db.prepare('SELECT * FROM media_topics WHERE id = ?').get(id);
      sendJson(res, 200, { topic: { ...row, edit_checklist: safeJsonParse(row.edit_checklist_json, []) } });
      return true;
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM media_topics WHERE id = ?').run(id);
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Work (AI Projects & AI Learning Roadmap)
  // ---------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/work') {
    const projects = db
      .prepare('SELECT * FROM ai_projects ORDER BY updated_at DESC')
      .all()
      .map((p) => ({ ...p, stack: safeJsonParse(p.stack_json, []) }));
    const learningItems = db.prepare('SELECT * FROM ai_learning_items ORDER BY updated_at DESC').all();
    sendJson(res, 200, { projects, learningItems });
    return true;
  }

  if (method === 'POST' && pathname === '/api/work/projects') {
    const body = await readJsonBody(req);
    const name = String(body.name || '').trim();
    if (!name) {
      sendError(res, 400, '项目名称不能为空');
      return true;
    }
    const id = crypto.randomUUID();
    const now = Date.now();
    const stack = Array.isArray(body.stack) ? body.stack : [];
    const progress = Math.max(0, Math.min(100, Number(body.progress) || 0));
    db.prepare(
      `INSERT INTO ai_projects (id, name, stage, progress, stack_json, next_action, repo_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, name, String(body.stage || 'building'), progress, JSON.stringify(stack), String(body.next_action || ''), String(body.repo_url || ''), now, now);
    const row = db.prepare('SELECT * FROM ai_projects WHERE id = ?').get(id);
    sendJson(res, 201, { project: { ...row, stack: safeJsonParse(row.stack_json, []) } });
    return true;
  }

  const aiProjCheckinMatch = pathname.match(/^\/api\/work\/projects\/([^/]+)\/checkin$/);
  if (aiProjCheckinMatch && method === 'POST') {
    const id = decodeURIComponent(aiProjCheckinMatch[1]);
    const proj = db.prepare('SELECT * FROM ai_projects WHERE id = ?').get(id);
    if (!proj) {
      sendError(res, 404, '项目不存在');
      return true;
    }
    const body = await readJsonBody(req);
    const nextProgress = body.progress !== undefined ? Math.max(0, Math.min(100, Number(body.progress))) : Math.min(100, proj.progress + 5);
    db.prepare('UPDATE ai_projects SET progress = ?, updated_at = ? WHERE id = ?').run(nextProgress, Date.now(), id);
    logActivity(db, {
      category: 'work',
      title: `推进 AI 项目：${proj.name}${body.note ? ' · ' + body.note : ''}`,
      minutes: Number(body.minutes) || 45,
      weight: 1,
    });
    const row = db.prepare('SELECT * FROM ai_projects WHERE id = ?').get(id);
    sendJson(res, 200, { project: { ...row, stack: safeJsonParse(row.stack_json, []) } });
    return true;
  }

  const aiProjMatch = pathname.match(/^\/api\/work\/projects\/([^/]+)$/);
  if (aiProjMatch) {
    const id = decodeURIComponent(aiProjMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM ai_projects WHERE id = ?').get(id);
      if (!existing) {
        sendError(res, 404, '项目不存在');
        return true;
      }
      const body = await readJsonBody(req);
      db.prepare(
        `UPDATE ai_projects SET name = ?, stage = ?, progress = ?, stack_json = ?, next_action = ?, repo_url = ?, updated_at = ? WHERE id = ?`
      ).run(
        body.name !== undefined ? String(body.name).trim() : existing.name,
        body.stage !== undefined ? String(body.stage) : existing.stage,
        body.progress !== undefined ? Math.max(0, Math.min(100, Number(body.progress))) : existing.progress,
        Array.isArray(body.stack) ? JSON.stringify(body.stack) : existing.stack_json,
        body.next_action !== undefined ? String(body.next_action) : existing.next_action,
        body.repo_url !== undefined ? String(body.repo_url) : existing.repo_url,
        Date.now(),
        id
      );
      const row = db.prepare('SELECT * FROM ai_projects WHERE id = ?').get(id);
      sendJson(res, 200, { project: { ...row, stack: safeJsonParse(row.stack_json, []) } });
      return true;
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM ai_projects WHERE id = ?').run(id);
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  if (method === 'POST' && pathname === '/api/work/learning') {
    const body = await readJsonBody(req);
    const topic = String(body.topic || '').trim();
    if (!topic) {
      sendError(res, 400, '学习主题不能为空');
      return true;
    }
    const id = crypto.randomUUID();
    const now = Date.now();
    db.prepare(
      `INSERT INTO ai_learning_items (id, topic, category, status, resource_url, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, topic, String(body.category || 'Agent'), String(body.status || 'learning'), String(body.resource_url || ''), String(body.notes || ''), now, now);
    sendJson(res, 201, { item: db.prepare('SELECT * FROM ai_learning_items WHERE id = ?').get(id) });
    return true;
  }

  const aiLearnMatch = pathname.match(/^\/api\/work\/learning\/([^/]+)$/);
  if (aiLearnMatch) {
    const id = decodeURIComponent(aiLearnMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM ai_learning_items WHERE id = ?').get(id);
      if (!existing) {
        sendError(res, 404, '条目不存在');
        return true;
      }
      const body = await readJsonBody(req);
      const status = body.status !== undefined ? String(body.status) : existing.status;
      db.prepare('UPDATE ai_learning_items SET status = ?, notes = ?, updated_at = ? WHERE id = ?')
        .run(status, body.notes !== undefined ? String(body.notes) : existing.notes, Date.now(), id);
      if (status === 'mastered' && existing.status !== 'mastered') {
        logActivity(db, { category: 'work', title: `掌握 AI 主题：${existing.topic}`, minutes: 40, weight: 1 });
      }
      sendJson(res, 200, { item: db.prepare('SELECT * FROM ai_learning_items WHERE id = ?').get(id) });
      return true;
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM ai_learning_items WHERE id = ?').run(id);
      sendJson(res, 200, { ok: true });
      return true;
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Fitness (Weekly Lean-Muscle Check + Coaches Library)
  // ---------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/fitness/plan') {
    const today = formatDateISO();
    const weekStart = addDaysISO(today, -6);
    const checkins = db
      .prepare('SELECT * FROM fitness_checkins WHERE date >= ? ORDER BY date DESC')
      .all(addDaysISO(today, -30))
      .map((c) => ({ ...c, completed_exercises: safeJsonParse(c.completed_exercises_json, []) }));

    const todayCheckin = checkins.find((c) => c.date === today) || null;
    const weekCompletedDays = checkins.filter((c) => c.date >= weekStart && c.completed_exercises.length > 0).length;

    sendJson(res, 200, {
      today,
      weekCompletedDays,
      todayCheckin,
      checkins,
      workouts: DEFAULT_WEEKLY_WORKOUTS,
      coaches: LEAN_MUSCLE_COACHES,
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/fitness/checkin') {
    const body = await readJsonBody(req);
    const date = body.date ? String(body.date).slice(0, 10) : formatDateISO();
    const mode = body.mode === 'gym' ? 'gym' : 'home';
    const weekday = Math.max(1, Math.min(7, Number(body.weekday) || 1));
    const completed = Array.isArray(body.completed_exercises) ? body.completed_exercises : [];
    const duration = Math.max(0, Number(body.duration_minutes) || completed.length * 10);
    const notes = String(body.notes || '');
    const now = Date.now();

    const existing = db.prepare('SELECT * FROM fitness_checkins WHERE date = ?').get(date);
    const prevCount = existing ? safeJsonParse(existing.completed_exercises_json, []).length : 0;

    if (existing) {
      db.prepare(
        `UPDATE fitness_checkins SET mode = ?, weekday = ?, completed_exercises_json = ?, duration_minutes = ?, notes = ?, updated_at = ? WHERE date = ?`
      ).run(mode, weekday, JSON.stringify(completed), duration, notes, now, date);
    } else {
      db.prepare(
        `INSERT INTO fitness_checkins (id, date, mode, weekday, completed_exercises_json, duration_minutes, notes, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(crypto.randomUUID(), date, mode, weekday, JSON.stringify(completed), duration, notes, now);
    }

    // Sync to activity_logs when first exercise is checked on a date
    if (completed.length > 0 && prevCount === 0) {
      const plan = DEFAULT_WEEKLY_WORKOUTS[mode].find((w) => w.weekday === weekday);
      logActivity(db, {
        category: 'fitness',
        date,
        title: `薄肌训练打卡：${plan ? plan.focus_area : '日常锻炼'}`,
        minutes: duration || 35,
        weight: 2,
      });
    }

    const row = db.prepare('SELECT * FROM fitness_checkins WHERE date = ?').get(date);
    sendJson(res, 200, {
      checkin: { ...row, completed_exercises: safeJsonParse(row.completed_exercises_json, []) },
    });
    return true;
  }

  return false;
}

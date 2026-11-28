import crypto from 'node:crypto';
import { readJsonBody, safeJsonParse, sendError, sendJson } from '../lib/http-utils.mjs';
import { getBacklinks, resyncLinksForTitle, syncNoteLinks } from '../lib/wiki-links.mjs';
import { addDaysISO, computeHabitStats, formatDateISO } from '../lib/streaks.mjs';
import { buildZip } from '../lib/zip.mjs';
import { clearAllData, seedDemoData } from '../db/seed.mjs';
import { handleV2ApiRequest } from './v2-api.mjs';

const VALID_TASK_STATUS = new Set(['todo', 'in_progress', 'done']);
const VALID_PRIORITY = new Set(['low', 'medium', 'high', 'urgent']);

function mapTask(row) {
  if (!row) return null;
  return {
    ...row,
    tags: safeJsonParse(row.tags_json, []),
  };
}

function mapNote(row) {
  if (!row) return null;
  return {
    ...row,
    tags: safeJsonParse(row.tags_json, []),
    is_pinned: Boolean(row.is_pinned),
  };
}

function sanitizeFilename(name, fallback = 'untitled') {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .trim();
  return cleaned || fallback;
}

export async function handleApiRequest(req, res, url, { db, auth }) {
  const method = req.method;
  const pathname = url.pathname;

  // Health check (always public)
  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, timestamp: Date.now() });
  }

  // Auth routes (public)
  if (method === 'GET' && pathname === '/api/auth/status') {
    return sendJson(res, 200, {
      authEnabled: auth.isEnabled(),
      authenticated: auth.isRequestAuthenticated(req),
    });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    if (!auth.isEnabled()) {
      return sendJson(res, 200, { ok: true, authEnabled: false });
    }
    if (!auth.verifyPassword(body.password || '')) {
      return sendError(res, 401, '密码错误，请重试');
    }
    const token = auth.signToken();
    return sendJson(
      res,
      200,
      { ok: true, authEnabled: true },
      { 'Set-Cookie': auth.buildSessionCookie(token) }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    return sendJson(
      res,
      200,
      { ok: true },
      { 'Set-Cookie': auth.buildClearCookie() }
    );
  }

  // Enforce optional APP_PASSWORD protection on all remaining /api/* routes
  if (!auth.isRequestAuthenticated(req)) {
    return sendError(res, 401, '请先登录工作台');
  }

  // V2 Personalized Pillars (Overview Heatmap, Learning, Media, Work/AI, Fitness)
  if (await handleV2ApiRequest(req, res, url, { db })) {
    return;
  }

  // ---------------------------------------------------------------------------
  // 1. Dashboard Summary
  // ---------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/dashboard') {
    const today = formatDateISO();
    const threeDaysLater = addDaysISO(today, 3);
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const startOfTodayMs = startOfToday.getTime();

    const focusTasks = db
      .prepare(
        `SELECT t.*, p.name AS project_name, p.color AS project_color
         FROM tasks t
         LEFT JOIN projects p ON p.id = t.project_id
         WHERE t.status != 'done'
         ORDER BY
           CASE WHEN t.due_date IS NOT NULL AND t.due_date <= ? THEN 0 ELSE 1 END,
           CASE t.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
           t.updated_at DESC
         LIMIT 8`
      )
      .all(today)
      .map(mapTask);

    const todayDoneCount = db
      .prepare(`SELECT COUNT(*) AS c FROM tasks WHERE status = 'done' AND completed_at >= ?`)
      .get(startOfTodayMs).c;

    const totalOpenTasks = db
      .prepare(`SELECT COUNT(*) AS c FROM tasks WHERE status != 'done'`)
      .get().c;

    const upcomingEvents = db
      .prepare(
        `SELECT * FROM calendar_events
         WHERE substr(start_at, 1, 10) >= ? AND substr(start_at, 1, 10) <= ?
         ORDER BY start_at ASC
         LIMIT 6`
      )
      .all(today, threeDaysLater);

    const recentNotes = db
      .prepare(
        `SELECT id, folder_id, title, tags_json, is_pinned, updated_at, substr(content, 1, 160) AS excerpt
         FROM notes
         ORDER BY is_pinned DESC, updated_at DESC
         LIMIT 5`
      )
      .all()
      .map(mapNote);

    const openInboxCount = db
      .prepare(`SELECT COUNT(*) AS c FROM inbox_items WHERE status = 'open'`)
      .get().c;

    const todayFocusRow = db
      .prepare(
        `SELECT COALESCE(SUM(duration_minutes), 0) AS minutes, COUNT(*) AS sessions
         FROM focus_sessions
         WHERE mode = 'focus' AND completed = 1 AND started_at >= ?`
      )
      .get(startOfTodayMs);

    const habits = db.prepare(`SELECT * FROM habits WHERE archived = 0 ORDER BY created_at ASC`).all();
    const habitLogs = db.prepare(`SELECT habit_id, date FROM habit_logs`).all();
    const logsByHabit = new Map();
    for (const log of habitLogs) {
      if (!logsByHabit.has(log.habit_id)) logsByHabit.set(log.habit_id, []);
      logsByHabit.get(log.habit_id).push(log.date);
    }

    const habitSummaries = habits.map((h) => {
      const stats = computeHabitStats(logsByHabit.get(h.id) || [], today);
      return {
        ...h,
        completedToday: stats.completedToday,
        currentStreak: stats.currentStreak,
        completedLast7: stats.completedLast7,
      };
    });

    return sendJson(res, 200, {
      today,
      stats: {
        todayDoneCount,
        totalOpenTasks,
        openInboxCount,
        todayFocusMinutes: todayFocusRow.minutes,
        todayFocusSessions: todayFocusRow.sessions,
        habitsDoneToday: habitSummaries.filter((h) => h.completedToday).length,
        habitsTotal: habitSummaries.length,
      },
      focusTasks,
      upcomingEvents,
      recentNotes,
      habits: habitSummaries,
    });
  }

  // ---------------------------------------------------------------------------
  // 2. Projects
  // ---------------------------------------------------------------------------
  if (pathname === '/api/projects') {
    if (method === 'GET') {
      const projects = db
        .prepare(
          `SELECT p.*,
             (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS total_tasks,
             (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') AS done_tasks
           FROM projects p
           ORDER BY p.position ASC, p.created_at ASC`
        )
        .all();
      return sendJson(res, 200, { projects });
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return sendError(res, 400, '项目名称不能为空');
      const now = Date.now();
      const id = crypto.randomUUID();
      const maxPos = db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM projects').get().m;
      db.prepare(
        `INSERT INTO projects (id, name, description, color, status, position, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`
      ).run(id, name, String(body.description || '').trim(), String(body.color || '#2563EB'), maxPos + 1, now, now);
      const project = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
      return sendJson(res, 201, { project });
    }
  }

  const projectMatch = pathname.match(/^\/api\/projects\/([^/]+)$/);
  if (projectMatch) {
    const id = decodeURIComponent(projectMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM projects WHERE id = ?').get(id);
      if (!existing) return sendError(res, 404, '项目不存在');
      const body = await readJsonBody(req);
      const name = body.name !== undefined ? String(body.name).trim() : existing.name;
      if (!name) return sendError(res, 400, '项目名称不能为空');
      const description = body.description !== undefined ? String(body.description) : existing.description;
      const color = body.color !== undefined ? String(body.color) : existing.color;
      const status = body.status !== undefined ? String(body.status) : existing.status;
      const now = Date.now();
      db.prepare('UPDATE projects SET name = ?, description = ?, color = ?, status = ?, updated_at = ? WHERE id = ?')
        .run(name, description, color, status, now, id);
      return sendJson(res, 200, { project: db.prepare('SELECT * FROM projects WHERE id = ?').get(id) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM projects WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Tasks
  // ---------------------------------------------------------------------------
  if (pathname === '/api/tasks') {
    if (method === 'GET') {
      const projectId = url.searchParams.get('projectId');
      const status = url.searchParams.get('status');
      const priority = url.searchParams.get('priority');
      const q = (url.searchParams.get('q') || '').trim();

      const where = [];
      const params = [];
      if (projectId === 'none') {
        where.push('t.project_id IS NULL');
      } else if (projectId) {
        where.push('t.project_id = ?');
        params.push(projectId);
      }
      if (status && VALID_TASK_STATUS.has(status)) {
        where.push('t.status = ?');
        params.push(status);
      }
      if (priority && VALID_PRIORITY.has(priority)) {
        where.push('t.priority = ?');
        params.push(priority);
      }
      if (q) {
        where.push('(t.title LIKE ? OR t.description LIKE ?)');
        params.push(`%${q}%`, `%${q}%`);
      }

      const sql = `
        SELECT t.*, p.name AS project_name, p.color AS project_color
        FROM tasks t
        LEFT JOIN projects p ON p.id = t.project_id
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY t.position ASC, t.created_at DESC
      `;
      const tasks = db.prepare(sql).all(...params).map(mapTask);
      return sendJson(res, 200, { tasks });
    }

    if (method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return sendError(res, 400, '任务标题不能为空');
      const status = VALID_TASK_STATUS.has(body.status) ? body.status : 'todo';
      const priority = VALID_PRIORITY.has(body.priority) ? body.priority : 'medium';
      const projectId = body.project_id || null;
      const dueDate = body.due_date ? String(body.due_date).slice(0, 10) : null;
      const tags = Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : [];
      const now = Date.now();
      const id = crypto.randomUUID();
      const maxPos = db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM tasks WHERE status = ?').get(status).m;

      db.prepare(
        `INSERT INTO tasks (id, project_id, title, description, status, priority, due_date, position, tags_json, completed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        projectId,
        title,
        String(body.description || ''),
        status,
        priority,
        dueDate,
        maxPos + 1,
        JSON.stringify(tags),
        status === 'done' ? now : null,
        now,
        now
      );

      const created = db
        .prepare(
          `SELECT t.*, p.name AS project_name, p.color AS project_color
           FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE t.id = ?`
        )
        .get(id);
      return sendJson(res, 201, { task: mapTask(created) });
    }
  }

  const taskMatch = pathname.match(/^\/api\/tasks\/([^/]+)$/);
  if (taskMatch) {
    const id = decodeURIComponent(taskMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
      if (!existing) return sendError(res, 404, '任务不存在');
      const body = await readJsonBody(req);
      const title = body.title !== undefined ? String(body.title).trim() : existing.title;
      if (!title) return sendError(res, 400, '任务标题不能为空');
      const description = body.description !== undefined ? String(body.description) : existing.description;
      const status = body.status !== undefined && VALID_TASK_STATUS.has(body.status) ? body.status : existing.status;
      const priority = body.priority !== undefined && VALID_PRIORITY.has(body.priority) ? body.priority : existing.priority;
      const projectId = body.project_id !== undefined ? (body.project_id || null) : existing.project_id;
      const dueDate = body.due_date !== undefined ? (body.due_date ? String(body.due_date).slice(0, 10) : null) : existing.due_date;
      const position = typeof body.position === 'number' ? body.position : existing.position;
      const tagsJson = Array.isArray(body.tags)
        ? JSON.stringify(body.tags.map((t) => String(t).trim()).filter(Boolean))
        : existing.tags_json;

      const now = Date.now();
      let completedAt = existing.completed_at;
      if (status === 'done' && existing.status !== 'done') {
        completedAt = now;
      } else if (status !== 'done') {
        completedAt = null;
      }

      db.prepare(
        `UPDATE tasks
         SET project_id = ?, title = ?, description = ?, status = ?, priority = ?, due_date = ?, position = ?, tags_json = ?, completed_at = ?, updated_at = ?
         WHERE id = ?`
      ).run(projectId, title, description, status, priority, dueDate, position, tagsJson, completedAt, now, id);

      const updated = db
        .prepare(
          `SELECT t.*, p.name AS project_name, p.color AS project_color
           FROM tasks t LEFT JOIN projects p ON p.id = t.project_id WHERE t.id = ?`
        )
        .get(id);
      return sendJson(res, 200, { task: mapTask(updated) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---------------------------------------------------------------------------
  // 4. Folders & Notes (with [[wiki-links]] and Backlinks)
  // ---------------------------------------------------------------------------
  if (pathname === '/api/folders') {
    if (method === 'GET') {
      const folders = db
        .prepare(
          `SELECT f.*, (SELECT COUNT(*) FROM notes n WHERE n.folder_id = f.id) AS note_count
           FROM folders f ORDER BY f.position ASC, f.created_at ASC`
        )
        .all();
      return sendJson(res, 200, { folders });
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return sendError(res, 400, '文件夹名称不能为空');
      const id = crypto.randomUUID();
      const now = Date.now();
      const maxPos = db.prepare('SELECT COALESCE(MAX(position), -1) AS m FROM folders').get().m;
      db.prepare('INSERT INTO folders (id, parent_id, name, position, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(id, body.parent_id || null, name, maxPos + 1, now);
      return sendJson(res, 201, { folder: db.prepare('SELECT * FROM folders WHERE id = ?').get(id) });
    }
  }

  const folderMatch = pathname.match(/^\/api\/folders\/([^/]+)$/);
  if (folderMatch) {
    const id = decodeURIComponent(folderMatch[1]);
    if (method === 'PATCH') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return sendError(res, 400, '文件夹名称不能为空');
      db.prepare('UPDATE folders SET name = ? WHERE id = ?').run(name, id);
      return sendJson(res, 200, { folder: db.prepare('SELECT * FROM folders WHERE id = ?').get(id) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM folders WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  if (pathname === '/api/notes') {
    if (method === 'GET') {
      const folderId = url.searchParams.get('folderId');
      const tag = (url.searchParams.get('tag') || '').trim();
      const q = (url.searchParams.get('q') || '').trim();

      const where = [];
      const params = [];
      if (folderId === 'none') {
        where.push('folder_id IS NULL');
      } else if (folderId) {
        where.push('folder_id = ?');
        params.push(folderId);
      }
      if (q) {
        where.push('(title LIKE ? OR content LIKE ? OR tags_json LIKE ?)');
        params.push(`%${q}%`, `%${q}%`, `%${q}%`);
      }

      const sql = `
        SELECT * FROM notes
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY is_pinned DESC, updated_at DESC
      `;
      let notes = db.prepare(sql).all(...params).map(mapNote);
      if (tag) {
        notes = notes.filter((n) => n.tags.includes(tag));
      }
      return sendJson(res, 200, { notes });
    }

    if (method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '无标题笔记').trim() || '无标题笔记';
      const content = String(body.content || '');
      const folderId = body.folder_id || null;
      const tags = Array.isArray(body.tags) ? body.tags.map((t) => String(t).trim()).filter(Boolean) : [];
      const isPinned = body.is_pinned ? 1 : 0;
      const now = Date.now();
      const id = crypto.randomUUID();

      db.prepare(
        `INSERT INTO notes (id, folder_id, title, content, tags_json, is_pinned, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(id, folderId, title, content, JSON.stringify(tags), isPinned, now, now);

      syncNoteLinks(db, id, content);
      resyncLinksForTitle(db, id, title);

      const note = mapNote(db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
      const backlinks = getBacklinks(db, id, note.title);
      return sendJson(res, 201, { note, backlinks });
    }
  }

  const noteMatch = pathname.match(/^\/api\/notes\/([^/]+)$/);
  if (noteMatch) {
    const id = decodeURIComponent(noteMatch[1]);
    if (method === 'GET') {
      const row = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
      if (!row) return sendError(res, 404, '笔记不存在');
      const note = mapNote(row);
      const backlinks = getBacklinks(db, id, note.title);
      return sendJson(res, 200, { note, backlinks });
    }
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id);
      if (!existing) return sendError(res, 404, '笔记不存在');
      const body = await readJsonBody(req);
      const title = body.title !== undefined ? (String(body.title).trim() || '无标题笔记') : existing.title;
      const content = body.content !== undefined ? String(body.content) : existing.content;
      const folderId = body.folder_id !== undefined ? (body.folder_id || null) : existing.folder_id;
      const isPinned = body.is_pinned !== undefined ? (body.is_pinned ? 1 : 0) : existing.is_pinned;
      const tagsJson = Array.isArray(body.tags)
        ? JSON.stringify(body.tags.map((t) => String(t).trim()).filter(Boolean))
        : existing.tags_json;
      const now = Date.now();

      db.prepare(
        `UPDATE notes SET folder_id = ?, title = ?, content = ?, tags_json = ?, is_pinned = ?, updated_at = ? WHERE id = ?`
      ).run(folderId, title, content, tagsJson, isPinned, now, id);

      syncNoteLinks(db, id, content);
      if (title !== existing.title) {
        resyncLinksForTitle(db, id, title);
      }

      const note = mapNote(db.prepare('SELECT * FROM notes WHERE id = ?').get(id));
      const backlinks = getBacklinks(db, id, note.title);
      return sendJson(res, 200, { note, backlinks });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM notes WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. Inbox (Quick Capture & Convert)
  // ---------------------------------------------------------------------------
  if (pathname === '/api/inbox') {
    if (method === 'GET') {
      const status = url.searchParams.get('status') || 'open';
      const items =
        status === 'all'
          ? db.prepare('SELECT * FROM inbox_items ORDER BY created_at DESC').all()
          : db.prepare('SELECT * FROM inbox_items WHERE status = ? ORDER BY created_at DESC').all(status);
      return sendJson(res, 200, { items });
    }
    if (method === 'POST') {
      const body = await readJsonBody(req);
      const content = String(body.content || '').trim();
      if (!content) return sendError(res, 400, '灵感内容不能为空');
      const id = crypto.randomUUID();
      const now = Date.now();
      db.prepare(
        `INSERT INTO inbox_items (id, content, status, created_at, updated_at) VALUES (?, ?, 'open', ?, ?)`
      ).run(id, content, now, now);
      return sendJson(res, 201, { item: db.prepare('SELECT * FROM inbox_items WHERE id = ?').get(id) });
    }
  }

  const inboxConvertMatch = pathname.match(/^\/api\/inbox\/([^/]+)\/convert$/);
  if (inboxConvertMatch && method === 'POST') {
    const id = decodeURIComponent(inboxConvertMatch[1]);
    const item = db.prepare('SELECT * FROM inbox_items WHERE id = ?').get(id);
    if (!item) return sendError(res, 404, '灵感条目不存在');
    const body = await readJsonBody(req);
    const targetType = body.target === 'note' ? 'note' : 'task';
    const now = Date.now();

    if (targetType === 'task') {
      const taskId = crypto.randomUUID();
      const title = String(body.title || item.content).trim().slice(0, 120);
      const projectId = body.project_id || null;
      const dueDate = body.due_date ? String(body.due_date).slice(0, 10) : null;
      const priority = VALID_PRIORITY.has(body.priority) ? body.priority : 'medium';

      db.prepare(
        `INSERT INTO tasks (id, project_id, title, description, status, priority, due_date, position, tags_json, completed_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'todo', ?, ?, 0, '[]', NULL, ?, ?)`
      ).run(taskId, projectId, title, item.content !== title ? item.content : '', priority, dueDate, now, now);

      db.prepare(
        `UPDATE inbox_items SET status = 'converted', converted_type = 'task', converted_id = ?, updated_at = ? WHERE id = ?`
      ).run(taskId, now, id);

      const task = mapTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId));
      return sendJson(res, 200, { ok: true, target: 'task', task });
    } else {
      const noteId = crypto.randomUUID();
      const firstLine = item.content.split('\n')[0].trim().slice(0, 60) || '灵感笔记';
      const title = String(body.title || firstLine).trim();
      const content = `# ${title}\n\n${item.content}\n`;

      db.prepare(
        `INSERT INTO notes (id, folder_id, title, content, tags_json, is_pinned, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`
      ).run(noteId, body.folder_id || null, title, content, JSON.stringify(['灵感']), now, now);

      syncNoteLinks(db, noteId, content);
      resyncLinksForTitle(db, noteId, title);

      db.prepare(
        `UPDATE inbox_items SET status = 'converted', converted_type = 'note', converted_id = ?, updated_at = ? WHERE id = ?`
      ).run(noteId, now, id);

      const note = mapNote(db.prepare('SELECT * FROM notes WHERE id = ?').get(noteId));
      return sendJson(res, 200, { ok: true, target: 'note', note });
    }
  }

  const inboxMatch = pathname.match(/^\/api\/inbox\/([^/]+)$/);
  if (inboxMatch) {
    const id = decodeURIComponent(inboxMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM inbox_items WHERE id = ?').get(id);
      if (!existing) return sendError(res, 404, '灵感条目不存在');
      const body = await readJsonBody(req);
      const content = body.content !== undefined ? String(body.content).trim() : existing.content;
      const status = body.status !== undefined ? String(body.status) : existing.status;
      db.prepare('UPDATE inbox_items SET content = ?, status = ?, updated_at = ? WHERE id = ?')
        .run(content, status, Date.now(), id);
      return sendJson(res, 200, { item: db.prepare('SELECT * FROM inbox_items WHERE id = ?').get(id) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM inbox_items WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---------------------------------------------------------------------------
  // 6. Calendar Events (+ tasks with due_date)
  // ---------------------------------------------------------------------------
  if (pathname === '/api/events') {
    if (method === 'GET') {
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      let events;
      let dueTasks;
      if (from && to) {
        events = db
          .prepare(
            `SELECT * FROM calendar_events
             WHERE substr(start_at, 1, 10) <= ? AND substr(end_at, 1, 10) >= ?
             ORDER BY start_at ASC`
          )
          .all(to, from);
        dueTasks = db
          .prepare(
            `SELECT t.*, p.name AS project_name, p.color AS project_color
             FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
             WHERE t.due_date IS NOT NULL AND t.due_date >= ? AND t.due_date <= ?
             ORDER BY t.due_date ASC`
          )
          .all(from, to)
          .map(mapTask);
      } else {
        events = db.prepare('SELECT * FROM calendar_events ORDER BY start_at ASC').all();
        dueTasks = db
          .prepare(
            `SELECT t.*, p.name AS project_name, p.color AS project_color
             FROM tasks t LEFT JOIN projects p ON p.id = t.project_id
             WHERE t.due_date IS NOT NULL ORDER BY t.due_date ASC`
          )
          .all()
          .map(mapTask);
      }
      return sendJson(res, 200, { events, dueTasks });
    }

    if (method === 'POST') {
      const body = await readJsonBody(req);
      const title = String(body.title || '').trim();
      if (!title) return sendError(res, 400, '日程标题不能为空');
      const startAt = String(body.start_at || '').trim();
      const endAt = String(body.end_at || startAt).trim();
      if (!startAt) return sendError(res, 400, '开始时间不能为空');
      const id = crypto.randomUUID();
      const now = Date.now();
      db.prepare(
        `INSERT INTO calendar_events (id, title, description, start_at, end_at, all_day, color, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        title,
        String(body.description || ''),
        startAt,
        endAt,
        body.all_day ? 1 : 0,
        String(body.color || '#2563EB'),
        now,
        now
      );
      return sendJson(res, 201, { event: db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(id) });
    }
  }

  const eventMatch = pathname.match(/^\/api\/events\/([^/]+)$/);
  if (eventMatch) {
    const id = decodeURIComponent(eventMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(id);
      if (!existing) return sendError(res, 404, '日程不存在');
      const body = await readJsonBody(req);
      const title = body.title !== undefined ? String(body.title).trim() : existing.title;
      if (!title) return sendError(res, 400, '日程标题不能为空');
      db.prepare(
        `UPDATE calendar_events
         SET title = ?, description = ?, start_at = ?, end_at = ?, all_day = ?, color = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        title,
        body.description !== undefined ? String(body.description) : existing.description,
        body.start_at !== undefined ? String(body.start_at) : existing.start_at,
        body.end_at !== undefined ? String(body.end_at) : existing.end_at,
        body.all_day !== undefined ? (body.all_day ? 1 : 0) : existing.all_day,
        body.color !== undefined ? String(body.color) : existing.color,
        Date.now(),
        id
      );
      return sendJson(res, 200, { event: db.prepare('SELECT * FROM calendar_events WHERE id = ?').get(id) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM calendar_events WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---------------------------------------------------------------------------
  // 7. Focus Sessions (Pomodoro)
  // ---------------------------------------------------------------------------
  if (pathname === '/api/focus') {
    if (method === 'GET') {
      const startOfToday = new Date();
      startOfToday.setHours(0, 0, 0, 0);
      const startOfWeek = new Date(startOfToday);
      startOfWeek.setDate(startOfWeek.getDate() - 6);

      const sessions = db
        .prepare(
          `SELECT f.*, t.title AS task_title
           FROM focus_sessions f
           LEFT JOIN tasks t ON t.id = f.task_id
           ORDER BY f.started_at DESC
           LIMIT 30`
        )
        .all();

      const todayRow = db
        .prepare(
          `SELECT COALESCE(SUM(duration_minutes), 0) AS minutes, COUNT(*) AS count
           FROM focus_sessions WHERE mode = 'focus' AND completed = 1 AND started_at >= ?`
        )
        .get(startOfToday.getTime());

      const weekRow = db
        .prepare(
          `SELECT COALESCE(SUM(duration_minutes), 0) AS minutes, COUNT(*) AS count
           FROM focus_sessions WHERE mode = 'focus' AND completed = 1 AND started_at >= ?`
        )
        .get(startOfWeek.getTime());

      return sendJson(res, 200, {
        sessions,
        stats: {
          todayMinutes: todayRow.minutes,
          todaySessions: todayRow.count,
          weekMinutes: weekRow.minutes,
          weekSessions: weekRow.count,
        },
      });
    }

    if (method === 'POST') {
      const body = await readJsonBody(req);
      const duration = Math.max(1, Math.min(240, Number(body.duration_minutes) || 25));
      const mode = ['focus', 'short_break', 'long_break'].includes(body.mode) ? body.mode : 'focus';
      const endedAt = Date.now();
      const startedAt = Number(body.started_at) || endedAt - duration * 60000;
      const id = crypto.randomUUID();
      db.prepare(
        `INSERT INTO focus_sessions (id, task_id, mode, duration_minutes, completed, started_at, ended_at)
         VALUES (?, ?, ?, ?, 1, ?, ?)`
      ).run(id, body.task_id || null, mode, duration, startedAt, endedAt);

      const session = db
        .prepare(
          `SELECT f.*, t.title AS task_title FROM focus_sessions f LEFT JOIN tasks t ON t.id = f.task_id WHERE f.id = ?`
        )
        .get(id);
      return sendJson(res, 201, { session });
    }
  }

  // ---------------------------------------------------------------------------
  // 8. Habits & Habit Logs
  // ---------------------------------------------------------------------------
  if (pathname === '/api/habits') {
    if (method === 'GET') {
      const today = formatDateISO();
      const habits = db.prepare('SELECT * FROM habits WHERE archived = 0 ORDER BY created_at ASC').all();
      const logs = db.prepare('SELECT habit_id, date FROM habit_logs').all();
      const logsByHabit = new Map();
      for (const l of logs) {
        if (!logsByHabit.has(l.habit_id)) logsByHabit.set(l.habit_id, []);
        logsByHabit.get(l.habit_id).push(l.date);
      }

      const enriched = habits.map((h) => ({
        ...h,
        stats: computeHabitStats(logsByHabit.get(h.id) || [], today),
      }));

      return sendJson(res, 200, { today, habits: enriched });
    }

    if (method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim();
      if (!name) return sendError(res, 400, '习惯名称不能为空');
      const id = crypto.randomUUID();
      const now = Date.now();
      const target = Math.max(1, Math.min(7, Number(body.target_per_week) || 7));
      db.prepare(
        `INSERT INTO habits (id, name, color, target_per_week, archived, created_at) VALUES (?, ?, ?, ?, 0, ?)`
      ).run(id, name, String(body.color || '#0D9488'), target, now);
      const habit = db.prepare('SELECT * FROM habits WHERE id = ?').get(id);
      return sendJson(res, 201, { habit: { ...habit, stats: computeHabitStats([], formatDateISO()) } });
    }
  }

  const habitToggleMatch = pathname.match(/^\/api\/habits\/([^/]+)\/toggle$/);
  if (habitToggleMatch && method === 'POST') {
    const id = decodeURIComponent(habitToggleMatch[1]);
    const habit = db.prepare('SELECT * FROM habits WHERE id = ?').get(id);
    if (!habit) return sendError(res, 404, '习惯不存在');
    const body = await readJsonBody(req);
    const date = body.date ? String(body.date).slice(0, 10) : formatDateISO();

    const existing = db.prepare('SELECT id FROM habit_logs WHERE habit_id = ? AND date = ?').get(id, date);
    let completed;
    if (existing) {
      db.prepare('DELETE FROM habit_logs WHERE id = ?').run(existing.id);
      completed = false;
    } else {
      db.prepare('INSERT INTO habit_logs (id, habit_id, date, count, created_at) VALUES (?, ?, ?, 1, ?)')
        .run(crypto.randomUUID(), id, date, Date.now());
      completed = true;
    }

    const dates = db.prepare('SELECT date FROM habit_logs WHERE habit_id = ?').all(id).map((r) => r.date);
    return sendJson(res, 200, {
      ok: true,
      completed,
      date,
      stats: computeHabitStats(dates, formatDateISO()),
    });
  }

  const habitMatch = pathname.match(/^\/api\/habits\/([^/]+)$/);
  if (habitMatch) {
    const id = decodeURIComponent(habitMatch[1]);
    if (method === 'PATCH') {
      const existing = db.prepare('SELECT * FROM habits WHERE id = ?').get(id);
      if (!existing) return sendError(res, 404, '习惯不存在');
      const body = await readJsonBody(req);
      const name = body.name !== undefined ? String(body.name).trim() : existing.name;
      if (!name) return sendError(res, 400, '习惯名称不能为空');
      const color = body.color !== undefined ? String(body.color) : existing.color;
      const target = body.target_per_week !== undefined ? Math.max(1, Math.min(7, Number(body.target_per_week) || 7)) : existing.target_per_week;
      db.prepare('UPDATE habits SET name = ?, color = ?, target_per_week = ? WHERE id = ?').run(name, color, target, id);
      return sendJson(res, 200, { habit: db.prepare('SELECT * FROM habits WHERE id = ?').get(id) });
    }
    if (method === 'DELETE') {
      db.prepare('DELETE FROM habits WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // ---------------------------------------------------------------------------
  // 9. Global Cross-Module Search (Cmd/Ctrl+K)
  // ---------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/search') {
    const q = (url.searchParams.get('q') || '').trim();
    const like = `%${q}%`;

    const notes = q
      ? db.prepare('SELECT id, title, updated_at FROM notes WHERE title LIKE ? OR content LIKE ? ORDER BY updated_at DESC LIMIT 6').all(like, like)
      : db.prepare('SELECT id, title, updated_at FROM notes ORDER BY updated_at DESC LIMIT 4').all();

    const tasks = q
      ? db.prepare('SELECT id, title, status, priority, due_date FROM tasks WHERE title LIKE ? OR description LIKE ? ORDER BY updated_at DESC LIMIT 6').all(like, like)
      : db.prepare("SELECT id, title, status, priority, due_date FROM tasks WHERE status != 'done' ORDER BY updated_at DESC LIMIT 4").all();

    const projects = q
      ? db.prepare('SELECT id, name, color FROM projects WHERE name LIKE ? OR description LIKE ? LIMIT 4').all(like, like)
      : db.prepare('SELECT id, name, color FROM projects ORDER BY position ASC LIMIT 3').all();

    const events = q
      ? db.prepare('SELECT id, title, start_at, color FROM calendar_events WHERE title LIKE ? OR description LIKE ? ORDER BY start_at DESC LIMIT 4').all(like, like)
      : [];

    const inbox = q
      ? db.prepare('SELECT id, content, status FROM inbox_items WHERE content LIKE ? ORDER BY created_at DESC LIMIT 4').all(like)
      : [];

    return sendJson(res, 200, { notes, tasks, projects, events, inbox });
  }

  // ---------------------------------------------------------------------------
  // 10. Data Export (JSON & Markdown ZIP) + Demo Data Management
  // ---------------------------------------------------------------------------
  if (method === 'GET' && pathname === '/api/export') {
    const format = (url.searchParams.get('format') || 'json').toLowerCase();
    const dateStamp = formatDateISO();

    const dump = {
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
      projects: db.prepare('SELECT * FROM projects').all(),
      tasks: db.prepare('SELECT * FROM tasks').all().map(mapTask),
      folders: db.prepare('SELECT * FROM folders').all(),
      notes: db.prepare('SELECT * FROM notes').all().map(mapNote),
      noteLinks: db.prepare('SELECT * FROM note_links').all(),
      inboxItems: db.prepare('SELECT * FROM inbox_items').all(),
      calendarEvents: db.prepare('SELECT * FROM calendar_events').all(),
      focusSessions: db.prepare('SELECT * FROM focus_sessions').all(),
      habits: db.prepare('SELECT * FROM habits').all(),
      habitLogs: db.prepare('SELECT * FROM habit_logs').all(),
      activityLogs: db.prepare('SELECT * FROM activity_logs').all(),
      learningVocab: db.prepare('SELECT * FROM learning_vocab').all(),
      learningGoals: db.prepare('SELECT * FROM learning_goals').all(),
      mediaTopics: db.prepare('SELECT * FROM media_topics').all(),
      aiProjects: db.prepare('SELECT * FROM ai_projects').all(),
      aiLearningItems: db.prepare('SELECT * FROM ai_learning_items').all(),
      fitnessCheckins: db.prepare('SELECT * FROM fitness_checkins').all(),
    };

    if (format === 'markdown') {
      const folderMap = new Map(dump.folders.map((f) => [f.id, sanitizeFilename(f.name, 'folder')]));
      const entries = [];

      for (const note of dump.notes) {
        const folderName = note.folder_id && folderMap.has(note.folder_id) ? `${folderMap.get(note.folder_id)}/` : '';
        const fileName = `${sanitizeFilename(note.title, note.id)}.md`;
        const frontmatter = [
          '---',
          `title: "${note.title.replace(/"/g, '\\"')}"`,
          `tags: [${note.tags.map((t) => `"${t}"`).join(', ')}]`,
          `updated_at: "${new Date(note.updated_at).toISOString()}"`,
          '---',
          '',
        ].join('\n');
        entries.push({
          name: `notes/${folderName}${fileName}`,
          content: frontmatter + (note.content || ''),
        });
      }

      // Tasks summary markdown
      const tasksMd = [
        '# 任务清单导出',
        '',
        ...dump.tasks.map((t) => {
          const check = t.status === 'done' ? 'x' : ' ';
          const due = t.due_date ? ` (截止: ${t.due_date})` : '';
          return `- [${check}] **${t.title}** [${t.priority}]${due}`;
        }),
        '',
      ].join('\n');
      entries.push({ name: 'tasks.md', content: tasksMd });

      // Inbox summary markdown
      const inboxMd = [
        '# 灵感收件箱导出',
        '',
        ...dump.inboxItems.map((i) => `- (${i.status}) ${i.content}`),
        '',
      ].join('\n');
      entries.push({ name: 'inbox.md', content: inboxMd });

      const zipBuf = buildZip(entries);
      res.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="personal-workspace-markdown-${dateStamp}.zip"`,
        'Content-Length': zipBuf.length,
      });
      res.end(zipBuf);
      return;
    }

    const jsonStr = JSON.stringify(dump, null, 2);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="personal-workspace-backup-${dateStamp}.json"`,
    });
    res.end(jsonStr);
    return;
  }

  if (method === 'POST' && pathname === '/api/settings/clear-data') {
    clearAllData(db);
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'POST' && pathname === '/api/settings/reset-demo') {
    clearAllData(db);
    seedDemoData(db);
    return sendJson(res, 200, { ok: true });
  }

  return sendError(res, 404, `未找到接口: ${method} ${pathname}`);
}

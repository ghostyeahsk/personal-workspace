import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.mjs';

async function startTestServer(options = {}) {
  const app = createApp({ dbPath: ':memory:', ...options });
  await new Promise((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const { port } = app.server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  return { app, baseUrl };
}

test('Full Personal Workspace REST API lifecycle across all 6 modules', async () => {
  const { app, baseUrl } = await startTestServer({ seedDemo: true });
  try {
    // 1. Dashboard & demo seed
    const dashRes = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(dash.focusTasks.length > 0);
    assert.ok(dash.recentNotes.length > 0);
    assert.ok(dash.habits.length > 0);

    // 2. Projects & Tasks CRUD
    const projRes = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '测试项目', color: '#2563EB' }),
    });
    assert.equal(projRes.status, 201);
    const { project } = await projRes.json();

    const taskRes = await fetch(`${baseUrl}/api/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '完成端到端集成测试',
        project_id: project.id,
        priority: 'high',
        due_date: '2026-11-27',
      }),
    });
    assert.equal(taskRes.status, 201);
    const { task } = await taskRes.json();
    assert.equal(task.status, 'todo');

    const patchTaskRes = await fetch(`${baseUrl}/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    });
    const patchedTask = await patchTaskRes.json();
    assert.equal(patchedTask.task.status, 'done');
    assert.ok(patchedTask.task.completed_at > 0);

    // 3. Notes & [[WikiLinks]] + Backlinks
    const n1Res = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '系统架构总览', content: '# 系统架构\n基础文档' }),
    });
    const { note: n1 } = await n1Res.json();

    const n2Res = await fetch(`${baseUrl}/api/notes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '数据库选型', content: '关联阅读 [[系统架构总览]]' }),
    });
    assert.equal(n2Res.status, 201);

    const n1Detail = await (await fetch(`${baseUrl}/api/notes/${n1.id}`)).json();
    assert.equal(n1Detail.backlinks.length, 1);
    assert.equal(n1Detail.backlinks[0].title, '数据库选型');

    // 4. Inbox capture & convert to task + note
    const inboxRes = await fetch(`${baseUrl}/api/inbox`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: '整理年度阅读书单' }),
    });
    const { item: inboxItem } = await inboxRes.json();

    const convertRes = await fetch(`${baseUrl}/api/inbox/${inboxItem.id}/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: 'task', project_id: project.id }),
    });
    const converted = await convertRes.json();
    assert.equal(converted.ok, true);
    assert.equal(converted.task.title, '整理年度阅读书单');

    // 5. Calendar Events + Due Tasks unified query
    const evRes = await fetch(`${baseUrl}/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: '技术复盘会',
        start_at: '2026-11-27T14:00',
        end_at: '2026-11-27T15:00',
      }),
    });
    assert.equal(evRes.status, 201);

    const calData = await (await fetch(`${baseUrl}/api/events?from=2026-11-27&to=2026-11-27`)).json();
    assert.ok(calData.events.some((e) => e.title === '技术复盘会'));
    assert.ok(calData.dueTasks.some((t) => t.id === task.id));

    // 6. Focus Pomodoro & Habits toggle
    const focusRes = await fetch(`${baseUrl}/api/focus`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'focus', duration_minutes: 25, task_id: task.id }),
    });
    assert.equal(focusRes.status, 201);

    const habitRes = await fetch(`${baseUrl}/api/habits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '每日代码复盘', target_per_week: 5 }),
    });
    const { habit } = await habitRes.json();
    const toggleRes = await fetch(`${baseUrl}/api/habits/${habit.id}/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-11-27' }),
    });
    const toggled = await toggleRes.json();
    assert.equal(toggled.completed, true);

    // 7. Cross-module search
    const searchData = await (await fetch(`${baseUrl}/api/search?q=${encodeURIComponent('架构')}`)).json();
    assert.ok(searchData.notes.some((n) => n.title === '系统架构总览'));

    // 8. Export JSON & Markdown ZIP
    const jsonExport = await fetch(`${baseUrl}/api/export?format=json`);
    assert.equal(jsonExport.status, 200);
    const dump = await jsonExport.json();
    assert.ok(dump.notes.length >= 2);
    assert.ok(dump.tasks.length >= 2);

    const zipExport = await fetch(`${baseUrl}/api/export?format=markdown`);
    assert.equal(zipExport.status, 200);
    assert.equal(zipExport.headers.get('content-type'), 'application/zip');
    const zipBuf = Buffer.from(await zipExport.arrayBuffer());
    assert.equal(zipBuf.readUInt32LE(0), 0x04034b50);
  } finally {
    await app.close();
  }
});

test('Optional APP_PASSWORD lock protects API routes with HttpOnly cookie session', async () => {
  const { app, baseUrl } = await startTestServer({ password: 'top-secret-pass', seedDemo: false });
  try {
    // Health & auth status are public
    const statusData = await (await fetch(`${baseUrl}/api/auth/status`)).json();
    assert.equal(statusData.authEnabled, true);
    assert.equal(statusData.authenticated, false);

    // Unauthenticated API call returns 401
    const blocked = await fetch(`${baseUrl}/api/dashboard`);
    assert.equal(blocked.status, 401);

    // Wrong password returns 401
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'wrong' }),
    });
    assert.equal(badLogin.status, 401);

    // Correct password sets cookie and unlocks API
    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: 'top-secret-pass' }),
    });
    assert.equal(goodLogin.status, 200);
    const setCookie = goodLogin.headers.get('set-cookie');
    assert.ok(setCookie && setCookie.includes('pw_session=') && setCookie.includes('HttpOnly'));

    const cookiePair = setCookie.split(';')[0];
    const allowed = await fetch(`${baseUrl}/api/dashboard`, {
      headers: { Cookie: cookiePair },
    });
    assert.equal(allowed.status, 200);
  } finally {
    await app.close();
  }
});

test('V2 Personalized Pillars: Overview Heatmap, Learning (EN/JA/ZH), Media, Work(AI), Fitness', async () => {
  const { app, baseUrl } = await startTestServer({ seedDemo: true });
  try {
    // 1. Overview Heatmap
    const ov = await (await fetch(`${baseUrl}/api/overview?days=91`)).json();
    assert.equal(ov.heatmap.length, 91);
    assert.equal(ov.pillars.length, 4);

    // 2. Learning: switch EN / JA / ZH, add vocab, check-in
    const jaData = await (await fetch(`${baseUrl}/api/learning?lang=ja`)).json();
    assert.equal(jaData.language, 'ja');
    assert.ok(jaData.vocab.length >= 1);

    const addVocabRes = await fetch(`${baseUrl}/api/learning/vocab`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'en', term: 'leverage', meaning: '杠杆效应' }),
    });
    assert.equal(addVocabRes.status, 201);

    const learnCheckin = await fetch(`${baseUrl}/api/learning/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: 'zh', minutes: 30 }),
    });
    assert.equal(learnCheckin.status, 201);

    // 3. Media: talking-head topic create & stage move to editing
    const topicRes = await fetch(`${baseUrl}/api/media/topics`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: '薄肌与效率工作流口播测试', category: '薄肌自律' }),
    });
    assert.equal(topicRes.status, 201);
    const { topic } = await topicRes.json();
    const moveRes = await fetch(`${baseUrl}/api/media/topics/${topic.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'editing' }),
    });
    assert.equal(moveRes.status, 200);

    // 4. Work: AI project create & check-in + AI learning item
    const aiProjRes = await fetch(`${baseUrl}/api/work/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '多语言 AI 陪练助手', stack: ['LLM', 'TTS'] }),
    });
    assert.equal(aiProjRes.status, 201);
    const { project } = await aiProjRes.json();
    const aiCheckin = await fetch(`${baseUrl}/api/work/projects/${project.id}/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes: 45 }),
    });
    const aiCheckinData = await aiCheckin.json();
    assert.equal(aiCheckinData.project.progress, 5);

    // 5. Fitness: plan, 4 coaches, daily check-in syncing heatmap
    const fitPlan = await (await fetch(`${baseUrl}/api/fitness/plan`)).json();
    assert.equal(fitPlan.coaches.length, 4);
    assert.equal(fitPlan.workouts.home.length, 7);
    assert.equal(fitPlan.workouts.gym.length, 7);

    const fitCheckin = await fetch(`${baseUrl}/api/fitness/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: 'home', weekday: 1, completed_exercises: ['h1_1', 'h1_2'] }),
    });
    assert.equal(fitCheckin.status, 200);
    const fitResData = await fitCheckin.json();
    assert.deepEqual(fitResData.checkin.completed_exercises, ['h1_1', 'h1_2']);

    // Verify today's heatmap now reflects all 4 categories!
    const ovAfter = await (await fetch(`${baseUrl}/api/overview?days=91`)).json();
    const todayCell = ovAfter.heatmap[ovAfter.heatmap.length - 1];
    assert.ok(todayCell.learning > 0);
    assert.ok(todayCell.media > 0);
    assert.ok(todayCell.work > 0);
    assert.ok(todayCell.fitness > 0);
  } finally {
    await app.close();
  }
});

import crypto from 'node:crypto';
import { syncNoteLinks } from '../lib/wiki-links.mjs';

function todayOffset(days = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isDatabaseEmpty(db) {
  const tables = ['projects', 'tasks', 'notes', 'inbox_items', 'calendar_events', 'habits', 'media_topics', 'ai_projects'];
  for (const t of tables) {
    const row = db.prepare(`SELECT COUNT(*) as c FROM ${t}`).get();
    if (row && row.c > 0) return false;
  }
  return true;
}

export function clearAllData(db) {
  db.exec(`
    DELETE FROM fitness_checkins;
    DELETE FROM ai_learning_items;
    DELETE FROM ai_projects;
    DELETE FROM media_topics;
    DELETE FROM learning_goals;
    DELETE FROM learning_vocab;
    DELETE FROM activity_logs;
    DELETE FROM habit_logs;
    DELETE FROM habits;
    DELETE FROM focus_sessions;
    DELETE FROM calendar_events;
    DELETE FROM inbox_items;
    DELETE FROM note_links;
    DELETE FROM notes;
    DELETE FROM folders;
    DELETE FROM tasks;
    DELETE FROM projects;
  `);
}

export function seedDemoData(db) {
  const now = Date.now();
  const today = todayOffset(0);
  const tomorrow = todayOffset(1);
  const inThreeDays = todayOffset(3);

  const p1 = crypto.randomUUID();
  const p2 = crypto.randomUUID();

  db.prepare(
    `INSERT INTO projects (id, name, description, color, status, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`
  ).run(p1, '个人成长与工作流', '梳理日常效率系统、阅读与输出计划', '#2563EB', 0, now, now);

  db.prepare(
    `INSERT INTO projects (id, name, description, color, status, position, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'active', ?, ?, ?)`
  ).run(p2, '核心项目推进', '当前阶段最重要的交付目标与里程碑', '#0D9488', 1, now, now);

  const t1 = crypto.randomUUID();
  const t2 = crypto.randomUUID();
  const t3 = crypto.randomUUID();
  const t4 = crypto.randomUUID();

  const insertTask = db.prepare(
    `INSERT INTO tasks (id, project_id, title, description, status, priority, due_date, position, tags_json, completed_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertTask.run(
    t1, p1, '熟悉个人工作台快捷键与核心流程',
    '按下 `Cmd/Ctrl + K` 试试全局搜索与快捷操作，在「灵感速记」中随手记下一条想法并一键转为任务。',
    'in_progress', 'high', today, 0, JSON.stringify(['上手', '工作流']), null, now - 3600000, now
  );
  insertTask.run(
    t2, p2, '整理本周核心目标与优先级排序',
    '聚焦 3 件最重要的高价值事项，避免陷入低价值忙碌。',
    'todo', 'urgent', today, 1, JSON.stringify(['周计划']), null, now - 7200000, now
  );
  insertTask.run(
    t3, p2, '撰写季度复盘与下一步行动清单',
    '回顾近期完成的成果与阻塞点，提炼可复用的方法论沉淀到知识库。',
    'todo', 'medium', inThreeDays, 2, JSON.stringify(['复盘']), null, now - 10800000, now
  );
  insertTask.run(
    t4, p1, '搭建专属个人效率中枢',
    '完成本地 SQLite 持久化与深浅色主题切换验证。',
    'done', 'medium', today, 0, JSON.stringify(['里程碑']), now - 1800000, now - 86400000, now - 1800000
  );

  const f1 = crypto.randomUUID();
  const f2 = crypto.randomUUID();
  db.prepare(`INSERT INTO folders (id, parent_id, name, position, created_at) VALUES (?, NULL, ?, 0, ?)`).run(f1, '工作方法论', now);
  db.prepare(`INSERT INTO folders (id, parent_id, name, position, created_at) VALUES (?, NULL, ?, 1, ?)`).run(f2, '项目笔记', now);

  const n1 = crypto.randomUUID();
  const n2 = crypto.randomUUID();

  const insertNote = db.prepare(
    `INSERT INTO notes (id, folder_id, title, content, tags_json, is_pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const welcomeContent = `# 欢迎来到你的个人工作台

这里是你专属的**效率与知识中枢**，所有数据均保存在本地 SQLite 单文件数据库中，完全归你掌控。

## 推荐工作流

1. **随时捕获**：想到任何点子，立即按 \`Cmd/Ctrl + K\` 或在「灵感速记」中记录。
2. **结构整理**：将灵感一键转化为具体任务，或沉淀为 Markdown 笔记。
3. **建立知识网络**：在笔记中输入 \`[[\` 即可自动补全并链接其他笔记，例如查看 [[高效工作法与每周复盘模板]]。
4. **专注执行**：在「专注与习惯」中绑定任务开启 25 分钟番茄钟，并保持每日核心习惯打卡。

> 提示：你可以在「设置与备份」中一键导出全部 JSON 数据或 Markdown ZIP 压缩包，也可以随时清空示例数据从零开始。
`;

  const reviewContent = `# 高效工作法与每周复盘模板

这份模板与 [[欢迎来到你的个人工作台]] 相互关联，帮助你建立稳定的每周节奏。

## 本周三问

- **最有成就感的进展是什么？**
- **最大的阻力或时间黑洞在哪里？**
- **下周最需要聚焦的 3 件事是什么？**

## 行动清单

- [x] 清理灵感收件箱（Inbox Zero）
- [ ] 检查日程与未来 7 天截止任务
- [ ] 整理本周零散笔记并补充双向链接

\`\`\`markdown
# 快捷提示
输入 [[ 即可唤起双向链接自动补全，点击右侧预览中的链接即可直接跳转。
\`\`\`
`;

  insertNote.run(n1, f1, '欢迎来到你的个人工作台', welcomeContent, JSON.stringify(['指南', '置顶']), 1, now - 5000000, now);
  insertNote.run(n2, f2, '高效工作法与每周复盘模板', reviewContent, JSON.stringify(['模板', '复盘']), 0, now - 4000000, now - 100000);

  syncNoteLinks(db, n1, welcomeContent);
  syncNoteLinks(db, n2, reviewContent);

  db.prepare(
    `INSERT INTO inbox_items (id, content, status, created_at, updated_at) VALUES (?, ?, 'open', ?, ?)`
  ).run(crypto.randomUUID(), '调研下个月的深度学习与阅读书单，整理成专题笔记', now - 900000, now - 900000);

  db.prepare(
    `INSERT INTO inbox_items (id, content, status, created_at, updated_at) VALUES (?, ?, 'open', ?, ?)`
  ).run(crypto.randomUUID(), '优化日常工作台备份策略，每周五定时导出 Markdown 归档', now - 300000, now - 300000);

  const insertEvent = db.prepare(
    `INSERT INTO calendar_events (id, title, description, start_at, end_at, all_day, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertEvent.run(
    crypto.randomUUID(), '深度工作时段（免打扰）', '关闭通知，专注推进核心任务',
    `${today}T09:30`, `${today}T11:30`, 0, '#2563EB', now, now
  );
  insertEvent.run(
    crypto.randomUUID(), '周度复盘与下周排期', '回顾任务完成情况与习惯打卡记录',
    `${tomorrow}T16:00`, `${tomorrow}T17:00`, 0, '#0D9488', now, now
  );

  db.prepare(
    `INSERT INTO focus_sessions (id, task_id, mode, duration_minutes, completed, started_at, ended_at)
     VALUES (?, ?, 'focus', 25, 1, ?, ?)`
  ).run(crypto.randomUUID(), t1, now - 2400000, now - 900000);

  const h1 = crypto.randomUUID();
  const h2 = crypto.randomUUID();
  const h3 = crypto.randomUUID();
  const insertHabit = db.prepare(
    `INSERT INTO habits (id, name, color, target_per_week, archived, created_at) VALUES (?, ?, ?, ?, 0, ?)`
  );
  insertHabit.run(h1, '深度阅读 30 分钟', '#2563EB', 6, now - 86400000 * 7);
  insertHabit.run(h2, '每日运动 / 拉伸', '#0D9488', 5, now - 86400000 * 7);
  insertHabit.run(h3, '睡前复盘与清空收件箱', '#D97706', 7, now - 86400000 * 7);

  const insertLog = db.prepare(
    `INSERT INTO habit_logs (id, habit_id, date, count, created_at) VALUES (?, ?, ?, 1, ?)`
  );
  insertLog.run(crypto.randomUUID(), h1, todayOffset(-2), now);
  insertLog.run(crypto.randomUUID(), h1, todayOffset(-1), now);
  insertLog.run(crypto.randomUUID(), h1, today, now);
  insertLog.run(crypto.randomUUID(), h2, todayOffset(-1), now);
  insertLog.run(crypto.randomUUID(), h3, todayOffset(-3), now);
  insertLog.run(crypto.randomUUID(), h3, todayOffset(-2), now);
  insertLog.run(crypto.randomUUID(), h3, todayOffset(-1), now);

  // -------------------------------------------------------------------------
  // V2 Seed Data: Overview Heatmap Activity, Learning (EN/JA/ZH), Media, Work(AI), Fitness
  // -------------------------------------------------------------------------
  const insertActivity = db.prepare(
    `INSERT INTO activity_logs (id, category, date, title, minutes, weight, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const sampleHistory = [
    [-24, 'learning', '英语播客精听 30 分钟', 30, 1],
    [-22, 'fitness', '薄肌训练：推类塑形', 40, 2],
    [-21, 'work', '推进 AI Agent 工作流原型', 60, 2],
    [-19, 'learning', '日语 N2 语法与口语跟读', 35, 1],
    [-18, 'media', '整理口播选题与开场钩子', 25, 1],
    [-16, 'fitness', '薄肌训练：拉类倒三角', 45, 2],
    [-14, 'work', '学习 RAG 混合检索与重排', 50, 2],
    [-12, 'learning', '汉语精读与表达提炼', 30, 1],
    [-10, 'fitness', '薄肌训练：下肢与核心', 40, 2],
    [-9, 'media', '剪辑并发布 AI 效率口播', 60, 2],
    [-7, 'work', '本地模型推理与 Prompt 评测', 55, 2],
    [-5, 'learning', '英语口语影子跟读 30 分钟', 30, 1],
    [-4, 'fitness', '薄肌训练：上肢线条超级组', 40, 2],
    [-3, 'work', '推进个人工作台 AI 集成规划', 45, 2],
    [-2, 'learning', '日语高频表达复盘 25 分钟', 25, 1],
    [-2, 'fitness', '薄肌训练：燃脂 HIIT + 核心', 35, 2],
    [-1, 'media', '打磨口播脚本与分镜提纲', 30, 1],
    [-1, 'work', '完成 RAG 知识库检索模块调试', 60, 2],
    [0, 'learning', '英语核心表达积累 30 分钟', 30, 1],
    [0, 'work', '推进个人 AI 工作流项目', 50, 2],
  ];
  for (const [offset, cat, title, mins, weight] of sampleHistory) {
    insertActivity.run(crypto.randomUUID(), cat, todayOffset(offset), title, mins, weight, now + offset * 86400000);
  }

  // Learning vocab (EN / JA / ZH)
  const insertVocab = db.prepare(
    `INSERT INTO learning_vocab (id, language, term, reading, meaning, example, mastered, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertVocab.run(crypto.randomUUID(), 'en', 'compound effect', '/ˈkɒmpaʊnd ɪˈfekt/', '复利效应', 'Daily 30-minute practice creates a huge compound effect.', 0, now);
  insertVocab.run(crypto.randomUUID(), 'en', 'iterate rapidly', '/ˈɪtəreɪt ˈræpɪdli/', '快速迭代', 'We build prototypes to iterate rapidly on AI workflows.', 0, now - 1000);
  insertVocab.run(crypto.randomUUID(), 'en', 'cut through the noise', '', '去伪存真 / 抓住核心', 'Good design helps you cut through the noise.', 1, now - 2000);

  insertVocab.run(crypto.randomUUID(), 'ja', '継続は力なり', 'けいぞくはちからなり', '坚持就是力量', '毎日の積み重ねが大切、継続は力なり。', 0, now);
  insertVocab.run(crypto.randomUUID(), 'ja', '落とし込む', 'おとしこむ', '落地 / 转化为具体行动', 'アイデアを具体的なタスクに落とし込む。', 0, now - 1000);
  insertVocab.run(crypto.randomUUID(), 'ja', '手応え', 'てごたえ', '扎实的手感 / 明显的进展反馈', '今回のトレーニングはかなり手応えがあった。', 1, now - 2000);

  insertVocab.run(crypto.randomUUID(), 'zh', '删繁就简', 'shān fán jiù jiǎn', '去掉繁杂部分，趋于简明扼要', '个人口播表达贵在删繁就简，前三秒直击痛点。', 0, now);
  insertVocab.run(crypto.randomUUID(), 'zh', '知行合一', 'zhī xíng hé yī', '认知与实践高度统一', '学习 AI 既要读懂原理，更要写项目做到知行合一。', 0, now - 1000);
  insertVocab.run(crypto.randomUUID(), 'zh', '久久为功', 'jiǔ jiǔ wéi gōng', '持之以恒、长期积累方见成效', '语言学习与薄肌塑形都是久久为功的事。', 1, now - 2000);

  // Learning goals
  const insertGoal = db.prepare(
    `INSERT INTO learning_goals (id, language, skill, title, done, created_at) VALUES (?, ?, ?, ?, ?, ?)`
  );
  insertGoal.run(crypto.randomUUID(), 'en', 'listening', '精听 1 期英文科技播客并整理 5 个地道表达', 0, now);
  insertGoal.run(crypto.randomUUID(), 'en', 'speaking', '用英语口述 3 分钟今日 AI 项目进展', 0, now - 1000);
  insertGoal.run(crypto.randomUUID(), 'ja', 'listening', '跟读 15 分钟日语日常对话（Shadowing）', 0, now);
  insertGoal.run(crypto.randomUUID(), 'ja', 'reading', '精读 1 篇日语技术/效率专栏短文', 0, now - 1000);
  insertGoal.run(crypto.randomUUID(), 'zh', 'speaking', '整理 1 套口播金句结构（痛点→反常识→行动建议）', 0, now);
  insertGoal.run(crypto.randomUUID(), 'zh', 'writing', '完成 1 篇 800 字深度复盘或专栏短文', 0, now - 1000);

  // Media talking-head topics
  const insertMedia = db.prepare(
    `INSERT INTO media_topics (id, category, title, status, hook, outline, edit_checklist_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const stdEditList = [
    { label: '粗剪去除口癖与空白气口', done: false },
    { label: '添加字幕与关键词高亮动效', done: false },
    { label: '补充录屏 / B-roll 画面与轻配乐', done: false },
    { label: '设计高点击率封面与标题', done: false },
  ];
  insertMedia.run(
    crypto.randomUUID(), 'AI与效率', '普通人如何用 AI 打造自己的个人效率工作台？', 'editing',
    '别再把待办、笔记和灵感散落在 6 个软件里了，我用一天搭出了一个完全私有的个人工作台。',
    '1. 痛点：工具太多反而更焦虑\n2. 演示：总览热力图 + 4 大生活工作分类\n3. 实操：如何用 AI 辅助从 0 到 1 定制工具\n4. 结尾引导：你最想定制哪个模块？',
    JSON.stringify([
      { label: '粗剪去除口癖与空白气口', done: true },
      { label: '添加字幕与关键词高亮动效', done: true },
      { label: '补充录屏 / B-roll 画面与轻配乐', done: false },
      { label: '设计高点击率封面与标题', done: false },
    ]),
    now - 86400000, now
  );
  insertMedia.run(
    crypto.randomUUID(), 'AI与效率', '我用 AI Agent 重构日常工作流的 3 个真实场景', 'script',
    '很多人学 AI 只停留在聊天问答，今天分享 3 个真正帮我每天省下 2 小时的工作流。',
    '1. 场景一：信息抓取与自动归档\n2. 场景二：口播选题与大纲辅助\n3. 场景三：代码与个人项目加速',
    JSON.stringify(stdEditList), now - 72000000, now - 3600000
  );
  insertMedia.run(
    crypto.randomUUID(), '语言与成长', '上班族如何同时保持英语和日语学习不放弃？', 'idea',
    '背单词 APP 打卡 100 天还是张不开嘴？关键不是意志力，而是把语言放进每天的真实场景里。',
    '1. 为什么传统背单词容易半途而废\n2. 我的 30 分钟最小闭环：听 + 表达本 + 复述\n3. 用热力图可视化带来正反馈',
    JSON.stringify(stdEditList), now - 50000000, now - 5000000
  );
  insertMedia.run(
    crypto.randomUUID(), '薄肌自律', '不追求大块头：居家 + 健身房的「薄肌」每周 5 练指南', 'recording',
    '穿衣显瘦、脱衣有清晰线条的薄肌身材，其实不需要每天泡健身房 2 小时。',
    '1. 薄肌核心审美：宽肩、倒三角、清晰核心\n2. 借鉴 Jeff Cavaliere 与 Jeremy Ethier 的科学原则\n3. 公开我的每周 5 练分化表与体脂控制心得',
    JSON.stringify(stdEditList), now - 40000000, now - 2000000
  );
  insertMedia.run(
    crypto.randomUUID(), '薄肌自律', '体脂从 18% 降到 12%：我踩过的 3 个减脂坑', 'idea',
    '疯狂跑步、晚上不吃主食，结果体重掉了人却越来越松？这 3 个坑我替你踩完了。',
    '1. 坑一：只做有氧不做力量\n2. 坑二：蛋白质摄入严重不足\n3. 坑三：忽略睡眠与可持续热量缺口',
    JSON.stringify(stdEditList), now - 30000000, now - 1000000
  );

  // Work: AI Projects & AI Learning Roadmap
  const insertAiProj = db.prepare(
    `INSERT INTO ai_projects (id, name, stage, progress, stack_json, next_action, repo_url, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAiProj.run(
    crypto.randomUUID(), '个人全栈工作台 + AI 助手集成', 'building', 72,
    JSON.stringify(['Node.js', 'SQLite', 'PWA', 'LLM API']),
    '完成四大分类热力图汇总与口播脚本自动生成接口', '', now - 86400000 * 5, now
  );
  insertAiProj.run(
    crypto.randomUUID(), '本地 Markdown 知识库 RAG 检索引擎', 'prototype', 40,
    JSON.stringify(['Python', 'Embedding', 'Hybrid Search', 'SQLite']),
    '测试分块策略与 Rerank 对中文长笔记的召回率提升', '', now - 86400000 * 10, now - 3600000
  );
  insertAiProj.run(
    crypto.randomUUID(), '口播文案与分镜自动化工作流 Agent', 'planning', 20,
    JSON.stringify(['Agent', 'Prompt', 'Structured Output']),
    '梳理个人口播风格 Prompt 模板与钩子库', '', now - 86400000 * 3, now - 7200000
  );

  const insertAiLearn = db.prepare(
    `INSERT INTO ai_learning_items (id, topic, category, status, resource_url, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );
  insertAiLearn.run(crypto.randomUUID(), 'Multi-Agent 工具调用与记忆架构设计', 'Agent', 'learning', '', '重点研究短期上下文压缩与长期偏好记忆分离', now, now);
  insertAiLearn.run(crypto.randomUUID(), 'Hybrid RAG（BM25 + 向量检索 + Rerank）', 'RAG', 'learning', '', '对比中文分词场景下的检索准确率', now - 1000, now - 1000);
  insertAiLearn.run(crypto.randomUUID(), '结构化输出与评测集（Evals）构建方法', '工程实践', 'todo', '', '为个人 AI 工作流建立自动化回归评测用例', now - 2000, now - 2000);
  insertAiLearn.run(crypto.randomUUID(), 'Context Engineering 与 System Prompt 调优', 'Prompt', 'mastered', '', '已总结清晰角色约束、示例注入与防幻觉清单', now - 3000, now - 3000);

  // Fitness historical check-in
  db.prepare(
    `INSERT INTO fitness_checkins (id, date, mode, weekday, completed_exercises_json, duration_minutes, notes, updated_at)
     VALUES (?, ?, 'home', 1, ?, 40, '状态很好，侧平举泵感明显', ?)`
  ).run(crypto.randomUUID(), todayOffset(-2), JSON.stringify(['h1_1', 'h1_2', 'h1_3', 'h1_4', 'h1_5']), now - 172800000);
}

export function seedIfEmpty(db) {
  if (isDatabaseEmpty(db)) {
    seedDemoData(db);
    return true;
  }
  return false;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { initDatabase } from '../src/db/database.mjs';
import { extractWikiLinks, getBacklinks, syncNoteLinks } from '../src/lib/wiki-links.mjs';
import { computeHabitStats } from '../src/lib/streaks.mjs';
import { createAuthHelper } from '../src/lib/auth.mjs';
import { buildZip } from '../src/lib/zip.mjs';

test('extractWikiLinks parses unique [[Title]] and [[Title|Alias]] references', () => {
  const md = '参考 [[架构设计]] 和 [[周复盘|本周复盘]]，再次提及 [[架构设计]]。';
  const links = extractWikiLinks(md);
  assert.deepEqual(links, ['架构设计', '周复盘']);
});

test('syncNoteLinks and getBacklinks maintain bidirectional references', () => {
  const db = initDatabase(':memory:');
  const now = Date.now();
  db.prepare(
    `INSERT INTO notes (id, folder_id, title, content, tags_json, is_pinned, created_at, updated_at) VALUES (?, NULL, ?, ?, '[]', 0, ?, ?)`
  ).run('n1', '目标笔记', '正文内容', now, now);
  db.prepare(
    `INSERT INTO notes (id, folder_id, title, content, tags_json, is_pinned, created_at, updated_at) VALUES (?, NULL, ?, ?, '[]', 0, ?, ?)`
  ).run('n2', '引用来源', '这里引用了 [[目标笔记]] 的核心结论。', now, now);

  const linked = syncNoteLinks(db, 'n2', '这里引用了 [[目标笔记]] 的核心结论。');
  assert.deepEqual(linked, ['n1']);

  const backlinks = getBacklinks(db, 'n1', '目标笔记');
  assert.equal(backlinks.length, 1);
  assert.equal(backlinks[0].id, 'n2');
  assert.match(backlinks[0].snippet, /\[\[目标笔记\]\]/);

  db.close();
});

test('computeHabitStats computes current streak, best streak, and 30-day window', () => {
  const stats = computeHabitStats(
    ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-25', '2026-11-26'],
    '2026-11-26'
  );
  assert.equal(stats.completedToday, true);
  assert.equal(stats.currentStreak, 2);
  assert.equal(stats.bestStreak, 4);
  assert.equal(stats.last30Days.length, 30);
  assert.equal(stats.last30Days[29].date, '2026-11-26');
  assert.equal(stats.last30Days[29].completed, true);
});

test('createAuthHelper handles disabled and enabled APP_PASSWORD modes', () => {
  const disabled = createAuthHelper({ password: '' });
  assert.equal(disabled.isEnabled(), false);
  assert.equal(disabled.verifyPassword('anything'), true);

  const enabled = createAuthHelper({ password: 'my-secret-password' });
  assert.equal(enabled.isEnabled(), true);
  assert.equal(enabled.verifyPassword('wrong'), false);
  assert.equal(enabled.verifyPassword('my-secret-password'), true);

  const token = enabled.signToken(1000);
  assert.equal(enabled.verifyToken(token, 2000), true);
  assert.equal(enabled.verifyToken(`${token}tampered`, 2000), false);
  assert.equal(enabled.verifyToken(token, 1000 + 1000 * 60 * 60 * 24 * 30), false);
});

test('buildZip creates a valid ZIP archive with PK headers and UTF-8 filenames', () => {
  const buf = buildZip([
    { name: 'notes/工作指南.md', content: '# 你好，世界\n' },
    { name: 'tasks.md', content: '- [x] 完成测试\n' },
  ]);
  // ZIP local file header magic: PK\x03\x04
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  // EOCD magic at end: PK\x05\x06
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  assert.equal(buf.includes(Buffer.from('notes/工作指南.md', 'utf8')), true);
});

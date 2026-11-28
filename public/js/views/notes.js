import { api } from '../api.js';
import { icon } from '../icons.js';
import { renderMarkdown } from '../markdown.js';
import { escapeHtml, formatRelativeTime, showToast } from '../state.js';

let activeFolderId = ''; // '' = all
let activeNoteId = null;
let editorMode = 'split'; // split | edit | preview
let searchQuery = '';

export async function renderNotesView(container, navigate, params = {}) {
  container.className = 'view-container full-bleed';
  if (params.noteId) activeNoteId = params.noteId;

  const qs = new URLSearchParams();
  if (activeFolderId) qs.set('folderId', activeFolderId);
  if (searchQuery.trim()) qs.set('q', searchQuery.trim());

  const [{ folders }, { notes }, { notes: allNotes }] = await Promise.all([
    api('/api/folders'),
    api(`/api/notes${qs.toString() ? '?' + qs.toString() : ''}`),
    api('/api/notes'),
  ]);

  if (!activeNoteId || !notes.some((n) => n.id === activeNoteId)) {
    activeNoteId = notes[0]?.id || null;
  }

  let activeNote = null;
  let backlinks = [];
  if (activeNoteId) {
    try {
      const detail = await api(`/api/notes/${activeNoteId}`);
      activeNote = detail.note;
      backlinks = detail.backlinks || [];
    } catch {
      activeNote = null;
    }
  }

  container.innerHTML = `
    <div class="notes-layout">
      <aside class="notes-sidebar">
        <div class="notes-sidebar-top">
          <div style="display:flex;gap:6px;">
            <input id="notes-search" class="input" style="padding:6px 9px;font-size:13px;" value="${escapeHtml(searchQuery)}" placeholder="搜索笔记或标签..." />
            <button type="button" class="btn btn-primary btn-sm" id="btn-new-note" title="新建笔记">${icon('plus', 'icon icon-sm')}</button>
          </div>
        </div>

        <div class="notes-folders">
          <div style="display:flex;align-items:center;justify-content:space-between;padding:2px 6px 6px;">
            <span style="font-size:11px;font-weight:600;color:var(--text-muted);text-transform:uppercase;">文件夹</span>
            <button type="button" class="btn btn-ghost btn-sm" style="padding:2px 6px;font-size:11.5px;" id="btn-new-folder">+ 新建</button>
          </div>
          <button type="button" class="folder-item ${activeFolderId === '' ? 'active' : ''}" data-folder="">
            <span>${icon('notes', 'icon icon-sm')} 全部笔记</span>
            <span style="font-size:11px;opacity:0.7;">${allNotes.length}</span>
          </button>
          ${folders
            .map(
              (f) => `
            <button type="button" class="folder-item ${activeFolderId === f.id ? 'active' : ''}" data-folder="${f.id}">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${icon('folder', 'icon icon-sm')} ${escapeHtml(f.name)}</span>
              <span style="font-size:11px;opacity:0.7;">${f.note_count}</span>
            </button>`
            )
            .join('')}
        </div>

        <div class="notes-list">
          ${
            notes.length
              ? notes
                  .map(
                    (n) => `
                <div class="note-list-item ${n.id === activeNoteId ? 'active' : ''}" data-note-id="${n.id}">
                  <div class="note-list-title">
                    ${n.is_pinned ? icon('pin', 'icon icon-sm') : ''}
                    <span style="overflow:hidden;text-overflow:ellipsis;">${escapeHtml(n.title)}</span>
                  </div>
                  <div class="note-list-meta">
                    <span>${formatRelativeTime(n.updated_at)}</span>
                    <span>${n.tags.slice(0, 2).map((t) => `#${escapeHtml(t)}`).join(' ')}</span>
                  </div>
                </div>`
                  )
                  .join('')
              : '<div class="empty-state">暂无笔记</div>'
          }
        </div>
      </aside>

      <section class="notes-editor-shell">
        ${
          activeNote
            ? `
          <div class="notes-editor-header">
            <input id="note-title" class="note-title-input" value="${escapeHtml(activeNote.title)}" placeholder="笔记标题..." />
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <span id="note-save-status" style="font-size:12px;color:var(--text-muted);">已保存</span>
              <select id="note-folder-sel" class="select" style="width:auto;padding:4px 8px;font-size:12.5px;">
                <option value="">无文件夹</option>
                ${folders
                  .map(
                    (f) => `<option value="${f.id}" ${activeNote.folder_id === f.id ? 'selected' : ''}>${escapeHtml(f.name)}</option>`
                  )
                  .join('')}
              </select>
              <button type="button" class="btn-icon" id="note-pin-btn" title="${activeNote.is_pinned ? '取消置顶' : '置顶笔记'}" style="${activeNote.is_pinned ? 'color:var(--accent-text);background:var(--accent-soft);' : ''}">
                ${icon('pin', 'icon icon-sm')}
              </button>
              <button type="button" class="btn-icon" id="note-del-btn" title="删除笔记">${icon('trash', 'icon icon-sm')}</button>
            </div>
          </div>

          <div class="notes-toolbar">
            <div class="md-tool-group">
              <button type="button" class="md-tool-btn" data-md="h2" title="二级标题">H2</button>
              <button type="button" class="md-tool-btn" data-md="bold" title="加粗">B</button>
              <button type="button" class="md-tool-btn" data-md="italic" title="斜体">I</button>
              <button type="button" class="md-tool-btn" data-md="code" title="代码块">&lt;/&gt;</button>
              <button type="button" class="md-tool-btn" data-md="quote" title="引用">“ ”</button>
              <button type="button" class="md-tool-btn" data-md="todo" title="待办清单">[ ]</button>
              <button type="button" class="md-tool-btn" data-md="wikilink" title="插入双向链接">[[链接]]</button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;">
              <input id="note-tags-input" class="input" style="width:160px;padding:3px 8px;font-size:12px;" value="${escapeHtml(activeNote.tags.join(', '))}" placeholder="标签（逗号分隔）" />
              <div class="segmented">
                <button type="button" class="${editorMode === 'edit' ? 'active' : ''}" data-ed-mode="edit">编辑</button>
                <button type="button" class="${editorMode === 'split' ? 'active' : ''}" data-ed-mode="split">双栏</button>
                <button type="button" class="${editorMode === 'preview' ? 'active' : ''}" data-ed-mode="preview">阅读</button>
              </div>
            </div>
          </div>

          <div class="notes-panes mode-${editorMode}">
            ${
              editorMode !== 'preview'
                ? `
              <div class="note-textarea-wrap">
                <textarea id="note-content" class="note-textarea" placeholder="使用 Markdown 写作，输入 [[ 自动补全双向链接...">${escapeHtml(activeNote.content)}</textarea>
                <div id="wiki-suggest" class="wiki-suggest" style="display:none;"></div>
              </div>`
                : ''
            }
            ${
              editorMode !== 'edit'
                ? `<article id="note-preview" class="note-preview markdown-body">${renderMarkdown(activeNote.content)}</article>`
                : ''
            }
          </div>

          <div class="backlinks-panel">
            <div class="backlinks-title">${icon('link', 'icon icon-sm')} 反向链接 (${backlinks.length})</div>
            ${
              backlinks.length
                ? backlinks
                    .map(
                      (b) => `
                  <div class="backlink-item" data-jump-note="${b.id}">
                    <span class="backlink-name">${escapeHtml(b.title)}</span>
                    <span class="backlink-snippet">${escapeHtml(b.snippet)}</span>
                  </div>`
                    )
                    .join('')
                : '<div style="font-size:12px;color:var(--text-muted);">暂无其他笔记链接到此篇，在其他笔记中输入 <code>[[' + escapeHtml(activeNote.title) + ']]</code> 即可建立双向链接。</div>'
            }
          </div>
        `
            : `
          <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;color:var(--text-muted);">
            <div>选择一篇笔记，或创建一篇新的 Markdown 知识笔记</div>
            <button type="button" class="btn btn-primary" id="empty-new-note">${icon('plus', 'icon icon-sm')} 新建笔记</button>
          </div>`
        }
      </section>
    </div>
  `;

  // Sidebar interactions
  const searchInput = container.querySelector('#notes-search');
  let searchTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      searchQuery = searchInput.value;
      renderNotesView(container, navigate);
    }, 180);
  });

  const createNewNote = async () => {
    const res = await api('/api/notes', {
      method: 'POST',
      body: { title: '未命名笔记', content: '', folder_id: activeFolderId || null },
    });
    activeNoteId = res.note.id;
    renderNotesView(container, navigate);
  };

  container.querySelector('#btn-new-note').addEventListener('click', createNewNote);
  container.querySelector('#empty-new-note')?.addEventListener('click', createNewNote);

  container.querySelector('#btn-new-folder').addEventListener('click', async () => {
    const name = window.prompt('输入新文件夹名称：');
    if (!name || !name.trim()) return;
    await api('/api/folders', { method: 'POST', body: { name: name.trim() } });
    showToast('文件夹已创建');
    renderNotesView(container, navigate);
  });

  container.querySelectorAll('[data-folder]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeFolderId = btn.dataset.folder;
      renderNotesView(container, navigate);
    });
  });

  container.querySelectorAll('[data-note-id]').forEach((el) => {
    el.addEventListener('click', () => {
      activeNoteId = el.dataset.noteId;
      renderNotesView(container, navigate);
    });
  });

  if (!activeNote) return;

  // Editor interactions
  const titleEl = container.querySelector('#note-title');
  const folderSel = container.querySelector('#note-folder-sel');
  const tagsInput = container.querySelector('#note-tags-input');
  const contentEl = container.querySelector('#note-content');
  const previewEl = container.querySelector('#note-preview');
  const statusEl = container.querySelector('#note-save-status');
  const suggestEl = container.querySelector('#wiki-suggest');

  let saveTimer = null;
  let draftContent = activeNote.content;

  async function saveNow() {
    statusEl.textContent = '保存中...';
    const tags = tagsInput.value
      .split(/[,，]/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const res = await api(`/api/notes/${activeNote.id}`, {
        method: 'PATCH',
        body: {
          title: titleEl.value.trim() || '无标题笔记',
          content: contentEl ? contentEl.value : draftContent,
          folder_id: folderSel.value || null,
          tags,
        },
      });
      activeNote = res.note;
      statusEl.textContent = '已保存';
      // Update title in left list smoothly
      const listItemTitle = container.querySelector(`.note-list-item[data-note-id="${activeNote.id}"] .note-list-title span`);
      if (listItemTitle) listItemTitle.textContent = activeNote.title;
    } catch {
      statusEl.textContent = '保存失败';
    }
  }

  function scheduleSave() {
    statusEl.textContent = '未保存...';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 500);
  }

  titleEl.addEventListener('input', scheduleSave);
  tagsInput.addEventListener('input', scheduleSave);
  folderSel.addEventListener('change', saveNow);

  container.querySelector('#note-pin-btn').addEventListener('click', async () => {
    await api(`/api/notes/${activeNote.id}`, { method: 'PATCH', body: { is_pinned: !activeNote.is_pinned } });
    renderNotesView(container, navigate);
  });

  container.querySelector('#note-del-btn').addEventListener('click', async () => {
    if (!window.confirm(`确定删除笔记「${activeNote.title}」吗？`)) return;
    await api(`/api/notes/${activeNote.id}`, { method: 'DELETE' });
    activeNoteId = null;
    showToast('笔记已删除');
    renderNotesView(container, navigate);
  });

  container.querySelectorAll('[data-ed-mode]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (saveTimer) {
        clearTimeout(saveTimer);
        await saveNow();
      }
      editorMode = btn.dataset.edMode;
      renderNotesView(container, navigate);
    });
  });

  // Backlinks jump
  container.querySelectorAll('[data-jump-note]').forEach((el) => {
    el.addEventListener('click', () => {
      activeNoteId = el.dataset.jumpNote;
      renderNotesView(container, navigate);
    });
  });

  // Clickable [[WikiLink]] in preview
  function bindPreviewWikiLinks() {
    if (!previewEl) return;
    previewEl.querySelectorAll('[data-wiki-target]').forEach((pill) => {
      pill.addEventListener('click', async () => {
        const targetTitle = pill.dataset.wikiTarget;
        const found = allNotes.find((n) => n.title.trim().toLowerCase() === targetTitle.trim().toLowerCase());
        if (found) {
          activeNoteId = found.id;
          renderNotesView(container, navigate);
        } else {
          if (window.confirm(`笔记「${targetTitle}」尚不存在，是否立即创建？`)) {
            const res = await api('/api/notes', {
              method: 'POST',
              body: { title: targetTitle, content: `# ${targetTitle}\n\n` },
            });
            activeNoteId = res.note.id;
            renderNotesView(container, navigate);
          }
        }
      });
    });
  }
  bindPreviewWikiLinks();

  // Markdown Toolbar + [[ Auto-complete
  if (contentEl) {
    contentEl.addEventListener('input', () => {
      draftContent = contentEl.value;
      if (previewEl) {
        previewEl.innerHTML = renderMarkdown(draftContent);
        bindPreviewWikiLinks();
      }
      scheduleSave();
      updateWikiSuggest();
    });

    function updateWikiSuggest() {
      const pos = contentEl.selectionStart;
      const before = contentEl.value.slice(0, pos);
      const match = before.match(/\[\[([^[\]\n]*)$/);
      if (!match) {
        suggestEl.style.display = 'none';
        return;
      }
      const query = match[1].toLowerCase();
      const candidates = allNotes
        .filter((n) => n.id !== activeNote.id && n.title.toLowerCase().includes(query))
        .slice(0, 8);

      if (!candidates.length) {
        suggestEl.style.display = 'none';
        return;
      }

      suggestEl.style.display = 'block';
      suggestEl.innerHTML = `
        <div class="wiki-suggest-header">双向链接补全（点击插入）</div>
        ${candidates
          .map(
            (n) => `<button type="button" class="wiki-suggest-item" data-insert-title="${escapeHtml(n.title)}">${escapeHtml(n.title)}</button>`
          )
          .join('')}
      `;

      suggestEl.querySelectorAll('[data-insert-title]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const title = btn.dataset.insertTitle;
          const startIdx = before.lastIndexOf('[[');
          const after = contentEl.value.slice(pos);
          const inserted = `[[${title}]]`;
          contentEl.value = contentEl.value.slice(0, startIdx) + inserted + after;
          const nextCursor = startIdx + inserted.length;
          contentEl.focus();
          contentEl.setSelectionRange(nextCursor, nextCursor);
          suggestEl.style.display = 'none';
          contentEl.dispatchEvent(new Event('input'));
        });
      });
    }

    // Toolbar insert actions
    container.querySelectorAll('[data-md]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.md;
        const start = contentEl.selectionStart;
        const end = contentEl.selectionEnd;
        const sel = contentEl.value.slice(start, end) || '文本';
        let replacement = sel;
        if (type === 'h2') replacement = `\n## ${sel}\n`;
        if (type === 'bold') replacement = `**${sel}**`;
        if (type === 'italic') replacement = `*${sel}*`;
        if (type === 'code') replacement = `\n\`\`\`\n${sel}\n\`\`\`\n`;
        if (type === 'quote') replacement = `\n> ${sel}\n`;
        if (type === 'todo') replacement = `\n- [ ] ${sel}`;
        if (type === 'wikilink') replacement = `[[`;

        contentEl.value = contentEl.value.slice(0, start) + replacement + contentEl.value.slice(end);
        contentEl.focus();
        const cursor = start + replacement.length;
        contentEl.setSelectionRange(cursor, cursor);
        contentEl.dispatchEvent(new Event('input'));
      });
    });
  }
}

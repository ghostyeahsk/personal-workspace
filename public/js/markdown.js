import { escapeHtml } from './state.js';

/**
 * Safe, zero-dependency Markdown renderer supporting GFM tables, checklists,
 * fenced code blocks, blockquotes, headings, links, and [[WikiLinks]].
 */
export function renderMarkdown(source = '') {
  if (!source || !source.trim()) {
    return '<p class="empty-state" style="text-align:left;padding:0;">开始输入 Markdown 内容，输入 <code>[[</code> 可自动补全双向链接...</p>';
  }

  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const out = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fenceMatch = line.match(/^```(\w*)\s*$/);
    if (fenceMatch) {
      const lang = escapeHtml(fenceMatch[1] || '');
      const codeLines = [];
      i += 1;
      while (i < lines.length && !lines[i].match(/^```\s*$/)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      out.push(`<pre><code class="lang-${lang}">${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      out.push('<hr />');
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      out.push(`<h${level}>${renderInline(headingMatch[2].trim())}</h${level}>`);
      i += 1;
      continue;
    }

    // Blockquote
    if (line.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        quoteLines.push(lines[i].replace(/^>\s?/, ''));
        i += 1;
      }
      out.push(`<blockquote>${quoteLines.map((l) => renderInline(l)).join('<br />')}</blockquote>`);
      continue;
    }

    // GFM Table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1])) {
      const parseRow = (row) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        bodyRows.push(parseRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${bodyRows
        .map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      out.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Unordered list / Task checklist
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*[-*+]\s+/, '');
        const checkMatch = raw.match(/^\[([ xX])\]\s+(.*)$/);
        if (checkMatch) {
          const checked = checkMatch[1].toLowerCase() === 'x';
          items.push(
            `<li style="list-style:none;margin-left:-1.2em;"><input type="checkbox" disabled ${checked ? 'checked' : ''} style="margin-right:6px;vertical-align:middle;" />${renderInline(checkMatch[2])}</li>`
          );
        } else {
          items.push(`<li>${renderInline(raw)}</li>`);
        }
        i += 1;
      }
      out.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const raw = lines[i].replace(/^\s*\d+\.\s+/, '');
        items.push(`<li>${renderInline(raw)}</li>`);
        i += 1;
      }
      out.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].match(/^(#{1,4}\s|```|>|\s*[-*+]\s+|\s*\d+\.\s+|(-{3,}|\*{3,})\s*$)/)
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    out.push(`<p>${paraLines.map((l) => renderInline(l)).join('<br />')}</p>`);
  }

  return out.join('\n');
}

function renderInline(text) {
  // Protect inline code spans first
  const codeSlots = [];
  let safe = escapeHtml(text).replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeSlots.length;
    codeSlots.push(`<code>${code}</code>`);
    return `\u0000CODE${idx}\u0000`;
  });

  // [[WikiLinks]]
  safe = safe.replace(/\[\[([^[\]|#]+?)(?:\|([^[\]]+))?\]\]/g, (_, target, alias) => {
    const cleanTarget = target.trim();
    const label = (alias || cleanTarget).trim();
    return `<span class="wiki-link-pill" data-wiki-target="${cleanTarget}" role="button" tabindex="0">${label}</span>`;
  });

  // External links [label](https://...)
  safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Bold, italic, strikethrough
  safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  safe = safe.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  safe = safe.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');

  // Restore inline code
  safe = safe.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSlots[Number(idx)]);
  return safe;
}

// Chat formatting is stored inside the message body, so the API keeps plain text and never stores HTML.
//
// A formatted body starts with RICH_MARKER (U+2063, invisible). Older bodies without it are shown verbatim.
// After the marker, each line is one block:
//   "# " title, "## " subtitle, "> " quoted line (its content is parsed as blocks), "- " bulleted item,
//   "N. " numbered item, an empty line for spacing, or a paragraph line.
// Inline, each style has one toggle character, and the same character in ordinary text is always escaped:
//   *bold*  _italic_  +underline+  ~strikethrough~  `code`  [label](https://…)
// "\n" (backslash, n) is a line break inside a list item, title, or quoted line, and a backslash before
// any ASCII punctuation keeps that character literal. Parsing is a single linear pass.

export const RICH_MARKER = '\u2063';
const PUNCTUATION = /[!-/:-@[-`{-~]/;
const MARK_BY_TOKEN = { '*': 'strong', '_': 'em', '+': 'u', '~': 's' };
const TOKEN_BY_MARK = { strong: '*', em: '_', u: '+', s: '~' };
const MAX_LINK_LABEL = 1000;

export const isRich = (body) => typeof body === 'string' && body.startsWith(RICH_MARKER);

export function safeHref(value) {
  const href = String(value || '').trim();
  if (/^(https?:\/\/[^\s]+|mailto:[^\s@]+@[^\s]+)$/i.test(href)) return href;
  return '';
}

function matchLink(text, start) {
  const limit = Math.min(text.length, start + MAX_LINK_LABEL);
  let k = start + 1;
  for (; k < limit; k += 1) {
    if (text[k] === '\\') { k += 1; continue; }
    if (text[k] === ']') break;
  }
  if (text[k] !== ']' || text[k + 1] !== '(' || k === start + 1) return null;
  const close = text.indexOf(')', k + 2);
  if (close < 0) return null;
  const href = safeHref(text.slice(k + 2, close));
  return href ? { label: text.slice(start + 1, k), href, end: close } : null;
}

export function parseInline(text) {
  const root = { children: [] };
  const stack = [root];
  let buffer = '';
  const top = () => stack[stack.length - 1];
  const flush = () => {
    if (buffer) top().children.push({ type: 'text', value: buffer });
    buffer = '';
  };
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '\\') {
      const next = text[i + 1];
      if (next === 'n') {
        flush();
        top().children.push({ type: 'break' });
        i += 1;
      } else if (next !== undefined && PUNCTUATION.test(next)) {
        buffer += next;
        i += 1;
      } else {
        buffer += char;
      }
      continue;
    }
    if (char === '`') {
      let value = '';
      let k = i + 1;
      for (; k < text.length && text[k] !== '`'; k += 1) {
        if (text[k] === '\\' && (text[k + 1] === '`' || text[k + 1] === '\\')) k += 1;
        value += text[k];
      }
      if (k < text.length) {
        flush();
        top().children.push({ type: 'code', value });
        i = k;
        continue;
      }
      buffer += char;
      continue;
    }
    if (char === '[') {
      const link = matchLink(text, i);
      if (link) {
        flush();
        top().children.push({ type: 'link', href: link.href, children: parseInline(link.label) });
        i = link.end;
        continue;
      }
      buffer += char;
      continue;
    }
    const mark = MARK_BY_TOKEN[char];
    if (!mark) {
      buffer += char;
      continue;
    }
    flush();
    const open = stack.findIndex((node, index) => index > 0 && node.type === mark);
    if (open > 0) {
      // Close the mark, then reopen any marks that were opened inside it.
      const reopen = stack.splice(open).slice(1).map((node) => node.type);
      for (const type of reopen) {
        const node = { type, children: [] };
        top().children.push(node);
        stack.push(node);
      }
    } else {
      const node = { type: mark, children: [] };
      top().children.push(node);
      stack.push(node);
    }
  }
  flush();
  return root.children;
}

const LINE_PATTERNS = [
  ['subtitle', /^## (.*)$/],
  ['title', /^# (.*)$/],
  ['quote', /^>(?: (.*))?$/],
  ['bullet', /^- (.*)$/],
  ['number', /^(\d{1,9})\. (.*)$/],
];

function classify(line) {
  for (const [type, pattern] of LINE_PATTERNS) {
    const match = line.match(pattern);
    if (match) return type === 'number' ? { type, start: Number(match[1]), text: match[2] } : { type, text: match[1] ?? '' };
  }
  return line.trim() ? { type: 'line', text: line } : { type: 'blank' };
}

function parseBlocks(lines, depth = 0) {
  const blocks = [];
  for (const line of lines) {
    const item = depth > 3 && line.startsWith('>') ? { type: 'line', text: line } : classify(line);
    const previous = blocks[blocks.length - 1];
    if (item.type === 'quote') {
      if (previous?.type === 'quote') previous.source.push(item.text);
      else blocks.push({ type: 'quote', source: [item.text] });
    } else if (['line', 'bullet', 'number'].includes(item.type)) {
      const group = { line: 'paragraph', bullet: 'bullets', number: 'numbers' }[item.type];
      if (previous?.type === group) previous.lines.push(parseInline(item.text));
      else blocks.push({ type: group, start: item.start, lines: [parseInline(item.text)] });
    } else if (item.type === 'blank') {
      blocks.push({ type: 'blank' });
    } else {
      blocks.push({ type: item.type, content: parseInline(item.text) });
    }
  }
  for (const block of blocks) {
    if (block.type === 'quote') block.blocks = parseBlocks(block.source, depth + 1);
  }
  while (blocks[0]?.type === 'blank') blocks.shift();
  while (blocks[blocks.length - 1]?.type === 'blank') blocks.pop();
  return blocks;
}

// Blocks for a formatted body, or null for an older plain-text body.
export function parseRich(body) {
  if (!isRich(body)) return null;
  return parseBlocks(body.slice(RICH_MARKER.length).replace(/\r\n?/g, '\n').split('\n'));
}

function inlineText(nodes) {
  return nodes.map((node) => {
    if (node.type === 'text' || node.type === 'code') return node.value;
    if (node.type === 'break') return ' ';
    return inlineText(node.children);
  }).join('');
}

function blocksText(blocks) {
  return blocks.map((block) => {
    if (block.blocks) return blocksText(block.blocks);
    if (block.lines) return block.lines.map(inlineText).join(' ');
    return block.content ? inlineText(block.content) : '';
  }).filter(Boolean).join(' ');
}

// Readable text without markup, for previews, quotes, and the conversation list.
// Server snippets may cut a link short, so an unfinished link keeps only its label.
export function plainText(body) {
  if (typeof body !== 'string') return '';
  if (!isRich(body)) return body.replace(/\s+/g, ' ').trim();
  const open = String.raw`(^|[^\\](?:\\\\)*)\[((?:\\.|[^\]\\])*)`;
  const repaired = body.replace(new RegExp(`${open}\\]\\([^)]*$`), '$1$2').replace(new RegExp(`${open}$`), '$1$2');
  return blocksText(parseRich(repaired)).replace(/\s+/g, ' ').trim();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

const HTML_TAG = { strong: 'b', em: 'i', u: 'u', s: 's' };

function inlineHtml(nodes) {
  return nodes.map((node) => {
    if (node.type === 'text') return escapeHtml(node.value);
    if (node.type === 'break') return '<br>';
    if (node.type === 'code') return `<code>${escapeHtml(node.value)}</code>`;
    if (node.type === 'link') return `<a href="${escapeHtml(node.href)}">${inlineHtml(node.children)}</a>`;
    const tag = HTML_TAG[node.type];
    return `<${tag}>${inlineHtml(node.children)}</${tag}>`;
  }).join('');
}

const lineHtml = (nodes) => `<div>${inlineHtml(nodes) || '<br>'}</div>`;

function blocksHtml(blocks) {
  return blocks.map((block) => {
    switch (block.type) {
      case 'title': return `<h3>${inlineHtml(block.content) || '<br>'}</h3>`;
      case 'subtitle': return `<h4>${inlineHtml(block.content) || '<br>'}</h4>`;
      case 'bullets': return `<ul>${block.lines.map((line) => `<li>${inlineHtml(line) || '<br>'}</li>`).join('')}</ul>`;
      case 'numbers': return `<ol${block.start > 1 ? ` start="${block.start}"` : ''}>${block.lines.map((line) => `<li>${inlineHtml(line) || '<br>'}</li>`).join('')}</ol>`;
      case 'quote': return `<blockquote>${blocksHtml(block.blocks) || '<div><br></div>'}</blockquote>`;
      case 'paragraph': return block.lines.map(lineHtml).join('');
      default: return '<div><br></div>';
    }
  }).join('');
}

// Editor HTML built only from escaped text and the tags above.
export function toEditorHtml(body) {
  const blocks = parseRich(body);
  if (blocks) return blocksHtml(blocks);
  return String(body || '').split(/\r\n?|\n/).map((line) => `<div>${escapeHtml(line) || '<br>'}</div>`).join('');
}

/* ---------- Editor DOM to markup ---------- */

const escapeText = (value) => value.replace(/[\\*_+~`[\]]/g, '\\$&');
const encodeHref = (href) => href.replace(/[()\s]/g, (char) => (char === '(' ? '%28' : char === ')' ? '%29' : '%20'));

function escapeLineStart(line) {
  if (/^\d{1,9}\. /.test(line)) return line.replace('.', '\\.');
  return /^(#|>|- )/.test(line) ? `\\${line}` : line;
}

function elementMarks(element) {
  const marks = new Set();
  const tag = element.tagName;
  if (tag === 'B' || tag === 'STRONG') marks.add('strong');
  if (tag === 'I' || tag === 'EM') marks.add('em');
  if (tag === 'U' || tag === 'INS') marks.add('u');
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') marks.add('s');
  const style = element.style;
  if (style) {
    if (style.fontWeight === 'bold' || Number(style.fontWeight) >= 600) marks.add('strong');
    if (style.fontStyle === 'italic') marks.add('em');
    const decoration = `${style.textDecoration} ${style.textDecorationLine}`;
    if (decoration.includes('underline')) marks.add('u');
    if (decoration.includes('line-through')) marks.add('s');
  }
  return marks;
}

// Explicitly normal weight or style inside a bold or italic run turns that mark off.
function clearedMarks(element) {
  const style = element.style;
  const cleared = new Set();
  if (!style) return cleared;
  if (style.fontWeight === 'normal' || (style.fontWeight && Number(style.fontWeight) < 600)) cleared.add('strong');
  if (style.fontStyle === 'normal') cleared.add('em');
  return cleared;
}

// Toggles stay on one line, so a mark that spans a line break is closed and reopened.
function wrapMark(token, inner) {
  return inner.split('\n').map((segment) => (segment.trim() ? `${token}${segment}${token}` : segment)).join('\n');
}

function serializeInline(node, active = new Set()) {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeText(node.nodeValue.replace(/\u00a0/g, ' ').replace(/\u200b/g, '').replace(/[\r\n]+/g, ' '));
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return '';
  const tag = node.tagName;
  if (tag === 'BR') return '\n';
  if (tag === 'CODE') {
    const code = node.textContent.replace(/\u200b/g, '').replace(/\u00a0/g, ' ').replace(/[\r\n]+/g, ' ');
    return code.trim() ? `\`${code.replace(/[\\`]/g, '\\$&')}\`` : '';
  }
  const cleared = [...clearedMarks(node)].filter((mark) => active.has(mark));
  const marks = [...elementMarks(node)].filter((mark) => !active.has(mark));
  const nextActive = new Set([...active, ...marks].filter((mark) => !cleared.includes(mark)));
  let inner = [...node.childNodes].map((child) => serializeInline(child, nextActive)).join('');
  if (tag === 'A') {
    const href = safeHref(node.getAttribute('href'));
    if (href && inner.trim()) inner = `[${inner.replace(/\n/g, '\\n')}](${encodeHref(href)})`;
  }
  // Toggling an active mark off and back on around this element leaves its content unmarked.
  for (const mark of cleared) inner = wrapMark(TOKEN_BY_MARK[mark], inner);
  for (const mark of marks.reverse()) inner = wrapMark(TOKEN_BY_MARK[mark], inner);
  return inner;
}

const BLOCK_TAGS = new Set(['DIV', 'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'PRE', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER']);
const isBlock = (node) => node.nodeType === Node.ELEMENT_NODE && BLOCK_TAGS.has(node.tagName);
// Line breaks inside a single-line block become the "\n" token.
const oneLine = (text) => text.replace(/^\n+|\n+$/g, '').replace(/\n/g, '\\n').replace(/\s+$/, '');

function serializeBlocks(container, lines) {
  let inline = [];
  const flush = (force = false) => {
    if (!inline.length && !force) return;
    const text = inline.map((node) => serializeInline(node)).join('').replace(/\n$/, '');
    for (const line of text.split('\n')) lines.push(escapeLineStart(line.replace(/\s+$/, '')));
    inline = [];
  };
  for (const child of container.childNodes) {
    if (!isBlock(child)) {
      inline.push(child);
      if (child.nodeName === 'BR') flush(true);
      continue;
    }
    flush();
    const tag = child.tagName;
    if (/^H[1-6]$/.test(tag) && [...child.childNodes].some(isBlock)) {
      serializeBlocks(child, lines);
    } else if (/^H[1-6]$/.test(tag)) {
      const text = oneLine(serializeInline(child));
      if (text.trim()) lines.push(`${tag <= 'H3' ? '# ' : '## '}${text}`);
    } else if (tag === 'BLOCKQUOTE') {
      const inner = [];
      serializeBlocks(child, inner);
      while (inner.length && !inner[inner.length - 1].trim()) inner.pop();
      for (const line of inner.length ? inner : ['']) lines.push(line ? `> ${line}` : '>');
    } else if (tag === 'UL' || tag === 'OL') {
      let number = Number(child.getAttribute('start')) || 1;
      for (const item of child.children) {
        if (item.tagName !== 'LI') continue;
        const nested = [...item.childNodes].filter((node) => node.tagName === 'UL' || node.tagName === 'OL');
        const text = oneLine([...item.childNodes].filter((node) => !nested.includes(node)).map((node) => serializeInline(node)).join(''));
        if (text.trim()) {
          lines.push(`${tag === 'UL' ? '- ' : `${number}. `}${text}`);
          number += 1;
        }
        for (const list of nested) serializeBlocks({ childNodes: [list] }, lines);
      }
    } else {
      const before = lines.length;
      serializeBlocks(child, lines);
      if (lines.length === before) lines.push('');
    }
  }
  flush();
}

// The editor's content as a formatted body, or an empty string when there is nothing to send.
export function serializeEditor(root) {
  const lines = [];
  serializeBlocks(root, lines);
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const markup = lines.join('\n').replace(/\n{3,}/g, '\n\n');
  return markup ? RICH_MARKER + markup : '';
}

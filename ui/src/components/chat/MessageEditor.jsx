import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import {
  Bold, Code, Heading1, Heading2, Italic, Link, List, ListOrdered, RemoveFormatting, Strikethrough, TextQuote, Underline, Unlink,
} from 'lucide-react';
import { safeHref, serializeEditor, toEditorHtml } from '../../lib/richText';
import { useLanguage } from '../../locales/language';

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const shortcut = (key) => `${isMac ? '⌘' : 'Ctrl+'}${key}`;

const INLINE = [
  { id: 'bold', label: 'Bold', icon: Bold, key: 'B' },
  { id: 'italic', label: 'Italic', icon: Italic, key: 'I' },
  { id: 'underline', label: 'Underline', icon: Underline, key: 'U' },
  { id: 'strikeThrough', label: 'Strikethrough', icon: Strikethrough },
];
const BLOCKS = [
  { id: 'h3', label: 'Title', icon: Heading1 },
  { id: 'h4', label: 'Subtitle', icon: Heading2 },
  { id: 'insertUnorderedList', label: 'Bulleted list', icon: List },
  { id: 'insertOrderedList', label: 'Numbered list', icon: ListOrdered },
  { id: 'blockquote', label: 'Quote', icon: TextQuote },
];

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function closestInEditor(node, root, selector) {
  const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
  const match = element?.closest?.(selector);
  return match && root.contains(match) ? match : null;
}

function command(name, value) {
  document.execCommand(name, false, value);
}

// One tab stop for the whole toolbar; arrow keys move between its buttons.
function ToolButton({ tool: { label, icon: Icon, key }, index, current, onCurrent, onClick, pressed, disabled }) {
  const { t } = useLanguage();
  return (
    <button type="button" disabled={disabled} aria-pressed={pressed === undefined ? undefined : Boolean(pressed)}
      aria-label={t(label)} title={key ? `${t(label)} (${shortcut(key)})` : t(label)}
      data-tool-index={index} tabIndex={index === current ? 0 : -1} onFocus={() => onCurrent(index)}
      onMouseDown={(event) => event.preventDefault()} onClick={onClick}
      className="rich-tool grid h-8 w-8 place-items-center rounded-md text-[#51465D] hover:bg-[#F3ECF8] disabled:opacity-40">
      <Icon size={16} aria-hidden="true" />
    </button>
  );
}

const CODE_TOOL = { id: 'code', label: 'Inline code', icon: Code };
const LINK_TOOL = { id: 'link', label: 'Link', icon: Link, key: 'K' };
const CLEAR_TOOL = { id: 'clear', label: 'Clear formatting', icon: RemoveFormatting };

// Moves a quote's lines out of the quote, keeping the caret where it was.
function unwrapQuote(quote) {
  const selection = document.getSelection();
  const { anchorNode, anchorOffset } = selection;
  const blocks = [];
  let loose = null;
  for (const node of [...quote.childNodes]) {
    if (node.nodeType === Node.ELEMENT_NODE && /^(DIV|P|H[1-6]|UL|OL|BLOCKQUOTE)$/.test(node.tagName)) {
      loose = null;
      blocks.push(node);
    } else {
      if (!loose) { loose = document.createElement('div'); blocks.push(loose); }
      loose.append(node);
    }
  }
  quote.replaceWith(...blocks);
  if (anchorNode?.isConnected) selection.collapse(anchorNode, anchorOffset);
}

// Moves one empty line out of the bottom of a quote, splitting the quote if lines follow it.
function liftLine(quote, line) {
  const rest = [];
  for (let node = line.nextSibling; node; node = node.nextSibling) rest.push(node);
  quote.after(line);
  if (rest.length) {
    const tail = document.createElement('blockquote');
    tail.append(...rest);
    line.after(tail);
  }
  if (!quote.textContent.trim() && !quote.querySelector('br + *')) quote.remove();
  if (!line.firstChild) line.append(document.createElement('br'));
  document.getSelection().collapse(line, 0);
}

// A formatting editor whose content is serialized to the escaped chat markup on every change.
export function MessageEditor({ ref, initialValue = '', disabled, placeholder, label, onChange, onSubmit, onEscape }) {
  const { t } = useLanguage();
  const editor = useRef(null);
  const savedRange = useRef(null);
  const linkInput = useRef(null);
  const linkId = useId();
  const [active, setActive] = useState({});
  const [empty, setEmpty] = useState(!initialValue.trim());
  const initialMarkup = useRef(initialValue);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState('');
  const [linkError, setLinkError] = useState('');
  const [currentTool, setCurrentTool] = useState(0);

  const emit = useCallback(() => {
    const root = editor.current;
    if (!root) return;
    const markup = serializeEditor(root);
    setEmpty(!markup.trim() && !root.querySelector('li'));
    onChange(markup);
  }, [onChange]);

  const refreshState = useCallback(() => {
    const root = editor.current;
    const selection = document.getSelection();
    if (!root || !selection?.rangeCount || !root.contains(selection.anchorNode)) return;
    const block = String(document.queryCommandValue('formatBlock') || '').toLowerCase();
    setActive({
      bold: document.queryCommandState('bold'),
      italic: document.queryCommandState('italic'),
      underline: document.queryCommandState('underline'),
      strikeThrough: document.queryCommandState('strikeThrough'),
      insertUnorderedList: document.queryCommandState('insertUnorderedList'),
      insertOrderedList: document.queryCommandState('insertOrderedList'),
      h3: block === 'h3' || Boolean(closestInEditor(selection.anchorNode, root, 'h1,h2,h3')),
      h4: block === 'h4' || Boolean(closestInEditor(selection.anchorNode, root, 'h4,h5,h6')),
      blockquote: block === 'blockquote' || Boolean(closestInEditor(selection.anchorNode, root, 'blockquote')),
      code: Boolean(closestInEditor(selection.anchorNode, root, 'code')),
      link: Boolean(closestInEditor(selection.anchorNode, root, 'a')),
    });
  }, []);

  // Load the starting content (such as a restored draft) once, when the editor mounts.
  useLayoutEffect(() => {
    if (editor.current) editor.current.innerHTML = toEditorHtml(initialMarkup.current);
  }, []);

  useEffect(() => {
    document.addEventListener('selectionchange', refreshState);
    return () => document.removeEventListener('selectionchange', refreshState);
  }, [refreshState]);

  useImperativeHandle(ref, () => ({
    focus() {
      const root = editor.current;
      if (!root) return;
      root.focus();
      const selection = document.getSelection();
      if (!root.contains(selection.anchorNode)) {
        selection.selectAllChildren(root);
        selection.collapseToEnd();
      }
    },
    setContent(markup) {
      if (!editor.current) return;
      editor.current.innerHTML = toEditorHtml(markup);
      setEmpty(!markup.trim());
    },
  }), []);

  // The link panel takes focus away from the editor, so its selection is saved and put back once.
  function focusEditor() {
    const root = editor.current;
    root?.focus();
    const range = savedRange.current;
    savedRange.current = null;
    if (range && root?.contains(range.startContainer)) {
      const selection = document.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }

  function apply(id) {
    if (disabled) return;
    focusEditor();
    command('styleWithCSS', false);
    const inList = active.insertUnorderedList || active.insertOrderedList;
    if (['h3', 'h4', 'blockquote'].includes(id)) {
      // Leave a list first so the title or quote does not wrap list markup.
      if (inList && !active[id]) command(active.insertUnorderedList ? 'insertUnorderedList' : 'insertOrderedList');
      const quote = id === 'blockquote' && active.blockquote && closestInEditor(document.getSelection().anchorNode, editor.current, 'blockquote');
      if (quote) unwrapQuote(quote);
      else command('formatBlock', active[id] ? 'div' : id);
    } else {
      if (id.startsWith('insert') && (active.h3 || active.h4)) command('formatBlock', 'div');
      command(id);
    }
    emit();
    refreshState();
  }

  function toggleCode() {
    if (disabled) return;
    focusEditor();
    const selection = document.getSelection();
    const root = editor.current;
    const code = closestInEditor(selection.anchorNode, root, 'code');
    if (code) {
      code.replaceWith(document.createTextNode(code.textContent));
    } else {
      const text = selection.toString().replace(/[`\n]/g, ' ') || t('code');
      command('insertHTML', `<code>${escapeHtml(text)}</code>\u200b`);
    }
    emit();
    refreshState();
  }

  function clearFormatting() {
    if (disabled) return;
    focusEditor();
    command('removeFormat');
    command('unlink');
    if (active.insertUnorderedList) command('insertUnorderedList');
    if (active.insertOrderedList) command('insertOrderedList');
    command('formatBlock', 'div');
    let quote;
    while ((quote = closestInEditor(document.getSelection().anchorNode, editor.current, 'blockquote'))) unwrapQuote(quote);
    emit();
    refreshState();
  }

  function openLink() {
    if (disabled) return;
    const selection = document.getSelection();
    const root = editor.current;
    if (selection?.rangeCount && root.contains(selection.anchorNode)) savedRange.current = selection.getRangeAt(0).cloneRange();
    const anchor = closestInEditor(selection?.anchorNode, root, 'a');
    setLinkValue(anchor?.getAttribute('href') || '');
    setLinkError('');
    setLinkOpen(true);
    setTimeout(() => linkInput.current?.focus(), 0);
  }

  function closeLink() {
    setLinkOpen(false);
    focusEditor();
    savedRange.current = null;
  }

  function saveLink() {
    const value = linkValue.trim();
    const candidate = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : value.includes('@') && !value.includes('/') ? `mailto:${value}` : `https://${value}`;
    const href = safeHref(candidate);
    if (!href) {
      setLinkError(t('Enter a web address that starts with https:// or an email address.'));
      return;
    }
    setLinkOpen(false);
    focusEditor();
    const selection = document.getSelection();
    const anchor = closestInEditor(selection.anchorNode, editor.current, 'a');
    if (anchor) anchor.setAttribute('href', href);
    else if (selection.isCollapsed) command('insertHTML', `<a href="${escapeHtml(href)}">${escapeHtml(value)}</a>\u200b`);
    else command('createLink', href);
    emit();
    refreshState();
  }

  function removeLink() {
    setLinkOpen(false);
    focusEditor();
    const anchor = closestInEditor(document.getSelection().anchorNode, editor.current, 'a');
    if (anchor) anchor.replaceWith(...anchor.childNodes);
    else command('unlink');
    emit();
  }

  // Enter on an empty quoted line ends the quote, as it ends a list.
  function leaveEmptyQuote() {
    const root = editor.current;
    const anchor = document.getSelection()?.anchorNode;
    const quote = closestInEditor(anchor, root, 'blockquote');
    if (!quote) return false;
    const line = closestInEditor(anchor, quote, 'div,p') || quote;
    if (line.textContent.replace(/\u200b/g, '').trim()) return false;
    if (line !== quote && line.parentElement === quote) liftLine(quote, line);
    else command('formatBlock', 'div');
    emit();
    refreshState();
    return true;
  }

  function onToolbarKeyDown(event) {
    const buttons = [...event.currentTarget.querySelectorAll('[data-tool-index]:not(:disabled)')];
    const position = buttons.indexOf(document.activeElement);
    if (position < 0) return;
    const next = { ArrowRight: position + 1, ArrowLeft: position - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[(next + buttons.length) % buttons.length].focus();
  }

  function onKeyDown(event) {
    if (event.nativeEvent.isComposing) return;
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key === 'Enter') {
      event.preventDefault();
      onSubmit();
    } else if (mod && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openLink();
    } else if (event.key === 'Enter' && !event.shiftKey && leaveEmptyQuote()) {
      event.preventDefault();
    } else if (event.key === 'Escape' && onEscape?.()) {
      event.preventDefault();
    }
  }

  // Paste and drop plain text only, so formatting from other sources cannot carry markup in.
  function onPaste(event) {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    if (text) command('insertText', text);
  }

  const roving = { current: currentTool, onCurrent: setCurrentTool, disabled };

  return (
    <div className="rich-editor rounded-lg border border-[#DED6E7] bg-white focus-within:border-[#8050A0]">
      <div role="toolbar" aria-label={t('Formatting')} aria-controls={`${linkId}-editor`} onKeyDown={onToolbarKeyDown} className="rich-toolbar flex flex-wrap items-center gap-0.5 border-b border-[#ECE9F1] px-1.5 py-1">
        {INLINE.map((tool, index) => <ToolButton key={tool.id} tool={tool} index={index} {...roving} pressed={active[tool.id]} onClick={() => apply(tool.id)} />)}
        <span className="mx-1 h-5 w-px bg-[#E4E0EC]" aria-hidden="true" />
        {BLOCKS.map((tool, index) => <ToolButton key={tool.id} tool={tool} index={INLINE.length + index} {...roving} pressed={active[tool.id]} onClick={() => apply(tool.id)} />)}
        <ToolButton tool={CODE_TOOL} index={9} {...roving} pressed={active.code} onClick={toggleCode} />
        <span className="mx-1 h-5 w-px bg-[#E4E0EC]" aria-hidden="true" />
        <ToolButton tool={LINK_TOOL} index={10} {...roving} pressed={active.link || linkOpen} onClick={openLink} />
        <ToolButton tool={CLEAR_TOOL} index={11} {...roving} onClick={clearFormatting} />
      </div>
      {linkOpen && (
        // Not a <form>: the editor sits inside the message form, and a nested form would submit it.
        <div role="group" aria-label={t('Link')} className="flex flex-wrap items-center gap-2 border-b border-[#ECE9F1] px-2 py-2" onKeyDown={(event) => {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeLink(); }
          if (event.key === 'Enter' && event.target === linkInput.current) { event.preventDefault(); event.stopPropagation(); saveLink(); }
        }}>
          <label htmlFor={`${linkId}-url`} className="text-xs font-semibold text-[#51465D]">{t('Link address')}</label>
          <input id={`${linkId}-url`} ref={linkInput} type="text" inputMode="url" value={linkValue} placeholder="https://"
            aria-invalid={Boolean(linkError)} aria-describedby={linkError ? `${linkId}-error` : undefined}
            onChange={(event) => { setLinkValue(event.target.value); setLinkError(''); }}
            className="min-h-8 min-w-0 flex-1 rounded-md border border-[#DED6E7] px-2 text-sm" />
          <button type="button" onClick={saveLink} className="chat-primary rounded-md bg-plum-900 px-3 py-1.5 text-xs font-semibold text-white">{t('Apply')}</button>
          {active.link && <button type="button" onClick={removeLink} className="inline-flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-[#665D74] hover:bg-[#F8F5FB]"><Unlink size={14} aria-hidden="true" />{t('Remove link')}</button>}
          <button type="button" onClick={closeLink} className="rounded-md px-2 py-1.5 text-xs font-semibold text-[#665D74] hover:bg-[#F8F5FB]">{t('Cancel')}</button>
          {linkError && <p id={`${linkId}-error`} role="alert" className="basis-full text-xs text-[#A42843]">{linkError}</p>}
        </div>
      )}
      <div
        id={`${linkId}-editor`}
        ref={editor}
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        aria-disabled={disabled || undefined}
        contentEditable={!disabled}
        suppressContentEditableWarning
        data-empty={empty || undefined}
        data-placeholder={placeholder}
        className="rich-input rich-text max-h-56 min-h-20 overflow-y-auto px-3 py-2 text-sm leading-relaxed outline-none"
        onInput={emit}
        onKeyDown={onKeyDown}
        onKeyUp={refreshState}
        onMouseUp={refreshState}
        onPaste={onPaste}
        onDrop={(event) => event.preventDefault()}
      />
    </div>
  );
}

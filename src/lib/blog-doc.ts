/**
 * Converts between a post's saved text (the small markdown-like format in
 * src/data/blog.ts) and the rich-text editor's document (Tiptap JSON).
 *
 * Posts are still saved as that text, so the backend's checks (photo sources,
 * safe links), the summary and the public page all keep working unchanged.
 * The editor only offers what the format can hold: paragraphs, one heading
 * size, quotes, bulleted and numbered lists, photos with captions, bold,
 * italic and links. Anything else pasted in (underline, tables, nested lists)
 * is flattened to plain text on save.
 */
import type {JSONContent} from '@tiptap/core';
import {parseBlogBody, safeHref, safeImage, type BlogInline} from '@/lib/blog';

// ---------------------------------------------------------------- text → editor

function inlineNodes(parts: BlogInline[]): JSONContent[] {
  return parts
    .filter((part) => part.text)
    .map((part) => {
      const marks: JSONContent['marks'] = [];
      if (part.href) marks.push({type: 'link', attrs: {href: part.href}});
      if (part.bold) marks.push({type: 'bold'});
      if (part.italic) marks.push({type: 'italic'});
      return marks.length ? {type: 'text', text: part.text, marks} : {type: 'text', text: part.text};
    });
}

function paragraph(parts: BlogInline[]): JSONContent {
  const content = inlineNodes(parts);
  return content.length ? {type: 'paragraph', content} : {type: 'paragraph'};
}

/** The editor document for a post's saved text. */
export function bodyToDoc(body: string): JSONContent {
  const content: JSONContent[] = parseBlogBody(body).map((block) => {
    switch (block.kind) {
      case 'h2':
        return block.text ? {type: 'heading', attrs: {level: 2}, content: [{type: 'text', text: block.text}]} : {type: 'heading', attrs: {level: 2}};
      case 'quote':
        return {type: 'blockquote', content: [paragraph(block.parts)]};
      case 'list':
        return {type: 'bulletList', content: block.items.map((item) => ({type: 'listItem', content: [paragraph(item)]}))};
      case 'olist':
        return {type: 'orderedList', attrs: {start: 1}, content: block.items.map((item) => ({type: 'listItem', content: [paragraph(item)]}))};
      case 'image':
        return {type: 'image', attrs: {src: block.src, alt: block.caption}};
      default:
        return paragraph(block.parts);
    }
  });
  return {type: 'doc', content: content.length ? content : [{type: 'paragraph'}]};
}

// ---------------------------------------------------------------- editor → text

type Style = {href?: string; bold: boolean; italic: boolean};

function styleOf(node: JSONContent): Style {
  const marks = node.marks ?? [];
  const link = marks.find((mark) => mark.type === 'link');
  const href = typeof link?.attrs?.href === 'string' ? link.attrs.href : undefined;
  return {href, bold: marks.some((mark) => mark.type === 'bold'), italic: marks.some((mark) => mark.type === 'italic')};
}

const sameStyle = (a: Style, b: Style) => a.href === b.href && a.bold === b.bold && a.italic === b.italic;

/** Markers must hug the words (`**bold** text`, not `**bold **text`), and can't contain their own marker. */
function wrapMark(mark: string, text: string): string {
  const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? ['', '', text, ''];
  if (!words) return text;
  return `${before}${mark}${words.replace(/\*/g, '')}${mark}${after}`;
}

/** A link address the saved format can hold: no spaces or closing brackets. */
function cleanHref(href: string): string {
  return href.trim().replace(/\s/g, '%20').replace(/\)/g, '%29');
}

function styled(style: Style, text: string): string {
  if (style.href && safeHref(style.href)) {
    const [, before, words, after] = /^(\s*)([\s\S]*?)(\s*)$/.exec(text) ?? ['', '', text, ''];
    if (words) return `${before}[${words.replace(/[[\]]/g, '')}](${cleanHref(style.href)})${after}`;
  }
  // The format has no bold-and-italic; bold wins.
  if (style.bold) return wrapMark('**', text);
  if (style.italic) return wrapMark('*', text);
  return text;
}

/** The inline content of a paragraph or list item as saved text. Neighbouring pieces with the same style are joined first. */
function inlineText(nodes: JSONContent[] = []): string {
  const runs: Array<{style: Style; text: string}> = [];
  for (const node of nodes) {
    const text = node.type === 'text' ? (node.text ?? '') : node.type === 'hardBreak' ? ' ' : '';
    if (!text) continue;
    const style = node.type === 'text' ? styleOf(node) : {bold: false, italic: false};
    const last = runs.at(-1);
    if (last && sameStyle(last.style, style)) last.text += text;
    else runs.push({style, text});
  }
  return runs
    .map((run) => styled(run.style, run.text))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Every text inside a node, joined with spaces (for things the format can't nest). */
function plainText(node: JSONContent): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(plainText).join(' ').replace(/\s+/g, ' ').trim();
}

/** A list item's text: its first paragraph keeps its formatting; anything nested is flattened onto the same line. */
function itemText(item: JSONContent): string {
  const [first, ...rest] = item.content ?? [];
  const head = first?.type === 'paragraph' ? inlineText(first.content) : first ? plainText(first) : '';
  const tail = rest.map(plainText).filter(Boolean).join(' ');
  return [head, tail].filter(Boolean).join(' ');
}

function blockText(node: JSONContent): string | null {
  switch (node.type) {
    case 'paragraph':
      return inlineText(node.content) || null;
    case 'heading': {
      const text = plainText(node);
      return text ? `## ${text}` : null;
    }
    case 'blockquote': {
      const lines = (node.content ?? []).map((child) => (child.type === 'paragraph' ? inlineText(child.content) : plainText(child))).filter(Boolean);
      return lines.length ? lines.map((line) => `> ${line}`).join('\n') : null;
    }
    case 'bulletList':
    case 'orderedList': {
      const start = node.type === 'orderedList' && typeof node.attrs?.start === 'number' ? node.attrs.start : 1;
      const items = (node.content ?? []).map(itemText).filter(Boolean);
      if (!items.length) return null;
      return items.map((text, i) => (node.type === 'bulletList' ? `- ${text}` : `${start + i}. ${text}`)).join('\n');
    }
    case 'image': {
      const src = typeof node.attrs?.src === 'string' ? node.attrs.src.trim() : '';
      // Photos pasted from another program (file:, blob:, data:) can't be shown to readers; they're left out.
      if (!src || /\s|\)/.test(src) || !safeImage(src)) return null;
      const caption = typeof node.attrs?.alt === 'string' ? node.attrs.alt.replace(/[\]\n]/g, ' ').replace(/\s+/g, ' ').trim() : '';
      return `![${caption}](${src})`;
    }
    default: {
      const text = plainText(node);
      return text || null;
    }
  }
}

/** The saved text for an editor document. */
export function docToBody(doc: JSONContent): string {
  return (doc.content ?? [])
    .map(blockText)
    .filter((text): text is string => Boolean(text))
    .join('\n\n');
}

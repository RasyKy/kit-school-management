// A small, safe Markdown reader for announcement bodies (D-05, PRT-06). The body is stored as typed;
// this turns it into plain data that a React component draws as elements. No HTML is ever produced
// from the text, so a script tag or an onclick in an announcement is shown as plain text.
//
// Supported: paragraphs, "- " or "* " bullet lists, "1. " numbered lists, **bold**, *italic*,
// [text](https://link). A link is kept only when it starts with http:// or https://. Anything else
// stays as plain text.

export type Inline =
  | { type: 'text'; text: string }
  | { type: 'bold'; text: string }
  | { type: 'italic'; text: string }
  | { type: 'link'; text: string; href: string };

export type Block =
  { type: 'paragraph'; lines: Inline[][] } | { type: 'list'; ordered: boolean; items: Inline[][] };

const INLINE = /\*\*(.+?)\*\*|\*(.+?)\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
const BULLET = /^\s*[-*]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const SAFE_LINK = /^https?:\/\/\S+$/i;

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of text.matchAll(INLINE)) {
    const [whole, bold, italic, label, href] = match;
    const start = match.index ?? 0;
    if (start > last) out.push({ type: 'text', text: text.slice(last, start) });
    if (bold !== undefined) out.push({ type: 'bold', text: bold });
    else if (italic !== undefined) out.push({ type: 'italic', text: italic });
    else if (label !== undefined && href !== undefined && SAFE_LINK.test(href)) {
      out.push({ type: 'link', text: label, href });
    } else out.push({ type: 'text', text: whole });
    last = start + whole.length;
  }
  if (last < text.length) out.push({ type: 'text', text: text.slice(last) });
  return out;
}

export function parseMarkdown(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');

  for (const line of lines) {
    if (line.trim() === '') {
      blocks.push({ type: 'paragraph', lines: [] }); // a blank line ends the current block
      continue;
    }
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const item = bullet ?? numbered;
    const previous = blocks[blocks.length - 1];

    if (item) {
      const ordered = numbered !== null;
      if (previous?.type === 'list' && previous.ordered === ordered) {
        previous.items.push(parseInline(item[1] ?? ''));
      } else {
        blocks.push({ type: 'list', ordered, items: [parseInline(item[1] ?? '')] });
      }
    } else if (previous?.type === 'paragraph') {
      previous.lines.push(parseInline(line.trim()));
    } else {
      blocks.push({ type: 'paragraph', lines: [parseInline(line.trim())] });
    }
  }
  return blocks.filter((block) => block.type === 'list' || block.lines.length > 0);
}

/** The text of a body without the Markdown marks, cut to `max` characters, for list previews. */
export function previewText(source: string, max = 160): string {
  const text = parseMarkdown(source)
    .flatMap((block) =>
      block.type === 'list'
        ? block.items.map((item) => item.map((part) => part.text).join(''))
        : block.lines.map((line) => line.map((part) => part.text).join('')),
    )
    .join(' ');
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

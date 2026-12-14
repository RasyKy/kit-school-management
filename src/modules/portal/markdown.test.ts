import { describe, expect, it } from 'vitest';
import { parseInline, parseMarkdown } from './markdown';

describe('announcement Markdown (PRT-06)', () => {
  it('PRT-06 reads bold, italic and a web link', () => {
    expect(parseInline('a **b** *c* [d](https://kit.example/x)')).toEqual([
      { type: 'text', text: 'a ' },
      { type: 'bold', text: 'b' },
      { type: 'text', text: ' ' },
      { type: 'italic', text: 'c' },
      { type: 'text', text: ' ' },
      { type: 'link', text: 'd', href: 'https://kit.example/x' },
    ]);
  });

  it('PRT-06 keeps a javascript: link as plain text', () => {
    const result = parseInline('[click](javascript:alert(1))');
    expect(result.every((part) => part.type === 'text')).toBe(true);
  });

  it('PRT-06 never turns HTML into elements: it stays text', () => {
    const [block] = parseMarkdown('<script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(block).toEqual({
      type: 'paragraph',
      lines: [[{ type: 'text', text: '<script>alert(1)</script><img src=x onerror=alert(1)>' }]],
    });
  });

  it('PRT-06 splits paragraphs on a blank line and keeps line breaks inside one', () => {
    const blocks = parseMarkdown('one\ntwo\n\nthree');
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ type: 'paragraph' });
    expect((blocks[0] as { lines: unknown[] }).lines).toHaveLength(2);
  });

  it('PRT-06 reads bullet and numbered lists separately', () => {
    const blocks = parseMarkdown('- a\n- b\n\n1. c\n2. d\n3. e');
    expect(blocks).toMatchObject([
      { type: 'list', ordered: false },
      { type: 'list', ordered: true },
    ]);
    expect((blocks[1] as { items: unknown[] }).items).toHaveLength(3);
  });

  it('PRT-06 handles Windows line endings and empty text', () => {
    expect(parseMarkdown('a\r\n- b')).toHaveLength(2);
    expect(parseMarkdown('  \n ')).toEqual([]);
  });
});

describe('announcement preview (PRT-07)', () => {
  it('PRT-07 drops the marks and cuts long text', async () => {
    const { previewText } = await import('./markdown');
    expect(previewText('**Hello** [site](https://kit.example)\n- one')).toBe('Hello site one');
    expect(previewText('x'.repeat(300), 50)).toHaveLength(50);
  });
});

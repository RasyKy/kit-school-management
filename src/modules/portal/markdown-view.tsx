import type { ReactNode } from 'react';
import { parseMarkdown, type Inline } from './markdown';

// Draws the result of parseMarkdown as React elements (D-05). React escapes all text, so the body
// can never inject HTML. Links open in a new tab with rel="noopener noreferrer".

function drawInline(parts: Inline[]): ReactNode[] {
  return parts.map((part, index) => {
    switch (part.type) {
      case 'bold':
        return <strong key={index}>{part.text}</strong>;
      case 'italic':
        return <em key={index}>{part.text}</em>;
      case 'link':
        return (
          <a
            key={index}
            href={part.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline underline-offset-2"
          >
            {part.text}
          </a>
        );
      default:
        return part.text;
    }
  });
}

export function Markdown({ source }: { source: string }) {
  return (
    <div className="max-w-prose space-y-4 break-words" data-testid="markdown">
      {parseMarkdown(source).map((block, index) => {
        if (block.type === 'list') {
          const List = block.ordered ? 'ol' : 'ul';
          return (
            <List
              key={index}
              className={block.ordered ? 'list-decimal space-y-1 pl-6' : 'list-disc space-y-1 pl-6'}
            >
              {block.items.map((item, i) => (
                <li key={i}>{drawInline(item)}</li>
              ))}
            </List>
          );
        }
        return (
          <p key={index}>
            {block.lines.map((line, i) => (
              <span key={i}>
                {i > 0 ? <br /> : null}
                {drawInline(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

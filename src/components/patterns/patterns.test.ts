import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyState } from './empty-state';
import { ErrorState } from './error-state';
import { LoadingState } from './loading-state';
import { PageHeader } from './page-header';

const html = (element: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(element);

describe('page patterns (NFR-10)', () => {
  it('NFR-10 PageHeader renders one h1, the description and the action', () => {
    const out = html(
      createElement(PageHeader, {
        title: 'Rooms',
        description: 'Manage rooms.',
        action: createElement('button', { type: 'button' }, 'New room'),
      }),
    );
    expect(out.match(/<h1/g)).toHaveLength(1);
    expect(out).toContain('Rooms');
    expect(out).toContain('Manage rooms.');
    expect(out).toContain('New room');
    expect(out).toContain('data-testid="page-header"');
  });

  it('NFR-10 PageHeader works without a description or action', () => {
    const out = html(createElement(PageHeader, { title: 'Terms' }));
    expect(out).toContain('Terms');
    expect(out).not.toContain('<p');
  });

  it('NFR-10 EmptyState says what is missing and hides decorative icons from screen readers', () => {
    const out = html(createElement(EmptyState, { title: 'No rooms yet', description: 'Add one.' }));
    expect(out).toContain('No rooms yet');
    expect(out).toContain('Add one.');
    expect(out).toContain('data-testid="empty-state"');
    expect(out).toContain('aria-hidden="true"');
  });

  it('NFR-10 ErrorState is announced to screen readers (role=alert) and shows the retry action', () => {
    const out = html(
      createElement(ErrorState, {
        title: 'Could not load rooms',
        action: createElement('button', { type: 'button' }, 'Try again'),
      }),
    );
    expect(out).toContain('role="alert"');
    expect(out).toContain('Could not load rooms');
    expect(out).toContain('Try again');
    expect(out).toContain('data-testid="error-state"');
  });

  it('NFR-10 LoadingState announces its label and draws the requested number of rows', () => {
    const out = html(createElement(LoadingState, { label: 'Loading rooms', rows: 4 }));
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('Loading rooms');
    expect(out.match(/data-slot="skeleton"/g)).toHaveLength(4);
  });

  it('NFR-10 LoadingState defaults to three rows', () => {
    const out = html(createElement(LoadingState, { label: 'Loading' }));
    expect(out.match(/data-slot="skeleton"/g)).toHaveLength(3);
  });
});

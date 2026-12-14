import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { composite, contrast, parseOklch, withAlpha, type Color } from './contrast';

// NFR-10: text contrast passes WCAG AA. Reads the real tokens in src/app/globals.css, so editing a
// colour there is checked immediately. Text needs 4.5:1; the edges of controls need 3:1 (WCAG 1.4.11).

const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`No ${selector} block in globals.css`);
  const body = css.slice(start, css.indexOf('\n}', start));
  const tokens: Record<string, string> = {};
  for (const m of body.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) tokens[m[1]!] = m[2]!.trim();
  return tokens;
}

const themes = { light: block(':root'), dark: block('.dark') } as const;

function color(theme: keyof typeof themes, name: string): Color {
  const value = themes[theme][name];
  if (!value) throw new Error(`--${name} is missing in the ${theme} theme`);
  return parseOklch(value);
}

/** Opaque colour of token `name`, drawn at `alpha` over token `over` (like Tailwind's bg-x/10). */
function tint(theme: keyof typeof themes, name: string, alpha: number, over: string): Color {
  return composite(withAlpha(color(theme, name), alpha), color(theme, over));
}

const AA_TEXT = 4.5;
const AA_UI = 3;

describe.each(['light', 'dark'] as const)('design tokens, %s theme (NFR-10)', (theme) => {
  const solid = (name: string) => color(theme, name);

  // [text token, surface token]: every pairing a component uses.
  const textPairs: [string, string][] = [
    ['foreground', 'background'],
    ['card-foreground', 'card'],
    ['popover-foreground', 'popover'],
    ['primary-foreground', 'primary'],
    ['secondary-foreground', 'secondary'],
    ['accent-foreground', 'accent'],
    ['muted-foreground', 'background'],
    ['muted-foreground', 'card'],
    ['muted-foreground', 'muted'],
    ['primary', 'background'], // links, text-primary
    ['primary', 'card'],
    ['destructive', 'background'], // error text
    ['destructive', 'card'],
    ['success', 'background'],
    ['success', 'card'],
    ['warning', 'background'],
    ['warning', 'card'],
    ['info', 'background'],
    ['info', 'card'],
    ['sidebar-foreground', 'sidebar'],
    ['sidebar-primary-foreground', 'sidebar-primary'],
    ['sidebar-accent-foreground', 'sidebar-accent'],
    ['brand-foreground', 'brand'], // welcome band, phone top bar
    ['brand-muted-foreground', 'brand'],
    ['gold', 'brand'], // gold text and numbers on the band
    ['gold-foreground', 'gold'], // gold badges and buttons
    ['sidebar-foreground', 'sidebar-accent'], // menu hover
  ];

  for (const [fg, bg] of textPairs) {
    it(`NFR-10 ${fg} on ${bg} is at least 4.5:1`, () => {
      expect(contrast(solid(fg), solid(bg))).toBeGreaterThanOrEqual(AA_TEXT);
    });
  }

  it('NFR-10 button hover (primary at 80%) keeps white text readable', () => {
    const hover = tint(theme, 'primary', 0.8, 'background');
    expect(contrast(solid('primary-foreground'), hover)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('NFR-10 destructive text on its soft backgrounds (button and badge, normal and hover)', () => {
    const alphas = theme === 'light' ? [0.1, 0.2] : [0.2, 0.3];
    for (const alpha of alphas) {
      const surface = tint(theme, 'destructive', alpha, 'background');
      expect(contrast(solid('destructive'), surface), `alpha ${alpha}`).toBeGreaterThanOrEqual(
        AA_TEXT,
      );
    }
  });

  for (const status of ['success', 'warning', 'info'] as const) {
    it(`NFR-10 ${status} text on a 10% ${status} tint (alerts, badges) is at least 4.5:1`, () => {
      const surface = tint(theme, status, 0.1, 'background');
      expect(contrast(solid(status), surface)).toBeGreaterThanOrEqual(AA_TEXT);
    });
  }

  it('NFR-10 the focus ring is at least 3:1 against the page and cards', () => {
    expect(contrast(solid('ring'), solid('background'))).toBeGreaterThanOrEqual(AA_UI);
    expect(contrast(solid('ring'), solid('card'))).toBeGreaterThanOrEqual(AA_UI);
  });

  it('NFR-10 the gold focus ring is at least 3:1 against the sidebar', () => {
    expect(contrast(solid('sidebar-ring'), solid('sidebar'))).toBeGreaterThanOrEqual(AA_UI);
  });

  it('NFR-10 input borders are at least 3:1 against the page and cards', () => {
    expect(contrast(solid('input'), solid('background'))).toBeGreaterThanOrEqual(AA_UI);
    expect(contrast(solid('input'), solid('card'))).toBeGreaterThanOrEqual(AA_UI);
  });
});

describe('design tokens, both themes (NFR-10)', () => {
  it('NFR-10 dark and light define the same tokens, so switching never leaves a gap', () => {
    expect(Object.keys(themes.dark).sort()).toEqual(
      Object.keys(themes.light)
        .filter((k) => k !== 'radius') // layout only, set once
        .sort(),
    );
  });

  it('NFR-10 the contrast helper is correct (black on white is 21:1, grey 0.5 about 3.9:1)', () => {
    expect(contrast(parseOklch('oklch(0 0 0)'), parseOklch('oklch(1 0 0)'))).toBeCloseTo(21, 0);
    expect(contrast(parseOklch('oklch(0.6 0 0)'), parseOklch('oklch(1 0 0)'))).toBeCloseTo(3.9, 0);
  });
});

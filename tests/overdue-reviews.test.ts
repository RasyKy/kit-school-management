import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOURS,
  OVERDUE_LABEL,
  findOverdue,
  hoursWaiting,
  reminderText,
} from '../scripts/github/overdue-reviews.mjs';

// A-12, NFR-15: no pull request waits more than 24 hours for a review.
const now = new Date('2026-12-14T12:00:00.000Z');
const hoursAgo = (h: number) => new Date(now.getTime() - h * 60 * 60 * 1000).toISOString();
const pr = (over: Record<string, unknown> = {}) => ({
  number: 1,
  title: 'B-05: sessions API',
  createdAt: hoursAgo(30),
  isDraft: false,
  labels: [] as { name: string }[],
  reviews: [] as unknown[],
  ...over,
});

describe('findOverdue (NFR-15)', () => {
  it('NFR-15 the target is 24 hours', () => {
    expect(DEFAULT_HOURS).toBe(24);
  });

  it('NFR-15 flags an open PR with no review after more than 24 hours', () => {
    expect(findOverdue([pr()], now).map((p) => p.number)).toEqual([1]);
  });

  it('NFR-15 leaves a PR alone up to and including exactly 24 hours', () => {
    expect(findOverdue([pr({ createdAt: hoursAgo(23.9) })], now)).toEqual([]);
    expect(findOverdue([pr({ createdAt: hoursAgo(24) })], now)).toEqual([]);
    expect(findOverdue([pr({ createdAt: hoursAgo(24.1) })], now)).toHaveLength(1);
  });

  it('NFR-15 ignores a PR that already has any review, even a request for changes', () => {
    expect(findOverdue([pr({ reviews: [{ state: 'CHANGES_REQUESTED' }] })], now)).toEqual([]);
  });

  it('NFR-15 ignores drafts, which are not ready for review', () => {
    expect(findOverdue([pr({ isDraft: true })], now)).toEqual([]);
  });

  it('NFR-15 does not flag the same PR twice: the label marks it', () => {
    expect(findOverdue([pr({ labels: [{ name: OVERDUE_LABEL }] })], now)).toEqual([]);
    expect(findOverdue([pr({ labels: [{ name: 'owner:B' }] })], now)).toHaveLength(1);
  });

  it('NFR-15 handles a mix and an empty list, and missing optional fields', () => {
    const prs = [
      pr({ number: 1 }),
      pr({ number: 2, createdAt: hoursAgo(2) }),
      pr({ number: 3, reviews: [{}] }),
      { number: 4, title: 't', createdAt: hoursAgo(50), isDraft: false },
    ];
    expect(findOverdue(prs, now).map((p) => p.number)).toEqual([1, 4]);
    expect(findOverdue([], now)).toEqual([]);
  });

  it('NFR-15 a stricter limit can be passed', () => {
    expect(findOverdue([pr({ createdAt: hoursAgo(5) })], now, 4)).toHaveLength(1);
  });
});

describe('reminder text (NFR-15)', () => {
  it('NFR-15 counts whole hours waited', () => {
    expect(hoursWaiting(pr({ createdAt: hoursAgo(30.9) }), now)).toBe(30);
  });

  it('NFR-15 tags the lead, says how long, points at the checklist, and never copies the PR title', () => {
    const text = reminderText(pr({ title: '<script>alert(1)</script> $(rm -rf)' }), now, 'RasyKy');
    expect(text).toContain('@RasyKy');
    expect(text).toContain('30 hours');
    expect(text).toContain('docs/REVIEW.md');
    expect(text).not.toContain('script');
    expect(text).not.toContain('rm -rf');
  });
});

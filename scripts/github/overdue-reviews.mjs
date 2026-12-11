#!/usr/bin/env node
// Finds open pull requests that have waited more than 24 hours for a first review (NFR-15, ticket
// A-12) and nudges the lead: adds the label "review-overdue" and one comment. Run by
// .github/workflows/review-reminder.yml every few hours; safe to run by hand:
//   node scripts/github/overdue-reviews.mjs            do it
//   DRY_RUN=true node scripts/github/overdue-reviews.mjs   only print what it would do
//   OVERDUE_HOURS=0 ...                                    try a stricter limit (default 24)
// Needs the GitHub CLI (gh) with a token that can edit pull requests.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const OVERDUE_LABEL = 'review-overdue';
export const DEFAULT_HOURS = 24;

/**
 * Pull requests that are overdue for a first review. A PR counts when it is open, not a draft, older
 * than `hours`, has no review at all yet, and was not already marked. Pure: no network, easy to test.
 * @param {Array<{number:number,title:string,createdAt:string,isDraft:boolean,labels?:{name:string}[],reviews?:unknown[]}>} prs
 * @param {Date} now
 * @param {number} hours
 */
export function findOverdue(prs, now, hours = DEFAULT_HOURS) {
  const limit = hours * 60 * 60 * 1000;
  return prs.filter((pr) => {
    if (pr.isDraft) return false;
    if ((pr.reviews ?? []).length > 0) return false;
    if ((pr.labels ?? []).some((l) => l.name === OVERDUE_LABEL)) return false;
    return now.getTime() - new Date(pr.createdAt).getTime() > limit;
  });
}

/** Whole hours a PR has been waiting, for the comment. */
export function hoursWaiting(pr, now) {
  return Math.floor((now.getTime() - new Date(pr.createdAt).getTime()) / (60 * 60 * 1000));
}

/** The reminder comment. Only fixed words and numbers: the PR title is never copied into it. */
export function reminderText(pr, now, lead, hours = DEFAULT_HOURS) {
  return [
    `@${lead} this pull request has waited ${hoursWaiting(pr, now)} hours for a first review (target: under ${hours}).`,
    '',
    'Reviewer checklist: docs/REVIEW.md. The label `review-overdue` is removed when a review is submitted.',
  ].join('\n');
}

function gh(args) {
  return execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function main() {
  const dryRun = process.env.DRY_RUN === 'true';
  const lead = process.env.REVIEW_LEAD || process.env.GITHUB_REPOSITORY_OWNER || 'RasyKy';
  const now = new Date();
  // OVERDUE_HOURS lets you try a stricter limit by hand (0 flags every unreviewed PR).
  const hours = process.env.OVERDUE_HOURS === undefined ? DEFAULT_HOURS : Number(process.env.OVERDUE_HOURS);
  if (!Number.isFinite(hours) || hours < 0) throw new Error('OVERDUE_HOURS must be a number of hours, 0 or more.');

  const prs = JSON.parse(
    gh(['pr', 'list', '--state', 'open', '--limit', '100', '--json', 'number,title,createdAt,isDraft,labels,reviews']),
  );
  const overdue = findOverdue(prs, now, hours);
  if (overdue.length === 0) {
    console.log(`No pull request is waiting more than ${hours} hours for a review.`);
    return;
  }

  if (!dryRun) {
    try {
      gh(['label', 'create', OVERDUE_LABEL, '--color', 'b60205', '--description', 'No review after 24 hours']);
    } catch {
      // The label already exists.
    }
  }
  for (const pr of overdue) {
    console.log(`#${pr.number}: waiting ${hoursWaiting(pr, now)} h${dryRun ? ' (dry run)' : ''}`);
    if (dryRun) continue;
    gh(['pr', 'edit', String(pr.number), '--add-label', OVERDUE_LABEL]);
    gh(['pr', 'comment', String(pr.number), '--body', reminderText(pr, now, lead, hours)]);
  }
}

// Only when run directly, not when a test imports it.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

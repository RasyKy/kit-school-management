#!/usr/bin/env node
// Creates GitHub labels, milestones and one issue per ticket in docs/TASKS.md.
// Needs the GitHub CLI (gh), logged in: gh auth login
// Usage (from the repo root, PowerShell or any shell):
//   node scripts/github/create-issues.mjs --dry-run           show what would be created
//   node scripts/github/create-issues.mjs                     create labels, milestones, issues
//   node scripts/github/create-issues.mjs --project 1         also add each issue to user project #1
//                                                             (first run: gh auth refresh -s project)
// Safe to re-run: skips issues whose title already exists.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

// Fill in teammates' GitHub logins. Empty = issue created without assignee.
const ASSIGNEES = { A: 'RasyKy', B: '', C: '', D: '' };
const OWNER_NAMES = { A: 'platform', B: 'schedule', C: 'feedback', D: 'portal' };

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const projectIdx = args.indexOf('--project');
const project = projectIdx >= 0 ? args[projectIdx + 1] : null;

function gh(ghArgs, { allowFail = false } = {}) {
  if (dryRun) return '';
  try {
    return execFileSync('gh', ghArgs, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    if (allowFail) return null;
    console.error(`gh ${ghArgs.join(' ')}\n${e.stderr || e.message}`);
    process.exit(1);
  }
}

// ---- parse docs/TASKS.md ------------------------------------------------
const md = readFileSync('docs/TASKS.md', 'utf8').split(/\r?\n/);
const tickets = [];
let section = null;
for (const line of md) {
  const h = line.match(/^### ([ABCD]): (.*)$/);
  if (h) { section = h[1]; continue; }
  if (line.startsWith('## ')) section = null;
  if (!section) continue;
  const m = line.match(/^\|\s*([ABCD]-\d{2})\s*\|/);
  if (!m) continue;
  const cells = line.split('|').slice(1, -1).map((c) => c.trim());
  const [id, title, reqs, week, effort, needs, done] = cells;
  tickets.push({ owner: section, id, title, reqs, week, effort, needs, done });
}
if (tickets.length === 0) { console.error('No tickets found in docs/TASKS.md'); process.exit(1); }

const reqIds = (s) => {
  // "SCH-05, SCH-06, NFR-08" or "PRT-01, PRT-02" ; "SCH-07 to SCH-09 (UI)" keeps the named ends
  const out = new Set();
  // ranges: "SCH-07 to SCH-09" or "SCH-01 to 10"
  for (const m of s.matchAll(/\b([A-Z]{2,3})-(\d{2}) to (?:\1-)?(\d{2})\b/g))
    for (let n = +m[2]; n <= +m[3]; n++) out.add(`${m[1]}-${String(n).padStart(2, '0')}`);
  for (const m of s.matchAll(/\b(PRT|SCH|FBK|NFR|AI|ATT|GRD)-(\d{2})\b/g)) out.add(`${m[1]}-${m[2]}`);
  return [...out];
};
const firstWeek = (w) => (w.match(/\d+/) || [null])[0];

// ---- labels ---------------------------------------------------------------
const labels = new Map();
for (const o of 'ABCD') labels.set(`owner:${o}`, { color: '1d76db', desc: `${OWNER_NAMES[o]} (${o})` });
for (const e of ['S', 'M', 'L']) labels.set(`effort:${e}`, { color: 'c5def5', desc: 'S half day, M 1-2 days, L 3-4 days' });
for (const t of tickets) for (const r of reqIds(t.reqs)) labels.set(r, { color: 'fbca04', desc: 'SRS requirement' });

const existingLabels = new Set(
  (gh(['label', 'list', '--limit', '500', '--json', 'name', '--jq', '.[].name'], { allowFail: true }) || '').split('\n'),
);
for (const [name, { color, desc }] of labels) {
  if (existingLabels.has(name)) continue;
  console.log(`label  ${name}`);
  gh(['label', 'create', name, '--color', color, '--description', desc], { allowFail: true });
}

// ---- milestones (Week 1..6) -------------------------------------------------
const weekDue = { 1: '2026-12-15', 2: '2026-12-22', 3: '2026-12-29', 4: '2027-01-05', 5: '2027-01-12', 6: '2027-01-19' };
const existingMs = new Set(
  (gh(['api', 'repos/{owner}/{repo}/milestones?state=all&per_page=100', '--jq', '.[].title'], { allowFail: true }) || '').split('\n'),
);
for (const [w, due] of Object.entries(weekDue)) {
  const title = `Week ${w}`;
  if (existingMs.has(title)) continue;
  console.log(`milestone  ${title} (due ${due})`);
  gh(['api', 'repos/{owner}/{repo}/milestones', '-f', `title=${title}`, '-f', `due_on=${due}T10:00:00Z`], { allowFail: true });
}

// ---- issues ------------------------------------------------------------------
const existingIssues = new Set(
  (gh(['issue', 'list', '--state', 'all', '--limit', '500', '--json', 'title', '--jq', '.[].title'], { allowFail: true }) || '').split('\n'),
);
for (const t of tickets) {
  const title = `${t.id}: ${t.title}`;
  if (existingIssues.has(title)) { console.log(`skip   ${title}`); continue; }
  const body = [
    `**Owner:** ${t.owner} (${OWNER_NAMES[t.owner]})`,
    `**Requirements:** ${t.reqs}`,
    `**Week:** ${t.week}  **Effort:** ${t.effort}`,
    `**Needs:** ${t.needs}`,
    '',
    `**Done when:** ${t.done}`,
    '',
    'Also meets the SRS acceptance criteria for every requirement ID above (`docs/SRS.md`) and the Definition of done in `docs/TASKS.md`.',
    '',
    `Start in Claude Code with: \`Next ticket: ${t.id}. Plan first, then build.\``,
  ].join('\n');
  const ghArgs = ['issue', 'create', '--title', title, '--body', body, '--label', `owner:${t.owner}`];
  const effort = (t.effort.match(/^[SML]\b/) || [null])[0];
  if (effort) ghArgs.push('--label', `effort:${effort}`);
  for (const r of reqIds(t.reqs)) ghArgs.push('--label', r);
  const w = firstWeek(t.week);
  if (w && weekDue[w]) ghArgs.push('--milestone', `Week ${w}`);
  if (ASSIGNEES[t.owner]) ghArgs.push('--assignee', ASSIGNEES[t.owner]);
  console.log(`issue  ${title}${dryRun ? `  [${ghArgs.filter((a, i) => ghArgs[i - 1] === '--label').join(', ')}]` : ''}`);
  const url = gh(ghArgs);
  if (project && url) gh(['project', 'item-add', project, '--owner', '@me', '--url', url], { allowFail: true });
}
console.log(`\n${tickets.length} tickets processed${dryRun ? ' (dry run, nothing created)' : ''}.`);

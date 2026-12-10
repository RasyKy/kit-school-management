# GitHub steps (lead only, Windows 11, PowerShell)

Do these after Claude Code has finished `SETUP-PROMPT.md` and every phase passed. Run all commands from the repo folder. Replace `kit-school-system` if you pick another repo name, and `B_LOGIN`, `C_LOGIN`, `D_LOGIN` with your teammates' GitHub usernames.

## 0. One-time tools

```powershell
winget install --id GitHub.cli
gh auth login                      # GitHub.com, HTTPS, login with browser
gh auth refresh -s project         # lets gh manage Projects (the board)
```

**Plan check.** Branch protection (rulesets) on a *private* repo needs GitHub Pro. As a student you get Pro free through the [GitHub Student Developer Pack](https://education.github.com/pack) (apply with your KIT email; approval can take a few days). Options:
- Private repo + Student Pack (recommended: other teams cannot see your code). Until approval, the team follows the PR rules by agreement.
- Public repo: protection works immediately on the free plan. Fine for data (dummy only), but rival teams can read it.

## 1. Fill in teammates' logins (before protecting main)

1. `.github/CODEOWNERS`: replace `@B-GITHUB-LOGIN`, `@C-GITHUB-LOGIN`, `@D-GITHUB-LOGIN`.
2. `scripts/github/create-issues.mjs`: fill `ASSIGNEES` at the top.
3. `git commit -am "chore: teammate GitHub logins"`

## 2. Create the repo and push

```powershell
gh repo create kit-school-system --private --source . --remote origin --push
# repo settings: squash merge only, delete branches after merge
gh api -X PATCH repos/RasyKy/kit-school-system -F allow_merge_commit=false -F allow_rebase_merge=false -F allow_squash_merge=true -F delete_branch_on_merge=true
```

Open the **Actions** tab and wait for the first CI run on `main` to go green. If it fails, fix it before step 5 (protection needs the check names to exist).

## 3. Invite the 3 teammates

```powershell
foreach ($u in "B_LOGIN","C_LOGIN","D_LOGIN") { gh api -X PUT "repos/RasyKy/kit-school-system/collaborators/$u" -f permission=push }
```

Each teammate accepts the email invite (or at github.com/RasyKy/kit-school-system/invitations).

## 4. Project board and issues

```powershell
gh project create --owner "@me" --title "KIT School System"     # note the project NUMBER it prints
gh project link NUMBER --owner "@me" --repo RasyKy/kit-school-system
node scripts/github/create-issues.mjs --dry-run                  # check the 42 tickets it will create
node scripts/github/create-issues.mjs --project NUMBER           # labels, Week 1-6 milestones, issues, added to board
```

Then on the web (Projects tab, open the board):
- Add a **Board** view grouped by Status (Todo, In progress, In review, Done).
- Workflows (top right `...` menu): turn on "Item closed" and "Pull request merged" so cards move to Done.
- Optional: group a second view by label `owner:A` ... `owner:D` for a per-person lane.

PRs that say `Closes #12` in the body close the issue on merge.

## 5. Protect main

```powershell
gh api -X POST repos/RasyKy/kit-school-system/rulesets --input scripts/github/main-ruleset.json
```

This applies: PR required, 1 approval, stale approvals dismissed on new pushes, conversations resolved, squash only, no force push or deletion, CI checks `checks`, `e2e`, `secrets` must pass.

Check it: open any PR and confirm those three check names appear exactly so. If GitHub shows a different name (for example `CI / checks`), edit the `context` values in the JSON and update the ruleset in Settings, Rules, Rulesets.

Notes:
- "Require review from Code Owners" is off on purpose: B, C and D own their own folders, and an author cannot approve their own PR, so it would block them. CODEOWNERS still auto-requests the right reviewer.
- Your own PRs also need a teammate's approval. Nobody, including you, can push to `main` directly. If you ever need an emergency bypass, add yourself under `bypass_actors` in Settings.

## 6. Tell the team (copy into your group chat)

> Repo is ready: github.com/RasyKy/kit-school-system. Accept the invite, then follow README.md (Node 24, your own free Neon project with `dev` and `test` branches, `npm ci`, `npm run db:reset`, `npm run dev`). Your tickets are on the Project board, labelled `owner:B/C/D`. Start Claude Code in the repo with your starter prompt from docs/TASKS.md. One ticket per branch and PR; branch name like `b/sch-05-conflict-409`.

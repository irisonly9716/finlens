# /clear-review changelog

## v1.1 — 2026-12-13 (fixes from its first run, before merge)

The first run reviewed its own PR, #52
([review comment](https://github.com/irisonly9716/finlens/pull/52#issuecomment-7686677340)).
It found that the agent's Bash guard could be bypassed. What changed:

- **Bash guard:** `readonly-bash.mjs` let through shell expansions (`$x`, `$'…'`,
  braces, globs, a backslash before a newline) and option tricks (`git grep --op=…`,
  `-nO…`, `gh api -if …`), which could write files, run programs or post to GitHub.
  The rules now live in `readonly-bash-check.mjs`: they reject `$`, globs, braces and
  newlines outside single quotes, block abbreviations and short-flag bundles, limit
  `gh api` to GET requests on this repository, and block PowerShell. 97 Vitest cases in
  `readonly-bash-check.test.mjs` cover every bypass the review found.
- **Agent hook form:** the frontmatter hook uses the documented string form
  (`command: node "${CLAUDE_PROJECT_DIR}/…"`) instead of `command` + `args`, which the
  docs show only for settings files. If the hook can't start, Claude Code doesn't
  block the call, so the form matters.
- **Fallback agent:** `Plan` instead of `general-purpose`, so the fallback has no Edit
  or Write tools. The fallback still has no Bash hook; the skill now says so.

## v1 — 2026-12-13

First version (issue #48). Step 2 of the writer/reviewer loop:

- reads the PR, its changed files and its linked issue with `gh`
- hands the review to the read-only `clear-reviewer` agent
  (`.claude/agents/clear-reviewer.md`), whose Bash is limited to `git` and `gh` read
  commands by the `readonly-bash` hook; falls back to a general-purpose agent with the
  same instructions when the agent isn't loaded yet
- checks the result (all sections, every finding has a location and severity, no
  secrets) without rewriting findings
- posts one comment with `gh pr comment --body-file`: header, the five C.L.E.A.R.
  sections, AI Disclosure check, verdict, and a footer saying a human reviews before
  merge
- `--dry-run` prints the comment and posts nothing

Unlike `/tdd-ac`, Claude may start it on its own (no `disable-model-invocation`), so a
writer session can run the review right after it opens a PR. It only posts a comment;
it never approves, fixes or merges.

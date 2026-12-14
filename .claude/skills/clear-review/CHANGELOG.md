# /clear-review changelog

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

---
name: clear-review
description: Runs a C.L.E.A.R. review (Context, Logic, Evidence, Architecture, Risk) of one FinLens pull request with the read-only clear-reviewer agent and posts the result as one PR comment. Use right after opening a PR (the writer/reviewer loop), or when asked for a C.L.E.A.R. review of a PR. With --dry-run it prints the review and posts nothing.
argument-hint: "[PR number] [--dry-run]"
allowed-tools: Bash(gh pr view *) Bash(gh pr diff *) Bash(gh issue view *) Bash(git rev-parse *) Bash(git fetch origin *) PowerShell(gh pr view *) PowerShell(gh pr diff *) PowerShell(gh issue view *) PowerShell(git rev-parse *) PowerShell(git fetch origin *)
---

# /clear-review v1.1: C.L.E.A.R. review of one pull request

Arguments: `$ARGUMENTS`

This is step 2 of the writer/reviewer loop: (1) the writer opens a PR, (2) a separate
reviewer agent reviews it with C.L.E.A.R., (3) the writer fixes and replies, (4) a
human reviews before merge. This skill does step 2 only. It never fixes code, approves
or merges.

## 1. Read the arguments

- **PR number:** the argument that is a number (`48` or `#48`). With no number, use
  the PR of the current branch: `gh pr view --json number`. If there is none, stop and
  ask the user.
- **`--dry-run`:** print the comment in the chat and post nothing.

## 2. Collect the PR

Run each command on its own:

1. `gh pr view <n> --json number,title,url,state,headRefName,headRefOid,baseRefName,closingIssuesReferences,body`
   If the PR is closed or merged, ask the user before going on.
2. `gh pr diff <n> --name-only`: the changed files.
3. `git rev-parse HEAD`. If it equals `headRefOid`, the local files are the PR head.
   If not, run `git fetch origin <headRefName>` so the agent can read the head with
   `git show <headRefOid>:<path>`. Don't check out or switch branches.
4. Linked issues: `closingIssuesReferences`, or `Closes #m` / `Refs #m` in the body.

## 3. Hand it to the clear-reviewer agent

Call the Agent tool with `subagent_type: "clear-reviewer"`. The prompt gives: the
repository (`irisonly9716/finlens`), the PR number and URL, `headRefOid`, whether the
local files are the PR head, the linked issue numbers and the changed files. Ask it to
follow its instructions and return its output format.

Don't review the PR yourself in this context: the point is a second reader that
didn't write the code.

**Fallback:** if the `clear-reviewer` type isn't available (a new agent file in a
session that started before it existed), use `subagent_type: "Plan"`, which has no
Edit or Write tools. Put the body of `.claude/agents/clear-reviewer.md` (everything
after the frontmatter) in its prompt, and tell it: read-only, Bash only for `git` and
`gh` read commands, no edits, no comments. The `readonly-bash` hook does not apply to
the fallback, so its Bash limit holds only because the prompt says so. Say in the
comment's second line that the fallback was used.

## 4. Check the result before posting

- It has the sections Context, Logic, Evidence, Architecture, Risk, AI Disclosure and
  Verdict, and every finding has a location and a severity.
- Every cited file exists in the PR. If a location is wrong, ask the agent once to
  correct it (SendMessage to the same agent). Don't drop, soften or rewrite findings
  yourself: answer them on the PR later instead.
- No secret, token or email address is in the text; the comment is public.

## 5. Post one comment

Write the comment to a temporary file outside the repository (your scratchpad
directory if you have one, otherwise a file from `mktemp`):

```markdown
## C.L.E.A.R. review (AI, clear-reviewer agent)

PR #<n> at `<first 7 characters of headRefOid>` · reviewed by the read-only `clear-reviewer` sub-agent, run by `/clear-review`

<the agent's output, unchanged: Context … Verdict, Checked>

---
This is an AI review, one layer on top of CI (lint, typecheck, tests, build, E2E, npm audit, CodeQL, gitleaks). A human (Gigi) still reviews this PR before it is merged.
```

- With `--dry-run`: print the file's content in the chat and stop.
- Otherwise: `gh pr comment <n> --body-file <file>`, once. It prints the comment URL.

Post a comment, not a review: don't use `gh pr review --approve` or
`--request-changes`. The human decides.

## 6. Report

Tell the user, briefly: the comment URL (or "dry run, nothing posted"), the verdict,
the number of findings per severity, and each blocking finding in one line. Then stop.
The writer fixes the findings in a follow-up commit and replies on the PR with what
changed, what didn't and why.

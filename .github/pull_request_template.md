## Summary

<!-- What changed and why, in 2–4 bullets. -->

Closes #

## Test plan

<!-- What you ran and what you checked by hand. -->

- [ ] `npm run lint`
- [ ] `npm run format:check`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] E2E or a manual check (say which):

## AI Disclosure

- **% AI-generated:** <!-- e.g. ~80% -->
- **AI tool:** <!-- e.g. Claude Code (Claude Opus 5.5) -->
- **Human review:** <!-- e.g. Yes, C.L.E.A.R. applied -->
- **Security check:** <!-- e.g. CI security job green; no secrets; new inputs validated with Zod -->

## C.L.E.A.R. review

After opening the PR, run `/clear-review <PR number>` in Claude Code. It posts the AI
review as a comment; answer every finding (fixed, or why not).

- [ ] **Context:** fits CLAUDE.md, the PRD and the linked issue
- [ ] **Logic:** the business logic is correct and edge cases are handled (missing data, `0`, errors)
- [ ] **Evidence:** tests exist and check the behavior, not only that the code runs
- [ ] **Architecture:** follows PRD §7 and the existing patterns; no unneeded new dependency
- [ ] **Risk:** security (OWASP Top 10 in CLAUDE.md), performance and data exposure checked

## Definition of Done

- [ ] CI is green, including the `security` job (npm audit, CodeQL, gitleaks)
- [ ] No secrets in code or logs, and only public values in `NEXT_PUBLIC_*`
- [ ] New route inputs and external API responses are validated with Zod
- [ ] New user-owned tables have row-level security, and the server checks the user too
- [ ] `npm audit --audit-level=high` reports nothing
- [ ] Every new dependency was approved by the owner
- [ ] The C.L.E.A.R. review is done and its findings are answered
- [ ] A human reviewed the PR before merge

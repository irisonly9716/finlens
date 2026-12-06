---
name: tdd-ac
description: Runs one acceptance criterion from docs/PRD.md (e.g. F5-6) through the strict TDD loop in CLAUDE.md — GitHub issue and branch, decisions recorded in the PRD, red commit, pause for approval, green commit, optional refactor, PR. Use when starting work on a single AC in src/lib/domain/.
argument-hint: "[AC id, e.g. F5-6]"
disable-model-invocation: true
---

# /tdd-ac v2 — one acceptance criterion, strict TDD

Target AC: **$0**. `<feature>` below is the lowercase feature prefix of the id
(`F5-6` → `f5`). `<n>` is the number of the GitHub issue for $0 (step 1).

## Constraints (apply to every step)

- Never edit a test to make it pass. If a test looks wrong, stop and ask the user.
- Touch only the files this AC needs.
- No new dependencies (no `npm install`).
- Domain code in `src/lib/domain/` stays pure, per CLAUDE.md: no I/O, no
  `Date.now()` (time is an argument), missing data returns `null` with a reason
  (`no_data`, `missing_input:<name>`, `zero_denominator:<name>`) — never `0`, never
  throws. TypeScript strict, no `any`, explicit return types on exported functions.
  (The only exception is the temporary red stub in step 5, which throws.)
- Commit messages follow Conventional Commits and mention $0. Every commit body
  contains `Refs #<n>`.
- No real data from memory. Made-up inline inputs are fine, but any value described
  as real SEC data (in a test, a comment or a fixture) must come from a fixture in
  `src/lib/domain/__fixtures__/`. If no fixture has it, stop and ask the user to
  fetch one — SEC requests need their User-Agent.

## Steps

### 1. Issue and branch

1. Find the issue for $0: `gh issue list --search "$0 in:title"`, and pick the one
   whose title starts with `"$0:"`. If there is none, or more than one, stop and ask
   the user.
2. From an up-to-date `main`, create and switch to the branch `ac/<id in lowercase>`
   (`F5-1` → `ac/f5-1`). All commits below go on this branch.

### 2. Understand the AC

Find **$0** in `docs/PRD.md` and restate it in one sentence.
If the id doesn't exist, or the AC is ambiguous (unclear inputs, outputs, or edge
cases), **stop and ask the user** before writing anything.

### 3. Read what it touches

Read the domain code and fixtures this AC touches — `src/lib/domain/`,
`src/lib/domain/__fixtures__/`, and existing tests — using the Glob, Grep and Read
tools (not `cat` or `grep` in Bash). Note the current test count (`npm test`).

### 4. Record decisions in the PRD

Settle the behavior the tests will pin down before writing them: the user's answers
from step 2 and your own choices (names, output shape, ordering, edge cases).
If any of it adds behavior the AC doesn't state, update that AC in `docs/PRD.md`
first and commit it on its own, **before the red commit**:
`docs(prd): <what was decided> ($0)`.

### 5. RED

1. Write the smallest set of failing tests that pin down $0. Every test name starts
   with `"$0: "`, e.g. `"$0: maps item 2.02 to earnings"`. Fixtures are small real
   SEC JSON excerpts in `src/lib/domain/__fixtures__/`.
2. If the module under test doesn't exist yet, add a stub that exports the planned
   names and types, where each function body is
   `throw new Error("not implemented: $0")`. The stub has no logic.
3. Run them (`npx vitest run <file>`). **Every new test must run and fail on its
   own**, for the right reason (missing behavior), not because of a syntax or import
   typo. `Cannot find module` or `no tests` is never a valid red. If a new test
   passes against the stub, fix that test before committing.
4. Show the result as **"N of N new tests fail"**, with each failing test name.
5. Commit only the test, fixture and stub files:
   `test(<feature>): <what the tests specify> ($0) (red)`
6. **STOP.** List the test names and wait until the user says **"go green"**.
   Do not write implementation code before that.

### 6. GREEN

1. Write the minimum code that makes the red tests pass (replace the stub bodies).
2. Before committing, confirm no test file changed since the red commit:
   `git diff <red-commit> -- '*.test.ts' '*.test.tsx'` and
   `git diff --cached <red-commit> -- '*.test.ts' '*.test.tsx'` must be empty. If not,
   stop and ask the user.
3. Run `npm test`, `npm run lint` and `npm run typecheck`. All must pass.
4. Commit: `feat(<feature>): <what now works> ($0) (green)`

### 7. REFACTOR (optional)

Only while tests are green. Re-run `npm test`, `npm run lint` and
`npm run typecheck` after each change; tests are not edited.
Commit: `refactor(<feature>): <what changed>`

### 8. Push and pull request

1. **Ask the user before pushing** the branch.
2. Open a PR into `main` titled after the issue. The body contains `Closes #<n>`,
   lists the docs, red and green (and refactor) commits with hashes, and gives the
   test count before and after.
3. Never merge it yourself. Tell the user to merge it with a **merge commit** (not
   squash or rebase), so the red and green commits stay in `main`'s history.

### 9. Report

End with a short report:
- Commits made (hash + message)
- Test count before and after, and "N of N new tests failed" at red
- The PR link
- Anything the user needs to decide (ambiguities found, follow-up ACs, skipped refactors)

---
name: tdd-ac
description: Runs one acceptance criterion from docs/PRD.md (e.g. F5-6) through the strict TDD loop in CLAUDE.md — red commit, pause for approval, green commit, optional refactor. Use when starting work on a single AC in src/lib/domain/.
argument-hint: "[AC id, e.g. F5-6]"
disable-model-invocation: true
---

# /tdd-ac — one acceptance criterion, strict TDD

Target AC: **$0**. `<feature>` below is the lowercase feature prefix of the id
(`F5-6` → `f5`).

## Constraints (apply to every step)

- Never edit a test to make it pass. If a test looks wrong, stop and ask the user.
- Touch only the files this AC needs.
- No new dependencies (no `npm install`).
- Domain code in `src/lib/domain/` stays pure, per CLAUDE.md: no I/O, no
  `Date.now()` (time is an argument), missing data returns `null` with a reason
  (`no_data`, `missing_input:<name>`, `zero_denominator:<name>`) — never `0`, never
  throws. TypeScript strict, no `any`, explicit return types on exported functions.
- Commit messages follow Conventional Commits and mention $0.

## Steps

### 1. Understand the AC

Find **$0** in `docs/PRD.md` and restate it in one sentence.
If the id doesn't exist, or the AC is ambiguous (unclear inputs, outputs, or edge
cases), **stop and ask the user** before writing anything.

### 2. Read what it touches

Read the domain code and fixtures this AC touches — `src/lib/domain/`,
`src/lib/domain/__fixtures__/`, and existing tests — using the Glob, Grep and Read
tools (not `cat` or `grep` in Bash). Note the current test count (`npm test`).

### 3. RED

1. Write the smallest set of failing tests that pin down $0. Every test name starts
   with `"$0: "`, e.g. `"$0: maps item 2.02 to earnings"`. Fixtures are small real
   SEC JSON excerpts in `src/lib/domain/__fixtures__/`.
2. Run them (`npx vitest run <file>`) and show which fail and why. They must fail for
   the right reason (missing behavior), not because of a syntax or import typo.
3. Commit only the test and fixture files:
   `test(<feature>): <what the tests specify> ($0) (red)`
4. **STOP.** List the test names and wait until the user says **"go green"**.
   Do not write implementation code before that.

### 4. GREEN

1. Write the minimum code that makes the red tests pass.
2. Before committing, confirm no test file changed since the red commit:
   `git diff <red-commit> -- '*.test.ts' '*.test.tsx'` and
   `git diff --cached <red-commit> -- '*.test.ts' '*.test.tsx'` must be empty. If not,
   stop and ask the user.
3. Run `npm test`, `npm run lint` and `npm run typecheck`. All must pass.
4. Commit: `feat(<feature>): <what now works> ($0) (green)`

### 5. REFACTOR (optional)

Only while tests are green. Re-run `npm test`, `npm run lint` and
`npm run typecheck` after each change; tests are not edited.
Commit: `refactor(<feature>): <what changed>`

### 6. Report

End with a short report:
- Commits made (hash + message)
- Test count before and after
- Anything the user needs to decide (ambiguities found, follow-up ACs, skipped refactors)

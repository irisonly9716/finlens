# /tdd-ac changelog

Earlier versions are kept unchanged in `history/`.

## v2 — 2026-12-06

Based on the first run, F5-6 (8-K item categories): red `51692c8`, green `673adc1`.

### 1. Red must run every test

- **What happened:** the red run of `51692c8` failed with
  `Cannot find module './eight-k-categories'`, so the suite failed at import and 0 of
  22 tests ran. We never saw each test fail on its own.
- **What the skill says now:** if the module doesn't exist yet, the red commit also
  adds a stub that exports the planned names and types, with each function throwing
  `new Error("not implemented: $0")`. Every new test must run and fail on its own,
  and the run is reported as "N of N new tests fail". `Cannot find module` and
  `no tests` are never a valid red.
- **Why:** a test that never ran can't show it would catch the missing behavior.
  One import error hides tests that would pass by accident, such as tests that
  assert nothing.

### 2. Record decisions in the PRD

- **What happened:** before `51692c8`, the user answered three questions (multi-item
  8-Ks return every category; unlisted codes and empty items are "other";
  `severity: "high" | "normal"` from the raw SEC `items` string). Claude also chose
  the snake_case category names and the order the categories are listed in. None of
  this went into `docs/PRD.md`; it lived only in the tests and the chat.
- **What the skill says now:** a new step 4. When the user's answers or Claude's own
  choices add behavior the AC doesn't state, that AC is updated in `docs/PRD.md` and
  committed as `docs(prd): ... ($0)` before the red commit.
- **Why:** the PRD is the spec the tests map onto. If decisions live only in the
  tests, the spec drifts from the code, and later sessions (which `/clear` between
  tasks) lose the reasoning.

### 3. Work from the GitHub issue

- **What happened:** `51692c8` and `673adc1` were committed straight to `main`. No
  commit mentions issue #1, and the issue was left open.
- **What the skill says now:** a new step 1 finds the issue whose title starts with
  `"$0:"` and works on a branch `ac/<id lowercase>`. Every commit body has
  `Refs #<n>`. A new step 8 asks before pushing, then opens a PR with `Closes #<n>`
  that lists the red and green commits and the test counts. Claude never merges; the
  user merges with a merge commit (not squash), so red and green stay in `main`'s
  history.
- **Why:** the issues track Sprint 2 progress, so they should close when the work
  lands. The PR goes through CI and review. A squash merge would erase the red
  commit that proves tests came first.

### 4. No real data from memory

- **What happened:** the test file in `51692c8` has a comment saying Apple's
  quarterly earnings 8-Ks carry `"2.02,9.01"`. That came from Claude's memory, not
  from a saved SEC file.
- **What the skill says now:** made-up inline inputs are fine, but any value
  described as real SEC data must come from a fixture in
  `src/lib/domain/__fixtures__/`. If none has it, Claude asks the user to fetch one,
  because SEC requests need their User-Agent.
- **Why:** FinLens promises source-traceable numbers. A "real" value that can't be
  traced to a saved source breaks that promise in the test suite itself, and a
  model's memory can be wrong.

## v1 — 2026-12-06 (`5c2bc53`)

First version. Runs one AC from `docs/PRD.md` through the strict TDD loop in
CLAUDE.md:
- understand the AC (stop and ask if it's unclear)
- read the domain code with Glob/Grep/Read
- red commit, then stop until the user says "go green"
- green commit, after checking with `git diff` that no test changed since red, and
  after tests, lint and typecheck pass
- optional refactor
- a short report

Started by the user only (`disable-model-invocation: true`).

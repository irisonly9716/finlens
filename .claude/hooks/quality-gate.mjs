#!/usr/bin/env node
// Stop hook: before Claude ends a turn with changed code, run lint and the tests
// related to the change. When either fails, exit 2 with the end of its output on
// stderr: Claude Code then keeps Claude working, and Claude reads that output.
//
// - stop_hook_active true: Claude is already continuing because a Stop hook blocked
//   it, so let the stop through (exit 0) instead of looping. CI still runs everything.
// - No changed code file in `git status` (staged, unstaged or untracked .ts, .tsx,
//   .js, .jsx, .mjs, .cjs, .mts, .cts): exit 0 without running anything.
// - Otherwise run `npm run lint` and `npx vitest run --changed --passWithNoTests`
//   (Vitest picks the tests that import the uncommitted files). Both always run, so
//   one report shows every failure.
// - Anything unexpected (input that isn't JSON, git missing, not a repo) lets the stop
//   through: this hook is a fast local check, CI is the real gate.
//
// Windows: npm and npx are .cmd shims, which Node can only start through a shell, so
// they run as fixed command strings with `shell: true` (no input is put into them).

import { spawnSync } from "node:child_process";

const CODE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const TAIL_LINES = 40;
const TAIL_CHARS = 4000;
const CHECKS = ["npm run lint", "npx vitest run --changed --passWithNoTests"];

function tail(text) {
  const lines = text.trimEnd().split(/\r?\n/).slice(-TAIL_LINES).join("\n");
  return lines.length > TAIL_CHARS ? `…${lines.slice(-TAIL_CHARS)}` : lines;
}

function changedCodeFiles(cwd) {
  // -z: NUL-separated, paths unquoted. A rename lists both paths; either can match.
  const git = spawnSync(
    "git",
    ["status", "--porcelain=v1", "-z", "--untracked-files=all"],
    { cwd, encoding: "utf8" },
  );
  if (git.error || git.status !== 0) return null;
  return git.stdout.split("\0").filter((entry) => CODE_FILE.test(entry));
}

function run(command, cwd) {
  const result = spawnSync(command, {
    cwd,
    shell: true,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  });
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}${result.error ? String(result.error) : ""}`;
  return { command, ok: result.status === 0, status: result.status, output };
}

let raw = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  raw += chunk;
});
process.stdin.on("end", () => {
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    process.exit(0);
  }
  if (event?.stop_hook_active === true) process.exit(0);

  const cwd = process.env.CLAUDE_PROJECT_DIR || event?.cwd || process.cwd();
  const changed = changedCodeFiles(cwd);
  if (!changed || changed.length === 0) process.exit(0);

  const failures = CHECKS.map((command) => run(command, cwd)).filter((r) => !r.ok);
  if (failures.length === 0) process.exit(0);

  const report = failures
    .map((r) => `## ${r.command} (exit ${r.status ?? "none"})\n${tail(r.output)}`)
    .join("\n\n");
  process.stderr.write(
    `Quality gate (Stop hook) failed for your uncommitted changes. Fix this before you stop:\n\n${report}\n`,
  );
  process.exit(2);
});

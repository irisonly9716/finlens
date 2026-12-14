#!/usr/bin/env node
// Stop hook: before Claude ends a turn with uncommitted code changes, run lint and the
// tests related to them. When either fails, exit 2 with the end of its output on
// stderr: Claude Code then keeps Claude working, and Claude reads that output.
//
// - stop_hook_active true: Claude is already continuing because a Stop hook blocked
//   it, so let the stop through (exit 0) instead of looping. Claude gets one retry;
//   CI runs everything again before merge.
// - In CI (GITHUB_ACTIONS or CI set): exit 0. The AI review job in CI loads this
//   repo's .claude/settings.json but has no node_modules and makes no edits.
// - The checkout: the git repo of the event's `cwd` (it follows the session into a
//   worktree), else of CLAUDE_PROJECT_DIR (where the session started), whichever has
//   this hook; nothing runs in another repo.
// - No changed code file in `git status` (staged, unstaged or untracked .ts, .tsx,
//   .js, .jsx, .mjs, .cjs, .mts, .cts): exit 0 without running anything. Committed
//   code is CI's job.
// - Otherwise run `npm run lint` and `npx --no -- vitest run --changed
//   --passWithNoTests` (the tests that import the uncommitted files; --no never
//   downloads a package). Both always run, so one report shows every failure.
// - Anything unexpected (input that isn't JSON, git missing) lets the stop through:
//   this hook is a fast local check, CI is the real gate.
//
// Windows: npm and npx are .cmd shims, which Node can only start through a shell, so
// they run as fixed command strings with `shell: true` (no input is put into them).

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const CODE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const TAIL_LINES = 40;
const TAIL_CHARS = 4000;
const CHECKS = ["npm run lint", "npx --no -- vitest run --changed --passWithNoTests"];

function inCi() {
  return process.env.GITHUB_ACTIONS === "true" || ["true", "1"].includes(process.env.CI ?? "");
}

function tail(text) {
  const lines = text.trimEnd().split(/\r?\n/).slice(-TAIL_LINES).join("\n");
  return lines.length > TAIL_CHARS ? `…${lines.slice(-TAIL_CHARS)}` : lines;
}

/** The top folder of the git checkout that contains `dir` and this hook, or null. */
function checkoutWithHook(dir) {
  if (!dir) return null;
  const git = spawnSync("git", ["rev-parse", "--show-toplevel"], { cwd: dir, encoding: "utf8" });
  if (git.error || git.status !== 0) return null;
  const root = git.stdout.trim();
  return existsSync(join(root, ".claude", "hooks", "quality-gate.mjs")) ? root : null;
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
  if (event?.stop_hook_active === true || inCi()) process.exit(0);

  const root =
    checkoutWithHook(typeof event?.cwd === "string" ? event.cwd : "") ??
    checkoutWithHook(process.env.CLAUDE_PROJECT_DIR ?? "");
  if (!root) process.exit(0);
  const changed = changedCodeFiles(root);
  if (!changed || changed.length === 0) process.exit(0);

  const failures = CHECKS.map((command) => run(command, root)).filter((r) => !r.ok);
  if (failures.length === 0) process.exit(0);

  const report = failures
    .map((r) => `## ${r.command} (exit ${r.status ?? "none"})\n${tail(r.output)}`)
    .join("\n\n");
  process.stderr.write(
    "Quality gate (Stop hook): lint or tests fail with the uncommitted changes in " +
      `${root}.\n` +
      "Fix only problems your own changes caused. Never edit a test to make it pass. " +
      "If a test looks wrong, or the failure isn't from your change, tell the user and stop.\n\n" +
      `${report}\n`,
  );
  process.exit(2);
});

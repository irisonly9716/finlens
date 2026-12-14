#!/usr/bin/env node
// PreToolUse hook for the clear-reviewer sub-agent (.claude/agents/clear-reviewer.md).
// The agent's `tools` field can't limit Bash to some commands (a specifier there
// removes the whole tool), so this hook does it: the reviewer may run only read-only
// git and gh commands, and can't change files, commits, branches, PRs or issues.
// The rules and their reasons are in readonly-bash-check.mjs (tested by Vitest).
//
// A blocked call exits 2 with the reason on stderr: Claude Code stops the call and the
// agent reads why. Input that can't be parsed is blocked too (fail closed). If this
// script itself can't run, Claude Code treats that as a non-blocking error, so the
// tests in readonly-bash-check.test.mjs keep it working.

import { ALLOWED_HELP, checkEvent } from "./readonly-bash-check.mjs";

function block(reason) {
  process.stderr.write(
    `Blocked by readonly-bash hook (clear-reviewer is read-only): ${reason}. ${ALLOWED_HELP}\n`,
  );
  process.exit(2);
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
    block("hook input is not valid JSON");
  }
  const reason = checkEvent(event);
  if (reason) block(reason);
  process.exit(0);
});

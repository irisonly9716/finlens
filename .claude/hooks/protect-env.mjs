#!/usr/bin/env node
// PreToolUse hook: keeps Claude away from .env files (they hold secrets).
//
// - Edit / Write: blocks when tool_input.file_path names a file whose name starts
//   with ".env", except ".env.example".
// - Bash / PowerShell: blocks when tool_input.command has a path token naming such
//   a file (".env", ".env.local", "./.env.hooktest", "C:\x\.env"). Words like
//   "process.env" or "$env:FOO" are not path tokens and pass.
//
// Exit 2 with a reason on stderr blocks the tool call; exit 0 lets it through.
// Input that is not valid JSON is let through (exit 0).
// The Read tool is covered by the deny rules in .claude/settings.json.

const ALLOWED = ".env.example";

/** True when the last path segment starts with ".env" and is not ".env.example". */
function isProtectedPath(p) {
  const name = p.split(/[\\/]/).pop() ?? "";
  return name.startsWith(".env") && name !== ALLOWED;
}

/** Splits a shell command into candidate path tokens. */
function pathTokens(command) {
  // Whitespace, quotes, redirections, pipes, separators, grouping, assignment and
  // drive/volume colons all end a path token.
  return command.split(/[\s"'`;|&<>()=,:{}]+/).filter(Boolean);
}

function block(file) {
  process.stderr.write(
    `Blocked by protect-env hook: ${file}. .env files hold secrets; edit them yourself.\n`,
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
    process.exit(0);
  }

  const tool = event?.tool_name;
  const input = event?.tool_input ?? {};

  if (tool === "Edit" || tool === "Write") {
    const filePath = typeof input.file_path === "string" ? input.file_path : "";
    if (filePath && isProtectedPath(filePath)) block(filePath);
  } else if (tool === "Bash" || tool === "PowerShell") {
    const command = typeof input.command === "string" ? input.command : "";
    const hit = pathTokens(command).find(isProtectedPath);
    if (hit) block(hit);
  }

  process.exit(0);
});

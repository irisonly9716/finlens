#!/usr/bin/env node
// PreToolUse hook for the clear-reviewer sub-agent (.claude/agents/clear-reviewer.md).
// The agent's `tools` field can't limit Bash to some commands (a specifier there
// removes the whole tool), so this hook does it: the reviewer may run only read-only
// git and gh commands, and can't change files, commits, branches, PRs or issues.
//
// Allowed: exactly one command, with no shell operators (; & | < > ` $( or a newline
// outside single quotes), that is one of
//   git diff | log | show | status | rev-parse | ls-files | ls-tree | blame |
//       merge-base | grep | cat-file            (no --output, --ext-diff, -O)
//   gh pr view | diff | checks | list, gh issue view | list, gh repo view,
//   gh api <path>                                (GET only: no -X/--method/-f/-F/--input)
// Anything else exits 2 with a reason on stderr: Claude Code blocks the call and the
// agent reads the reason. Input that can't be parsed is blocked too (fail closed).

const GIT_READ = new Set([
  "diff",
  "log",
  "show",
  "status",
  "rev-parse",
  "ls-files",
  "ls-tree",
  "blame",
  "merge-base",
  "grep",
  "cat-file",
]);
const GH_READ = new Set([
  "pr view",
  "pr diff",
  "pr checks",
  "pr list",
  "issue view",
  "issue list",
  "repo view",
]);
// git options that write a file or run another program.
const GIT_BAD_OPTION = /^(--output|--ext-diff|--open-files-in-pager|-O)/;
// gh api options that send data or switch away from GET.
const GH_API_BAD_OPTION = /^(-X|--method|-f|-F|--field|--raw-field|--input)/;

const ALLOWED_HELP =
  "Allowed: git diff/log/show/status/rev-parse/ls-files/ls-tree/blame/merge-base/grep/cat-file, " +
  "gh pr view/diff/checks/list, gh issue view/list, gh repo view, gh api (GET). " +
  "One command per call, no pipes, redirects or command chaining. Use Read, Grep and Glob for files.";

function block(reason) {
  process.stderr.write(
    `Blocked by readonly-bash hook (clear-reviewer is read-only): ${reason}. ${ALLOWED_HELP}\n`,
  );
  process.exit(2);
}

/**
 * Splits a command into words like a POSIX shell does for quotes, and returns
 * null when it finds a shell operator outside single quotes.
 */
function words(command) {
  const out = [];
  let word = "";
  let inWord = false;
  let quote = null; // "'" or '"'
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote === "'") {
      if (c === "'") quote = null;
      else word += c;
      continue;
    }
    // Outside single quotes, command substitution runs even inside double quotes.
    if (c === "`" || (c === "$" && command[i + 1] === "(")) return null;
    if (c === "\n" || c === "\r") return null;
    if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === "\\" && i + 1 < command.length) word += command[++i];
      else word += c;
      continue;
    }
    if (";&|<>".includes(c)) return null;
    if (c === "'" || c === '"') {
      quote = c;
      inWord = true;
    } else if (c === "\\" && i + 1 < command.length) {
      word += command[++i];
      inWord = true;
    } else if (/\s/.test(c)) {
      if (inWord) out.push(word);
      word = "";
      inWord = false;
    } else {
      word += c;
      inWord = true;
    }
  }
  if (quote) return null;
  if (inWord) out.push(word);
  return out;
}

function check(command) {
  const argv = words(command);
  if (argv === null) block("shell operators or unbalanced quotes");
  if (argv.length < 2) block(`not an allowed command: ${command}`);

  const [tool, sub, sub2] = argv;
  const options = argv.slice(2);
  if (tool === "git") {
    if (!GIT_READ.has(sub)) block(`git ${sub} is not a read-only command`);
    const bad = options.find((a) => GIT_BAD_OPTION.test(a));
    if (bad) block(`git option ${bad} writes a file or runs a program`);
    return;
  }
  if (tool === "gh") {
    if (sub === "api") {
      const bad = options.find((a) => GH_API_BAD_OPTION.test(a));
      if (bad) block(`gh api option ${bad} is not a plain GET`);
      return;
    }
    if (!GH_READ.has(`${sub} ${sub2}`)) block(`gh ${sub} ${sub2 ?? ""} is not a read-only command`);
    return;
  }
  block(`only git and gh read commands are allowed, not ${tool}`);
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
  const command = event?.tool_input?.command;
  if (typeof command !== "string" || command.trim() === "") block("no command");
  check(command.trim());
  process.exit(0);
});

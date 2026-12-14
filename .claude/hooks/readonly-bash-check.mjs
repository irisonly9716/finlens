// The rules of the readonly-bash hook (readonly-bash.mjs), kept apart so Vitest can
// test them (readonly-bash-check.test.mjs).
//
// A command passes only when it is exactly one read-only git or gh command that bash
// will run with the same words the hook sees:
// - no newline, and no shell syntax that runs or changes anything: ; & | < > ( ) and
//   backticks, `$` (variables, $(...), $'...'), globs * ? [, braces { }, and ~ at the
//   start of a word. Quoting is allowed; inside single quotes everything is literal.
// - git diff | log | show | status | rev-parse | ls-files | ls-tree | blame |
//   merge-base | grep | cat-file, without options that write a file, run a program or
//   read outside the repository (--output, --ext-diff, --open-files-in-pager,
//   --no-index, -O). Git accepts any unique prefix of a long option (`--op`), so a word
//   that is a prefix of one of those is blocked too; short flags are checked inside
//   bundles (`-nO`).
// - gh pr view | diff | checks | list, gh issue view | list, gh repo view, without
//   -R/--repo; gh api only as `gh api repos/irisonly9716/finlens/...` (endpoint first)
//   and without -X/--method/-f/-F/--field/--raw-field/--input, so it stays a GET on
//   this repository.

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
const GIT_BAD_LONG = ["--output", "--ext-diff", "--open-files-in-pager", "--no-index"];
const GIT_BAD_SHORT = "O";
const GH_BAD_LONG = ["--repo"];
const GH_BAD_SHORT = "R";
const GH_API_BAD_LONG = ["--method", "--field", "--raw-field", "--input", "--repo"];
const GH_API_BAD_SHORT = "XfFR";
const GH_API_ENDPOINT = /^\/?repos\/irisonly9716\/finlens(?:[/?]|$)/;

export const ALLOWED_HELP =
  "Allowed: git diff/log/show/status/rev-parse/ls-files/ls-tree/blame/merge-base/grep/cat-file, " +
  "gh pr view/diff/checks/list, gh issue view/list, gh repo view, " +
  "gh api repos/irisonly9716/finlens/... (GET, endpoint first). " +
  "One command per call; no pipes, redirects, chaining, $, globs or braces (quote such text in single quotes). " +
  "Use Read, Grep and Glob for files.";

/** Characters that bash treats as syntax outside quotes. */
const UNQUOTED_SYNTAX = new Set([";", "&", "|", "<", ">", "(", ")", "{", "}", "*", "?", "["]);

/**
 * Splits a command into the words bash would pass to the program, or returns a reason
 * string when the command uses shell syntax that could change those words or run
 * something else.
 * @param {string} command
 * @returns {string[] | string}
 */
export function splitWords(command) {
  if (/[\r\n]/.test(command)) return "a newline";
  const words = [];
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
    // Outside single quotes `$` and backticks expand, even inside double quotes.
    if (c === "$" || c === "`") return `the shell character ${c}`;
    if (quote === '"') {
      if (c === '"') quote = null;
      else if (c === "\\" && '"\\'.includes(command[i + 1] ?? "")) word += command[++i];
      else word += c;
      continue;
    }
    if (UNQUOTED_SYNTAX.has(c)) return `the shell character ${c}`;
    // Bash expands ~ at the start of a word and after = or : (name=~/x).
    if (c === "~" && (!inWord || "=:".includes(command[i - 1]))) return "a ~ that bash expands";
    if (c === "'" || c === '"') {
      quote = c;
      inWord = true;
    } else if (c === "\\") {
      if (i + 1 >= command.length) return "a trailing backslash";
      word += command[++i];
      inWord = true;
    } else if (c === " " || c === "\t") {
      if (inWord) words.push(word);
      word = "";
      inWord = false;
    } else {
      word += c;
      inWord = true;
    }
  }
  if (quote) return "an unclosed quote";
  if (inWord) words.push(word);
  return words;
}

/**
 * The first option in `args` that is, or abbreviates, a blocked long option, or a
 * short-flag bundle that contains a blocked short flag.
 * @param {string[]} args
 * @param {string[]} badLong
 * @param {string} badShort
 * @returns {string | undefined}
 */
function badOption(args, badLong, badShort) {
  return args.find((arg) => {
    if (arg.startsWith("--")) {
      const name = arg.split("=")[0];
      if (name === "--") return false;
      return badLong.some((bad) => bad.startsWith(name) || name.startsWith(bad));
    }
    if (arg.startsWith("-") && arg.length > 1) {
      return [...arg.slice(1)].some((flag) => badShort.includes(flag));
    }
    return false;
  });
}

/**
 * Null when the command may run, otherwise the reason it is blocked.
 * @param {string} command
 * @returns {string | null}
 */
export function checkCommand(command) {
  const argv = splitWords(command.trim());
  if (typeof argv === "string") return `shell syntax is not allowed (${argv})`;
  if (argv.length < 2) return `not an allowed command: ${command}`;

  const [tool, sub, sub2] = argv;
  if (tool === "git") {
    if (!GIT_READ.has(sub)) return `git ${sub} is not an allowed read-only command`;
    const bad = badOption(argv.slice(2), GIT_BAD_LONG, GIT_BAD_SHORT);
    return bad ? `git option ${bad} writes a file, runs a program or reads outside the repo` : null;
  }
  if (tool === "gh") {
    if (sub === "api") {
      const endpoint = sub2 ?? "";
      if (!GH_API_ENDPOINT.test(endpoint) || /\.\.|%2e/i.test(endpoint)) {
        return "gh api must start with an endpoint under repos/irisonly9716/finlens/";
      }
      const bad = badOption(argv.slice(3), GH_API_BAD_LONG, GH_API_BAD_SHORT);
      return bad ? `gh api option ${bad} is not a plain GET on this repository` : null;
    }
    if (!GH_READ.has(`${sub} ${sub2}`))
      return `gh ${sub} ${sub2 ?? ""} is not an allowed read-only command`;
    const bad = badOption(argv.slice(3), GH_BAD_LONG, GH_BAD_SHORT);
    return bad ? `gh option ${bad} reads another repository` : null;
  }
  return `only git and gh read commands are allowed, not ${tool}`;
}

/**
 * Null when the PreToolUse event may go ahead, otherwise the reason it is blocked.
 * @param {unknown} event the hook input
 * @returns {string | null}
 */
export function checkEvent(event) {
  const input = /** @type {{tool_name?: unknown, tool_input?: {command?: unknown}}} */ (event);
  if (input?.tool_name === "PowerShell") return "the reviewer uses Bash only, not PowerShell";
  const command = input?.tool_input?.command;
  if (typeof command !== "string" || command.trim() === "") return "no command";
  return checkCommand(command);
}

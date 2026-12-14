import { describe, expect, it } from "vitest";
import { checkCommand, checkEvent, splitWords } from "./readonly-bash-check.mjs";

// The clear-reviewer agent's Bash guard (#48). The blocked cases include every bypass
// the first C.L.E.A.R. review of PR #52 found.

describe("readonly-bash: splitWords", () => {
  it("#48: removes quotes like bash does", () => {
    expect(splitWords("git log --format='%h %s' -3")).toEqual(["git", "log", "--format=%h %s", "-3"]);
    expect(splitWords('gh pr view "a b"')).toEqual(["gh", "pr", "view", "a b"]);
    expect(splitWords("git log a\\ b")).toEqual(["git", "log", "a b"]);
    expect(splitWords("git  diff\tHEAD")).toEqual(["git", "diff", "HEAD"]);
  });

  it("#48: keeps shell characters inside single quotes literal", () => {
    expect(splitWords("gh pr view 52 --jq '.body | length > $x'")).toEqual([
      "gh",
      "pr",
      "view",
      "52",
      "--jq",
      ".body | length > $x",
    ]);
  });
});

describe("readonly-bash: allowed commands", () => {
  it.each([
    "git diff main...HEAD",
    "git diff -- CLAUDE.md",
    "git log --oneline -5",
    "git log HEAD~3..HEAD",
    "git log --format='%h %s' main..HEAD",
    "git show HEAD:CLAUDE.md",
    "git status --short",
    "git rev-parse HEAD",
    "git ls-files -s .githooks/pre-commit",
    "git blame -L 10,20 CLAUDE.md",
    "git merge-base HEAD origin/main",
    'git grep -n "server-only" -- src',
    "git diff --no-ext-diff HEAD",
    "gh pr view 52 --json title,body",
    "gh pr view 52 --json body --jq '.body | length'",
    "gh pr diff 52 --name-only",
    "gh pr checks 52",
    "gh pr list --state open",
    "gh issue view 48 --comments",
    "gh repo view",
    "gh api repos/irisonly9716/finlens/pulls/52/comments",
    "gh api /repos/irisonly9716/finlens --jq .security_and_analysis",
    "gh api 'repos/irisonly9716/finlens/contents/CLAUDE.md?ref=main' -H 'Accept: application/vnd.github.raw'",
    "gh api repos/irisonly9716/finlens/issues -i --paginate",
  ])("#48: allows %s", (command) => {
    expect(checkCommand(command)).toBeNull();
  });
});

describe("readonly-bash: blocked commands", () => {
  it.each([
    // Commands that change something.
    "git commit -m x",
    "git push",
    "git branch smoke-test",
    "git checkout main",
    "git stash",
    "gh pr comment 52 --body hi",
    "gh pr review 52 --approve",
    "gh pr merge 52",
    "gh issue create --title x",
    "gh issue close 48",
    // git options that write a file, run a program or read outside the repo,
    // including abbreviations and short-flag bundles.
    "git diff --output=out.txt",
    "git diff --outp=out.txt",
    "git diff --output-indicator-new=x",
    "git grep --open-files-in-pager=sh foo",
    "git grep --op=sh foo",
    "git grep -O foo",
    "git grep -nOsh foo",
    "git diff --ext-diff",
    "git diff --no-index /dev/null secrets.txt",
    "git diff --no-i a b",
    "git -C .. diff",
    "git -c core.pager=sh log",
    // gh api that isn't a GET on this repository.
    "gh api -X POST repos/irisonly9716/finlens/issues",
    "gh api repos/irisonly9716/finlens/issues -f title=x",
    "gh api repos/irisonly9716/finlens/issues -F title=x",
    "gh api repos/irisonly9716/finlens/issues/52/comments -if body=x",
    "gh api repos/irisonly9716/finlens/issues/1 -iX DELETE",
    "gh api repos/irisonly9716/finlens/issues --method=POST",
    "gh api repos/irisonly9716/finlens/issues --raw-field title=x",
    "gh api repos/irisonly9716/finlens/issues --input body.json",
    "gh api user/emails",
    "gh api graphql",
    "gh api repos/other/repo/issues",
    "gh api repos/irisonly9716/finlens-other/issues",
    "gh api repos/irisonly9716/finlens/../../user/emails",
    "gh api repos/irisonly9716/finlens/%2e%2e/%2e%2e/user",
    "gh pr view 1 -R other/repo",
    "gh pr view 1 --repo other/repo",
    // Shell syntax that runs something else or changes the words after the check.
    "git diff && rm -rf x",
    "git diff; touch x",
    "git diff & echo x",
    "git log | head",
    "git diff > x.txt",
    "git diff < x.txt",
    "git log $(rm x)",
    "git log `rm x`",
    'git log "`touch x`"',
    'git log "$HOME"',
    "git diff $x--output=CLAUDE.md",
    "git diff $'\\x2d-output=x'",
    "git diff {--output=x,HEAD}",
    "git diff \\\n--output=x",
    "git diff HEAD\n--output=x",
    "git diff --no-index /dev/null .en?",
    "git diff *",
    "git show [ab]",
    "git diff ~/x",
    "git log name=~/x",
    "git diff (x)",
    "git log 'unclosed",
    "git diff \\",
    // Not git or gh.
    "echo hello",
    "rm -rf src",
    "npm install left-pad",
    "node -e 1",
    "FOO=1 git diff",
    "/usr/bin/git diff",
    "git",
    "",
  ])("#48: blocks %j", (command) => {
    expect(checkCommand(command)).toEqual(expect.any(String));
  });
});

describe("readonly-bash: checkEvent", () => {
  it("#48: passes an allowed Bash call", () => {
    expect(checkEvent({ tool_name: "Bash", tool_input: { command: "git status" } })).toBeNull();
  });

  it("#48: blocks PowerShell and input without a command", () => {
    expect(checkEvent({ tool_name: "PowerShell", tool_input: { command: "git status" } })).toMatch(
      /PowerShell/,
    );
    expect(checkEvent({ tool_name: "Bash", tool_input: {} })).toBe("no command");
    expect(checkEvent(null)).toBe("no command");
  });
});

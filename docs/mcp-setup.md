# Playwright MCP setup

How to reproduce the Playwright MCP server this repo uses, so Claude Code can open
the running app in a real browser, click through it and read the page.

## Prerequisites

- **Node.js** (the repo was set up with Node 26) and npm.
- **Google Chrome** installed. Neither Playwright MCP nor the E2E tests download a
  browser; both use the local Chrome.
- **`.env.local`** with `SEC_USER_AGENT` set. Copy the names from `.env.example` and
  fill in your own values. Without it the dev server cannot call SEC, so search
  returns nothing to check.

## Add the server

Run once from the repo root:

```bash
claude mcp add --scope project playwright -- npx -y @playwright/mcp@0.0.86 \
  --isolated \
  --allowed-origins http://localhost:3000 \
  --output-dir .playwright-mcp
```

PowerShell (one line; the package name is quoted because a leading `@` is
PowerShell's splatting operator):

```powershell
claude mcp add --scope project playwright -- npx -y "@playwright/mcp@0.0.86" --isolated --allowed-origins http://localhost:3000 --output-dir .playwright-mcp
```

| Part | What it does |
| --- | --- |
| `--scope project` | Writes the server to `.mcp.json` in the repo root, so it is committed and shared. (`local`, the default, keeps it private to you on this machine.) |
| `playwright` | The server name. Tools appear as `mcp__playwright__browser_*`. |
| `--` | Everything after it is the command that starts the server, not flags for `claude`. |
| `npx -y` | Runs the package without a prompt to install it. |
| `@playwright/mcp@0.0.86` | Pinned version. `@latest` would run whatever was published last, without review, every time the server starts. |
| `--isolated` | Keeps the browser profile in memory and throws it away when the session ends: no cookies, logins or history from your own Chrome profile, and nothing left behind. |
| `--allowed-origins http://localhost:3000` | Lets the browser load only the local dev server; requests to other origins are blocked. This keeps the agent on the app under test. It is **not a security boundary**: the Playwright MCP README says so explicitly, so don't rely on it to contain an untrusted page. |
| `--output-dir .playwright-mcp` | Where screenshots, snapshots and traces go. The folder is in `.gitignore`. |

## What `.mcp.json` looks like

```json
{
  "mcpServers": {
    "playwright": {
      "type": "stdio",
      "command": "npx",
      "args": [
        "-y",
        "@playwright/mcp@0.0.86",
        "--isolated",
        "--allowed-origins",
        "http://localhost:3000",
        "--output-dir",
        ".playwright-mcp"
      ],
      "env": {}
    }
  }
}
```

Since the file is committed, a fresh clone already has it; you only need the
`claude mcp add` command to recreate it.

## Approve it on the first run

Project-scoped servers don't start until you approve them. The first time you run
`claude` in the repo, it asks about the servers in `.mcp.json`. Choose **"Use this
MCP server"**, not "Use this and all future MCP servers in this project".

Why: `.mcp.json` is a file anyone with commit access can change. Approving all
future servers means that a server someone adds later in a pull request starts on
your machine, running whatever command it names, without asking you. Approving
this one server keeps every new server a separate, visible decision.

## Check that it works

- In Claude Code, run `/mcp`: `playwright` should show as **connected**, with its
  browser tools listed.
- From a terminal:

  ```bash
  claude mcp get playwright
  ```

  It prints the scope (project), the command and arguments, and the status.

## What we used it for

1. With `npm run dev` running, Claude used the Playwright MCP browser to check F1 by
   hand: search by ticker, by name prefix, and an unknown ticker.
2. That check became a Playwright test, `e2e/f1-search.spec.ts` (F1-1, F1-2, F1-3).
3. The test with JavaScript disabled failed: `/search` streamed its results behind a
   `<Suspense>` fallback ("Searching…") that only JavaScript can replace, which broke
   the PRD rule "Search works without JavaScript". PR #6 fixed it by rendering
   `/search` in one response (7 of 7 E2E tests pass, up from 6 of 7).

Run the E2E tests:

```bash
npm run dev        # terminal 1
npm run test:e2e   # terminal 2
```

`playwright.config.ts` reuses a dev server already on port 3000 (and starts one if
none is running), uses the local Chrome (`channel: "chrome"`) and runs with 1 worker,
because every search goes to SEC (≤ 10 requests per second).

## Windows troubleshooting

- **"npm.ps1 cannot be loaded because running scripts is disabled on this system."**
  PowerShell's execution policy blocks the `npm.ps1` wrapper. Call `npm.cmd`
  instead (`npm.cmd run dev`, `npm.cmd run test:e2e`), or use Git Bash or cmd.
- **`/mcp` shows the server as failed.** On native Windows, `npx` is a `.cmd` file
  that Claude Code can't start directly. Remove the server and add it again through
  `cmd /c`:

  ```bash
  claude mcp remove playwright --scope project
  claude mcp add --scope project playwright -- cmd /c npx -y @playwright/mcp@0.0.86 \
    --isolated --allowed-origins http://localhost:3000 --output-dir .playwright-mcp
  ```

  PowerShell:

  ```powershell
  claude mcp remove playwright --scope project
  claude mcp add --scope project playwright -- cmd /c npx -y "@playwright/mcp@0.0.86" --isolated --allowed-origins http://localhost:3000 --output-dir .playwright-mcp
  ```

- **Port 3000 is busy** and Next starts on 3001 instead: the browser is then blocked,
  because `--allowed-origins` must match the port the app is on. Stop whatever holds
  port 3000, or re-add the server with the new origin (for example
  `--allowed-origins http://localhost:3001`). The E2E tests also expect port 3000
  (`baseURL` in `playwright.config.ts`).

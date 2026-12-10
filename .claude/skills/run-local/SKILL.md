---
name: run-local
description: Run the arcade locally and keep it running. Starts the Vite dev server at http://localhost:5173 through the Claude app's preview launcher with a keep-alive runner that restarts Vite if it crashes, and that stops only when Claude closes or the user stops it. Use when the user says "run locally", "start the dev server", "start the game", "bring the server back up", or asks why localhost:5173 is down. Use this instead of the generic dev skill in this repo.
---

# Run the arcade locally

The `dev` configuration in `.claude/launch.json` runs `scripts/dev-keepalive.mjs`, which runs Vite on port 5173
(`--strictPort`, so the URL never drifts) and:

- **restarts Vite** whenever it exits on its own (crash, config error, port briefly taken), after 1 s, backing off to 30 s
  on repeated quick failures and resetting once a run stays up a minute;
- **stops** when the preview pane's Stop is pressed, the Claude app quits, or Ctrl-C is pressed in a terminal;
- **stops** within a few seconds if the process that started it disappears without warning (the app crashes or is
  killed), so it never lingers as an orphan holding the port. It checks whether that process still exists, which
  works on macOS, Linux and Windows.

So the server lives as long as Claude or until the user stops it. Nothing else needs to babysit it: do not poll it,
schedule wakeups, or start a watcher.

Everything here works the same on macOS, Linux and Windows unless a step says otherwise. Shell examples come in a
POSIX form (macOS, Linux, Git Bash) and a PowerShell form (Windows); use the one for the machine you are on.

## Start it

1. Call `mcp__Claude_Browser__preview_list`. If a server named `dev` is already running, reuse it: do not start a
   second copy.
2. Otherwise call `mcp__Claude_Browser__preview_start` with `{ "name": "dev" }`. Never start the server with Bash
   (`npm run dev`, `vite`, `run_in_background`): a Bash-started server is not tied to the app and is not restarted.
3. Confirm it is ready with `mcp__Claude_Browser__preview_logs` (search `ready in`) and, if the page matters,
   `read_page` on the tab `preview_start` opened. Don't search for `Local:`: Vite's colour codes split that word,
   so the search finds nothing even when the server is up.
4. Tell the user in one line: `Running at http://localhost:5173`, and that it restarts itself if it crashes and stops
   when Claude closes or they press Stop in the preview pane.

## When something is wrong

- **`[keepalive] vite exited … restarting` repeating** in `preview_logs`: read the lines above it for Vite's error.
  `Port 5173 is already in use` means another process holds the port (often a Vite started from a terminal or an
  old Bash task). Find it, tell the user what it is, and ask before killing anything you did not start. The runner
  picks the port up by itself once it is free.
  - macOS / Linux: `lsof -nP -iTCP:5173 -sTCP:LISTEN`
  - Windows (PowerShell):
    `Get-NetTCPConnection -LocalPort 5173 -State Listen | ForEach-Object { Get-Process -Id $_.OwningProcess }`
    (or `netstat -ano | findstr :5173` from any shell, then look up the PID in the last column).
- **A config or plugin error** (`vite.config.ts`, `scripts/dev-*.ts`) makes every restart fail the same way. Fix the
  cause; the next restart picks up the fix with no action needed.
- **Missing modules**: run `npm install` only for that error.
- **The page is blank but the server is up**: that is the app, not the server. Check
  `read_console_messages` on the tab.

## Stop it

Only when the user asks: `mcp__Claude_Browser__preview_stop` with the `serverId` from `preview_list`. The runner
asks Vite to stop and forces it after 5 s if it hangs. (On Windows there is no graceful signal, so Node ends Vite
at once.)

## Outside the app

`npm run dev:keepalive` runs the same runner in any terminal (macOS Terminal, PowerShell, Git Bash); Ctrl-C stops it.
Plain `npm run dev` still runs Vite with no restarts.

# Item 6 (bus) — side session notes, reference laptop

Branch: claude/stabilize-bus-ending-29803a (worktree .claude/worktrees/stabilize-bus-ending-29803a), from 6add8d17. Not pushed.

Commits:
- 56febd51 Vegetation fixed: ground cover excluded only on the actual sidewalk/road surfaces (busRoad.ts onBusPaving),
  per-platform and legacy spans. Built-in roots unchanged (3299 roots, same hash, rows 0-4).
- fb3e5281 Departure reproducer: busFarRoute (bus3d.ts) is the painted bus's gate, called from frame3d.ts (one line,
  bus code only, plus its import). Landscape case passes; interior / no-environment cases are `todo` (fail at 9.000 s).
- 82c79b64 Plan doc: item 6 status lines only.

Departure: still open; how a bus leaves a room without a landscape in 3D is a design decision (options in the report).

Evidence (GPU, Edge headless, ANGLE Adreno X1-85 D3D11): .local/bus-look/out/* in the worktree (ignored), sheets s-*.png.
Capture spec: .local/bus-look/look.spec.mjs + playwright.config.mjs (own dev server on 4177).

Machine notes:
- Another checkout's Playwright held 127.0.0.1:4175/4176. A wrapper config moving the ports to 4185/4186 works:
  `import config from './playwright.config.mjs'` and recursively replace /417([56])/ with '418$1' in strings (keep RegExps).
- Plain `development` set, jumpingBusEnding.dev.spec.mjs: "the review page lets the player walk aboard using normal
  controls" fails on 6add8d17 and on the branch alike (status '' instead of 'Riding away'); the other three flake by
  timing in software Chromium (branch run 2 = base: 1 failed, 3 passed).
- Trace comparison needs the base export's node_modules: junction it to a checkout's (and remove the junction, not
  the folder, afterwards).

# Prompt for the session that finishes the stabilization plan

Written by the owner's coordinating session on 14 December 2026, at the owner's request, to start work on another
laptop. The owner points a new session at this file; what follows is the owner's instruction to that session.

---

Get this checkout current with the remote and finish the L.A.B. 3D stabilization plan.

1. Get current: `git fetch origin`, switch to branch `claude/distracted-murdock-1873b6`, fast-forward it to origin,
   and run `npm ci`. If the working tree has local changes, stop and tell me before touching them.

2. Read these before doing anything else, in this order:
   - `docs/jumping-3d-stabilization/handoff.md` (where each item stands, what is left, expected differences and
     known failures, machine setup)
   - `docs/jumping-3d-stabilization.md` (the plan itself; each item's "Pass when" is what done means)
   - the notes and report next to the hand-over in `docs/jumping-3d-stabilization/`
   - `AGENTS.md`, `docs/testing.md`, and the "Where this stands" section of `docs/jumping-3d-perf-laptop.md`

3. Before any new work, establish a baseline on this machine for the merged branch, which has not been tested
   together: `npx tsc -b`, `npm run lint`, `npm run levels:check`, `npm test`, the browser specs in the plain set and
   with `JUMPING_WEBGL=1`, and the plan's trace comparison against `main`. Compare every failure and difference with
   the hand-over's "Expected differences and known failures" and tell me about anything that is not on that list
   before going on.

4. Then do what the hand-over lists under "What is left, in order":
   - The indoor bus departure needs my design choice. Ask me that one question first, with the options from the
     hand-over, and carry on with the rest while you wait.
   - Item 7: write the GPU suite that proves 3D frames are advancing, with the scenes the plan lists, and add the
     same check to `scripts/profile-jumping-level.mjs`.
   - Run `npm run profile:3d-rooms -- --sizes 1280x800@1.5` and then the full run, with nothing else running on the
     laptop, plugged in and cool. Tell me before you start the long run so I can leave the machine alone. Report
     against the bar in `docs/jumping-3d-perf-laptop.md`, and report item 5's cost from clean numbers.
   - The plan's "Final verification and handoff", all of it.

Rules:

- Reproduce a finding on the current revision before changing anything, and keep each fix with its reproducer and
  regression test in its own commit.
- No level-specific physics exceptions, no changes to the simulation's results beyond what the hand-over already
  records, and no art or perspective changes. If a fix needs a design decision, stop and give me the options.
- Type-check with `npx tsc -b`; `tsc -p .` checks nothing here. Stored golden traces are skipped on Windows ARM, so
  use the two-checkout trace comparison.
- You may push completed, checked work to `claude/distracted-murdock-1873b6`. Do not open a pull request and do not
  merge into `main`; I will test first.
- Say plainly what you verified on the real GPU, what by automated replay, and what you could not check. Nobody has
  played any of this by hand at normal speed, so list what I should play myself.

When you are done, update the hand-over and the plan's checkboxes with the evidence, and give me the plan's
completion report for every item.

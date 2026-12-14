# Item 1 (Which Way Is Down), side session, 2026-12-14

- Item 1 was done upstream while this session worked: d83eb31b (pulled into this checkout by the fast-forward to 6add8d17).
  Level layout unchanged; times A 11 / B 20 / C 45 / D 120; new tap-hold route 8.78 s A in the medal fixture.
- Verified here (Windows ARM, Node 26): named test passes, tests/jumping-builtin-medals.test.mjs 20/20, levels:check OK.
- Independent confirmation: my own headless route (same idea, found before seeing d83eb31b) finishes 7.98 s, A.
- Browser (dev server, keyboard events, closed loop on run state, pane hidden so ~12 fps): fresh start to exit 17.05 s, B.
  Crate wedged tilted in the notch (1402, 947) still held the Lift on.
- The dev page reloads itself when the checkout changes (merges here), so in-page helpers vanish; re-inject per call.
- Nothing committed by this session.

## Follow-up checks (on 6add8d17)
- The plan's named test IS "built-in tap-hold route: Which Way Is Down" (the pattern matches only it). Passes.
- Roof-crate recovery works headless with normal inputs: from fresh start stand on the floor crate at its start
  (x 340), jump up-right holding jump >= 25 ticks (10, 0 failed) -> catches the rope at (369, 675); hold Up ->
  hang, mantle onto the ledge at (420, 200); walk right over the blue bridge; jump over the roof crate; push it
  left -> it falls through the blue field onto the Sorter shelf at (502, 420). ~15 s. Scripts in this session's
  scratchpad (roof.mjs, rope6.mjs). From the floor alone the rope is unreachable (810 jumps, best feet y 717,
  rope end 605): recovery needs a crate standing under the rope.
- Short crate: probe by placing the crate in the live run (not saved). At x 1413 (2 short) the wall plate strip
  stays tan, no dust in the shaft, robot doesn't rise; at 1415 strip green, dust, robot rises at once.
- Not possible here: play at normal speed. Pane hidden (1 fps); Chrome extension gets an error page for localhost.

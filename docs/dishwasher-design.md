# Dish Jam

*Everything fits. Can the water get in?*

![A golden mug poised over a teal dishwasher rack with striped plates and upside-down bowls](images/dishwasher-concept.webp)

*One rack up close. This [material study](images/bac-concept-prompts.md#dish-jam) shows the enamel, ceramic glaze and placement cue. The puzzle view below shows both racks together.*

**The brief** is a puzzle game entirely about loading a dishwasher, with
the aesthetic of Bumper Ball. Everything below, including the working
title, is a design proposal. The playtest targets are hypotheses.

The last dish is a little ceramic double dip bowl. One side has a ring of
salsa, the other a thumbprint of guacamole. The whole top rack is empty.
There are seven ways to put it down. **None of them work.**

You set it down anyway. On the lower rack, two saucepan handles stick out
like big brass hoops. You pick up the red pan, turn it end for end and
settle it back between the very same pegs. Two blue jets now line up
inside the bowl. *Clink, clink.*

That's the move to build the game around. A handle takes up space but lets
water through. You can change the fate of a dish without touching it.

## One machine, two racks

Show both racks pulled out, in matching overhead views side by side, with
the counter below. Keep the same edge facing the player on both racks.
Focus one slot and a matching bracket picks out its twin across the divide.
Every dish is visible from the start. Load in any order.

- **Fit.** Each dish belongs to one rack, marked on its counter space.
  Turn in quarter turns. All occupied cells, including handles, must fit
  within that rack and clear its other dishes. The racks can overlap freely
  in plan view. Dishes automatically seat dirty side down.
- **Spray.** This machine has one spray arm under the bottom rack. Model a
  full sweep as one vertical jet per cell. A saucepan body or solid tray
  catches the jet and gets washed there. An empty cell or open loop lets it
  reach the same address upstairs. No sideways splash or timing.
- **Ready.** Every upper well needs its own jet. Count a dish as reached
  only when all its wells receive water. With every dish placed and reached,
  the latch clicks and **Next load** lights up beside the counter. Add it
  to the focus cycle without stealing focus. Leave the board editable.
  No start button, wash sequence, clock or move budget.

### Double Dip · worked load

Start with two empty 3 × 2 racks. Below, load a solid two-cell baking tray
and two saucepans, each a body plus an adjacent loop. Above, load one rigid
pair of side-by-side wells. Adjacency is horizontal or vertical.

The tempting move is to put the handles at opposite ends for a tidy fit.
The salsa and guacamole wells sit at B2 and C2. Drops show where water
passes through the lower rack.

![Turning the red pan moves the jet from A2 to B2, directly under the dry half of the bowl](images/dish-jam-double-dip.svg)

At first, only A2 and C2 pass water. They share no edge, so none of the four
horizontal or three vertical bowl placements can catch both jets.
At B2 the preview shows a broken droplet on the salsa and a short line
ending at the red pan. **“Red pan blocks B2.”** Allow that placement.

Lift the red body at B2, turn twice and move the body left to A2. Its loop
now sits at B2. Both wells light up before you drop. The tray and both pan
bodies get direct spray below, so the drop takes the display from **3/4
reached** to **4/4**. Accept every arrangement that passes the same test.

## In the hands

| Action | Gamepad | Keyboard |
| --- | --- | --- |
| Move one slot or browse counter | D-pad / left stick | Arrows / WASD |
| Lift, place or select | A / × | Enter / Space |
| Turn clockwise around the grabbed cell | X / □ | R |
| Cycle counter, lower, upper | Y / △ | Tab |
| Cancel lift or go back | B / ○ | Esc |
| Undo / redo | LB / RB | Z / Y |
| Pause | Menu / Options | P / Esc when idle |

Picking from the counter jumps to the proper rack. While carrying, Tab or
the top face button toggles between that rack and the dish's own counter
space. Confirm there to put it aside. Allow turns through other dishes
and over the edge while lifted. Stripe conflicts and refuse only the drop.
For every fitting preview, show exactly which wells would gain or lose
spray. Use the same calculation for preview and completion. Mark an open
jet with a drop and a blocked well with a cross. Match the two racks
by address even on narrow screens, where the upper rack sits above the
lower one. Keep the same orientation in both layouts.

Cancel restores the original pose. Each drop, return or whole-load reset
is one reversible edit. Undo while carrying cancels the lift first. Keep
unlimited history through the solved state until the player advances.
Pause on focus loss or controller disconnect, preserve the lift and wait
for held inputs to release on resume. Offer Resume, Reset load and Return
to arcade.

## Give the dishwasher home advantage

Borrow [Bumper Ball's court and scoreboard](../src/games/bumperBall/render.ts).
Sink satin teal tubs into stepped enamel with a rolled metal lip. Give the
red and blue pans different racing stripes, fat dark outlines and little
contact shadows. Make each handle a hollow version of the brass bumper.
Keep the hole big enough to see the jet through it. Set **Loaded** and
**Reached** in bold Trebuchet on the cream scoreboard. Keep the food marks
visible under the droplet symbols.

On a drop, the tines flex and throw a tiny burst of
[contact sparks](../src/games/bumperBall/feedback.ts). Porcelain ticks,
sheet metal *bonks*. Borrow the [crowd's anticipation](bumper-ball-ai.md#crowd-recordings)
for the first winning preview, a swell of rattling rack wheels that resolves
into the latch and the [two rising whistle notes](../src/games/bumperBall/stadium.ts)
played on glasses. Keep ordinary cursor travel quiet.

## First playable

Build one screen and three hand-set loads, all replayable. Stop here to test.

1. **Tea for One** · 2 × 1. One saucepan below, one mug above. A single
   well teaches the difference between the body and the loop.
2. **Double Dip** · 3 × 2. The paired wells teach why openings belong together.
3. **Bake Sale** · 3 × 3. Three pans and a two-cell tray below, a square
   four-well muffin tin above. The one empty lower cell is precious. For
   a tin at A1–B2 leave A1 empty, run loops B1, A2, B2 to bodies C1, A3,
   C2 respectively, and park the tray at B3–C3.

With five new players split between keyboard and pad, aim for four to
predict which well goes dry in Double Dip with sound off, and three to
deliberately save a corner for Bake Sale without a hint. Have each undo
and redo the winning drop. Check the exact poses and indicators return.
Finally ask which move felt clever. If players remember hunting for the
chime more than lining up the handles, revisit the spray view before
adding dishes.

## Where the puzzles can go

After the first three loads, open a page of illustrated dinner menus.
Let the player pick any dinner and keep a stamp for each solved load.
Save unfinished arrangements locally. A perfect load is one that works,
however many times the player moved the pans.

- **Breakfast for Six** gives the player a long row of upper egg cups.
  Commit to a line of jets before packing the pans around it.
- **Taco Night** adds a lower grill plate with a hole in the middle.
  The centre jet passes through, but the plate still occupies that slot.
  Use it to feed a well that no handle can reach from the edge.
- **Potluck** gives the roasting tin two places to fit downstairs.
  Only one leaves the right pattern of jets for an L-shaped relish tray
  upstairs. Start from either rack and work out what the other needs.

For each authored load, check that all pieces can be seated together,
that at least one arrangement also washes everything, and that the new
idea matters. If a player can ignore the grill opening in every Taco
Night layout, give it a different load.

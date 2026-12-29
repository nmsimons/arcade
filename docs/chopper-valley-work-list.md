# Chopper Valley work list

The eight bug fixes are on main. The five smaller suggestions and the playable summer are local changes. [Playing Blackwood](chopper-valley-blackwood.md) covers the player controls. This list records the decisions, the checks behind them and what still needs a human playthrough.

## Decisions to carry forward

- **A summer lasts exactly 60 settled days.** Paying off early secures the helicopter and leaves the rest of the season to play. Jason can stay on as an owner or a hired pilot, or leave with Eddie. Keep the aircraft and the people the pilot knows. No second purchase debt.
- **Earn the helicopter.** Regular work earns a share. The pilot chooses how much extra cash to contribute. Careful flying, ordinary work and occasional side jobs should be enough. Fuel waste, frequent fines and damage should matter. Make the starting debt large enough for the deadline to matter.
- **The valley has one helicopter.** An essential passenger, supply delivery or return ride can turn into a night job. A customer on an optional outing can walk away. Keep a person who needs a way home on the list even if they paid a tourist premium.
- **Emergencies take priority.** Only knowingly ignoring or abandoning a rescue resets that morning. Taking a long time to reach, find, carry or treat someone never fails a rescue. Restart the same day with the same opportunities and opening finances.
- **Give short days more daylight.** Keep ordinary work, exploration and practice leisurely. A long detour for fun consumes normal running costs. Choosing to do paid side work can advance the day, upset customers or leave work for the night. A quicker pilot should be able to fit in more paid work. Waiting indefinitely cannot generate infinite income.
- **Sell holiday flights at a premium.** Include paid aerial photography and stacking lumber among the ways to earn extra money.

## Playable summer

| Work | Local implementation | What to check |
| --- | --- | --- |
| [Blackwood reputation](chopper-valley-reputation.md) | Guest reviews, gifts, referrals, quoted tours, three local businesses and prepaid winter flights. | Compare placing Martin’s order with saving for Bo. Check that a renter can reach First call. Try a night call with an open order and shop with Miho and Ken. |
| [Season](chopper-valley-season.md) | 60 dates, five days off, two parts runs, fifteen rescues and the final ride down. Tuesday mail opens a quieter winter week. | Exact-cent payoff, early title, shortfall confirmation, save and resume on both sides of the last report. |
| [Lost Timber](chopper-valley-season.md#across-the-pass-to-lost-timber) | The last mail train, Evie’s postcards, Ines’s two-day field trip and Vera’s visit to the ticket office. | Fly both ways through the pass. Try both ways of picking up Ines and resume a save during Vera’s visit. |
| [The Old Workings](chopper-valley-blackwood.md#the-old-workings) | The chimney is the only way in and out. Follow the stream down the limestone slope, then take the old rail bed to the cavern. Wade across the shallows to find Sam. | On day 37, leave the chopper hovering and carry Sam back through the shallows. Test a stopped lift, a controlled descent and the rear-seat transfer. |
| [Returning passengers](chopper-valley-summer-playtest.md) | Photos, remembered trips, damage and repairs, searches and optional rides. Practice starts at Kestrel Field. | Compare completed and skipped work. Carry the same save all the way to the final letters. |
| [Ownership](chopper-valley-ownership.md) · [#133](https://github.com/nmsimons/arcade/issues/133) | $12,000. Earn $75 once per day with regular work. Kit previews optional payments, cash after bills and the pace needed. | No share from side work alone. Excess becomes cash. The stamped title retains the original payoff date. |
| [Recovery](chopper-valley-ownership.md#a-playable-recovery-from-anywhere) | Separate $720 operating tab, road manifest, retrieval and duty fuel for the only helicopter. | With empty tanks and a full tab the pilot can still rescue, work and return. Unused duty fuel goes back to Dispatch. |
| [Light, orders and waiting fares](chopper-valley-daylight.md) | 12 active minutes of daylight, two minutes at home after an ordinary finish, 90 seconds of dusk. Optional early sleep. Side work has a separate four-minute budget. | Free exploration costs fuel. Forecast discounts, cancellations and late duties before the pilot commits. Only an outing can cancel. |
| Holiday charters | 50% premium on qualifying leisure work. | Keep medical work, weather, landing and radio fees outside the premium. |
| [Evie’s aerial photographs](chopper-valley-daylight.md#planning-a-photo-route) | Seven briefs, ten subjects, two commissioned prints, an optional angle, practice, retakes, a gallery and the hotel print. Accept from anywhere, including in flight. | Approaching before acceptance saves order time. Check that fuel and pay stay the same and reloading never sells a shot twice. |
| Leon’s crane | Four layouts, three bundles per rack, swinging loads, tighter top row and a straight stack bonus. Leon operates the latches from a safe apron. | Check the footprint before release, recover a poor swing, pause or resume and get paid once. |
| Two routes | Track two jobs, including extra work. Switch by T, D-pad right or the other row. Stable letters link the job board, directions, chart, compass and payment notices. | One bearing for a shared stop. Split on approach. Preserve a held order through a rescue, the next route after payment and both receipts. |
| [Controller menus](chopper-valley-blackwood.md#controller-menus) | Bumpers switch tabs, starting sites, lesson groups and photographs. The sticks navigate and scroll. Triggers page through longer panels. Contextual buttons jump to bookings and payment controls. | Keep the right card in focus across returns. Check held buttons, compact screens, decline and restart prompts, custom payments and pad-only photography. |
| [Night calls](chopper-valley-season.md#the-only-helicopter) | Radio in the dark and a return to the same cabin before morning. Freeze orders and protect waiting customers. | Check escort and carry routes for all four calls, handoff to Sal, restart on confirmed abandonment, and a single settlement. |
| Bo’s workshop | Service announced the previous evening. Drive the SUV to Receiving, pack the yellow case, take it to Bo and wait for clearance. | No free refill. Check all four round trips, a save during fitting and clearance around the rotor. |
| [Fire lookout](chopper-valley-season.md#life-at-the-lookout) | Nate and Fran rotate. Bunk, water and provisions in the watch room, privy on the path below and relief flights. | Preserve ladder access, both approaches, staffing, lunch tins and the final handover. |
| Pepper and sound | Pepper greets guests and remembers where you swim together. The pump follows flow, pressure and tank fill. | Play fetch in the water at the same beach three times and take Pepper back another day. Check moving escorts and boarding. Listen through the opening and shutoff of the valve. |
| Saves | The live save includes orders, costs, people, equipment and settlement. Optional safe stops protect paid work after a safe shutdown. Existing shifts retain their original terms. | Test a crash before and after stopping, then reload. Check manual restarts, night alarms, retakes, continuing as an owner, storage loss and tab conflicts. |

## Smaller design suggestions

These changes are local and separate from the bug-fix release. See the [issue review](chopper-valley-issue-review.md#recommendations-in-order-of-play) for alternatives and checks.

- **#134** Hold the map control for a north-up valley chart. The route and next stop take priority over secondary labels. The small compass still rotates.
- **#136** Free flight resets through Pause. R still retries a crash and keeps its working-day and Training behaviour.
- **#131** Day 1 teaches movement, running and jumping when useful. Training stays in the main menu.
- **#135** The touch-only menu explains how to unlock play with a key or controller button. Controls and Back remain available.
- **#121** Low, Normal and Off control feedback for grip loss, gravel, bumps, collisions, turbine start and touchdown. Steady cruising and hovering stay quiet. **Hardware check open.** The wired Xbox controller stayed silent on the Mac during both the browser and native tests. Try Bluetooth with the in-game Test button.

## Balance checks

Run `node scripts/review-blackwood-summer.mjs --fly --seeds=32` for the [summer comparison](chopper-valley-ownership.md#testing-a-60-day-season). Across 32 schedules the steady reference pilot paid off on days 56–57, or 55–56 with occasional mill work. Essential work alone fell short. This uses 107 measured flight routes plus Hydro flights and models the rest of each shift. Human pacing still needs testing.

- `node scripts/review-blackwood-views.mjs` flies sixteen passenger trips from cold start through drop-off, including Lost Timber, both window seats, both breakfast clearings, both maps and both smoke sources.
- `node scripts/review-blackwood-camera.mjs` flies the seven commissions at two paces. It compares accepting on the pad with accepting over the first subject, prices the entire flight and times the orders through the final exposure even after closing.
- `node scripts/review-blackwood-service.mjs` drives the depot runs and tests the handoff.
- `node scripts/review-blackwood-night.mjs` sets up the evening, answers the call and returns to bed by escort and carry routes.
- `node --test tests/chopperValley*.test.mjs` checks simulation, persistence and the season boundaries. `npm run build` followed by `npm run test:browser -- chopperValley` checks the displayed game and controls.

## Fixes on main and earlier reports

The [issue review and test evidence](chopper-valley-issue-review.md#fixes-and-evidence) covers **#122–129**. [The bug-fix commit](https://github.com/nmsimons/arcade/commit/b5776ca4) addresses building traps, repeated hillside impacts, truck recovery, autosave failures and tab conflicts, people under the skids, pilot-line releases, duplicate fines and frame pacing. The doorway sweep also found and fixed a Valley Produce awning trap. Physical high-refresh display testing remains open for #129.

**#120** could not be reproduced on the current terrain. **#130** was a deliberate rendering tradeoff. **#132** was already resolved. GitHub statuses are unchanged by this review.

Earlier work in this checkout includes leg, arm and head injury presentation and rescues, carrying non-walkers, clearance through doors, visible interiors and matching doors on entry and exit, walking animation and recovery from trapped jumps including log piles. Preserve those paths when adding night work, accessible props, new cargo or extra people. Other threads' changes have separate ownership.

## Questions to settle through play

1. Is Kit’s warning clear before the player risks a fare? Try the third photo on day 3. Compare the price, remaining time to the first discount and the full cancellation warning on a later order.
2. Does a late job feel adventurous or punitive? Try a generator drop after sunset with a first-time pilot.
3. Do connected bookings and varied weeks feel different enough across two seeds and the first month of ownership?
4. Is the route planning reward easy to discover? Evie now takes bookings anywhere. Accepting over the lookout on the quick day 3 run saves 52 seconds and protects $48 of Sylvie’s fare.
5. Does a pilot with savings understand Kit’s advice in the last week? Can they tell how much of the $75 will appear in cash and when they can choose an owner flight?

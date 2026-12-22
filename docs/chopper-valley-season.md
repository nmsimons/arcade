# A season in Blackwood

[Work list](chopper-valley-work-list.md) · [Earning the helicopter](chopper-valley-ownership.md) · [Daylight and paid side work](chopper-valley-daylight.md)

**The season lasts 90 working days.** The valley has one helicopter. Fly it from the first morning, earn a share by doing regular work and decide how much extra to pay each night. Pay it off on or before the last evening to win. Early ownership leaves the rest of the season to play. Win and the valley stays open for a lower-stakes life as an owner.

These are design notes. The current [Blackwood story](../public/stories/blackwood.json) repeats after 12 days. The summer setting, milestones, individual job classifications and dollar amounts below are proposals.

## A summer worth finishing

Try one summer with a beginning, a peak and a last flight. The calendar turns at the evening report. A two-hour rescue takes the same one day as an easy shift. Keep **Day 38 of 90** and the next community event on the board. Leave the flight view clear.

| Days | What changes | A reason to come back |
| --- | --- | --- |
| 1–30 · Opening up | The mill starts shipping, Nate sets up the watch, camp stocks up and the hotel opens rooms. Follow the existing opening with varied local work. | You carried the first filters up. Now someone at the kitchen offers to fill your flask. |
| 31–60 · Peak summer | Guests arrive, suppliers share trips, smoke reports and trail rescues break up familiar work. More people need the same landing sites. | A photograph you took for Evie appears as a postcard in the hotel. |
| 61–89 · Coming home | Crews rotate out, return fares replace outbound bookings, and the last shipments bring equipment back down. | A guest you flew up early in the season remembers the route home. |
| 90 · Last watch | Offer a final ride down from the lookout with the logbook and the last lunch tins. Keep the last report available after dark. | End with the people you served and the aircraft you flew. The season matters even if the helicopter was paid off weeks ago. |

Author the opening, a few connected stories and the finale. Fill the remaining days from compatible requests. Pure random generation loses follow-through. Ninety fixed scripts make the next summer predictable. Repeating the first twelve days verbatim would strand the same hikers seven times.

Choose each morning's requests and weather once. Check locations, capacity, access at night, rescue prerequisites, medical staff and return routes. Carry forward where people and equipment ended up. Give each resident a plausible shift and a break between major incidents. Schedule ordinary days with no incident. Keep earnings and the number of flights in a comparable range across different summers. Save the choices with the morning so that a retry cannot reroll the day. Check complete seasons with different seeds before enabling a loss condition.

## The only helicopter

Separate **what someone pays** from **what happens if they wait**. An expensive outing can fall through. The same person's return from a remote site can be essential.

| Kind of work | If the pilot takes other work | At the end of the day |
| --- | --- | --- |
| Flexible | A customer can ask for a discount or cancel a planned outing after clear notice. Nobody aboard or away from a safe place can be dropped. | Allow a decline or a missed fare. Close unused offers cleanly, without paying them. |
| Essential | A radio reminder sets up a late trip. Supplies, a crew change, the clinic and people counting on a ride home remain available and paid. | Keep the destination staffed, doors usable and guidance active through the night. Offer the route home after delivery. Sleep waits for completion. |
| Emergency | Call out who needs help. Suspend paid detours and hold other bookings. Give the pilot control of making the current situation safe. | Complete the rescue or explicitly choose to give up and restart the morning. There is no arrival or treatment deadline. |

### What counts as ignoring a rescue

1. **A call comes in.** Announce it over the radio and keep it visible on the board. Offer the rescue route without changing the controls or taking the pilot's current approach away. Merely hearing it, taking time to answer or switching the map does nothing destructive.
2. **Make it safe.** Finish a landing or a passenger transfer, set down a sling load, get supplies, refuel, fetch the truck or walk a long way. Freeze side work and preserve its progress. Protect waiting fares and pause any pending switch to night. Keep night if it is already dark. A failed search or a long medical transfer carries no time penalty.
3. **Make intent explicit.** If the pilot tries to start or resume unrelated paid work, sleep through the call or leave an active rescue, offer **Return to rescue** by default and a separate **Ignore call and restart day** or **Abandon rescue and restart day**. Name the patient and show the work that would be lost. Never infer abandonment from distance, elapsed time, losing sight of a patient, changing vehicles, pause, disconnect or closing the game. Keep a patient who was set down available to pick up again.
4. **Finish or restart.** Handing the patient over to Sal resolves the call and restores paused work. Confirmed refusal or abandonment uses the existing morning rollback, including money, fuel, customer states, side orders and the day's share. Preserve earlier days. Existing crash recovery is independent. Save and reload during every phase, including just before the final handoff.

The aircraft must always be available for essential work. At the credit limit, let Bo retrieve or service **this** aircraft and Dispatch cover the necessary fuel against the assignment. Keep road options. Do not invent a relief helicopter, make a player buy fuel with cash they cannot earn or force a reset for being broke. See [recovery](chopper-valley-ownership.md#a-playable-recovery-from-anywhere).

### Check the current calls

The [radio rules](../src/games/chopperValley/daybook.ts) use advance bookings, elapsed simulation time since checking the board, acceptance and completion. Keep those triggers separate from customer patience. Check in before the first paid side order. Before settling, resolve pending required calls, bringing forward a timed report when necessary. Never make a player wait out a timer, skip a patient by going straight to bed or accidentally trigger a failure by opening the report.

| Day | Essential work for the first budget | Emergency | Flexible before commitment |
| --- | --- | --- | --- |
| 1 | Ken's relay and Bo's ride home | — | — |
| 2 | — | Lucia at the pier, after Doug's trip or 45 seconds after check-in | Doug's climb |
| 3 | The logging camp generator | — | Sylvie and Robin's outing |
| 4 | Doug's descent, the filters and Mel's waybill | — | Jo and June's outing |
| 5 | — | Lou in the woods at check-in | Ray's field guide trip |
| 6 | Nate's watch, the toolbox and Fran's smoke check | — | — |
| 7 | Nate's relief and the bolt kit | Joy at the gate, 95 seconds after check-in | — |
| 8 | Sal's rounds and Val's supplies | — | The walking club connection, only if the campers agree they are safe |
| 9 | Sal's return and the binoculars if Robin's trip is accepted | — | Robin's trail drop |
| 10 | — | Robin on the ledge at check-in | Doug's map correction |
| 11 | Evie's delivery and Lou's return from the lake | Doug on Granite crown after Lou gets back | — |
| 12 | Miho's lake reading | Sylvie at South cove after the survey or 45 seconds after check-in | Val's visit |

Once a person or cargo is in the pilot's care, finish the trip. If accepting a flexible job starts another obligation, keep that obligation. On day 9 the binoculars are never requested when the walk is never booked. Day 11's ride cannot be cancelled because it unlocks Doug's rescue. Confirm each dependency in both orders of play and after a reload. Keep the clean-day bonus for a fully served slate. Resolve cancelled or unnecessary work without a false receipt or blocking the evening.

## Life at the lookout

Nate Hart works shifts. The [existing story](../public/stories/blackwood.json) has him label his lunch on day 6, hand over to Fran McKay on day 7 and head home with the wrong tin. He is on watch again on days 9 and 10. The [4.5 by 3.84 metre watch room](../src/games/chopperValley/lookout.ts) has [a radio, fire map, kettle and chair](../src/games/chopperValley/buildings/village.ts). It currently has no bunk or toilet.

- Keep a rota. Take the next observer, drinking water and a food box up together. Bring the tired observer, empties and any repairs down. Staff can use the trail for routine changes. Let the pilot see the handover, leaving someone on watch until the end of the season.
- Try a low folding bunk below the windows, a lidded food locker and a water container beside the kettle. Put a screened privy along the path below the tower, clear of the skids, ladder and both approaches. If a bunk blocks the cabin, put the sleeping space in a small shelter below. Keep the map, radio and all four views usable.
- Check occupied and folded layouts, door swings, climbing, walking at night, carrying a box and switching shifts. Leave room for two people to pass. Keep the lunch-tin mix-up and let the pilot help return the right one. Food gives the flights a purpose without another survival meter.

## Evening 90

After today's duties and operating costs, credit the last earned share and show the exact payment needed. Give the player a chance to pay from savings. Keep **Stay up** as the safe choice if more can be earned. Show **End season without ownership** with the shortfall before confirming a loss. Never auto-end because the sun went down. A missed emergency still replays day 90.

- **Win.** Record the day the balance reached zero. If that was earlier, show the owned aircraft in the remaining reports. Never take back the title. After day 90, offer **Keep flying** with the same aircraft, relationships, home and logbook. Continue with varied work, expenses, ordinary care for passengers and rescue responsibilities. Retire the purchase deadline. Avoid another automatic loan or a second game-over date.
- **Loss.** Show what the pilot earned, what went to running costs and what remained unpaid. Dispatch keeps its aircraft. Keep the season record and offer a fresh season with no carried debt. Keep practice and free flight available. Require a deliberate new start before replacing the save.

The first test is the boundary. Play out early payoff, payment on the last cent, an affordable final balance after saving cash, an actual shortfall, a late delivery on day 90, a rescue restart, a failed write during settlement and resuming on day 91. The calendar must advance exactly once in each successful settlement.

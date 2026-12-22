# Chopper Valley work list

This is the index for the Blackwood issue review and season discussion. Keep decisions here, practical details in the linked notes, and instructions for players in [Playing Blackwood](chopper-valley-blackwood.md). Only the bug fixes below are in the game from this review. The season is a design in progress.

## Decisions to carry forward

- **A season lasts exactly 90 settled days, win or lose.** Paying off early secures the helicopter and leaves the rest of the season to play. A win opens lower-stakes, ongoing procedural play after day 90. Keep the aircraft and the people the pilot knows. No second purchase debt.
- **Earn the helicopter.** Regular work earns a share. The pilot chooses how much extra cash to contribute. Careful flying, ordinary work and occasional side jobs should be enough. Fuel waste, frequent fines and damage should matter. Make the starting debt large enough for the deadline to matter.
- **The valley has one helicopter.** An essential passenger, supply delivery or return ride can turn into a night job. A customer on an optional outing can walk away. Keep a person who needs a way home on the list even if they paid a tourist premium.
- **Emergencies take priority.** Only knowingly ignoring or abandoning a rescue resets that morning. Taking a long time to reach, find, carry or treat someone never fails a rescue. Restart the same day with the same opportunities and opening finances.
- **Give short days more daylight.** Keep ordinary work, exploration and practice leisurely. A long detour for fun consumes normal running costs. Choosing to do paid side work can advance the day, upset customers or leave work for the night. A quicker pilot should be able to fit in more paid work. Waiting indefinitely cannot generate infinite income.
- **Sell holiday flights at a premium.** Include paid aerial photography and stacking lumber among the ways to earn extra money.

## Design and implementation queue

All items in this section are pending. The numbers below are starting points for a playtest. Adjust them against the success tests before treating them as fixed.

| Work | First version to try | How we will know it works |
| --- | --- | --- |
| [Season and ending](chopper-valley-season.md) | One summer, changing work across three months, a final trip and a day 90 settlement | Early payoff continues through day 90. Exact payoff wins. A shortfall gives a clear loss and a new start. A winner can continue on day 91. |
| [Ownership and operating costs](chopper-valley-ownership.md) · [#133](https://github.com/nmsimons/arcade/issues/133) | $18,000 with $75 earned once per paid regular day. Show optional payments, cash after bills and the pace needed | A steady pilot can win without grinding. Work credits alone leave a real gap. No accidental loss at the last report. |
| [Recovery and fuel](chopper-valley-ownership.md#a-playable-recovery-from-anywhere) | Separate optional $720 operating tab, road work, Bo's retrieval and support for vital flights using this aircraft | Zero cash, no fuel, a remote helicopter and a full tab still permit every essential trip and rescue. No extra helicopter or unlimited free fuel. |
| [Daylight and night duty](chopper-valley-daylight.md) | Try 12 active minutes, a two-minute break on an ordinary return and 90 seconds of dusk. Allow early sleep once clear | A four-minute first day leaves time to play. A long search stays safe. Late freight can still be collected and delivered after dark. |
| [Customer patience and extra orders](chopper-valley-daylight.md#repeatable-paid-work) | A few finite orders. Time spent doing them changes what is still available. Forecast consequences before the next commitment | Skill buys an extra order. Free exploration never upsets customers. Only discretionary work can cancel. Reloading cannot refresh the market. |
| [Holiday prices](chopper-valley-daylight.md#what-tourists-buy) | Add 50% to the leisure portion of the quote | A local's scenic outing can qualify. An injured visitor's rescue never does. Avoid doubling weather, landing and radio fees. |
| Photography | Framed, steady views for Evie with distinct subjects, an optional last shot and a real fuel cost | A clean pass counts once. No selling the same image twice. A go-around can be taken safely. |
| Lumber | Leon's mill, short boards, marked bays, placement preview and paid completed stacks. Consider larger loads and a crane later | Usable by road with an empty helicopter tank. No repeated pay for one stack or new log-pile trap. |
| [Dispatch, rescue and access](chopper-valley-season.md#the-only-helicopter) | Mark each job as optional, essential or rescue. Suspend side work, keep passengers safe and make the reset choice explicit | Check all six rescue chains, including calls dependent on earlier jobs. A botched approach, fuel diversion or unanswered radio while landing never counts as abandonment. |
| [Fire lookout](chopper-valley-season.md#life-at-the-lookout) | Keep Nate and Fran's rota. Bring provisions and relief up and the off-duty keeper home. Consider a folding bunk, drinking water, food storage and a privy below | Account for meals, rest and a toilet. Preserve both doors, the map, sightlines, safe ladder access and the lunch tin story. |
| [Seasonal stories and continuing play](chopper-valley-season.md) | Vary requests, availability, weather and follow-ups with the season. Generate compatible jobs around authored events | A familiar route has a new purpose. No duplicate residents, disconnected calls, impossible journeys or automatic repeat of the same 12 days. |
| Saves and migration | Version the season, daily receipts, orders, calls, equipment, ownership, tab and morning checkpoint together | Keep old saves playable. Check restart, conflicts, half-finished rescues, last payments and continued play across reloads. |

## Smaller design suggestions

See the [issue review](chopper-valley-issue-review.md#recommendations-in-order-of-play) for alternatives and acceptance checks. These remain proposals.

- **#131** Give first-use movement, run and jump guidance. Keep training skippable.
- **#134** Name pickup and destination on the expanded map, then add landmarks where they fit.
- **#135** Explain keyboard or controller requirements on touch-first devices. Keep Start available.
- **#136** Confirm a live free-flight restart. Keep instant retry after a crash.
- **#121** Try subtle, optional touchdown and grip-loss feedback on real controllers.

## Balance checks

Run `node scripts/review-blackwood-budget.mjs --fly` for the [budget comparison](chopper-valley-ownership.md#testing-a-90-day-season). Half of each day's surplus, regular bookings and a $72 mill order every six days gave payoff on day 81, or day 88 with extra costs. The script flies reference routes and models the rest of the day. A full 90-day campaign, human playtests and a range of generated schedules are still ahead.

## Local fixes and earlier reports

The [issue review and test evidence](chopper-valley-issue-review.md#fixes-and-evidence) covers **#122–129**. Local changes address building traps, repeated hillside impacts, truck recovery, autosave failures and tab conflicts, people under the skids, parachute deployment, duplicate fines and frame pacing. The doorway sweep also found and fixed a Valley Produce awning trap. Physical high-refresh display testing remains open for #129.

**#120** could not be reproduced on the current terrain. **#130** was a deliberate rendering tradeoff. **#132** was already resolved. GitHub statuses are unchanged by this review.

Earlier work in this checkout includes leg, arm and head injury presentation and rescues, carrying non-walkers, clearance through doors, visible interiors and matching doors on entry and exit, walking animation and recovery from trapped jumps including log piles. Preserve those paths when adding night work, accessible props, new cargo or extra people. Other threads' changes have separate ownership.

## Questions to settle through play

1. How much warning do customers need to give before the player knowingly risks a fare? Try the third photo on day 3.
2. Does a late job feel adventurous or punitive? Try a generator drop after sunset with a first-time pilot.
3. How much of the summer should be authored? Compare a fixed opening and finale with a few recurring family stories and a variable middle.
4. After a win, should the next morning continue the calendar or open the next summer? Either way, keep the ownership and the low stakes.
5. Does paying early feel rewarding enough? Compare ending the $75 share at payoff with paying it in cash for the rest of the season. The budget currently ends the share at payoff.

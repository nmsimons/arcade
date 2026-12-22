# How long is a day in Blackwood?

**Proposal for the [90-day season](chopper-valley-season.md).** Let a pilot practise, hike or take the long way home. Choosing to do paid work on the side can cost a fare and leave a delivery for the night. Only a deliberate decision to ignore or abandon an emergency resets the day for missed work.

Picture day 1. You deliver the relay by road, bring Bo back and get paid four minutes after waking up. The valley stays bright for at least eight more minutes. You could take Evie's camera up, drive over to the mill and help Leon, play with Pepper or go home. There is no countdown and no need to wait at the bed.

## When the light changes

Today [the first paid job](../src/games/chopperValley/daybook.ts) moves residents into their afternoon routines. The final fare warms the light over 14 seconds. Once [the pilot returns to Riverside](../src/games/chopperValley/workingDay.ts) by air, road or on foot, the valley goes dark in 26 seconds. A return fare can put both events on the same frame.

| Option | Why consider it | Tradeoff |
| --- | --- | --- |
| Current rule | The last fare leads straight home | A short trip can use up the entire day. |
| Fixed sunrise and sunset | Predictable schedules | Makes a slow rescue or a long walk a race against darkness. |
| Fixed extra time after the last job | Always leaves a little room | Adds the same wait to a long shift and a short one. |
| Minimum daylight only | Protects a short morning | Returning just past the minimum can still trigger an abrupt sunset. |
| Manual end of shift only | Complete freedom | Easy to miss dusk and the evening routines. |
| Minimum daylight plus a short break at base | Preserves early sleep and a natural evening | Leaves the same time for paid detours regardless of skill. |
| **Minimum daylight with consequences for choosing paid detours** | Skill creates room for another order. An overbooked pilot can work late. | Needs clear notice about customer patience and night work. |

### First version to try

1. **Give everyone at least 12 minutes of daylight.** Count live simulation time from when the pilot can move. Pausing, menus that stop play, loading and time outside the game add nothing. Keep the morning-to-afternoon change on the first regular payment. Offer early sleep once required work is clear.
2. **Let ordinary work take as long as it needs.** An hour enjoying the scenery costs normal fuel and service. It consumes no customer patience. Rescue calls can still come in. Pending regular work holds daylight unless the pilot has chosen paid work that runs into the evening. There is no maximum day length.
3. **Allow two minutes after the first safe return.** Normally, start this break when the pilot first reaches Riverside after clearing required work and completing or declining flexible work. Dusk needs both the break and the minimum daylight. Recheck safe return and no passenger or active order. Leaving home again never renews the break or refreshes orders. Offer **Watch the sunset** at home for anyone who wants to skip ahead.
4. **An overbooked pilot works late.** A warned, paid overrun can bring on dusk after the minimum even when vital trips remain. Show the pending evening and the trip still due. Completing it promptly can beat the dark. A rescue holds the transition until handoff. Never take the controls or skip a landing.
5. **Try 90 seconds of dusk.** Move evening routines once. Keep lights, door and ladder access, pickups, guidance and recipients for essential jobs available through the night. Night noise rates begin at full darkness. Show **Work remaining** at the cabin with the next route. The clock can never force the calendar to roll.

| Ordinary return after the final fare | Dusk today | Proposed earliest dusk | Proposed night |
| --- | ---: | ---: | ---: |
| 4 min | 4 min | 12 min | 13 min 30 s |
| 11 min | 11 min | 13 min | 14 min 30 s |
| 24 min | 24 min | 26 min | 27 min 30 s |
| Still working, no paid overrun | Held | Held | Held |

The steady full [flight budget](chopper-valley-ownership.md) ranges from zero engine minutes on day 1 to about 15 on day 9, before walking and handoffs. Try 8, 12 and 16 minutes with new pilots. Look for a choice of activity after a short day and no pressure to rush ordinary flying.

## What tourists buy

The current [rates](../src/games/chopperValley/story/rates.ts) charge $105 to start a helicopter passenger trip and $120 to start a sightseeing trip. Both add $7 per 100 m and $29 per extra passenger. A slow pass adds $10. There is no separate holiday price. A high fare can already reflect remote landings and radio notice.

**Sell a holiday charter.** Quote 50% extra on the flight, distance, seats and booked passes, rounded once to whole dollars. Keep landing, weather and short-notice fees separate. Show the premium and any flexible booking's waiting terms up front. Honour the agreed quote for a safe go-around, time with a passenger or a diversion to help someone.

| Candidate bookings in the current story | Today | With holiday charter |
| --- | ---: | ---: |
| First pitch / A long walk home | $219 each | $296 each |
| A window seat | $319 | $479 |
| Off the wall | $224 | $291 |
| Two extra rolls | $293 | $395 |
| Two more for the walk | $408 | $508 |
| Back to the tents | $286 | $399 |

Make this a property of the booking. Jo and June live here but their breakfast flight is a special outing. Fran's slow passes to check smoke are work. Doug's $25 trip to correct a map stays local. Rescues, medical help, freight and a casual ride by road never receive a tourist surcharge.

Keeping today's rates costs nothing to explain. Adding $100 per charter has almost the same total effect but treats a short solo lift like a private tour for two. A 50% premium on just the two leisure tours adds $262 per full rotation. On all seven holiday bookings, 25% adds $350, **50% adds $696**, and doubling the eligible part adds $1,390. A blanket 50% on the final quotes adds $986 and pays twice for remoteness. Start with the $696 option. A steady pilot doing the regular 28 jobs collects $596 of it per rotation.

## Repeatable paid work

Offer a few good orders. Start with a $180 photo commission, a $36 additional angle and two mill orders worth $72 each. Give every buyer a distinct reason to need something today. Each order pays once. Try a morning print deadline on some days so doing regular jobs first is safe but might miss a lucrative opportunity. The mill can wait. On recovery duty the guaranteed road manifest takes the place of extra orders.

| Example | Payout | Modelled direct cost | Left after $72 daily bills if done alone |
| --- | ---: | ---: | ---: |
| One rack of two stacks | $72 | $0 | $0 |
| Two racks | $144 | $0 | $72 |
| Two aerial photos, steady route | $180 | $86.94 | $21.06 |
| Three aerial photos, steady route | $216 | $96.80 | $47.20 |

**At the mill.** Leon Cole needs boards stacked for Ruth at the kiln. Start with boards short enough to carry, marked bays and a simple order by length. Show where the next board will rest and whether it fits before release. A completed stack is squared, strapped and collected. Only the finished order pays. Vary rack order, orientation and destination. Leave a clear walking path and keep paid pieces separate from the permanent log piles. Try a yard crane for larger bundles later. A helicopter sling variant needs a separate freight quote and cannot be the only way to earn while grounded.

**In the air.** Evie wants a pair of postcards, Nate needs a view of a firebreak or Miho wants the waterline. Pick up a brief showing the subject and angle. Give each pass a framing cue and automatic shutter when steady. Start with the existing 1.6-second observation and 21 m/s speed ceiling. Require a clear view, room above nearby houses and a different subject or angle for each shot. An optional manual shutter can come later. Review the pair back at Dispatch. A second attempt replaces a frame. A tourist's paid slow pass cannot sell the same shot twice. Suspend camera work during rescues.

### A hidden clock with visible choices

Use one saved total for active paid side work today. Give the pilot a natural cue and the exact money at stake before another commitment. Keep the ticking clock off the main flight display. Offer the time remaining on the board for players who want precision. The times below are test values.

1. **Start on purpose.** Check the board before taking side work. A scheduled customer is waiting whether or not their route is selected. Inform the pilot of the affected customer and the quoted consequence. Only count time on an accepted brief, from signing out the camera at Riverside to securing the last image, or starting a rack at the mill to strapping it. Include retries and detours while on the job. Exclude menus, pause, loading, ordinary activities between orders and rescue interruptions. The flight home still costs fuel. Never let an order be started with a passenger or a load in care.
2. **Until 2 min 30 s**, keep the scheduled quote. Radio a warning before a close call. At the threshold, an affected flexible customer can ask for a 10% discount, rounded once to dollars. Apply it once to that booking. Name the earliest waiting customer at the start of the detour. Never stack hidden penalties across the board. Never penalise an essential trip or a rescue.
3. **With a customer already waiting**, warn explicitly before the next order that can run past closing. For example, “Another rack risks Sylvie's $479 booking. Ray still needs the generator tonight.” Let the pilot return to the trip instead. Only a further commitment made after an explicit warning can cause a cancellation or night duty. A first order that takes an unexpectedly long time can close the market but cannot silently lose the booking.
4. **At four minutes of side work**, close new orders. An accepted one can finish for its quoted price. If a warned gamble runs this long, the discretionary customer may go home. Replace the discount with the lost fare, never charge both. If essential work is outstanding, dusk becomes eligible after the minimum daylight. A pilot already in the air keeps full control. No further time pressure once the market closes.
5. **Reward skill.** Try requiring at least 60 seconds left to start another rack and 30 seconds for an extra photo. A new two-shot route needs 90 seconds left. Skilled pilots can fit more orders. The finite stock of distinct orders also puts a $360 gross ceiling on this example even with perfect play. The prices stay intact. Leave practice available after closing.

Keep one side order active. Abandoning a brief stops future time and retires it for the day. Preserve spent time, pending consequences, credentials for each shot, completed stacks and receipts across reloads. An emergency interrupts without consuming time or forfeiting pay. Resume the order from the last completed stage. A morning restart restores the matching order book and rolls back all revenue. Only a completed daily settlement opens fresh demand. Side orders never trigger story calls, clean-day credit or the $75 share.

### Day 3 · One more angle

Evie needs two postcards before the first regular pickup. Sylvie and Robin are waiting at Town green for the $479 flight. Ray is waiting for a generator. Fly from Riverside over Fire lookout and Dam works. Send the pair now or take a third shot of Mill yard for $36. The [reference pilot](../scripts/blackwood-reference-flight.mjs) flew both round trips. The last shot uses the simulated time at the end of the pass as a proxy. Costs include flying all the way home.

| Route | Last shot | Flying costs | Discount | Extra net for the day |
| --- | ---: | ---: | ---: | ---: |
| Quick, two photos | 1 min 29 s | $62.99 | $0 | $117.01 |
| Quick, three photos | 2 min 18 s | $71.67 | $0 | **$144.33** |
| Steady, two photos | 1 min 52 s | $86.94 | $0 | **$93.06** |
| Steady, three photos | 2 min 50 s | $96.80 | $48 | $71.20 |

The third photo gains the quick pilot **$27.32** and costs the steady pilot **$21.86**. The meaningful choice happens over the dam. Put the projected risk there. After the steady third shot, 70 seconds remain. A 90-second rack would run over. Sylvie could cancel after an explicit warning, and the generator still needs to reach camp, possibly after dark. A return passenger in the mountains would keep their ride.

A pilot who sends the two shots can return to regular work immediately. If the mill is still open afterwards, a quick pilot with 151 seconds left could finish a 75-second rack and start another. With 128 seconds left, a 90-second first rack leaves too little for a second. Rack times are examples to measure. The final landing never races a countdown.

### Other ways to cap earnings

| Option | Strength | Risk |
| --- | --- | --- |
| Block side work until dispatch clears | Simple and safe | Eliminates the choice to risk a booking. Use this only for emergencies and people or cargo in care. |
| One order and a small extra | Easy to price | Little room for skill or route planning. |
| Unlimited work at lower rates | Flexible length | Any positive minimum pays forever. A zero floor hides the cap. |
| Weekly budget | Allows a long session | Can use up several days of opportunities in one morning. |
| Universal clock | Easy to understand | Punishes exploration and learning. |
| **Finite orders and time spent working on them** | A skilled pilot can do a little more without farming forever | Needs readable quotes, progress cues and a way to back out before a risky commitment. |

### What to playtest

Try the fourth-minute return, an hour of flying for fun, the last shot just before and after 2 min 30 s, two visits to the mill, a cancelled trip, a night delivery and a rescue during a side order. Check duplicate photographs, reloading a paid stack, switching vehicles, loading another tab, abandoning a contract and returning to the morning. Make sure a customer cannot strand themselves or suppress a rescue. Record actual minutes to earn a fare, including setup. If everyone spends every morning stacking wood to afford ordinary flying, revisit [costs and earnings](chopper-valley-ownership.md#testing-a-90-day-season).

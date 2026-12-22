# Earning the helicopter in Blackwood

**Proposed balance for [#133](https://github.com/nmsimons/arcade/issues/133).** Fly on the first morning. Start with **$18,000** left to buy out Riverside Dispatch's share. Earn **$75** toward the purchase on each day with at least one completed regular job. Put in more at bedtime when you choose. Finish [all 90 days](chopper-valley-season.md), even if the machine is already yours.

Ninety work credits cover $6,750. The pilot needs another **$11,250**, averaging **$125 per day**. Some days will be lean. A good tourist flight makes up for several. Missing that average on Tuesday has no immediate consequence. At the end of day 90 the remaining balance matters.

The purchase is separate from paying to run the helicopter. There is only one in the valley. A pilot with $0, an empty tank and a full operating tab must still be able to make a rescue and finish essential jobs. Prove that before enforcing a credit limit. This proposal leaves the [current game](chopper-valley-blackwood.md) and saves unchanged.

## The first evening

Ken's relay and Bo's ride back pay $36 each. Take the SUV both ways and finish clean. Kit Ward has the books open at the cabin.

| Daily report | Tonight |
| --- | ---: |
| Started with | $420.00 |
| Fares and clean-day bonus | +$87.00 |
| Rent, food and maintenance | −$72.00 |
| After bills | **$435.00** |
| Dispatch credit toward the helicopter | $75.00 |
| Still to earn | $17,925.00 |

Choose **Keep $435** (default), **Pay half today's profit · $7.50**, **Pay $15** or a custom amount. Selecting half previews **$427.50 tomorrow · $17,917.50 to go**. The $75 goes straight toward ownership. It cannot be spent at the pump. Show an optional line with the average cash needed per remaining day after allowing for future work credits. Nothing is deducted without a choice.

Fly the same route and it can cost more than the two fares bring in. Still earn the $75. Let a learner see the trade before starting the engine. On a local job the briefing can say “SUV or helicopter · $36” and show estimated flying costs on request. Save detailed arithmetic for Kit. A pilot should be able to spend money on the pleasure of flying.

## What the game pays today

Blackwood repeats its 12-day schedule. On the reviewed [story](../public/stories/blackwood.json), 17 advance bookings pay **$3,556** and 15 radio jobs, including six rescues, pay **$3,408**. Missing the radio means missing nearly half the available fares. Bills are $72 a day, $864 a cycle, before engine time, fuel, damage, fines or a tow. Sleeping through six days takes $420 to −$12.

Only days **1, 4 and 6** post a local job up front ($36, $43, $34). Bo's $36 ride follows the relay. Three more local jobs are behind rescues on days 5, 10 and 12. Taking only ordinary local work that unlocks without a rescue pays $149 plus one $15 bonus, a **$700 loss** across a cycle. Even unlocking all seven local jobs would yield only $233 in local fares. A particular rescue might be reachable by road. Nobody's ability to recover should depend on one.

### Flight costs and uncertainty

Two scripted Riverside–Dam works round trips used the working-day flight simulation, including engine starts, shutdowns, an outbound load, Bo aboard on return and two soft landings each. Each leg was about 679 m. The pilot and loads were staged. The controls flew the legs. No repairs or fines applied.

| Day 1, both fares | Engine time | Fuel burned | Refill plus engine service | Profit after bills and bonus |
| --- | ---: | ---: | ---: | ---: |
| SUV | 0 | 0 | $0 | +$15.00 |
| Direct flight | about 116 s | 22.97 L | $53.00 | −$38.00 |
| Slower flight, 30 s holding per leg | about 206 s | 38.03 L | $88.96 | −$73.96 |

The game charges for litres **pumped**. These comparisons replace every litre burned at $1.80 so that consuming the starting 180 L never looks like profit. At 54% collective another minute costs about $18 in fuel and $6 in service. One such minute on each of 49 legs adds about $1,178 per cycle. That is a much bigger lever than a $15 bonus.

Run `node scripts/review-blackwood-budget.mjs --fly` for the [reproducible comparison](../scripts/review-blackwood-budget.mjs). It uses current offers, unlocks, fares, fuel flow and the daily report. Each row takes jobs in story order, uses the road for local work, positions the aircraft for other work and returns it to Riverside. “Board” skips calls, including two days with no advance work. “One” takes the first booking each day, including a call if that is the only way to begin.

| Work over 12 days | Jobs | Engine min | Fares + bonus | Fuel | Engine service | Damage + fines | Net after $864 bills |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| All, quick | 32 | 71 | $7,144 | $1,472 | $428 | $0 | +$4,380 |
| All, steady | 32 | 118 | $7,144 | $2,314 | $709 | $0 | +$3,257 |
| Board, steady | 17 | 74 | $3,571 | $1,457 | $443 | $0 | +$807 |
| One, steady | 12 | 62 | $2,796 | $1,222 | $372 | $0 | +$338 |
| All, slow | 32 | 216 | $7,099 | $3,395 | $1,297 | $475 | +$1,068 |
| Board, slow | 17 | 138 | $3,571 | $2,163 | $827 | $435 | −$718 |
| One, slow | 12 | 118 | $2,796 | $1,840 | $708 | $475 | −$1,091 |

Round each column independently. Across the current and proposed schedules and the photo comparison, the [reference pilot](../scripts/blackwood-reference-flight.mjs) flew 44 distinct itineraries at both speeds in calm air with a standard load. The quick profile uses full forward flight. The steady one targets 16.5 m/s and holds 30 seconds before landing. Both stop over the sights. Allow another minute or two for each rescue or sling job. Slow adds a minute hovering and one idling per leg, a hard landing each flying day and three town fines. A slow pilot who answers calls can come out ahead of a quicker pilot who misses them.

Without `--fly` the script estimates flight time from distance. That overstates the steady full schedule's profit by $381. The direct line to Lake shore crosses a high ridge. Going by the spillway works, at a cost. The longest steady stretch away from Riverside uses about 151 L. The slow one reaches 225 L, leaving just 15 L even from a full tank. Show estimated **fuel to get home** alongside fares. A busy pilot may need a fuel stop or a different order.

These are budgets. Handoffs are simulated, the loss cases assume the work can still be flown and borrowing is checked at night. Crew weights, refuelling trips, actual call timing, weather, lost loads and repeated attempts can change the result. The issue estimated a slow finish of −$1,589. This run ends at **−$670.84** at one slow job a day, including the $420 start. Treat both as warning signs. Neither measures the distribution of human play.

## How to earn it

| Option | What works | Main cost |
| --- | --- | --- |
| Save cash to buy outright | One familiar balance and a big purchase | Tempts players to avoid flying or buying fuel. Losing money loses visible progress. |
| Fixed instalments, interest or repossession | Pressure and a clear due date | Early mistakes compound. A pilot can miss a rescue to protect tomorrow's payment. |
| One combined loan for title and operating costs | Few numbers on screen | Buying fuel moves the finish line. A new pilot starts in debt and could already be at the limit. |
| A fixed number of shifts or a mission checklist | Accessible at any skill level | Earnings have little purpose. Required missions can force a route or a rescue. |
| **Earn a share through work and make optional payments** | A good road day counts, efficient flying accelerates ownership and a tough day never erases earned shares | Requires two clearly named amounts. Show the operating tab only when relevant. |

Prototype one award per day with a completed regular booking, regardless of job count, transport or clean-day bonus. Count ordinary rescues. Exclude practice, replays of the same settlement, emergency cover and subsidised recovery shifts. Cash from side orders can still buy the helicopter outright. No streaks. Dispatch's $3,000 is the remaining stake. Kit keeps both accounts. Bo Ward looks after the machine.

## Testing a 90-day season

The [budget script](../scripts/review-blackwood-budget.mjs) uses seven rotations of the existing jobs plus days 1–6. This is a way of testing a price before authoring a summer. Use the numbers as a comparison and rerun with real seasons. The [duty list](chopper-valley-season.md#check-the-current-calls) has three playable workloads per rotation.

- **Essential** covers 23 jobs, including all six emergencies. Robin's optional hike never starts, so there is no binoculars call.
- **Regular** covers 28 jobs. Take all 17 advance bookings, rescues and essential follow-ups. Leave four discretionary radio trips. The current fares and bonus give $6,592 against $2,903.13 of flying costs and $864 of fixed bills at steady pace.
- **All** covers 32. The earlier board-only, one-job and road-only cases describe the current game. They would miss duties in this design.

Include the proposed [holiday prices](chopper-valley-daylight.md#what-tourists-buy). Occasional side work means one $72 mill order after duties every sixth day, 15 orders for $1,080 over the season. Assume the pilot chooses half of each day's positive surplus. Leave at least the $420 operating reserve after bills, fuel replacement and repayments. A final payment from savings is always a choice.

| At $18,000 | No side work | With occasional mill work | With mill work and extra costs |
| --- | ---: | ---: | ---: |
| Regular, steady | Paid day 83 | **Paid day 81** | Paid day 88 |
| Regular, quick | Paid day 69 | Paid day 68 | Paid day 71 |
| Essential, steady | Can pay $3,023.99 at close | Can pay $2,483.99 at close | Can pay $3,365.81 at close |
| All, steady | Paid day 76 | Paid day 75 | Paid day 80 |
| All, quick | Paid day 64 | Paid day 63 | Paid day 65 |
| Regular, slow with repeated incidents | Short $1,558.24 | Short $478.24 | Short $4,374.30 |

“Can pay” means there is enough spare cash to finish buying the aircraft while retaining $420. “Short” is the gap after using that spare cash. The extra-cost case adds 10% to fuel and engine service, a $35 noise fine and lost bonus on day 2, and a $20 hard landing on day 7 of each rotation. The slow case already incurs repeated damage and town fines. Those assumptions describe waste and mistakes, never time spent carefully walking a patient home.

**Why $18,000?** The original $3,000 clears from work credits alone in 40 days. $15,000 clears on day 68 on the steady regular schedule with occasional stacking. At $20,000, the same pilot reaches the last report with $17.93 still due. At $22,000 that becomes $2,017.93. $18,000 keeps a margin for learning while rewarding good routes. At today's prices, a steady regular pilot doing no mill work needs an $846.93 final payment. With the holiday premium, the same pilot pays off a week early.

Keep the payment choices meaningful. On the benchmark with occasional stacking the pilot can put all available surplus toward the chopper and finish on day 50, choose half and finish on day 81, keep pace with a cumulative $200 per day including shares and finish on day 90, or save cash for the final $11,250. An early payer gives up some future work credits in return for certainty. Show this tradeoff on the report. Never charge more than the remaining balance. Settle operating debt first. Keep fuel provision in the preview and charge fuel once, at the pump.

**Does the starting day matter?** Starting the same steady regular budget at each of the 12 points in the rotation gave payoff on days 80–82 with occasional mill work, or 86–88 with extra costs. This tests how the last six days fall. It cannot predict how a newly generated summer will play.

At payoff, Kit hands over the registration and Bo puts the pilot's name on the hangar board. Keep the moment in the logbook and mark the helicopter as owned on future reports. Running costs remain. Flight handling, payload, qualifications and rescue access stay the same. Keep the rest of the season's stories and the [last evening](chopper-valley-season.md#evening-90).

## Borrowing, with a way to say no

Use a separate **Dispatch tab** with a $720 limit. No interest or penalty fees. Each quote shows cash, the exact advance or maximum authorised, remaining room and the consequence of using the last dollar. At $360 the one-job slow run on today's fares hits the ceiling on day 8. At $720 it hits on day 14, and at $1,800 on day 26. Raising the ceiling delays a loss without teaching a way out. $720 covers a $432 full tank, a $120 retrieval and $72 fixed bills with $96 left. That is a starting stress test, never a promise about the next flight.

1. **Before takeoff.** Show a small forecast in the board and at the pump if tonight's bills or returning to reserve look tight. Offer a route by road, a recovery shift or practice. Make training easy to find. Try this before discounted early fuel, which hides the real cost and can create a sudden price jump.
2. **At the pump.** Stop flow when the next increment exceeds cash. Offer **Stop** or **Borrow up to $X for Y L**. Meter only what flows. Stop on release, a full tank or the authorised limit. Round cumulative pump cost in cents. A reload cannot restart the flow or extend the authorisation. Warn before a fill that would ground the aircraft. Offer a smaller fill.
3. **During flight.** Charge fines from cash as far as it goes. Itemise any unpaid amount on the report alongside repairs. Never interrupt control, stop an engine or make a loan decision in the air. Let the pilot finish a live transfer safely.
4. **At bedtime.** Show fares, bonus, actual fuel purchases, fines already paid, bills due, repayment and tomorrow's cash in that order. Offer **Stay up**, **Borrow $X** for only the shortfall if it fits, or **Work it off**. Confirm a tow separately. Declining an advance creates no loan. Hold an unpaid invoice for road duty and park the aircraft. At the cap, skip the impossible loan option.
5. **Repayment.** Earmark 25% of paid fares. Settle once at bedtime, capped by the tab and positive surplus after costs. On the first SUV day the cap is $15, even though a quarter of fares is $18. Permit early repayment from spare cash. Show the full amount of each fare and the actual repayment. Avoid borrowing back money just collected.

### A playable recovery from anywhere

At the limit, suspend discretionary starts and fuel purchases once safely parked. The pilot still has essential work. A road shift can restore purchasing power but cannot substitute for getting a patient off the mountain.

- **Always reachable.** Radio Dispatch from any location. Bo brings tools and fuel by road where possible. Offer a supported retrieval back to the pad with a safe route for the pilot, people and equipment if the aircraft is inaccessible. A roadless site needs a recovery scene or time skip using the same aircraft. Never duplicate it. Grant access to the SUV and clear the pad even if the truck is stuck. A patient in care stays with the pilot. Never strand someone or silently finish the rescue.
- **Support essential flying.** Dispatch guarantees the fuel and service needed for an active rescue or mandatory leg and the safe return. Allow a fuel stop and another attempt. Track supplied litres separately, reconcile actual use against the job's proceeds, remove unused loan fuel on return and record any uncovered duty costs on the service account. Protect privately purchased fuel. A waiting call alone supplies nothing. Pause discretionary paid work until the obligation is met. Keep existing emergency fine exemptions. No other pilot takes over.
- **A paid road shift.** Offer a reserved manifest once on a recovery day. Take groceries, parts and mail between Riverside, town, Hydro and the depot. Preserve emergency interruptions and resume at the next unpaid stop. Four $36 stops and $72 district cover guarantee $216 before fixed bills. Replace optional side work for this day. Use a top-up to the guarantee if regular work has already generated net proceeds. Never duplicate proceeds, the clean-day bonus or the ownership credit. Regular duties count for the daily share, the subsidy alone does not.
- **Show the way back.** In the floor case $216 leaves $144 after bills. Earmark $54 for the tab and keep $90. Reopen discretionary flight after current invoices are settled and at least $100 of credit is free. Two shifts leave **$180 cash and a $612 tab** from a $720 tab with no other arrears. That buys 100 L, 40 L above reserve. Show the next job's fuel forecast before departure.
- **Get home without compounding the debt.** Include a run for Bo and his equipment in the manifest in lieu of the $120 tow, preserving fuel already aboard. Paying for a tow instead takes four shifts from zero to afford both tow and 100 L. Where unavoidable costs exceeded the cap, settle those invoices ahead of tab repayment and forecast the extra shifts. Never require a future shift for today's essential flight. On day 90, show the actual remaining choices before any settlement.

Discounts at the pump alone do little for a stranded pilot. Unrestricted free fuel with an unanswered call invites abuse. A credit limit without an exception for service work can make a day impossible. A replacement aircraft or a second rescue crew would break the premise. Play the recovery route first.

## Saves and proof before release

- **Old days.** Preserve a legacy save without imposing a retroactive deadline or purchase debt. Offer a fresh season as a deliberate choice. Keep existing jobs, cash, fuel, aircraft location and logbook intact. If importing a negative legacy balance into continued play, offer a clear conversion or a work-off route, with no interest or immediate inability to rescue.
- **One settlement.** Store versioned cents, paid stops, confirmed advances, credit awarded, title and the receipt with the morning checkpoint. Reconcile a live day against the opening balance and payments already made. Never count an old fuel purchase or fine twice. Commit the next morning and settlement together. On a write error keep the report for retry. Recheck tab conflicts. Restart or a bad dream undoes only this morning's changes. Free flight, training, other regions and story previews stay independent.
- **Test the exit first.** Start each of the 12 mornings at the cap, with no fuel, the aircraft beyond hose reach and the truck blocking the pad. Also test a remote pilot, a patient, an interrupted shift, a refused advance, an exact last cent, a partial fill, a full tank and a negative legacy save. Require recovery within two completed shifts with Bo's run and no extra arrears, including across day 12. Test an owned aircraft and a final instalment during a save failure.
- **Tune against players.** Measure actual engine time, refill stops, lowest cash, calls missed, first loan, forced duty, time back in the air and payoff day across complete seasons. Test multiple job orders, weather, side jobs taken late and new pilots. Aim for ordinary flying and occasional side work to be enough, with a margin for some damage. Never require repeated mill work to stay afloat. Distinguish missing the payment by choice from lacking any way to pay.

Prototype the report and ledger first. Play the zero-cash rescue route next. Enable borrowing, credit restrictions and season endings together only after testing recovery, migration and the final settlement.

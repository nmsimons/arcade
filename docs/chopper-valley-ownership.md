# Earning the helicopter in Blackwood

**Local implementation of [#133](https://github.com/nmsimons/arcade/issues/133).** Fly on the first morning. Start with **$12,000** left to buy out Riverside Dispatch’s share. Earn **$75** on each day with at least one completed regular job. Dispatch applies this to the purchase first and pays the excess in cash. Put in more at bedtime when you choose. Finish [all 60 days](chopper-valley-season.md), even if the machine is already yours.

Five days off leave 55 potential credits worth $4,125. The pilot needs another **$7,875**, averaging about **$143.18 per working day**. The evening report shows the changing pace for the remaining roster. A lean day carries no immediate purchase penalty. The balance on the last evening matters.

The purchase is separate from operating costs. There is only one aircraft. Dispatch has a recovery route for a pilot with $0, an empty tank and a full tab.

## The first evening

Ken's relay and Bo's ride back pay $36 each. Take the SUV both ways and finish clean. Kit Ward has the books open at the cabin.

| Daily report | Tonight |
| --- | ---: |
| Started with | $420.00 |
| Fares and clean-day bonus | +$87.00 |
| Rent, food and maintenance | −$72.00 |
| After bills | **$435.00** |
| Dispatch credit toward the helicopter | $75.00 |
| Still to earn | $11,925.00 |

**Keep cash** is the default. **Suggested** puts $9 toward the helicopter, leaving **$426 tomorrow** and **$11,916 to go**. Kit suggests up to 60% of the day’s surplus after tab repayment, preserving $420 in operating cash. Use the slider for an exact amount.

Fly Bo home by helicopter on day 1 and Dispatch pays an extra **$100** for the check flight. A flight with the relay alone earns no check-flight fee. The SUV saves fuel and engine time. Either way, a regular job qualifies for that day’s $75.

The [reference flight](#testing-a-60-day-season) took 3 minutes 25 seconds on the engine and used 37.47 L. After replacing the fuel and paying for engine time, flying left **$12.04 more** than driving. With the suggested $16.22 payment, that means $430.82 in cash and $11,908.78 to go. A slower approach can use up the difference.

If you owe $25 when a working day begins, the report shows $25 applied to the title and $50 earned in cash. Every subsequent working day pays the full $75 in cash, even after day 60. A free day spent solely on side work earns no share. On day 60 Kit shows the balance and offers **Pay off** whenever affordable, including the last cent. A partial payment that would lose the helicopter requires separate confirmation.

## Reference costs before the season

The next two sections preserve the earlier comparison of financing options against the original 12-day story. For the current schedule and payment rule use [the summer comparison](#testing-a-60-day-season).

The original Blackwood game repeats its 12-day schedule. On the reviewed [story](../public/stories/blackwood.json), 17 advance bookings paid **$3,556** and 15 radio jobs, including six rescues, paid **$3,408**. Missing the radio meant missing nearly half the available fares. Bills are $72 a day, $864 a cycle, before engine time, fuel, damage, fines or a tow.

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

Prototype one award per day with a completed regular booking, regardless of job count, transport or clean-day bonus. Count ordinary rescues. Exclude practice, replays of the same settlement, emergency cover and subsidised recovery shifts. Cash from side orders can still buy the helicopter outright. No streaks. Kit keeps both accounts. Bo Ward looks after the machine.

## Testing a 60-day season

Run `node scripts/review-blackwood-summer.mjs --fly --seeds=32`. The [summer simulation](../scripts/review-blackwood-summer.mjs) uses the actual calendar, quotes, share, suggested contribution and settlement logic. It measures 97 distinct routes with a calm-air pilot plus [Ken’s high-line flights](../scripts/blackwood-reference-line.mjs). It includes replacement fuel and adds two minutes of running costs for each sling or rescue. Local work goes by road. Add `--check-flight` to fly the opening day, or `--json` for daily receipts and the early and late payoff comparisons.

Add `--extra-minutes=3` to charge three extra minutes of engine service and fuel at 11.06 L/min on flying days. With `--fly --seeds=12` on the shorter roster, all twelve regular pilots could still finish from savings with $61.27–$410.24 left. At six extra minutes all twelve fell short by $3,786.85–$4,099.16. This assumes rent at Riverside, no workshop purchases and no use of the free cabin. Moving at the end of day 30 saves $1,302 across 31 nights including that evening.

On one recorded passenger route, pausing in flight for every headset exchange would add about 371 seconds across the summer. Charging that as extra engine time on top of the three minutes per flying day cost $148.63. Six of the twelve could then buy at Riverside, or all twelve after a day 30 move. Replies work in motion. Check actual reading time with slower pilots.

The pilot takes bookings in listed order and declines optional radio outings. Road work, the time spent searching, photography, passenger transfers, time on foot and weather are simplified. The pilot budgets fuel consumed over the day without simulating trips to the pump. The comparison uses the 60% rule mechanically even on the last evening, when the game offers the pilot a final choice.

| Work across 32 seeds | Titles using the rule alone | Payoff date or remaining balance | Could finish from savings |
| --- | ---: | --- | ---: |
| Regular work | 0 | $410.83–$784.55 outstanding | 32 |
| Regular work and a $72 rack every sixth date that has duty | 0 | $22.03–$395.75 outstanding | 32 |
| Same, 10% more fuel and engine time, one road landing and one hard landing every 12 days | 0 | $1,042.84–$1,403.50 outstanding | 32 |
| Essential work only | 0 | $4,867.49–$5,071.80 outstanding | 0 |

With only essentials, pilots finish $3,183.17–$3,532.69 short even after using all savings. Regular work leaves $3,973.76–$4,625.63 once the aircraft is paid for. Spending everything above the $420 reserve buys the machine on days 45–47. Saving up until day 60 gives the same final cash for the same work. The script checks each daily share plus cash payment and reconciles the title balance and cash ledger to the cent.

In summer 7 the full roster on days 36 and 52 uses about 180 L and 199 L respectively. Check fuel before taking a long final job. Try **Dispatch help → Turn off safe stops** when comparing how much a crash costs a new pilot. See the [playtest guide](chopper-valley-summer-playtest.md).

### Original price comparison

The following design experiment used a repeating schedule, a different payment rule and no days off. It explains the choice of $18,000. Use the table above to tune the playable summer.

The [original budget script](../scripts/review-blackwood-budget.mjs) used seven rotations plus days 1–6 to test a price before authoring the summer. It compared three workloads per rotation.

- **Essential** covers 23 jobs, including all six emergencies. Robin's optional hike never starts, so there is no binoculars call.
- **Regular** covers 28 jobs. Take all 17 advance bookings, rescues and essential follow-ups. Leave four discretionary radio trips. The current fares and bonus give $6,592 against $2,903.13 of flying costs and $864 of fixed bills at steady pace.
- **All** covers 32. The earlier board-only, one-job and road-only cases describe the current game. They would miss duties in this design.

Include the proposed [holiday prices](chopper-valley-daylight.md#what-tourists-buy). Occasional side work means one $72 mill order after duties every sixth day, 15 orders for $1,080 over the season. Assume the pilot chooses half of each day's positive surplus. Leave at least the $420 operating reserve after bills, fuel replacement and repayments. A final payment from savings is always a choice.

| At $18,000 | No side work | With occasional mill work | With mill work and extra costs |
| --- | ---: | ---: | ---: |
| Regular, steady | Paid day 83 | **Paid day 81** | Paid day 88 |
| Regular, quick | Paid day 69 | Paid day 68 | Paid day 71 |
| Essential, steady | Can pay $3,023.99 at close | Can pay $2,483.99 at close | Can pay $3,380.55 at close |
| All, steady | Paid day 76 | Paid day 75 | Paid day 80 |
| All, quick | Paid day 64 | Paid day 63 | Paid day 66 |
| Regular, slow with repeated incidents | Short $1,558.24 | Short $478.24 | Short $4,614.30 |

“Can pay” means there is enough spare cash to finish buying the aircraft while retaining $420. “Short” is the gap after using that spare cash. The extra-cost case adds 10% to fuel and engine service, a $65 road landing fine and lost bonus on day 2, and a $20 hard landing on day 7 of each rotation. The slow case already incurs repeated damage and town fines. Those assumptions describe waste and mistakes, never time spent carefully walking a patient home.

**Why $18,000?** The original $3,000 clears from work credits alone in 40 days. $15,000 clears on day 68 on the steady regular schedule with occasional stacking. At $20,000, the same pilot reaches the last report with $17.93 still due. At $22,000 that becomes $2,017.93. $18,000 keeps a margin for learning while rewarding good routes. At today's prices, a steady regular pilot doing no mill work needs an $846.93 final payment. With the holiday premium, the same pilot pays off a week early.

Keep the payment choices meaningful. On the benchmark with occasional stacking the pilot can put all available surplus toward the chopper and finish on day 50, choose half and finish on day 81, keep pace with a cumulative $200 per day including shares and finish on day 90, or save cash for the final $11,250. An early payer gives up some future work credits in return for certainty. Show this tradeoff on the report. Never charge more than the remaining balance. Settle operating debt first. Record fuel at the pump and settle it once with the evening bills.

**Does the starting day matter?** Starting the same steady regular budget at each of the 12 points in the rotation gave payoff on days 80–82 with occasional mill work, or 87–88 with extra costs. This tests how the last six days fall. It cannot predict how a newly generated summer will play.

At payoff, Kit hands over the registration and Bo puts the pilot's name on the hangar board. Keep the moment in the logbook and mark the helicopter as owned on future reports. Running costs remain. Flight handling, payload, qualifications and rescue access stay the same. Keep the rest of the season's stories and the [last evening](chopper-valley-season.md#evening-90).

## Borrowing, with a way to say no

The separate **Dispatch tab** has a $720 limit with no interest. That covers a $432 full tank, a $120 retrieval and $72 fixed bills with $96 left. The [ledger](../src/games/chopperValley/season.ts) keeps invoices, cash and ownership separate.

1. **At the pump.** Meter fuel against the opening balance. Same-day fares and fines don’t change this limit. **Dispatch help** can authorise additional fuel. A reload stops the flow and clears the unused authorisation.
2. **During flight.** Record fines, repairs and service for settlement. The pilot retains control and can finish a live transfer.
3. **At bedtime.** Settle income and expenses together. Apply the pump advance only to fuel still uncovered by opening cash and earnings. Choose whether to borrow for the rest, up to the cap. Outstanding invoices come out of the next available funds. A tow requires a separate choice.
4. **Repayment.** Earmark up to 25% of paid fares and side income, capped by the outstanding tab and surplus after costs and invoices. The first SUV day repays at most $15 even though a quarter of fares is $18. An optional extra payment can clear the tab earlier.

### A playable recovery from anywhere

[Dispatch help](../src/games/chopperValley/dispatchHelp.ts) is available from the board. At the limit, keep essential work accessible and restrict outings.

- **Recovery.** Shut down and return the hose or release a suspended load. Bo can bring the same helicopter and the pilot back to Riverside. See passengers off first, put down any carried load and move a loaded SUV clear of the pad. Empty SUV recovery is also available. A manifest covers one retrieval. Otherwise it costs $120.
- **Essential flying.** Accept the required flight or rescue first. If fuel drops below reserve and a normal refill is unavailable, land and shut down. Dispatch can supply up to 100 L for duty and the safe return. Charge for what the pilot uses. Unused duty fuel goes back to Dispatch at base. Protect privately purchased fuel.
- **Road duty.** Dispatch offers the manifest when there are unpaid invoices or less than $100 of credit remains at the start of the day. With credit available, use a pump advance for an empty tank. A single reserved manifest replaces paid extra work. Park at Town green, Freight depot, Dam works and Riverside in order. Four $36 stops and up to $72 district support bring the floor to $216 before fixed bills, with a smaller supplement when other work contributes. The manifest alone earns no share. A rescue freezes the route.
- **The way back.** In the floor case $216 leaves $144 after bills. Earmark $54 for the tab and keep $90. Reopen discretionary work when invoices clear and at least $100 of credit is free. Two such shifts from a $720 tab leave **$180 cash and a $612 tab**, enough for 100 L.

Discounts at the pump alone do little for a stranded pilot. Unrestricted free fuel with an unanswered call invites abuse. A credit limit without an exception for service work can make a day impossible. A replacement aircraft or a second rescue crew would break the premise. Play the recovery route first.

## Saves and proof before release

- **Old days.** Preserve a legacy save without imposing a retroactive deadline or purchase debt. Offer a fresh season as a deliberate choice. Keep existing jobs, cash, fuel, aircraft location and logbook intact. If importing a negative legacy balance into continued play, offer a clear conversion or a work-off route, with no interest or immediate inability to rescue.
- **One settlement.** Store versioned cents, paid stops, confirmed advances, credit awarded, title and the receipt with the morning checkpoint. Reconcile a live day against the opening balance and payments already made. Never count an old fuel purchase or fine twice. Commit the next morning and settlement together. On a write error keep the report for retry. Recheck tab conflicts. Restart or a bad dream undoes only this morning's changes. Free flight, training, other regions and story previews stay independent.
- **Test the exit first.** Start each of the 12 mornings at the cap, with no fuel, the aircraft beyond hose reach and the truck blocking the pad. Also test a remote pilot, a patient, an interrupted shift, a refused advance, an exact last cent, a partial fill, a full tank and a negative legacy save. Require recovery within two completed shifts with Bo's run and no extra arrears, including across day 12. Test an owned aircraft and a final instalment during a save failure.
- **Tune against players.** Measure actual engine time, refill stops, lowest cash, calls missed, first loan, forced duty, time back in the air and payoff day across complete seasons. Test multiple job orders, weather, side jobs taken late and new pilots. Aim for ordinary flying and occasional side work to be enough, with a margin for some damage. Never require repeated mill work to stay afloat. Distinguish missing the payment by choice from lacking any way to pay.

The [simulation tests](../tests/chopperValleySeason.test.mjs) cover the recovery arithmetic, saves and boundary cases. The [browser tests](../tests/browser/chopperValleySeason.spec.mjs) exercise the report, ownership and loss through the controls. Human pacing and recovery playtests remain useful.

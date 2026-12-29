# A season in Blackwood

[Work list](chopper-valley-work-list.md) · [Earning the helicopter](chopper-valley-ownership.md) · [Daylight and paid side work](chopper-valley-daylight.md) · [Playtest guide](chopper-valley-summer-playtest.md)

**One summer lasts 60 days.** Arrive the evening before, then fly the valley’s only helicopter from the first morning. Dispatch pays $75 each day you complete regular work. It goes toward the $12,000 purchase first. Keep any remainder in cash, including the full $75 once the machine is yours. Choose how much extra to pay each evening. Pay it off by the last evening to keep the helicopter. Early ownership leaves the rest of the season to play. On day 60 Jason decides whether to spend the winter in Blackwood. Kit offers work either way the purchase turns out.

This describes the local implementation. The [story](../public/stories/blackwood.json) provides the original journeys and character routines. The [summer calendar](../src/games/chopperValley/summerCalendar.ts) and [daily plan](../src/games/chopperValley/summerSchedule.ts) arrange and vary them for new saves.

## A summer worth finishing

Only settlement advances the date. A two-hour rescue uses the same one day as an easy shift. The board shows the date, accounts and jobs. During flight the two tracked routes take priority. A shared stop gets one direction with both letters. The pilot can keep more acceptances on the board and choose which two to follow.

| Dates | Focus | Examples |
| --- | --- | --- |
| 1–20 · Opening up | Meet the regulars and the first guests. | Take Ken’s relay to the dam, help Beck at the canyon and pick up the Holts for their train. |
| 21–40 · High summer | Meet people who knew Jason before Blackwood. | Join Mina for breakfast, put Eddie on the hook or slow down for the Bell cousins over the old farmhouse. |
| 41–59 · Coming home | Wedding trips, remote pickups and the last gigs of the summer. | Help Tom above the bridge, bring Omar back from a night under the stars and pick up the Quinns for the show. |
| 60 · Last watch | Close the lookout and settle at the cabin. | Bring Nate down with the fire log and both lunch tins. |

Days **10, 20, 30, 40 and 51** are free. Work an extra order, practice, explore or sleep in. Bills still apply. There is no automatic work share. On **14 and 48**, Bo needs a starter relay and a drive belt respectively. He brings the helicopter back to Riverside without filling the tank and leaves the SUV at Jason’s cabin. Drive to Receiving and bring Bo the case for a short repair beside the helicopter.

On the reference summer (seed 7) there are 104 regular bookings, including rescue calls, down from 128. Day 35 goes straight to the Bell cousins’ trip. The older schedule’s extra tour and parts run are gone. A saved morning keeps its agreed work. Winter still begins after day 60.

Tap **X** or **X / □** when Reply appears to let Jason speak. He can let a question pass and keep working. On selected rides, the view, passenger, earlier work and leg of the trip determine what comes up. The player can leave a conversation by continuing on their way. See [the turnoff](chopper-valley-jason.md) for the story and [the playtest guide](chopper-valley-summer-playtest.md) for short starts.

Before you decline a flexible booking, the board shows any share or clean day bonus you would give up along with the fare. On day 14 the breakfast flight is the only regular booking. Turning down a spare-seat request from Art or Anita leaves both the share and bonus intact. Check the split between payment and cash on the board once you’ve finished a booking.

The [guest list](../src/games/chopperValley/visitors.ts) puts one person in each of rooms 11 and 12 at the Switchback and one at each of the Larch and Otter pitches. 32 visitors share those four places across the summer. A returning visitor keeps their identity. The [guest bookings](../src/games/chopperValley/touristWork.ts) include road trips, flights with one to three slow passes, deliveries and paired journeys. Returning from an overnight trip takes priority over optional excursions.

The opening, rescue dates, linked journeys and final watch are authored. Compatible substitutions, forecasts, camera briefs and customers vary with the seed. The morning checkpoint fixes that day’s choices so a restart can’t improve the weather or change a call. After the first winter week the calendar uses shuffled sets of four different weeks with paired journeys, a weekly break, service and further calls. The [schedule tests](../tests/chopperValleySummerLife.test.mjs) check continuity and staffing. A human playthrough still needs to judge pacing and familiarity.

### Across the pass to Lost Timber

Climb to the flight ceiling before the first ridge out of Riverside. Follow the snow through the two saddles. The chart and flying directions show the bends in both directions. You can choose your own line through the pass. Each one-way booking includes $60 for the empty flight across the mountains. On a round trip, both crossings are already in the distance quote.

- **Day 29 · The last mail train.** Take Abe and Ivy from Town green. Slow down over the old engine, then follow the rails west for a second view over the trestle. Bring them home to town.
- **Day 40 · Forgotten Blackwood.** On the day off, check **Extra work** for Evie’s [postcard job](chopper-valley-daylight.md#planning-a-photo-route). It can also come up again after summer.
- **Days 47–48 · The pressed fern and A leaf between the pages.** Show Ines the pools on her first flight. Land by the station and let her out. She walks across the trestle and down the switchbacks. Next morning, after Bo’s repair, land by the springs or use the station clearing and walk down. Meet her outside the bathhouse. Invite her once and she’ll climb back with you if you left the helicopter at the station.
- **Day 57 · The whistle at six.** Land by the station and let Vera out to check the ledger in the ticket office. Invite her back aboard when she’s finished. Give her a slow pass over Mill yard before heading back to town.

### What the valley remembers

The [returning passengers](../src/games/chopperValley/summerStories.ts) remember completed work. The next morning’s plan incorporates their requests before setting the price. A new build leaves an accepted itinerary and its agreed price alone. A pilot who passed up a trip still gets enough information to do later work.

- **The view from the back seat.** On day 3, put the spillway on Sylvie’s side. She takes her own photo. Look under **Extra work** and later on the low table in the Switchback lounge. Evie’s paid photography is separate. For Beck, fly past the side of the summit. On a smooth trip with Ines, look back at the window when the pools come into view.
- **Breakfast.** Jo and June can book on days 4, 14, 23, 28 and 58. A repeat visit depends on how many outings they actually took. Land south and June carries the basket over the bridge to Ray. Land north and the rolls arrive hot. They remember your choice on the next flight. On the last morning together, look for something left on your kitchen table.
- **Other plans.** Pass up an outing and look around the pickup. Doug checks the ropes at Pike Hardware before walking in. Jo and June eat at camp. Anita goes down the jetty to wait for the launch. The later calls to pick up Doug and Zed account for how they got there.
- **After landing.** Follow a passenger once in a while. Mina and Robin run the trails. Lou and Ed walk up Fox ridge for the kestrels. You can watch the pair yourself on days 22–36. Hold **B** or **LT / L2** on foot, look just above the trees and tap **Space** or **R3**. If you fly Hana into town, drop by June’s bakery. After Willa’s rescue, look for Ray’s map at the hospital.
- **A spare seat.** Art or Anita may ask for a ride after an earlier job together. The offer is easy to pass up. Leaving the pickup behind or declining the favour preserves the clean-day bonus.
- **Martin’s map.** After Robin’s rescue, Doug is still at the bridge. Give him a lift from North bank to the hardware store and Owen will bring up Doug’s correction when you meet him later in the summer.
- **Granite crown.** Lift starts to fall off at 150 m. Both Beck and Ada can get their view 7 m above the 138 m summit. Beck wants a slow pass off to one side to fit the peak into his frame. Ada wants to trace a seam from the summit to the canyon.
- **Water and timber.** Watch the camp after Ray gets his spare. Bring back the old generator on day 29. Follow the blue-painted wood with Tom, choose a bank for his rescue and look at the boards underfoot. After the washout, the gap changes the actual crossing. A sling delivery on day 52 gets walkers back on the bridge the following morning. Otherwise a road crew catches up later.
- **Looking closely.** On day 49, find two matching stone piers for Owen. His pencil mark changes a later trip with Zed. On day 54, use what Fran showed you at the mill to tell steam from smoke. For both jobs, settle in auto-hover 32–100 m above the site. Open the sight with **Space** or **A / ×**, aim with the arrows or left stick, then press again to report. You can leave and come back. The first correct pier survives a reload.
- **Night calls.** Sweep the pier for Jo or the bank for Val with the searchlight. A pair of torch flashes and the radio confirm contact. The rescue itself still needs a pickup and handoff.
- **A quiet stretch of shore.** Play fetch in the water at the same spot a few times. Bring Pepper back with the ball on a later day and give her time to lead.

After a working day, open **Jobs → Fly by landmarks** or take Kit up on her offer in the first week’s evening report. Your choice lasts across shifts and reloads until you select **Restore full route**. It covers passenger views, including Sylvie’s birthday flight, even with two jobs on the board. Hold **C** or **X / □** for the chart. Use **Say again, Kit** to repeat a clue where available. Town green stays quiet after the introductory flight. Landing markers return within 115 m. Sightseeing stops stay unmarked. Rescue, sling load, power line and safety cues remain available.

The 15% tip on the evening work log applies to routine jobs flown by landmarks from start to finish. Take one job at a time and fly every leg, including the passenger pickup.

**Kit’s evening report** also says whether to take extra work. The estimate carries the pilot’s own share of each fare through the fares left on the calendar, adds the work shares and compares the total with the balance owed. It starts from an ordinary pilot’s share so a costly first day doesn’t read as a crisis. Behind means the total falls short. Kit gives the shortfall and the daily amount that would cover it. Close means less than $600 to spare.

New summers start with **safe stops** enabled. Paid jobs, extra orders and Dispatch deliveries are protected after a safe shutdown. Let everyone out, finish transfers, return the hose and stop the rotor. Check the protected count or change the setting under **Dispatch help**. A crash or unprotected fall of more than 10 m returns you to the last safe stop, or to the morning if there is none. A night call restarts at the ringing radio with daytime work intact. Explicitly restarting or abandoning a rescue still resets the whole day.

### Ken’s high-line jobs

The transmission line has seven pylons and eight spans, numbered from Dam works toward the tunnel. Take these jobs from the board. The regular trips on those days still run. Ken uses the right rear door at Dam works. Bring him home and let him out to collect the fare.

| Day | Job | What the pilot does |
| --- | --- | --- |
| 13 | Line Patrol | Pick up Ken. Hold alongside each pylon in order for two seconds. Notice how the orange warning balls are spaced. |
| 33 | First to notice | On an empty leg you can already spot and report a missing ball. A correct early report lets you go straight to Ken tomorrow. |
| 34 | Missing Marker | Fly solo. Each span should carry three orange balls. Find the gap, report its exact position and collect Ken at the works. Hold steady for four seconds while he fits the spare. |
| 55 | Hot Connection | A thermal survey has identified a faulty clamp and Hydro has isolated the circuit. Take Ken to the pylon. Centre Ken in the ring and hold for six seconds while he changes the clamp. |

For the search, settle in auto-hover at 32–85 m near a span. Press **Space** or **A / ×** to look along its three positions. Dam works is always to the left in this view. Move the brackets with **← / →** or the left stick. Press **Space** or **A / ×** again to report a gap. **B** on the keyboard or **D-pad left** closes the view without reporting. Fly to the next span to inspect it. The gap varies by summer and survives a reload. Until the pilot reports it, the chart and instruments know only the nearest span.

Hydro schedules both repairs for calm days. Fly the approach by hand. Ken calls directions relative to the nose. Centre Ken’s boots in the ring, line up the heading and match the height. The gauge shows Ken as a white dot on the right of the helicopter triangle. Hold steady yourself or engage the usual stationary auto-hover with **H** or **LB / L1**. Release it to reposition. Drifting out of position interrupts the hold.

With Ken aboard for a repair, the platform extends at 3.5 m/s or slower. He stays outside through turns and corrections. He comes back in as soon as the repair is complete, you reach 5 m/s or you land. Leave room for the platform as well as the rotor, skids and sling.

At Kestrel Field, open the pilot logbook and choose **Blackwood practice**. Each exercise starts on approach. **Retry approach** or **R** immediately restores that starting point. The practice gap is independent of the live season. See the [playtest guide](chopper-valley-summer-playtest.md) for links.

## The only helicopter

Separate **what someone pays** from **what happens if they wait**. An expensive outing can fall through. The same person's return from a remote site can be essential.

| Kind of work | If the pilot takes other work | At the end of the day |
| --- | --- | --- |
| Flexible | A customer can ask for a discount or cancel a planned outing after clear notice. Nobody aboard or away from a safe place can be dropped. | Allow a decline or a missed fare. Close unused offers cleanly, without paying them. |
| Essential | A radio reminder sets up a late trip. Supplies, a crew change, the clinic and people counting on a ride home remain available and paid. | Keep the destination staffed, doors usable and guidance active through the night. Offer the route home after delivery. Sleep waits for completion. |
| Emergency | Pause paid detours when the call comes in. You can still invite a booked passenger before answering. Once you accept the rescue, finish any pickup already underway. Other waiting bookings go on hold. | Complete the rescue or explicitly choose to give up and restart the morning. There is no arrival or treatment deadline. |

### What counts as ignoring a rescue

1. **A call comes in.** Announce it over the radio and keep it visible on the board. Offer the rescue route without changing the controls or taking the pilot's current approach away. Merely hearing it, taking time to answer or switching the map does nothing destructive.
2. **Make it safe.** Finish a landing or a passenger transfer, set down a sling load, get supplies, refuel, fetch the truck or walk a long way. Freeze side work and preserve its progress. Protect waiting fares and pause any pending switch to night. Keep night if it is already dark. A failed search or a long medical transfer carries no time penalty.
3. **Make intent explicit.** While a rescue is outstanding, new unrelated work and settlement are unavailable. The radio and the report offer **Return to rescue** by default and a separate **Ignore call and restart day** or **Abandon rescue and restart day**. The choice names the patient and warns about lost work. Distance, elapsed time, losing sight of a patient, changing vehicles, pause, disconnect and closing the game never count as abandonment.
4. **Finish or restart.** Handing the patient over to Sal resolves the call and restores paused work. Confirmed refusal or abandonment uses the existing morning rollback, including money, fuel, customer states, side orders and the day's share. Preserve earlier days. Existing crash recovery is independent. Save and reload during every phase, including just before the final handoff.

The aircraft must always be available for essential work. At the credit limit, let Bo retrieve or service **this** aircraft and Dispatch cover the necessary fuel against the assignment. Keep road options. Do not invent a relief helicopter, make a player buy fuel with cash they cannot earn or force a reset for being broke. See [recovery](chopper-valley-ownership.md#a-playable-recovery-from-anywhere).

### Check the current calls

The [radio rules](../src/games/chopperValley/daybook.ts) use advance bookings, elapsed simulation time since checking the board, acceptance and completion. Keep those triggers separate from customer patience. Check in before the first paid side order. Before settling, resolve pending required calls, bringing forward a timed report when necessary. Never make a player wait out a timer, skip a patient by going straight to bed or accidentally trigger a failure by opening the report.

| Date | Patient and place | Trigger |
| --- | --- | --- |
| 2 | Lucia on the pier at Canyon camp | Finish Doug’s trip or reach 45 seconds after check-in |
| 5 | Lou in the North woods | Check in before dawn. Night lasts until Sal takes over. |
| 11 | Martin on Granite crown | Bring Lou back |
| 17 | Joy at the gate | Night call |
| 24 | Robin on the ledge | Check in |
| 26 | [Ray in the North woods](chopper-valley-blackwood.md#search-and-rescue) | Check in |
| 32 | Sylvie at South cove | Finish the survey or reach 45 seconds after check-in |
| 37 | [Sam by the underground falls](chopper-valley-blackwood.md#the-old-workings) | Check in |
| 38 | Art at the gate | 95 seconds after check-in |
| 42 | Jo on the pier | Night call |
| 46 | Tom on the ledge | Check in |
| 50 | Willa in the woods | Check in |
| 54 | Val at South cove | Night call |
| 56 | Doug on Granite crown | Bring Omar back |
| 57 | [Paz in the Southeast woods](chopper-valley-blackwood.md#search-and-rescue) | Night call |

A night call interrupts the first attempt to sleep. The radio sounds in the dark, then the cabin returns with the clock still showing night. The patient, draft payment and daytime earnings belong to that date. The share and bills settle only after the rescue. Saving and reloading during the call preserves the alarm and the state of the trip.

An accepted outing can unlock an essential follow-up. On day 9 the binoculars are needed only if Robin booked the walk. Lou’s ride on day 11 unlocks Martin’s rescue and cannot be cancelled. Keep the clean-day bonus for a fully served slate. Cancelled work has no receipt.

## Life at the lookout

Nate Hart and Fran McKay rotate. The first handover retains the lunch-tin story. Later watch rotations include provisions and a flight home for the relieved observer. The final trip brings Nate down to Fran. [Summer routines](../src/games/chopperValley/summerLife.ts) and [daily life](../src/games/chopperValley/dailyLife.ts) place the keeper and coordinate handovers.

The [watch room](../src/games/chopperValley/buildings/village.ts) has a bunk, water and food stores alongside the radio, fire map, kettle and chair. A separate [privy](../src/games/chopperValley/lookout.ts) sits below the tower, off the landing area. Keep the approach, path, ladder, doors and views clear. Food gives supply trips a purpose without adding another meter.

## Evening 60

When you earn the title, Kit offers a choice between Ray’s sling work and a Hydro job on the next compatible date. You can leave it open. The choice returns at weekly intervals, with a fresh set of owner weeks starting at the end of day 60. The offer preserves rest days, crew availability, service, calls and Nate’s last watch.

The closing report can hold two notes from people you helped, Sylvie’s photograph and a paid print. Which ones turn up depends on the flights you finished. You fly the last leg home yourself.

After duties and operating costs, credit the last earned share. Show the balance and the exact **Pay off** choice when affordable. Leave the regular partial-payment suggestion off the final report. **Stay up** keeps the evening open. Returning the helicopter requires confirmation with the shortfall visible. **Back to report** has focus. Darkness never ends the season automatically.

Open **Kit’s winter roster** from the report. Jason can compare the offers, change his answer and call Eddie. The call commits his decision. The optional drive comes afterward.

- **Stay in Blackwood.** Wake up on Tuesday at the current cabin. The $75 work share now goes to cash for both owners and hired pilots. Hired pilots have no more purchase payments, no title and no owner bookings. Outstanding bills and fuel still carry over. After a quiet first week, the regular rotation resumes.
- **Go north.** Keep the report and the ending available. Owners arrange a ferry flight. Starting a new summer requires separate confirmation.

The first test is the boundary. Play out early payoff, payment on the last cent, an affordable final balance after saving cash, an actual shortfall, a late delivery on day 60, a rescue restart, a failed write during settlement and resuming on day 61. The calendar must advance exactly once in each successful settlement.

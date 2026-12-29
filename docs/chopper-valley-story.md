# Writing Blackwood

Open [the story editor](/chopper-valley/story) on the local Arcade development server. The five tabs share one draft, undo history and **Save** button. Start with [Day 1](/chopper-valley/story#days/1) or jump straight to [Day 60](/chopper-valley/story#days/60).

## Write a summer

1. In **Days**, choose a date. Edit the title and the story note the pilot sees at dispatch. Add a booking or a radio call, change the timing or leave the board empty for a day off. The summer has 60 fixed dates.
2. Follow a job’s title into **Missions**. Edit the route, people, forecast and brief. **Completion dialogue** adds a line when the job pays. Repeated trips can have different passengers and wording on different dates. The links under each mission show which dates use that version.
3. In **People**, set a usual routine. In **Timeline**, choose a person and a particular morning, afternoon or evening to change just that shift. Edit **Stops** to direct the character. Personal notes are private. A visitor marked **Away** has links to dates when they’re here.
4. In **Dialogue**, search for a speaker or a phrase. Or follow **Dialogue on this day** from the calendar. Edit the words under the speaker’s name and check the read-through. A shared line changes everywhere it plays. [Flying by landmarks](/chopper-valley/story#dialogue/directions) includes directions shared by Kit and passengers. [Search and rescue](/chopper-valley/story#dialogue/rescue-radio) includes the night calls and mine rescue. Keep the spelling and braces of any placeholders you use, such as `{pilot}`. In a conversation, choose the speaker above each line and use the controls below it to [set the next line](#branch-a-conversation).
5. Choose **Play day** to try the draft in a separate tab. For example, open [The only road in](/chopper-valley/story#dialogue/tunnel), change Kit’s first line, choose **Play arrival** and drive out of the tunnel. Your regular save is safe. Launch a fresh rehearsal after making another edit.
6. **Save** writes your edits to the local [story](../public/stories/blackwood.json) and [game dialogue](../src/games/chopperValley/dialogue.json). If another tab changed either file, download your draft before reloading.

The calendar shows one possible summer. Unedited bookings can still vary with the weather, the pilot’s choices and the particular summer. Editing a title or a line leaves that variation in place. Changing a date’s schedule fixes the listed bookings for that date. On dates such as [Day 22](/chopper-valley/story#days/22), you can choose an alternate booking. Conditional rides and previously accepted charters can still appear. A fresh practice morning has no earlier decisions, so some conversations need a playthrough to hear.

The **Original** link opens the [original repeating rotation](/chopper-valley/story?classic) with its own draft. Those 12 days supplied part of the summer schedule. Use the main editor for the playable summer.

## Schedule a helicopter search

Choose **Search and rescue** in **Missions**, then set the missing person, injury and **Search area**. Pick **North woods** or **Southeast woods**. The pilot sees a 60 m search circle. The game chooses one of three clearings in that forest for each summer. Keep the mission brief and search clue consistent with the area and time you choose.

Schedule the mission on a day with no other rescue. Choose **Overnight rescue** in its timing menu for a call after the pilot goes to bed. Check-in searches normally start in daylight. [Two whistles](/chopper-valley/story#missions/lost) starts before dawn so the field guide trip can follow the rescue. The **Forest search** type still uses the pack and whistle near Logging camp.

Try [The orange cross](/chopper-valley/story#missions/orange-cross) or [Two flashes in the trees](/chopper-valley/story#missions/two-flashes) to see the two setups.

## Branch a conversation

From **Days**, **People** or **Dialogue**, choose **New conversation**. Starting from a day fills in the date. Starting from a person sets up an in-person meeting on their first available day. You can change both in the conversation.

Choose **Start conversation** to set the cue. A radio conversation can begin in the morning, afternoon or evening, at check-in, or after accepting or completing a particular mission. You can also start an exchange when the pilot walks up to someone or has a passenger aboard. A new exchange plays once on the chosen day when the channel is clear. Other calls and rescues take priority. For a conversation in person, walking away ends it. For a passenger, leaving the vehicle ends it.

Try this on [Day 10](/chopper-valley/story#days/10). Name the conversation **The early shift** and choose **Morning radio**. Use **Add line** twice to make room for both paths.

| Line | Speaker | Words | After the line |
| --- | --- | --- | --- |
| 1 | Nate | Can you see the ridge? | Choose **Wait for a reply**. Route **If the pilot replies** to line 2 and **If silent** to line 3. |
| 2 | Jason | Just the summit. | Choose **Continue automatically** and **End conversation**. |
| 3 | Nate | I’ll look from up here. | End the conversation. |

In **Try a path**, choose **Reply**. Then **Restart** and **Stay silent**. On a narrow screen, open **Preview** to see these controls. Choose **Play day 10** to hear it in the game. Give Kit time to finish her call first.

For a branch based on a job, choose **Mission accepted?** or **Mission completed?**, select a booking and choose both destinations. The game checks the job at the end of the line. In the preview, choose **Yes** and **No** to test both outcomes.

**Next line** follows the current order. A numbered destination stays linked to that line when you move it. Routes can only go forward or end. The editor flags unreachable lines and blocks saving a link that points backward. Choosing a speaker and asking for a reply are separate decisions. To make Jason speak only when the player taps Reply, choose **Wait for a reply** on the preceding line.

The same controls work on existing exchanges, including [Kit’s first radio call](/chopper-valley/story#dialogue/tunnel). These keep their original game cues. **Restore flow** puts back the original line order, speakers and branches, preserving edits to shared wording. Standalone game messages, directions and letters have fixed roles. Changes made in the separate teleplay stay in that draft until you apply linked wording.

## Write for the screen

For a separate screenplay draft, open [The Turnoff](/dev/chopper-valley/teleplay/) on the same local server, or choose **Season one teleplay** from the Chopper Valley developer panel. The eight short episodes follow one possible summer. Each scene names its day and the missions behind it. **Story choices** lets you change the aircraft payment and the winter decision independently.

Select any speech. Edit the words, change the speaker, add a direction, cut the line or add a new speech. **Enter** finishes and **Esc** cancels. **My edits** lists changes in the current cut. The draft saves in this browser. **Export → Back up draft** keeps both endings, including edits to scenes outside the current cut. Export an episode or the season as Fountain, or print it to PDF.

To see a line in the game, choose **Game lines**, find Fran’s first night in the tower and edit it. Open **Game edits**, compare the current wording and check only what you want to apply. This writes the checked lines to [dialogue.json](../src/games/chopperValley/dialogue.json) in this checkout. Reload [the wedding rehearsal](/chopper-valley/blackwood?practice=wedding) and walk up the aisle. Previously accepted jobs can keep the wording they started with. New speeches, cuts, speaker changes and directions stay in the teleplay. To undo a game change, **Restore** the original in the script, review it and explicitly check it for application.

When a rehearsal is available, a link opens it with a temporary save after you apply the edit. If someone has already changed a line in Blackwood, it starts unchecked. To bring that wording back into the script, open the speech and choose **Use game wording**.

The [episode masters](../dev/chopper-valley/teleplay/episodes/) are Fountain files. A scene note records its stable ID, day, outline title and mission. A note like `[[wedding.firstNight]]` after a speech links it to a game key. Keep those keys intact. Run `node dev/chopper-valley/teleplay/offline.mjs` for a self-contained HTML copy. Take a JSON backup from that copy to the local editor to apply dialogue to the game.

## Play “One Spare Seat”

A new [Blackwood summer](/chopper-valley/blackwood) opens in the tunnel the evening before Day 1. Play through the evening report on Day 5. For a rehearsal that leaves your summer alone, start at [the tunnel](/chopper-valley/blackwood?practice=one-spare-seat) or jump to [Day 1](/chopper-valley/blackwood?practice=opening-1), [Day 2](/chopper-valley/blackwood?practice=opening-2), [Day 3](/chopper-valley/blackwood?practice=opening-3), [Day 4](/chopper-valley/blackwood?practice=opening-4) or [Day 5](/chopper-valley/blackwood?practice=opening-5).

Tap **X** on the keyboard or **X / □** on the controller when **Reply** appears. Each tap gives Jason one line. Leave it alone to carry on in silence. In either vehicle, holding the controller button still opens the map. On foot, look just above the controls for the conversation.

Give each line a job. Reveal something new about the speaker or move the story forward. Time the exchange on the actual route, both in silence and with a late reply at full speed. Leave room to look around and hear the next direction before the player needs to act.

To check a callback, ask Kit how many of her six pilots could fly, then listen after landing. On Day 4, try circling back over Box Canyon with Jo and June. Stay near June after landing and see what she makes of Jason’s business card. At the logging camp, carry the filter carton over to Mel in the mess hall. Reply to compare packing slips or go straight to the bench by the sink. On Day 5, follow Ray into the waiting room after the second job. Check the papers tucked into the evening accounts. The jobs pay the same either way.

## Try a shift in a minute

This example uses the original rotation, where the rescue follows In pencil the next day.

1. Open [day 9, In pencil](/chopper-valley/story?classic#days/9). Sal needs to get back to the hospital. Robin wants a one-way trip into Box Canyon. **Day plan** shows the paid distance and the gross fares if the pilot finishes everything.
2. Choose **Try dispatch** and **Check in**. Accept **A long walk home**. Fran calls as soon as Robin books. Nate has volunteered to watch the way out of the canyon. His binoculars are still in town.
3. Answer **Keep an eye out**. You can finish the errand while Robin waits, or take Robin first. Compare the earnings with the original plan. Rehearsal uses the game’s dispatch rules. Only **Wait** advances its clock.
4. Under **What changes later**, compare [the next day’s rescue brief](/chopper-valley/story?classic#missions/ledge) with **Without this job**. **Play this version of day 10** opens the game with the work you chose on record.
5. Open [Nate’s afternoon](/chopper-valley/story?classic#timeline/9/nate/afternoon). Follow the others involved in the same job. Or try [day 2](/chopper-valley/story?classic#days/2) and wait 45 seconds instead of finishing Doug’s trip.

**Play day** opens a clean morning with the current draft. **Try mission** gives an unscheduled job its own practice day. **Visit** starts beside a person on the timeline. Open a new practice tab after editing. The pilot’s regular save stays untouched.

## Make a mission

Choose **Missions → New mission**. Give it a short title and pick the type and the person. You can leave it unscheduled while you work. The person has a real home, job or holiday in Blackwood. Add other named people as the caller, sender, receiver, witness or crew. These roles explain the job and link people on the timeline. A passenger booking has one client and up to two companions. Everyone in the party travels together.

- **Passenger** trips need two different stops. **Sightseeing** trips can come back to the pickup. Add the sights in order. Choose the side of the landing area where the guest will wait.
- **Delivery** lets you mix any of four cases with any of three collection points and nine handoffs. The two north woods clearings, the lake cottages and the south cove cabin all accept freight. Check the actual counter, porch, kitchen bench or patch of rock in the game. **Sling load** uses the generator at the mill and the drop at Logging camp.
- **Medical evacuation** can start at any surveyed landing site except Riverside, where the hospital shares the main pad. **Forest search**, **Cliff rescue**, **Fishing pier rescue** and **South cove rescue** use the places built for those operations. Choose the injury and a clue the pilot could see. Sal meets an uninjured arrival beside the white H at Riverside. A patient with an injury needs a handoff in Treatment. Anyone the pilot can carry can also [ride up on the pilot line](chopper-valley-blackwood.md#hoisting-a-patient) from a clear pickup spot.
- **Mine rescue** starts beneath Box Canyon. Choose an injury. The pilot carries the patient from the far bank to the chimney, hoists them to the hovering helicopter and takes them to Sal in Treatment. See [The Old Workings](chopper-valley-blackwood.md#the-old-workings) for the underground route.

Choose a forecast. The west wind is strongest along the route and tapers out into the valley. It stays with that stretch of country for the day even when the pilot tracks another job.

Leave **Mission brief** blank to let dispatch describe the job. **Use as a draft** copies the suggested text. Clear the field to go back to automatic wording. The brief is where the player reads the story. Give them a reason to go, a way to recognise the pickup and a destination. When recasting, check any written brief and the activities at both ends.

### What the job pays

The [fare calculation](../src/games/chopperValley/story/rates.ts) is shared by the editor, dispatch and the ledger. Compare **Scheduled** and **Radio** in the fare panel. Switching the comparison leaves the actual schedule alone.

Dispatch prices the work when it is posted. Choice of vehicle, detours and time spent waiting never change an agreed fare.

| Work | Base | Per 100 m | Each extra passenger |
| --- | ---: | ---: | ---: |
| Local passenger | $16 | $2 | $7 |
| Local delivery | $18 | $2 | — |
| Helicopter passenger | $105 | $7 | $29 |
| Helicopter delivery | $115 | $7 | — |
| Sightseeing | $120 | $7 | $29 |

- Choose **Customer requires a helicopter** to book a flight between two road stops. A local fare is deliberately low. Using the aircraft can cost more in fuel and servicing than the job pays.
- A passenger trip or delivery with a roadless endpoint automatically uses the flight rate. Each distinct remote landing adds $55–90. Dam works is on the road. Lake shore and South cove are above the dam. Flyovers earn $10 per sight without a landing charge.
- Dispatch uses straight-line distance through the stops in order. Parcel handling, rescue assistance and flight weather are separate items. The radio premium adds 20% after these adjustments. Each line rounds to whole dollars.
- [Two more for the walk](/chopper-valley/story#missions/north-traverse) shows two people, two remote landings and short notice in one quote. Keep **Customer requires a helicopter** for work that only makes sense from the air. A ride or delivery between two road stops should be open to the SUV, especially when it starts where the last job ended.

## Put work on a day

**Days** controls the work on each date. Use **New mission** or **New call** inside a day, or put an existing job on the schedule. The same job can be booked on one day and called in on another. The timing control belongs to each appearance.

| Timing | When dispatch tells the pilot |
| --- | --- |
| Scheduled | On the morning board |
| At check-in | First look at the board |
| After a delay | 1–3,600 seconds of play after check-in |
| When a job is accepted | As soon as the pilot takes the selected job |
| When a job is finished | When that job pays |
| After a delay or a job | Whichever happens first |

Calls wait for an answer. They leave the current trip intact. A day can start with a radio call and have no advance bookings. Each job must be reachable. The editor flags calls waiting on one another, double bookings, people meeting in the same place and conflicts over the parcel, generator or hospital team.

Give the pilot an interesting choice about the order of work. A passenger going back the way the pilot came can make a delivery feel worthwhile. A rescue can interrupt a trip without putting a countdown on the landing. On a day with no emergencies, try to give the pilot a reason to use a different skill. Play the route and the handoff before deciding it needs a third job.

## Map the people

**Timeline** shows the pilot and every resident or visitor. Use **All days** to follow someone across the schedule. Choose a day heading or switch to the numbered day to compare morning, afternoon and evening. Morning starts on waking, afternoon at the first payment, evening on returning home after the jobs are finished. The timeline shows when a job can first appear. The pilot decides when to do it.

Search by name or occupation. **Active on day** filters to people with work or a personal story that day. Select a cell or use the arrow keys. Notes are private writing aids. **Stops** give people places to go and things to do. A job takes priority as soon as the request goes out.

### Walk a shift

1. Open [Doug’s first morning](/chopper-valley/story#timeline/1/doug/morning) and choose **Visit Doug**. Walk with him to the hardware counter. Greet him on the way. Martin keeps the till open until Doug arrives.
2. In **People → Usual routine**, edit the morning, afternoon or evening that someone normally follows. In **Timeline**, choose **Edit** for a particular day. Changing a stop there creates a separate list for that shift. **Use usual routine** removes that exception. A passenger can start at the pickup or walk directly from a starting place.
3. Choose a place, describe the action in a few words and pick a movement. Give the person time for it in seconds. Travel time is separate. The first stop is where they wake up or start the visit. In a continuous day they walk on from the previous shift. The final activity lasts until the next shift or overnight.
4. **Start on arrival** is the default. For an appointment, choose **Wait for** the other person and give them a stop within speaking distance in the same room or outdoors. For a task that needs a delivery, wait for the job to be **Completed**. Use **Offered** for a radio alert or **Accepted** for a promise by the pilot.
5. Choose **Visit** again to test the changed shift. The new tab uses your current draft and starts beside that person’s first stop. Afternoon and evening visits assume earlier jobs have been completed. Use **Play day** to see the actual journey between shifts and try different job orders. Both leave the pilot’s autosave alone.

People use the walking routes, stairs, ladders and climbing pitches between stops. Ken also has a drive to the valves in the Hydro truck. Scheduled passengers head straight to the pickup. A radio request interrupts the current activity. The passenger finishes any crossing, stair or doorway safely and goes to meet the pilot. The pilot can invite them on the way. A rescue call interrupts activity at the incident site. Once an injured patient reaches Treatment, the later stops take place at the cot.

Try [Kit on the last evening](/chopper-valley/story#timeline/60/kit/evening). A local who balances the books has a good reason to wonder why nobody in Blackwood can stay put.

## Let earlier work change a brief

On the later mission, add an **alternate brief**. Choose the earlier job and write what someone who finished it should read. You can also require a visit to that job’s client after payment on the same day. If several conditions match, the last matching brief wins. Summer callbacks use recent work. In the original schedule the next rotation starts fresh.

A glowing passenger accepts an invitation on the usual interaction button. Greeting someone else produces a short gesture and a wordless reply. The game chooses the reaction. Residents start happy and visitors can be awkward. A low pass over someone’s home, a rough ride or a hard touchdown can make them grumpy that day and cooler the next. They recover on the second morning. Injury takes precedence while someone is hurt.

## Save and verify

- **⌘ K** or **Ctrl K** searches the story. **⌘ Z** or **Ctrl Z** undoes an edit. Add **Shift** to redo.
- **Save** or **⌘ S** / **Ctrl S** validates the file and writes it to the checkout. The first problem links to the relevant item. When session storage is available, a draft survives a refresh in the same tab.
- If another writer saved first, download your draft before reloading. Compare it with the new file and bring over the changes you want.
- Reload the game to read changed content. A shift already in progress retains its work and agreed terms. A fresh rehearsal or **Restart day** uses the revised schedule. A crash rolls back the day’s decisions along with its accounts.
- The game fetches the JSON separately from the game code. Format version 3 keeps days, people and missions. The optional `summer` calendar records which dates, mission fields and shifts the writer changed. A day holds `jobs`, `calls` and `lives`. A mission can contain alternate `briefs`, `companions` and an explicit `helicopter` request. Older drafts are upgraded on read. The upgrade retains applicable alternate briefs and discards scripted exchanges. Keep mission IDs stable for saves. Remove a booking from a day to retire it.

Run `node scripts/review-blackwood-days.mjs` to follow the checked-in residents through the original rotation. Add day numbers to limit the run, as in `node scripts/review-blackwood-days.mjs 1 4 --reverse`. Use `--reverse` to take available jobs in reverse order or `--full-rate` for 60 simulation steps per second. The review simulates the pilot’s handoffs and checks for missed personal stops, stuck walks, sudden changes of position and unfinished routes. Use **Visit** to judge the movement and the scene in the game.

Add `--reload` to save and resume every 37 seconds of valley time. The review checks that everyone resumes in the same place, doing the same activity, then follows them from that save to the next one. These saves stay in memory and leave your game untouched.

Run `node --test tests/chopperValley{SummerEditor,Story,Planning,Fares,Conversation,Sentiment,Day,Rescue,Hoist,Lives,Pepper}.test.mjs` to check schedules, pay, references, memory, handoffs, local saving and rehearsals. The browser checks in `tests/browser/chopperValleySummerEditor.dev.spec.mjs`, `tests/browser/chopperValleyStory*.spec.mjs` and `tests/browser/chopperValleyPlanning.dev.spec.mjs` cover authoring, practice tabs, narrow screens and loading the production story.

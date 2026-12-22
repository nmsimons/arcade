# Writing Blackwood

Open [the story editor](/chopper-valley/story) on the local Arcade development server. Start with a job someone needs done. Put it on a day, decide how the pilot hears about it, then write the conversations it creates. The editor and the game share [one versioned story file](../public/stories/blackwood.json).

## Try a shift in a minute

1. Open [day 9, In pencil](/chopper-valley/story#days/9). Sal needs to get back to the hospital. Robin wants a one-way trip into Box Canyon. **Day plan** shows the paid distance and the gross fares if the pilot finishes everything.
2. Choose **Try dispatch** and **Check in**. Accept **A long walk home**. Fran calls as soon as Robin books. Nate has volunteered to watch the way out of the canyon. His binoculars are still in town.
3. Answer **Keep an eye out**. You can finish the errand while Robin waits, or take Robin first. Compare the earnings with the original plan. Rehearsal uses the game’s dispatch rules. Only **Wait** advances its clock.
4. Under **What changes later**, read [Doug’s call the next day](/chopper-valley/story#events/no-sighting). Choose **Without this job** to hear the difference. **Play this version of day 10** opens the game with the work you chose on record. Money, fuel and conversations start fresh.
5. Open [Nate’s afternoon](/chopper-valley/story#timeline/9/nate/afternoon). Follow the others involved in the same job. Or try [day 2](/chopper-valley/story#days/2) and wait 45 seconds instead of finishing Doug’s trip.

**Play day** opens a clean morning in the game with a copy of your draft. **Meet … in game** stages a particular conversation, including the memories it needs. Both work before saving. Launch a fresh practice tab after editing. Close it to finish. The pilot’s regular autosave stays untouched.

## Make a mission

Choose **Missions → New mission**. Give it a short title and pick the type and the person. You can leave it unscheduled while you work. The person has a real home, job or holiday in Blackwood. Add other named people as the caller, sender, receiver, witness or crew. These roles explain the job and link people on the timeline. A passenger booking transports one person.

- **Passenger** trips need two different stops. **Sightseeing** trips can come back to the pickup. Add the sights in order. Choose the side of the landing area where the guest will wait.
- **Delivery** lets you mix any of four cases with any of three collection points and five handoffs. Check the actual counter, porch, kitchen bench or patch of rock in the game. **Sling load** uses the generator at the mill and the drop at Logging camp.
- **Medical evacuation** can start at any surveyed landing site except Riverside, where the hospital shares the main pad. **Forest search**, **Cliff rescue**, **Fishing pier rescue** and **South cove rescue** use the places built for those operations. Choose the injury and a clue the pilot could see. Sal meets an uninjured arrival beside the white H at Riverside. A patient with an injury needs a handoff in Treatment.

Choose a forecast. The west wind is strongest along the route and tapers out into the valley. It stays with that stretch of country for the day even when the pilot tracks another job.

Leave **Request** blank and dispatch will describe the job from the fields above. **Use as a draft** copies that message so you can write it in the caller’s voice. Clear it to return to automatic wording. New jobs have independent starter conversations. You can change both, borrow scenes belonging to that person, or leave the writing for later. When recasting a job, review the request, activities, witnesses and dialogue. Changing the client preserves the writing and clears their search clue.

### What the job pays

The [fare calculation](../src/games/chopperValley/story/rates.ts) is shared by the editor, dispatch and the ledger. Compare **Scheduled** and **Radio** in the fare panel. Switching the comparison leaves the actual schedule alone.

Each operation has a base rate. Add $7 per 100 m of straight-line travel from pickup through any sights to the destination, plus the charges for handling, slow passes, assistance, remote stops and wind that apply. Dispatch adds 20% for short notice. Each line rounds to whole dollars. The map measures paid travel. Flying out to the pickup, circling for a landing and getting home are on the pilot. Fuel, fines, repairs and the clean flying bonus affect take-home pay separately.

## Put work on a day

**Days** controls the order of the repeating schedule. Use **New mission** or **New call** inside a day, or put an existing job on the schedule. The same job can be booked on one day and called in on another. The timing control belongs to each appearance.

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

Search by name or occupation. **Active on day** filters to people with work or a personal story that day. Select a cell or use the arrow keys. Notes are private writing aids. **Stops** give people places to go and things to do. Attach a conversation if the pilot can hear about it. Mission dialogue takes priority once the job is active.

### Walk a shift

1. Open [Doug’s first morning](/chopper-valley/story#timeline/1/doug/morning) and choose **Visit Doug**. Walk with him to the hardware counter. Try talking to him on the way. Martin keeps the till open until Doug arrives.
2. In **People → Usual routine**, edit the morning, afternoon or evening that someone normally follows. In **Timeline**, choose **Edit** for a particular day. Changing a stop there creates a separate list for that shift. **Use usual routine** removes that exception. A booked passenger has **Use pickup only** instead.
3. Choose a place, describe the action in a few words and pick a movement. Give the person time for it in seconds. Travel time is separate. The first stop is where they wake up or start the visit. In a continuous day they walk on from the previous shift. The final activity lasts until the next shift or overnight.
4. **Start on arrival** is the default. For an appointment, choose **Wait for** the other person and give them a stop within speaking distance in the same room or outdoors. For a task that needs a delivery, wait for the job to be **Completed**. Use **Offered** for a radio alert or **Accepted** for a promise by the pilot.
5. Choose **Visit** again to test the changed shift. The new tab uses your current draft and starts beside that person’s first stop. Afternoon and evening visits assume earlier jobs have been completed. Use **Play day** to see the actual journey between shifts and try different job orders. Both leave the pilot’s autosave alone.

People use the walking routes, stairs, ladders and climbing pitches between stops. Ken also has a drive to the valves in the Hydro truck. A passenger can finish an errand before meeting the pilot or wait for the radio call before leaving. A rescue call interrupts activity at the incident site. Once an injured patient reaches Treatment, the later stops take place at the cot.

Try [Kit on the last evening](/chopper-valley/story#timeline/12/kit/evening). A local who balances the books has a good reason to wonder why nobody in Blackwood can stay put.

## Write the exchange

**Dialogue** starts with the person’s opening line. Give the pilot one to three choices. Each has an answer and a line for the next visit. Use **Add a follow-up** for a second or third exchange. Try one useful question and one personal one. A scared person can be funny without the pilot making fun of them.

**Callbacks** are changes to the writing. Use **Create a callback** on a reply to make another greeting, question, scene or request depend on it. A callback can also depend on the day, the mission stage, a vehicle actually carrying the passenger or parcel, an answering whistle or work completed in this rotation. All selected conditions must hold. Any one of the listed earlier replies is enough.

Try [offering Doug a lift after his first climb](/chopper-valley/story#scenes/after-crag). Compare [his note](/chopper-valley/story#events/passing-note) with [the ordinary request](/chopper-valley/story#missions/return). The booking exists either way. **Meet Doug in game** from [the callback](/chopper-valley/story#events/passing) lets you try his answer on the summit. **Play day 4** starts without the promise.

Matching scene changes apply first, followed by changes to that scene. Later matches win on the same line. A new greeting plays before the ordinary return line. The last matching unanswered question appears first. Leave room for it. Choosing a different follow-up replaces the previous answer.

Use **Read-through** to try both sides of a choice. **Full script** gathers the requests, conversations and branches for the current selection. Turn on **Return lines** and choose any line to edit it. If the reader reports an isolated scene, check who speaks, which booking it belongs to and which callbacks lead there.

## Save and verify

- **⌘ K** or **Ctrl K** searches the story. **⌘ Z** or **Ctrl Z** undoes an edit. Add **Shift** to redo.
- **Save** or **⌘ S** / **Ctrl S** validates the file and writes it to the checkout. The first problem links to the relevant item. When session storage is available, a draft survives a refresh in the same tab.
- If another writer saved first, download your draft before reloading. Compare it with the new file and bring over the changes you want.
- Reload the game to read changed content. A shift already in progress retains its work and agreed terms. A fresh rehearsal or **Restart day** uses the revised schedule. A crash rolls back the day’s decisions along with its accounts.
- The game fetches the JSON separately from the game code. Format version 2 stores scheduled IDs in `jobs`, timed or dependent work in `calls` and personal moments in `lives`. The `events` list holds dialogue callbacks. Older drafts are upgraded on read. Keep mission IDs stable for saves. Remove a booking from a day to retire it.

Run `node scripts/review-blackwood-days.mjs` to follow the checked-in residents through the rotation. Add day numbers to limit the run, as in `node scripts/review-blackwood-days.mjs 1 4 --reverse`. Use `--reverse` to take available jobs in reverse order or `--full-rate` for 60 simulation steps per second. The review simulates the pilot’s handoffs and checks for missed personal stops, stuck walks, sudden changes of position and unfinished routes. Use **Visit** to judge the movement and the scene in the game.

Add `--reload` to save and resume every 37 seconds of valley time. The review checks that everyone resumes in the same place, doing the same activity, then follows them from that save to the next one. These saves stay in memory and leave your game untouched.

Run `node --test tests/chopperValley{Story,Planning,Conversation,Day,Rescue,Lives,Pepper}.test.mjs` to check schedules, pay, references, memory, handoffs, local saving and rehearsals. The browser checks in `tests/browser/chopperValleyStory*.spec.mjs` and `tests/browser/chopperValleyPlanning.dev.spec.mjs` cover authoring, practice tabs, narrow screens and loading the production story.

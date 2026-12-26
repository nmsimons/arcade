import { pilotName } from './pilotName.ts'
import type { Booking } from './daybook.ts'
import type { Mission } from './story/schema.ts'

// Use the patient, since several calls share a landing and a radio code.
const handoffs: Record<string, string> = {
  lucia: 'Lucia · Thanks for coming right out to the end of the pier.',
  lou: `Lou · Heard your whistle before I saw you. Thanks, ${pilotName}.`,
  martin: 'Martin · Thanks. That descent needs a warning on the map.',
  joy: 'Joy · I owe you one. Art can mend that gate himself.',
  robin: 'Robin · Thank you. I couldn’t see a way down from there.',
  sylvie: 'Sylvie · Thanks for keeping it quiet. I’ll call Dad.',
  sam: 'Sam · I could hear that rotor through the rock. Thank you.',
  art: 'Art · Much obliged. Tell Joy the sheep are all in.',
  jo: 'Jo · Thank you. Would you let June know I’m here?',
  tom: 'Tom · Thanks. For once I’m glad to be out of the picture.',
  willa: 'Willa · Thanks for finding me. Ray knows where the fence went.',
  val: 'Val · Thank you. I’ll get a rail put up on those steps.',
  doug: 'Doug · All that rock and it was the first step down. Thanks.',
}

export function acknowledgement(job: Booking, date?: number) {
  if (date === 6 && job.id === 'watch') return 'Nate · Think you can see the pier at Canyon camp from up here?'
  if (date === 6 && job.id === 'smoke-test') return 'Fran · Jason, can you see the tower from the pier? Just curious.'
  if (date === 19 && job.id === 'relief') return 'Nate · We told June over breakfast. By lunch the whole bakery knew.'
  if (date === 37 && job.id === 'relief') return 'Nate · Open that lunch tin, Jason. Your invitation’s under the sandwich.'
  if (date === 42 && job.id === 'flowers') return 'Lena · Thanks! Come on down to the pier at Canyon camp for the wedding.'
  const t = job.terms
  if (!t) return
  if (job.id === 'first-look') return 'Kit · That’s the valley. Not bad for a first day.'
  if (job.priority === 'rescue') return handoffs[t.client]
  if (t.pass === 'birthday') return 'Sylvie · Thanks for holding her steady. Dad will love that one.'
  if (t.lift === 'deck') return `Ray · Thanks, ${pilotName}. We can have the bridge open by morning.`
  if (t.line === 'connection') return 'Ken · That’s the clamp done. Thanks for the steady platform.'
  if (t.pass === 'smoke' && t.client === 'fran') return 'Fran · Ray’s put it out. Good eyes up there.'
  if (job.id === 'last-watch') return 'Nate · First snow on the ridge. Fran’s got a place set for you Thursday if you’re still here.'
}

// A changed roster needs its own note. In particular Joy no longer
// calls on the seventh morning, and later accidents have different callers.
export const dispatchNotes: Record<number, string> = {
  7: 'Ray’s testing a smoke pot at the mill. Nate bet Fran he could spot it from the tower. He’s asking for a lift.',
  11: 'Martin went up to check a footpath for his map. Doug’s still up there with him.',
  15: 'Lou’s packed one shirt and a dozen different flies for a night at the lake.',
  16: 'Beck needs that film kept dry. Lou has a story about a very large fish.',
  17: 'Art’s been patching the muster gate with fencing wire. Joy says it’s his turn to open it.',
  19: 'Beck’s been up all night in the darkroom. Nate’s been up all night in the tower.',
  22: 'Pepper knows the sound of the wool truck. She was at the door before I heard it.',
  23: 'Doug’s due down from Granite crown. Jo and June have had the oven going since four.',
  25: 'The camp kitchen sent down a jar of cloudy water on the truck. We sent the jar straight on to the depot.',
  26: 'Sal’s doing the rounds at the cottages. Val’s got a favor to ask on the way back.',
  27: 'Sal’s due back for afternoon clinic. Nell’s left a trail of wet boot prints through the lobby.',
  28: 'Abe and Ivy got off the first bus. They’re carrying a photograph of the valley before the road went in.',
  29: 'Eddie Mercer’s at Logging camp with Ray. He can rig the old generator while you stay at the controls.',
  36: 'The Bell cousins have packed. Nate’s still trying to fit the radio and his lunch into the same bag.',
  38: 'Joy’s got the stock in. Art’s gone to count them with one arm in a sling.',
  39: 'Ravi says the paddle held. Ada wants the window seat over the canyon.',
  42: 'Fran and Nate are getting married at Canyon camp. Leave the radio on tonight.',
  43: 'The newlyweds have hired a boat. Lou wants to know if they’ve booked the fish as well.',
  44: 'Time to bring the wedding party home. Val wants his chairs back.',
  45: 'Tom’s borrowed a long lens. He can read the name on the bridge from the hotel roof.',
  46: 'Doug’s on the radio from the bridge. Tom went down to the ledge for a closer look.',
  50: 'A fence is down in the timber. Willa went after the cattle and Ray’s found her pack.',
  53: 'Zed’s ready to trade the paddle for a seat home. Ask him about the old road.',
  54: 'Fran spotted a second plume beside the mill. This time Ray hasn’t lit a smoke pot.',
  55: 'Ken has the circuit isolated. Give him time to get his feet under him on that platform.',
  56: 'The stargazers have packed up. Doug’s due down from the summit today.',
  57: 'Vera’s brought the key to the old ticket office. She’s been waiting years to use it.',
  59: 'Nate’s last night in the tower. Fran’s promised to leave the radio on for the concert.',
}

// Keep the same kit, loading points and physical handoffs. The reasons
// for the trip change. Only claim a previous delivery if it was paid.
const repeat: Record<string, Record<number, [string, string]>> = {
  relay: {
    12: ['A spare for the shelf', 'Ken wants a relay in reserve before the next storm. Take the yellow case from the Dispatch bench to the Hydro porch.'],
    41: ['The wedding lights', 'Ken’s wiring a backup circuit for the reception. Take the yellow relay case from Dispatch to his porch at Dam works.'],
    57: ['Winter stock', 'The winter spares are going into store. Pick up the last yellow case at Dispatch and leave it on the Hydro porch.'],
  },
  'spare-seat': {
    12: ['The long walk back', 'Bo took a toolbox up to Dam works and the truck carried on without him. Bring him back to Riverside.'],
    57: ['Last inspection', 'Bo’s checked the Hydro workshop for winter. Give him a lift from Dam works to Riverside.'],
  },
  filters: {
    25: ['Cloudy in the kettle', 'The camp cook found grit in the tea. Collect fresh filters at Freight depot and put them beside the kitchen sink at Logging camp.'],
    33: ['After the storm', 'Runoff has clogged the camp intake. Take the filter carton from Freight depot to the kitchen sink at Logging camp.'],
    53: ['Before the frost', 'Ray wants filters on hand before the haul road freezes. Take the last carton from Freight depot to the sink at Logging camp.'],
  },
  'carbon-copy': {
    25: ['The missing signature', 'Mel caught the cook before the lunch rush. Take her and the signed filter receipt from Logging camp to Freight depot.'],
    33: ['Water damage', 'Mel dried the waybill over the stove. Get her down from Logging camp to Freight depot before the ink runs.'],
    53: ['Closing the ledger', 'Mel has the last camp receipt of the summer. Bring her and the ledger from Logging camp to Freight depot.'],
  },
  watch: {
    18: ['Night glasses', 'Nate’s trying a pair of night glasses. Take him from Town green to Fire lookout in time to see the lights come on.'],
    36: ['The radio check', 'Nate’s carrying a fresh battery for the tower radio. Take him up from Town green to relieve Fran at Fire lookout.'],
    59: ['A request on the radio', 'Nate wants the concert on the tower radio. Collect him on Town green for his last night at Fire lookout.'],
  },
  relief: {
    19: ['Lights out', 'Nate counted every light below the dam last night. Bring him from Fire lookout to Town green for breakfast.'],
    37: ['Off the air', 'The tower radio is clear again. Nate’s waiting below Fire lookout for a quiet ride to Town green.'],
  },
  shears: {
    22: ['First cut', 'Joy has a new hand starting today. Take the red toolbox from Pike Hardware to the front of the shearing shed at South muster.'],
    23: ['The second shed', 'The second crew is short a set of blades. Collect the red box from Pike Hardware and leave it out front at South muster.'],
    31: ['Back from the grinder', 'Joy’s blades are sharp again. Pick up the red toolbox at Pike Hardware and leave it outside the shearing shed at South muster.'],
    34: ['The last pen', 'One pen left and Art’s chipped a blade. Take the red toolbox from Pike Hardware to the front of the shed at South muster.'],
  },
  registered: {
    21: ['A letter from home', 'Evie recognizes the handwriting. Take her from Riverside to the west jetty at Lake shore for a signature.'],
    45: ['Return receipt', 'Evie has a registered packet for the cottages. Take her from Riverside to the west jetty at Lake shore.'],
  },
  'boat-out': { 43: ['Room for one more', 'Lou’s lending the wedding party his spare rod. Fly him from Canyon camp to Lake shore. He’ll come home tomorrow.'] },
  'boat-home': { 44: ['The borrowed rod', 'Lou’s got his rod back and a wedding favor in his pocket. Bring him from Lake shore to Canyon camp.'] },
  'gauge-home': { 33: ['High water mark', 'Miho marked the high water overnight. Collect her at Lake shore and take the reading back to Dam works.'] },
  survey: { 32: ['Before the rain', 'Miho’s expecting rain. Take her from Dam works to Lake shore for a reading before the storm. Bring her back tomorrow.'] },
  'return': { 23: ['Two nights up', 'Doug’s finished the long pitch. Collect him beside the descent trail on Granite crown and take him to Canyon camp.'] },
  bolts: {
    23: ['Back on the wall', 'Doug wants a fresh set of anchors left below the climb. Take the green bolt kit from Pike Hardware to the south wall, 24 m south of the Box Canyon clearing.'],
    55: ['Winter anchors', 'Doug wants to secure the route before the ice comes. Take the green kit from Pike Hardware to the south wall, 24 m south of the Box Canyon clearing.'] },
  rounds: { 26: ['Follow-up visits', 'Sal wants to check on the patients above the dam. Pick the doctor up at Riverside and fly to Lake shore.'] },
  'four-beds': { 26: ['Fresh linen', 'Val has the cottage laundry packed. Meet him at the west jetty at Lake shore and bring him home to Town green.'] },
  clinic: { 27: ['Afternoon clinic', 'Sal has a waiting room full of patients. Bring the doctor from Lake shore back to Riverside.'] },
  'smoke-test': { 36: ['Clear reception', 'Fran wants to test the new radio from the air. Pick her up at Fire lookout, fly slowly over Mill yard and land at Town green.'] },
  provisions: {
    22: ['Supper on the tower', 'Kit has put two hot dinners in the yellow case at Dispatch. Get them to the foot of the lookout ladder before the gravy sets.'],
    21: ['A late lunch', 'Fran’s staying on at the tower. Take the yellow case from the Dispatch bench to the foot of the ladder at Fire lookout. Kit packed a biscuit for Pepper too.'] },
  generator: {
    33: ['Emergency power', 'The storm took out the camp lights. Hook up the portable generator at Mill yard and lower it into the circle at Logging camp.'],
    45: ['The floodlights', 'Ray needs power for the yard lights. Lift the generator at Mill yard and lower it into the circle at Logging camp.'],
    53: ['The drying shed', 'The drying shed needs its own supply. Sling the generator from Mill yard to the marked circle at Logging camp.'],
    57: ['Winter power', 'The camp needs a backup for winter. Hook the generator at Mill yard and lower it into the ring at Logging camp.'],
  },
}

const breakfastRequests: Record<number, string> = {
  14: 'The bread is cooling and the oven’s off. Take Jo and June from Canyon camp over Box Canyon to Granite crown.',
  23: 'Doug’s promised to point out his route. Pick Jo and June up at Canyon camp. Slow down over Box Canyon and land at Granite crown.',
  28: 'Jo’s got a morning off the early shift. Fly her and June from Canyon camp over Box Canyon and up to Granite crown.',
  58: 'Last chance to see the climbing wall before winter. Take Jo and June from Canyon camp over Box Canyon to Granite crown.',
}

export function recurringJob(t: Mission, id: string, date: number) {
  if (id === 'two-rolls' && breakfastRequests[date]) t.request = breakfastRequests[date]
  const entry = repeat[id]?.[date]
  if (!entry) return
  t.title = entry[0]
  t.request = entry[1]
}

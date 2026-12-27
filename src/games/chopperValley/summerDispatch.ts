import { profileFor } from './residents.ts'
import dialogue from './gameDialogue.ts'
import { pilotName } from './pilotName.ts'
import type { Booking } from './daybook.ts'
import type { Mission } from './story/schema.ts'

// Use the patient, since several calls share a landing and a radio code.
const handoffs: Record<string, string> = {
  lucia: `Lucia · ${dialogue.handoff.lucia}`,
  lou: `Lou · ${dialogue.handoff.lou.replace('{pilot}', pilotName)}`,
  martin: `Martin · ${dialogue.handoff.martin}`,
  joy: `Joy · ${dialogue.handoff.joy}`,
  robin: `Robin · ${dialogue.handoff.robin}`,
  sylvie: `Sylvie · ${dialogue.handoff.sylvie}`,
  sam: `Sam · ${dialogue.handoff.sam}`,
  art: `Art · ${dialogue.handoff.art}`,
  jo: `Jo · ${dialogue.handoff.jo}`,
  tom: `Tom · ${dialogue.handoff.tom}`,
  willa: `Willa · ${dialogue.handoff.willa}`,
  val: `Val · ${dialogue.handoff.val}`,
  doug: `Doug · ${dialogue.handoff.doug}`,
}

export function acknowledgement(job: Booking, date?: number, seen?: readonly string[]) {
  if (job.terms?.completion) return profileFor(job.terms.client).name.split(' ')[0] + ' · ' + job.terms.completion
  // A short flight, an incoming call or a transfer can skip a conversation.
  // Keep its first line at the handoff only when it hasn't been heard yet.
  if ((date === 6 && job.id === 'watch' && seen?.includes('pier')) ||
      (date === 6 && job.id === 'smoke-test' && seen?.includes('tower')) ||
      (date === 19 && job.id === 'relief' && seen?.includes('news')) ||
      (date === 37 && job.id === 'relief' && seen?.includes('sandwich')) ||
      (job.id === 'last-watch' && seen?.includes('snow'))) return
  if (date === 6 && job.id === 'watch') return `Nate · ${dialogue.handoff.pier}`
  if (date === 6 && job.id === 'smoke-test') return `Fran · ${dialogue.handoff.tower}`
  if (date === 19 && job.id === 'relief') return `Nate · ${dialogue.handoff.news}`
  if (date === 37 && job.id === 'relief') return `Nate · ${dialogue.handoff.invitation}`
  if (date === 42 && job.id === 'flowers') return `Lena’s note · ${dialogue.handoff.flowers}`
  const t = job.terms
  if (!t) return
  if (job.id === 'first-look') return `Kit · ${dialogue.handoff.firstLook}`
  if (date === 5 && job.id === 'field-notes' && t.client === 'ray')
    return 'Ray · ' + dialogue.incidental.rayWaitingRoom
  if (job.priority === 'rescue') return handoffs[t.client]
  if (t.pass === 'birthday') return `Sylvie · ${dialogue.handoff.birthday}`
  if (t.lift === 'deck') return `Ray · ${dialogue.handoff.bridge.replace('{pilot}', pilotName)}`
  if (t.line === 'connection') return `Ken · ${dialogue.handoff.clamp}`
  if (t.pass === 'smoke' && t.client === 'fran') return `Fran · ${dialogue.handoff.smoke}`
  if (job.id === 'last-watch') return `Nate · ${dialogue.handoff.snow}`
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
  22: 'The runners want to scout the trail from the air. They’ll race you back on foot.',
  23: 'Doug’s due down from Granite crown. Jo and June have had the oven going since four.',
  25: 'Nell’s been watching Lou come back with dry boots and a full creel. She wants to know where he goes.',
  26: 'Val’s at the cottages with the laundry. Save him a seat under all those sheets.',
  27: 'Nell’s on North bank. She’d like a ride home and a dry pair of socks.',
  28: 'Abe and Ivy got off the first bus. They’re carrying a photograph of the valley before the road went in.',
  29: 'Eddie Mercer’s at Logging camp with Ray. He can rig the old generator while you stay at the controls.',
  36: 'The Bell cousins have packed. Nate’s still trying to fit the radio and his lunch into the same bag.',
  38: 'Joy’s got the stock in. Art’s gone to count them with one arm in a sling.',
  39: 'Ravi says the paddle held. He and Ada can ride back with Miho if you can’t take them up.',
  42: 'Fran and Nate are getting married at Canyon camp. Leave the radio on tonight.',
  43: 'Lena and Gus can wait. June’s trying to finish the bread route in time to see Jo.',
  44: 'The chairs made it back. Lena and Gus are still at the cove.',
  45: 'Tom’s been up on the hotel roof all morning. He’s after the blue paint on the ends of Ray’s logs.',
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
  relay: { 41: ['The wedding lights', 'Ken’s wiring a backup circuit for the reception. Take the yellow relay case from Dispatch to his porch at Dam works.'] },
  watch: {
    18: ['Night glasses', 'Nate’s trying a pair of night glasses. Take him from Town green to Fire lookout in time to see the lights come on.'],
    36: ['The radio check', 'Nate’s carrying a fresh battery for the tower radio. Take him up from Town green to relieve Fran at Fire lookout.'],
    59: ['A request on the radio', 'Nate wants the concert on the tower radio. Collect him on Town green for his last night at Fire lookout.'],
  },
  relief: {
    19: ['Lights out', 'Nate counted every light below the dam last night. Bring him from Fire lookout to Town green for breakfast.'],
    37: ['Off the air', 'The tower radio is clear again. Nate’s waiting below Fire lookout for a quiet ride to Town green.'],
  },
  shears: { 31: ['Back from the grinder', 'Joy’s blades are sharp again. Pick up the red toolbox at Pike Hardware and leave it outside the shearing shed at South muster.'] },
  'gauge-home': { 33: ['High water mark', 'Miho marked the high water overnight. Collect her at Lake shore and take the reading back to Dam works.'] },
  survey: { 32: ['Before the rain', 'Miho’s expecting rain. Take her from Dam works to Lake shore for a reading before the storm. Bring her back tomorrow.'] },
  'return': { 23: ['Two nights up', 'Doug’s finished the long pitch. Collect him beside the descent trail on Granite crown and take him to Canyon camp.'] },
  'four-beds': { 26: ['Fresh linen', 'Val has the cottage laundry packed. Meet him at the west jetty at Lake shore and bring him home to Town green.'] },
}

const breakfastRequests: Record<number, string> = {
  14: 'The bread is cooling and the oven’s off. Take Jo and June from Canyon camp over Box Canyon to Granite crown.',
  23: 'Doug’s promised to point out his route. Pick Jo and June up at Canyon camp. Slow down over Box Canyon and land at Granite crown.',
  28: 'Jo’s got a morning off the early shift. Fly her and June from Canyon camp over Box Canyon and up to Granite crown.',
  58: 'Jo and June have never seen the climbing wall from above. Take them from Canyon camp over Box Canyon to Granite crown before the show.',
}

export function recurringJob(t: Mission, id: string, date: number) {
  if (id === 'two-rolls' && breakfastRequests[date]) t.request = breakfastRequests[date]
  const entry = repeat[id]?.[date]
  if (!entry) return
  t.title = entry[0]
  t.request = entry[1]
}

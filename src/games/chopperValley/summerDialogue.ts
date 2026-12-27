import dialogue from './gameDialogue.ts'
import { pilotName } from './pilotName.ts'
import { money } from './daybook.ts'
import { purchasePrice, seasonLength } from './season.ts'
import { story } from './story/book.ts'
import { defaults, wording, type Line } from './story/conversations.ts'
import type { Scene } from './story/cues.ts'
import { profileFor } from './residents.ts'

export type { Scene, SummerScene } from './story/cues.ts'
export function conversation(scene: Scene) {
  return story.summer?.conversations?.[scene] ?? defaults[scene]
}

export function spokenLine(scene: Scene, line: Line) {
  const who = line.speaker === 'jason' ? pilotName : profileFor(line.speaker).name.split(' ')[0]
  let text = wording(scene, line, dialogue)
  if (text.includes('{')) text = text.replace('{pilot}', pilotName)
    .replace('{price}', money(purchasePrice)).replace('{days}', String(seasonLength))
  return who + ' · ' + text
}

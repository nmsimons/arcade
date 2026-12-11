// Sequenced tracks: which of a looping clip's notes start in a bar. Pure, like musicTheory.ts, so the engine and the
// tests read clips the same way. Bars count from the bar the clip was launched in.
import { STEPS_PER_BAR } from './musicPreset.ts'
import type { AutomationPoint, Clip, Note } from './musicPreset.ts'

/** A note to start `beat` beats into a bar, held for `beats` beats. */
export interface ClipEvent { pitch: number; beat: number; beats: number; velocity: number }

/** The clip's step at the start of a bar: each clip loops on its own length. */
export const clipOffset = (clip: Pick<Clip, 'bars'>, bar: number) => (bar * STEPS_PER_BAR) % (clip.bars * STEPS_PER_BAR)

/** Notes starting past the clip's end are kept but do not play. A note may ring on past the loop point. */
export const inLoop = (clip: Pick<Clip, 'bars'>, note: Note) => note.start < clip.bars * STEPS_PER_BAR

/** The notes of a clip that start in a bar, `bar` bars after it was launched. */
export function clipEvents(clip: Pick<Clip, 'bars' | 'notes'>, bar: number): ClipEvent[] {
  const offset = clipOffset(clip, bar), events: ClipEvent[] = []
  for (const note of clip.notes) {
    if (note.start < offset || note.start >= offset + STEPS_PER_BAR || !inLoop(clip, note)) continue
    events.push({ pitch: note.pitch, beat: (note.start - offset) / 4, beats: note.length / 4, velocity: note.velocity })
  }
  return events
}

/** An automation lane's value at a clip step (fractions allowed): the line through its points, holding the first
 * point's value before it and the last one's after. Null for an empty lane. */
export function automationValue(points: readonly AutomationPoint[] | undefined, step: number): number | null {
  if (!points?.length) return null
  if (step <= points[0].step) return points[0].value
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    if (step <= b.step) return b.step === a.step ? b.value : a.value + (b.value - a.value) * (step - a.step) / (b.step - a.step)
  }
  return points[points.length - 1].value
}

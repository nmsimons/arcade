// The arrangement: each track's timeline of regions (musicPreset.ts), what a track plays while it follows it instead
// of the session grid, and how a performance on the grid is recorded into it. Pure, like musicSequence.ts, so the
// engine, the studio and the tests read arrangements the same way.
import { MAX_ARRANGEMENT_BARS, MAX_REGIONS } from './musicPreset.ts'
import type { Clip, Region, Track } from './musicPreset.ts'

export const regionEnd = (region: Pick<Region, 'start' | 'bars'>) => region.start + region.bars
const loopBar = (bars: number, clip: Pick<Clip, 'bars'>) => ((bars % clip.bars) + clip.bars) % clip.bars

/** The region playing in `bar`, its place in the list, and how many bars into its clip's loop the bar is. */
export function regionAt(regions: readonly Region[] | undefined, bar: number): { region: Region; index: number; into: number } | null {
  if (!regions) return null
  for (let index = 0; index < regions.length; index++) {
    const region = regions[index]
    if (region.start > bar) return null
    if (bar < regionEnd(region)) return { region, index, into: (region.offset ?? 0) + bar - region.start }
  }
  return null
}

/** A region with its offset into the loop kept inside the clip's length (and left out when it is the start). */
export function tidyRegion(region: Region): Region {
  const tidy = { ...region }, offset = loopBar(region.offset ?? 0, region.clip)
  if (offset) tidy.offset = offset; else delete tidy.offset
  return tidy
}

/** A lane with the bars from `start` to `end` cleared: regions across them are cut back, or split in two. */
export function clearSpan(regions: readonly Region[], start: number, end: number): Region[] {
  const out: Region[] = []
  for (const region of regions) {
    const regionStop = regionEnd(region)
    if (regionStop <= start || region.start >= end) { out.push(region); continue }
    if (region.start < start) out.push({ ...region, bars: start - region.start })
    if (regionStop > end) {
      const cut = end - region.start
      out.push(tidyRegion({ ...region, start: end, bars: regionStop - end, offset: (region.offset ?? 0) + cut, clip: region.start < start ? structuredClone(region.clip) : region.clip }))
    }
  }
  return out
}

/** A lane with `region` placed on it, over whatever was there, kept inside the arrangement. */
export function place(regions: readonly Region[], region: Region): Region[] {
  const start = Math.max(0, Math.min(MAX_ARRANGEMENT_BARS - 1, Math.round(region.start)))
  const bars = Math.max(1, Math.min(MAX_ARRANGEMENT_BARS - start, Math.round(region.bars)))
  const placed = tidyRegion({ ...region, start, bars })
  return [...clearSpan(regions, start, start + bars), placed].sort((a, b) => a.start - b.start).slice(0, MAX_REGIONS)
}

/** Where the arrangement ends: the end of its last region on any track (0 for none). */
export const arrangementEnd = (tracks: readonly Pick<Track, 'arrangement'>[]) =>
  Math.max(0, ...tracks.flatMap(t => (t.arrangement ?? []).map(regionEnd)))

/** What a track played from a bar on, while recording: a session slot launched in bar `launched` (null slot: stopped),
 * or (`arranged`) the arrangement itself, which recording leaves as it was. */
export interface TakeChange { bar: number; slot: number | null; launched: number; arranged: boolean }
/** A recording: from bar `from` up to (not including) `to`, each track's changes in order, the first at `from`. */
export interface Take { from: number; to: number; tracks: TakeChange[][] }

/** Each track's arrangement with a take written into it: the bars a track played from the grid become regions of
 * the clips it played (silence where it was stopped), over what was there; bars it followed the arrangement keep it. */
export function recordTake(tracks: readonly Track[], take: Take): Region[][] {
  const to = Math.min(take.to, MAX_ARRANGEMENT_BARS)
  return tracks.map((track, i) => {
    let regions = track.arrangement ?? []
    const changes = take.tracks[i] ?? []
    changes.forEach((change, k) => {
      const start = Math.max(change.bar, take.from), end = Math.min(changes[k + 1]?.bar ?? to, to)
      if (end <= start || change.arranged) return
      const clip = change.slot === null ? null : track.clips[change.slot]
      regions = clip ? place(regions, { start, bars: end - start, offset: start - change.launched, clip: structuredClone(clip) }) : clearSpan(regions, start, end)
    })
    return regions
  })
}

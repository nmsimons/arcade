// The edited recordings are shipped together so the first climb never
// needs a new request. See docs/chopper-valley-audio.md for the sources.
// Start and spacing in milliseconds, then the number of distinct takes.
export const recordings = {
  tread: [18, 337, 6],
  grass: [2040, 396, 6],
  gravel: [4416, 390, 6],
  boards: [6756, 391, 5],
  metal: [8711, 403, 5],
  land: [10726, 443, 5],
  push: [12941, 281, 5],
  latch: [14346, 517, 3],
  shut: [15897, 472, 3],
  cloth: [17313, 382, 6],
  skid: [19605, 392, 5],
  grip: [21565, 295, 5],
  strain: [23040, 497, 4],
  clip: [25028, 437, 3],
  slide: [26339, 385, 4],
  scoop: [27879, 621, 5],
  splash: [30984, 1148, 2],
} as const
export type Foley = keyof typeof recordings

const clips = new WeakMap<BaseAudioContext, Promise<AudioBuffer | undefined>>()
export function loadFoley(ctx: BaseAudioContext) {
  let bank = clips.get(ctx)
  if (!bank) {
    bank = fetch(new URL('./pilot.mp3', import.meta.url))
      .then(async (response) => (response.ok ? ctx.decodeAudioData(await response.arrayBuffer()) : undefined))
      .catch(() => undefined)
    clips.set(ctx, bank)
  }
  return bank
}

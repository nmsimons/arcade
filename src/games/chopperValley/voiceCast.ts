import type { ResidentId } from './residents.ts'

// How somebody sounds, cast to suit their age, build, work and manner.
// Pitch is in hertz. The rest are multiples of an ordinary speaker, apart
// from gravel, which runs from a clear voice at 0 to a rough one at 1.
export type Voice = { pitch: number; mouth: number; breath: number; lilt: number; pace: number; gravel: number }
const voice = (pitch: number, mouth: number, breath: number, lilt: number, pace: number, gravel = 0): Voice =>
  ({ pitch, mouth, breath, lilt, pace, gravel })

const voiceCast: Record<ResidentId, Voice> = {
  // Riverside
  kit: voice(204, 1.06, 1, 1.15, 1.05), // Warm and quick. The voice of the valley.
  bo: voice(118, .94, .9, 1.35, .95, .15), // An easy drawl with a smile in it.
  mel: voice(246, 1.1, 1.05, 1.5, 1.14), // Never stops talking.
  ray: voice(92, .85, .8, .55, .89, .7), // Forty years of sawdust, few words.
  ken: voice(134, .9, 1.35, .6, .94), // Dry, quiet and exact.
  anita: voice(214, 1.02, .85, .95, 1.1), // Brisk and bright.
  sal: voice(141, .97, 1.5, .8, .9, .1), // A bedside manner.
  lucia: voice(188, 1.1, 1.1, 1.55, 1.04, .15), // Laughs through half of it.
  leon: voice(101, .88, .95, 1.4, 1.01, .35), // Has to be heard over a saw.
  ruth: voice(171, .95, 1.4, .6, .95),
  joy: voice(222, 1.13, .75, 1.3, 1.02, .2),
  evie: voice(233, 1.05, 1.45, 1.2, .97), // Everyone's favourite aunt.
  paz: voice(190, 1.01, 1.1, 1, .92, .15),
  art: voice(98, .92, 1.15, .7, .87, .45), // In no hurry.
  oscar: voice(146, 1.03, .8, 1.25, 1.09, .25),
  willa: voice(180, .97, .8, .8, .96, .1),

  // Blackwood
  val: voice(158, .93, .95, .75, .92, .1), // Deep, dignified and dry.
  fran: voice(177, 1, .65, .7, 1.03, .3), // Used to being obeyed.
  nate: voice(151, 1.01, 1.1, 1.1, 1.12),
  hugh: voice(107, .86, .75, 1.15, 1, .5), // Big chest, big grin.
  nina: voice(228, 1.1, 1.3, .9, 1.05),
  martin: voice(130, .99, 1.05, 1.05, .98, .2),
  june: voice(208, 1.01, 1.7, 1.05, .92), // Soft as the bread.
  jo: voice(198, 1.12, .8, 1.4, 1.12, .25),
  miho: voice(218, .99, 1.15, .65, 1),

  // Guests and campers
  sylvie: voice(238, 1.13, .85, 1.45, 1.06),
  robin: voice(166, 1.05, 1.25, 1.1, 1.02),
  lou: voice(125, .95, 1.65, 1, .88, .2), // Won't scare the birds.
  doug: voice(114, .99, .7, 1.5, 1.1, .1),
  iris: voice(203, 1.07, 1.65, 1.3, .9),
  cal: voice(111, .91, 1.35, .85, .9, .25),
  noa: voice(138, 1.05, .9, 1.55, 1.13),
  ellis: voice(174, 1.03, 1.75, .7, .9),
  mina: voice(241, 1.05, .8, 1.05, 1.13),
  abe: voice(122, .88, 1.3, 1.2, .86, .55),
  ivy: voice(252, 1.17, 1.05, 1.35, 1),
  ed: voice(136, .93, .85, .95, 1.06, .1),
  lara: voice(216, 1.09, 1.4, 1.05, .98, .1),
  ben: voice(105, .96, 1.1, 1.1, 1.05, .1),
  ada: voice(184, 1.07, .7, .95, 1.1),
  ravi: voice(148, .96, 1.25, 1.35, 1.01),
  lena: voice(209, 1.14, 1.4, 1.45, 1.01),
  gus: voice(103, .91, .8, .9, .93, .3),
  tom: voice(156, 1.06, 1.05, .75, 1.04),
  ines: voice(224, 1.03, 1, 1.6, 1.06),
  hana: voice(231, 1.15, 1.2, 1.1, 1.1),
  owen: voice(127, 1.02, 1.3, 1.4, 1.03),
  zed: voice(116, 1.02, 1.1, .8, .97, .35),
  vera: voice(163, .9, 1.2, 1.15, .86, .5),
  omar: voice(110, .97, 1.7, .75, .93),
  mae: voice(196, 1.15, 1, 1.65, .97),
  pip: voice(169, 1.11, 1.05, 1.4, 1.09, .1),
  beck: voice(182, 1, 1.55, .6, .93, .2),
  nell: voice(191, .96, 1.05, .75, .9, .25),
  sam: voice(143, .91, 1.05, 1.25, 1.08),
  bea: voice(161, .99, .75, 1.35, .99, .3),
  pat: voice(120, .9, .9, .65, .92, .35),
}

// Kit runs dispatch, so any other call over the radio sounds like her.
export const voiceOf = (id: string): Voice => Object.hasOwn(voiceCast, id) ? voiceCast[id as ResidentId] : voiceCast.kit

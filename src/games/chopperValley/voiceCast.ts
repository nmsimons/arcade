import type { ResidentId } from './residents.ts'

// How somebody sounds, cast to suit their age, build, work and manner.
// Pitch is in hertz. The rest are multiples of an ordinary speaker, apart
// from gravel, which runs from a clear voice at 0 to a rough one at 1.
export type Voice = { pitch: number; mouth: number; breath: number; lilt: number; pace: number; gravel: number }
const voice = (pitch: number, mouth: number, breath: number, lilt: number, pace: number, gravel = 0): Voice =>
  ({ pitch, mouth, breath, lilt, pace, gravel })

const voiceCast: Record<ResidentId | 'jason', Voice> = {
  jason: voice(114, .99, .95, .82, .98, .19), // Quiet, dry, close to the headset.
  // Riverside
  kit: voice(204, 1.06, 1, 1.15, 1.05), // Warm and quick. The voice of the valley.
  bo: voice(144, .95, .9, 1.35, .95, .15), // An easy drawl with a smile in it.
  mel: voice(246, 1.1, 1.05, 1.5, 1.14), // Never stops talking.
  eddie: voice(136, 1.04, 1.12, 1.18, 1.06, .41),
  ray: voice(130, .9, .8, .55, .89, .7), // Forty years of sawdust, few words.
  ken: voice(153, .93, 1.35, .6, .94), // Dry, quiet and exact.
  anita: voice(214, 1.02, .85, .95, 1.1), // Brisk and bright.
  sal: voice(157, .97, 1.5, .8, .9, .1), // A bedside manner.
  lucia: voice(188, 1.1, 1.1, 1.55, 1.04, .15), // Laughs through half of it.
  leon: voice(135, .92, .95, 1.55, 1.04, .35), // Has to be heard over a saw.
  ruth: voice(173, .95, 1.4, .6, .95),
  joy: voice(222, 1.13, .75, 1.3, 1.02, .2),
  evie: voice(233, 1.05, 1.45, 1.2, .97), // Everyone's favourite aunt.
  paz: voice(190, 1.01, 1.1, 1, .92, .15),
  art: voice(133, .94, 1.15, .7, .87, .45), // In no hurry.
  oscar: voice(160, 1.03, .8, 1.25, 1.09, .25),
  willa: voice(180, .97, .8, .8, .96, .1),

  // Blackwood
  val: voice(166, .94, .95, .75, .92, .1), // Deep, dignified and dry.
  fran: voice(177, 1, .65, .7, 1.03, .3), // Used to being obeyed.
  nate: voice(162, 1.01, 1.1, 1.1, 1.12),
  hugh: voice(138, .91, .75, 1.15, 1, .5), // Big chest, big grin.
  nina: voice(228, 1.1, 1.3, .9, 1.05),
  martin: voice(151, .99, 1.05, 1.05, .98, .2),
  june: voice(208, 1.01, 1.7, 1.05, .92), // Soft as the bread.
  jo: voice(198, 1.12, .8, 1.4, 1.12, .25),
  miho: voice(218, .99, 1.15, .65, 1),

  // Guests and campers
  sylvie: voice(238, 1.13, .85, 1.45, 1.06),
  robin: voice(171, 1.05, 1.25, 1.1, 1.02),
  lou: voice(148, .96, 1.65, 1.2, .88, .2), // Won't scare the birds.
  doug: voice(142, .99, .7, 1.5, 1.1, .1),
  iris: voice(203, 1.07, 1.65, 1.3, .9),
  cal: voice(140, .93, 1.35, .85, .97, .25),
  noa: voice(155, 1.05, .9, 1.55, 1.13),
  ellis: voice(175, 1.03, 1.75, .7, .9),
  mina: voice(241, 1.05, .8, 1.05, 1.13),
  abe: voice(146, .92, 1.3, 1.2, .86, .55),
  ivy: voice(252, 1.17, 1.05, 1.35, 1),
  ed: voice(154, .97, .8, .9, 1.06, .1),
  lara: voice(216, 1.09, 1.4, 1.05, .98, .1),
  ben: voice(137, .96, 1.1, 1.1, 1.05, .1),
  ada: voice(184, 1.07, .7, .95, 1.1),
  ravi: voice(161, .96, 1.25, 1.35, 1.01),
  lena: voice(209, 1.14, 1.4, 1.45, 1.01),
  gus: voice(139, 1, 1.35, 1.15, .91, .4),
  tom: voice(165, 1.06, 1.05, .75, 1.04),
  ines: voice(224, 1.03, 1, 1.6, 1.06),
  hana: voice(231, 1.15, 1.2, 1.1, 1.1),
  owen: voice(149, 1.02, 1.3, 1.4, 1.03),
  zed: voice(143, 1.02, 1.1, .8, .97, .35),
  vera: voice(169, .93, 1.2, 1.15, .86, .5),
  omar: voice(140, .97, 1.7, .75, .93),
  mae: voice(196, 1.15, 1, 1.65, .97),
  pip: voice(172, 1.11, 1.05, 1.4, 1.09, .1),
  beck: voice(182, 1, 1.55, .6, .93, .2),
  nell: voice(191, .96, 1.05, .75, .9, .25),
  sam: voice(158, .93, 1.05, 1.25, 1.08),
  bea: voice(168, .99, .75, 1.35, .99, .3),
  pat: voice(145, .93, .9, .65, .92, .35),
}

// Kit runs dispatch, so any other call over the radio sounds like her.
export const hasVoice = (id: string): id is keyof typeof voiceCast => Object.hasOwn(voiceCast, id)
export const voiceOf = (id: string): Voice => hasVoice(id) ? voiceCast[id] : voiceCast.kit

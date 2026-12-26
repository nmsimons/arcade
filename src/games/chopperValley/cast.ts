import { visitors as guests, type VisitorId } from './visitors.ts'
import type { ResidentId } from './residents.ts'

// Half widths, depths and spinal length are in metres. Limbs are relative
// to the walking rig. Stance and gait are personal to each resident.
export type Appearance = {
  shoulder: number
  chest: number
  waist: number
  hip: number
  depth: number
  sleeve: number
  leg: number
  spine: number
  arm: number
  lean: number
  collar: number
  shift: number
  elbow: number
  rest?: 'hip' | 'belt'
  tilt: number
  chin: number
  swing: number

  skin: number
  hair: number
  jacket?: number
  shirt: number
  pants: number
  boots: number
  style:
    | 'medic'
    | 'trade'
    | 'waistcoat'
    | 'fire'
    | 'blouse'
    | 'safety'
    | 'logger'
    | 'range'
    | 'scarf'
    | 'dispatch'
    | 'doctor'
    | 'trail'
    | 'cardigan'
    | 'cook'
    | 'climber'
    | 'ranger'
    | 'baker'
    | 'pilot'
  hairStyle: 'crop' | 'quiff' | 'receding' | 'coils' | 'braid' | 'bun' | 'plaits' | 'bob' | 'pony' | 'puff'
  shape: 'heart' | 'square' | 'broad' | 'oval' | 'long' | 'round' | 'taper'
  smile: 'beam' | 'grin' | 'friendly' | 'reserved' | 'steady' | 'stern' | 'laugh' | 'warm'
  hurt: 'worried' | 'grit' | 'uneasy' | 'gasp' | 'wince'
  beard?: boolean
  stache?: boolean
  silver?: boolean
  squareSpecs?: boolean
  roundSpecs?: boolean
  lashes?: boolean
  crooked?: boolean
}

export function tint(color: number, f: number) {
  const c = (v: number) => Math.min(255, Math.round(v * f))
  return (c(color >> 16) << 16) + (c((color >> 8) & 255) << 8) + c(color & 255)
}

// Keep someone's appearance tied to their name across every journey.
// Adding somebody to residents.ts requires dressing them here.
export const cast: Record<Exclude<ResidentId, VisitorId | 'eddie'>, Appearance> = {
  anita: {
    rest: 'hip',
    style: 'medic', hairStyle: 'crop', shape: 'heart', smile: 'beam', hurt: 'worried', lashes: true,
    skin: 0xc47846, hair: 0x37282c, shirt: 0x155e63, pants: 0x24475b, boots: 0x3a3433,
    shoulder: .188, chest: .195, waist: .157, hip: .191, depth: .137, sleeve: .083,
    leg: .957, spine: .46, arm: .97, lean: .022, collar: .064,
    shift: .016, elbow: .127, tilt: .017, chin: .009, swing: .93,
  },
  hugh: {
    rest: 'belt',
    style: 'trade', hairStyle: 'quiff', shape: 'square', smile: 'grin', hurt: 'grit', beard: true, crooked: true,
    skin: 0xa85835, hair: 0x402a26, shirt: 0x293843, pants: 0x374443, boots: 0x382d29, jacket: 0xf2a93e,
    shoulder: .242, chest: .245, waist: .235, hip: .215, depth: .178, sleeve: .106,
    leg: 1.005, spine: .524, arm: 1.05, lean: .051, collar: .088,
    shift: -.014, elbow: .24, tilt: -.023, chin: -.017, swing: .72,
  },
  martin: {
    style: 'trade', hairStyle: 'receding', shape: 'broad', smile: 'friendly', hurt: 'uneasy', stache: true, squareSpecs: true,
    skin: 0xba744a, hair: 0x743820, shirt: 0xecc074, pants: 0x3b4c4a, boots: 0x543528,
    shoulder: .218, chest: .22, waist: .212, hip: .202, depth: .166, sleeve: .094,
    leg: .933, spine: .49, arm: .965, lean: .057, collar: .078,
    shift: -.019, elbow: .19, tilt: -.032, chin: .034, swing: .87,
  },
  val: {
    style: 'waistcoat', hairStyle: 'coils', shape: 'broad', smile: 'reserved', hurt: 'gasp', silver: true, stache: true,
    skin: 0x884a32, hair: 0x271d22, shirt: 0xf8e9c2, pants: 0x302e3a, boots: 0x342526,
    shoulder: .236, chest: .241, waist: .227, hip: .213, depth: .173, sleeve: .1,
    leg: 1.04, spine: .508, arm: 1.03, lean: -.019, collar: .084,
    shift: .018, elbow: .15, tilt: .018, chin: .032, swing: .81,
  },
  fran: {
    rest: 'belt',
    style: 'fire', hairStyle: 'braid', shape: 'oval', smile: 'steady', hurt: 'grit', lashes: true,
    skin: 0xdc8c58, hair: 0x783c24, shirt: 0x293d4d, pants: 0x273942, boots: 0x43362f,
    shoulder: .223, chest: .223, waist: .182, hip: .202, depth: .155, sleeve: .093,
    leg: 1.012, spine: .477, arm: 1.024, lean: -.032, collar: .075,
    shift: .011, elbow: .25, tilt: -.013, chin: .021, swing: 1.04,
  },
  nina: {
    style: 'blouse', hairStyle: 'bun', shape: 'heart', smile: 'friendly', hurt: 'worried', lashes: true,
    skin: 0xad5b38, hair: 0x362126, shirt: 0xffdda4, pants: 0x324958, boots: 0x76402d, jacket: 0x527c9e,
    shoulder: .172, chest: .185, waist: .144, hip: .198, depth: .13, sleeve: .079,
    leg: .89, spine: .424, arm: .92, lean: .012, collar: .06,
    shift: .032, elbow: .09, tilt: .047, chin: .022, swing: .83,
  },
  ken: {
    style: 'safety', hairStyle: 'crop', shape: 'long', smile: 'reserved', hurt: 'uneasy', squareSpecs: true, silver: true,
    skin: 0xd68b55, hair: 0x343238, shirt: 0x335260, pants: 0x344951, boots: 0x433225, jacket: 0xf28a29,
    shoulder: .198, chest: .201, waist: .16, hip: .163, depth: .136, sleeve: .079,
    leg: 1.058, spine: .502, arm: 1.05, lean: .086, collar: .069,
    shift: .022, elbow: .126, tilt: .018, chin: -.045, swing: .86,
  },
  ray: {
    style: 'logger', hairStyle: 'crop', shape: 'square', smile: 'stern', hurt: 'grit', beard: true, silver: true,
    skin: 0xc28053, hair: 0x634435, shirt: 0x273f46, pants: 0x473b33, boots: 0x362624,
    shoulder: .234, chest: .243, waist: .213, hip: .205, depth: .169, sleeve: .104,
    leg: .965, spine: .49, arm: 1.01, lean: .069, collar: .085,
    shift: -.024, elbow: .214, tilt: -.02, chin: -.034, swing: .73,
  },
  joy: {
    style: 'range', hairStyle: 'plaits', shape: 'round', smile: 'beam', hurt: 'wince', lashes: true,
    skin: 0xc57846, hair: 0x6b321f, shirt: 0xfbdc9a, pants: 0x385260, boots: 0x67432c,
    shoulder: .212, chest: .219, waist: .193, hip: .217, depth: .16, sleeve: .1,
    leg: .914, spine: .477, arm: .954, lean: -.016, collar: .07,
    shift: .025, elbow: .15, tilt: .037, chin: .031, swing: 1.019,
  },
  lucia: {
    rest: 'hip',
    style: 'scarf', hairStyle: 'bob', shape: 'oval', smile: 'laugh', hurt: 'gasp', lashes: true,
    skin: 0xb56645, hair: 0x271c24, shirt: 0xffe4b7, pants: 0x97603b, boots: 0x50342b, jacket: 0x379eab,
    shoulder: .183, chest: .183, waist: .16, hip: .18, depth: .143, sleeve: .074,
    leg: 1.029, spine: .461, arm: 1, lean: -.034, collar: .062,
    shift: -.039, elbow: .043, tilt: -.037, chin: .01, swing: 1.13,
  },
  kit: {
    rest: 'hip',
    style: 'dispatch', hairStyle: 'pony', shape: 'round', smile: 'warm', hurt: 'wince', lashes: true,
    skin: 0xd98955, hair: 0x843c25, shirt: 0x255362, pants: 0x254351, boots: 0x603826, jacket: 0xed6029,
    shoulder: .208, chest: .218, waist: .174, hip: .208, depth: .152, sleeve: .088,
    leg: .939, spine: .458, arm: .97, lean: -.01, collar: .068,
    shift: .021, elbow: .198, tilt: .031, chin: .023, swing: 1.04,
  },
  bo: {
    rest: 'hip',
    style: 'safety', hairStyle: 'quiff', shape: 'taper', smile: 'beam', hurt: 'worried', stache: true,
    skin: 0xe8a465, hair: 0x903c1f, shirt: 0x304256, pants: 0x2b464f, boots: 0x5c3c2a,
    shoulder: .217, chest: .219, waist: .176, hip: .185, depth: .146, sleeve: .087,
    leg: 1.031, spine: .489, arm: 1.012, lean: .023, collar: .072,
    shift: -.033, elbow: .11, tilt: -.019, chin: .015, swing: 1.115,
  },
  leon: {
    style: 'logger', hairStyle: 'crop', shape: 'broad', smile: 'laugh', hurt: 'uneasy', beard: true,
    skin: 0xc07642, hair: 0x3f2823, shirt: 0x412c27, pants: 0x304752, boots: 0x4b3024,
    shoulder: .232, chest: .23, waist: .201, hip: .197, depth: .16, sleeve: .104,
    leg: 1.045, spine: .503, arm: 1.039, lean: -.021, collar: .08,
    shift: -.018, elbow: .243, tilt: -.024, chin: .016, swing: 1.032,
  },
  ruth: {
    rest: 'belt',
    style: 'safety', hairStyle: 'bob', shape: 'taper', smile: 'reserved', hurt: 'worried', roundSpecs: true, lashes: true,
    skin: 0xae693e, hair: 0x382124, shirt: 0x284653, pants: 0x41565b, boots: 0x523527,
    shoulder: .187, chest: .189, waist: .155, hip: .176, depth: .129, sleeve: .077,
    leg: .929, spine: .452, arm: .932, lean: .033, collar: .064,
    shift: .028, elbow: .077, tilt: .02, chin: -.023, swing: .829,
  },
  sal: {
    style: 'doctor', hairStyle: 'receding', shape: 'long', smile: 'steady', hurt: 'grit', roundSpecs: true, silver: true,
    skin: 0xc88751, hair: 0x5e5250, shirt: 0xf6e6c2, pants: 0x344c56, boots: 0x322528,
    shoulder: .192, chest: .2, waist: .182, hip: .181, depth: .144, sleeve: .078,
    leg: .991, spine: .489, arm: .98, lean: .079, collar: .066,
    shift: .012, elbow: .19, tilt: .034, chin: -.029, swing: .79,
  },
  mel: {
    style: 'blouse', hairStyle: 'puff', shape: 'oval', smile: 'laugh', hurt: 'gasp', lashes: true,
    skin: 0x7d432d, hair: 0x271e26, shirt: 0xf3bf62, pants: 0x314359, boots: 0x673f32,
    shoulder: .18, chest: .19, waist: .166, hip: .21, depth: .138, sleeve: .081,
    leg: .955, spine: .431, arm: .96, lean: -.013, collar: .063,
    shift: -.035, elbow: .184, tilt: -.029, chin: .014, swing: 1.074,
  },
  paz: {
    style: 'safety', hairStyle: 'plaits', shape: 'round', smile: 'warm', hurt: 'worried', lashes: true,
    skin: 0xac673e, hair: 0x28212b, shirt: 0x295355, pants: 0x36453c, boots: 0x4d3326,
    shoulder: .201, chest: .215, waist: .201, hip: .207, depth: .159, sleeve: .088,
    leg: .911, spine: .448, arm: .956, lean: .021, collar: .067,
    shift: .016, elbow: .145, tilt: .029, chin: .009, swing: .86,
  },
  art: {
    rest: 'belt',
    style: 'range', hairStyle: 'crop', shape: 'square', smile: 'steady', hurt: 'grit', stache: true, silver: true,
    skin: 0xb87047, hair: 0x57403a, shirt: 0xf4c069, pants: 0x384758, boots: 0x573421,
    shoulder: .227, chest: .231, waist: .218, hip: .209, depth: .164, sleeve: .096,
    leg: .953, spine: .51, arm: 1.01, lean: .064, collar: .084,
    shift: .014, elbow: .14, tilt: -.014, chin: .023, swing: .754,
  },
  lou: {
    style: 'trail', hairStyle: 'crop', shape: 'long', smile: 'warm', hurt: 'gasp', roundSpecs: true, silver: true,
    skin: 0xcd8955, hair: 0x746054, shirt: 0xe8cf8f, pants: 0x5a492d, boots: 0x624129,
    shoulder: .192, chest: .19, waist: .181, hip: .169, depth: .129, sleeve: .079,
    leg: 1.01, spine: .469, arm: 1.03, lean: .059, collar: .067,
    shift: .015, elbow: .077, tilt: .038, chin: -.023, swing: .868,
  },
  oscar: {
    style: 'trade', hairStyle: 'receding', shape: 'round', smile: 'grin', hurt: 'worried', beard: true,
    skin: 0xd99a5d, hair: 0x52392b, shirt: 0x394752, pants: 0x3b4447, boots: 0x52352a,
    shoulder: .208, chest: .22, waist: .22, hip: .201, depth: .168, sleeve: .096,
    leg: .903, spine: .478, arm: .947, lean: .059, collar: .079,
    shift: -.02, elbow: .192, tilt: -.012, chin: .006, swing: .76,
  },
  evie: {
    style: 'cardigan', hairStyle: 'bun', shape: 'round', smile: 'friendly', hurt: 'uneasy', roundSpecs: true, lashes: true,
    skin: 0xd09564, hair: 0xa69580, shirt: 0xf5db98, pants: 0x5a4140, boots: 0x613927,
    shoulder: .183, chest: .203, waist: .186, hip: .214, depth: .156, sleeve: .089,
    leg: .901, spine: .458, arm: .931, lean: .041, collar: .07,
    shift: -.015, elbow: .146, tilt: -.019, chin: -.013, swing: .932,
  },
  willa: {
    rest: 'hip',
    style: 'range', hairStyle: 'braid', shape: 'heart', smile: 'friendly', hurt: 'grit', lashes: true,
    skin: 0xd7854a, hair: 0x79321b, shirt: 0xf6d689, pants: 0x394864, boots: 0x593422,
    shoulder: .204, chest: .212, waist: .169, hip: .205, depth: .148, sleeve: .087,
    leg: 1.041, spine: .475, arm: 1.021, lean: -.025, collar: .071,
    shift: .034, elbow: .091, tilt: .034, chin: .007, swing: 1.06,
  },
  jo: {
    style: 'cook', hairStyle: 'coils', shape: 'round', smile: 'laugh', hurt: 'gasp', lashes: true,
    skin: 0x9e5338, hair: 0x342028, shirt: 0xf7e7b8, pants: 0x554040, boots: 0x472923,
    shoulder: .193, chest: .214, waist: .205, hip: .21, depth: .169, sleeve: .089,
    leg: .945, spine: .462, arm: .97, lean: .016, collar: .072,
    shift: .027, elbow: .168, tilt: .018, chin: .031, swing: 1.02,
  },
  doug: {
    rest: 'belt',
    style: 'climber', hairStyle: 'quiff', shape: 'square', smile: 'beam', hurt: 'grit', beard: true,
    skin: 0xe6a46c, hair: 0x572b21, shirt: 0xd46d27, pants: 0x38485d, boots: 0x73382a,
    shoulder: .224, chest: .226, waist: .169, hip: .179, depth: .154, sleeve: .094,
    leg: 1.044, spine: .491, arm: 1.047, lean: -.017, collar: .077,
    shift: .014, elbow: .217, tilt: .009, chin: .044, swing: 1.16,
  },
  miho: {
    style: 'safety', hairStyle: 'bob', shape: 'heart', smile: 'steady', hurt: 'wince', squareSpecs: true, lashes: true,
    skin: 0xcc8552, hair: 0x291e21, shirt: 0x2c5a68, pants: 0x324a53, boots: 0x483429,
    shoulder: .173, chest: .174, waist: .142, hip: .171, depth: .128, sleeve: .072,
    leg: .967, spine: .43, arm: .94, lean: .017, collar: .058,
    shift: .021, elbow: .121, tilt: .022, chin: -.031, swing: .812,
  },
  nate: {
    style: 'ranger', hairStyle: 'crop', shape: 'long', smile: 'friendly', hurt: 'worried', roundSpecs: true,
    skin: 0xb66f46, hair: 0x463024, shirt: 0xf2dfaf, pants: 0x635035, boots: 0x5b3423,
    shoulder: .19, chest: .187, waist: .158, hip: .17, depth: .131, sleeve: .073,
    leg: 1.049, spine: .505, arm: 1.045, lean: .025, collar: .064,
    shift: .018, elbow: .085, tilt: .028, chin: .034, swing: .985,
  },
  robin: {
    style: 'trail', hairStyle: 'coils', shape: 'taper', smile: 'warm', hurt: 'wince',
    skin: 0xb97145, hair: 0x2b1d24, shirt: 0x427981, pants: 0x334957, boots: 0x56332a,
    shoulder: .184, chest: .19, waist: .153, hip: .18, depth: .132, sleeve: .078,
    leg: .981, spine: .473, arm: .986, lean: .029, collar: .066,
    shift: -.026, elbow: .103, tilt: -.024, chin: .019, swing: 1.073,
  },
  sylvie: {
    style: 'trail', hairStyle: 'pony', shape: 'oval', smile: 'beam', hurt: 'worried', lashes: true,
    skin: 0xeda771, hair: 0xad5a2e, shirt: 0xf4d89e, pants: 0x364453, boots: 0x5b332a,
    shoulder: .192, chest: .195, waist: .166, hip: .2, depth: .14, sleeve: .081,
    leg: .94, spine: .448, arm: .965, lean: .034, collar: .065,
    shift: .023, elbow: .18, tilt: .019, chin: .04, swing: .938,
  },
  june: {
    rest: 'hip',
    style: 'baker', hairStyle: 'bob', shape: 'taper', smile: 'warm', hurt: 'gasp', lashes: true,
    skin: 0xd68a5b, hair: 0x261b25, shirt: 0xf6d3a1, pants: 0x534145, boots: 0x5a372c,
    shoulder: .175, chest: .18, waist: .152, hip: .182, depth: .137, sleeve: .077,
    leg: .921, spine: .455, arm: .929, lean: -.018, collar: .061,
    shift: -.021, elbow: .134, tilt: -.034, chin: .012, swing: 1.065,
  },
}

// A visitor can share a jacket cut without picking up the same mannerism.
// Everyone else lets both hands hang loose.
const guestRest: Partial<Record<VisitorId, Appearance['rest']>> = {
  iris: 'hip', abe: 'belt', ed: 'hip', ada: 'belt', lena: 'hip', gus: 'belt',
  zed: 'hip', vera: 'belt', beck: 'hip', pat: 'belt',
}
export const appearances: Record<string, Appearance> = {
  ...cast,
  eddie: {
    ...cast.leon, style: 'logger', hairStyle: 'crop', beard: true, hair: 0x542e1f,
    skin: 0xac6a45, shirt: 0x1e4851, pants: 0x303c49, jacket: 0xe4962f,
    shoulder: .223, spine: .486, lean: .029, rest: 'belt',
  },
}
for (const id of Object.keys(guests) as VisitorId[]) {
  const { build, hairStyle, skin, hair, jacket } = guests[id]
  appearances[id] = {
    ...cast[build], hairStyle, skin, hair, jacket,
    rest: guestRest[id], silver: ['abe', 'gus', 'vera', 'pat'].includes(id),
  }
}

// People passing through town have no persistent resident record. Keep
// their build and silhouette stable from the driver's seat to the pavement.
const visitors: Appearance[] = [
  { ...cast.martin, style: 'blouse', hairStyle: 'crop', hair: 0x39252b, skin: 0x925337, squareSpecs: false },
  { ...cast.mel, style: 'cardigan', hairStyle: 'pony', hair: 0x9b5a2d, skin: 0xe8a368, smile: 'friendly', rest: 'hip' },
  { ...cast.robin, style: 'trade', hairStyle: 'quiff', roundSpecs: true, skin: 0xc67640 },
  { ...cast.paz, style: 'blouse', hairStyle: 'bob', hair: 0x39252b, skin: 0xa86d3b, smile: 'reserved' },
  { ...cast.jo, style: 'cardigan', hairStyle: 'crop', roundSpecs: true, skin: 0xd49465, rest: 'belt' },
  { ...cast.oscar, style: 'blouse', hairStyle: 'coils', hair: 0x392927, skin: 0x884329, smile: 'steady' },
]
export function passerby(index: number) {
  return visitors[index % visitors.length]
}

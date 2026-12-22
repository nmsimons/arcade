import { crags } from './canyon.ts'
import type { Point } from './flight.ts'
import type { Cell } from './geometry.ts'
import { climbingFace, type Face, type Hold } from './holds.ts'

// Coordinates are right along the wall, out from it and up. Cracks
// drift across the face. Shorter seams branch off and rejoin them.
export const pitches = crags.flatMap(({ x, y, z, pitches, normal }, group) => {
  let bottom = z
  return pitches.map(([offset, recess, height], index) => {
    const seed = group * 13 + 5 * index
    const lanes = height > 10 || group === 3 ? 5 : 3
    const w = lanes * 0.66
    const depth = (z: number) => Math.max(0, Math.min(1, (height - z) * 2.6)) *
      (0.054 + 0.03 * Math.sin(z * 1.08 + seed) + 0.018 * Math.sin(z * 1.93))
    const rock = holds(height, seed, lanes, depth)
    let route: Face | undefined
    const pitch = {
      x: x + offset, y: y + normal * recess, normal, bottom, height, w, group, seed, rock, depth,
      face: () => route ??= climbingFace(rock, depth, height),
    }
    bottom += height
    return pitch
  })
})
export type Pitch = (typeof pitches)[number]

// A cliff is one connected stack. When a lower tier hides the pilot,
// the wall above it must not hang in mid-air or flash past the lens as
// the camera turns. Keep every supporting ledge below the cut intact.
export function clearOverhangs(covered: Set<object>, near: Map<object, number>) {
  let group = -1, minimum = 0
  for (const pitch of pitches) {
    if (group !== pitch.group) {
      if (!covered.has(pitch)) continue
      group = pitch.group
      minimum = 0
    }
    covered.add(pitch)
    minimum = Math.max(minimum, near.get(pitch) ?? 0)
    if (minimum) near.set(pitch, minimum)
  }
}

function holds(height: number, seed: number, lanes: number, depth: (z: number) => number) {
  const mid = (lanes-1)/2
  const ledges: Hold[] = []
  for (let lane = -mid; lane <= mid; ++lane) {
    const phase = seed + lane * 8.6
    const rows = Math.round((height - .61) / (lane ? .51 + .036 * Math.sin(phase) : .469 + .014 * Math.sin(phase))) + 1
    for (let i = 0; i < rows; ++i) {
      const t = phase + i * 2.19
      const level = .28 + i * (height - .61) / (rows - 1)
      const z = level + .049 * Math.sin(t) + .034 * Math.cos(t * 2.03)
        + (lane ? .187 * Math.sin(.65 * level + phase)*Math.sin(Math.PI*i/(rows-1)) : 0)
      // Leave solid plates between the outer veins. The centre line
      // always supports a continuous ascent without a leap.
      if (lane && i > 3 && i < rows-2 &&
        Math.sin(z * .84 + phase * .61) + .62 * Math.sin(z*.39 + seed) < (Math.abs(lane)===2 ? .19 : -.71)) continue
      const side = (i + seed + lane) % 2 ? 1 : -1
      const sway = .256 * Math.sin(seed + z * .57) + .104 * Math.cos(z*.81+seed*1.7)
      const u = 1.22 * lane + sway + .062*Math.sin(phase+z*1.1) + side * (.296 + .048 * Math.sin(t*.67))
      ledges.push({
        u, z,
        width: .526 + .222 * Math.sin(t) + .085 * Math.cos(i * .75),
        depth: depth(z) + .122 + .043 * Math.cos(t),
        // The solver uses a common lip tone to favour the same crack.
        color: [0xa3a3a0,0xb3ab9f,0xd3b78e,0xb9af9b,0xaea69a][lane+2],
      })
    }
  }
  return ledges
}

// A few broad planes carry the full height of the cliff. Short flakes
// bed into them at one end, so the handholds follow the stone even when
// their individual lips are too small to draw at flight scale.
export function cracks(cell: Cell, p: Pitch) {
  const { x, y, bottom, height, normal, w, rock, depth, seed } = p
  const at = (u: number, q: number, z: number): Point => [x-normal*u,y-normal*q,bottom+z]
  const m = cell(x,y)
  const start = m.data.length
  const material = m.material
  m.material = 14
  const n = Math.round(height / 1.82)
  const colors = [0x858187,0x968f86,0x7a7881,0x837e7c,0x958e88]
  let low: Point[] = []
  for (let i=0; i<=n; ++i) {
    const line = []
    const z = i === 0 ? -.21 : i * height/n
    const drift = Math.sin(.38*z + seed)
    const vein = .32 + Math.sin(.36*z+seed)*.16
    const splits = [0, .104, vein-.05, vein, vein+.125,.77+drift*.086,.91,1]
    for (let j=0; j<splits.length; ++j) {
      const edge = j===0 || j===splits.length-1
      const rise = i===0 || i===n ? 0 : .68*Math.sin(3.7*j+i*1.6+seed)
      const u = w*(2*splits[j]-1) + (edge ? 0 : .071*Math.sin(3.1*j+i*.84))
      const q = edge || i===n ? 0 : depth(z) - (j===3 ? .18 : .054) + .044*Math.cos(1.7*j + i*3 + seed)
      line.push(at(u,q,z+rise))
      if (!j || !low.length) continue
      const color = j===3 ? 0x64626c : colors[(seed+2*j+Math.floor(i*.43+j*.2))%colors.length]
      m.quad(low[j-1], low[j], line[j], line[j-1],color)
    }
    low = line
  }
  m.part(start, p)
  m.material = material
  const chips = cell(x,y,1)
  const chipStart = chips.data.length
  const old = chips.material
  chips.material = 14
  for (const h of rock) {
    const { u,z,depth:q } = h
    const turn = Math.sin(u*11.4 + z*7.07)
    const tilt = .111 * Math.cos(3.3*z+seed)
    const span = h.width*(.99+.4*Math.sin(z*2.84))
    const l = Math.max(-w,u-span*(1+turn*.49)), r = Math.min(w,u+span*(1-turn*.49))
    // A deep, slanted flake extending out of the seam. The high point
    // of its chipped rim is the contact used by both hands and boots.
    const left = at(l, -.047, z+tilt), right = at(r, -.047, z-tilt)
    const a = at(u-.58*(u-l),q-.032,z+tilt*.51), b = at(u+.61*(r-u),q-.028,z-tilt*.56)
    const palm = at(u,q,z), back = at(u-.136*turn,-.19,z+.026)
    const drop = .35+.17*turn
    const flank = at(u+.16*turn-.62*(u-l),q-.094,z-drop*.78)
    const toe = at(u+.08*turn+.54*(r-u),q-.071,z-drop)
    const base = at(u+.35*turn,-.135,z-drop-.35)
    const face = colors[Math.floor(z*1.33+u+seed+10)%colors.length]
    const lip = h.color - (turn > .38 ? 0x020301 : 0x161512)
    chips.quad(left,a,palm,back,lip)
    chips.quad(back,palm,b,right,lip)
    chips.quad(left,flank,palm,a,face)
    chips.quad(palm,toe,right,b,face+0x0c0908)
    for(const pt of [palm,flank,toe])chips.vertex(pt,face+0x28221c)
    for(const pt of [left,base,flank,flank,base,toe,toe,base,right])chips.vertex(pt,face-0x100f0c)
  }
  chips.part(chipStart, p)
  chips.material = old
}

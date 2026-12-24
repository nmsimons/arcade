import type { Cell, Mesh } from './geometry.ts'
import type { Morning } from './daybook.ts'

// Two timber portals, a suspended footway and wire ropes anchored on
// the bank. The deck and the contact surface share each plank joint.
// Both ends sit on surveyed two-metre rows. A joint halfway between
// them would let the last triangle of the bank cut through the boards.
export const footbridge = { x: 994, y: -24, half: 20, w: 1.08, h: 4 }
export const timberMark = 0x1484c7
const { x, y, half, w, h } = footbridge
const wood = 0x885436
export const gapHalf = 2
// The river and supports belong to the valley. Only eight planks change
// between shifts. A relief crew can eventually get timber in overland.
export function crossingState(morning?: Morning) {
  if (morning?.season && morning.number === 46) return 'split'
  if (!morning?.season || morning.number < 47) return 'original'
  if (morning.season.keepsakes?.bridge) return 'repaired'
  return morning.number <= 56 ? 'open' : 'original'
}
const sag = 1.85
const dip = (n: number) => 1 - (n / half) ** 2
const joint = (n: number) => h - sag * dip(n)
const cable = (n: number) => h + 4.3 - (sag + 2.93) * dip(n)
export function deck(yPos: number) {
  const n = Math.abs(yPos - y) * 2
  const i = Math.floor(n)
  return joint(i/2) + (joint((i+1)/2)-joint(i/2))*(n-i)
}
export function abutments(a: number, b: number, z: number) {
  const along = Math.abs(b-y)-half, across = Math.abs(x-a)
  if (along < -6 || along > 12 || across > 12) return z
  const t = Math.max(0, Math.min(1, (along+5)/4, (12-along)/6, (11-across)/7))
  return z + (h-z)*t*t*(3-2*t)
}
export function bridgeSurface(a: number, b: number, fromZ: number, z: number, washedOut = false) {
  const side = Math.abs(a-x), n = Math.abs(b-y)
  if (n > half+.18 || side > w+.18) return z
  const floor = deck(b)
  if (fromZ < floor-.32) return z // swimming under the planks
  if (n > half-.18 && (side > w-.16 || fromZ > h+2.4)) return h+4.55
  if (side >= w-.085) return fromZ > floor+1.8 ? cable(n) : floor+1.01
  if (washedOut && n < gapHalf) return z
  return Math.max(z,floor)
}

function plank(m: Mesh, i: number, fresh = false) {
  const a = i/2, b = (i+1)/2, l = joint(a), r = joint(b)
  const u = y+a, v = y+b
  const timber = fresh ? [0xf0b263, 0xe4a457, 0xffce7d, 0xd88b44][(i + 4) % 4] :
    [0xbc8351,0xb37d50,0xc48d59,0xc9905d,0xb98453][Math.abs(i)%5]
  for(const [d,color] of [[0,timber],[-.12,wood]]) {
    m.quad([x-w,u,l+d],[x+w,u,l+d],[x+w,v,r+d],[x-w,v,r+d],color)
  }
  for (const side of [-1,1]) {
    const p = x+w*side
    m.quad([p,u,l],[p,v,r],[p,v,r-.12],[p,u,l-.12],fresh ? timberMark : wood)
    if (fresh) {
      const q = p - side * .21
      m.quad([p,u+.08,l+.012],[q,u+.08,l+.012],[q,v-.08,r+.012],[p,v-.08,r+.012],timberMark)
    }
  }
}

export function centreDeck(m: Mesh, state: ReturnType<typeof crossingState>) {
  m.material = 8
  if (state !== 'open') {
    for (let i = -2 * gapHalf; i < 2 * gapHalf; i++) plank(m, i, state === 'repaired')
    if (state === 'split') {
      // Tom's photograph catches the telltale split and the crew's
      // chalk marks. The plank still bears weight until tonight.
      const mark = (a: number, b: number, u: number, v: number, color: number) => {
        const z = (t: number) => deck(y + t) + .014
        m.quad([x+a,y+u,z(u)], [x+b,y+v,z(v)], [x+b,y+v+.056,z(v+.056)], [x+a,y+u+.056,z(u+.056)], color)
      }
      mark(-w, .18, .1, .28, 0x552917)
      mark(.18, .86, .28, .18, 0x552917)
      for (const d of [-1, 1]) {
        mark(d * .52 - .18, d * .52 + .18, .065, .37, 0xffd14b)
        mark(d * .52 - .18, d * .52 + .18, .37, .065, 0xffd14b)
      }
    }
  } else {
    for (const s of [-1,1]) {
      const v = y + s * gapHalf, z = joint(gapHalf)
      m.quad([x-w,v,z],[x+w,v,z],[x+w,v,z-.12],[x-w,v,z-.12],wood)
      // Survey tape on the surviving hand lines, clear of the walk.
      for (const side of [-1,1]) {
        const p = x + side * w
        m.tube([p,v,z+.9],[p,v,z+1.13],.089,0xff6326,5)
        m.quad([p,v,z+1.08],[p,v,z+.96],[p+side*.5,v-s*.19,z+.72],[p+side*.57,v-s*.21,z+.82],0xff6326)
      }
    }
  }
  return new Float32Array(m.data)
}

export function suspension(cell: Cell) {
  const m = cell(x,y)
  const material = m.material
  const start = m.data.length
  const cap = 0xd7954b, steel = 0x48585d, rope = 0x685e51
  m.material = 8
  for (let i = -half*2; i < half*2; i++) {
    if (i < -2 * gapHalf || i >= 2 * gapHalf) plank(m, i)
  }
  m.part(start, footbridge)
  for(const s of [-1,1]) {
    const ropes = m.data.length
    const p = x+w*s
    for(let n=-half;n<half;n+=2) {
      const end = n+2
      for(const [z1,z2,r,color] of [
        [cable(n),cable(end),.066,steel],
        [joint(n)+1.01,joint(end)+1.01,.056,rope],
        [joint(n)-.15,joint(end)-.15,.084,steel],
      ])m.tube([p,y+n,z1],[p,y+end,z2],r,color,5)
      if(n>-half)m.tube([p,y+n,joint(n)-.17],[p,y+n,cable(n)],.032,steel,4)
    }
    m.part(ropes, footbridge)
    const portal = m.data.length
    const v = y+s*half
    m.box(x-w-.26,v-.19,h+3.89,2*w+.52,.38,.34,wood)
    for (const side of [-1,1]) {
      const u = x+w*side
      m.box(u-.32,v-.49,h-1.4,.64,.98,1.7,0x928d7c)
      m.box(u-.15,v-.17,h+.3,.3,.34,4.17,wood)
      m.box(u-.18,v-.2,h+4.27,.36,.4,.22,cap)
      m.box(u-.16,v-.18,h+1.32,.32,.36,.19,cap)
      m.tube([u,v,h+4.33],[u+side*1.84,v+s*5.1,h+.16],.067,steel,5)
      m.box(u+side*1.84-.28,v+s*5.1-.28,h-.9,.56,.56,1.23,0x847b69)
    }
    m.part(portal)
  }
  m.material = material
}

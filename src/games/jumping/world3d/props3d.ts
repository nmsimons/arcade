/**
 * Crates and balls as solids (docs/jumping-3d-renderer.md, section 5). A crate is the Codex prototype's cube: its
 * square in the side view, turning with the physics body, as deep as it is wide, centred on the play plane and pushed
 * back if its front would pass the cut; its front art, top and ends are the prototype's (below). A ball is a
 * sphere about the play plane, shaded in a few flat bands by the room's real light (gl3d.ts), its mark turning with
 * the roll.
 */
import { drawLabLogo, LAB_LOGO_HEIGHT, LAB_LOGO_WIDTH } from '../../../branding/lab.ts'
import { BALL_COLOR } from '../challengeRender.ts'
import type { Prop } from '../challenge.ts'
import type { hangingPanels } from '../wallLoosePanels.ts'
import { parseColor } from '../webgl/recorder.ts'
import { CUT_Z, DEPTH_RANGE, WALL_Z, planeScale, project, rounding, type View3D } from './space.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'
import { facetTone, scaleColor } from './palette3d.ts'
import { PIXEL_TOLERANCE, crateSliding, fillSnappedRect, pixelGrid, snapLength, snapRect } from '../pixelGrid.ts'

/**
 * The crate is the Codex prototype's, matched rather than interpreted (the owner: "The crates of the GPT prototype
 * are really good"): its cube from `addCrate` in its lookTargetDepth.ts, its top and ends from the crate block of its
 * solid shader (webgl/glFrame.ts), its light crate's front from its lookTargetCrate.ts and its heavy crate's from its
 * challengeRender.ts. What differs is only that here the crate takes the room's real light and casts real shadows.
 */
const CRATE_BODY = { light: '#b2a28d', heavy: '#6b777d' }
/** Its faces: a top 14 units of lightness above the body, every other face (ends and underside) 6 below. */
const crateFaces = (body: string) => ({ top: facetTone(body, 14), side: facetTone(body, -6) })
const LIGHT_FACES = crateFaces(CRATE_BODY.light), HEAVY_FACES = crateFaces(CRATE_BODY.heavy)
/** The light crate's corner plates as a share of its side, carried over its top and ends: (.42, .46, .48) on a top, (.24, .28, .3) on an end. */
const PLATE = 13 / 70, INSET = 12 / 70, LIP = .035
const PLATE_TOP = '#6b757a', PLATE_END = '#3d474d'

// Blend the resting end and top colours by the squared upward component.
// Cache the 8-bit blend levels so stacks at rest share their paint each frame.
function crateTones(faces: typeof LIGHT_FACES, step: number) {
  const alpha = step.toString(16).padStart(2, '0')
  const blend = (side: string, top: string) => layered([side, top + alpha])
  const color = blend(faces.side, faces.top), inset = scaleColor(color, .925)
  // The far plates fade into the top, where they would otherwise stick out as grey slivers.
  return { color, inset, lip: scaleColor(color, 1.06), plate: blend(PLATE_END, PLATE_TOP),
    farPlate: blend(PLATE_END, faces.top), farInset: blend(PLATE_END, scaleColor(faces.top, .925)) }
}
const lightTones: ReturnType<typeof crateTones>[] = [], heavyTones: ReturnType<typeof crateTones>[] = []

/**
 * Where a prop's solid stands in the room's depth: its front, and its depth, as the prototype's `crateDepth` and
 * `crateFront` place it, but ending at the wall: the prototype lets a crate deeper than the room run on behind it.
 */
export function propDepth(prop: Prop) {
  const front = Math.max(CUT_Z, -prop.size / 2)
  return { front, depth: Math.min(prop.size, WALL_Z - front) }
}

/**
 * A crate's cube without its front (drawn as art on the front's own plane): four faces through the depth, shaded
 * continuously from end to top as they turn upward, and its back. A light crate's faces carry the plates at
 * their corners, a centre inset (times 0.925) and a lip at the front (times 1.06) along their edge bands.
 */
export function crateSolid(mesh: MeshBuilder, prop: Prop, id: number, seat?: CrateSeat) {
  let r = prop.size / 2, cx = prop.x, cy = prop.y - r, angle = prop.angle
  if (seat?.rect) {
    // Square to the screen: the cube stands exactly behind its front's pixels (crateSeats).
    const [left, top, right, bottom] = seat.rect
    r = (right - left) / (2 * seat.scale); angle = seat.angle
    cx = ((left + right) / 2 + seat.travelX - seat.origin.x - seat.solid[0]) / seat.scale; cy = ((top + bottom) / 2 - seat.origin.y - seat.solid[1]) / seat.scale
  }
  const cos = Math.cos(angle), sin = Math.sin(angle)
  const { front, depth } = propDepth(prop), back = front + depth, size = prop.size, heavy = prop.weight === 'heavy'
  const at = (u: number, v: number, z: number): Vec3 => [cx + u * cos - v * sin, cy + u * sin + v * cos, z]
  const faces = heavy ? HEAVY_FACES : LIGHT_FACES, tones = heavy ? heavyTones : lightTones
  const corners: [number, number][] = [[-r, -r], [r, -r], [r, r], [-r, r]]
  const across = heavy ? [0, 1] : [0, INSET, PLATE, 1 - PLATE, 1 - INSET, 1]
  // Bands through the depth measured from each end in the crate's own side, so a crate cut short by the wall still has
  // its back plates, at the wall, the size of its front ones.
  const along = heavy ? [front, back] : [...[0, LIP, INSET, PLATE].map(t => front + size * t), ...[PLATE, INSET, 0].map(t => back - size * t)]
  for (let i = 0; i < 4; i++) {
    const [u0, v0] = corners[i], [u1, v1] = corners[(i + 1) % 4]
    const eu = (v1 - v0) / (2 * r), ev = -(u1 - u0) / (2 * r), n: Vec3 = [eu * cos - ev * sin, eu * sin + ev * cos, 0]
    const step = Math.round(255 * Math.max(0, -n[1]) ** 2)
    const tone = tones[step] ??= crateTones(faces, step)
    for (let a = 0; a + 1 < across.length; a++) for (let b = 0; b + 1 < along.length; b++) {
      const s0 = across[a], s1 = across[a + 1], z0 = along[b], z1 = along[b + 1]
      let c = tone.color
      if (!heavy) {
        const x = (s0 + s1) / 2, z = (z0 + z1) / 2, y = (z - front) / size, rim = [Math.min(x, 1 - x), Math.min(y, (back - z) / size)]
        const inset = Math.min(...rim) > INSET
        if (Math.max(...rim) < PLATE) c = y < .5 ? tone.plate : inset ? tone.farInset : tone.farPlate
        else if (inset) c = tone.inset
        else if (y < LIP) c = tone.lip
      }
      const p = (s: number, z: number) => at(u0 + (u1 - u0) * s, v0 + (v1 - v0) * s, z)
      mesh.quad(p(s0, z0), p(s1, z0), p(s1, z1), p(s0, z1), n, c, id)
    }
  }
  mesh.quad(at(-r, -r, back), at(r, -r, back), at(r, r, back), at(-r, r, back), [0, 0, 1], faces.side, id)
}

/** The prototype draws a crate's front square within a thousandth of a radian of a quarter turn, so a resting one stays on whole pixels. */
const squareAngle = (angle: number, within = 1e-3) => {
  const quarter = Math.round(angle / (Math.PI / 2)) * Math.PI / 2
  return Math.abs(angle - quarter) < within ? quarter : angle
}
/**
 * Where a crate stands on the screen, worked out once a frame for its front art and its cube together, so the two
 * are one object. A crate square to the screen has its front on whole canvas pixels: `rect`, its left, top, right and
 * bottom, rounded once from the true projection of its front. (Rounding the crate on a plane whose own offset is
 * already rounded moved a crate pushed along under a following camera back and forth a pixel from one frame to the
 * next, and its cube, nudged as the room's solids are, slid under its front.) A tumbling crate is not rounded: its
 * front art is moved by the difference between its plane's nudge and a solid's there, so it stays on its cube.
 *
 * Crates that touch share a resting grid. Under a slow push the stack may cross only three pixels a second.
 * Keep the pixel layout, but carry the cube and all its front markings through the fraction of a pixel too.
 * Multisampling then shows the edge travelling between pixels. Keep vertical contact with the floor steady.
 */
export interface CrateSeat {
  scale: number; origin: { x: number; y: number }; solid: readonly [number, number]; plane: readonly [number, number]
  angle: number; rect: [number, number, number, number] | null; travelX: number
}
/** How near (world units) two crates' squares must come to share a grid. */
const TOUCHING = 1.5
/** A crate keeps its whole-pixel offset from its group's first until its true offset is this far (pixels) from it. */
const HOLD = .75
/** The furthest (pixels) a crate is held from its true place rather than take a step against its motion. */
const STRAY = 1.5
/** Whether a drawn step runs against the true motion on the screen (or happens with none). */
const against = (step: number, moved: number) => step !== 0 && (Math.abs(moved) < .02 || step * moved < 0)
/** Each crate's whole-pixel offset from its group's first, where it was last drawn and where it truly was (canvas pixels). */
const offsets = new WeakMap<Prop, { lead: Prop; x: number; y: number; drawn: readonly [number, number]; true: readonly [number, number] }>()
export function crateSeats(props: readonly Prop[], view: View3D): Map<Prop, CrateSeat> {
  const nudges = rounding(view), seats = new Map<Prop, CrateSeat>()
  // Each square crate's span before rounding: its pixels' size, and where their left and top would ideally start.
  const spans = new Map<Prop, { pixels: number; x: number; y: number }>()
  const crates = props.filter(prop => prop.kind === 'box' && !prop.gadget)
  for (const prop of crates) {
    const { front } = propDepth(prop), scale = planeScale(front) * view.zoom, origin = project(view, 0, 0, front)
    // A solid's nudge at the crate's front (gl3d.ts's mesh vertex shader), and the nudge of the art plane there.
    const t = Math.min(1, Math.max(0, front / CUT_Z))
    const solid = [nudges.play[0] + (nudges.cut[0] - nudges.play[0]) * t, nudges.play[1] + (nudges.cut[1] - nudges.play[1]) * t] as const
    const plane = [Math.round(origin.x) - origin.x, Math.round(origin.y) - origin.y] as const
    // Square, too, while its tilt moves no corner half a pixel: a crate rocking that little on a pushed stack would
    // otherwise drop off the grid and back, a pixel's hop each time.
    const angle = squareAngle(prop.angle, Math.max(1e-3, 1 / (prop.size * scale))), quarters = angle / (Math.PI / 2)
    seats.set(prop, { scale, origin, solid, plane, angle, rect: null, travelX: 0 })
    if (Math.abs(quarters - Math.round(quarters)) > 1e-9) continue
    const size = prop.size * scale, pixels = Math.max(1, Math.round(size))
    spans.set(prop, { pixels, x: (prop.x - prop.size / 2) * scale + origin.x + (size - pixels) / 2, y: (prop.y - prop.size) * scale + origin.y + (size - pixels) / 2 })
  }
  const touching = (a: Prop, b: Prop) => Math.abs(a.x - b.x) <= (a.size + b.size) / 2 + TOUCHING && Math.abs(a.y - a.size / 2 - b.y + b.size / 2) <= (a.size + b.size) / 2 + TOUCHING
  const square = crates.filter(prop => spans.has(prop)), placed = new Set<Prop>()
  for (const first of square) {
    if (placed.has(first)) continue
    const lead = spans.get(first)!, left = Math.round(lead.x + PIXEL_TOLERANCE), top = Math.round(lead.y + PIXEL_TOLERANCE)
    const group = [first]
    placed.add(first)
    for (let i = 0; i < group.length; i++) for (const other of square) if (!placed.has(other) && touching(group[i], other)) { placed.add(other); group.push(other) }
    const moving = group.some(crateSliding)
    for (const prop of group) {
      // Its whole pixels from the first, kept from the last frame until it has truly moved most of a pixel, so the
      // physics' small tremor at a half pixel does not show as a hop.
      const span = spans.get(prop)!, dx = span.x - lead.x, dy = span.y - lead.y, last = offsets.get(prop)
      const kept = last && last.lead === first ? last : null
      let x = left + (kept && Math.abs(dx - kept.x) < HOLD ? kept.x : Math.round(dx + PIXEL_TOLERANCE))
      let y = top + (kept && Math.abs(dy - kept.y) < HOLD ? kept.y : Math.round(dy + PIXEL_TOLERANCE))
      // Never a step against the crate's own motion on the screen, nor one while it is still there: a crate slipping
      // back on the one below, as the stack is pushed, misses a step forward rather than taking one back.
      if (last) {
        if (against(x - last.drawn[0], span.x - last.true[0]) && Math.abs(last.drawn[0] - span.x) < STRAY) x = last.drawn[0]
        if (against(y - last.drawn[1], span.y - last.true[1]) && Math.abs(last.drawn[1] - span.y) < STRAY) y = last.drawn[1]
      }
      offsets.set(prop, { lead: first, x: x - left, y: y - top, drawn: [x, y], true: [span.x, span.y] })
      const seat = seats.get(prop)!
      seat.rect = [x, y, x + span.pixels, y + span.pixels]
      if (moving) seat.travelX = span.x - x
    }
  }
  return seats
}
/** The light crate's front, the prototype's (its lookTargetCrate.ts): parts on a 70 unit crate, flat fills on whole pixels. */
const MOCK = 70, MARK = '#625746'
const FRONT = { body: '#b2a28d', top: '#c9b69e', foot: '#8e8170', panel: '#a29380', corner: '#4a5258', tag: '#776c5e' } as const

/** A crate's front, on its own plane at the crate's front: the prototype's light crate, and its heavy crate (today's, bevels and all). */
export function drawCrateFront(ctx: CanvasRenderingContext2D, b: Prop, seat?: CrateSeat) {
  const r = b.size / 2, x = b.x - r, y = b.y - b.size
  ctx.save()
  if (seat && !seat.rect) ctx.translate((seat.solid[0] - seat.plane[0]) / seat.scale, (seat.solid[1] - seat.plane[1]) / seat.scale)
  ctx.translate(b.x, b.y - r); ctx.rotate(seat ? seat.angle : squareAngle(b.angle)); ctx.translate(-b.x, -b.y + r)
  const grid = pixelGrid(ctx), crisp = grid.square
  let [left, top, width, height] = snapRect(grid, x, y, b.size, b.size)
  if (seat?.rect && grid.square) {
    // The seat's pixels, in this context's units (the plane's offset is whole pixels, so they stay whole).
    const { a, b: skew, c, d, e, f } = grid, det = a * d - skew * c
    const local = (dx: number, dy: number) => [(d * (dx - e) - c * (dy - f)) / det, (a * (dy - f) - skew * (dx - e)) / det]
    // All parts snap on the original grid, then move together, even after a quarter turn.
    if (seat.travelX) ctx.translate(d * seat.travelX / det, -skew * seat.travelX / det)
    const [u0, v0] = local(seat.rect[0], seat.rect[1]), [u1, v1] = local(seat.rect[2], seat.rect[3])
    left = Math.min(u0, u1); top = Math.min(v0, v1); width = Math.abs(u1 - u0); height = Math.abs(v1 - v0)
  }
  if (b.weight !== 'heavy') {
    const k = width / MOCK
    const rect = (rx: number, ry: number, w: number, h: number, color: string) => { ctx.fillStyle = color; fillSnappedRect(ctx, left + rx * k, top + ry * k, w * k, h * k, grid) }
    rect(0, 0, MOCK, MOCK, FRONT.body); rect(0, 0, MOCK, 2, FRONT.top); rect(0, MOCK - 4, MOCK, 4, FRONT.foot)
    rect(12, 12, MOCK - 24, MOCK - 24, FRONT.panel); rect(12, 12, MOCK - 24, 2, FRONT.foot)
    for (const [cxp, cyp] of [[0, 0], [MOCK - 13, 0], [0, MOCK - 13], [MOCK - 13, MOCK - 13]]) rect(cxp, cyp, 13, 13, FRONT.corner)
    if (b.branded) {
      rect(26, 3, 18, 4, FRONT.tag)
      const logoWidth = (MOCK - 28) * k, logoHeight = logoWidth * LAB_LOGO_HEIGHT / LAB_LOGO_WIDTH
      drawLabLogo(ctx, left + (width - logoWidth) / 2, top + (width - logoHeight) / 2, logoWidth, MARK)
    }
    ctx.restore(); return
  }
  const face = () => {
    ctx.beginPath()
    if (crisp) {
      const pixel = 1 / grid.scale
      ctx.rect(left + pixel, top, width - pixel * 2, height); ctx.rect(left, top + pixel, width, height - pixel * 2)
    } else ctx.roundRect(x, y, b.size, b.size, 2)
  }
  ctx.fillStyle = CRATE_BODY.heavy
  face(); ctx.fill()
  ctx.save(); ctx.clip()
  const lit = snapLength(grid, 2), litSide = snapLength(grid, 1.5), shadeBottom = snapLength(grid, 3), shadeSide = snapLength(grid, 2)
  ctx.fillStyle = '#ffffff30'
  ctx.fillRect(left, top, width - shadeSide, lit); ctx.fillRect(left, top + lit, litSide, height - lit - shadeBottom)
  ctx.fillStyle = '#26382d24'
  ctx.fillRect(left, top + height - shadeBottom, width, shadeBottom); ctx.fillRect(left + width - shadeSide, top, shadeSide, height - shadeBottom)
  ctx.restore()
  const seam = Math.max(1, b.size * .025), inset = b.size * .12
  ctx.fillStyle = '#4d5b62'
  for (const fraction of [1 / 3, 2 / 3]) fillSnappedRect(ctx, left + width * fraction - seam, top + inset, seam * 2, height - inset * 2, grid)
  ctx.fillStyle = '#b6c1c5'; ctx.beginPath()
  for (const dx of [inset, width - inset]) for (const dy of [inset, height - inset]) {
    ctx.moveTo(left + dx + seam, top + dy); ctx.arc(left + dx, top + dy, seam, 0, Math.PI * 2)
  }
  ctx.fill()
  if (b.branded) {
    const logoWidth = width * .76, logoHeight = logoWidth * LAB_LOGO_HEIGHT / LAB_LOGO_WIDTH
    drawLabLogo(ctx, left + (width - logoWidth) / 2, top + (height - logoHeight) / 2, logoWidth, '#b6c1c5')
  }
  ctx.restore()
}

/**
 * A ball's sphere about the play plane, whatever its size: the robot pushes it, stands on it and other things rest
 * against it in that plane, so its outline there is the one the game's contacts are worked out for. A big ball comes
 * forward through the cut. Stood back behind the cut, its outline was drawn higher than the contacts' by the eye's
 * pitch over that depth, and the robot's hands pushed at air a few units short of it (the owner: "Why don't the
 * player hands touch the ball?"). Only a ball too big for the depth buffer's near side is stood back.
 * Each vertex's normal is the sphere's own, and its last word marks it as a ball for the shader: 100 plus the roll
 * for a light ball, 1000 plus it for a heavy one.
 */
/** The furthest forward a ball's front may come: inside the depth buffer's range, and behind water's tint (frame3d.ts). */
export const BALL_NEAR = DEPTH_RANGE - 60
export function ballSolid(mesh: MeshBuilder, prop: Prop, id: number) {
  const r = prop.size / 2, cx = prop.x, cy = prop.y - r, cz = Math.max(0, r - BALL_NEAR)
  const steps = ballSteps(r)
  const roll = ((prop.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  const ball = (prop.weight === 'heavy' ? 1000 : 100) + roll, color = prop.weight === 'heavy' ? '#6b777d' : BALL_COLOR
  mesh.sphere(unitSphere(steps), cx, cy, cz, r, color, id, ball)
}

const ballSteps = (radius: number) => radius > 55 ? 40 : radius > 22 ? 24 : 16

/** How far the actual ball recedes from its circular profile at a palm's depth.
 * Each latitude ring is a regular polygon. At a fixed z, intersect the palm
 * radius with the plane joining two rings, using their chord mid-angles. */
export function ballGripInset(radius: number, nx: number, ny: number, z: number) {
  const step = 2 * Math.PI / ballSteps(radius), chord = Math.cos(step / 2)
  const middle = (angle: number) => (Math.floor(angle / step) + .5) * step
  if (Math.abs(z) >= radius) return radius
  let distance = Math.sqrt(radius * radius - z * z)
  // Start on the smooth sphere. The first intersection can cross a facet edge.
  for (let pass = 0; pass < 2; pass++) {
    const longitude = middle(Math.atan2(z, nx * distance))
    const latitude = middle(Math.asin(ny * distance / radius))
    const horizontal = Math.cos(latitude) / chord
    const slope = nx * Math.cos(longitude) * horizontal + ny * Math.sin(latitude)
    if (slope <= 0) return radius
    distance = Math.max(0, Math.min(distance, (radius * chord - z * Math.sin(longitude) * horizontal) / slope))
  }
  return radius - distance
}

/** A sphere's corners as unit normals, three to a triangle, worked out once for each number of steps round it. */
const unitSpheres = new Map<number, Float32Array>()
function unitSphere(steps: number) {
  let kept = unitSpheres.get(steps)
  if (kept) return kept
  const unit = (i: number, j: number): Vec3 => {
    const u = i * 2 * Math.PI / steps, v = j * 2 * Math.PI / steps - Math.PI / 2
    return [Math.cos(u) * Math.cos(v), Math.sin(v), Math.sin(u) * Math.cos(v)]
  }
  const corners: number[] = []
  for (let j = 0; j < steps / 2; j++) for (let i = 0; i < steps; i++) {
    const a = unit(i, j), b = unit(i + 1, j), c = unit(i + 1, j + 1), d = unit(i, j + 1)
    if (j > 0) corners.push(...a, ...b, ...c)
    if (j + 1 < steps / 2) corners.push(...a, ...c, ...d)
  }
  kept = new Float32Array(corners)
  unitSpheres.set(steps, kept)
  return kept
}

/** The colour of layered flat paint: each layer over the last. */
export function layered(colors: readonly string[]) {
  let r = 0, g = 0, b = 0
  for (const color of colors) {
    const c = parseColor(color)
    if (!c) continue
    r = r * (1 - c[3]) + c[0] * c[3]; g = g * (1 - c[3]) + c[1] * c[3]; b = b * (1 - c[3]) + c[2] * c[3]
  }
  const hex = (v: number) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')
  return `#${hex(r)}${hex(g)}${hex(b)}`
}

/** How far the dropped corner of a loose panel stands off the wall, and the panel's thickness. */
const PANEL_LEAN = 5, PANEL_THICKNESS = 3
/** Today's thin shade along a loose panel's lower and side edge, and how far below the face today shows its thickness. */
const PANEL_EDGE = 1.2, PANEL_DROP = 3
type HangingPanel = ReturnType<typeof hangingPanels>[number]
/**
 * A loose panel as a plate: turned about its last bolt as today's art turns it, and leaning off the wall away from
 * the bolt, so its back touches the wall at the bolt and its dropped corner stands `PANEL_LEAN` proud. Its face is
 * the wall's paint; the joints' lip and shade that went with it are marks on the face; its edges show its thickness.
 */
/** A loose panel's outline on the wall, each corner with how far its face stands proud there. */
export function panelFitting(hanging: HangingPanel): (readonly [number, number, number])[] {
  const { corners, front } = panelFrame(hanging)
  return corners.map(p => [p[0], p[1], WALL_Z - front(p)] as const)
}
function panelFrame(hanging: HangingPanel) {
  const { panel, pivot, angle } = hanging, cos = Math.cos(angle), sin = Math.sin(angle)
  const turn = (x: number, y: number): [number, number] => [pivot[0] + (x - pivot[0]) * cos - (y - pivot[1]) * sin, pivot[1] + (x - pivot[0]) * sin + (y - pivot[1]) * cos]
  const far = pivot[0] < panel.x + panel.w / 2 ? turn(panel.x + panel.w, panel.y + panel.h) : turn(panel.x, panel.y + panel.h)
  const dx = far[0] - pivot[0], dy = far[1] - pivot[1], reach = dx * dx + dy * dy || 1
  const front = (p: readonly [number, number]) => WALL_Z - PANEL_THICKNESS - PANEL_LEAN * Math.max(0, ((p[0] - pivot[0]) * dx + (p[1] - pivot[1]) * dy) / reach)
  const corners = [turn(panel.x, panel.y), turn(panel.x + panel.w, panel.y), turn(panel.x + panel.w, panel.y + panel.h), turn(panel.x, panel.y + panel.h)]
  return { turn, front, corners }
}
export function panelSolid(mesh: MeshBuilder, hanging: HangingPanel, id: number) {
  const { panel, pivot } = hanging
  // The lean grows along the line from the bolt to the panel's far bottom corner (panelFrame).
  const { turn, front, corners } = panelFrame(hanging)
  const at = (p: readonly [number, number], back = 0): Vec3 => [p[0], p[1], front(p) + back]
  const a = at(corners[0]), b = at(corners[1]), d = at(corners[3])
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], length = Math.hypot(n[0], n[1], n[2]) || 1
  const normal: Vec3 = n[2] < 0 ? [n[0] / length, n[1] / length, n[2] / length] : [-n[0] / length, -n[1] / length, -n[2] / length]
  mesh.quad(at(corners[0]), at(corners[1]), at(corners[2]), at(corners[3]), normal, layered(hanging.face), id)
  // Today's dark edge: the panel's thickness showing below the face, which the eye, looking down, would not see on the
  // slab itself. The face again, dropped, just behind the face, in the thickness's colour, so only the band shows.
  const dropped = (p: readonly [number, number]): Vec3 => [p[0], p[1] + PANEL_DROP, front(p) + .5]
  mesh.quad(dropped(corners[0]), dropped(corners[1]), dropped(corners[2]), dropped(corners[3]), normal, hanging.thickness, id)
  for (let i = 0; i < 4; i++) {
    const p = corners[i], q = corners[(i + 1) % 4], ex = q[1] - p[1], ey = p[0] - q[0], el = Math.hypot(ex, ey) || 1
    mesh.quad(at(p), at(q), at(q, PANEL_THICKNESS), at(p, PANEL_THICKNESS), [ex / el, ey / el, 0], hanging.thickness, id)
  }
  // Marks on the face, clear of it in depth so they stay crisp and whole rather than breaking into dots against it.
  const mark = (x: number, y: number, w: number, h: number, color: string) => {
    const points = [turn(x, y), turn(x + w, y), turn(x + w, y + h), turn(x, y + h)]
    const lift = (p: [number, number]): Vec3 => [p[0], p[1], front(p) - .3]
    mesh.quad(lift(points[0]), lift(points[1]), lift(points[2]), lift(points[3]), normal, layered([hanging.face[0], color]), id)
  }
  mark(panel.x + 1, panel.y + 1, panel.w - 2, 1.2, hanging.lip); mark(panel.x + 1, panel.y + 1, 1.2, panel.h - 2, hanging.lip)
  // Today's thin shade along the lower and side edge.
  mark(panel.x, panel.y + panel.h - PANEL_EDGE, panel.w, PANEL_EDGE, hanging.edge); mark(panel.x + panel.w - PANEL_EDGE, panel.y, PANEL_EDGE, panel.h, hanging.edge)
  // The bolt it hangs from.
  const z = front(pivot)
  mesh.box(pivot[0] - 2.5, pivot[1] - 2.5, z - 1.5, pivot[0] + 2.5, pivot[1] + 2.5, z, { front: '#5c645e', top: '#5c645e', end: '#5c645e', under: '#5c645e' }, id)
}

/**
 * Crates and balls as solids (docs/jumping-3d-renderer.md, section 5). A crate is a cube: its square in the side view,
 * turning with the physics body, as deep as it is wide (up to the room's depth), centred on the play plane and pushed
 * back if its front would pass the cut. Its front carries today's crate art without the painted bevels; its top,
 * ends and front carry the same corner plates and an inset centre, as the Codex prototype's crates do. A ball is a
 * sphere about the play plane, shaded in a few flat bands by the room's real light (gl3d.ts), its mark turning with
 * the roll.
 */
import { drawLabLogo, LAB_LOGO_HEIGHT, LAB_LOGO_WIDTH } from '../../../branding/lab.ts'
import { BALL_COLOR } from '../challengeRender.ts'
import type { Prop } from '../challenge.ts'
import { CUT_Z, WALL_Z } from './space.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'
import { faceValue, faceValues, lighten } from './palette3d.ts'

/** A crate's corner plates, as a share of its side (the prototype's 13 in 70), and their colour: the heavy crate's seam grey. */
const PLATE = 13 / 70, PLATE_COLOR = '#4d5b62'
export const crateBody = (prop: Prop) => prop.weight === 'heavy' ? '#6b777d' : '#b3a28d'

/** Where a prop's solid stands in the room's depth: its front and its depth. */
export function propDepth(prop: Prop) {
  const half = prop.size / 2, front = Math.max(CUT_Z, -half)
  return { front, depth: Math.min(prop.size, WALL_Z - front) }
}

/**
 * A crate's cube without its front (drawn as art on the front's own plane): four faces through the depth, each a
 * 3 by 3 of plates at the corners, the face's own value along the edges and a step darker in the middle, and its back.
 */
export function crateSolid(mesh: MeshBuilder, prop: Prop, id: number) {
  const r = prop.size / 2, cx = prop.x, cy = prop.y - r, cos = Math.cos(prop.angle), sin = Math.sin(prop.angle)
  const { front, depth } = propDepth(prop), back = front + depth
  const at = (u: number, v: number, z: number): Vec3 => [cx + u * cos - v * sin, cy + u * sin + v * cos, z]
  const body = faceValues(crateBody(prop)), plates = faceValues(PLATE_COLOR), plated = prop.weight !== 'heavy'
  const corners: [number, number][] = [[-r, -r], [r, -r], [r, r], [-r, r]]
  const cuts = [0, PLATE, 1 - PLATE, 1]
  for (let i = 0; i < 4; i++) {
    const [u0, v0] = corners[i], [u1, v1] = corners[(i + 1) % 4]
    // Outward in the side view: the edge's own normal, turned with the crate.
    const eu = (v1 - v0) / (2 * r), ev = -(u1 - u0) / (2 * r), n: Vec3 = [eu * cos - ev * sin, eu * sin + ev * cos, 0]
    const face = faceValue(body, n[0], n[1]), plate = faceValue(plates, n[0], n[1]), inset = lighten(face, -3)
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
      const s0 = cuts[a], s1 = cuts[a + 1], t0 = cuts[b], t1 = cuts[b + 1]
      const color = plated && a !== 1 && b !== 1 ? plate : a === 1 && b === 1 ? inset : face
      const p = (s: number, t: number) => at(u0 + (u1 - u0) * s, v0 + (v1 - v0) * s, front + depth * t)
      mesh.quad(p(s0, t0), p(s1, t0), p(s1, t1), p(s0, t1), n, color, id)
    }
  }
  mesh.quad(at(-r, -r, back), at(r, -r, back), at(r, r, back), at(-r, r, back), [0, 0, 1], body.under, id)
}

/** The crate's front: today's art on the front's plane, without its bevels, and with the corner plates its top and ends carry. */
export function drawCrateFront(ctx: CanvasRenderingContext2D, prop: Prop) {
  const size = prop.size, r = size / 2, left = prop.x - r, top = prop.y - size, heavy = prop.weight === 'heavy'
  ctx.save(); ctx.translate(prop.x, prop.y - r); ctx.rotate(prop.angle); ctx.translate(-prop.x, -prop.y + r)
  ctx.fillStyle = crateBody(prop); ctx.fillRect(left, top, size, size)
  const seam = Math.max(1, size * .025), inset = size * .12
  if (heavy) {
    ctx.fillStyle = '#4d5b62'
    for (const fraction of [1 / 3, 2 / 3]) ctx.fillRect(left + size * fraction - seam, top + inset, seam * 2, size - inset * 2)
    ctx.fillStyle = '#b6c1c5'; ctx.beginPath()
    for (const dx of [inset, size - inset]) for (const dy of [inset, size - inset]) {
      ctx.moveTo(left + dx + seam, top + dy); ctx.arc(left + dx, top + dy, seam, 0, Math.PI * 2)
    }
    ctx.fill()
  } else {
    ctx.fillStyle = '#938777'
    for (const fraction of prop.branded ? [.16, .84] : [1 / 3, 2 / 3]) ctx.fillRect(left + inset, top + size * fraction - seam / 2, size - inset * 2, seam)
    const plate = size * PLATE
    ctx.fillStyle = PLATE_COLOR
    for (const dx of [0, size - plate]) for (const dy of [0, size - plate]) ctx.fillRect(left + dx, top + dy, plate, plate)
  }
  if (prop.branded) {
    const logoWidth = size * .76, logoHeight = logoWidth * LAB_LOGO_HEIGHT / LAB_LOGO_WIDTH
    drawLabLogo(ctx, left + (size - logoWidth) / 2, top + (size - logoHeight) / 2, logoWidth, heavy ? '#b6c1c5' : '#625746')
  }
  ctx.restore()
}

/**
 * A ball's sphere about the play plane (pushed back if it would pass the cut). Each vertex's normal is the sphere's
 * own, and its last word marks it as a ball for the shader: 100 plus the roll for a light ball, 1000 plus it for a
 * heavy one.
 */
export function ballSolid(mesh: MeshBuilder, prop: Prop, id: number) {
  const r = prop.size / 2, cx = prop.x, cy = prop.y - r, cz = Math.max(0, CUT_Z + r)
  const steps = r > 55 ? 40 : r > 22 ? 24 : 16
  const roll = ((prop.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
  const ball = (prop.weight === 'heavy' ? 1000 : 100) + roll, color = prop.weight === 'heavy' ? '#6b777d' : BALL_COLOR
  const unit = (i: number, j: number): Vec3 => {
    const u = i * 2 * Math.PI / steps, v = j * 2 * Math.PI / steps - Math.PI / 2
    return [Math.cos(u) * Math.cos(v), Math.sin(v), Math.sin(u) * Math.cos(v)]
  }
  const point = (n: Vec3): Vec3 => [cx + n[0] * r, cy + n[1] * r, cz + n[2] * r]
  for (let j = 0; j < steps / 2; j++) for (let i = 0; i < steps; i++) {
    const a = unit(i, j), b = unit(i + 1, j), c = unit(i + 1, j + 1), d = unit(i, j + 1)
    if (j > 0) mesh.smoothTriangle([point(a), point(b), point(c)], [a, b, c], color, id, ball)
    if (j + 1 < steps / 2) mesh.smoothTriangle([point(a), point(c), point(d)], [a, c, d], color, id, ball)
  }
}

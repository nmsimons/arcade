/**
 * Wall pipes as round tubes of their size standing just off the back wall (docs/jumping-3d-renderer.md, section 5),
 * swept along today's centre line through its elbows, with flanges and straps as wider bands round them and bolts on
 * the wall beside each strap. Each facet takes today's band by where it shows across the tube (`band`), so the tube
 * keeps today's flat light band and shade band. Rust stays a mark on the wall.
 */
import { PIPE_COLORS, centreLine, flangePlaces, pipeDiameter, strapPlaces } from '../wallPipes.ts'
import type { Run, WallPipe } from '../wallPipes.ts'
import { WALL_Z } from './space.ts'
import type { MeshBuilder, Vec3 } from './meshes.ts'

/** Facets round a tube: enough that its outline reads round at the largest size. */
const SIDES = 24
/** The gap between a pipe and the wall. */
const STANDOFF = 1
const LIGHT: Vec3 = [-Math.SQRT1_2, -Math.SQRT1_2, 0]

type Point = readonly [number, number]

/**
 * Today's bands across a pipe, by where a facet shows across it (`c`, from the far edge on the shadow side, -1, to the
 * edge toward the light, 1): today strokes the lit band a fifth of the diameter off the centre line toward the light,
 * 0.16 of it wide, and the shade a fifth off toward the shadow, 0.22 wide; the body shows at the centre and both edges.
 */
const band = (n: Vec3, across: readonly [number, number], colors: { lit: string; body: string; shade: string }) => {
  const side = Math.sign(across[0] * LIGHT[0] + across[1] * LIGHT[1]) || 1, c = (n[0] * across[0] + n[1] * across[1]) * side
  return c > .24 && c < .56 ? colors.lit : c < -.2 && c > -.64 ? colors.shade : colors.body
}

/** A tube of radius r along a centre line (side-view points), at depth z, its ends closed. */
function sweep(mesh: MeshBuilder, line: readonly Point[], r: number, z: number, colors: { lit: string; body: string; shade: string }, id: number) {
  if (line.length < 2) return
  // Each point's ring lies across the line's direction there (the mean of the lengths either side, at an elbow).
  const rings = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)]
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const nx = -(b[1] - a[1]) / length, ny = (b[0] - a[0]) / length
    return Array.from({ length: SIDES }, (_, k) => {
      const angle = k / SIDES * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle)
      const n: Vec3 = [nx * c, ny * c, -s]
      return { p: [p[0] + n[0] * r, p[1] + n[1] * r, z + n[2] * r] as Vec3, n, across: [nx, ny] as const }
    })
  })
  for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < SIDES; k++) {
    const a = rings[i][k], b = rings[i][(k + 1) % SIDES], c = rings[i + 1][(k + 1) % SIDES], d = rings[i + 1][k]
    const n: Vec3 = [(a.n[0] + b.n[0]) / 2, (a.n[1] + b.n[1]) / 2, (a.n[2] + b.n[2]) / 2]
    // Faces turned toward the wall are never seen; leave them out.
    if (n[2] > .6) continue
    mesh.quad(a.p, d.p, c.p, b.p, n, band(n, a.across, colors), id)
  }
  for (const [ring, sign] of [[rings[0], -1], [rings[rings.length - 1], 1]] as const) {
    const a = line[sign < 0 ? 0 : line.length - 1], b = line[sign < 0 ? 1 : line.length - 2]
    const length = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1
    const n: Vec3 = [(a[0] - b[0]) / length, (a[1] - b[1]) / length, 0]
    for (let k = 1; k + 1 < SIDES; k++) mesh.triangle(ring[0].p, ring[k].p, ring[k + 1].p, n, colors.body, id)
  }
}

/** The centre line through every run and elbow, the elbows as quadratic curves in a few steps. */
function sampled(pipe: WallPipe, runs: readonly Run[]) {
  const line: Point[] = []
  for (const [i, run] of runs.entries()) {
    line.push(run.from, run.to)
    const next = runs[i + 1]
    if (!next) break
    const corner = pipe.points[i + 1], steps = 6
    for (let k = 1; k < steps; k++) {
      const t = k / steps, u = 1 - t
      line.push([u * u * run.to[0] + 2 * u * t * corner[0] + t * t * next.from[0], u * u * run.to[1] + 2 * u * t * corner[1] + t * t * next.from[1]])
    }
  }
  // Drop repeated points: a run that ends where the next begins.
  return line.filter((p, i) => i === 0 || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > .01)
}

/** Every pipe in the level, as solids in `mesh`, each its own loose thing for shadows (`id + index`). */
export function pipeSolids(mesh: MeshBuilder, pipes: readonly WallPipe[], id: number) {
  for (const [index, pipe] of pipes.entries()) {
    if (pipe.points.length < 2) continue
    const d = pipeDiameter(pipe.size), r = d / 2, z = WALL_Z - STANDOFF - r, thing = id + index % 10
    const { runs } = centreLine(pipe.points, d)
    sweep(mesh, sampled(pipe, runs), r, z, PIPE_COLORS, thing)
    const fitting = (run: Run, at: number, along: number, radius: number, colors: { lit: string; body: string; shade: string }) => {
      const cx = run.from[0] + run.ux * at, cy = run.from[1] + run.uy * at
      sweep(mesh, [[cx - run.ux * along / 2, cy - run.uy * along / 2], [cx + run.ux * along / 2, cy + run.uy * along / 2]], radius, z, colors, thing)
    }
    const flange = { lit: PIPE_COLORS.flangeLit, body: PIPE_COLORS.flange, shade: PIPE_COLORS.flange }
    const strap = { lit: PIPE_COLORS.strap, body: PIPE_COLORS.strap, shade: PIPE_COLORS.strap }
    for (const run of runs) for (const at of flangePlaces(run, d)) fitting(run, at, d * .36, d * .71, flange)
    for (const [i, run] of runs.entries()) for (const at of strapPlaces(run, i, d)) {
      fitting(run, at, d * .2, r + Math.max(.6, d * .06), strap)
      // A bolt either side of the strap, on the wall.
      const cx = run.from[0] + run.ux * at, cy = run.from[1] + run.uy * at, nx = -run.uy, ny = run.ux, b = d * .1
      for (const side of [-1, 1]) {
        const bx = cx + nx * d * .74 * side, by = cy + ny * d * .74 * side
        mesh.box(bx - b, by - b, WALL_Z - b, bx + b, by + b, WALL_Z, { front: PIPE_COLORS.bolt, top: PIPE_COLORS.bolt, end: PIPE_COLORS.bolt, under: PIPE_COLORS.bolt }, thing)
      }
    }
  }
}

/** Each pipe's outline on the wall, a rectangle a straight piece of its centre line, standing proud by its standoff and size. */
export function pipeFittings(pipes: readonly WallPipe[]): (readonly [number, number, number])[][] {
  const out: (readonly [number, number, number])[][] = []
  for (const pipe of pipes) {
    if (pipe.points.length < 2) continue
    const d = pipeDiameter(pipe.size), r = d / 2, proud = STANDOFF + d
    const line = sampled(pipe, centreLine(pipe.points, d).runs)
    for (let i = 1; i < line.length; i++) {
      const [ax, ay] = line[i - 1], [bx, by] = line[i], length = Math.hypot(bx - ax, by - ay) || 1
      // Overlap the pieces a little along the line, so the shadow has no seam at a joint.
      const ux = (bx - ax) / length, uy = (by - ay) / length, nx = -uy * r, ny = ux * r, e = Math.min(r, .5)
      const a0 = ax - ux * e, a1 = ay - uy * e, b0 = bx + ux * e, b1 = by + uy * e
      out.push([[a0 + nx, a1 + ny, proud], [b0 + nx, b1 + ny, proud], [b0 - nx, b1 - ny, proud], [a0 - nx, a1 - ny, proud]])
    }
  }
  return out
}

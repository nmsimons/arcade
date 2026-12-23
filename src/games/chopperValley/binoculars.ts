import { ease } from './gait.ts'

// The zoom belongs to one look. Keeping it out of the flight state also keeps
// the photo camera, the external orbit and saved games independent of it.
export function binoculars() {
  return { power: 1, from: 0, stops: 0, elapsed: 0, steady: 0, showHint: true }
}
export type Binoculars = ReturnType<typeof binoculars>

export function focusLens(lens: Binoculars, dt: number, advance: boolean, held: boolean, panning: boolean) {
  if (advance || (!held && lens.power !== 1)) {
    lens.showHint = false
    lens.from = lens.stops
    lens.power = !held || lens.power === 8 ? 1 : lens.power * 2
    lens.elapsed = 0
  }
  lens.elapsed += dt
  lens.steady = advance || panning ? 0 : Math.min(1, lens.steady + dt / .95)
  // Interpolate in stops, starting from the actual view even on quick taps.
  const t = ease(lens.elapsed / (held ? .22 : .13))
  lens.stops = (1 - t) * lens.from + t * Math.log2(lens.power)
}

// Move only the optical axis. After the pilot steadies their hands, the
// sightline lands exactly back on the point they picked at normal scale.
export function handMotion(lens: Binoculars, time: number) {
  const size = (1 - ease(lens.steady)) * ease(lens.stops) * .00125
  return {
    yaw: size * (Math.sin(time * 7) + .18 * Math.sin(time * 23)),
    pitch: size * (.72 * Math.sin(time * 9.5) + .13 * Math.sin(time * 21)),
  }
}

// Paint the field stop onto the empty instrument layer. The overlapping
// pupils share a clear centre and taper softly at the rim. The world below
// is rendered at the lens's true field of view on the normal art grid.
export function drawBinoculars(c: CanvasRenderingContext2D, w: number, h: number, lens: Binoculars) {
  if (!lens.stops) return
  const open = ease(lens.stops)
  const radius = Math.min(.472 * h, .34 * w)
  const y = h * .48
  c.save()
  c.fillStyle = '#050a0b'
  c.globalAlpha = open
  c.fillRect(0, 0, w, h)
  c.globalAlpha = 1
  c.globalCompositeOperation = 'destination-out'
  // Snap the bridge to a physical pixel so the two rims never leave a seam.
  const scale = c.getTransform().a
  const edge = Math.round(w * .5 * scale) / scale
  for (const side of [-1, 1]) {
    const x = w / 2 + side * radius * .43
    const pupil = c.createRadialGradient(x, y, 0, x, y, radius * (1 + .24 * (1 - open)))
    pupil.addColorStop(.71, '#fff')
    pupil.addColorStop(.91, '#ffffffec')
    pupil.addColorStop(.974, '#ffffffbe')
    pupil.addColorStop(1, '#ffffff00')
    c.fillStyle = pupil
    c.fillRect(side < 0 ? 0 : edge, 0, side < 0 ? edge : w - edge, h)
  }
  if (lens.power > 1) {
    c.globalCompositeOperation = 'source-over'
    c.globalAlpha = open
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '700 ' + Math.min(17, Math.max(12, h * .022)) + 'px system-ui, sans-serif'
    c.fillStyle = '#fff3cf'
    c.fillText(lens.power + '×', w / 2, Math.min(h - 12, y + radius * 1.002))
  }
  c.restore()
}

import type { Opponent } from './ai'
import { bodyPlane, type VehicleAppearance } from './appearance'
import { CPU_ROSTER } from './cpu'

type Paint = string | CanvasGradient
const INK = '#23313e'

// Cache only the fixed paths below. The same geometry is used at garage
// and match scales, including the raised decks in the replay camera.
const paths = new Map<string, Path2D>()
function path(data: string) {
  let shape = paths.get(data)
  if (!shape) {
    shape = new Path2D(data)
    paths.set(data, shape)
  }
  return shape
}

const shells = {
  Classic: 'M-12 0 Q-12-8-6-8 L7-8 C15-8 15 8 7 8 L-6 8 Q-12 8-12 0Z',
  Striker: 'M-12-10 L0-8 L9-10 L13-6 V6 L9 10 L0 8 L-12 10Z',
  Keeper: 'M-13-6 L-5-7 H4 L13-5 V5 L4 7 H-5 L-13 6Z',
  Banker: 'M-13-9 L-4-8 Q10-13 13-3 V3 Q10 13-4 8 L-13 9 L-9 0Z',
}

/** Local +x is forward. Tires and the ground-level skirt are common to both teams. */
export function drawCpuModel(ctx: CanvasRenderingContext2D, opponent: Opponent, angle: number, appearance: VehicleAppearance, compression: number) {
  const { color, trim, shade } = CPU_ROSTER[opponent]
  const shell = shells[opponent]
  const panel = (data: string, paint: Paint, outline = '', width = .85) => {
    const shape = path(data)
    ctx.fillStyle = paint
    ctx.fill(shape)
    if (outline) {
      ctx.lineWidth = width
      ctx.strokeStyle = outline
      ctx.stroke(shape)
    }
  }
  const layer = (height: number) => {
    ctx.save()
    ctx.transform(...bodyPlane(appearance, height * (1 - compression * .55)))
    ctx.scale(1 - compression * .13, 1 + compression * .1)
  }

  // Keep the highlights pointed toward the stadium light as the car turns.
  const x = Math.cos(angle) * -7 - Math.sin(angle) * 9
  const y = Math.sin(angle) * 7 - Math.cos(angle) * 9
  const lacquer = ctx.createLinearGradient(x, y, -x, -y)
  lacquer.addColorStop(0, '#ffdfb7')
  lacquer.addColorStop(.22, color)
  lacquer.addColorStop(.62, color)
  lacquer.addColorStop(1, shade)
  const glass = ctx.createLinearGradient(-4, -6, 2, 5)
  glass.addColorStop(0, '#cafcff')
  glass.addColorStop(.38, '#508394')
  glass.addColorStop(.44, '#749eac')
  glass.addColorStop(.46, '#315468')
  glass.addColorStop(1, INK)
  layer(2)
  panel(shell, shade, INK, 1.4)
  ctx.restore()

  layer(5)
  panel(shell, lacquer, shade)
  switch (opponent) {
    case 'Classic': // Open twin-fender roadster
      panel('M-11-1.6 H12 V1.6 H-11Z', trim)
      panel('M-8-7 Q-4-9 8-7 L6-6 H-7Z', '#fff6ddbb')
      panel('M-7 0 Q-7-5-3-5 H3 Q7 0 3 5 H-3 Q-7 5-7 0', INK, shade)
      break
    case 'Striker': // Flared coupe with lightning flashes and a hood scoop
      panel('M-12-9 L2-7 L-1-6 L11-8 L-3-4 L-1-6 L-12-6Z M-12 9 L2 7 L-1 6 L11 8 L-3 4 L-1 6 L-12 6Z', trim)
      panel('M-10-5 L2-6 L5-5 V5 L2 6 L-10 5Z', glass, INK)
      panel('M6-2 L9-1 V1 L6 2Z', INK)
      break
    case 'Keeper': // Monster truck with exposed shocks and a reinforced cab
      panel('M-4-9 H4 V9 H-4Z', shade, INK)
      panel('M-7-6 H5 L8-4 V4 L5 6 H-7Z', glass, INK)
      panel('M-12-4 H-10 V4 H-12Z M9-2 H13 V2 H9Z', trim)
      panel('M-5-8 H-3 V8 H-5Z M3-8 H5 V8 H3Z', '#d7e6df', INK, .5)
      break
    case 'Banker': // Swept tail fins and a scalloped two-tone nose
      panel('M-12-9 L8-7 L-9-4Z M-12 9 L8 7 L-9 4Z', trim, shade, .6)
      panel('M1-6 Q6 0 13-2 V2 Q6 0 1 6Z', trim)
      panel('M-12-8 H-10 V-6 H-12Z M-12 8 H-10 V6 H-12Z', '#ffdb71')
      break
  }
  panel('M13-7 Q18 0 13 7 L12 6 Q16 0 12-6Z', '#dfe9e6', INK)
  panel('M9-5 H12 V-3 H9Z M9 5 H12 V3 H9Z', '#fffad0', INK, .6)
  ctx.restore()

  layer(9)
  switch (opponent) {
    case 'Classic':
      panel('M-5 0 A3 3 0 1 1 1 0 A3 3 0 1 1-5 0', trim, shade)
      panel('M-2-3 H0 V3 H-2Z', color)
      panel('M2-5 Q8 0 2 5 Q4 0 2-5Z', glass, INK)
      break
    case 'Striker':
      panel('M-7-5 H0 L1 0 L0 5 H-7Z', lacquer, shade)
      panel('M-13-10 H-11 V10 H-13Z', shade, INK)
      panel('M-13-7 H-11 V7 H-13Z', trim)
      break
    case 'Keeper':
      panel('M-5-7 H4 V7 H-5Z', lacquer, INK)
      panel('M-5-6 L4 3 V6 L-5-3Z M-5 6 L4-3 V-6 L-5 3Z', trim)
      break
    case 'Banker':
      panel('M-8 0 C-2-8 6-6 6 0 C6 6-2 8-8 0', glass, INK)
      panel('M-2-4 Q1 0-2 4 L0 4 Q3 0 0-4Z', trim)
      break
  }
  ctx.restore()
}

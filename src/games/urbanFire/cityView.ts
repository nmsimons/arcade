import { drawCity } from './cityRender.ts'
import { SCENERY_MARGIN } from './perimeter.ts'
import { FIELD } from './types.ts'
import type { Vector2, Wall } from './types'

const cities = new WeakMap<Wall[], HTMLCanvasElement>()

/** Bound to the same immutable obstacle set as the navigator. Survives effect
 * restarts, but leaving the game releases the full district and its view. */
export function cityFor(walls: Wall[]) {
  const previous = cities.get(walls)
  if (previous) return previous
  const city = document.createElement('canvas')
  city.width = FIELD.width + SCENERY_MARGIN * 2
  city.height = FIELD.height + SCENERY_MARGIN * 2
  const ctx = city.getContext('2d', { alpha: false })!
  ctx.translate(SCENERY_MARGIN, SCENERY_MARGIN)
  drawCity(ctx, walls)
  cities.set(walls, city)
  return city
}

type View = {
  x: number; y: number; width: number; height: number; scale: number
  frames: number; surface?: CanvasRenderingContext2D
}
const views = new WeakMap<HTMLCanvasElement, View>()

/** Avoid resampling a large city every frame while firing from cover. Reuse
 * one viewport surface (at most 16 MiB), never round a moving camera, and
 * keep dynamic objects, smoke, shadows and tracks out of this layer. */
export function drawCityView(ctx: CanvasRenderingContext2D, city: HTMLCanvasElement, center: Vector2,
  width: number, height: number, scale: number) {
  const { x, y } = center
  let view = views.get(city)
  if (!view || view.width !== width || view.height !== height || view.scale !== scale) {
    view = { x, y, width, height, scale, frames: 0 }
    views.set(city, view)
  }
  if (x !== view.x || y !== view.y) {
    view.x = x
    view.y = y
    view.frames = 0
  }
  if (++view.frames === 3 && width * height <= 4096*1024 && width && height) {
    if (!view.surface) {
      const canvas = city.ownerDocument.createElement('canvas')
      canvas.width = width
      canvas.height = height
      view.surface = canvas.getContext('2d') ?? undefined
    }
    const surface = view.surface
    if (surface) {
      surface.resetTransform()
      surface.clearRect(0, 0, width, height)
      surface.setTransform(ctx.getTransform())
      surface.drawImage(city, -SCENERY_MARGIN, -SCENERY_MARGIN)
    }
  }
  if (view.frames >= 3 && view.surface) {
    ctx.save()
    ctx.resetTransform()
    ctx.drawImage(view.surface.canvas, 0, 0)
    ctx.restore()
  } else ctx.drawImage(city, -SCENERY_MARGIN, -SCENERY_MARGIN)
}

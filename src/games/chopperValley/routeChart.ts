import { boundary, mapCenter, mapRadius } from './relief.ts'
import { departureChart } from './riversideChart.ts'

type Stop = { x: number; y: number }
type Chart = 'board' | 'editor'

// Both charts use a north-up survey. Prefer to fill the chart, but let
// the page show around the survey if a long route needs the whole valley.
export function routeFrame(path: Stop[], width: number, height: number, chart: Chart) {
  const xs = path.map((p) => p.x),
    ys = path.map((p) => p.y)
  const left = Math.min(...xs),
    right = Math.max(...xs)
  const top = Math.min(...ys),
    bottom = Math.max(...ys)
  const board = chart === 'board'
  // Leave the board's distance label and north arrow clear of the pins.
  const start = Math.min(width * (board ? 0.42 : 0.22), board ? 88 : 41)
  const end = width - Math.min(width * 0.22, board ? 44 : 41)
  const above = Math.min(height * 0.33, board ? 26 : 24)
  const below = Math.min(height * 0.25, board ? 15 : 24)
  const zoom = Math.min(
    (end - start) / Math.max(1, right - left),
    (height - above - below) / Math.max(board ? 1 : 125, bottom - top),
    board ? (width * 0.67) / 320 : (end - start) / 620,
  )
  function offset(
    min: number,
    max: number,
    size: number,
    start: number,
    end: number,
    middle: number,
    radius: number,
  ) {
    const aim = (start + end - (min + max) * zoom) / 2
    const centre = size / 2 - middle * zoom
    const overflow = Math.max(0, radius * zoom - size / 2)
    const aligned = Math.max(centre - overflow, Math.min(centre + overflow, aim))
    return Math.max(start - min * zoom, Math.min(end - max * zoom, aligned))
  }
  return {
    x: offset(left, right, width, start, end, mapCenter, mapRadius),
    y: offset(top, bottom, height, above, height - below, 0, boundary),
    zoom,
  }
}

type ChartView = ReturnType<typeof routeFrame> & { w: number; h: number }

// This is a UI map. Draw its lines, pins and type in CSS pixels even when
// the game world is in reduced quality or the monitor density changes.
export function observeChart(
  canvas: HTMLCanvasElement,
  path: Stop[],
  chart: Chart,
  overlay: (c: CanvasRenderingContext2D, view: ChartView) => void,
) {
  const c = canvas.getContext('2d')!
  let ratio = 0
  function draw() {
    const dpr = window.devicePixelRatio || 1
    ratio = dpr
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr)
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    const view = routeFrame(path, w, h, chart)
    c.save()
    c.setTransform(width / w, 0, 0, height / h, 0, 0)
    c.fillStyle = '#21493e'
    c.fillRect(0, 0, w, h)
    c.save()
    c.translate(view.x, view.y)
    c.scale(view.zoom, view.zoom)
    departureChart(c, view.zoom)
    c.restore()
    c.fillStyle = '#143c3566'
    c.fillRect(0, 0, w, h)
    overlay(c, { ...view, w, h })
    c.restore()
  }
  const resize = new ResizeObserver(draw)
  resize.observe(canvas)
  // Some browser display changes update DPR without firing a resize or
  // media-query event. A map can sit open while the simulation is paused.
  // Check just the ratio, without rendering continuously or reading layout.
  const density = window.setInterval(() => {
    if (!document.hidden && ratio !== (window.devicePixelRatio || 1)) draw()
  }, 500)
  return () => {
    resize.disconnect()
    window.clearInterval(density)
  }
}

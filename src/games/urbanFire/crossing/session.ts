import { advanceFinale, createFinale, drawFinale, finaleView, type Finale } from '../finale'
import { syncGarageHints } from '../garageHints'
import { serviceSeconds } from './garages'
import { AdaptiveLighting } from '../../jumping/adaptiveLighting'
import { resolutionKey, renderSize, type Resolution } from './resolution'
import { directory, inspect, type Entry } from './directory'
import { guideView, markParcel } from './guide'
import { camera } from './camera'
import { padLabel } from '../../hardVacuum/controllerLayouts'
import { createControllerReader } from '../../hardVacuum/controllerInput'
import { clamp } from '../navigation'
import { controllerDialog, controlDialog, dialogControllers } from '../../hardVacuum/controllerUi'
import type { ArmorSoundSystem } from '../sound'
import { createVehicleVisuals, stepVehicleVisuals, vehiclePose } from '../appearance'
import { createRegion, level, type StreetLayout } from './region'
import { order, decodeProgress, saveKey, startOperation, stepOperation } from './operation'
import type { Controls, Operation } from './operation'
import { createLandscape } from './webgl'
import { drawOverlay } from './display'
import { drawMap, mapFrame } from './map'
import type { Vector2 } from '../types'

export type StudioTest = { layout: StreetLayout; spawn?: Vector2 & { angle: number } }
export type Mode =
  | 'guide'
  | 'briefing'
  | 'confirm'
  | 'playing'
  | 'finale'
  | 'map'
  | 'paused'
  | 'lost'
  | 'unsupported'
  | 'dead'
  | 'complete'
export type Screen = {
  device?: string
  returnTo?: 'guide' | 'map'
  mode: Mode
  guide?: { entries: Entry[]; selected: Entry; previous: Mode }
  objective: ReturnType<typeof order>
  progress: Operation['progress']
  garageHints: boolean
  saved: boolean
  temporary: boolean
  resolution: Resolution
  reduced: boolean
}
export type Command = Mode | 'start' | 'continue'
const dt = 1 / 60

export function mountCrossing(
  root: HTMLDivElement,
  terrain: HTMLCanvasElement,
  overlay: HTMLCanvasElement,
  sounds: ArmorSoundSystem,
  report: (screen: Screen) => void,
  test?: StudioTest,
) {
  const region = createRegion(test?.layout)
  const controller = createControllerReader()
  const buttons = controller.layout.buttons
  let temporary = false
  let saved = null as Operation['progress'] | null
  try {
    if (!test) saved = decodeProgress(localStorage.getItem(saveKey))
  } catch {
    temporary = true
  }
  let dpr = 1
  const adaptive = new AdaptiveLighting()
  let resolution: Resolution = 'Auto'
  try {
    const preference = localStorage.getItem(resolutionKey)
    if (preference === 'Performance' || preference === 'Full') resolution = preference
  } catch {
    /* Session-only settings. */
  }
  const reduced = () => resolution === 'Performance' || (resolution === 'Auto' && adaptive.reduced)
  let s = startOperation(region, saved ?? undefined)
  let visuals = createVehicleVisuals()
  let mode: Mode = 'briefing',
    pin: Vector2 | null = null
  let finale: Finale | undefined
  const keys = new Set<string>()
  let tap = false,
    dirty = true,
    accumulator = 0,
    last = performance.now(),
    frame = 0
  const c = overlay.getContext('2d')!
  const gl = terrain.getContext('webgl2', { alpha: false, antialias: true })
  let landscape: ReturnType<typeof createLandscape> | undefined

  function persist() {
    saved = structuredClone(s.progress)
    s.savePending = false
    if (test) return
    syncGarageHints(s)
    try {
      localStorage.setItem(saveKey, JSON.stringify(saved))
      temporary = false
    } catch {
      temporary = true
    }
  }
  let device: string | undefined
  let returnTo: Screen['returnTo']
  let mapReturn: 'paused' | 'playing' = 'playing'
  let cursor: Vector2 | undefined
  let guide: Screen['guide']
  function select(entry: Entry) {
    if (!guide) return
    guide = { ...guide, selected: entry }
    dirty = true
    updateMenu()
  }
  function updateMenu() {
    if (!test) syncGarageHints(s)
    report({
      device,
      returnTo,
      garageHints: s.garageHints,
      mode,
      guide,
      objective: order(s),
      progress: structuredClone(s.progress),
      saved: !!saved && saved.stage !== 'complete',
      temporary,
      resolution,
      reduced: reduced(),
    })
  }
  function cycleResolution() {
    resolution = resolution === 'Auto' ? 'Performance' : resolution === 'Performance' ? 'Full' : 'Auto'
    try {
      localStorage.setItem(resolutionKey, resolution)
    } catch {
      /* Session-only settings. */
    }
    adaptive.reset()
    resizeTerrain()
    updateMenu()
  }
  function command(action: Command) {
    adaptive.suspend()
    if (action === 'start' || action === 'continue') {
      adaptive.reset()
      resizeTerrain()
      finale = undefined
      s = startOperation(region, action === 'continue' && saved ? saved : undefined)
      if (test?.spawn && (action === 'start' || s.progress.checkpoint === 'base')) {
        const { x, y, angle } = test.spawn
        s.jeep.pos = { x, y }
        s.jeep.angle = angle
      }
      visuals = createVehicleVisuals()
      if (action === 'start') {
        pin = null
        persist()
      }
      action = 'playing'
    }
    if (action === 'map' && mode !== 'guide') {
      mapReturn = mode === 'paused' ? 'paused' : 'playing'
      cursor = undefined
    }
    if (action === 'guide') {
      const entries = directory(s)
      const focus = mode === 'map' ? (cursor ?? pin ?? s.jeep.pos) : mode === 'paused' ? s.jeep.pos : null
      guide = { entries, selected: focus ? inspect(entries, focus) : entries[0], previous: mode }
    } else guide = undefined
    returnTo = (mode === 'guide' || mode === 'map') && (action === 'paused' || action === 'briefing') ? mode : undefined
    mode = action
    keys.clear()
    tap = false
    controller.reset()
    dirty = true
    accumulator = 0
    last = performance.now()
    if (mode === 'playing') {
      sounds.init()
      sounds.startEngine()
    } else if (mode !== 'finale') sounds.stopEngine()
    updateMenu()
  }
  let beforeLoss: Mode = 'briefing'
  function lost(event: Event) {
    event.preventDefault()
    beforeLoss =
      guide?.previous === 'briefing'
        ? 'briefing'
        : mode === 'guide' || mode === 'playing' || mode === 'map'
          ? 'paused'
          : mode
    landscape = undefined
    command('lost')
  }
  function restore() {
    if (gl) {
      try {
        landscape = createLandscape(gl, region, size().shadow)
      } catch (error) {
        console.error('Urban Fire terrain', error)
      }
    }
    command(landscape ? beforeLoss : 'unsupported')
  }
  function size() {
    return renderSize(overlay.width, overlay.height, reduced(), dpr)
  }
  function resizeTerrain() {
    const { width, height, shadow } = size()
    if (terrain.width !== width) terrain.width = width
    if (terrain.height !== height) terrain.height = height
    landscape?.resizeShadow(shadow)
    dirty = true
  }
  function resize() {
    adaptive.suspend()
    dpr = window.devicePixelRatio || 1
    if (overlay.width !== root.clientWidth) overlay.width = root.clientWidth
    if (overlay.height !== root.clientHeight) overlay.height = root.clientHeight
    resizeTerrain()
  }
  function click(e: MouseEvent) {
    if (guide) {
      const view = guideView(overlay.width, overlay.height, guide.selected, terrain)
      select(
        inspect(guide.entries, {
          x: view.bounds.left + e.offsetX / view.scale,
          y: view.bounds.top + e.offsetY / view.scale,
        }),
      )
      return
    }
    if (mode !== 'map') return
    const { left, top, scale } = mapFrame(overlay.width, overlay.height)
    cursor = undefined
    togglePin({ x: (e.offsetX - left) / scale, y: (e.offsetY - top) / scale }, scale)
  }
  function togglePin(point: Vector2, scale: number) {
    const x = Math.round(point.x),
      y = Math.round(point.y)
    pin =
      x >= 0 &&
      y >= 0 &&
      x <= level.width &&
      y <= level.height &&
      (!pin || Math.hypot(pin.x - x, pin.y - y) * scale > 12)
        ? { x, y }
        : null
    dirty = true
  }
  function blur() {
    if (mode === 'finale') sounds.stopEngine()
    if (mode === 'playing' || mode === 'map') command('paused')
  }
  function visibility() {
    if (document.hidden) blur()
  }
  function down(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
    const k = e.key.toLowerCase()
    if (e.repeat) return
    if (mode === 'map' && k === 't') {
      command('guide')
      e.preventDefault()
      return
    }
    if (mode === 'playing') {
      if (k === 'm') command('map')
      else if (k === 'escape' || k === 'p') command('paused')
      else {
        keys.add(k)
        if (k === ' ') tap = true
      }
    } else if (mode === 'map' && ['m', 'escape', 'enter'].includes(k)) command(mapReturn)
    else if (mode === 'paused' && k === 'p') command('playing')
    else return
    e.preventDefault()
  }
  function up(e: KeyboardEvent) {
    keys.delete(e.key.toLowerCase())
  }
  function advance(input: Controls) {
    vehiclePose(visuals, s.jeep).steeringInput = input.turn
    stepOperation(s, input, dt)
    tap = false
    input.tap = false
    stepVehicleVisuals(
      visuals,
      [
        [s.jeep, 'jeep'],
        ...s.tanks
          .filter((t) => Math.abs(t.pos.x - s.jeep.pos.x) < 1500 && Math.abs(t.pos.y - s.jeep.pos.y) < 1100)
          .map((t) => [t, 'tank'] as const),
        ...s.helicopters.map((h) => [h, 'helicopter'] as const),
      ],
      dt,
      region,
    )
    for (const cue of s.cues) {
      if (cue === 'shoot') vehiclePose(visuals, s.jeep).recoil = 1
      if (cue === 'bump') sounds.jeepCollision(s.impactMaterial, s.impactStrength)
      else if (typeof cue === 'string') sounds.play(cue)
      else sounds.play(cue.sound, cue.point, s.jeep.pos)
      if (cue === 'death') sounds.stopEngine()
    }
    s.cues.length = 0
    if (s.savePending) persist()
    if (s.jeep.state === 'dead' || !s.traffic.buses.length) command('dead')
    else if (s.progress.stage === 'complete') {
      finale = createFinale(s, s.traffic.buses.length, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
      command('finale')
    }
  }
  function animate(now: number) {
    const delta = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    const focused = document.hasFocus() && !document.hidden
    let pads: (Gamepad | null)[] = []
    try {
      pads = [...(navigator.getGamepads?.() ?? [])]
    } catch {
      /* Keyboard stays available. */
    }
    const pad = controller.sample(
      pads,
      mode === 'playing' ? 'flight' : 'menu:crossing:' + mode,
      now,
      focused,
      'spatial',
    )
    if (device !== controller.device) {
      device = controller.device
      cursor = undefined
      dirty = true
      updateMenu()
    }
    const pressed = (i: number) => pad.pressed.includes(i)
    if (mode === 'finale' && finale) {
      if (focused) {
        dirty = true
        if (advanceFinale(finale, delta, sounds)) command('complete')
      }
    } else if (pad.disconnected) blur()
    else if (mode === 'playing' && focused) {
      if (pressed(buttons.pause)) command('paused')
      else if (pressed(buttons.map)) command('map')
      else {
        tap ||= pressed(buttons.confirm)
        const input = {
          turn:
            Number(keys.has('d') || keys.has('arrowright')) - Number(keys.has('a') || keys.has('arrowleft')) ||
            pad.flight.turn,
          forward: keys.has('w') || keys.has('arrowup') ? 1 : pad.flight.thrust,
          reverse: keys.has('s') || keys.has('arrowdown') ? 1 : pad.flight.reverse,
          shoot: keys.has(' ') || pad.held.includes(buttons.confirm),
          tap,
        }
        accumulator += delta
        while (accumulator >= dt && mode === 'playing') {
          accumulator -= dt
          advance(input)
          dirty = true
        }
        if (mode === 'playing' && s.jeep.state === 'active') {
          sounds.setEngineSpeed(s.speed, input.forward || input.reverse, vehiclePose(visuals, s.jeep).roughness)
          sounds.surroundings(s.jeep.pos, s.helicopters, s.serviceTime > 0 && s.serviceTime < serviceSeconds)
          sounds.setTireSqueal(visuals.tires.squeal)
        }
      }
    } else if (mode === 'map') {
      if (pressed(buttons.mapOverview)) command('guide')
      else if (pressed(buttons.map) || pressed(buttons.back)) command(mapReturn)
      else if (pressed(buttons.pause)) command('paused')
      else if (focused && pad.connected) {
        const dx = Number(pad.held.includes(15)) - Number(pad.held.includes(14)) || pad.direction.x
        const dy = Number(pad.held.includes(13)) - Number(pad.held.includes(12)) || pad.direction.y
        const { scale } = mapFrame(overlay.width, overlay.height)
        const point = cursor ?? pin ?? s.jeep.pos
        if (dx || dy) {
          const distance = (Math.min(overlay.width, overlay.height) * delta * 0.52) / scale
          cursor = {
            x: clamp(point.x + dx * distance, 0, level.width),
            y: clamp(point.y + dy * distance, 0, level.height),
          }
          dirty = true
        }
        if (pressed(buttons.confirm)) togglePin(cursor ?? point, scale)
      }
    } else if (focused && pad.connected) {
      const dialog = controllerDialog(root)
      if (dialog) {
        if (mode === 'paused' && pressed(buttons.pause)) command('playing')
        else if (mode === 'paused' && pressed(buttons.map)) command('map')
        else if (mode === 'guide' && pressed(buttons.pause)) controlDialog(dialog, 'back')
        else dialogControllers.get(dialog)?.(pad, now)
      }
    }
    if (dpr !== (window.devicePixelRatio || 1)) resize()
    if (mode !== 'playing' || !focused) adaptive.suspend()
    else if (resolution === 'Auto' && !adaptive.reduced && adaptive.observe(now)) resizeTerrain()
    if (dirty && landscape) {
      const { width: w, height: h } = overlay
      const mapKey = device ? padLabel(device, buttons.map) : 'M'
      if (guide) {
        const view = guideView(w, h, guide.selected, terrain)
        landscape.draw(view, s, visuals)
        // Capture the paused scene together with its marker. A browser
        // can discard the WebGL back buffer before compositing this layer.
        c.save()
        c.imageSmoothingEnabled = false
        c.drawImage(terrain, 0, 0, w, h)
        c.restore()
        markParcel(c, guide.selected, view)
      } else if (finale && (mode === 'finale' || mode === 'complete')) {
        const { view, offset } = finaleView(finale, w, h, terrain)
        landscape.draw(
          view,
          { ...s, ferryOffset: offset, progress: { ...s.progress, elapsed: s.progress.elapsed + finale.time } },
          visuals,
        )
        drawFinale(c, finale, view, offset)
      } else if (mode === 'map')
        drawMap(c, s, pin, {
          cursor: device ? (cursor ?? pin ?? s.jeep.pos) : undefined,
          action: mapReturn === 'paused' ? 'Back' : 'Resume',
          button: device ? padLabel(device, buttons.back) : 'M',
          select: device ? padLabel(device, buttons.confirm) : undefined,
        })
      else {
        const view = camera(s.jeep.pos, w, h, undefined, terrain)
        landscape.draw(view, s, visuals)
        if (mode === 'playing') drawOverlay(c, s, visuals, view, mapKey, pin)
        else c.clearRect(0, 0, w, h)
      }
      dirty = false
    }
    frame = requestAnimationFrame(animate)
  }
  terrain.addEventListener('webglcontextlost', lost)
  terrain.addEventListener('webglcontextrestored', restore)
  overlay.addEventListener('click', click)
  window.addEventListener('keydown', down)
  window.addEventListener('keyup', up)
  window.addEventListener('blur', blur)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', visibility)
  resize()
  restore()
  if (test && landscape) command('start')
  frame = requestAnimationFrame(animate)
  return {
    command,
    select,
    cycleResolution,
    dispose() {
      cancelAnimationFrame(frame)
      terrain.removeEventListener('webglcontextlost', lost)
      terrain.removeEventListener('webglcontextrestored', restore)
      overlay.removeEventListener('click', click)
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', visibility)
      landscape?.dispose()
      sounds.stopEngine()
    },
  }
}

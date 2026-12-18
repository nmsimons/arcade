import { syncGarageHints } from '../garageHints'
import { serviceSeconds } from './garages'
import { AdaptiveLighting } from '../../jumping/adaptiveLighting'
import { resolutionKey, renderSize, type Resolution } from './resolution'
import { camera } from './camera'
import { createControllerReader } from '../../hardVacuum/controllerInput'
import { controllerButtonLabel } from '../../hardVacuum/controllerLayouts'
import { controllerDialog, controlDialog, scrollDialog } from '../../hardVacuum/controllerUi'
import type { ArmorSoundSystem } from '../sound'
import { createVehicleVisuals, stepVehicleVisuals, vehiclePose } from '../appearance'
import { createRegion, level, type StreetLayout } from './region'
import { decodeProgress, saveKey, startOperation, stepOperation } from './operation'
import type { Controls, Operation } from './operation'
import { createLandscape } from './webgl'
import { drawOverlay } from './display'
import { drawMap, mapFrame } from './map'
import type { Vector2 } from '../types'

export type StudioTest = { layout: StreetLayout; spawn?: Vector2 & { angle: number } }
export type Mode = 'briefing' | 'confirm' | 'playing' | 'map' | 'paused' | 'lost' | 'unsupported' | 'dead' | 'complete'
export type Screen = {
  mode: Mode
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
  function updateMenu() {
    if (!test) syncGarageHints(s)
    report({
      garageHints: s.garageHints,
      mode,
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
    } else sounds.stopEngine()
    updateMenu()
  }
  let beforeLoss: Mode = 'briefing'
  function lost(event: Event) {
    event.preventDefault()
    beforeLoss = mode === 'playing' || mode === 'map' ? 'paused' : mode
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
    return renderSize(overlay.width, overlay.height, reduced())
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
    overlay.width = root.clientWidth
    overlay.height = root.clientHeight
    resizeTerrain()
  }
  function click(e: MouseEvent) {
    if (mode !== 'map') return
    const { left, top, scale } = mapFrame(overlay.width, overlay.height)
    const x = Math.round((e.offsetX - left) / scale),
      y = Math.round((e.offsetY - top) / scale)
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
    if (mode === 'playing' || mode === 'map') command('paused')
  }
  function visibility() {
    if (document.hidden) blur()
  }
  function down(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return
    const k = e.key.toLowerCase()
    if (e.repeat) return
    if (mode === 'playing') {
      if (k === 'm') command('map')
      else if (k === 'escape' || k === 'p') command('paused')
      else {
        keys.add(k)
        if (k === ' ') tap = true
      }
    } else if ((mode === 'map' && ['m', 'escape', 'enter'].includes(k)) || (mode === 'paused' && k === 'p'))
      command('playing')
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
    if (s.jeep.state === 'dead') command('dead')
    if (s.progress.stage === 'complete') command('complete')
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
    const pad = controller.sample(pads, mode === 'playing' ? 'flight' : 'menu:crossing:' + mode, now, focused)
    const pressed = (i: number) => pad.pressed.includes(i)
    if (pad.disconnected) blur()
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
        if (s.jeep.state === 'active') {
          sounds.setEngineSpeed(s.speed, input.forward || input.reverse, vehiclePose(visuals, s.jeep).roughness)
          sounds.surroundings(s.jeep.pos, s.helicopters, s.serviceTime > 0 && s.serviceTime < serviceSeconds)
          sounds.setTireSqueal(visuals.tires.squeal)
        }
      }
    } else if (mode === 'map') {
      if (pressed(buttons.map) || pressed(buttons.back) || pressed(buttons.pause)) command('playing')
    } else if (pad.connected) {
      const dialog = controllerDialog(root)
      if (dialog) {
        if (mode === 'paused' && pressed(buttons.pause)) command('playing')
        else if (pressed(buttons.back)) controlDialog(dialog, 'back')
        else if (pressed(buttons.confirm)) controlDialog(dialog, 'confirm')
        else if (pad.navigation) controlDialog(dialog, pad.navigation)
        scrollDialog(dialog, pad.scroll * 450 * delta)
      }
    }
    if (mode !== 'playing' || !focused) adaptive.suspend()
    else if (resolution === 'Auto' && !adaptive.reduced && adaptive.observe(now)) resizeTerrain()
    if (dirty && landscape) {
      const { width: w, height: h } = overlay
      const mapKey = pad.connected ? controllerButtonLabel(buttons.map) : 'M'
      if (mode === 'map') drawMap(c, s, pin, mapKey)
      else {
        const view = camera(s.jeep.pos, w, h)
        landscape.draw(view, s, visuals)
        drawOverlay(c, s, visuals, view, mapKey, pin)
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

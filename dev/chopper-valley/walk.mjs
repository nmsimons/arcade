import { initialFlight } from '../../src/games/chopperValley/flight.ts'
import { Mesh } from '../../src/games/chopperValley/geometry.ts'
import { pilotId } from '../../src/games/chopperValley/pilot.ts'
import { traveller } from '../../src/games/chopperValley/crew.ts'
import { bodyMotion } from '../../src/games/chopperValley/gait.ts'
import { buildings } from '../../src/games/chopperValley/buildings/inventory.ts'
import { drawPanel, movePanel, partitions } from '../../src/games/chopperValley/buildings/privacy.ts'
import { interiorMesh } from '../../src/games/chopperValley/buildings/rooms.ts'
import {
  advanceWalker,
  buildingWalk,
  goTo,
  walker,
  landing,
  roomAt,
} from '../../src/games/chopperValley/buildings/walking.ts'

function person(m, flight, p, level, model) {
  const z = p.z - level.z + 0.027,
    walk = p.pace
  const motion = bodyMotion(p.travel / 0.65, walk, 0)
  const pose = {
    duck: 0,
    reach: 0,
    gait: { ...motion, walk, run: 0, pivot: 0, facing: 0, lead: 0 },
    foot(side) {
      const phase = motion.cycle + (side > 0 ? Math.PI : 0)
      const lift = Math.max(0, Math.sin(phase))
      const x = -0.307 * Math.cos(phase) * walk
      return {
        x,
        y: side * 0.121,
        yaw: side * 0.067,
        pitch: lift * walk * 0.18,
        clearance: lift * walk * (p.climb ? 0.24 : 0.093) + (p.climb ? x * p.climb * 0.56 : 0),
      }
    },
  }
  const color = model === pilotId ? 0xffb129 : 0x69e3d0
  m.cone(p.x, p.y, z, 0.43, 0.43, 0.006, color, 24)
  m.cone(p.x, p.y, z + 0.006, 0.35, 0.35, 0.006, 0x324746, 24)
  traveller(m, flight, [p.x, p.y, z + 0.012], p.yaw, model, pose)
}

export function walkthrough(renderer, draw, rotation) {
  const $ = (s) => document.querySelector(s)
  const floor = $('#floor'),
    goal = $('#goal'),
    tour = $('#tour'),
    status = $('#status')
  const keys = new Set(),
    flight = initialFlight()
  let site,
    level,
    pilot,
    npc,
    frame,
    previous,
    stops,
    stop = 0,
    wait = 0,
    message = ''
  let panels = []
  function render(dt = 0) {
    const m = new Mesh()
    const users = []
    for (const p of [pilot, npc]) {
      if (!p || p.level + Math.min(0, p.climb) !== level.level) continue
      person(m, flight, p, level, p === pilot ? pilotId : 0)
      users.push({ x: p.x, y: p.y, vx: 1.64*p.pace*Math.cos(p.yaw), vy: 1.64*p.pace*Math.sin(p.yaw) })
    }
    for (const panel of panels) {
      movePanel(panel, users, dt)
      drawPanel(m, panel, $('#cut').checked)
    }
    renderer.figures(m)
    draw()
    const place = (p) => (p.climb ? 'Stairs' : roomAt(site(p.level).floor, p))
    const describe = (p) => 'Floor ' + (p.level + 1) + ' · ' + place(p)
    status.textContent =
      'Pilot   ' +
      describe(pilot) +
      (npc ? '     /     Crew   ' + describe(npc) : '') +
      (message ? '   ·   ' + message : '')
    status.dataset.location = place(pilot)
    status.dataset.level = pilot.level
    status.dataset.crew = npc ? place(npc) : ''
  }
  const labels = $('#labels')
  function positionNames() {
    if (!level || !labels.children.length) return
    level.rooms.forEach((r, i) => {
      const p = renderer.project(r.x, r.y)
      if (!p) return
      const pin = labels.children[i]
      pin.style.left = p.x + 'px'
      pin.style.top = p.y + 'px'
    })
  }
  function roomNames() {
    labels.replaceChildren()
    if (!$('#names').checked) return
    for (const r of level.rooms) {
      const pin = document.createElement('button')
      pin.textContent = r.name
      pin.onclick = () => walk({ ...r, level: level.level, limit: Math.min(r.w, r.d) * 0.46 })
      labels.append(pin)
    }
    positionNames()
  }
  $('#names').onchange = roomNames
  function show(index) {
    level = site(index).floor
    panels = partitions(level)
    floor.value = String(index)
    const m = interiorMesh(level, $('#cut').checked)
    // Keep a fixed border around the building as the actors walk.
    for (const x of [-1, 1])
      for (const y of [-1, 1]) {
        const w = buildings[level.id].width / 2
        m.sheet(x * (w + 1.7), y * (level.entry.y + 1), -0.002, 0.02, 0.02, 0xe4e3d8)
      }
    m.sheet(-160, -160, level.level ? -5 : -0.02, 320, 320, 0xe2e4d9)
    renderer.load(m)
    roomNames()
    render()
  }
  function queue() {
    if (!frame) frame = requestAnimationFrame(tick)
  }
  function direction() {
    const axis = (positive, negative) => Number(keys.has(positive)) - Number(keys.has(negative))
    const x = axis('KeyD', 'KeyA'),
      y = axis('KeyS', 'KeyW')
    const c = Math.cos(rotation()),
      s = Math.sin(rotation())
    return { x: x * c + y * s, y: y * c - x * s }
  }
  function tick(now) {
    frame = 0
    const dt = Math.min(0.075, (now - previous) / 1000 || 0.016)
    previous = now
    flight.time += dt
    advanceWalker(site, pilot, dt, direction())
    if (npc) {
      if (!npc.path.length && !npc.climb && (wait -= dt) <= 0) {
        const next = stops[stop++ % stops.length]
        goTo(site, npc, next, next.level, next.limit)
        wait = 1.3
      }
      advanceWalker(site, npc, dt)
    }
    const follow = pilot.level + Math.min(0, pilot.climb)
    if (follow !== level.level) show(follow)
    else render(dt)
    if (npc || pilot.path.length || pilot.climb || keys.size || pilot.pace > 0.005) queue()
  }
  function walk(q) {
    if (!q || !site) return
    message = goTo(site, pilot, q, q.level ?? pilot.level, q.limit) ? '' : 'Choose open floor space'
    queue()
  }
  function reset(index) {
    keys.clear()
    const f = site(index).floor
    pilot = walker(site(index), index ? landing(f, -1) : f.entry)
    message = ''
    goal.value = ''
    show(index)
  }
  function stopTour() {
    tour.setAttribute('aria-pressed', 'false')
    npc = undefined
  }
  function stopAll() {
    stopTour()
    labels.replaceChildren()
    cancelAnimationFrame(frame)
    keys.clear()
    frame = 0
    site = undefined
  }
  function start(id) {
    stopAll()
    site = buildingWalk(id)
    floor.replaceChildren()
    goal.replaceChildren(new Option('Choose a room', ''))
    const first = site(0).floor
    stops = []
    function add(q, index, name, limit = 0.38) {
      const label = (buildings[id].floors > 1 ? index + 1 + ' · ' : '') + name
      goal.add(new Option(label, String(stops.length)))
      stops.push({ ...q, level: index, limit })
    }
    for (let i = 0; i < buildings[id].floors; i++) {
      floor.add(new Option('Floor ' + (i + 1), String(i)))
      const f = site(i).floor
      const counts = {}
      for (const r of f.rooms) {
        counts[r.name] = (counts[r.name] ?? 0) + 1
        const suffix = f.rooms.filter((q) => q.name === r.name).length > 1 ? ' ' + counts[r.name] : ''
        add(r, i, r.name + suffix, Math.min(r.w, r.d) * 0.46)
      }
    }
    add(first.rear, 0, 'Rear exit')
    add(first.entry, 0, 'Front exit')
    reset(0)
  }
  floor.onchange = () => reset(Number(floor.value))
  $('#reset').onclick = () => {
    stopTour()
    reset(0)
  }
  $('#cut').onchange = () => show(level.level)
  goal.onchange = () => {
    if (goal.value === '') return
    const next = stops[Number(goal.value)]
    goal.value = ''
    walk(next)
  }
  tour.onclick = () => {
    if (npc) stopTour()
    else {
      tour.setAttribute('aria-pressed', 'true')
      npc = walker(site(0), site(0).floor.rear)
      npc.yaw = Math.PI / 2
      stop = 0
      wait = 0
    }
    queue()
  }
  window.addEventListener('keydown', (e) => {
    if (!site || e.target.matches('input[type=search]') || e.ctrlKey || e.metaKey || e.altKey) return
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code)) {
      e.preventDefault()
      keys.add(e.code)
      message = ''
      queue()
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('blur', () => keys.clear())
  return { start, stop: stopAll, walk, positionNames }
}

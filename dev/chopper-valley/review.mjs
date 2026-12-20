import { walkthrough } from './walk.mjs'
import { buildingIds, buildings, bays, groups, door } from '../../src/games/chopperValley/buildings/inventory.ts'
import { buildingMesh, measure, bayCentres } from '../../src/games/chopperValley/buildings/models.ts'
import { at } from '../../src/games/chopperValley/buildings/structure.ts'
import { references } from './references.mjs'
import { board } from './render.mjs'

const $ = (selector) => document.querySelector(selector)
const canvas = $('canvas'),
  actor = $('#actor'),
  grid = $('#grid'),
  lock = $('#lock'),
  search = $('input[type=search]')
const models = references()
for (const name of ['Suggested', ...Object.keys(models), 'None']) actor.add(new Option(name, name))
let renderer
try {
  renderer = board(canvas)
} catch (error) {
  $('.viewer').textContent = error.message
  throw error
}
let id = buildingIds.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'chalet'
let yaw = 0.53,
  tilt = 0.4,
  zoom = 1,
  panX = 0,
  panY = 0
const walking = walkthrough(renderer, draw, () => yaw)
let interior = new URLSearchParams(location.search).has('inside')
if (interior) {
  yaw = 0
  tilt = 1.04
}
const number = (x) => Number(x.toFixed(2))
function draw() {
  const scale = renderer.draw(yaw, tilt, zoom, grid.checked, lock.checked, panX, panY)
  walking.positionNames()
  const metres = scale > 48 ? 1 : scale > 15 ? 2 : 5
  $('#ruler').style.width = scale * metres + 'px'
  $('#ruler').textContent = metres + ' m'
  for (const [name, angle] of [
    ['orbit', 0.4],
    ['front', 0],
    ['plan', Math.PI / 2],
  ])
    $('#' + name).setAttribute('aria-pressed', String(tilt === angle && yaw === (name === 'orbit' ? 0.53 : 0)))
}
function select(next) {
  id = next
  history.replaceState(null, '', location.pathname + (interior ? '?inside' : '') + '#' + id)
  document.body.classList.toggle('inside', interior)
  $('#inside').textContent = interior ? 'Exterior' : 'Interior'
  $('#inside').setAttribute('aria-pressed', String(interior))
  $('#walk').hidden = $('#status').hidden = !interior
  $('#guide').textContent = interior ? 'WASD · Click to walk · Drag to orbit' : 'Drag to orbit · Shift-drag to pan'
  const b = buildings[id],
    m = buildingMesh(id),
    bounds = measure(m)
  const bay = bays[b.bay]
  const suggested =
    bay?.load ??
    (['hospital', 'surgery', 'ward'].includes(id) ? 'Ambulance' : b.group === 'Valley works' ? 'Utility' : 'Car')
  const name = actor.value === 'Suggested' ? suggested : actor.value
  const ref = models[name]
  let label = 'References hidden'
  if (ref) {
    const { mesh, width, depth, top } = ref
    const x = bay ? bayCentres(b)[0] : -b.width * 0.27
    const facing = name === 'Helicopter' ? Math.PI : bay && name === suggested ? Math.PI / 2 : 0
    const y = bounds.front + 1.15 + (facing === Math.PI ? ref.front : facing ? -ref.left : -ref.back)
    at(m, x, y, 0, facing, () => m.stamp(mesh))
    if (name !== 'Pilot') at(m, b.width / 2 - 1.12, bounds.front + 0.83, 0, 0, () => m.stamp(models.Pilot.mesh))
    label = name + ' · ' + number(width) + ' × ' + number(depth) + ' × ' + number(top) + ' m'
    if (name !== 'Pilot') label += '   /   Pilot · ' + number(models.Pilot.top) + ' m tall'
  }
  m.sheet(-160, -160, -0.02, 320, 320, 0xe2e4d9)
  $('h1').textContent = b.name
  $('#number').textContent = String(buildingIds.indexOf(id) + 1).padStart(2, '0') + ' / ' + buildingIds.length
  $('#group').textContent = b.group + ' · ' + b.floors + (b.floors === 1 ? ' floor' : ' floors')
  $('#usage').textContent = interior
    ? 'Walk with WASD or click the floor. Choose a room to follow a route across floors.'
    : b.use
  $('footer').textContent = label
  const stats = [
    ['Main walls', b.width + ' × ' + b.depth + ' m'],
    ['Overall plan', number(bounds.width) + ' × ' + number(bounds.depth) + ' m'],
    ['Highest point', number(bounds.top) + ' m'],
    bay
      ? [b.count > 1 ? b.count + ' bays, each' : 'Bay opening', bay.width + ' × ' + bay.height + ' m']
      : ['Door leaf', door.width + ' × ' + door.height + ' m'],
  ]
  $('dl').innerHTML = stats.map(([key, value]) => '<div><dt>' + key + '</dt><dd>' + value + '</dd></div>').join('')
  canvas.setAttribute('aria-label', b.name + ' · ' + label)
  for (const button of document.querySelectorAll('nav button'))
    button.setAttribute('aria-current', String(button.dataset.id === id))
  if (!lock.checked) zoom = 1
  panX = panY = 0
  if (interior) {
    canvas.setAttribute('aria-label', b.name + ' interior')
    walking.start(id)
  } else {
    walking.stop()
    renderer.load(m)
    draw()
  }
}
function list() {
  const nav = $('nav')
  nav.replaceChildren()
  for (const group of groups) {
    const ids = buildingIds.filter(
      (i) =>
        buildings[i].group === group &&
        (group + ' ' + buildings[i].name + ' ' + i).toLowerCase().includes(search.value.trim().toLowerCase()),
    )
    if (!ids.length) continue
    const heading = document.createElement('h2')
    heading.textContent = group
    nav.append(heading)
    for (const key of ids) {
      const button = document.createElement('button')
      button.textContent = buildings[key].name
      button.dataset.id = key
      button.setAttribute('aria-current', String(id === key))
      button.onclick = () => select(key)
      nav.append(button)
    }
  }
  if (!nav.children.length) nav.textContent = 'No buildings found'
}
function move(delta) {
  const keys = Array.from(document.querySelectorAll('nav button'), (el) => el.dataset.id)
  if (!keys.length) return
  const current = keys.indexOf(id)
  select(keys[current < 0 ? 0 : (current + delta + keys.length) % keys.length])
  $('nav [aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' })
}
function fit() {
  zoom = 1
  panX = panY = 0
  draw()
}
function magnify(factor) {
  zoom = Math.min(5, Math.max(0.55, zoom * factor))
  draw()
}
$('#inside').onclick = () => {
  interior = !interior
  yaw = interior ? 0 : 0.53
  tilt = interior ? 1.04 : 0.4
  zoom = 1
  select(id)
}
$('#fit').onclick = fit
$('#in').onclick = () => magnify(1.25)
$('#out').onclick = () => magnify(0.8)
$('#prev').onclick = () => move(-1)
$('#next').onclick = () => move(1)
$('#orbit').onclick = () => {
  yaw = 0.53
  tilt = 0.4
  fit()
}
$('#front').onclick = () => {
  yaw = tilt = 0
  fit()
}
$('#plan').onclick = () => {
  yaw = 0
  tilt = Math.PI / 2
  fit()
}
grid.onchange = draw
lock.onchange = fit
search.oninput = list
actor.onchange = () => select(id)
let down
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId)
  down = [e.clientX, e.clientY]
}
canvas.onpointerup = (e) => {
  if (!interior || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return
  const rect = canvas.getBoundingClientRect()
  walking.walk(renderer.ground(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2))
}
canvas.onpointermove = (e) => {
  if (!canvas.hasPointerCapture(e.pointerId)) return
  if (e.shiftKey) {
    panX += e.movementX
    panY += e.movementY
  } else {
    yaw -= e.movementX * 0.009
    tilt = Math.max(interior ? 0.25 : 0, Math.min(Math.PI / 2, tilt + e.movementY * 0.008))
  }
  draw()
}
canvas.onwheel = (e) => {
  e.preventDefault()
  magnify(Math.exp(-e.deltaY * 0.0015))
}
document.onkeydown = (e) => {
  if (e.target.matches('input,select') || e.altKey || e.metaKey || e.ctrlKey) return
  if (e.key === 'ArrowRight') move(1)
  if (e.key === 'ArrowLeft') move(-1)
}
list()
select(id)
$('nav [aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' })
new ResizeObserver(draw).observe(canvas)
window.addEventListener('hashchange', () => {
  const key = location.hash.slice(1)
  if (!buildingIds.includes(key)) return
  search.value = ''
  list()
  select(key)
  $('nav [aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'nearest' })
})

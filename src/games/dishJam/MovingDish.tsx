import { useLayoutEffect, useRef } from 'react'
import { DishArt } from './Dishes'
import { cells, dishes, type Dish, type Pose } from './puzzle'

const origin = { x: 0, y: 0, turn: 0 }
const circle = Math.PI * 2
const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value))

// Integrate a damped spring analytically. Frame rate and key-repeat rate can
// both change during the same pickup. Never queue animation ahead of input.
function spring(value: number) {
  return {
    value, velocity: 0,
    step(target: number, frequency: number, dt: number) {
      const displacement = this.value - target
      const drift = this.velocity + frequency * displacement
      const decay = Math.exp(-frequency * dt)
      this.velocity = (this.velocity - frequency * drift * dt) * decay
      this.value = target + (displacement + drift * dt) * decay
    },
  }
}

function motion() {
  return {
    x: spring(0), y: spring(0), scale: spring(1), angle: spring(0), height: spring(0),
    part: 0, atRack: false, initialized: false, frame: 0,
  }
}

// Keep one physical object per dish. Its rest positions are measured from
// the responsive counter and rack, with a spring attached to the grabbed cell.
export function MovingDish({ id, pose, held, part, invalid }: {
  id: Dish; pose?: Pose; held: boolean; part: number; invalid: boolean
}) {
  const ref = useRef<SVGSVGElement>(null)
  const state = useRef<ReturnType<typeof motion> | null>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const table = el.parentElement!
    const grid = table.querySelector<HTMLElement>('.dj-' + dishes[id].rack + ' .dj-grid')!
    const icon = table.querySelector<SVGSVGElement>(`[data-dish="${id}"] svg`)!
    const m = state.current ??= motion()
    const { x, y, scale, angle, height } = m
    const pivot = cells(id, origin)[part]
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches

    function position(animate: boolean) {
      cancelAnimationFrame(m.frame)
      const parent = table.getBoundingClientRect()
      const slot = grid.querySelector('button')!.getBoundingClientRect()
      const tray = icon.getScreenCTM()!
      const points = pose ? cells(id, pose) : []
      const target = points[part]
      let tx = (target ? slot.x + (target.x + .5) * slot.width : tray.e) - parent.x
      let ty = (target ? slot.y + (target.y + .5) * slot.height : tray.f) - parent.y
      let size = pose ? slot.width / 100 : tray.a
      // Tip the silhouette back into the grabbed slot on an overhang.
      // The striped footprint stays put and a turn never hides the HUD.
      if (invalid && points.some(p => p.x < 0 || p.y < 0 || p.x * slot.width >= grid.clientWidth - .5 || p.y * slot.height >= grid.clientHeight - .5)) {
        size *= .54
        tx -= (points.reduce((n, p) => n + p.x, 0) / points.length - target.x) * size * 100
        ty -= (points.reduce((n, p) => n + p.y, 0) / points.length - target.y) * size * 100
      }
      const targetAngle = (pose?.turn ?? 0) * Math.PI / 2
      const delta = targetAngle - angle.value
      const end = angle.value + Math.atan2(Math.sin(delta), Math.cos(delta))
      const flight = !!pose !== m.atRack
      const lift = held ? 1 : 0
      // Grabbing a handle or a different well must not move the dish.
      if (part !== m.part) {
        const old = cells(id, origin)[m.part]
        const dx = (pivot.x - old.x) * scale.value * 100, dy = (pivot.y - old.y) * scale.value * 100
        x.value += dx * Math.cos(angle.value) - dy * Math.sin(angle.value)
        y.value += dx * Math.sin(angle.value) + dy * Math.cos(angle.value)
      }
      m.part = part
      m.atRack = !!pose
      const landing = !held && height.value > .25 && !!pose
      const immediate = !animate || !m.initialized || reduced
      m.initialized = true
      let last = performance.now()
      const start = last
      const weight = ['tin', 'tray', 'grill', 'roast'].includes(id) ? .87 : 1
      const speed = (flight ? 26 : 48) * weight
      function draw(now: number) {
        const dt = immediate ? 1 : Math.max(0, (now - last) / 1000)
        last = now
        x.step(tx, speed, dt)
        y.step(ty, speed, dt)
        scale.step(size, speed, dt)
        angle.step(end, 37 * weight, dt)
        height.step(lift, (held ? 37 : 57) * weight, dt)
        const z = height.value
        const lean = reduced ? 0 : clamp(x.velocity / 27000, .085) - .037 * z
        const a = angle.value + lean
        const zoom = scale.value * (1 + .055 * z)
        const contact = Math.max(0, (now - start) / 1000 - .06)
        const bounce = landing && !immediate ? Math.sin(62 * contact) * Math.exp(-25 * contact) * 3 : 0
        const up = Math.min(15, scale.value * 9) * z + bounce
        el.style.transform = `translate3d(${x.value}px,${y.value - up}px,0) rotate(${a}rad) scale(${zoom}) translate(${-pivot.x*100}px,${-pivot.y*100}px)`
        const depth = 3 + z * 11
        el.style.filter = `drop-shadow(1px ${depth}px ${1.5+z*4}px rgb(7 30 34 / ${.56 - z*.13}))`
        if (!immediate && now - start < 460) m.frame = requestAnimationFrame(draw)
        else angle.value %= circle
      }
      draw(last)
    }

    position(true)
    const layout = () => [table.clientWidth, table.clientHeight, grid.clientWidth, grid.clientHeight, icon.clientHeight].join(',')
    let lastLayout = layout()
    const observer = new ResizeObserver(() => {
      const next = layout()
      if (lastLayout !== next) position(false)
      lastLayout = next
    })
    observer.observe(table)
    observer.observe(grid)
    observer.observe(icon)
    return () => { cancelAnimationFrame(m.frame); observer.disconnect() }
  }, [id, pose, held, part, invalid])
  return <svg aria-hidden="true" ref={ref} className="dj-piece" data-held={held} data-invalid={invalid}
    data-piece={id} viewBox={dishes[id].shape === 'bar' ? '-70 -70 340 240' : '-70 -70 240 240'}
    style={dishes[id].shape === 'bar' ? { width: 340 } : undefined}>
    <DishArt id={id}/>
  </svg>
}

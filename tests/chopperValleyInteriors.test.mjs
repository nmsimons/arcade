import test from 'node:test'
import assert from 'node:assert/strict'
import { bays, buildings, palette } from '../src/games/chopperValley/buildings/inventory.ts'
import { bayCentres } from '../src/games/chopperValley/buildings/models.ts'
import { floorPlan, overlaps } from '../src/games/chopperValley/buildings/interiors.ts'
import { interiorMesh, wallRuns } from '../src/games/chopperValley/buildings/rooms.ts'
import {
  buildingWalk,
  walker,
  advanceWalker,
  goTo,
  inside,
  roomAt,
  landing,
} from '../src/games/chopperValley/buildings/walking.ts'

test('occupied storeys have furnished rooms, complete cutaways and full-height geometry', () => {
  for (const [id, b] of Object.entries(buildings)) {
    for (let i = 0; i < b.floors; i++) {
      const f = floorPlan(id, i)
      assert.ok(f.rooms.length, id)
      assert.equal(Boolean(f.stair), b.floors > 1, id)
      for (const room of f.rooms)
        assert.ok(
          f.props.some((p) => Math.abs(p.x - room.x) < room.w / 2 && Math.abs(p.y - room.y) < room.d / 2),
          id + ' ' + room.name,
        )
      for (const [j, p] of f.props.entries()) {
        const label = id + ' floor ' + (i + 1) + ' ' + p.item + ' ' + p.x + ',' + p.y
        for (const s of [-1, 1])
          for (const t of [-1, 1]) assert.ok(inside(f, { x: p.x + (s * p.w) / 2, y: p.y + (t * p.d) / 2 }), label)
        assert.ok(!f.walls.some((w) => overlaps(p, w)), label)
        assert.ok(!f.props.slice(j + 1).some((q) => overlaps(q, p)), label)
        if (f.stair) assert.ok(!overlaps(p, f.stair, 0.05), label)
        if (b.bay)
          for (const x of bayCentres(b)) {
            const { width: w, depth: d } = bays[b.bay]
            assert.ok(!overlaps(p, { x, y: b.depth / 2 - d / 2, w, d }), label)
          }
      }
      for (const cut of [true, false]) {
        const { data } = interiorMesh(f, cut)
        assert.ok(data.length && data.length % 15 === 0 && data.every(Number.isFinite), id)
      }
    }
  }
})
test('wall faces and trim fill each corner once, with no overlapping runs', () => {
  for (const [id, b] of Object.entries(buildings)) {
    for (let level = 0; level < b.floors; level++) {
      const floor = floorPlan(id, level)
      for (const trim of [0, 0.018]) {
        const runs = wallRuns(floor, trim)
        const label = [id, level, trim].join(' ')
        for (const [i, a] of runs.entries()) {
          assert.ok(a.w > 0 && a.d > 0, label)
          for (const b of runs.slice(i + 1)) {
            const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
            const dy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y)
            assert.ok(dx < 1e-6 || dy < 1e-6, label)
          }
        }
        // Probe all four quadrants just inside the finished corner.
        for (const v of floor.walls.filter((r) => r.side)) {
          for (const h of floor.walls.filter((r) => !r.side)) {
            if (Math.abs(v.x - h.x) > h.w / 2 + 0.001 || Math.abs(h.y - v.y) > v.d / 2 + 0.001) continue
            for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
              const x = v.x + sx * (v.w / 2 + trim - 0.001)
              const y = h.y + sy * (h.d / 2 + trim - 0.001)
              assert.ok(runs.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.d), label)
            }
          }
        }
      }
    }
  }
})

test('timber jambs stand proud of both the wall ends and their skirting', () => {
  const floor = floorPlan('chalet')
  for (const cut of [false, true]) {
    const { data } = interiorMesh(floor, cut)
    for (const door of floor.doors) {
      const paint = door.outside ? buildings.chalet.trim : palette.bark
      for (const side of [-1, 1]) {
        let edge = Infinity
        for (let i = 0; i < data.length; i += 5) {
          if (data[i + 3] !== paint || data[i + 2] !== 0) continue
          const dx = data[i] - door.x, dy = data[i + 1] - door.y
          if (Math.abs(door.side ? dx : dy) > 0.15) continue
          const distance = side * (door.side ? dy : dx)
          if (distance > 0) edge = Math.min(edge, distance)
        }
        const projection = door.width / 2 - edge
        assert.ok(projection > 0.018 && projection < 0.03)
      }
    }
  }
})

test('all pedestrian doorways are clear on both sides and off-centre foot traffic hits walls', () => {
  for (const [id, b] of Object.entries(buildings)) {
    const site = buildingWalk(id)
    for (let i = 0; i < b.floors; i++) {
      const { floor: f, clear } = site(i)
      for (const q of f.doors) {
        for (const s of [-1, 0, 1]) {
          const p = { x: q.x + (q.side ? s * 0.47 : 0), y: q.y + (q.side ? 0 : s * 0.47) }
          assert.ok(clear(p), id + ' ' + i + ' door ' + q.x + ',' + q.y)
        }
      }
      for (const wall of f.walls) assert.equal(clear(wall), false)
      for (const prop of f.props) assert.equal(clear(prop), false)
    }
  }
})
test('a visitor enters each building, walks to every room, uses stairs in both directions and leaves', () => {
  for (const [id, b] of Object.entries(buildings)) {
    const site = buildingWalk(id),
      ground = site(0).floor
    const entrance = { x: ground.entry.x, y: ground.entry.y - 1.75 }
    for (const room of ground.rooms) {
      const route = site(0).route(entrance, room, Math.min(room.w, room.d) * 0.46)
      assert.ok(route.length && route.every((q) => inside(ground, q)), id + ' indoor route to ' + room.name)
    }
    const person = walker(site(0))
    const visit = (q, i) => {
      const label = id + ' ' + i + ' ' + (q.name ?? 'exit')
      assert.ok(goTo(site, person, q, i, q.name ? Math.min(q.w, q.d) * 0.46 : 0.38), label)
      for (let j = 0; j < 9000 && (person.path.length || person.climb); j++) {
        const { x, y, z } = person
        advanceWalker(site, person, 0.04)
        assert.ok(Math.hypot(person.x - x, person.y - y, person.z - z) < 0.09, label)
        if (!person.climb) assert.ok(site(person.level).clear(person), label)
      }
      assert.equal(person.level, i, label)
      assert.ok(Math.abs(person.z - site(i).floor.z) < 1e-5, label)
      if (q.name) {
        assert.equal(roomAt(site(i).floor, person), q.name, label)
        assert.ok(Math.abs(person.x - q.x) < q.w / 2 && Math.abs(person.y - q.y) < q.d / 2, label)
      } else assert.ok(Math.hypot(person.x - q.x, person.y - q.y) < 0.01, label)
    }
    for (let i = 0; i < b.floors; i++) for (const r of site(i).floor.rooms) visit(r, i)
    visit(ground.rear, 0)
    visit(ground.entry, 0)
  }
})
test('manual walking crosses a real opening, stops at furniture, and takes the stairs both ways', () => {
  const site = buildingWalk('chalet'),
    f = site(0).floor
  const p = walker(site(0))
  for (let i = 0; i < 60; i++) advanceWalker(site, p, 1 / 60, { x: 0, y: -1 })
  assert.ok(inside(f, p))
  for (let i = 0; i < 50; i++) advanceWalker(site, p, 1 / 60, { x: 1, y: 0 })
  assert.ok(p.x < 0.6)
  for (const dir of [1, -1]) {
    const person = walker(site(dir === 1 ? 0 : 1), landing(f, dir))
    for (let i = 0; i < 360; i++) advanceWalker(site, person, 1 / 60, { x: 0, y: -dir })
    assert.equal(person.level, dir === 1 ? 1 : 0)
    assert.ok(!person.climb)
  }
  const hut = buildingWalk('cabin')
  const bed = hut(0).floor.props.find((p) => p.item === 'bed')
  const visitor = walker(hut(0), { x: 0, y: bed.y })
  advanceWalker(hut, visitor, 4, { x: -1, y: 0 })
  assert.ok(visitor.x > bed.x + bed.w / 2 && visitor.x < -0.5)
})

import test from 'node:test'
import assert from 'node:assert/strict'
import { initialFlight } from '../src/games/chopperValley/flight.ts'
import { updateStaff } from '../src/games/chopperValley/staff.ts'
import { landingPad, Mesh } from '../src/games/chopperValley/geometry.ts'
import { pads } from '../src/games/chopperValley/valley.ts'

test('the landing circle is flush with the deck and the markings clear the soles', () => {
  for (const site of pads) {
    const { z, name, surface } = site
    const mesh = new Mesh(), deck = new Set()
    landingPad(mesh, site)
    for (let i = 0; i < mesh.data.length; i += 5) {
      const height = mesh.data[i + 2] - z, paint = mesh.data[i + 3]
      if (surface === 'grass' && height < 0) continue
      assert.ok(height >= 0 && height < 0.01, name)
      if (paint !== 0xfff7da && paint !== 0xffbf49 && paint !== 0xfff0c8) deck.add(height)
    }
    if (surface === 'grass' || surface === 'gravel') {
      assert.equal(mesh.data.length, site.corners ? 4 * 6 * 5 : 0, name)
    } else assert.equal(deck.size, 1, name)
  }
})

test('pedestrians continue walking during a high pass', () => {
  const f = initialFlight()
  f.z = 140
  const a = f.staff.find((p) => p.profile.id === 'kit')
  for (let i=0; i<20*120; i++) updateStaff(f,1/120)
  const { x, y } = a
  for (let i = 0; i < 120; i++) updateStaff(f, 1 / 120)
  assert.ok(Math.hypot(a.x - x, a.y - y) > 0.25)
})

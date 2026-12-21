import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh } from '../src/games/chopperValley/geometry.ts'
import { pitchedRoof } from '../src/games/chopperValley/roofs.ts'
import { ground, hipWidth, houses } from '../src/games/chopperValley/valley.ts'

test('the top and underside cover each pitched roof once and match the walking surface', () => {
  for (const { x, y, w, d, h, use } of houses) {
    if (use === 'sawmill') continue
    const m = new Mesh()
    pitchedRoof(m, x, y, w, d, h, hipWidth(use, w), 0xb85839, use)
    let top = 0,
      underside = 0
    // Project the triangles onto the ground. Vertical edges have no
    // area here. Stacked sheets add area and inverted hips leave a gap.
    for (let i = 0; i < m.data.length; i += 15) {
      const [a, b, c] = [0, 5, 10].map((j) => m.data.slice(i + j, i + j + 3))
      const area = Math.abs((a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0])) / 2
      if (area < 1e-7) continue
      const [u, v, z] = a.map((n, j) => (n + b[j] + c[j]) / 3)
      const below = ground(u, v) - z
      if (Math.abs(below) < 1e-6) top += area
      else {
        assert.ok(below > 0.08 && below < 0.2, use)
        underside += area
      }
    }
    const footprint = (w + 0.64) * (d + 0.72)
    assert.ok(Math.abs(top - footprint) < 1e-6, use)
    assert.ok(Math.abs(underside - footprint) < 1e-6, use)
  }
})

test('shop awnings, including printed signs, have one pitched walking surface and an underside', async () => {
  const { township } = await import('../src/games/chopperValley/town.ts')
  const { blocks, canopyPlan, coverHeight } = await import('../src/games/chopperValley/valley.ts')
  const scene = new Mesh()
  township(() => scene)
  for (const block of blocks) {
    if (block.use === 'depot' || block.use === 'station') continue
    const { x, direction, front, depth, width } = canopyPlan(block)
    let top = 0,
      under = 0
    for (let i = 0; i < scene.data.length; i += 15) {
      const [a, b, c] = [0, 5, 10].map((j) => scene.data.slice(i + j, i + j + 3))
      const [u, v, z] = a.map((n, j) => (n + b[j] + c[j]) / 3)
      const d = (v - front) * direction
      if (Math.abs(u - x) > width / 2 || d <= 0 || d > depth) continue
      const area = Math.abs((a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0])) / 2
      const offset = coverHeight(u, v) - z
      if (Math.abs(offset) < 1e-6) top += area
      else if (offset > 0.103 && offset < 0.282) under += area
    }
    assert.ok(Math.abs(top - width * depth) < 1e-6, block.use)
    assert.ok(Math.abs(under - width * depth) < 1e-6, block.use)
  }
})

test('every village roof has one walkable pitch, a solid underside and a solid cap on each flue', async () => {
  const { township } = await import('../src/games/chopperValley/town.ts')
  const {blocks,flues,overhang}=await import('../src/games/chopperValley/district.ts')
  const {walkingHeight}=await import('../src/games/chopperValley/valley.ts')
  const mesh = new Mesh()
  township(() => mesh)
  const covers = (x, y, w, d, z) => {
    let total = 0
    for (let i = 0; i < mesh.data.length; i += 15) {
      const [a, b, c] = [0, 5, 10].map((j) => mesh.data.slice(i + j, i + j + 3))
      if ([a, b, c].some((v) => Math.abs(v[2] - z) > 1e-6)) continue
      if (Math.abs((a[0] + b[0] + c[0]) / 3 - x) > w / 2 || Math.abs((a[1] + b[1] + c[1]) / 3 - y) > d / 2)
        continue
      total += Math.abs((a[0] - c[0]) * (b[1] - c[1]) - (a[1] - c[1]) * (b[0] - c[0])) / 2
    }
    assert.ok(Math.abs(total - w * d) < 1e-6, `${x}, ${y}: ${total} / ${w * d}`)
  }
  for (const {name,x,y,w,d,h,rise} of blocks){
    let surface=0, soffit=0
    const area=(w+2*overhang)*(d+2*overhang)
    assert.equal(ground(x,y),h+rise)
    for(let i=0;i<mesh.data.length;i+=15){
      const [a,b,c]=[0,5,10].map(j=>mesh.data.slice(i+j,i+j+3))
      const [u,v,z]=a.map((n,k)=>(n+b[k]+c[k])/3)
      if(Math.abs(u-x)>w/2+overhang||Math.abs(v-y)>d/2+overhang||z<h-.15)continue
      const da=Math.abs((a[0]-c[0])*(b[1]-c[1])-(a[1]-c[1])*(b[0]-c[0]))/2
      const diff=ground(u,v)-z
      if(Math.abs(diff)<1e-6)surface+=da
      if(Math.abs(diff-.15)<1e-6)soffit+=da
    }
    assert.ok(Math.abs(surface-area)<1e-6,name+' top')
    assert.ok(Math.abs(soffit-area)<1e-6,name+' underside')
  }
  assert.ok(flues.length>0)
  for (const { x, y, w, d, h } of flues) {
    covers(x, y, 2 * w, 2 * d, h)
    assert.equal(walkingHeight(x, y, h), h)
    for (const sign of [-1, 1]) {
      assert.equal(walkingHeight(x + sign * (w - 0.01), y + sign * (d - 0.01), h), h)
      assert.ok(walkingHeight(x + sign * (w + 0.01), y, h) < h - 0.5)
    }
  }
})

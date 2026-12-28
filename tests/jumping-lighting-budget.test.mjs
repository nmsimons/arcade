import test from 'node:test'
import assert from 'node:assert/strict'
import { LIGHTING_BUFFER_BUDGET, lightingPixelRatio, gpuLightingBufferBytes } from '../src/games/jumping/lightingBudget.ts'

test('regional high-DPI backing sizes fit the GPU budget after rounding both dimensions', () => {
  for (const [width,height] of [[1280,800],[1920,1080],[390,844],[844,390],[2560,1440],[999,777]]) for (const dpr of [1,1.25,1.5,2,3]) for (const reduced of [false,true]) {
    const ratio=lightingPixelRatio(width,height,dpr,reduced,true)
    const view={x:0,y:0,zoom:1,width:Math.round(width*ratio),height:Math.round(height*ratio)}
    assert.ok(ratio<=dpr)
    assert.ok(gpuLightingBufferBytes(view,true)<=LIGHTING_BUFFER_BUDGET,`${width}x${height}, DPR ${dpr}`)
    assert.ok(view.width*view.height<=(reduced?1_000_000:2_000_000)+4000)
  }
})

test('normal DPR 1 and uniform-light resolution are preserved; regional mode retains more pixels than performance mode', () => {
  assert.equal(lightingPixelRatio(1280,800,1,false,true),1)
  for(const [width,height]of [[1280,800],[1920,1080],[390,844]])for(const dpr of [1,1.5,2]){
    assert.equal(lightingPixelRatio(width,height,dpr),Math.min(dpr,2,Math.sqrt(2_000_000/(width*height))))
  }
  const native=lightingPixelRatio(1280,800,1.5,false,true),reduced=lightingPixelRatio(1280,800,1.5,true,true)
  assert.ok(native>1.2&&native<1.5)
  assert.ok(native>reduced)
})

test('plain daylight, with no lamps or regions to light, draws sharper on high-density displays', () => {
  // A 4K display at 200%: 1920x1080 CSS pixels.
  assert.ok(Math.abs(lightingPixelRatio(1920,1080,2,false,false,true)-Math.sqrt(4_000_000/(1920*1080)))<1e-12)
  assert.ok(lightingPixelRatio(1920,1080,2,false,false,true)>lightingPixelRatio(1920,1080,2))
  assert.equal(lightingPixelRatio(1280,800,2,false,false,true),Math.min(2,Math.sqrt(4_000_000/(1280*800))))
  // Never past the device, nor past ordinary limits when quality is reduced or regions need buffers.
  assert.equal(lightingPixelRatio(800,600,1.5,false,false,true),1.5)
  assert.equal(lightingPixelRatio(1920,1080,2,true,false,true),lightingPixelRatio(1920,1080,2,true))
  assert.equal(lightingPixelRatio(1920,1080,2,false,true,true),lightingPixelRatio(1920,1080,2,false,true))
})

test('the world draws at a whole number of device pixels per canvas pixel, never a smeared fraction', async () => {
  const { crispPixelRatio } = await import('../src/games/jumping/lightingBudget.ts')
  assert.equal(crispPixelRatio(2, 2), 2, 'the screen\'s own density when the budget allows it')
  assert.equal(crispPixelRatio(1.21, 2), 1, 'a Retina window over budget draws 2×2 device pixels per canvas pixel')
  assert.equal(crispPixelRatio(.86, 2), 2 / 3)
  assert.equal(crispPixelRatio(1, 1), 1)
  assert.equal(crispPixelRatio(.86, 1), .5)
  assert.equal(crispPixelRatio(2, 3), 1.5, 'a DPR 3 phone at the 2× cap draws 2×2 device pixels per canvas pixel')
  assert.equal(crispPixelRatio(1.2, 1.5), .75)
  for (const dpr of [1, 1.25, 1.5, 2, 3]) for (const maximum of [.4, .7, 1, 1.3, 2]) {
    const ratio = crispPixelRatio(Math.min(maximum, dpr), dpr), step = dpr / ratio
    assert.ok(ratio <= Math.min(maximum, dpr) + 1e-9, `within budget: ${dpr}, ${maximum}`)
    assert.ok(Math.abs(step - Math.round(step)) < 1e-9, `whole device pixels: ${dpr}, ${maximum} -> ${step}`)
  }
})

test('a WebGL frame draws its art at the screen density, with its light field inside the lighting budget', async () => {
  const { artPixelRatio, crispPixelRatio, lightFieldScale, ART_PIXEL_BUDGET, LIGHTING_PIXEL_BUDGET } = await import('../src/games/jumping/lightingBudget.ts')
  assert.equal(artPixelRatio(1512, 860, 2), 2, 'a Retina laptop window at full density')
  assert.equal(artPixelRatio(1920, 1080, 2), 2, 'a 4K screen at 200%')
  assert.equal(artPixelRatio(2560, 1440, 2), 1, 'a 5K screen at 200% exceeds the art budget: 2×2 device pixels')
  assert.equal(artPixelRatio(1512, 860, 2, true), crispPixelRatio(lightingPixelRatio(1512, 860, 2, true), 2), 'reduced quality keeps the lighting\'s reduced budget')
  assert.equal(artPixelRatio(390, 844, 3), 3)
  for (const [w, h, dpr] of [[1512, 860, 2], [1920, 1080, 2], [2560, 1440, 2], [1280, 800, 1], [390, 844, 3]]) {
    const ratio = artPixelRatio(w, h, dpr), pixels = Math.round(w * ratio) * Math.round(h * ratio)
    assert.ok(pixels <= ART_PIXEL_BUDGET * 1.01, `art within budget at ${w}×${h}@${dpr}`)
    const scale = lightFieldScale(Math.round(w * ratio), Math.round(h * ratio))
    assert.ok(scale <= 1 && pixels * scale * scale <= LIGHTING_PIXEL_BUDGET.ordinary * 1.01, `field within the lighting budget at ${w}×${h}@${dpr}`)
  }
  assert.equal(lightFieldScale(1280, 800), 1, 'a frame inside the lighting budget keeps a full-size field')
})

test('a forced art pixel size draws whole device pixels per art pixel, never sharper than the budgets allow', async () => {
  const { forcedPixelRatio } = await import('../src/games/jumping/lightingBudget.ts')
  assert.equal(forcedPixelRatio(2, 2, 0), 2, 'Auto keeps the budgeted ratio')
  assert.equal(forcedPixelRatio(2, 2, 1), 2)
  assert.equal(forcedPixelRatio(2, 2, 2), 1, 'a Retina screen at 2× draws 2×2 device pixels per art pixel')
  assert.equal(forcedPixelRatio(2, 2, 3), 2 / 3)
  assert.equal(forcedPixelRatio(1, 1, 2), .5)
  assert.equal(forcedPixelRatio(2 / 3, 2, 2), 2 / 3, 'Performance mode already coarser than the forced size wins')
  assert.equal(forcedPixelRatio(1, 2, 1), 1, 'a forced 1× cannot go past the budget')
})

test('the stored art pixel size, or the 2× default when none or an unknown one is stored', async () => {
  const { parseArtPixelSize, DEFAULT_ART_PIXEL_SIZE } = await import('../src/games/jumping/lightingBudget.ts')
  assert.equal(DEFAULT_ART_PIXEL_SIZE, 2)
  assert.equal(parseArtPixelSize(null), 2)
  assert.equal(parseArtPixelSize('0'), 0)
  assert.equal(parseArtPixelSize('3'), 3)
  assert.equal(parseArtPixelSize('7'), 2)
})

test('Auto scales with the viewport in whole device steps, respecting either renderer’s tighter budget', async () => {
  const { displayPixelSize, DISPLAY_PIXEL_SIZES } = await import('../src/games/artPixels.ts')
  assert.deepEqual(DISPLAY_PIXEL_SIZES, [0, 1, 2, 3, 4])
  for (const [width, height, dpr, auto] of [
    [1180, 820, 2, 3], [1180, 705, 2, 3], [1366, 1024, 2, 3],
    [1536, 864, 2, 4], [1600, 600, 2, 3], [1280, 800, 1, 2],
    [852, 393, 3, 3], [390, 844, 3, 3], [900, 540, 1, 2],
  ]) {
    for (const size of DISPLAY_PIXEL_SIZES) {
      assert.equal(displayPixelSize(dpr, dpr, width, height, size), size || auto)
    }
  }
  for (const [dpr, step] of [[1, 2], [1.25, 3], [1.5, 3], [1.75, 4], [2, 4], [3, 6]]) {
    assert.equal(displayPixelSize(dpr, dpr, 1600, 900), step)
    for (const size of DISPLAY_PIXEL_SIZES) {
      assert.equal(displayPixelSize(dpr, dpr, 1600, 900, size), size || step)
      assert.equal(displayPixelSize(dpr / 7, dpr, 1180, 820, size), 7)
    }
  }
})

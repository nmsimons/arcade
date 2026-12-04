import { test, expect } from './helpers/test.mjs'

test('both wall-text styles keep their ink position, blank lines and clipping across canvas scales', async ({ page }, info) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const samples = await page.evaluate(async () => {
    const { drawWallTexts } = await import('/src/games/jumping/wallText.ts')
    const { loadWallTextFonts } = await import('/src/games/jumping/useWallTextFont.ts')
    await loadWallTextFonts()
    const samples = [], texts = new Map(), preview = document.createElement('canvas')
    preview.width = 800; preview.height = 280
    const previewCtx = preview.getContext('2d')
    for (const style of ['official', 'graffiti']) for (const fontSize of [24, 48, 96]) for (const scale of [.75, 1, 3]) for (const align of ['left', 'center', 'right']) {
      // Reuse the same authored text as zoom changes to exercise layout caching.
      const key = `${style}:${fontSize}:${align}`
      if (!texts.has(key)) texts.set(key, { x: 20, y: 20, w: 480, h: fontSize * 4, fontSize, align, style, text: 'MMM\n\nMMM' })
      const text = texts.get(key)
      const canvas = document.createElement('canvas')
      canvas.width = Math.ceil(520 * scale); canvas.height = Math.ceil((text.h + 40) * scale)
      const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.scale(scale, scale)
      const inkRows = () => {
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data, rows = []
        for (let y = 0; y < canvas.height; y++) {
          for (let x = 0; x < canvas.width; x++) if (pixels[(y * canvas.width + x) * 4 + 3] > 100) { rows.push(y); break }
        }
        // Group the two visible lines; the explicit blank line must stay empty. A graffiti drip's thin stem can
        // fall below the ink threshold for a row or two above its bead, so a short gap stays within its line: the
        // blank line leaves a gap of well over a line's height.
        return rows.reduce((groups, y) => {
          if (!groups.length || y > groups.at(-1).bottom + 3) groups.push({ top: y, bottom: y })
          else groups.at(-1).bottom = y
          return groups
        }, [])
      }
      drawWallTexts(ctx, [text])
      const full = inkRows()
      ctx.clearRect(0, 0, canvas.width / scale, canvas.height / scale)
      const clipped = { ...text, h: fontSize / 2 }
      drawWallTexts(ctx, [clipped])
      const crop = inkRows()
      samples.push({ style, fontSize, scale, align, full, crop, y: text.y, clippedHeight: clipped.h })
      if (fontSize === 48 && scale === 1 && align === 'left') {
        const example = { ...text, y: style === 'official' ? 20 : 150, h: 100, text: 'HILL\njump' }
        drawWallTexts(previewCtx, [example]); previewCtx.strokeStyle = '#c65231'; previewCtx.strokeRect(example.x, example.y, example.w, example.h)
      }
    }
    document.body.replaceChildren(preview)
    return samples
  })
  for (const sample of samples) {
    const { style, fontSize, scale, full, crop, y, clippedHeight } = sample
    const expectedTop = (y + fontSize * (style === 'graffiti' ? 1 / 3 : .25)) * scale
    expect(full, JSON.stringify(sample)).toHaveLength(2)
    expect(Math.abs(full[0].top - expectedTop), JSON.stringify(sample)).toBeLessThanOrEqual(2)
    expect(Math.abs(full[1].top - full[0].top - fontSize * 2.6 * scale), JSON.stringify(sample)).toBeLessThanOrEqual(2)
    expect(crop, JSON.stringify(sample)).toHaveLength(1)
    expect(crop[0].top).toBe(full[0].top)
    expect(crop[0].bottom).toBeLessThan((y + clippedHeight) * scale)
    expect(crop[0].bottom).toBeLessThan(full[0].bottom)
  }
  await page.locator('canvas:not(.jumping-webgl-canvas)').screenshot({ path: info.outputPath('wall-text-position.png') })
})

test('printed lettering moves with its wall a fraction of a pixel at a time; screens\' dots stay on the pixel grid', async ({ page, browserName }) => {
  await page.goto('/tests/fixtures/jumping/lighting-prototype.json')
  const drift = await page.evaluate(async () => {
    const { drawWallTexts } = await import('/src/games/jumping/wallText.ts')
    const { drawEvaluationBoard, drawPlacard } = await import('/src/games/jumping/facilityScreens.ts')
    const { loadWallTextFonts } = await import('/src/games/jumping/useWallTextFont.ts')
    const { wallWear } = await import('/src/games/jumping/wallWear.ts')
    await loadWallTextFonts()
    const wear = wallWear({ id: 'Concourse', stains: 'none' }), lit = (c, exposure, draw) => { if (exposure !== 0) draw() }
    const area = { x: 10, y: 10, w: 300, h: 60, fontSize: 22, align: 'left' }
    const kinds = {
      official: ctx => drawWallTexts(ctx, [{ ...area, style: 'official', text: 'BOOT CAMP' }]),
      graffiti: ctx => drawWallTexts(ctx, [{ ...area, style: 'graffiti', text: 'leave it' }], false, undefined, wear),
      // Screens' lettering alone: the lit layer, without the housing or cabinet.
      screen: ctx => drawWallTexts(ctx, [{ ...area, fontSize: 14, style: 'terminal', text: 'FREIGHT' }], false, lit),
      board: ctx => drawEvaluationBoard(ctx, { id: 'board', x: 10, y: 10, w: 300, h: 110 }, ['FREIGHT'], lit),
      placard: ctx => drawPlacard(ctx, { id: 'door', x: 10, y: 10, w: 160, h: 66 }, ['NO RECORD'], false, (c, exposure, draw) => {
        if (exposure !== 0) { c.save(); c.globalCompositeOperation = 'source-over'; draw(); c.restore() }
      }),
    }
    const out = {}, partial = {}
    for (const [name, draw] of Object.entries(kinds)) for (const scale of [1, 1.37]) {
      const rows = []
      let soft = 0, inked = 0
      for (let k = 0; k <= 8; k++) {
        const shift = k / 8, canvas = document.createElement('canvas'); canvas.width = 480; canvas.height = 200
        const ctx = canvas.getContext('2d', { willReadFrequently: true })
        ctx.setTransform(scale, 0, 0, scale, 0, shift); draw(ctx)
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        let sum = 0, weight = 0
        for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.width; x++) {
          const i = (y * canvas.width + x) * 4, ink = name === 'placard' ? Math.max(0, pixels[i + 1] - pixels[i]) * pixels[i + 3] : pixels[i + 3]
          sum += y * ink; weight += ink
          if (pixels[i + 3] > 0) { inked++; if (pixels[i + 3] < 250) soft++ }
        }
        rows.push(sum / weight - shift)
      }
      out[`${name}@${scale}`] = Math.max(...rows.map(row => Math.abs(row - rows[0])))
      partial[`${name}@${scale}`] = soft / Math.max(1, inked)
    }
    return { out, partial }
  })
  // Drawn straight in, Canvas text sticks to the pixel grid and drifts up to half a pixel from its wall, then jumps.
  // Chromium places the cached raster exactly; WebKit places images on its own grid of an eighth to a quarter pixel.
  const most = browserName === 'webkit' ? .3 : .05
  const screens = /^(screen|board|placard)@/
  for (const [kind, worst] of Object.entries(drift.out)) {
    // Screens light whole-pixel dots (dotText.ts), and the play camera sits on whole pixels, so their lettering
    // rounds to the grid: within half a pixel of its wall (so within a pixel of where it sat before the wall
    // moved), stepping a whole pixel at a time rather than smearing across two.
    if (screens.test(kind)) expect(worst, kind).toBeLessThanOrEqual(1 + 1e-6)
    else expect(worst, kind).toBeLessThan(most)
  }
  expect(drift.partial['screen@1'], 'a screen message\'s dots are solid').toBeLessThan(.01)
  expect(drift.partial['screen@1.37'], 'at any zoom').toBeLessThan(.01)
})

import { test, expect } from './helpers/test.mjs'

test('a ball leaving the screen restores the clock, boost meter and field map', async ({ page }) => {
  await page.goto('/')
  const readings = await page.evaluate(async () => {
    const { drawInstruments } = await import('/src/games/bumperBall/feedback.ts')
    const { kickoff } = await import('/src/games/bumperBall/match.ts')
    const game = kickoff()
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 400
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    // Sample each panel's background on a transparent surface.
    return [[400, 26], [400, 350], [722, 310]].map(([x, y]) => {
      const opacity = (dx, dy) => {
        game.ball.pos.x = game.vehicle2.pos.x + dx
        game.ball.pos.y = game.vehicle2.pos.y + dy
        ctx.clearRect(0, 0, 800, 400)
        drawInstruments(ctx, 800, 400, 1, game, 0, 0, 180000, 'SPACE', true)
        return ctx.getImageData(x, y, 1, 1).data[3]
      }
      return {
        clear: opacity(0, 0),
        covered: opacity(x - 400, y - 200),
        outside: opacity(x - 400, y < 200 ? -280 : 280),
      }
    })
  })
  for (const { clear, covered, outside } of readings) {
    expect(clear).toBeGreaterThan(200)
    expect(covered).toBeLessThan(clear * .8)
    expect(outside).toBe(clear)
  }
})

test('both cars can leave streaks while the fast ball stays clear', async ({ page }) => {
  await page.goto('/')
  const streaks = await page.evaluate(async () => {
    const { drawDriveCues } = await import('/src/games/bumperBall/feedback.ts')
    const { kickoff } = await import('/src/games/bumperBall/match.ts')
    const game = kickoff()
    const canvas = document.createElement('canvas')
    canvas.width = 1000
    canvas.height = 600
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const bodies = [game.vehicle1, game.ball, game.vehicle2]
    for (const body of bodies) body.vel.x = 400
    drawDriveCues(ctx, game)
    return bodies.map(({ pos }) => ctx.getImageData(pos.x - 50, pos.y - 25, 1, 50).data.some(value => value > 0))
  })
  expect(streaks).toEqual([true, false, true])
})

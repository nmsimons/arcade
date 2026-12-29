import { installFlightMeter, playFlight } from './chopper-valley/playback.mjs'
// node scripts/review-chopper-valley.mjs
// Exercise the actual app on the browser clock. Count frames that draw
// the world. A 120 Hz screen polls the pad twice per simulation step.
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const server = await createServer({ logLevel: 'error', server: { host: '127.0.0.1', port: 0, open: false } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ args: ['--enable-gpu'] })
  for (const dpr of [1, 2])
    for (const dispatch of [false, true]) {
      const page = await browser.newPage({ viewport: { width: 1140, height: 680 }, deviceScaleFactor: dpr })
      await page.addInitScript(installFlightMeter)
      await page.goto(new URL('/chopper-valley/riverside', server.resolvedUrls.local[0]).href)
      await page.waitForSelector('[data-flight]')
      const samples = await page.evaluate(playFlight, dispatch)
      console.log(dispatch ? 'Dispatch' : 'Riverside', '1140 × 680, DPR', dpr)
      console.table(samples)
      await page.close()
    }
} finally {
  await browser?.close()
  await server.close()
}

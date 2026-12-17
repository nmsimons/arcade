// Run alongside the local dev server. Each mode has its own ephemeral
// browser storage so the benchmark's save tests can't affect a pilot's save.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { SCENES, BENCHMARK_SEED } from './scenes.mjs'

const output = process.argv[2] ?? '/tmp/hard-vacuum-glow.json'
const base = process.env.BENCHMARK_URL ?? 'http://127.0.0.1:4281'
const sizes = (process.env.BENCHMARK_SIZES ?? '1280x800,3840x2160').split(',')
const frames = Number(process.env.BENCHMARK_FRAMES ?? 120)
const modes = (process.env.BENCHMARK_MODES ?? 'shadow,vector,webgl').split(',')
const scenes = process.env.BENCHMARK_SCENES?.split(',') ?? SCENES

// Union nested trace intervals. This measures CPU work on the GPU process's
// main thread, not silicon occupancy or the hardware's rendering time.
function gpuThreadMs(events) {
  const thread = events.find(event => event.name==='thread_name' && event.args.name==='CrGpuMain')
  if (!thread) throw new Error('Chromium GPU main thread missing from trace')
  const tasks = events.filter(e=>e.ph==='X' && e.tid===thread.tid && e.pid===thread.pid && e.dur)
    .sort((a,b)=>a.ts-b.ts)
  let end=0, busy=0
  for (const task of tasks) {
    busy += Math.max(0, task.ts + task.dur - Math.max(end,task.ts))
    end = Math.max(end, task.ts + task.dur)
  }
  if (!busy) throw new Error('No GPU process tasks in trace')
  return busy/1000
}

const run = (page,name,count) => page.evaluate(opts=>window.runBenchmark(opts),{name,density:1,frames:count,episodes:1})
async function trace(page,name) {
  const events=[], cdp=await page.context().newCDPSession(page)
  cdp.on('Tracing.dataCollected',({value})=>events.push(...value))
  await cdp.send('Tracing.start',{transferMode:'ReportEvents',traceConfig:{includedCategories:['toplevel','gpu','viz','cc']}})
  const result=await run(page,name,frames)
  const finished=new Promise(resolve=>cdp.once('Tracing.tracingComplete',resolve))
  await cdp.send('Tracing.end')
  await finished
  await cdp.detach()
  const gpuMs = gpuThreadMs(events)/frames
  return {gpuMs,busy:100*gpuMs/result.stats.frameInterval.mean}
}

const browser=await chromium.launch({args:['--enable-gpu']})
try {
  const host=await browser.newBrowserCDPSession()
  const {gpu}=await host.send('SystemInfo.getInfo')
  const device=gpu.devices[0].deviceString
  if (gpu.featureStatus['2d_canvas']!=='enabled' || /swiftshader|llvmpipe|basic render/i.test(device)) {
    throw new Error('Hardware-accelerated Canvas unavailable on '+device)
  }
  const report={gpu:device,version:browser.version(),seed:BENCHMARK_SEED,results:[]}
  for (const size of sizes) {
    const [width,height]=size.split('x').map(Number)
    const pages=[]
    for (const mode of modes) {
      const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
      assert.ok(['shadow','vector','webgl'].includes(mode))
      const query=mode==='webgl' ? 'glow=vector&renderer=webgl' : 'glow='+mode
      await page.goto(new URL('/benchmarks/index.html?'+query,base).href)
      await page.waitForFunction(()=>typeof window.runBenchmark==='function')
      await page.locator('canvas').evaluate((canvas,viewport)=>Object.assign(canvas,viewport),{width,height})
      await run(page,'opening-doors',60)
      pages.push({mode,page})
    }
    for (const name of scenes) {
      let reference
      for (const {mode,page} of pages) {
        await page.bringToFront()
        // Collect game timings without tracing. Repeat the same fixture for
        // GPU thread statistics to keep trace overhead out of the CPU budget.
        const result=await run(page,name,frames)
        const check=[result.outcomes,result.peaks,result.minimums]
        if (reference) assert.deepEqual(check,reference,name+' simulation diverged')
        reference=check
        const profile=await trace(page,name)
        report.results.push({size,mode,...profile,...result})
        const {frameInterval,drawing,work}=result.stats
        console.log(size,name,mode,'GPU thread',profile.busy.toFixed(1)+'%','p95 draw/work/interval (ms)',
          drawing.p95.toFixed(2),work.p95.toFixed(2),frameInterval.p95.toFixed(2))
      }
      pages.reverse()
    }
    for (const {page} of pages) await page.close()
  }
  await writeFile(output,JSON.stringify(report,null,2)+'\n')
} finally { await browser.close() }

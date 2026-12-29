// Passed to Playwright as standalone functions, shared by Chromium and packaged Electron.
export function installFlightMeter(options = {}) {
  const pad = {
    index: 0,
    mapping: 'standard',
    id: 'review',
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
  }
  const meter = window.flightMeter = { polls: 0, refreshes: 0, pulses: 0, resets: 0 }
  if (options.rumble) pad.vibrationActuator = {
    effects: ['dual-rumble'],
    async playEffect() { meter.pulses++; return 'complete' },
    async reset() { meter.resets++; return 'complete' },
  }
  let input, lastTick
  window.probes = []
  window.toggleLamp = () => {
    if (input) throw Error('The previous controller press never reached a rendered frame')
    const hud = document.querySelector('[data-flight]')
    const id = window.probes.length
    input = { hud, id, state: hud.dataset.light, start: performance.now() }
    if (options.trace) performance.mark('valley-input-' + id)
    pad.buttons[13] = { pressed: true, value: 1 }
  }
  Object.defineProperty(navigator, 'getGamepads', { value: () => {
    meter.polls++
    if (input && input.poll === undefined) input.poll = performance.now()
    return [pad]
  } })
  const clear = WebGL2RenderingContext.prototype.clear
  window.draws = []
  window.writes = []
  window.checkpoints = []
  // Capture the main flight snapshot separately from writing the file.
  // Keep durations and sizes only. This probe is optional to avoid changing
  // the JS engine's fast path in regular benchmark runs.
  let snapshot
  if (options.saves) {
    const stringify = JSON.stringify
    JSON.stringify = function (value, ...args) {
      if (!value?.day || !value.engine || !value.pilot) return stringify(value, ...args)
      const start = performance.now()
      const text = stringify(value, ...args)
      snapshot = { ms: performance.now() - start, size: text.length }
      return text
    }
  }
  window.hudChanges = 0
  if (options.hud) {
    let instruments, depth = 0, start
    const changes = new MutationObserver(list => { window.hudChanges += list.length })
    const watch = new MutationObserver(() => {
      const hud = document.querySelector('[data-flight]')
      if (!hud) return
      instruments = hud
      changes.observe(hud, { attributes: true })
      watch.disconnect()
    })
    watch.observe(document, { attributes: true, attributeFilter: ['data-flight'], subtree: true })
    // The game's outer save/restore pair surrounds the instrument work.
    // Nested pairs and unrelated photo or chart canvases must not add time.
    const { save, restore } = CanvasRenderingContext2D.prototype
    CanvasRenderingContext2D.prototype.save = function () {
      if (this.canvas === instruments && depth++ === 0) start = performance.now()
      return save.call(this)
    }
    CanvasRenderingContext2D.prototype.restore = function () {
      const result = restore.call(this)
      if (this.canvas === instruments && depth > 0 && --depth === 0 && current) {
        current.hudMs = (current.hudMs ?? 0) + performance.now() - start
      }
      return result
    }
  }
  // Test graphics hints on an otherwise identical package. Never modify
  // contexts in a regular run. Record what the driver actually accepted.
  if (options.desync || options.noAA || options.power) {
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (type, settings) {
      if (type !== 'webgl2') return get.call(this, type, settings)
      return get.call(this, type, {
        ...settings, ...(options.desync && { desynchronized: true }),
        ...(options.noAA && { antialias: false }), ...(options.power && { powerPreference: options.power }),
      })
    }
  }
  window.links = []
  if (options.trace) {
    const get = WebGL2RenderingContext.prototype.getProgramParameter
    WebGL2RenderingContext.prototype.getProgramParameter = function (program, param) {
      const start = performance.now()
      const result = get.call(this, program, param)
      if (param === this.LINK_STATUS) window.links.push({ start, ms: performance.now() - start, playing: !!window.graphics })
      return result
    }
  }
  const set = Storage.prototype.setItem
  Storage.prototype.setItem = function (key, value) {
    const start = performance.now()
    const result = set.call(this, key, value)
    if (key.startsWith('chopper-valley:')) window.writes.push({ ms: performance.now() - start, size: value.length })
    return result
  }
  let timer, current, active
  const pending = []
  const request = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = callback => request(time => {
    const start = performance.now()
    if (time !== lastTick) { meter.refreshes++; lastTick = time }
    current = undefined
    callback(time)
    if (active) {
      active.gl.endQuery(timer.TIME_ELAPSED_EXT)
      if (current) {
        active.draw = current
        pending.push(active)
      } else active.gl.deleteQuery(active.query)
      active = undefined
    }
    if (current) {
      current.callbackMs = performance.now() - start
      if (snapshot) {
        const previous = window.draws.at(-2)
        window.checkpoints.push({ ...snapshot, callbackMs: current.callbackMs,
          intervalMs: previous ? current.time - previous.time : undefined })
        snapshot = undefined
      }
      if (options.trace) performance.mark('valley-draw')
      if (input && input.poll !== undefined && input.hud.dataset.light !== input.state) {
        const { id, start, poll } = input
        if (options.trace) performance.mark('valley-response-' + id)
        window.probes.push({ pollMs: poll - start, pollToClearMs: current.time - poll, responseMs: performance.now() - start })
        input = undefined
      }
      if (pending.length) {
        const { gl } = pending[0]
        if (gl.getParameter(timer.GPU_DISJOINT_EXT)) {
          for (const { query } of pending) gl.deleteQuery(query)
          pending.length = 0
        }
        while (pending.length && gl.getQueryParameter(pending[0].query, gl.QUERY_RESULT_AVAILABLE)) {
          const { query, draw } = pending.shift()
          draw.gpuMs = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
          gl.deleteQuery(query)
        }
      }
    }
  })
  WebGL2RenderingContext.prototype.clear = function (mask) {
    // Shadow cascades can clear depth before the first colour pass. Include
    // them in GPU measurements while keeping a single world draw per tick.
    if (timer && !active && pending.length < 12) {
      const query = this.createQuery()
      if (query) {
        active = { gl: this, query }
        this.beginQuery(timer.TIME_ELAPSED_EXT, query)
      }
    }
    if (mask & this.COLOR_BUFFER_BIT) {
      // Doorways and stairs blend two complete views in one frame.
      // The document timestamp is shared by all passes in that frame.
      const frame = document.timeline.currentTime
      const last = window.draws.at(-1)
      if (last && frame !== null && last.frame === frame) last.passes++
      else {
        if (!window.graphics) {
          const info = this.getExtension('WEBGL_debug_renderer_info')
          if (options.gpu) timer = this.getExtension('EXT_disjoint_timer_query_webgl2')
          window.graphics = {
            device: this.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : this.RENDERER),
            attributes: this.getContextAttributes(),
            multiDraw: !!this.getExtension('WEBGL_multi_draw'), timer: !!timer,
          }
        }
        current = {
          frame, passes: 1, time: performance.now(),
          width: this.drawingBufferWidth, height: this.drawingBufferHeight,
        }
        window.draws.push(current)
      }
    }
    return clear.call(this, mask)
  }
}

export async function playFlight(route) {
  const hud = document.querySelector('[data-flight]')
  const pad = navigator.getGamepads()[0]
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
  const results = []
  async function measure(scene, ms, target = 60) {
    window.draws.length = 0
    const changes = window.hudChanges
    const rotation = hud.dataset.rotation
    const before = { ...window.flightMeter }
    const start = performance.now()
    await wait(ms)
    const elapsed = performance.now() - start
    const delta = key => window.flightMeter[key] - before[key]
    const hz = key => +(delta(key) * 1000 / elapsed).toFixed(1)
    const draws = window.draws.slice()
    if (draws.length < 2) throw Error('No rendered frames during ' + scene)
    const sizes = [...new Set(draws.map(({ width, height }) => width + '×' + height))]
    const intervals = draws
      .slice(1)
      .map(({ time }, i) => time - draws[i].time)
      .sort((a, b) => a - b)
    const rate = (1000 * intervals.length) / (draws.at(-1).time - draws[0].time)
    // A 40 Hz handheld cap only engages on compatible displays. Use the
    // game's measured target when present, including after a display change.
    const targetHz = Number(hud.dataset.targetHz) || target
    const missed = intervals.reduce((n, t) => n + Math.max(0, Math.round(t * targetHz / 1000) - 1), 0)
    const refreshIntervals = draws.slice(1).map((draw, i) => draw.frame - draws[i].frame).sort((a, b) => a - b)
    const quantile = (key, q) => {
      const values = draws.map(d => d[key]).filter(Number.isFinite).sort((a, b) => a - b)
      return values.length ? +values[Math.floor(values.length * q)].toFixed(2) : null
    }
    results.push({
      scene,
      sizes: sizes.join(' → '),
      frames: draws.length,
      targetHz,
      callbackHz: hz('refreshes'), pollHz: hz('polls'),
      pulses: delta('pulses'), resets: delta('resets'),
      hudChanges: window.hudChanges - changes,
      panned: hud.dataset.rotation !== rotation,
      passes: draws.reduce((sum, d) => sum + d.passes, 0),
      perSecond: +rate.toFixed(1),
      medianMs: +intervals[Math.floor(intervals.length * 0.5)].toFixed(1),
      p95Ms: +intervals[Math.floor(intervals.length * 0.95)].toFixed(1),
      p99Ms: +intervals[Math.floor(intervals.length * 0.99)].toFixed(1),
      worstMs: +intervals.at(-1).toFixed(1),
      callbackMs: quantile('callbackMs', .5),
      callbackP99: quantile('callbackMs', .99),
      hudMs: quantile('hudMs', .5),
      hudP99: quantile('hudMs', .99),
      refreshP99: +refreshIntervals[Math.floor(refreshIntervals.length * .99)].toFixed(1),
      gpuSamples: draws.filter(d => Number.isFinite(d.gpuMs)).length,
      gpuMs: quantile('gpuMs', .5),
      gpuP99: quantile('gpuMs', .99),
      missed,
    })
  }
  await wait(700)
  if (route?.refuel) {
    if (hud.dataset.hose !== 'hands') throw Error('Expected a checkpoint at the fuel pump')
    pad.buttons[2] = { pressed: true, value: 1 }
    await wait(130)
    pad.buttons[2] = { pressed: false, value: 0 }
    await measure(route.name, route.ms)
    if (hud.dataset.hose !== 'connected' || Number(hud.dataset.fuel) !== 240) throw Error('Refuelling did not finish')
    return results
  }
  if (typeof route === 'object') {
    if (route.orbit) {
      if (hud.dataset.pilot === 'seated') pad.buttons[6] = { pressed: true, value: 0.78 }
      pad.axes[2] = 0.68
    }
    const probes = async () => {
      // A change to the searchlight requires a controller poll, a simulation
      // step and a draw. Vary the phase relative to the display's refresh.
      for (let i = 0; i < Math.floor(route.ms / 350); i++) {
        window.toggleLamp()
        await wait(130)
        pad.buttons[13] = { pressed: false, value: 0 }
        await wait(153 + (i * 37) % 63)
      }
      if (window.probes.length !== Math.floor(route.ms / 350)) throw Error('Searchlight did not respond')
    }
    // Bound retained samples so the profiler itself doesn't look like a
    // memory leak during a soak. Include the opening and closing windows.
    const windows = Math.ceil(route.ms / 30000)
    const collect = async () => {
      for (let i = 0; i < windows; i++) {
        await measure(route.name + (windows > 1 ? ' ' + (i + 1) : ''), route.ms / windows)
      }
    }
    await Promise.all([collect(), route.input && probes()])
    if (route.orbit && !results.some(r => r.panned)) throw Error('Camera did not move in ' + route.name)
    return results
  }
  const press = async (button, ms = 130) => {
    pad.buttons[button] = { pressed: true, value: 1 }
    await wait(ms)
    pad.buttons[button] = { pressed: false, value: 0 }
  }
  await Promise.all([press(3), measure('Step out', 3300)])
  if (hud.dataset.pilot !== 'walking') throw Error('Exit did not finish')
  if (route) {
    const move = async (x, y, ms, name) => {
      const r = Number(hud.dataset.rotation)
      pad.buttons[5] = { pressed: true, value: 1 }
      pad.axes = [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r), 0, 0]
      if (name) await measure(name, ms)
      else await wait(ms)
      pad.axes = [0, 0, 0, 0]
      pad.buttons[5] = { pressed: false, value: 0 }
      await wait(310)
    }
    async function go(x, y) {
      for (let i = 0; i < 5; i++) {
        const dx = x - Number(hud.dataset.pilotX),
          dy = y - Number(hud.dataset.pilotY)
        const distance = Math.hypot(dx, dy)
        if (distance < 0.2) return
        await move(
          (dx / distance) * 0.7656,
          (dy / distance) * 0.7656,
          Math.max(72, Math.min(2600, (distance / 5.4) * 1000 + 32)),
        )
      }
      throw Error('Did not reach Dispatch')
    }
    await go(1.62, -4.6)
    await go(-10, -4.6) // Turn south before the fence by the river.
    await go(-17, 1.65)
    await move(0, 1, 770, 'Dispatch threshold')
    if (!hud.dataset.room) throw Error('Did not clear the door')
    pad.axes[2] = 0.66
    await measure('Inside Dispatch', 2350)
    pad.axes[2] = 0
    await wait(650)
    await move(0, -1, 1150, 'Back to daylight')
    if (hud.dataset.room) throw Error('Did not leave Dispatch')
    return results
  }
  pad.axes[2] = 0.85
  await measure('Walkaround camera', 3200)
  pad.axes[2] = 0
  await Promise.all([press(3), measure('Reboard', 3950)])
  if (hud.dataset.pilot !== 'seated') throw Error('Boarding did not finish')
  // Free flight starts cold. Release the starter before tapping the governor.
  await Promise.all([press(5, 1500), measure('Cold start', 3200)])
  if (hud.dataset.engine !== 'idle') throw Error('Turbine did not reach idle')
  await Promise.all([press(5), measure('Governor', 2000)])
  if (hud.dataset.engine !== 'running') throw Error('Governor did not reach flight RPM')
  pad.buttons[7].value = 0.74
  await measure('Lift off', 2300)
  if (hud.dataset.flight !== 'flying') throw Error('Takeoff did not finish')
  pad.axes[1] = -0.8
  pad.buttons[7].value = 0.87
  await measure('River approach', 3300)
  if (hud.dataset.flight !== 'flying') throw Error('Flight was interrupted')
  const heading = Number(hud.dataset.heading)
  const bearing = Number(hud.dataset.rotation)
  pad.buttons[6] = { pressed: true, value: 0.78 }
  pad.axes[2] = 0.81
  pad.axes[3] = 0.61
  await measure('Free look', 1170)
  if (Math.cos(Number(hud.dataset.rotation) - bearing) > 0.55) throw Error('Camera did not orbit')
  pad.buttons[6] = { pressed: false, value: 0 }
  await wait(220)
  pad.axes[2] = pad.axes[3] = 0
  await measure('Return to flight', 1800)
  if (Math.cos(Number(hud.dataset.rotation) - bearing) < 0.997) throw Error('Camera did not return')
  if (Math.cos(Number(hud.dataset.heading) - heading) < 0.999) throw Error('Free look changed yaw')
  return results
}

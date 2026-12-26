// Attribute every draw to a pass and a kind of scenery by watching the WebGL
// calls. The renderer needs no instrumentation, so the same meter measures an
// older build, a real GPU and the counting context used by the budget test.
export const passes = ['colour', 'reflection', 'shadow 16 m', 'shadow 48 m', 'shadow 144 m', 'shadow 432 m', 'actor shadow', 'post']
export const categories = ['trees', 'meadow', 'terrain', 'roads', 'water', 'rock', 'plants', 'structures', 'buildings', 'actors', 'screen']

// The low nibble is the material. Codes from 19 to 31 stand on their own.
function landscapeCategory(kind) {
  const code = Math.floor(kind)
  const material = code >= 19 && code <= 31 ? code : code & 15
  if (material === 11 || material === 1) return 'terrain'
  if (material >= 19 && material <= 21) return 'roads'
  if (material === 2) return 'water'
  if (material === 14) return 'rock'
  if (material === 10 || material === 4) return 'plants'
  return 'structures'
}

export function meterGeometry(gl) {
  const buffers = new Map(), textures = new Map(), frames = new Map()
  let array = null, elements = null, vertices = null, frame = null, texture = null, unit = 0
  const units = new Map()
  let viewport = [0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight]
  let landscape = null
  const live = { buffers: 0, bufferBytes: 0, textures: 0, textureBytes: 0, programs: 0, framebuffers: 0 }
  let stats
  function reset() {
    stats = { triangles: 0, calls: 0, ranges: 0, instances: 0, state: 0, uploads: 0, uploadBytes: 0, passes: {}, trees: {} }
  }
  reset()

  function pass(count) {
    if (frame) {
      const size = frames.get(frame)
      if (!size?.depth) return 'post'
      const [x, y, w] = viewport
      if (w === size.width) return 'actor shadow'
      if (w * 2 === size.width) return passes[2 + (x ? 1 : 0) + (y ? 2 : 0)]
      return 'post'
    }
    if (count === 3) return 'post'
    return viewport[2] < gl.drawingBufferWidth && viewport[0] === 0 && viewport[1] === 0 ? 'reflection' : 'colour'
  }
  // Prefix sums make a draw of half a million triangles a constant lookup.
  function sums(buffer) {
    if (buffer.sums) return buffer.sums
    const { data } = buffer
    const n = Math.floor(data.length / 15)
    const bands = new Map()
    for (let i = 0; i < n; i++) {
      const c = landscapeCategory(data[i * 15 + 4])
      let band = bands.get(c)
      if (!band) bands.set(c, band = new Uint32Array(n + 1))
      band[i + 1] = 1
    }
    for (const band of bands.values()) for (let i = 1; i <= n; i++) band[i] += band[i - 1]
    return buffer.sums = bands
  }
  function record(category, name, triangles) {
    if (!triangles) return
    const p = stats.passes[name] ??= { triangles: 0, calls: 0, categories: {} }
    p.triangles += triangles
    p.categories[category] = (p.categories[category] ?? 0) + triangles
  }
  function draw(mode, first, count, copies, indexed, joined = false) {
    if (!count || !copies) return
    const triangles = (mode === gl.TRIANGLE_STRIP ? count - 2 : count / 3) * copies
    // Attribute-less screen passes and the tiny depth probe leave the
    // geometry untouched. Count them as one draw in their own pass.
    const name = pass(copies === 1 ? count : 0)
    stats.triangles += triangles
    stats.ranges++
    if (!joined) stats.calls++
    if (indexed) {
      stats.instances += copies
      const t = stats.trees[name] ??= { instances: 0, triangles: 0 }
      t.instances += copies
      t.triangles += triangles
      record('trees', name, triangles)
    } else if (name === 'post') record('screen', name, triangles)
    else if (copies > 1) record('meadow', name, triangles)
    else if (vertices === landscape) {
      const a = first / 3, b = (first + count) / 3
      for (const [category, band] of sums(vertices)) record(category, name, band[b] - band[a])
    } else record(vertices?.usage === gl.STATIC_DRAW ? 'buildings' : 'actors', name, triangles)
    if (!joined) stats.passes[name].calls++
  }
  const wrap = (name, before) => {
    const original = gl[name]
    gl[name] = function (...args) {
      const out = before(args)
      if (out === false) return
      const result = original.apply(gl, args)
      return typeof out === 'function' ? out(result) ?? result : result
    }
  }
  wrap('drawArrays', ([mode, first, count]) => draw(mode, first, count, 1, false))
  wrap('drawArraysInstanced', ([mode, first, count, copies]) => draw(mode, first, count, copies, false))
  // One call can submit many ranges. Count the ranges as well as the call.
  const extension = gl.getExtension
  gl.getExtension = function (name) {
    const found = extension.call(gl, name)
    if (name !== 'WEBGL_multi_draw' || !found) return found
    return {
      multiDrawArraysWEBGL(mode, firsts, a, counts, b, draws) {
        for (let i = 0; i < draws; i++) draw(mode, firsts[a + i], counts[b + i], 1, false, i > 0)
        found.multiDrawArraysWEBGL(mode, firsts, a, counts, b, draws)
      },
    }
  }
  wrap('drawElements', ([mode, count]) => draw(mode, 0, count, 1, true))
  wrap('drawElementsInstanced', ([mode, count, , , copies]) => draw(mode, 0, count, copies, true))
  wrap('createBuffer', () => b => { buffers.set(b, { size: 0 }); live.buffers++ })
  wrap('deleteBuffer', ([b]) => {
    if (!buffers.has(b)) return
    live.buffers--
    if (buffers.get(b) === landscape) landscape = null
    live.bufferBytes -= buffers.get(b).size
    buffers.delete(b)
  })
  wrap('bindBuffer', ([target, b]) => {
    stats.state++
    if (target === gl.ARRAY_BUFFER) array = buffers.get(b)
    else if (target === gl.ELEMENT_ARRAY_BUFFER) elements = buffers.get(b)
  })
  wrap('bufferData', ([target, source, usage, , length = 0]) => {
    const b = target === gl.ARRAY_BUFFER ? array : elements
    const size = typeof source === 'number' ? source : length ? length * source.BYTES_PER_ELEMENT : source.byteLength
    live.bufferBytes += size - b.size
    b.size = size
    b.usage = usage
    b.sums = undefined
    stats.uploads++
    stats.uploadBytes += typeof source === 'number' ? 0 : size
    // The baked valley dwarfs every other static batch.
    if (usage === gl.STATIC_DRAW && size > 2 ** 24 && size > (landscape?.size ?? 0)) {
      landscape = b
      b.data = source
    }
  })
  wrap('bufferSubData', ([, , source, from = 0, length = 0]) => {
    stats.uploads++
    stats.uploadBytes += length ? length * source.BYTES_PER_ELEMENT : source.byteLength - from * (source.BYTES_PER_ELEMENT ?? 1)
  })
  wrap('vertexAttribPointer', ([index]) => { stats.state++; if (index === 0) vertices = array })
  for (const name of ['useProgram', 'enableVertexAttribArray', 'disableVertexAttribArray', 'vertexAttribDivisor', 'enable', 'disable',
    'blendFunc', 'depthFunc', 'depthMask', 'colorMask', 'uniform1i', 'uniform1f', 'uniform2f', 'uniform3f', 'uniform4f',
    'uniform1iv', 'uniform2fv', 'uniform3fv', 'uniform4fv', 'uniform4i']) wrap(name, () => { stats.state++ })
  wrap('viewport', args => { stats.state++; viewport = args.slice() })
  wrap('createTexture', () => t => { textures.set(t, { size: 0 }); live.textures++ })
  wrap('deleteTexture', ([t]) => {
    if (!textures.has(t)) return
    live.textures--
    live.textureBytes -= textures.get(t).size
    textures.delete(t)
  })
  wrap('activeTexture', ([u]) => { stats.state++; unit = u; texture = units.get(unit) })
  wrap('bindTexture', ([, t]) => { stats.state++; units.set(unit, t); texture = t })
  const bytes = format => format === gl.R8 ? 1 : format === gl.RG8 ? 2 : format === gl.RGB8 ? 3 : 4
  const resize = (format, width, height) => {
    const t = textures.get(texture)
    if (!t) return
    live.textureBytes -= t.size
    Object.assign(t, { width, height, format, size: width * height * bytes(format), depth: format === gl.DEPTH_COMPONENT24 })
    live.textureBytes += t.size
  }
  wrap('texImage2D', args => { if (args.length > 6) resize(args[2], args[3], args[4]) })
  wrap('texStorage2D', ([, , format, width, height]) => resize(format, width, height))
  wrap('createProgram', () => () => { live.programs++ })
  wrap('deleteProgram', ([p]) => { if (p) live.programs-- })
  wrap('createFramebuffer', () => () => { live.framebuffers++ })
  wrap('deleteFramebuffer', ([f]) => { if (f && frames.delete(f)) live.framebuffers-- })
  wrap('bindFramebuffer', ([target, f]) => { stats.state++; if (target !== gl.READ_FRAMEBUFFER) frame = f })
  wrap('framebufferTexture2D', ([, , , t]) => { frames.set(frame, textures.get(t) ?? {}) })

  return {
    live,
    frame() { reset() },
    read() { return stats },
  }
}

const middle = list => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)]

// A moving scene can end on its cheapest frame. Keep the typical and the
// worst frame of the whole move, with the breakdown of the worst one.
export function summarise(frames) {
  const totals = frames.map(f => f.triangles), calls = frames.map(f => f.calls)
  const index = totals.indexOf(Math.max(...totals))
  const peak = frames[index]
  // Budget each pass on its own worst frame. The simultaneous breakdown
  // below remains additive and explains the total at the scene peak.
  const passPeaks = {}
  for (const [i, frame] of frames.entries()) {
    for (const [name, pass] of Object.entries(frame.passes)) {
      if (!passPeaks[name] || pass.triangles > passPeaks[name].triangles)
        passPeaks[name] = { triangles: Math.round(pass.triangles), frame: i + 1 }
    }
  }
  const flat = {}
  for (const p of Object.values(peak.passes))
    for (const [c, n] of Object.entries(p.categories)) flat[c] = Math.round((flat[c] ?? 0) + n)
  return {
    frames: frames.length, peakFrame: index + 1, passPeaks,
    triangles: { median: Math.round(middle(totals)), peak: Math.round(peak.triangles), final: Math.round(totals.at(-1)) },
    calls: { median: middle(calls), peak: Math.max(...calls), final: calls.at(-1) },
    ranges: { median: middle(frames.map(f => f.ranges)), peak: Math.max(...frames.map(f => f.ranges)) },
    treeInstances: { median: middle(frames.map(f => f.instances)), peak: Math.max(...frames.map(f => f.instances)) },
    stateChanges: Math.max(...frames.map(f => f.state)),
    uploadBytes: Math.max(...frames.map(f => f.uploadBytes)),
    passes: Object.fromEntries(passes.filter(p => peak.passes[p]).map(p => [p, {
      triangles: Math.round(peak.passes[p].triangles), calls: peak.passes[p].calls,
      trees: peak.trees[p]?.instances ?? 0,
      categories: Object.fromEntries(Object.entries(peak.passes[p].categories).map(([c, n]) => [c, Math.round(n)])),
    }])),
    categories: flat,
  }
}

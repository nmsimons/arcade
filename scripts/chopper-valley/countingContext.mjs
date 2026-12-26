// Enough of WebGL2 to run the renderer without a browser or a GPU. Nothing is
// rasterised, so counts depend only on the scene. Occlusion queries always
// report a visible subject, which keeps fades out of the measurement.
const limits = { MAX_TEXTURE_SIZE: 16384, DEPTH_BITS: 24, STENCIL_BITS: 8 }

export function countingContext(drawingBufferWidth, drawingBufferHeight, multiDraw = true) {
  const constants = new Map()
  let next = 1
  const context = { drawingBufferWidth, drawingBufferHeight, canvas: { width: drawingBufferWidth, height: drawingBufferHeight } }
  const object = () => ({})
  const known = {
    getParameter(p) {
      for (const [name, value] of Object.entries(limits)) if (p === constants.get(name)) return value
      if (p === constants.get('MAX_VIEWPORT_DIMS')) return new Int32Array([16384, 16384])
      return null
    },
    getShaderParameter: () => true,
    getProgramParameter: () => true,
    getUniformLocation: object,
    // Submit as current browsers do.
    getExtension: name => multiDraw && name === 'WEBGL_multi_draw' ? { multiDrawArraysWEBGL() {} } : null,
    checkFramebufferStatus: () => gl.FRAMEBUFFER_COMPLETE,
    getQueryParameter: () => 1,
    getError: () => 0,
    isContextLost: () => false,
  }
  const gl = new Proxy(context, {
    get(target, name) {
      if (name in target || typeof name !== 'string') return target[name]
      if (/^[A-Z][A-Z0-9_]*$/.test(name)) {
        const value = name === 'NO_ERROR' ? 0 : name === 'TEXTURE0' ? 100000 : /^TEXTURE\d+$/.test(name) ? 100000 + Number(name.slice(7)) : next++
        constants.set(name, value)
        return target[name] = value
      }
      return target[name] = known[name] ?? (name.startsWith('create') ? object : () => {})
    },
  })
  return gl
}

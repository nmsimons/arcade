export function program(gl:WebGL2RenderingContext, vertex:string, fragment:string) {
  const result=gl.createProgram()
  if (!result) throw new Error('WebGL program allocation failed')
  try {
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const) {
      const shader=gl.createShader(type)
      if (!shader) throw new Error('WebGL shader allocation failed')
      gl.shaderSource(shader,source)
      gl.compileShader(shader)
      gl.attachShader(result,shader)
      gl.deleteShader(shader)
    }
    gl.linkProgram(result)
    if (!gl.getProgramParameter(result,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(result) ?? 'WebGL link failed')
    return result
  } catch (error) {
    gl.deleteProgram(result)
    throw error
  }
}

// Resolve locations once at link time. Querying the driver during a flight
// draw is especially expensive when several local stencil masks are active.
export function locations<const T extends string>(gl:WebGL2RenderingContext,shader:WebGLProgram,names:T[]){
  const result={} as Record<T,WebGLUniformLocation|null>
  for(const name of names)result[name]=gl.getUniformLocation(shader,name)
  return result
}

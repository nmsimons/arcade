// A single orthographic drawing board, independent of the valley scene.
// Build the sun depth map only when the model or scale reference changes.
const vertex = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in float paint;
uniform bool sunlight;
uniform mat3 axes;
uniform vec3 offset;
uniform vec2 pixel;
out vec3 world, color, sun;
void main(){
  world=pos;
  int rgb=int(paint);
  color=vec3(rgb>>16,(rgb>>8)&255,rgb&255)/255.;
  sun=vec3((pos.xy+vec2(.48,-.32)*pos.z)/40.,-pos.z/40.);
  vec3 view=axes*pos-offset;
  gl_Position=sunlight?vec4(sun,1.):vec4(view.xy*pixel,-view.z/256.,1.);
}`
const fragment = `#version 300 es
precision highp float;
in vec3 world,color,sun;
uniform highp sampler2DShadow shadow;
uniform bool grid;
out vec4 result;
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  float light=0.;
  vec3 uv=sun*.5+.5;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)
    light+=texture(shadow,uv+vec3(vec2(x,y)/2048.,-.00095))/9.;
  vec3 col;
  if(world.z<-.01&&color.r>.88&&color.g>.88){
    col=vec3(.894,.89,.845);
    if(grid){
      vec2 a=abs(fract(world.xy+.5)-.5)/max(fwidth(world.xy),vec2(.001));
      col-=.074*(1.-smoothstep(.0,1.,min(a.x,a.y)));
    }
    col*=mix(vec3(.65,.69,.72),vec3(1),light);
  }else{
    float direct=max(0.,dot(n,normalize(vec3(-.48,.32,1.))));
    col=color*(.78+.27*direct+.10*n.z);
    col*=mix(vec3(.69,.76,.82),vec3(1.06,1.02,.98),light);
    col*=.85+.15*smoothstep(0.,.65,world.z);
  }
  result=vec4(col,1.);
}`
export function board(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true })
  if (!gl) throw Error('WebGL 2 is required to review the models.')
  function link(source) {
    const p = gl.createProgram()
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, source],
    ]) {
      const s = gl.createShader(kind)
      gl.shaderSource(s, text)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s))
      gl.attachShader(p, s)
      gl.deleteShader(s)
    }
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p))
    return p
  }
  const main = link(fragment)
  const sun = link('#version 300 es\nvoid main(){}')
  gl.useProgram(sun)
  gl.uniform1i(gl.getUniformLocation(sun, 'sunlight'), 1)
  const uniform = (k) => gl.getUniformLocation(main, k)
  const map = gl.createTexture(),
    frame = gl.createFramebuffer()
  gl.bindTexture(gl.TEXTURE_2D, map)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048)
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  const scenery = gl.createBuffer(),
    people = gl.createBuffer()
  function bind(buffer) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.enableVertexAttribArray(0)
    gl.enableVertexAttribArray(1)
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0)
    gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 20, 12)
  }
  let vertices,
    view,
    count = 0
  return {
    project(x, y) {
      if (!view) return
      const { c, s, b, ox, oy, scale } = view
      return {
        x: canvas.clientWidth / 2 + (x * c - y * s - ox) * scale,
        y: canvas.clientHeight / 2 + ((x * s + y * c) * b + oy) * scale,
      }
    },
    ground(x, y) {
      if (!view || view.b < 0.1) return
      const { c, s, b, ox, oy, scale } = view
      const u = x / scale + ox,
        v = (y / scale - oy) / b
      return { x: c * u + s * v, y: c * v - s * u }
    },
    figures(mesh) {
      count = mesh.data.length / 5
      bind(people)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.data), gl.STREAM_DRAW)
    },
    load(mesh) {
      count = 0
      bind(scenery)
      vertices = new Float32Array(mesh.data)
      gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW)
      gl.bindFramebuffer(gl.FRAMEBUFFER, frame)
      gl.useProgram(sun)
      gl.viewport(0, 0, 2048, 2048)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 5)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    },
    draw(yaw, tilt, zoom, grid, lock, panX = 0, panY = 0) {
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        dpr = Math.min(devicePixelRatio, 2)
      if (!w || !h || !vertices) return
      const width = Math.round(w * dpr),
        height = Math.round(h * dpr)
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      const c = Math.cos(yaw),
        s = Math.sin(yaw),
        a = Math.cos(tilt),
        b = Math.sin(tilt)
      let left = Infinity,
        right = -Infinity,
        bottom = Infinity,
        top = -Infinity
      // The last six vertices are the metre grid.
      for (let i = 0; i < vertices.length - 30; i += 5) {
        const x = c * vertices[i] - s * vertices[i + 1],
          y = a * vertices[i + 2] - b * (s * vertices[i] + c * vertices[i + 1])
        left = Math.min(x, left)
        right = Math.max(x, right)
        bottom = Math.min(y, bottom)
        top = Math.max(y, top)
      }
      const scale =
        zoom * (lock ? Math.min(w / 52, h / 42) : 0.84 * Math.min(w / (right - left), h / (top - bottom)))
      view = { c, s, b, scale, ox: (right + left) / 2 - panX / scale, oy: (top + bottom) / 2 + panY / scale }
      gl.useProgram(main)
      gl.viewport(0, 0, width, height)
      gl.clearColor(0.894, 0.89, 0.845, 1)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix3fv(uniform('axes'), false, [c, -b * s, a * s, -s, -b * c, a * c, 0, a, b])
      gl.uniform3f(uniform('offset'), (right + left) / 2 - panX / scale, (top + bottom) / 2 + panY / scale, 0)
      gl.uniform2f(uniform('pixel'), (2 * scale) / w, (2 * scale) / h)
      gl.uniform1i(uniform('grid'), Number(grid))
      bind(scenery)
      gl.drawArrays(gl.TRIANGLES, 0, vertices.length / 5)
      if (count) {
        bind(people)
        gl.drawArrays(gl.TRIANGLES, 0, count)
      }
      return scale
    },
  }
}

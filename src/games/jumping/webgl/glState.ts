/**
 * WebGL's fixed-function state as last set, so a renderer that sets the whole state it needs before each draw sends
 * only what changed. Each WebGL call is a command the browser validates, serialises and the GPU process decodes; a
 * frame of several hundred draws, each setting its stencil, depth, blend and colour masks in full, sent several
 * times as many state calls as draws (docs/jumping-3d-perf-laptop.md).
 *
 * The mirror is only as good as the calls that go through it: `forget()` whenever state may have been set some other
 * way (another renderer sharing the context, or a frame's start), and the next call of each kind goes to WebGL.
 * Values are packed into numbers (GL enums fit in 16 bits), so a call makes no garbage.
 */
const pack3 = (a: number, b: number, c: number) => (a & 0xffff) * 4294967296 + (b & 0xffff) * 65536 + (c & 0xffff)
const UNKNOWN = -1

export class GlState {
  private readonly gl: WebGL2RenderingContext
  private caps = new Map<number, boolean>()
  private stencilWrite = UNKNOWN
  private stencilTest = UNKNOWN
  private stencilOpFront = UNKNOWN
  private stencilOpBack = UNKNOWN
  private colors = UNKNOWN
  private depthWrite = UNKNOWN
  private depthTest = UNKNOWN
  private equation = UNKNOWN
  private blending = UNKNOWN

  constructor(gl: WebGL2RenderingContext) { this.gl = gl }

  /** Nothing is known: the next call of each kind is sent. */
  forget() {
    this.caps.clear()
    this.stencilWrite = this.stencilTest = this.stencilOpFront = this.stencilOpBack = this.colors = this.depthWrite = this.depthTest = this.equation = this.blending = UNKNOWN
  }

  enable(cap: number) { if (this.caps.get(cap) !== true) { this.gl.enable(cap); this.caps.set(cap, true) } }
  disable(cap: number) { if (this.caps.get(cap) !== false) { this.gl.disable(cap); this.caps.set(cap, false) } }
  isEnabled(cap: number) { return this.caps.get(cap) ?? this.gl.isEnabled(cap) }

  stencilMask(mask: number) { if (this.stencilWrite !== mask) { this.gl.stencilMask(mask); this.stencilWrite = mask } }
  /** Both faces' test, as `stencilFunc` sets it (the renderer never sets them apart). */
  stencilFunc(func: number, ref: number, mask: number) {
    const key = pack3(func, ref, mask)
    if (this.stencilTest !== key) { this.gl.stencilFunc(func, ref, mask); this.stencilTest = key }
  }
  stencilOp(fail: number, zfail: number, zpass: number) {
    const key = pack3(fail, zfail, zpass)
    if (this.stencilOpFront === key && this.stencilOpBack === key) return
    this.gl.stencilOp(fail, zfail, zpass); this.stencilOpFront = this.stencilOpBack = key
  }
  stencilOpSeparate(face: number, fail: number, zfail: number, zpass: number) {
    const gl = this.gl, key = pack3(fail, zfail, zpass)
    const front = face === gl.FRONT || face === gl.FRONT_AND_BACK, back = face === gl.BACK || face === gl.FRONT_AND_BACK
    if ((!front || this.stencilOpFront === key) && (!back || this.stencilOpBack === key)) return
    gl.stencilOpSeparate(face, fail, zfail, zpass)
    if (front) this.stencilOpFront = key
    if (back) this.stencilOpBack = key
  }
  colorMask(r: boolean, g: boolean, b: boolean, a: boolean) {
    const bits = (r ? 1 : 0) | (g ? 2 : 0) | (b ? 4 : 0) | (a ? 8 : 0)
    if (this.colors !== bits) { this.gl.colorMask(r, g, b, a); this.colors = bits }
  }
  depthMask(on: boolean) { const bit = on ? 1 : 0; if (this.depthWrite !== bit) { this.gl.depthMask(on); this.depthWrite = bit } }
  depthFunc(func: number) { if (this.depthTest !== func) { this.gl.depthFunc(func); this.depthTest = func } }
  blendEquation(mode: number) { if (this.equation !== mode) { this.gl.blendEquation(mode); this.equation = mode } }
  blendFunc(source: number, destination: number) {
    const key = pack3(0, source, destination)
    if (this.blending !== key) { this.gl.blendFunc(source, destination); this.blending = key }
  }
}

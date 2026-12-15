import assert from 'node:assert/strict'
import test from 'node:test'
import { GlState } from '../src/games/jumping/webgl/glState.ts'

/** A WebGL context that records the state calls it receives and keeps their effect, as WebGL would. */
function fakeGl() {
  const calls = [], state = { caps: new Map() }
  const gl = {
    FRONT: 0x404, BACK: 0x405, FRONT_AND_BACK: 0x408, STENCIL_TEST: 0xb90, DEPTH_TEST: 0xb71, BLEND: 0xbe2,
    KEEP: 0x1e00, REPLACE: 0x1e01, ZERO: 0, INCR_WRAP: 0x8507, DECR_WRAP: 0x8508, EQUAL: 0x202, ALWAYS: 0x207, ONE: 1, ONE_MINUS_SRC_ALPHA: 0x303, FUNC_ADD: 0x8006, MAX: 0x8008,
    enable(cap) { calls.push(['enable', cap]); state.caps.set(cap, true) },
    disable(cap) { calls.push(['disable', cap]); state.caps.set(cap, false) },
    isEnabled(cap) { calls.push(['isEnabled', cap]); return state.caps.get(cap) ?? false },
  }
  for (const name of ['stencilMask', 'stencilFunc', 'stencilOp', 'stencilOpSeparate', 'colorMask', 'depthMask', 'depthFunc', 'blendEquation', 'blendFunc'])
    gl[name] = (...args) => { calls.push([name, ...args]); state[name] = args }
  return { gl, calls }
}

test('a state already set is not sent again, and a change is', () => {
  const { gl, calls } = fakeGl(), st = new GlState(gl)
  st.enable(gl.STENCIL_TEST); st.enable(gl.STENCIL_TEST); st.disable(gl.STENCIL_TEST)
  st.stencilMask(0xff); st.stencilMask(0xff); st.stencilMask(0)
  st.stencilFunc(gl.EQUAL, 16, 0xf0); st.stencilFunc(gl.EQUAL, 16, 0xf0); st.stencilFunc(gl.EQUAL, 32, 0xf0)
  st.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); st.stencilOp(gl.KEEP, gl.KEEP, gl.KEEP); st.stencilOp(gl.KEEP, gl.KEEP, gl.ZERO)
  st.colorMask(true, false, false, false); st.colorMask(true, false, false, false); st.colorMask(true, true, true, true)
  st.depthMask(true); st.depthMask(true); st.depthMask(false)
  st.blendEquation(gl.MAX); st.blendEquation(gl.MAX); st.blendFunc(gl.ONE, gl.ONE); st.blendFunc(gl.ONE, gl.ONE); st.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  assert.deepEqual(calls.map(c => c[0]), ['enable', 'disable', 'stencilMask', 'stencilMask', 'stencilFunc', 'stencilFunc', 'stencilOp', 'stencilOp',
    'colorMask', 'colorMask', 'depthMask', 'depthMask', 'blendEquation', 'blendFunc', 'blendFunc'])
})

test('one face of the stencil operation is tracked apart from the other', () => {
  const { gl, calls } = fakeGl(), st = new GlState(gl)
  st.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); st.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP)
  // Both faces as they are: nothing to send.
  st.stencilOpSeparate(gl.FRONT, gl.KEEP, gl.KEEP, gl.INCR_WRAP); st.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.DECR_WRAP)
  // The front differs from the back, so setting both to the front's must be sent.
  st.stencilOp(gl.KEEP, gl.KEEP, gl.INCR_WRAP)
  st.stencilOpSeparate(gl.FRONT_AND_BACK, gl.KEEP, gl.KEEP, gl.INCR_WRAP)
  st.stencilOpSeparate(gl.BACK, gl.KEEP, gl.KEEP, gl.INCR_WRAP)
  assert.deepEqual(calls.map(c => c.slice(0, 2)), [['stencilOpSeparate', gl.FRONT], ['stencilOpSeparate', gl.BACK], ['stencilOp', gl.KEEP]])
})

test('forgetting sends the next call of every kind, as after another renderer drew', () => {
  const { gl, calls } = fakeGl(), st = new GlState(gl)
  st.enable(gl.BLEND); st.depthFunc(gl.EQUAL); st.colorMask(true, true, true, true)
  // Something else changes the context directly.
  gl.disable(gl.BLEND)
  st.forget(); calls.length = 0
  st.enable(gl.BLEND); st.depthFunc(gl.EQUAL); st.colorMask(true, true, true, true)
  assert.deepEqual(calls.map(c => c[0]), ['enable', 'depthFunc', 'colorMask'])
  // A capability not set since is read from WebGL.
  assert.equal(st.isEnabled(gl.DEPTH_TEST), false)
  assert.equal(st.isEnabled(gl.BLEND), true)
  assert.deepEqual(calls.map(c => c[0]).slice(-1), ['isEnabled'])
})

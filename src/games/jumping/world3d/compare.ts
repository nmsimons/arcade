/**
 * Which renderer draws, and the live comparison for the 3D renderer (docs/jumping-3d-renderer.md, section 9).
 *
 * The 3D renderer draws unless another renderer is asked for by name: `?renderer=webgl` (today's), `canvas` or
 * `webgl-software` in the address, or the same in localStorage `jumping:renderer` (worldRenderer.ts reads both).
 * No address parameter is needed for it (the owner: "stop requiring a url parameter for 3d rendering. The work is
 * safe in a branch").
 *
 * `?renderer=3d` in a development build adds the comparison: `V` switches between the 3D renderer and today's on the
 * same simulation, `P` holds the frame and `H` hides the controls (UntitledJumpingGame.tsx), and the library opens
 * every course in a separate preview save, so the owner's own progress is untouched. Production bundles built for
 * measurement (scripts/profile-jumping-level.mjs sets `VITE_LAB_3D`) carry the comparison too.
 */
const asked = (() => {
  if (typeof window === 'undefined') return undefined
  try { return new URLSearchParams(window.location.search).get('renderer') ?? window.localStorage.getItem('jumping:renderer') } catch { return null }
})()

/** Whether this page has the 3D renderer: always, unless another renderer was asked for by name. */
export const world3dOn = asked === null || asked === '3d'
/** Whether the comparison is on for this page. */
export const compare3d = typeof window !== 'undefined' && (import.meta.env.DEV || import.meta.env.VITE_LAB_3D === '1')
  && new URLSearchParams(window.location.search).get('renderer') === '3d'
/** The save the comparison plays in, apart from the owner's own. */
export const PREVIEW_SAVE = 'lab-3d-preview'

let showing = world3dOn
/** Whether the 3D renderer draws the next frame (today's renderer otherwise). */
export const showing3d = () => showing
/** Switch between the 3D renderer and today's; returns whether 3D now draws. */
export function switch3d() {
  if (compare3d) showing = !showing
  return showing
}

/**
 * On trial, for the owner to decide in play (docs/jumping-3d-renderer.md section 6.2): whether loose things shadow
 * each other as well as the ground. `K` in the comparison bar switches it; a development key, not a setting, which
 * goes once he has decided.
 */
let castOnThings = true
export const castsOnThings = () => castOnThings
export function switchCastOnThings() { castOnThings = !castOnThings; return castOnThings }

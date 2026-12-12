/**
 * The live comparison for the 3D renderer (docs/jumping-3d-renderer.md, section 9): `?renderer=3d` in a development
 * build turns it on. The running game then draws through the 3D renderer or today's, and `V` switches between them
 * on the same simulation; `P` holds the frame and `H` hides the controls (UntitledJumpingGame.tsx). The library opens
 * every course in a separate preview save, so the owner's own progress is untouched. Production bundles built for
 * measurement (scripts/profile-jumping-level.mjs sets `VITE_LAB_3D`) carry the switch too; the game's own builds do not.
 */
const requested = typeof window !== 'undefined' && (import.meta.env.DEV || import.meta.env.VITE_LAB_3D === '1')
  && new URLSearchParams(window.location.search).get('renderer') === '3d'

/** Whether the comparison is on for this page. */
export const compare3d = !!requested
/** The save the comparison plays in, apart from the owner's own. */
export const PREVIEW_SAVE = 'lab-3d-preview'

let showing = compare3d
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

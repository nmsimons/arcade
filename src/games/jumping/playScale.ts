// The scale the game draws a level at, for the level studio to letter its screens as the game does (dotText.ts
// `withDotReferenceScale`): a placard's cabinet, sized from its dots, then matches the game's.
import { playCameraZoom } from './camera.ts'
import type { JumpLevel } from './level.ts'
import { artPixelRatio, forcedPixelRatio, parseArtPixelSize, type ArtPixelSize } from './lightingBudget.ts'

/** The art pixel size the game uses on this device (UntitledJumpingGame.tsx), from the developer panel's choice. */
export function storedArtPixelSize(): ArtPixelSize {
  try { return parseArtPixelSize(localStorage.getItem('jumping:art-pixel-size')) } catch { return parseArtPixelSize(null) }
}

/**
 * The game's canvas pixels per world unit for `level` played in a `width` by `height` window: the play camera's zoom
 * times the WebGL frame's backing scale at the art pixel size (the game's own sizing, before Performance mode).
 */
export function playWorldScale(level: Pick<JumpLevel, 'width'>, width: number, height: number, dpr = 1, size: ArtPixelSize = storedArtPixelSize()) {
  return playCameraZoom(width, height, level) * forcedPixelRatio(artPixelRatio(width, height, dpr), dpr, size)
}

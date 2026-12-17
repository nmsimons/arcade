import type { FlightScene } from './scene.ts'

// Only the live GL command stream hands off 3D geometry to the mesh pass.
// Offscreen caches, test recorders and other games stay separate.
export const scenes = new WeakMap<CanvasRenderingContext2D,FlightScene>()

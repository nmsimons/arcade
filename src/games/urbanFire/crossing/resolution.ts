import { worldSize } from '../../artPixels.ts'

export const resolutionKey = 'urban-fire:crossing:resolution'
export type Resolution = 'Auto' | 'Performance' | 'Full'

export function renderSize(width: number, height: number, reduced: boolean, dpr: number) {
  return { ...worldSize(width, height, dpr, reduced), shadow: reduced ? 1024 : 2048 }
}

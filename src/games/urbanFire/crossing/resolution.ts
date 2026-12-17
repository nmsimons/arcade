export const resolutionKey = 'urban-fire:crossing:resolution'
export type Resolution = 'Auto' | 'Performance' | 'Full'

export function renderSize(width: number, height: number, reduced: boolean) {
  // Keep camera and HUD in CSS pixels, independently cap the two GPU passes.
  const budget = reduced ? 921600 : 2100000
  const scale = Math.min(reduced ? 2 / 3 : 1, Math.sqrt(budget / Math.max(1, width * height)))
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    shadow: reduced ? 1024 : 2048,
  }
}

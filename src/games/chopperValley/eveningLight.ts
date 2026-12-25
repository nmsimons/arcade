import { sunlight } from './daylight.ts'

const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v))
  return t * t * (3 - 2 * t)
}

// The moon stands still. Its shadows are a third as long as the object.
export const moonlight = { x: -.27, y: -.19 }
// The sun sets due along this line, so its shadows only ever lengthen.
const west = { x: -.969, y: .248 }
const longest = 3
export const sunsetEnds = .59

// Shadows and shading part company in the evening. Shadow length follows
// the sun down to the horizon, then the maps move over to the moon while
// neither casts one. Shading turns through the same dusk without a jump.
export function eveningLight(dusk: number) {
  const evening = 4 * dusk * (1 - dusk)
  const shade = {
    x: sunlight.x * (1 - dusk) + moonlight.x * dusk - .86 * evening,
    y: sunlight.y * (1 - dusk) + moonlight.y * dusk + .22 * evening,
  }
  if (dusk >= sunsetEnds) return { ...moonlight, shade, strength: ease((dusk - .62) / .2) }
  const length = Math.min(longest, 6 * dusk)
  return {
    x: sunlight.x * (1 - dusk) + west.x * length,
    y: sunlight.y * (1 - dusk) + west.y * length,
    shade,
    strength: 1 - ease((dusk - .43) / .15),
  }
}

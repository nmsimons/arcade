// Sides use the walker's own frame, as do the hands and boots.
export type Injury = { kind: 'leg' | 'arm'; side: -1 | 1 } | { kind: 'head' }

export function injuryLabel(injury: Injury) {
  if (injury.kind === 'head') return 'Head injury'
  return (injury.side < 0 ? 'Left' : 'Right') + ' ' + injury.kind + ' injury'
}

// Keep route planning and foot placement on the same actual velocity.
export function paceLimit(injury?: Injury) {
  if (!injury) return Infinity
  if (injury.kind === 'head') return 1.05
  return injury.kind === 'leg' ? 2.15 : 2.45
}

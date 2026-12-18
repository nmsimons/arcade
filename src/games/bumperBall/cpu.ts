import type { Opponent } from './ai'

// Each driver keeps the tactics of the corresponding AI. Warm paint ties the
// four different liveries to the red end of the pitch.
export const CPU_ROSTER = {
  Classic: {
    name: 'Pip', animal: 'beagle', car: 'Soda Pop',
    strategy: 'Waits for an opening, then takes off.',
    color: '#f1423e', trim: '#fff1c4', shade: '#9b2330',
  },
  Striker: {
    name: 'Kit', animal: 'fox', car: 'Hotwire',
    strategy: 'Races you to every loose ball.',
    color: '#ff631f', trim: '#ffeb51', shade: '#ba2321',
  },
  Keeper: {
    name: 'Gus', animal: 'bear', car: 'Lockbox',
    strategy: 'Hangs back to block your shots.',
    color: '#cf2048', trim: '#92ffdb', shade: '#781f39',
  },
  Banker: {
    name: 'Dot', animal: 'raccoon', car: 'Ricochet',
    strategy: 'Banks shots off the rails to get past you.',
    color: '#ff4383', trim: '#e5c8ff', shade: '#9a1358',
  },
} as const satisfies Record<Opponent, {
  name: string; animal: string; car: string; strategy: string
  color: string; trim: string; shade: string
}>

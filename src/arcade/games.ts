// Keep entry-point branding independent of the lazily loaded game engines.
import { LAB_NAME, LAB_PATH } from '../branding/lab'
export const ARCADE_GAMES = [
  { id: 'jumping', path: LAB_PATH, label: LAB_NAME, theme: 'jumping', detail: 'Jump, swing, and think your way to freedom.' },
  { id: 'hardVacuum', path: '/hard-vacuum', label: 'Hard Vacuum', theme: 'vacuum', detail: 'Space salvage & survival' },
  { id: 'kickball', path: '/bumper-ball', label: 'Bumper Ball', theme: 'bumper', detail: 'Bumper car soccer' },
  { id: 'urbanFire', path: '/urban-fire', label: 'Urban Fire', theme: 'urban', detail: 'Armored street combat' },
] as const
export type GameTheme = typeof ARCADE_GAMES[number]['theme']
export const gameForPath = (path: string) => {
  const normalized = path.replace(/^\/games\//, '/')
  return ARCADE_GAMES.find(game => normalized === game.path || normalized.startsWith(`${game.path}/`))
}
/** The music studio (src/musicApp), an arcade tool rather than a game: offered from the menu in development builds. */
export const MUSIC_APP_PATH = '/music'

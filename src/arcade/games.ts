// Keep entry-point branding independent of the lazily loaded game engines.
import { HARD_VACUUM_NAME, LAB_NAME } from '../branding/names'
import { LAB_PATH } from '../branding/lab'
export const HOME_GAMES = [
  { id: 'jumping', path: LAB_PATH, label: LAB_NAME, theme: 'jumping', detail: 'Jump, swing, and think your way to freedom.' },
  { id: 'hardVacuum', path: '/hard-vacuum', label: HARD_VACUUM_NAME, theme: 'vacuum', detail: 'Space salvage & survival' },
  { id: 'kickball', path: '/bumper-ball', label: 'Bumper Ball', theme: 'bumper', detail: 'Bumper car soccer' },
  { id: 'urbanFire', path: '/urban-fire', label: 'Urban Fire', theme: 'urban', detail: 'Armored street combat' },
  { id: 'chopperValley', path: '/chopper-valley', label: 'Chopper Valley', theme: 'valley', detail: 'Helicopter rescues', status: 'Work in progress' },
] as const

// Unlisted games can still use the branded loading screen on a direct visit.
export const ARCADE_GAMES = [
  ...HOME_GAMES,
  { id: 'dishJam', path: '/dish-jam', label: 'Dish Jam', theme: 'dish', detail: 'Dishwasher puzzles' },
] as const
export type GameTheme = typeof ARCADE_GAMES[number]['theme']
export const gameForPath = (path: string) => {
  const normalized = path.replace(/^\/games\//, '/')
  return ARCADE_GAMES.find(game => normalized === game.path || normalized.startsWith(`${game.path}/`))
}
/** The music studio (src/musicApp), an arcade tool rather than a game: offered from the menu in development builds. */
export const MUSIC_APP_PATH = '/music'

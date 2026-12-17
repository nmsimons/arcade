import { ARCADE_GAMES, type GameTheme } from './games'

/** The homepage cover is already cached on launch. Keep it under the full
 * illustration while that loads, including on a slow or interrupted connection. */
export function GameCover({ theme, menu = false }: { theme: GameTheme; menu?: boolean }) {
  const game = ARCADE_GAMES.find(entry => entry.theme === theme)!
  const src = `${import.meta.env.BASE_URL}covers${game.path}`
  return <div className={`game-cover game-cover-${theme}`} aria-hidden="true">
    <img className="arcade-route-art" src={`${src}.webp`} alt="" onError={event => { event.currentTarget.hidden = true }} />
    {menu && theme !== 'jumping' && <img src={`${src}-wide.webp`} alt="" onError={event => { event.currentTarget.hidden = true }} />}
  </div>
}

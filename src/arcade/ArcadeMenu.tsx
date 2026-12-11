import { KeyboardDialog } from '../games/hardVacuum/KeyboardDialog'
import { useControlHints } from '../games/hardVacuum/controlHints'
import { ARCADE_GAMES, MUSIC_APP_PATH } from './games'
import { GameArt } from './GameArt'
import { AccountSurface } from '../accounts/AccountSurface'
import { getPlatform } from '../platform/runtime'
import { LabLogo } from '../branding/LabLogo'

export function ArcadeMenu({ selectedIndex, onSelection, onPlay }: {
  selectedIndex: number; onSelection: (index: number) => void; onPlay: (path: string) => void
}) {
  const { connected, hint } = useControlHints()
  const platform = getPlatform()
  return <KeyboardDialog label="Arcade" focusKey="arcade" globalMenu onClose={() => {}} className="arcade-overlay">
    <div className="arcade-menu">
      <header className="arcade-heading">
        <div className="arcade-brand">
          <p className="arcade-brand-name">Dream Large</p>
          <h1><img className="arcade-logo" src={`${import.meta.env.BASE_URL}arcade-logo.svg`} width="264" height="64" alt="Dream Large Arcade" /></h1>
          <p className="arcade-slogan">Bring your controller!</p>
        </div>
        <AccountSurface compact={false} />
      </header>
      <div className="arcade-games" data-menu-grid>
        {ARCADE_GAMES.map((game, index) => <button key={game.id}
          data-menu-id={game.id} data-initial-focus={selectedIndex === index || undefined}
          aria-label={game.label} aria-describedby={`${game.id}-description`}
          onFocus={() => onSelection(index)} onClick={() => onPlay(game.path)}
          className={`arcade-choice arcade-choice-${game.theme}`}>
          <span className="arcade-card-heading"><span className="arcade-genre">{game.genre}</span><span className="arcade-title">{game.id === 'jumping' ? <LabLogo decorative /> : game.label}</span></span>
          <GameArt theme={game.theme} />
          <span className="arcade-card-footer"><span id={`${game.id}-description`}>{game.detail}</span><span className="arcade-play" aria-hidden="true">Play <span>→</span></span></span>
        </button>)}
      </div>
      <div className="menu-help arcade-help">{connected
        ? <p>Stick / D-pad <span>Choose</span> · {hint('confirm', '')} <span>Play</span></p>
        : <p>Arrow keys / Tab <span>Choose</span> · Enter <span>Play</span></p>}</div>
      <footer className="arcade-footer">
        <p>{platform.kind === 'desktop' ? 'Play locally. Your progress is saved on this device.' : 'Free browser games. Play locally, with optional cloud saves.'}</p>
        {platform.kind === 'desktop' && <div className="account-actions">
          <button onClick={() => void platform.toggleFullscreen()}>Toggle fullscreen</button>
          <button onClick={() => void platform.quit?.()}>Quit arcade</button>
        </div>}
        <div className="arcade-also">
          <img className="arcade-also-logo" src={`${import.meta.env.BASE_URL}piggy-banks-logo.svg`} width="52" height="52" alt="" />
          <p>I also make <a data-menu-link href="https://piggybanksonline.com" target="_blank" rel="noopener noreferrer">Piggy Banks Online</a>, a simple budgeting app built around virtual piggy banks.</p>
        </div>
        <nav aria-label="Arcade links">
          {/* Development-only: the music studio saves songs through the dev server. */}
          {import.meta.env.DEV && <a data-menu-link href={MUSIC_APP_PATH}
            onClick={event => { event.preventDefault(); onPlay(MUSIC_APP_PATH) }}>Music studio</a>}
          {platform.kind === 'web' && <a data-menu-link href={`${import.meta.env.BASE_URL}downloads/`}>Downloads</a>}
          <a data-menu-link href={`${import.meta.env.BASE_URL}privacy.html`}>Privacy policy</a>
          <a data-menu-link href={`${import.meta.env.BASE_URL}terms.html`}>Terms of service</a>
        </nav>
      </footer>
    </div>
  </KeyboardDialog>
}

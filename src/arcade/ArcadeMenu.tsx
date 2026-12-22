import { ArrowUpRight, Gamepad2, Play, Star } from 'lucide-react'
import { KeyboardDialog } from '../games/hardVacuum/KeyboardDialog'
import { useControlHints } from '../games/hardVacuum/controlHints'
import { HOME_GAMES, MUSIC_APP_PATH } from './games'
import { AccountSurface } from '../accounts/AccountSurface'
import { getPlatform } from '../platform/runtime'
import { LabLogo } from '../branding/LabLogo'

const base = import.meta.env.BASE_URL
const siteVersion = document.querySelector<HTMLMetaElement>('meta[name="site-version"]')?.content

function PiggyBanks() {
  return <aside className="arcade-promo" aria-labelledby="piggy-banks-heading">
    <img src={`${base}piggy-banks-logo.svg`} width="84" height="84" alt="" />
    <div>
      <h2 id="piggy-banks-heading">We also make <strong>Piggy Banks</strong></h2>
      <p id="piggy-banks-description">Our budgeting app helps you split each paycheck between bills, savings, and everyday spending.</p>
    </div>
    <a data-menu-link href="https://piggybanksonline.com" target="_blank" rel="noopener noreferrer"
      aria-describedby="piggy-banks-description">
      Visit piggybanksonline.com <ArrowUpRight size={18} strokeWidth={2.5} aria-hidden="true" />
    </a>
  </aside>
}

export function ArcadeMenu({ selectedIndex, onSelection, onPlay }: {
  selectedIndex: number; onSelection: (index: number) => void; onPlay: (path: string) => void
}) {
  const { connected, hint } = useControlHints()
  const platform = getPlatform()
  const [featured, ...games] = HOME_GAMES
  const gameButton = (game: typeof HOME_GAMES[number], index: number) => (
    <button key={game.id} data-menu-id={game.id} data-initial-focus={selectedIndex === index || undefined}
      aria-label={game.label} aria-describedby={`${game.id}-description` + ('status' in game ? ` ${game.id}-status` : '')}
      onFocus={() => onSelection(index)} onClick={() => onPlay(game.path)}
      onPointerMove={event => {
        // Only movement, not entering a tile as the menu scrolls, takes focus.
        if (event.pointerType !== 'mouse' || event.buttons || document.activeElement === event.currentTarget) return
        const menu = event.currentTarget.closest<HTMLElement>('.arcade-home')
        if (menu) menu.dataset.inputMethod = 'pointer'
        event.currentTarget.focus({ preventScroll: true })
      }}
      className={`arcade-choice arcade-choice-${game.theme}`}>
      <span className="arcade-art">
        <img className={`game-art game-art-${game.theme}`} alt="" aria-hidden="true"
          src={`${base}covers${game.path}.webp`} fetchPriority={index === 0 ? 'high' : 'auto'}
          onError={event => { event.currentTarget.hidden = true }} />
        {'status' in game && <span className="arcade-status" id={`${game.id}-status`}>{game.status}</span>}
      </span>
      <span className="arcade-copy">
        {game.id === 'jumping' && <span className="arcade-featured"><Star size={17} fill="currentColor" /> Featured game</span>}
        <span className="arcade-title">{game.id === 'jumping' ? <LabLogo decorative /> : game.label}</span>
        <span className="arcade-detail" id={`${game.id}-description`}>{game.detail}</span>
        <span className="arcade-play" aria-hidden="true"><Play size={18} fill="currentColor" />{game.id === 'jumping' && 'Play now'}</span>
      </span>
    </button>
  )
  return <KeyboardDialog label="Arcade" focusKey="arcade" globalMenu onClose={() => {}} className="arcade-overlay arcade-home">
    <div className="arcade-menu">
      <header className="arcade-heading">
        <h1><img className="arcade-logo" src={`${base}bring-a-controller.svg`} width="537" height="112" alt="Bring a Controller" /></h1>
        {platform.kind === 'web' && <AccountSurface compact={false} />}
      </header>
      <main className="arcade-games">
        {gameButton(featured, 0)}
        <div className="arcade-subheading">
          <h2>More games</h2>
          <div className="menu-help arcade-help">
            <strong role="status"><Gamepad2 size={20} aria-hidden="true" />
              {connected ? 'Controller connected' : 'Best with a controller'}
            </strong>
            {!connected && <div className="arcade-keyboard-note">Keyboard supported</div>}
            <div className="arcade-bindings">{connected
              ? <><kbd>Stick / D-pad</kbd> Choose <kbd>{hint('confirm', '')}</kbd> Play</>
              : <><kbd aria-label="Arrow keys">← ↑ ↓ →</kbd> Choose <kbd>Enter</kbd> Play</>}
            </div>
          </div>
        </div>
        <div className="arcade-shelf" data-menu-grid="rows">{games.map((game, index) => gameButton(game, index + 1))}</div>
      </main>
      <PiggyBanks />
      <footer className="arcade-footer">
        {platform.kind === 'desktop' && <p>Progress is saved on this device.</p>}
        {platform.kind === 'desktop' && <div className="account-actions">
          <button onClick={() => void platform.toggleFullscreen()}>Toggle fullscreen</button>
          <button onClick={() => void platform.quit?.()}>Quit arcade</button>
        </div>}
        <nav aria-label="Arcade links">
          {import.meta.env.DEV && <a data-menu-link href={MUSIC_APP_PATH}
            onClick={event => { event.preventDefault(); onPlay(MUSIC_APP_PATH) }}>Music studio</a>}
          {platform.kind === 'web' && <a data-menu-link href={`${base}downloads/`}>Downloads</a>}
          <a data-menu-link href={`${base}privacy.html`}>Privacy policy</a>
          <a data-menu-link href={`${base}terms.html`}>Terms of service</a>
        </nav>
        {platform.kind === 'web' && siteVersion && <span className="arcade-version">v{siteVersion}</span>}
      </footer>
    </div>
  </KeyboardDialog>
}

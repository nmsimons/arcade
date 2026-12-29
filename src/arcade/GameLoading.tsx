import { useLocation } from 'react-router-dom'
import { KeyboardDialog } from '../games/hardVacuum/KeyboardDialog'
import { useControlHints } from '../games/hardVacuum/controlHints'
import { LabLogo } from '../branding/LabLogo'
import { GameCover } from './GameCover'
import { gameForPath } from './games'
import { getPlatform } from '../platform/runtime'

type Props = {
  onExit: () => void
  failed?: boolean
  // Once the facility mounts, its own input loop owns the dialog.
  facility?: { connected: boolean; checkingCloud: boolean; openLibrary?: () => void }
}

export function GameLoading({ onExit, failed, facility }: Props) {
  const { hint } = useControlHints()
  const { pathname } = useLocation()
  const standalone = getPlatform().standalone
  const exitLabel = pathname === '/chopper-valley' ? 'Quit game' : 'Main menu'
  const game = gameForPath(pathname)
  const back = facility ? (facility.connected ? 'B / ○' : 'Esc') : hint('back', 'Esc')
  const label = failed ? 'Game unavailable' : facility ? 'Opening the facility' : 'Loading game'
  return <KeyboardDialog label={label} focusKey={failed ? 'load-failed' : 'loading'} globalMenu={!facility}
    onClose={onExit} className={`game-entry entry-${game?.theme ?? 'default'} arcade-route-overlay`}>
    {game && <GameCover theme={game.theme} />}
    <div className="entry-content arcade-route-panel">
      <div className="entry-title">{game?.theme === 'jumping' ? <><LabLogo decorative /><span className="sr-only">{game.label}</span></> : game?.label ?? 'Bring a Controller'}</div>
      {failed ? <>
        <p role="alert">This game could not be loaded.</p>
        <p>{standalone ? 'Reload to try again.' : 'Check your connection, then reload to try again.'}</p>
      </> : <p role="status">{facility?.checkingCloud ? 'Checking your cloud saves…' : 'Loading game…'}</p>}
      <div className="arcade-route-actions">
        {failed && <button className="arcade-route-primary" onClick={() => window.location.reload()}>Reload game</button>}
        <button aria-label={standalone ? exitLabel : 'Back to game selector'} onClick={onExit}>
          <span className="arcade-route-hint">{back} <span>{standalone ? exitLabel : 'Back'}</span></span>{!standalone && ' to game selector'}
        </button>
        {facility?.openLibrary && <button onClick={facility.openLibrary}>Level library</button>}
      </div>
    </div>
  </KeyboardDialog>
}

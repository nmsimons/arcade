import { lazy, useEffect, useState, type ComponentProps } from 'react'
import { preloadModule } from 'react-dom'
import { ArrowLeft, ArrowRight, Gamepad2, GraduationCap, Helicopter, LockKeyhole, Play, Sunrise } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { useControlHints } from '../hardVacuum/controlHints'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { seasonLength } from './summerCalendar'
import { savedGame } from './savedDay'
import { fieldName, valleyName } from './placeNames'
import { Controls } from './Controls'
import { DialogPad } from './DialogPad'
import { cycleFocus, openPanel } from './menuNavigation'
import { developerKey } from './buttons'
import { DevelopmentPanel } from './DevelopmentPanel'
import { lessons, readLogbook, qualified } from './trainingProgress'
import './menus.css'

const TitleNewGame = lazy(() => import('./NewGame'))

// Keep keyboard detection for this visit to the arcade, including a trip
// back from a flight. A keyboard paired yesterday may no longer be there.
let keyboardSeen = false
function usePlayLock() {
  const { connected } = useControlHints()
  // A stylus or secondary mouse on a touch-first device can't fly the
  // helicopter. Keep a laptop's primary trackpad or mouse working normally.
  const [touchOnly, setTouchOnly] = useState(() => !keyboardSeen && (
    matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)
  ))
  useEffect(() => {
    if (!touchOnly) return
    function unlock(event: KeyboardEvent) {
      if (!event.isTrusted || event.isComposing || event.repeat || !event.code ||
          event.code === 'Unidentified' || event.metaKey || event.ctrlKey || event.altKey) return
      keyboardSeen = true
      setTouchOnly(false)
      if (!connected) {
        event.preventDefault()
        event.stopPropagation()
      }
    }
    window.addEventListener('keydown', unlock, true)
    return () => window.removeEventListener('keydown', unlock, true)
  }, [touchOnly, connected])
  // The arcade menu reader already ignores held buttons on connection.
  return touchOnly && !connected
}

function PlayLink({ locked, to, ...props }: ComponentProps<typeof Link> & { locked: boolean }) {
  // Omit the URL entirely so a long press can't open a disabled flight.
  return locked ? <a {...props} role="link" aria-disabled="true" aria-describedby="valley-device" /> :
    <Link {...props} data-menu-link to={to} />
}

export function MainMenu({ onExit }: { onExit: () => void }) {
  const [screen, show] = useState<'Chopper Valley' | 'Controls' | 'Developer panel' | 'New game'>('Chopper Valley')
  const [game] = useState(savedGame)
  const [book] = useState(readLogbook)
  const { state } = useLocation()
  const locked = usePlayLock()
  useEffect(() => {
    if (locked || !import.meta.env.PROD) return
    // Let the title paint first. Preloading downloads the map code without
    // generating terrain, loading the story or starting a working day.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        for (const module of document.querySelectorAll<HTMLMetaElement>('meta[name="chopper-valley-module"]')) {
          preloadModule(import.meta.env.BASE_URL + module.content)
        }
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [locked])
  const Arrow = locked ? LockKeyhole : ArrowRight
  const home = screen === 'Chopper Valley'
  const back = () => show('Chopper Valley')
  const passed = qualified(book)
  const lesson = lessons.find(l => l.id === book.current)!
  const returning = book.completed.length > 0 || book.current !== 'start'
  useEffect(() => {
    if (!import.meta.env.DEV) return
    function down(event: KeyboardEvent) {
      if (!developerKey(event)) return
      event.preventDefault()
      show(current => current === 'Chopper Valley' ? 'Developer panel' :
        current === 'Developer panel' ? 'Chopper Valley' : current)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
  return (
    <div className="valley-home">
      {/* Drop the selection of Controls when the play links become available. */}
      <KeyboardDialog key={locked ? 'locked' : 'ready'} className={home ? 'valley-title' : 'menu-overlay valley-menu'}
        label={screen} globalMenu focusKey={screen} confirmation={screen === 'New game'} onClose={home ? onExit : back}>
        {home ? (
          <main data-menu-grid="rows">
            <h1>Chopper <span>Valley</span></h1>
            {locked && <p id="valley-device" role="status">Press a key or a controller button to play.</p>}
            <nav aria-label="Play Chopper Valley">
              <PlayLink locked={locked} to="/chopper-valley/blackwood" className="valley-play"
                aria-labelledby="valley-play" aria-describedby="valley-day" data-initial-focus={!state?.from || undefined}>
                <Play size={23} fill="currentColor" />
                <span><strong id="valley-play">{game?.ended ? 'Summer report' : game ? 'Continue day ' + game.number : 'Start day 1'}</strong>
                  <span id="valley-day">{valleyName}{(!game || game.season) && (game && game.number > seasonLength ? ' · Winter' : ' · ' + seasonLength + ' days')}</span></span>
                <Arrow />
              </PlayLink>
              <PlayLink locked={locked} to="/chopper-valley/training" aria-labelledby="valley-school" aria-describedby="valley-lesson"
                data-initial-focus={state?.from === 'training' || undefined}>
                <GraduationCap size={25} />
                <span><strong id="valley-school">{returning && !passed ? 'Continue training' : 'Training'}</strong>
                  <span id="valley-lesson">{passed ? 'Qualified · Free practice' :
                    returning ? fieldName + ' · ' + lesson.name : 'New pilot? Start here'}</span></span>
                <Arrow />
              </PlayLink>
              <div className="valley-shortcuts">
                <PlayLink locked={locked} to="/chopper-valley/blackwood?chart"
                  data-initial-focus={state?.from === 'flight' || undefined}>
                  {locked ? <LockKeyhole size={18} /> : <Helicopter size={19} />} Free flight
                </PlayLink>
                <button data-slot="controls" onClick={() => show('Controls')}><Gamepad2 size={19} /> Controls</button>
              </div>
            </nav>
            <footer>
              <button data-slot="exit" onClick={onExit}><ArrowLeft size={16} /> Back to arcade</button>
              {game && <button data-slot="new-game" disabled={locked} onClick={() => show('New game')}><Sunrise size={16} /> New game</button>}
            </footer>
            <DialogPad bumpers={['Mode', (step, root) => cycleFocus(root, 'nav a', step)]}
              x={['Controls', openPanel('[data-slot="controls"]')]} back="Arcade" />
          </main>
        ) : screen === 'New game' && game ? (
          <TitleNewGame game={game} locked={locked} cancel={back} />
        ) : screen === 'Controls' ? <Controls back={back} /> :
          import.meta.env.DEV && <DevelopmentPanel close={back} />}
      </KeyboardDialog>
    </div>
  )
}

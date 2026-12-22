import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Gamepad2, GraduationCap, Helicopter, Play, Sunrise } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { savedGame } from './autosave'
import { NewGame } from './NewGame'
import { valleyName } from './blackwood'
import { Controls } from './Controls'
import { developerKey } from './buttons'
import { DevelopmentPanel } from './DevelopmentPanel'
import { lessons, logbook, qualified } from './training'
import './menus.css'

export function MainMenu({ onExit }: { onExit: () => void }) {
  const [screen, show] = useState<'Chopper Valley' | 'Controls' | 'Developer panel' | 'New game'>('Chopper Valley')
  const [game] = useState(savedGame)
  const navigate = useNavigate()
  const [book] = useState(logbook)
  const { state } = useLocation()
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
      <KeyboardDialog className={home ? 'valley-title' : 'menu-overlay valley-menu'}
        label={screen} globalMenu focusKey={screen} confirmation={screen === 'New game'} onClose={home ? onExit : back}>
        {home ? (
          <main data-menu-grid="rows">
            <h1>Chopper <span>Valley</span></h1>
            <nav aria-label="Play Chopper Valley">
              <Link data-menu-link to="/chopper-valley/blackwood" className="valley-play"
                aria-labelledby="valley-play" aria-describedby="valley-day" data-initial-focus={!state?.from || undefined}>
                <Play size={23} fill="currentColor" />
                <span><strong id="valley-play">{game ? 'Continue day ' + game.number : 'Start day 1'}</strong>
                  <span id="valley-day">{valleyName}</span></span>
                <ArrowRight />
              </Link>
              <Link data-menu-link to="/chopper-valley/training" aria-labelledby="valley-school" aria-describedby="valley-lesson"
                data-initial-focus={state?.from === 'training' || undefined}>
                <GraduationCap size={25} />
                <span><strong id="valley-school">{returning && !passed ? 'Continue training' : 'Training'}</strong>
                  <span id="valley-lesson">{passed ? 'Qualified · Free practice' :
                    returning ? 'Kestrel Field · ' + lesson.name : 'Kestrel Field'}</span></span>
                <ArrowRight />
              </Link>
              <div className="valley-shortcuts">
                <Link data-menu-link to="/chopper-valley/blackwood?chart"
                  data-initial-focus={state?.from === 'flight' || undefined}>
                  <Helicopter size={19} /> Free flight
                </Link>
                <button data-slot="controls" onClick={() => show('Controls')}><Gamepad2 size={19} /> Controls</button>
              </div>
            </nav>
            <footer>
              <button data-slot="exit" onClick={onExit}><ArrowLeft size={16} /> Back to arcade</button>
              {game && <button data-slot="new-game" onClick={() => show('New game')}><Sunrise size={16} /> New game</button>}
            </footer>
          </main>
        ) : screen === 'New game' && game ? (
          <NewGame day={game.number} cancel={back} start={() => {
            const error = game.newGame()
            if (!error) navigate('/chopper-valley/blackwood')
            return error
          }} />
        ) : screen === 'Controls' ? <Controls back={back} /> :
          import.meta.env.DEV && <DevelopmentPanel close={back} />}
      </KeyboardDialog>
    </div>
  )
}

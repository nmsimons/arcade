import { useState } from 'react'
import { ChevronLeft, Sunrise } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { replaceSavedDay } from './autosave'
import type { SavedGame } from './savedDay'
import { seasonLength } from './summerCalendar'
import { valleyName } from './placeNames'
import { DialogPad } from './DialogPad'

// Only the confirmation screen needs to be able to build a fresh working day.
export default function TitleNewGame({ game, locked, cancel }: {
  game: SavedGame
  locked: boolean
  cancel: () => void
}) {
  const navigate = useNavigate()
  return <NewGame day={game.number} cancel={cancel} start={() => {
    if (locked) return 'Press a key or a controller button to play.'
    const error = replaceSavedDay(game)
    if (!error) navigate('/chopper-valley/blackwood')
    return error
  }} />
}

export function NewGame({ day, cancel, start }: {
  day: number
  cancel: () => void
  start: () => string | undefined
}) {
  const [error, setError] = useState<string>()
  return (
    <section className="menu-surface valley-new-game">
      <div className="valley-menu-heading">
        <div>
          <div className="valley-menu-context">{valleyName} · Day {day}</div>
          <h2>Start over?</h2>
        </div>
      </div>
      <p>This permanently erases your Blackwood progress and starts a new {seasonLength}-day summer. You’ll keep your flight school logbook and settings.</p>
      {error && <p role="alert">{error}</p>}
      <div className="valley-menu-list">
        {/* Both launch buttons sit low on the screen. A second tap there must be safe. */}
        <button data-slot="confirm" onClick={() => setError(start())}><Sunrise /> Start day 1</button>
        <button data-slot="cancel" data-initial-focus onClick={cancel}><ChevronLeft /> Cancel</button>
      </div>
      <DialogPad back="Cancel" />
    </section>
  )
}

import { LockKeyhole, Trophy } from 'lucide-react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { CarPreview } from './CarPreview'
import { Portrait } from './CpuRival'
import { CPU_ROSTER } from './cpu'
import type { PlayerCar } from './cars'
import { bracket, enterTournament, MATCH_NAMES, nextRival, tournamentStage } from './tournament'
import type { Draw, Driver, Tournament } from './tournament'

const feeders = [
  [], [], ['Winner of 1', 'Winner of 2'], ['Loser of 1', 'Loser of 2'],
  ['Winner of 4', 'Loser of 3'], ['Upper winner', 'Lower winner'],
]
const name = (driver: Driver) => driver === 'You' ? driver : CPU_ROSTER[driver].name

export function TournamentBoard({ run, draw, car, onStart, onGarage, onMenu, onWithdraw }: {
  run: Tournament | null
  draw: Draw
  car: PlayerCar
  onStart: (run: Tournament) => void
  onGarage: () => void
  onMenu: () => void
  onWithdraw: () => void
}) {
  const matches = bracket(draw, run?.scores)
  const stage = run ? tournamentStage(run) : 'entry'
  const advancing = stage === 'active'
  const next = run ? nextRival(run) : draw[0]
  const current = run?.scores.length ?? 0
  const champion = matches.at(-1)?.winner
  const defeats = matches.filter(m => m.loser === 'You').length
  const last = matches.filter(m => m.score && m.players.includes('You')).at(-1)
  const header = stage === 'champion' ? 'Champion!' : stage === 'eliminated' ? 'Knocked out'
    : current === 6 ? 'Deciding match' : stage === 'entry' ? 'Tournament'
    : last?.winner === 'You' ? 'Match won!' : 'One more chance'
  const message = champion ? champion === 'You' ? 'The cup is yours!' : `${name(champion)} takes the cup.`
    : current === 6 ? 'Both finalists have one loss. Winner takes the cup.'
    : current === 5 ? defeats ? 'Win twice against the unbeaten finalist to take the cup.' : 'Win to take the cup. A loss forces a decider.'
    : defeats ? 'Win the lower bracket to reach the grand final. Another loss ends your run.'
    : 'First loss sends you to the lower bracket. A second knocks you out.'
  const close = advancing ? onWithdraw : onMenu
  const fixture = (i: number) => {
    const match = matches[i]
    return <li key={i} className={`cup-match fixture-${i}`} aria-current={i === current ? 'step' : undefined}>
      <h3>{i + 1} · {MATCH_NAMES[i]}{i === current && <strong>Next</strong>}</h3>
      {match.players.map((driver, slot) => (
        <div key={slot} className={driver && match.winner === driver ? 'cup-winner' : ''}>
          {driver ? <>
            {driver === 'You' ? <CarPreview car={car} /> : <Portrait opponent={driver} />}
            <span className={driver === 'You' ? 'bumper-blue' : ''}>{name(driver)}</span>
            {driver !== 'You' && <small>{driver}</small>}
          </> : <em>{feeders[i][slot]}</em>}
          {match.score && <b>{match.score[slot]}</b>}
        </div>
      ))}
    </li>
  }
  return (
    <KeyboardDialog label="Bumper Ball tournament" focusKey="bumper-tournament" onClose={close} className="bumper-overlay">
      <div className="bumper-menu cup-board">
        <p className="bumper-eyebrow">BUMPER BALL / DOUBLE ELIMINATION</p>
        <h2 className="bumper-dialog-title"><Trophy aria-hidden />{header}</h2>
        <p>{message}</p>
        <div className="cup-bracket">
          <section className="cup-upper">
            <h3>Upper bracket</h3>
            <ol>{fixture(0)}{fixture(1)}{fixture(2)}</ol>
          </section>
          <section className="cup-lower">
            <h3>Lower bracket</h3>
            <ol>{fixture(3)}{fixture(4)}</ol>
          </section>
          <section className="cup-finals">
            <h3>Championship</h3>
            <ol>{fixture(5)}{matches.length === 7 && fixture(6)}</ol>
            {!champion && matches.length === 6 && <p>A win by the lower bracket finalist forces a decider.</p>}
          </section>
        </div>
        <div className="cup-car">
          <CarPreview car={car} />
          <div>
            <strong>{car.chassis.name} · {car.paint.name}</strong>
            <p>{run ? 'Tournament car' : 'Car and paint lock at kickoff.'}</p>
          </div>
          {advancing && <LockKeyhole aria-label="Locked" size={18} />}
        </div>
        <div className="cup-buttons">
          {next && <button className="bumper-button" onClick={() => onStart(run ?? enterTournament(car, draw))}>
            {run ? `Play ${CPU_ROSTER[next].name}` : 'Start tournament'}
          </button>}
          {!run && <button className="bumper-button bumper-button-secondary" onClick={onGarage}>Garage</button>}
          <button className={`bumper-button ${next ? 'bumper-button-secondary' : ''}`} onClick={close}>
            {advancing ? 'Withdraw' : run ? 'Main Menu' : 'Back'}
          </button>
        </div>
      </div>
    </KeyboardDialog>
  )
}

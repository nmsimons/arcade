import { ControllerHelp } from './ControllerHelp'
import { FlightTools, HullWarning } from './PilotDisplay'
import { KeyboardDialog } from './KeyboardDialog'
import { useControlHints } from './controlHints'
import { TRAINING_LOG } from './training'
import type { TrainingRuntime } from './training'
import type { HardVacuumGameState } from './ui'
import { TetherInfo } from './TetherInfo'

export function TrainingHud({credits,connected,onPause,onLog}: {credits:number;connected:boolean;onPause:()=>void;onLog:()=>void}) {
  return <>
    <div className="flight-hud">
      <div className="hud-location"><div className="hud-room">Flight training</div><dl className="hud-credits" aria-label="Training credits"><div><dt>Training</dt><dd>{credits.toLocaleString()}</dd></div></dl></div>
      <section className="hud-console" aria-label="Ship systems"><FlightTools onJournal={onLog} onPause={onPause}/><div className="hud-warnings"><HullWarning/></div></section>
    </div>
    {connected && <TetherInfo record={TRAINING_LOG} onOpen={onLog} />}
  </>
}
export function TrainingOverlay({mode,training,journalOpen,onJournal,onCloseJournal,onResume,onReset,onExit,returnToExpedition=false}: {
  mode:HardVacuumGameState;training:TrainingRuntime;journalOpen:boolean;onJournal:()=>void;onCloseJournal:()=>void;onResume:()=>void;onReset:()=>void;onExit:()=>void
  returnToExpedition?:boolean
}) {
  const {hint, connected}=useControlHints()
  const backHint = <span className={connected ? 'sr-only' : undefined}> · {hint('back','Esc')}</span>
  if(mode!=='paused') return null
  if (journalOpen) return <KeyboardDialog label="Flight recorder" focusKey="training-recorder" onClose={onCloseJournal}>
    <div className="menu-surface max-w-2xl">
      <p className="menu-eyebrow">MINER INDUCTION / RECORDER</p>
      <h2 className="text-2xl mt-3">{training.logRead ? TRAINING_LOG.title : 'No recordings downloaded'}</h2>
      {training.logRead && <article data-controller-scroll className="mt-5 max-h-[42vh] overflow-auto"><p>{TRAINING_LOG.text}</p></article>}
      <button className="menu-button mt-6" data-initial-focus onClick={onCloseJournal}>Back{backHint}</button>
      <ControllerHelp scroll={training.logRead} />
    </div>
  </KeyboardDialog>
  return <KeyboardDialog label="Training paused" focusKey="paused-false" onClose={onResume}>
    <div className="menu-surface max-w-md">
      <p className="hv-legend">Miner induction</p>
      <h2 className="text-3xl mt-2">Training paused</h2>
      {returnToExpedition && <p className="text-sm text-white/75 mt-3">Your expedition remains paused.</p>}
      <div className="hv-actions">
        <button className="menu-button" data-menu-id="resume" data-initial-focus onClick={onResume}>Resume{backHint}</button>
        <button className="menu-button" onClick={onReset}>Restart simulation</button>
        <button className="menu-button" onClick={onExit}>{returnToExpedition ? 'Return to expedition' : 'Leave training'}</button>
      </div>
      <ControllerHelp linear back="Resume" x={['Recorder', onJournal]} />
    </div>
  </KeyboardDialog>
}

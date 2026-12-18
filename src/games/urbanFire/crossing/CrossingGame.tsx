import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { KeyboardDialog } from '../../hardVacuum/KeyboardDialog'
import type { ArmorSoundSystem } from '../sound'
import { missionTime } from '../mission'
import { labels } from './region'
import { mountCrossing } from './session'
import type { Command, Screen, StudioTest } from './session'

const Studio = lazy(() => import('./studio/Studio'))
type Props = { onBack: () => void; sounds: ArmorSoundSystem }
export function CrossingGame({ onBack, sounds }: Props) {
  const [studio, setStudio] = useState(() => new URLSearchParams(location.search).get('studio') === '1')
  if (studio)
    return (
      <Suspense fallback={<div className="urban-overlay">Opening Level Studio…</div>}>
        <Studio
          onBack={() => setStudio(false)}
          play={(test, back) => <CrossingRun test={test} sounds={sounds} onBack={back} />}
        />
      </Suspense>
    )
  return <CrossingRun sounds={sounds} onBack={onBack} openStudio={() => setStudio(true)} />
}

function CrossingRun({ onBack, sounds, openStudio, test }: Props & { openStudio?: () => void; test?: StudioTest }) {
  const root = useRef<HTMLDivElement>(null)
  const terrain = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [screen, setScreen] = useState<Screen | null>(null)
  const session = useRef<ReturnType<typeof mountCrossing> | null>(null)
  useEffect(() => {
    const game = mountCrossing(root.current!, terrain.current!, overlay.current!, sounds, setScreen, test)
    session.current = game
    return () => {
      game.dispose()
      session.current = null
    }
  }, [sounds, test, attempt])
  const act = (cmd: Command) => session.current?.command(cmd)
  const mode = screen?.mode
  const close = () => (mode === 'paused' ? act('playing') : mode === 'confirm' ? act('briefing') : onBack())
  const title =
    mode === 'paused'
      ? 'Paused'
      : mode === 'confirm'
        ? 'Restart operation?'
        : mode === 'dead'
          ? 'Jeep destroyed'
          : mode === 'complete'
            ? 'Evacuation complete'
            : mode === 'lost'
              ? 'Graphics interrupted'
              : mode === 'unsupported'
                ? 'WebGL 2 required'
                : 'The Crossing'
  const button = (name: string, cmd: Command, primary = false) => (
    <button className={'urban-button' + (primary ? ' urban-button-primary' : '')} onClick={() => act(cmd)}>
      {name}
    </button>
  )
  return (
    <div ref={root} className="relative w-screen h-screen overflow-hidden font-mono">
      <canvas className="absolute inset-0 w-full h-full" ref={terrain} aria-hidden="true" />
      <canvas
        className="absolute inset-0"
        role="img"
        ref={overlay}
        aria-label={mode === 'map' ? 'South River tactical map' : 'The Crossing battlefield'}
      />
      {test && mode === 'playing' && (
        <button className="uf-test-return" aria-label="Back to studio" onClick={onBack}>
          ← Back to studio
        </button>
      )}
      {screen && mode !== 'playing' && mode !== 'map' && (
        <KeyboardDialog
          label={title}
          focusKey={screen.mode}
          className="urban-overlay"
          onClose={close}
          confirmation={mode === 'confirm'}
        >
          <div className="urban-menu">
            <div className="urban-nameplate">
              <span className="urban-eyebrow">URBAN FIRE / SOUTH RIVER</span>
              <span className="urban-sector">
                OP <strong>01</strong>
              </span>
            </div>
            <h2>{title}</h2>
            {mode === 'briefing' && (
              <p className="urban-brief">
                <strong>Get two hospital buses to Meridian Ferry.</strong>
                <br />
                Fire south toward Civic Hospital. Watch the side streets for fast scouts. Cross at Central Bridge or
                West Locks.{screen.garageHints && ' Stop for repairs and upgrades at garages or trucks.'}
              </p>
            )}
            {mode === 'confirm' && (
              <p className="urban-brief">
                Starting again replaces your checkpoint at {labels[screen.progress.checkpoint]}.
              </p>
            )}
            {mode === 'lost' && <p className="urban-brief">Waiting for WebGL to recover. Your operation is paused.</p>}
            {mode === 'unsupported' && (
              <p className="urban-brief">
                Urban Fire needs WebGL 2. Enable hardware acceleration and retry. Level Studio still offers a flat planning view.
              </p>
            )}
            {mode === 'complete' && (
              <p className="urban-brief">
                Both buses boarded via {screen.progress.route === 'central' ? 'Central' : 'East'} Bridge. The ferry can
                sail.
              </p>
            )}
            {(mode === 'paused' || mode === 'dead' || mode === 'complete') && (
              <div className="urban-report">
                <span>
                  TIME<strong>{missionTime(screen.progress.elapsed)}</strong>
                </span>
                <span>
                  POINTS<strong>{screen.progress.points}</strong>
                </span>
              </div>
            )}
            {screen.temporary && (
              <p className="urban-brief">
                Checkpoint storage unavailable. Progress lasts until you leave this operation.
              </p>
            )}
            <div className="urban-actions">
              {mode === 'briefing' &&
                screen.saved &&
                button('Continue · ' + labels[screen.progress.checkpoint], 'continue', true)}
              {mode === 'briefing' &&
                button(
                  screen.saved ? 'Restart operation' : 'Start operation',
                  screen.saved ? 'confirm' : 'start',
                  !screen.saved,
                )}
              {mode === 'confirm' && (
                <>
                  {button('Cancel', 'briefing', true)}
                  {button('Replace checkpoint', 'start')}
                </>
              )}
              {mode === 'paused' && button('Resume', 'playing', true)}
              {(mode === 'paused' || mode === 'dead') &&
                button('Retry · ' + labels[screen.progress.checkpoint], 'continue', mode === 'dead')}
              {mode === 'complete' && button('Play again', 'start', true)}
              {(mode === 'paused' || mode === 'briefing') && (
                <button className="urban-button" onClick={() => session.current?.cycleResolution()}>
                  Graphics · {screen.resolution}
                  {screen.resolution === 'Auto' && screen.reduced ? ' (reduced)' : ''}
                </button>
              )}
              {mode === 'unsupported' && (
                <button className="urban-button urban-button-primary" onClick={() => setAttempt(n => n + 1)}>Retry</button>
              )}
              {openStudio && (mode === 'briefing' || mode === 'unsupported') && (
                <button className="urban-button" onClick={openStudio}>
                  Level Studio
                </button>
              )}
              {mode !== 'confirm' && (
                <button className="urban-button" onClick={onBack}>
                  {test ? 'Back to studio' : 'Urban Fire menu'}
                </button>
              )}
            </div>
            {(mode === 'briefing' || mode === 'paused') && (
              <div className="urban-help">
                <p>
                  <strong>Arrows / WASD to drive · Space fires · M opens map · P pauses</strong>
                </p>
                <p>Controller · Left stick turns · RT / LT drive · A fires · View opens map</p>
                <p>
                  {test
                    ? 'Test drive only. Your campaign checkpoint is safe.'
                    : 'Steer to aim. Orders and discoveries save a checkpoint.'}
                </p>
              </div>
            )}
          </div>
        </KeyboardDialog>
      )}
    </div>
  )
}

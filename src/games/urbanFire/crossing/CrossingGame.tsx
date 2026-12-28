import { EnableSound } from '../../EnableSound'
import { VictoryBanner } from '../VictoryBanner'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { KeyboardDialog } from '../../hardVacuum/KeyboardDialog'
import type { ArmorSoundSystem } from '../sound'
import { missionTime } from '../mission'
import { MenuDevice, MenuGuide } from '../../dialogs/MenuGuide'
import { padLabel } from '../../hardVacuum/controllerLayouts'
import { openPanel } from '../../dialogs/menuNavigation'
import { BookOpen, Map, Play, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { TownGuide } from './TownGuide'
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
  const survivors = screen?.progress.busHealth.filter(Boolean).length
  const title =
    mode === 'paused'
      ? 'Paused'
      : mode === 'confirm'
        ? 'Restart operation?'
        : mode === 'dead'
          ? survivors
            ? 'Jeep destroyed'
            : 'Convoy lost'
          : mode === 'complete'
            ? 'Evacuation complete'
            : mode === 'lost'
              ? 'Graphics interrupted'
              : mode === 'unsupported'
                ? 'WebGL 2 required'
                : 'The Crossing'
  const button = (name: string, cmd: Command, primary = false) => (
    <button
      className={'urban-button' + (primary ? ' urban-button-primary' : '')}
      data-menu-id={cmd}
      data-initial-focus={screen?.returnTo === cmd || undefined}
      onClick={() => act(cmd)}
    >
      {cmd === 'guide' ? (
        <BookOpen />
      ) : cmd === 'map' ? (
        <Map />
      ) : cmd === 'playing' ? (
        <Play />
      ) : cmd === 'continue' && mode !== 'briefing' ? (
        <RotateCcw />
      ) : null}
      {name}
    </button>
  )
  return (
    <MenuDevice device={screen?.device}>
      <div ref={root} className="relative w-screen h-screen overflow-hidden font-mono">
        <canvas className="game-world absolute inset-0 w-full h-full" ref={terrain} aria-hidden="true" />
        <canvas
          className="game-hud absolute inset-0"
          role="img"
          ref={overlay}
          tabIndex={-1}
          aria-label={mode === 'map' ? 'South River tactical map' : 'The Crossing battlefield'}
        />
        {mode === 'playing' && <EnableSound playback={sounds.playback} target={overlay} />}
        {test && mode === 'playing' && (
          <button className="uf-test-return" aria-label="Back to studio" onClick={onBack}>
            ← Back to studio
          </button>
        )}
        {mode === 'map' && (
          <button className="sr-map-guide" onClick={() => act('guide')}>
            Town guide · {screen?.device ? padLabel(screen.device, 3) : 'T'}
          </button>
        )}
        {screen?.guide && (
          <TownGuide
            guide={screen.guide}
            select={(entry) => session.current?.select(entry)}
            close={() => act(screen.guide!.previous)}
          />
        )}
        {screen && !screen.guide && mode !== 'playing' && mode !== 'finale' && mode !== 'map' && (
          <KeyboardDialog
            label={title}
            focusKey={screen.mode}
            className="urban-overlay crossing-dialog"
            onClose={close}
            confirmation={mode === 'confirm'}
          >
            <div className={mode === 'complete' ? 'urban-menu uf-won' : 'urban-menu'}>
              {mode === 'complete' ? (
                <VictoryBanner buses={survivors} />
              ) : (
                <header className="uf-banner">
                  <div className="urban-nameplate">
                    <span className="urban-eyebrow">URBAN FIRE / SOUTH RIVER</span>
                    <span className="urban-sector">
                      OP <strong>01</strong>
                    </span>
                  </div>
                  <h2>{title}</h2>
                </header>
              )}
              <div className="uf-summary">
                {mode === 'briefing' && (
                  <>
                    <p className="urban-brief">
                      <strong>Escort the hospital buses to Meridian Ferry.</strong>
                      Head south to Civic Hospital. Clear the ambush before you open a route across the river. Keep at
                      least one bus alive.
                    </p>
                    <div className="uf-legend">
                      <span>
                        <i />
                        Objective
                      </span>
                      <span>
                        <i />
                        Hospital buses
                      </span>
                      <span>
                        <i />
                        Hostiles
                      </span>
                    </div>
                    {screen.garageHints && (
                      <p className="uf-tip">Park inside garages or at service trucks for repairs and upgrades.</p>
                    )}
                  </>
                )}
                {mode === 'paused' && (
                  <p className="urban-brief">
                    <strong>{screen.objective.title}</strong>
                    {screen.objective.detail}
                  </p>
                )}
                {mode === 'confirm' && (
                  <p className="urban-brief">
                    Starting again replaces your checkpoint at {labels[screen.progress.checkpoint]}.
                  </p>
                )}
                {mode === 'lost' && (
                  <p className="urban-brief">Waiting for WebGL to recover. Your operation is paused.</p>
                )}
                {mode === 'unsupported' && (
                  <p className="urban-brief">
                    Urban Fire needs WebGL 2. Enable hardware acceleration and retry. Level Studio still offers a flat
                    planning view.
                  </p>
                )}
                {mode === 'dead' && survivors === 0 && (
                  <p className="urban-brief">Both hospital buses were destroyed. Retry from your last checkpoint.</p>
                )}
                {mode === 'complete' && (
                  <p className="urban-brief">
                    {survivors === 2 ? 'Both buses made it' : 'One bus made it'} across{' '}
                    {screen.progress.route === 'central' ? 'Central' : 'East'} Bridge. The ferry has cleared the harbor.
                  </p>
                )}
                {(mode === 'paused' || mode === 'dead' || mode === 'complete') && (
                  <div className="urban-report">
                    <span>
                      BUSES<strong>{survivors} / 2</strong>
                    </span>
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
              </div>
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
                {mode === 'paused' && button('Tactical map', 'map')}
                {(mode === 'paused' || mode === 'dead') &&
                  button('Retry · ' + labels[screen.progress.checkpoint], 'continue', mode === 'dead')}
                {mode === 'complete' && button('Play again', 'start', true)}
                {(mode === 'paused' || mode === 'briefing') && (
                  <button className="urban-button" onClick={() => session.current?.cycleResolution()}>
                    <SlidersHorizontal />
                    Graphics · {screen.resolution}
                    {screen.resolution === 'Auto' && screen.reduced ? ' (reduced)' : ''}
                  </button>
                )}
                {(mode === 'briefing' || mode === 'paused') && button('Town guide', 'guide')}
                {mode === 'unsupported' && (
                  <button className="urban-button urban-button-primary" onClick={() => setAttempt((n) => n + 1)}>
                    Retry
                  </button>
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
              <div className="urban-help">
                {(mode === 'briefing' || mode === 'paused') && (
                  <>
                    <p className="uf-drive">
                      {screen.device ? (
                        <>
                          Left stick to steer · {padLabel(screen.device, 7)} / {padLabel(screen.device, 6)} drive ·{' '}
                          {padLabel(screen.device, 0)} fire · {padLabel(screen.device, 8)} map ·{' '}
                          {padLabel(screen.device, 9)} pause
                        </>
                      ) : (
                        'WASD / Arrows to drive · Space fires · M map · P pause'
                      )}
                    </p>
                    <p className="uf-note">
                      {test
                        ? 'Test drive only. Your campaign checkpoint is safe.'
                        : 'Steer to aim. Gun range is 38 m. Orders and discoveries save a checkpoint.'}
                    </p>
                  </>
                )}
                <MenuGuide
                  linear
                  keyboard
                  x={mode === 'paused' ? ['Map', openPanel('[data-menu-id="map"]')] : undefined}
                  y={
                    mode === 'paused' || mode === 'briefing'
                      ? ['Town guide', openPanel('[data-menu-id="guide"]')]
                      : undefined
                  }
                  back={mode === 'confirm' ? 'Cancel' : mode === 'paused' ? 'Resume' : 'Back'}
                />
              </div>
            </div>
          </KeyboardDialog>
        )}
      </div>
    </MenuDevice>
  )
}

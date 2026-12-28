import { EnableSound } from './EnableSound'
import { VictoryBanner } from './urbanFire/VictoryBanner'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { mountArcade, type Screen } from './urbanFire/arcade/session'
import { CrossingGame } from './urbanFire/crossing/CrossingGame'
import { ArmorSoundSystem } from './urbanFire/sound'
import { useGameMusic } from '../music/useGameMusic'
import { MusicControls } from '../music/MusicControls'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { GameCover } from '../arcade/GameCover'
import { MenuDevice, MenuGuide } from './dialogs/MenuGuide'
import { padLabel } from './hardVacuum/controllerLayouts'
import { openPanel } from './dialogs/menuNavigation'
import { Gamepad2, LogOut, Map, Play, SlidersHorizontal } from 'lucide-react'
import { MISSION_WAVES, missionTime } from './urbanFire/mission'

/** The song Urban Fire plays (docs/music.md), a file in public/music/songs, or null for none yet. It starts on
 * deploying, and is turned down while paused and between missions. */
const URBAN_FIRE_SONG: string | null = null

type UrbanFireGameProps = { onExit: () => void }

export function UrbanFireGame({ onExit }: UrbanFireGameProps) {
  const [sounds] = useState(() => new ArmorSoundSystem())
  useEffect(() => sounds.prepare(), [sounds])
  useEffect(() => () => sounds.dispose(), [sounds])
  const [route, setRoute] = useState<'arcade' | 'crossing' | 'return'>(() =>
    new URLSearchParams(window.location.search).get('mission') === 'crossing' ? 'crossing' : 'arcade',
  )
  return route === 'crossing' ? (
    <CrossingGame sounds={sounds} onBack={() => setRoute('return')} />
  ) : (
    <Arcade sounds={sounds} onExit={onExit} returning={route === 'return'} onCrossing={() => setRoute('crossing')} />
  )
}

function Arcade({
  onExit,
  sounds,
  onCrossing,
  returning,
}: UrbanFireGameProps & { sounds: ArmorSoundSystem; onCrossing: () => void; returning: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const terrainRef = useRef<HTMLCanvasElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const session = useRef<ReturnType<typeof mountArcade> | null>(null)
  const [screen, setScreen] = useState<Screen | null>(null)
  const music = useGameMusic('urban-fire', URBAN_FIRE_SONG),
    musicChannel = music.channel
  useEffect(() => {
    sounds.setMusic(musicChannel)
    return () => sounds.setMusic(null)
  }, [sounds, musicChannel])
  useEffect(() => {
    musicChannel.setMood(screen?.mode === 'playing' ? 'playing' : 'paused')
  }, [musicChannel, screen?.mode])
  const leave = useEffectEvent(onExit)
  useEffect(() => {
    const game = mountArcade(rootRef.current!, terrainRef.current!, canvasRef.current!, sounds, setScreen, () =>
      leave(),
    )
    session.current = game
    return () => {
      game.dispose()
      session.current = null
    }
  }, [sounds])
  const gameState = screen?.mode
  const [controlsFor, setControlsFor] = useState<Screen['mode']>()
  const controls = !!controlsFor && controlsFor === gameState
  if (controlsFor && !controls) setControlsFor(undefined)
  const controlsButton = (
    <button className="urban-button" data-menu-id="controls" onClick={() => setControlsFor(gameState)}>
      <Gamepad2 />
      Controls
    </button>
  )
  const startGame = () => session.current?.command('start')
  const resumeGame = () => session.current?.command('playing')
  const graphics = (
    <button className="urban-button" onClick={() => session.current?.cycleResolution()}>
      <SlidersHorizontal />
      Graphics · {screen?.graphics}
    </button>
  )
  const blocked = gameState === 'lost' || gameState === 'unsupported'
  const error = gameState === 'lost' ? 'Graphics interrupted' : 'WebGL 2 required'
  const exitToGameSelect = () => {
    sounds.stopEngine()
    onExit()
  }

  return (
    <MenuDevice device={screen?.device}>
      <div ref={rootRef} className="relative w-screen h-screen overflow-hidden font-mono">
        <canvas ref={terrainRef} aria-hidden="true" className="game-world absolute inset-0 w-full h-full" />
        <canvas
          ref={canvasRef}
          tabIndex={-1}
          role="img"
          aria-label="Urban Fire battlefield"
          className="game-hud absolute inset-0 outline-none"
        />
        {gameState === 'playing' && <EnableSound playback={sounds.playback} target={canvasRef} />}
        {blocked && (
          <KeyboardDialog label={error} focusKey={error} className="urban-overlay" onClose={exitToGameSelect}>
            <div className="urban-menu">
              <p className="urban-game-label">URBAN FIRE</p>
              <h2>{error}</h2>
              <p className="urban-brief">
                {gameState === 'lost'
                  ? 'Waiting for graphics to recover. Your run is paused.'
                  : 'Arcade and The Crossing need WebGL 2. Enable hardware acceleration in your browser, then retry.'}
              </p>
              <div className="urban-actions">
                <button className="urban-button urban-button-primary" onClick={() => session.current?.retry()}>
                  Retry
                </button>
                <button className="urban-button" data-menu-id="crossing" data-initial-focus={returning || undefined} onClick={onCrossing}>
                  The Crossing
                </button>
                <button className="urban-button" onClick={exitToGameSelect}>
                  Back
                </button>
              </div>
              <MenuGuide linear back="Exit" keyboard />
            </div>
          </KeyboardDialog>
        )}
        {screen && !blocked && gameState !== 'playing' && gameState !== 'finale' && (
          <KeyboardDialog
            label={
              controls
                ? 'Driving controls'
                : gameState === 'menu'
                  ? 'Urban Fire'
                  : gameState === 'paused'
                    ? 'Paused'
                    : gameState === 'victory'
                      ? 'District secured'
                      : 'Mission ended'
            }
            focusKey={controls ? 'driving-controls' : screen.mode}
            onClose={
              controls ? () => setControlsFor(undefined) : gameState === 'paused' ? resumeGame : exitToGameSelect
            }
            className={!controls && gameState === 'menu' ? 'game-entry entry-urban' : 'urban-overlay'}
          >
            {controls ? (
              <div className="urban-menu uf-controls">
                <p className="urban-game-label">Urban Fire / Arcade</p>
                <h2>Controls</h2>
                <dl>
                  {[
                    ['Steer to aim', 'Left stick', 'A D / ← →'],
                    ['Drive forward', padLabel(screen.device, 7), 'W / ↑'],
                    ['Reverse', padLabel(screen.device, 6), 'S / ↓'],
                    ['Fire · hold to repeat', padLabel(screen.device, 0), 'Space'],
                    ['Pause', padLabel(screen.device, 9), 'P'],
                  ].map(([action, pad, keyboard]) => (
                    <div key={action}>
                      <dt>{action}</dt>
                      <dd>
                        <kbd>{screen.device ? pad : keyboard}</kbd>
                      </dd>
                    </div>
                  ))}
                </dl>
                {screen.garageHints && (
                  <p className="uf-tip">
                    Reverse into the mint bay for armor. Amber trucks upgrade weapons. Stop at either for repairs.
                  </p>
                )}
                <button className="urban-button" data-initial-focus onClick={() => setControlsFor(undefined)}>
                  Back
                </button>
                <MenuGuide linear back="Back" scroll />
              </div>
            ) : (
              <>
                {gameState === 'menu' && <GameCover theme="urban" menu />}
                <div
                  className={
                    gameState === 'menu'
                      ? 'entry-content'
                      : gameState === 'victory'
                        ? 'urban-menu uf-won'
                        : 'urban-menu uf-report'
                  }
                >
                  {gameState === 'victory' ? (
                    <VictoryBanner />
                  ) : (
                    <div className="urban-nameplate">
                      <span className="urban-eyebrow">ARMORED RECON</span>
                      <span className="urban-sector">
                        SECTOR <strong>04</strong>
                      </span>
                    </div>
                  )}
                  {gameState === 'menu' ? (
                    <>
                      <h1>Urban Fire</h1>
                      <p className="urban-brief">
                        <strong>Arcade · Survive {MISSION_WAVES} waves.</strong>
                        <br />
                        The Crossing · Escort two hospital buses.
                      </p>
                      <div className="entry-actions" data-menu-grid="rows">
                        <button className="urban-button entry-primary" onClick={startGame}>
                          Deploy
                        </button>
                        <button className="urban-button" data-menu-id="crossing" data-initial-focus={returning || undefined} onClick={onCrossing}>
                          <Map />The Crossing
                        </button>
                        {controlsButton}
                        {graphics}
                        <button className="urban-button" onClick={exitToGameSelect}>
                          <LogOut />
                          Back
                        </button>
                      </div>
                    </>
                  ) : gameState === 'paused' ? (
                    <>
                      <p className="urban-game-label">URBAN FIRE / FIELD REPORT</p>
                      <h2>PAUSED</h2>
                      <div className="urban-report">
                        <span>
                          WAVE{' '}
                          <strong>
                            {screen.wave} / {MISSION_WAVES}
                          </strong>
                        </span>
                        <span>
                          POINTS <strong>{screen.score.toString().padStart(6, '0')}</strong>
                        </span>
                      </div>
                      <div className="urban-actions">
                        <button className="urban-button urban-button-primary" onClick={resumeGame}>
                          <Play />
                          Resume
                        </button>
                        {controlsButton}
                        {graphics}
                        <button className="urban-button" onClick={exitToGameSelect}>
                          <LogOut />
                          Back
                        </button>
                        {music.controls && (
                          <MusicControls
                            {...music.controls}
                            rowClassName="menu-music-volume"
                            buttonClassName="urban-button"
                          />
                        )}
                      </div>
                    </>
                  ) : (
                    <>
                      {gameState === 'victory' ? (
                        <p className="urban-brief">All five assaults repelled. The district is yours.</p>
                      ) : (
                        <>
                          <p className="urban-game-label">URBAN FIRE / AFTER ACTION</p>
                          <h2>MISSION ENDED</h2>
                        </>
                      )}
                      <div className="urban-report">
                        <span>
                          WAVE{' '}
                          <strong>
                            {screen.wave} / {MISSION_WAVES}
                          </strong>
                        </span>
                        <span>
                          POINTS <strong>{screen.score.toString().padStart(6, '0')}</strong>
                        </span>
                        <span>
                          ARMOR <strong>{screen.armor}</strong>
                        </span>
                        <span>
                          TIME <strong>{missionTime(screen.elapsed)}</strong>
                        </span>
                      </div>
                      <div className="urban-actions">
                        <button className="urban-button urban-button-primary" onClick={startGame}>
                          {gameState === 'victory' ? 'Play again' : 'Redeploy'}
                        </button>
                        <button
                          className="urban-button"
                          data-menu-id="menu"
                          onClick={() => session.current?.command('menu')}
                        >
                          Main menu
                        </button>
                        <button className="urban-button" onClick={exitToGameSelect}>
                          <LogOut />
                          Back
                        </button>
                      </div>
                    </>
                  )}
                  <div className="urban-help">
                    {gameState === 'menu' && (
                      <p className="uf-drive">
                        {screen.device ? (
                          <>
                            Left stick to steer · RT / R2 forward · LT / L2 reverse · {padLabel(screen.device, 0)} fires
                          </>
                        ) : (
                          <>WASD / Arrows to drive · Space fires · P pauses</>
                        )}
                      </p>
                    )}
                    {gameState === 'paused' && (
                      <p className={screen.device ? 'sr-only' : undefined}>
                        {screen.device ? 'Menu / Options or B / ○ resumes' : 'P / Esc resumes'}
                      </p>
                    )}
                    <MenuGuide
                      linear={gameState !== 'menu'}
                      keyboard={gameState !== 'paused'}
                      x={
                        gameState === 'menu'
                          ? ['Crossing', openPanel('[data-menu-id="crossing"]')]
                          : gameState !== 'paused'
                            ? ['Main menu', openPanel('[data-menu-id="menu"]')]
                            : undefined
                      }
                      y={
                        gameState === 'menu' || gameState === 'paused'
                          ? ['Controls', openPanel('[data-menu-id="controls"]')]
                          : undefined
                      }
                      back={gameState === 'paused' ? 'Resume' : 'Exit'}
                    />
                  </div>
                </div>
              </>
            )}
          </KeyboardDialog>
        )}
      </div>
    </MenuDevice>
  )
}

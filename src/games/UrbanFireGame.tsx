import { VictoryBanner } from './urbanFire/VictoryBanner'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { mountArcade, type Screen } from './urbanFire/arcade/session'
import { CrossingGame } from './urbanFire/crossing/CrossingGame'
import { ArmorSoundSystem } from './urbanFire/sound'
import { useGameMusic } from '../music/useGameMusic'
import { MusicControls } from '../music/MusicControls'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { GameCover } from '../arcade/GameCover'
import { controllerButtonLabel } from './hardVacuum/controllerLayouts'
import { MISSION_WAVES, missionTime } from './urbanFire/mission'

/** The song Urban Fire plays (docs/music.md), a file in public/music/songs, or null for none yet. It starts on
 * deploying, and is turned down while paused and between missions. */
const URBAN_FIRE_SONG: string | null = null

type UrbanFireGameProps = { onExit: () => void }

export function UrbanFireGame({ onExit }: UrbanFireGameProps) {
  const [sounds] = useState(() => new ArmorSoundSystem())
  useEffect(() => sounds.prepare(), [sounds])
  const [crossing, setCrossing] = useState(
    () => new URLSearchParams(window.location.search).get('mission') === 'crossing',
  )
  return crossing ? (
    <CrossingGame sounds={sounds} onBack={() => setCrossing(false)} />
  ) : (
    <Arcade sounds={sounds} onExit={onExit} onCrossing={() => setCrossing(true)} />
  )
}

function Arcade({
  onExit,
  sounds,
  onCrossing,
}: UrbanFireGameProps & { sounds: ArmorSoundSystem; onCrossing: () => void }) {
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
  const gameState = screen?.mode,
    controllerConnected = screen?.connected
  const startGame = () => session.current?.command('start')
  const resumeGame = () => session.current?.command('playing')
  const graphics = (
    <button className="urban-button" onClick={() => session.current?.cycleResolution()}>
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
    <div ref={rootRef} className="relative w-screen h-screen overflow-hidden font-mono">
      <canvas ref={terrainRef} aria-hidden="true" className="game-world absolute inset-0 w-full h-full" />
      <canvas
        ref={canvasRef}
        tabIndex={-1}
        role="img"
        aria-label="Urban Fire battlefield"
        className="game-hud absolute inset-0 outline-none"
      />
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
              <button className="urban-button" onClick={onCrossing}>
                The Crossing
              </button>
              <button className="urban-button" onClick={exitToGameSelect}>
                Back
              </button>
            </div>
          </div>
        </KeyboardDialog>
      )}
      {screen && !blocked && gameState !== 'playing' && gameState !== 'finale' && (
        <KeyboardDialog
          label={
            gameState === 'menu'
              ? 'Urban Fire'
              : gameState === 'paused'
                ? 'Paused'
                : gameState === 'victory'
                  ? 'District secured'
                  : 'Mission ended'
          }
          focusKey={screen.mode}
          onClose={gameState === 'paused' ? resumeGame : exitToGameSelect}
          className={gameState === 'menu' ? 'game-entry entry-urban' : 'urban-overlay'}
        >
          {gameState === 'menu' && <GameCover theme="urban" menu />}
          <div
            className={
              gameState === 'menu' ? 'entry-content' : gameState === 'victory' ? 'urban-menu uf-won' : 'urban-menu'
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
                  Steer to aim. Chain kills for up to 4× points.
                </p>
                <div className="entry-actions">
                  <button className="urban-button entry-primary" onClick={startGame}>
                    Deploy
                  </button>
                  <button className="urban-button" onClick={onCrossing}>
                    The Crossing
                  </button>
                  {graphics}
                  <button className="urban-button" onClick={exitToGameSelect}>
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
                    Resume
                  </button>
                  {graphics}
                  <button className="urban-button" onClick={exitToGameSelect}>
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
                  <button className="urban-button" onClick={() => session.current?.command('menu')}>
                    Main menu
                  </button>
                  <button className="urban-button" onClick={exitToGameSelect}>
                    Back
                  </button>
                </div>
              </>
            )}
            <div className="urban-help">
              {gameState === 'menu' ? (
                <>
                  {!controllerConnected && <p className="entry-recommendation">Use a controller for finer steering.</p>}
                  <p>
                    <strong>
                      {controllerConnected
                        ? 'Left stick turns · RT / R2 forward · LT / L2 reverse'
                        : 'Arrow keys / WASD to drive'}
                    </strong>
                  </p>
                  <p>
                    {controllerConnected
                      ? `${controllerButtonLabel(screen.buttons.confirm)} fires (hold to repeat) · ${controllerButtonLabel(screen.buttons.pause)} pauses`
                      : 'Space fires (hold to repeat) · P pauses'}
                  </p>
                  <p className="urban-field-note">
                    {screen.garageHints && (
                      <>
                        Reverse into the mint bay for armor. Amber trucks upgrade weapons.
                        <br />
                        Stop for repairs at either.{' '}
                      </>
                    )}
                    The Crossing is an evacuation mission.
                  </p>
                </>
              ) : gameState === 'paused' ? (
                <p>
                  {controllerConnected
                    ? `${controllerButtonLabel(screen.buttons.pause)} / ${controllerButtonLabel(screen.buttons.back)} resumes · Back exits`
                    : 'P / Esc resumes · Back exits'}
                </p>
              ) : null}
              {gameState !== 'paused' && (
                <p>
                  {controllerConnected
                    ? `Stick / D-pad selects · ${controllerButtonLabel(screen.buttons.confirm)} confirms · ${controllerButtonLabel(screen.buttons.back)} exits`
                    : '↑ ↓ / Tab selects · Enter confirms · Esc exits'}
                </p>
              )}
            </div>
          </div>
        </KeyboardDialog>
      )}
    </div>
  )
}

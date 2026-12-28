import { EnableSound } from './EnableSound'
import { SoundUnlock } from './soundUnlock'
import { useEffect, useEffectEvent, useRef, useState, useCallback } from 'react'
import { worldSize, snapCamera } from './artPixels'
import { AdaptiveLighting } from './jumping/adaptiveLighting'
import { createControllerReader } from './hardVacuum/controllerInput'
import { controllerButtonLabel, controllerTurnLabel } from './hardVacuum/controllerLayouts'
import { controllerDialog, controlDialog, scrollDialog } from './hardVacuum/controllerUi'
import { neutralController } from './hardVacuum/flightInput'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { resolveFieldBoundary } from './bumperBall/physics'
import type { Goal, Vehicle } from './bumperBall/physics'
import { OPPONENTS } from './bumperBall/ai'
import { CpuRival } from './bumperBall/CpuRival'
import { CPU_ROSTER } from './bumperBall/cpu'
import { CarPreview } from './bumperBall/CarPreview'
import { TournamentBoard } from './bumperBall/TournamentBoard'
import { drawRivals, finishRound, MATCH_NAMES, nextRival } from './bumperBall/tournament'
import type { Draw, Tournament } from './bumperBall/tournament'
import { Garage } from './bumperBall/Garage'
import { loadCar, saveCar } from './bumperBall/cars'
import type { Opponent } from './bumperBall/ai'
import { MatchClock, whistle } from './bumperBall/stadium'
import { drawLights, drawMarks, drawReplayLabel } from './bumperBall/effects'
import { CELEBRATION_MS, driveMatch, kickoff, rollBall } from './bumperBall/match'
import { settleVehicleAppearance } from './bumperBall/appearance'
import { Crowd } from './bumperBall/crowd'
import { BumperMotorSound } from './bumperBall/motorSound'
import type { MotorDrive } from './bumperBall/motorSound'

import { COLORS, INK, drawCourt, drawGoal, drawGoalFrame, drawBumper, drawBall, drawVehicle } from './bumperBall/render'
import { drawInstruments, drawContact, drawGoalCelebration, drawDriveCues } from './bumperBall/feedback'
import { GameCover } from '../arcade/GameCover'
import { useGameMusic } from '../music/useGameMusic'
import { MusicControls } from '../music/MusicControls'
import type { MusicChannel } from '../music/musicChannel'

/** The song Bumper Ball plays (docs/music.md), a file in public/music/songs, or null for none yet. It plays through
 * the match and goals, and is turned down while paused and in the menus. */
const BUMPER_BALL_SONG: string | null = null

type GameState = 'menu' | 'garage' | 'tournamentGarage' | 'tournament' | 'withdraw' | 'playing' | 'paused' | 'goal' | 'gameOver'

// World coordinates stay fixed; resizing only changes the camera's view and zoom.
const BASE_VIEWPORT = { width: 1280, height: 800 } as const

// Sound system
class SoundSystem {
  readonly playback = new SoundUnlock()
  private ctx: AudioContext | null = null
  private motor: BumperMotorSound | null = null
  private crowd: Crowd | null = null
  /** The game's music (docs/music.md), played in this context on a channel of its own once audio unlocks. */
  private music: MusicChannel | null = null

  /** Play the game's music here, or none (leaving the game). */
  setMusic(channel: MusicChannel | null) {
    this.music = channel
    if (channel && this.ctx) channel.attach(this.ctx)
  }

  init() {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.music?.attach(this.ctx)
    }
    this.playback.resume(this.ctx)
  }

  setCrowd(enabled: boolean) {
    if (!this.ctx) return
    if (!enabled) {
      this.crowd?.pause()
      return
    }
    this.crowd ??= new Crowd(this.ctx)
    this.crowd.play()
  }

  chance() {
    this.crowd?.react('chance')
  }

  nearMiss() {
    this.crowd?.react('miss')
  }

  pause() {
    this.silenceEngine()
    this.crowd?.pause()
  }

  bump() {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(200, this.ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.1)
    gain.gain.setValueAtTime(0.2, this.ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.1)
    osc.connect(gain)
    gain.connect(this.ctx.destination)
    osc.start()
    osc.stop(this.ctx.currentTime + 0.1)
  }

  kick(_vehicle: Vehicle, closingSpeed: number) {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    const force = Math.min(1, closingSpeed / 300)
    osc.frequency.setValueAtTime(115 + 65 * force, this.ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.15)
    gain.gain.setValueAtTime(0.08 + 0.22 * force, this.ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15)
    osc.connect(gain)
    gain.connect(this.ctx.destination)
    osc.start()
    osc.stop(this.ctx.currentTime + 0.15)
  }

  wallBounce() {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = 120
    gain.gain.setValueAtTime(0.1, this.ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.05)
    osc.connect(gain)
    gain.connect(this.ctx.destination)
    osc.start()
    osc.stop(this.ctx.currentTime + 0.05)
  }

  goal(playerScored: boolean) {
    if (!this.ctx) return
    this.crowd?.react('goal')
    // Bass hit first
    const bass = this.ctx.createOscillator()
    const bassGain = this.ctx.createGain()
    bass.type = 'sine'
    bass.frequency.setValueAtTime(80, this.ctx.currentTime)
    bass.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.3)
    bassGain.gain.setValueAtTime(0.4, this.ctx.currentTime)
    bassGain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.3)
    bass.connect(bassGain)
    bassGain.connect(this.ctx.destination)
    bass.start()
    bass.stop(this.ctx.currentTime + 0.3)
    
    const freqs = playerScored ? [523, 659, 784, 1047] : [392, 330, 262]
    freqs.forEach((freq, i) => {
      const osc = this.ctx!.createOscillator()
      const gain = this.ctx!.createGain()
      osc.type = 'sine'
      osc.frequency.value = freq
      gain.gain.setValueAtTime(0, this.ctx!.currentTime + i * 0.08)
      gain.gain.linearRampToValueAtTime(0.2, this.ctx!.currentTime + i * 0.08 + 0.05)
      gain.gain.exponentialRampToValueAtTime(0.01, this.ctx!.currentTime + 1.2)
      osc.connect(gain)
      gain.connect(this.ctx!.destination)
      osc.start(this.ctx!.currentTime + i * 0.1)
      osc.stop(this.ctx!.currentTime + 0.8)
    })
  }

  engine(player: MotorDrive, opponent: MotorDrive, dx: number, dy: number) {
    if (!this.ctx || this.ctx.state !== 'running') return
    this.motor ??= new BumperMotorSound(this.ctx)
    this.motor.update(player, opponent, dx, dy)
  }

  clockCue(seconds: number) {
    if (this.ctx?.state === 'running') whistle(this.ctx, seconds)
  }

  silenceEngine() {
    this.motor?.silence()
  }

  dispose() {
    this.crowd?.pause()
    this.crowd = null
    this.playback.reset()
    this.motor?.dispose()
    this.motor = null
    if (this.ctx) void this.ctx.close().catch(() => {})
    this.ctx = null
  }

  boost() {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    const now = this.ctx.currentTime
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(70, now)
    osc.frequency.exponentialRampToValueAtTime(220, now + 0.2)
    gain.gain.setValueAtTime(0.01, now)
    gain.gain.linearRampToValueAtTime(0.12, now + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)
    osc.connect(gain)
    gain.connect(this.ctx.destination)
    osc.start(now)
    osc.stop(now + 0.4)
  }

  explosion() {
    if (!this.ctx) return

    // Short, punchy "boom" using layered oscillators.
    const now = this.ctx.currentTime

    const bass = this.ctx.createOscillator()
    const bassGain = this.ctx.createGain()
    bass.type = 'sine'
    bass.frequency.setValueAtTime(90, now)
    bass.frequency.exponentialRampToValueAtTime(35, now + 0.35)
    bassGain.gain.setValueAtTime(0.45, now)
    bassGain.gain.exponentialRampToValueAtTime(0.01, now + 0.35)
    bass.connect(bassGain)
    bassGain.connect(this.ctx.destination)
    bass.start(now)
    bass.stop(now + 0.35)

    const crack = this.ctx.createOscillator()
    const crackGain = this.ctx.createGain()
    crack.type = 'square'
    crack.frequency.setValueAtTime(240, now)
    crack.frequency.exponentialRampToValueAtTime(70, now + 0.12)
    crackGain.gain.setValueAtTime(0.16, now)
    crackGain.gain.exponentialRampToValueAtTime(0.01, now + 0.12)
    crack.connect(crackGain)
    crackGain.connect(this.ctx.destination)
    crack.start(now)
    crack.stop(now + 0.12)
  }
}

interface KickballGameProps {
  onExit: () => void
}

export function KickballGame({ onExit }: KickballGameProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const hudRef = useRef<HTMLCanvasElement>(null)
  const [adaptive] = useState(() => new AdaptiveLighting())
  const [gameState, setGameState] = useState<GameState>('menu')
  const [redScore, setRedScore] = useState(0)  // Left side (computer)
  const [blueScore, setBlueScore] = useState(0) // Right side (player)
  const [controller] = useState(createControllerReader)
  const [controllerConnected, setControllerConnected] = useState(false)
  const controllerInputRef = useRef(neutralController())
  const matchRef = useRef(kickoff())
  const boostRequestedRef = useRef(false)
  const pausedStateRef = useRef<'playing' | 'goal'>('playing')

  const clockRef = useRef(new MatchClock())
  const brakeRef = useRef(false)
  const [crowdEnabled, setCrowdEnabled] = useState(true)
  const [preference, setCar] = useState(loadCar)
  const [draw, setDraw] = useState<Draw | null>(null)
  const [tournament, setTournament] = useState<Tournament | null>(null)
  const [returnAfterCancel, setReturnAfterCancel] = useState<'tournament' | 'paused'>('paused')
  const car = tournament?.car ?? preference
  const closeGarage = () => setGameState(gameState === 'tournamentGarage' ? 'tournament' : 'menu')
  const leaveTournament = () => {
    setTournament(null)
    setGameState('menu')
  }
  const withdraw = () => {
    setReturnAfterCancel(gameState === 'paused' ? 'paused' : 'tournament')
    setGameState('withdraw')
  }
  const [opponent, setOpponent] = useState<Opponent>('Classic')

  type ExplosionParticle = { x: number; y: number; vx: number; vy: number; life: number; ttl: number; r: number; color: string }
  type ExplosionRing = { x: number; y: number; r: number; dr: number; life: number; ttl: number; color: string }
  const endSequenceRef = useRef<{
    msLeft: number
    explodedSides: Set<'left' | 'right'>
    particles: ExplosionParticle[]
    rings: ExplosionRing[]
  } | null>(null)

  const keysRef = useRef<Set<string>>(new Set())
  const viewportSizeRef = useRef({ width: 800, height: 600 })
  const [sounds] = useState(() => new SoundSystem())
  const music = useGameMusic('bumper-ball', BUMPER_BALL_SONG), musicChannel = music.channel
  useEffect(() => {
    sounds.setMusic(musicChannel)
    return () => sounds.setMusic(null)
  }, [musicChannel, sounds])
  useEffect(() => { musicChannel.setMood(gameState === 'playing' || gameState === 'goal' ? 'playing' : 'paused') }, [musicChannel, gameState])
  const goalCelebrationRef = useRef(0)
  const scoredGoalRef = useRef<Goal | null>(null)
  const resetPositions = useCallback((goalsScored: number, rival = matchRef.current.ai.opponent, chassis = car.chassis) => {
    matchRef.current = kickoff(goalsScored, rival, chassis)
    scoredGoalRef.current = null
    boostRequestedRef.current = false
  }, [car.chassis])

  const startGame = (run?: Tournament) => {
    const rival = run ? nextRival(run) : opponent
    if (!rival) return
    setTournament(run ?? null)
    endSequenceRef.current = null
    sounds.init()
    sounds.setCrowd(crowdEnabled)
    keysRef.current.clear()
    controller.reset()
    setRedScore(0)
    setBlueScore(0)
    adaptive.reset()
    clockRef.current = new MatchClock()
    resetPositions(0, rival, (run?.car ?? preference).chassis)
    setGameState('playing')
  }

  const pauseGame = useCallback(() => {
    if (gameState !== 'playing' && gameState !== 'goal') return
    pausedStateRef.current = gameState
    matchRef.current.pendingBoost = false
    keysRef.current.clear()
    boostRequestedRef.current = false
    sounds.pause()
    controller.reset()
    setGameState('paused')
  }, [controller, gameState, sounds])

  const resumeGame = useCallback(() => {
    keysRef.current.clear()
    boostRequestedRef.current = false
    controller.reset()
    if (!endSequenceRef.current) sounds.setCrowd(crowdEnabled)
    setGameState(pausedStateRef.current)
  }, [controller, crowdEnabled, sounds])

  const pollController = useEffectEvent((timestamp: number, dt: number) => {
    let pads: (Gamepad | null)[] = []
    try { pads = [...navigator.getGamepads?.() ?? []] } catch { /* Keyboard remains available. */ }
    const dialog = controllerDialog(rootRef.current)
    const screen = dialog ? `menu:bumper-ball:${gameState}`
      : gameState === 'playing' && !endSequenceRef.current ? 'flight' : gameState
    const focused = document.hasFocus() && document.visibilityState !== 'hidden'
    const input = controller.sample(pads, screen, timestamp, focused)
    controllerInputRef.current = input.flight
    if (input.connected !== controllerConnected) setControllerConnected(input.connected)
    if (input.disconnected) { pauseGame(); return false }
    if (!focused) return false

    const buttons = controller.layout.buttons
    brakeRef.current = input.held.includes(buttons.tether)
    const pressed = (button: number) => input.pressed.includes(button)
    if (dialog) {
      if (gameState === 'paused' && (pressed(buttons.back) || pressed(buttons.pause))) resumeGame()
      else if (pressed(buttons.back)) controlDialog(dialog, 'back')
      else if (pressed(buttons.confirm)) controlDialog(dialog, 'confirm')
      else if (input.navigation) controlDialog(dialog, input.navigation)
      scrollDialog(dialog, input.scroll * 450 * dt)
      return false
    }
    if (pressed(buttons.pause)) { pauseGame(); return false }
    if (pressed(buttons.confirm)) {
      const replay = matchRef.current.highlights
      if (replay.playing) replay.elapsed = replay.duration
      else if (gameState === 'playing' && !endSequenceRef.current) boostRequestedRef.current = true
    }
    return true
  })

  useEffect(() => {
    if (gameState === 'playing' || gameState === 'goal') canvasRef.current?.focus({ preventScroll: true })
  }, [gameState])

  useEffect(() => () => sounds.dispose(), [sounds])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    const hud = hudRef.current?.getContext('2d')
    if (!ctx || !hud) return

    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let needsRedraw = true
    let dpr = 1
    const resize = () => {
      adaptive.suspend()
      dpr = window.devicePixelRatio || 1
      const width = window.innerWidth, height = window.innerHeight
      // Assigning even the same dimensions clears the backing surface. Keep
      // the last frame intact when a menu, score or controller state changes.
      const world = worldSize(width, height, dpr, adaptive.reduced)
      if (canvas.width !== world.width) canvas.width = world.width
      if (canvas.height !== world.height) canvas.height = world.height
      if (hud.canvas.width !== width) hud.canvas.width = width
      if (hud.canvas.height !== height) hud.canvas.height = height
      viewportSizeRef.current = { width, height }
      needsRedraw = true
    }
    resize()
    window.addEventListener('resize', resize)

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const key = e.key.toLowerCase()
      sounds.init()

      if (e.key === 'Escape') {
        e.preventDefault()
        if (tournament) pauseGame()
        else onExit()
        return
      }

      if (key === 'p') {
        e.preventDefault()
        if (!e.repeat) {
          if (gameState === 'paused') resumeGame()
          else pauseGame()
        }
        return
      }
      if (key === ' ' && gameState === 'goal') {
        e.preventDefault()
        const replay = matchRef.current.highlights
        if (!e.repeat && replay.playing) replay.elapsed = replay.duration
        return
      }
      if (key === ' ' && gameState === 'playing') {
        e.preventDefault()
        if (!e.repeat && !keysRef.current.has(key) && !endSequenceRef.current) boostRequestedRef.current = true
        keysRef.current.add(key)
        return
      }
      if (gameState === 'playing' && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', 'shift'].includes(key)) {
        e.preventDefault()
        keysRef.current.add(key)
      }
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase())
    }
    const handleBlur = () => { keysRef.current.clear(); controller.reset(); pauseGame() }
    const handleFocus = () => controller.reset()
    const handleVisibility = () => { if (document.visibilityState === 'hidden') handleBlur(); else handleFocus() }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    window.addEventListener('focus', handleFocus)
    document.addEventListener('visibilitychange', handleVisibility)

    let lastTime = performance.now()
    let animationId: number

    const update = (dt: number) => {
      if (gameState !== 'playing' && gameState !== 'goal') return

      const match = matchRef.current
      const { vehicle1, vehicle2, ball, appearance, goals, boost, ai, highlights } = match
      const clock = clockRef.current

      // Match end sequence: play a quick explosion event before showing Game Over.
      if (endSequenceRef.current) {
        const endSeq = endSequenceRef.current
        endSeq.msLeft -= dt * 1000
        const drag = Math.pow(.98, dt * 60)
        for (const p of endSeq.particles) {
          p.life -= dt * 1000
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.vx *= drag
          p.vy *= drag
          p.vy += 220 * dt
        }
        endSeq.particles = endSeq.particles.filter(p => p.life > 0)

        for (const r of endSeq.rings) {
          r.life -= dt * 1000
          r.r += r.dr * dt
        }
        endSeq.rings = endSeq.rings.filter(r => r.life > 0)

        if (endSeq.msLeft <= 0) {
          endSequenceRef.current = null
          if (tournament) {
            setTournament(finishRound(tournament, blueScore, redScore))
            setGameState('tournament')
          } else setGameState('gameOver')
        }
        return
      }

      const seconds = Math.ceil(clock.remaining / 1000)
      const wasOvertime = clock.overtime
      if (gameState === 'playing') {
        dt = clock.advance(dt, redScore === blueScore)
        if (dt <= 0) {
          const explodedSides = new Set<'left' | 'right'>()
          explodedSides.add(redScore > blueScore ? 'right' : 'left')

          const particles: ExplosionParticle[] = []
          const rings: ExplosionRing[] = []
          const spawnExplosion = (x: number, y: number, side: 'left' | 'right') => {
            const palette = side === 'left'
              ? [CPU_ROSTER[ai.opponent].color, COLORS.brass, COLORS.cream]
              : [car.paint.body, car.paint.trim, COLORS.cream]
            const count = 90
            for (let i = 0; i < count; i++) {
              const a = Math.random() * Math.PI * 2
              const sp = 120 + Math.random() * 380
              const ttl = 650 + Math.random() * 550
              particles.push({
                x,
                y,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp - 60,
                life: ttl,
                ttl,
                r: 1.5 + Math.random() * 2.2,
                color: palette[Math.floor(Math.random() * palette.length)],
              })
            }
            rings.push({ x, y, r: 10, dr: 420, life: 420, ttl: 420, color: palette[0] })
            rings.push({ x, y, r: 18, dr: 520, life: 520, ttl: 520, color: 'rgba(255,255,255,0.9)' })
          }

          if (explodedSides.has('left')) spawnExplosion(vehicle1.pos.x, vehicle1.pos.y, 'left')
          if (explodedSides.has('right')) spawnExplosion(vehicle2.pos.x, vehicle2.pos.y, 'right')

          sounds.pause()
          sounds.explosion()
          endSequenceRef.current = { msLeft: 1200, explodedSides, particles, rings }
          return
        }
      }

      // Goal celebration pause
      if (gameState === 'goal') {
        if (highlights.playing) {
          highlights.elapsed += dt * 1000
          if (highlights.elapsed < highlights.duration) return
          highlights.playing = false
        } else {
          settleVehicleAppearance(appearance.left, dt)
          settleVehicleAppearance(appearance.right, dt)
          goalCelebrationRef.current -= dt * 1000
          ball.pos.x += ball.vel.x * dt
          ball.pos.y += ball.vel.y * dt
          resolveFieldBoundary(ball, ball.radius, goals, 0.3)
          ball.vel.x *= Math.exp(-5 * dt)
          ball.vel.y *= Math.exp(-5 * dt)
          rollBall(match, dt)
          if (goalCelebrationRef.current > 0) return
          if (!motion.matches && highlights.start(clock.overtime)) return
        }
        if (clock.remaining > 0 || redScore === blueScore) resetPositions(redScore + blueScore)
        else scoredGoalRef.current = null
        setGameState('playing')
        return
      }

      // Keyboard and controller share the same steering and acceleration limits.
      const input = controllerInputRef.current
      const left = keysRef.current.has('arrowleft') || keysRef.current.has('a')
      const right = keysRef.current.has('arrowright') || keysRef.current.has('d')
      const turn = left || right ? Number(right) - Number(left) : input.turn
      const forward = Math.max(Number(keysRef.current.has('arrowup') || keysRef.current.has('w')), input.thrust)
      const reverse = Math.max(Number(keysRef.current.has('arrowdown') || keysRef.current.has('s')), input.reverse)
      const brake = keysRef.current.has('shift') || brakeRef.current
      const goal = driveMatch(match, { turn, forward, reverse, brake, boost: boostRequestedRef.current }, dt, sounds)
      boostRequestedRef.current = false
      const next = Math.ceil(clock.remaining / 1000)
      const cue = !wasOvertime && clock.overtime ? 0
        : next !== seconds && (next === 30 || next > 0 && next <= 5) ? next : undefined
      if (cue !== undefined) sounds.clockCue(cue)
      sounds.engine(
        { speed: Math.hypot(vehicle2.vel.x, vehicle2.vel.y), throttle: Math.max(forward, reverse * 0.5), boosting: boost.activeRemaining > 0 },
        { speed: Math.hypot(vehicle1.vel.x, vehicle1.vel.y), throttle: match.computerDriving ? 0.75 : 0, boosting: ai.boost.activeRemaining > 0 },
        vehicle1.pos.x - vehicle2.pos.x, vehicle1.pos.y - vehicle2.pos.y,
      )
      if (goal) {
        sounds.silenceEngine()
        boost.activeRemaining = 0
        ai.boost.activeRemaining = 0
        boostRequestedRef.current = false
        scoredGoalRef.current = goal
        match.impact = null
        const playerScored = goal.side === 'left'
        if (playerScored) setBlueScore(score => score + 1)
        else setRedScore(score => score + 1)
        sounds.goal(playerScored)
        goalCelebrationRef.current = CELEBRATION_MS
        setGameState('goal')
      }
    }

    const draw = () => {
      const { width, height } = viewportSizeRef.current
      ctx.fillStyle = INK
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      const match = matchRef.current
      const { goals, highlights } = match
      const clock = clockRef.current
      const replay = highlights.frame
      const scene = replay ?? match
      const { vehicle1, vehicle2: player, ball, bumpers, appearance, impact } = scene
      const scoring = scoredGoalRef.current
      const elapsed = scoring && !replay ? CELEBRATION_MS - goalCelebrationRef.current : 0
      const visualTime = scene.tick / 60 + elapsed / 1000
      const baseZoom = Math.max(1, Math.min(width / BASE_VIEWPORT.width, height / BASE_VIEWPORT.height))
      const shot = replay && highlights.framing(width, height, baseZoom)
      const zoom = shot ? shot.zoom : baseZoom * (motion.matches ? 1 : match.zoom)
      const nearby = impact ? Math.max(0, 1 - Math.hypot(impact.x - player.pos.x, impact.y - player.pos.y) / 440) : 0
      const shake = !motion.matches && impact && !scoring && !endSequenceRef.current
        ? Math.max(0, 1 - impact.age / .16) * impact.strength * 3 * nearby : 0
      ctx.save()
      const sx = zoom * canvas.width / width, sy = zoom * canvas.height / height
      ctx.translate(canvas.width / 2, canvas.height / 2)
      ctx.scale(sx, sy)
      // Fit the net during the celebration and the whole shot during a replay.
      const focus = scoring?.pos
      const marginX = Math.max(0, width / (2 * zoom) - 125)
      const marginY = Math.max(0, height / (2 * zoom) - 165)
      const cameraX = focus ? Math.max(focus.x - marginX, Math.min(focus.x + marginX, player.pos.x)) : player.pos.x
      const cameraY = focus ? Math.max(focus.y - marginY, Math.min(focus.y + marginY, player.pos.y)) : player.pos.y
      ctx.translate(
        -snapCamera((shot?.x ?? cameraX) - shake * Math.sin(111 * visualTime) / zoom, sx),
        -snapCamera((shot?.y ?? cameraY) - shake * Math.cos(89 * visualTime) / zoom, sy),
      )

      drawCourt(ctx, goals)
      for (const goal of goals) drawGoal(ctx, goal)
      drawMarks(ctx, match.marks, scene.tick, motion.matches)
      for (const bumper of bumpers) drawBumper(ctx, bumper)
      if (!scoring && !endSequenceRef.current) drawDriveCues(ctx, match)
      drawBall(ctx, ball, scene.axis, scene.spin)
      for (const vehicle of [vehicle1, player]) {
        if (!endSequenceRef.current?.explodedSides.has(vehicle.side)) {
          const blue = vehicle === player
          const boosting = replay ? blue ? replay.blueBoost : replay.redBoost
            : (blue ? match.boost : match.ai.boost).activeRemaining > 0
          const pose = blue && !replay ? { ...player, angle: player.angle + match.pendingTurn } : vehicle
          const compression = impact && impact.side === vehicle.side ? Math.max(0, 1 - impact.age / .14) * impact.strength : 0
          drawVehicle(ctx, pose, visualTime, appearance[vehicle.side], boosting && !endSequenceRef.current, compression, match.ai.opponent, car)
        }
      }

      if (impact && !endSequenceRef.current) drawContact(ctx, impact)

      // Match end explosions
      if (endSequenceRef.current) {
        const endSeq = endSequenceRef.current

        // Rings
        for (const r of endSeq.rings) {
          const a = Math.max(0, r.life / r.ttl)
          ctx.save()
          ctx.globalAlpha = 0.7 * a
          ctx.strokeStyle = r.color
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2)
          ctx.stroke()
          ctx.restore()
        }

        // Particles
        for (const p of endSeq.particles) {
          const a = Math.max(0, p.life / p.ttl)
          ctx.save()
          ctx.globalAlpha = a
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }

      for (const goal of goals) {
        const scored = scoring === goal && (!replay || replay.tick === match.tick)
        drawGoalFrame(ctx, goal, elapsed / 1000, scored, ball)
      }
      ctx.restore()

      hud.clearRect(0, 0, width, height)
      const button = controllerConnected ? controllerButtonLabel(controller.layout.buttons.confirm) : 'SPACE'
      if (!replay && !endSequenceRef.current) {
        drawLights(hud, width, height, clock, scoring?.side, elapsed, motion.matches)
      }
      drawInstruments(hud, width, height, zoom, match, redScore, blueScore, clock.remaining, button,
        !scoring && !endSequenceRef.current && (clock.remaining > 0 || redScore === blueScore), clock.overtime)
      if (replay) drawReplayLabel(hud, width, height, button, highlights.elapsed / highlights.duration)
      else if (scoring) drawGoalCelebration(hud, width, height, scoring.side === 'left', elapsed, clock.overtime, match.ai.opponent)
    }

    const gameLoop = (time: number) => {
      const dt = Math.max(0, Math.min((time - lastTime) / 1000, 0.1))
      lastTime = time

      if (!pollController(time, dt)) sounds.silenceEngine()
      else if (dt > 0) update(dt)
      if (dpr !== (window.devicePixelRatio || 1)) resize()
      if (gameState !== 'playing' || !document.hasFocus() || document.hidden) adaptive.suspend()
      else if (!adaptive.reduced && adaptive.observe(time)) resize()
      // Menus keep polling input, but their frozen backdrop needs no animation
      // or repeated blur compositing. A viewport change still repaints it.
      if (needsRedraw || gameState === 'playing' || gameState === 'goal') {
        draw()
        needsRedraw = false
      }

      animationId = requestAnimationFrame(gameLoop)
    }

    // Paint transitions immediately, including a fresh match after Game Over.
    draw()
    needsRedraw = false
    animationId = requestAnimationFrame(gameLoop)

    return () => {
      cancelAnimationFrame(animationId)
      sounds.silenceEngine()
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
      window.removeEventListener('focus', handleFocus)
      document.removeEventListener('visibilitychange', handleVisibility)
    }
  }, [adaptive, gameState, controller, controllerConnected, pauseGame, resumeGame, resetPositions, onExit, redScore, blueScore, tournament, car, sounds])

  return (
    <div ref={rootRef} data-controller-connected={controllerConnected} className="relative w-screen h-screen overflow-hidden bg-black"
      onPointerDown={() => sounds.init()}
      onPointerMove={event => {
        // Only actual mouse movement takes over selection. A parked pointer
        // must not undo keyboard/controller navigation or focus a new menu.
        if (event.pointerType !== 'mouse' || event.buttons !== 0) return
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.bumper-button')
        if (button && !button.disabled && button !== document.activeElement) button.focus({ preventScroll: true })
      }}>
      <canvas ref={canvasRef} tabIndex={0} aria-label="Bumper Ball arena" className="game-world block w-full h-full outline-none" />
      <canvas ref={hudRef} aria-hidden="true" className="game-hud absolute inset-0 pointer-events-none" />
      {(gameState === 'playing' || gameState === 'goal') && <EnableSound playback={sounds.playback} target={canvasRef} className="game-enable-sound bumper-enable-sound" />}

      {!tournament && (gameState === 'garage' || gameState === 'tournamentGarage') && (
        <Garage car={car} onClose={closeGarage} onApply={choice => {
          setCar(choice)
          saveCar(choice)
          closeGarage()
        }} />
      )}

      {gameState === 'tournament' && draw && (
        <TournamentBoard draw={draw} run={tournament} car={car} onStart={startGame} onGarage={() => setGameState('tournamentGarage')}
          onMenu={leaveTournament} onWithdraw={withdraw} />
      )}

      {gameState === 'withdraw' && (
        <KeyboardDialog confirmation label="Withdraw from tournament" focusKey="bumper-withdraw"
          onClose={() => setGameState(returnAfterCancel)} className="bumper-overlay">
          <div className="bumper-menu">
            <h2 className="bumper-dialog-title">Withdraw?</h2>
            <p className="bumper-tagline">You’ll lose this run and return to the main menu.</p>
            <div className="flex flex-col gap-3">
              <button className="bumper-button" onClick={() => setGameState(returnAfterCancel)}>Stay in tournament</button>
              <button className="bumper-button bumper-button-secondary" onClick={leaveTournament}>Withdraw</button>
            </div>
          </div>
        </KeyboardDialog>
      )}

      {/* Menu */}
      {gameState === 'menu' && (
        <KeyboardDialog label="Bumper Ball" focusKey="bumper-menu" onClose={onExit} className="game-entry entry-bumper">
          <GameCover theme="bumper" menu />
          <div className="entry-content">
            <p className="bumper-eyebrow">Three-minute matches</p>
            <h1>BUMPER BALL</h1>
            <p className="bumper-tagline">Small cars. Questionable manners.</p>
            <div className="entry-actions">
              <button className="bumper-button entry-primary" onClick={() => startGame()}>Quick game</button>
              <button className="bumper-button" onClick={() => { setDraw(drawRivals()); setGameState('tournament') }}>Tournament</button>
              <button className="bumper-button garage-open" aria-label="Garage"
                title={`${car.chassis.name} · ${car.paint.name}`} onClick={() => setGameState('garage')}>
                <CarPreview car={car} /> Garage
              </button>
              <button className="bumper-button" onClick={onExit}>Back</button>
            </div>
            <div className="bumper-rivals" role="radiogroup" aria-label="CPU opponent">
              <span>CPU</span>
              {OPPONENTS.map(name => <button key={name} role="radio" aria-checked={name === opponent}
                className="bumper-button" onClick={() => {
                  setOpponent(name)
                  rootRef.current?.querySelector<HTMLButtonElement>('.entry-primary')?.focus()
                }}>{name}</button>)}
            </div>
            <CpuRival opponent={opponent} />
            <div className="bumper-help">
              {controllerConnected ? <div className="bumper-controls">
                <p>{controllerTurnLabel(controller.layout)}</p>
                <p>{controllerButtonLabel(controller.layout.buttons.thrust)} forward · {controllerButtonLabel(controller.layout.buttons.reverse)} reverse</p>
                <p>{controllerButtonLabel(controller.layout.buttons.confirm)} boosts · {controllerButtonLabel(controller.layout.buttons.tether)} slides · {controllerButtonLabel(controller.layout.buttons.pause)} pauses</p>
              </div> : <div className="bumper-controls">
                <p className="entry-recommendation">Use a controller for finer steering.</p>
                <p>Arrow keys / WASD to drive · P to pause</p>
                <p>Space to boost · Hold Shift to slide</p>
              </div>}
              <p className="mt-3"><span className="bumper-blue">You’re on blue.</span> Aim for the <span className="bumper-red">red goal.</span> Ties go to golden goal.</p>
              <p className="mt-2">{controllerConnected
                ? `Stick / D-pad · Choose · ${controllerButtonLabel(controller.layout.buttons.confirm)} · Play · ${controllerButtonLabel(controller.layout.buttons.back)} · Back`
                : 'Press Esc to exit'}</p>
            </div>
          </div>
        </KeyboardDialog>
      )}

      {/* Paused */}
      {gameState === 'paused' && (
        <KeyboardDialog label="Bumper Ball paused" focusKey="bumper-paused" onClose={tournament ? resumeGame : onExit} className="bumper-overlay">
          <div className="bumper-menu">
            <p className="bumper-eyebrow">{tournament
              ? `TOURNAMENT / ${MATCH_NAMES[tournament.scores.length].toUpperCase()}`
              : 'BUMPER BALL / TIME OUT'}</p>
            <h2 className="bumper-dialog-title">PAUSED</h2>
            <p className="bumper-tagline">{controllerConnected
              ? `${controllerButtonLabel(controller.layout.buttons.pause)} / ${controllerButtonLabel(controller.layout.buttons.back)} · Resume`
              : tournament ? 'Press P or Esc to resume' : 'Press P to resume • Press Esc to exit'}</p>
            <div className="flex flex-col gap-3">
              <button
                onClick={resumeGame}
                className="menu-button bumper-button"
              >
                Resume
              </button>
              <button
                onClick={tournament ? withdraw : onExit}
                className="menu-button bumper-button bumper-button-secondary"
              >
                {tournament ? 'Withdraw' : 'Back'}
              </button>
              <button
                className="menu-button bumper-button bumper-button-secondary"
                aria-pressed={crowdEnabled}
                onClick={() => setCrowdEnabled(!crowdEnabled)}
              >
                Crowd sounds {crowdEnabled ? 'on' : 'off'}
              </button>
              {music.controls && <MusicControls {...music.controls} rowClassName="menu-music-volume" buttonClassName="menu-button bumper-button bumper-button-secondary" />}
            </div>
          </div>
        </KeyboardDialog>
      )}

      {/* Game Over */}
      {gameState === 'gameOver' && (
        <KeyboardDialog label="Bumper Ball game over" focusKey="bumper-game-over" onClose={onExit} className="bumper-overlay">
          <div className="bumper-menu">
            <p className="bumper-eyebrow">BUMPER BALL / FULL TIME</p>
            <h2 className="bumper-dialog-title">GAME OVER</h2>
            <p
              className={`text-2xl mb-6 ${
                redScore === blueScore ? 'bumper-cream' : redScore > blueScore ? 'bumper-red' : 'bumper-blue'
              }`}
            >
              {redScore > blueScore ? 'RED WINS!' : 'BLUE WINS!'}
            </p>
            <div className="bumper-final-score" aria-label={`Final Score: red ${redScore}, blue ${blueScore}`}>
              <span className="bumper-red"><small>RED / {CPU_ROSTER[opponent].name.toUpperCase()}</small>{redScore}</span>
              <span className="bumper-score-divider">:</span>
              <span className="bumper-blue"><small>BLUE / YOU</small>{blueScore}</span>
            </div>
            <div className="flex flex-col gap-3">
              {['Play Again', 'Main Menu', 'Back'].map((label, i) => (
                <button
                  key={label}
                  onClick={() => {
                    if (i === 0) startGame()
                    else if (i === 1) setGameState('menu')
                    else onExit()
                  }}
                  className={`menu-button bumper-button ${i > 0 ? 'bumper-button-secondary' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </KeyboardDialog>
      )}
    </div>
  )
}

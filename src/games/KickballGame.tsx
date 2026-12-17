import { useEffect, useEffectEvent, useRef, useState, useCallback } from 'react'
import { createControllerReader } from './hardVacuum/controllerInput'
import { controllerButtonLabel, controllerTurnLabel } from './hardVacuum/controllerLayouts'
import { controllerDialog, controlDialog, scrollDialog } from './hardVacuum/controllerUi'
import { neutralController } from './hardVacuum/flightInput'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { FIELD, CENTER, BALL_RADIUS, createArena, resolveFieldBoundary, stepPhysics } from './bumperBall/physics'
import type { Ball, Bumper, Goal, Vehicle } from './bumperBall/physics'
import { advanceComputerBoost, createAiMemory, driveComputer } from './bumperBall/ai'
import { createBoost, startBoost, updateBoost } from './bumperBall/boost'
import { createVehicleAppearance, settleVehicleAppearance, stepVehicleAppearance } from './bumperBall/appearance'
import { BumperMotorSound } from './bumperBall/motorSound'
import type { MotorDrive } from './bumperBall/motorSound'

import { COLORS, DISPLAY_FONT, INK, drawCourt, drawGoal, drawGoalFrame, drawBumper, drawBall, drawVehicle, drawScoreboard, drawBoostMeter } from './bumperBall/render'
import type { Vector3 } from './bumperBall/render'
import { GameCover } from '../arcade/GameCover'
import { useGameMusic } from '../music/useGameMusic'
import { MusicControls } from '../music/MusicControls'
import type { MusicChannel } from '../music/musicChannel'

/** The song Bumper Ball plays (docs/music.md), a file in public/music/songs, or null for none yet. It plays through
 * the match and goals, and is turned down while paused and in the menus. */
const BUMPER_BALL_SONG: string | null = null

type GameState = 'menu' | 'playing' | 'paused' | 'goal' | 'gameOver'

// World coordinates stay fixed; resizing only changes the camera's view and zoom.
const BASE_VIEWPORT = { width: 1280, height: 800 } as const

// Sound system
class SoundSystem {
  private ctx: AudioContext | null = null
  private motor: BumperMotorSound | null = null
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
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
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

  kick() {
    if (!this.ctx) return
    const osc = this.ctx.createOscillator()
    const gain = this.ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(150, this.ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.15)
    gain.gain.setValueAtTime(0.3, this.ctx.currentTime)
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

  goal() {
    if (!this.ctx) return
    // Epic triumphant fanfare with bass hit
    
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
    
    // Rising triumphant chord
    const freqs = [523, 659, 784, 1047] // C5, E5, G5, C6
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

  silenceEngine() {
    this.motor?.silence()
  }

  dispose() {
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
  const MATCH_TIME_MS = 3 * 60 * 1000
  const [gameState, setGameState] = useState<GameState>('menu')
  const [redScore, setRedScore] = useState(0)  // Left side (computer)
  const [blueScore, setBlueScore] = useState(0) // Right side (player)
  const [controller] = useState(createControllerReader)
  const [controllerConnected, setControllerConnected] = useState(false)
  const controllerInputRef = useRef(neutralController())
  const boostRef = useRef(createBoost())
  const boostRequestedRef = useRef(false)
  const appearanceRef = useRef({ left: createVehicleAppearance(), right: createVehicleAppearance() })
  const pausedStateRef = useRef<'playing' | 'goal'>('playing')

  const timeLeftMsRef = useRef(MATCH_TIME_MS)

  type ExplosionParticle = { x: number; y: number; vx: number; vy: number; life: number; ttl: number; r: number; color: string }
  type ExplosionRing = { x: number; y: number; r: number; dr: number; life: number; ttl: number; color: string }
  const endSequenceRef = useRef<{
    msLeft: number
    explodedSides: Set<'left' | 'right'>
    particles: ExplosionParticle[]
    rings: ExplosionRing[]
  } | null>(null)

  const vehicle1Ref = useRef<Vehicle>({
    pos: { x: CENTER.x - 150, y: CENTER.y },
    vel: { x: 0, y: 0 },
    angle: 0,
    wheelAngle: 0,
    side: 'left',
  })

  const vehicle2Ref = useRef<Vehicle>({
    pos: { x: CENTER.x + 150, y: CENTER.y },
    vel: { x: 0, y: 0 },
    angle: Math.PI,
    wheelAngle: 0,
    side: 'right',
  })

  const ballRef = useRef<Ball>({
    pos: { ...CENTER },
    vel: { x: 0, y: 0 },
    radius: BALL_RADIUS,
  })

  const bumpersRef = useRef<Bumper[]>([])
  const goalsRef = useRef<Goal[]>([])
  const keysRef = useRef<Set<string>>(new Set())
  const viewportSizeRef = useRef({ width: 800, height: 600 })
  const soundsRef = useRef<SoundSystem>(new SoundSystem())
  const music = useGameMusic('bumper-ball', BUMPER_BALL_SONG), musicChannel = music.channel
  useEffect(() => {
    const sounds = soundsRef.current
    sounds.setMusic(musicChannel)
    return () => sounds.setMusic(null)
  }, [musicChannel])
  useEffect(() => { musicChannel.setMood(gameState === 'playing' || gameState === 'goal' ? 'playing' : 'paused') }, [musicChannel, gameState])
  const goalCelebrationRef = useRef(0)
  const lastScorerRef = useRef<'red' | 'blue'>('red')
  const goalFlashRef = useRef(0)
  const scoredGoalRef = useRef<Goal['side'] | null>(null)

  const ballSpinAngleRef = useRef(0)
  const ballSpinAxisRef = useRef<Vector3>({ x: 0, y: 1, z: 0 })

  const ai1Ref = useRef(createAiMemory())

  const generateField = useCallback(() => {
    const { bumpers, goals } = createArena()
    bumpersRef.current = bumpers
    goalsRef.current = goals
  }, [])

  const resetPositions = useCallback(() => {
    ai1Ref.current = createAiMemory()
    boostRef.current = createBoost()
    boostRequestedRef.current = false
    const { x: centerX, y: centerY } = CENTER
    appearanceRef.current = { left: createVehicleAppearance(), right: createVehicleAppearance() }
    scoredGoalRef.current = null

    // Reset ball to center
    ballRef.current = {
      pos: { x: centerX, y: centerY },
      vel: { x: 0, y: 0 },
      radius: BALL_RADIUS,
    }

    // Reset vehicle positions - each on their own side
    // Left vehicle (red) - computer opponent, attacks the blue goal.
    vehicle1Ref.current = {
      pos: { x: centerX - 150, y: centerY },
      vel: { x: 0, y: 0 },
      angle: 0, // Facing right
      wheelAngle: 0,
      side: 'left',
    }
    
    // Right vehicle (blue) - player, attacks the red goal.
    vehicle2Ref.current = {
      pos: { x: centerX + 150, y: centerY },
      vel: { x: 0, y: 0 },
      angle: Math.PI, // Facing left
      wheelAngle: 0,
      side: 'right',
    }
  }, [])

  const startGame = useCallback(() => {
    soundsRef.current.init()
    keysRef.current.clear()
    controller.reset()
    setRedScore(0)
    setBlueScore(0)
    timeLeftMsRef.current = MATCH_TIME_MS
    generateField()
    resetPositions()
    setGameState('playing')
  }, [MATCH_TIME_MS, controller, generateField, resetPositions])

  const pauseGame = useCallback(() => {
    if (gameState !== 'playing' && gameState !== 'goal') return
    pausedStateRef.current = gameState
    keysRef.current.clear()
    boostRequestedRef.current = false
    soundsRef.current.silenceEngine()
    controller.reset()
    setGameState('paused')
  }, [controller, gameState])

  const resumeGame = useCallback(() => {
    keysRef.current.clear()
    boostRequestedRef.current = false
    controller.reset()
    setGameState(pausedStateRef.current)
  }, [controller])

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
    if (gameState === 'playing' && !endSequenceRef.current && pressed(buttons.confirm)) boostRequestedRef.current = true
    return true
  })

  useEffect(() => {
    if (gameState === 'playing' || gameState === 'goal') canvasRef.current?.focus({ preventScroll: true })
  }, [gameState])

  useEffect(() => {
    generateField()
  }, [generateField])

  useEffect(() => {
    const sounds = soundsRef.current
    return () => sounds.dispose()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Fast Refresh can preserve a match created before computer boosts existed.
    ai1Ref.current.boost ??= createBoost()

    let needsRedraw = true
    const resize = () => {
      const width = window.innerWidth, height = window.innerHeight
      // Assigning even the same dimensions clears the backing surface. Keep
      // the last frame intact when a menu, score or controller state changes.
      if (canvas.width !== width) canvas.width = width
      if (canvas.height !== height) canvas.height = height
      viewportSizeRef.current = { width, height }
      needsRedraw = true
    }
    resize()
    window.addEventListener('resize', resize)

    const sounds = soundsRef.current

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const key = e.key.toLowerCase()
      sounds.init()

      if (e.key === 'Escape') {
        e.preventDefault()
        onExit()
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
      if (key === ' ' && gameState === 'playing') {
        e.preventDefault()
        if (!e.repeat && !keysRef.current.has(key) && !endSequenceRef.current) boostRequestedRef.current = true
        keysRef.current.add(key)
        return
      }
      if (gameState === 'playing' && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'].includes(key)) {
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

      // Match end sequence: play a quick explosion event before showing Game Over.
      if (endSequenceRef.current) {
        const endSeq = endSequenceRef.current
        endSeq.msLeft -= dt * 1000
        for (const p of endSeq.particles) {
          p.life -= dt * 1000
          p.x += p.vx * dt
          p.y += p.vy * dt
          p.vx *= 0.98
          p.vy *= 0.98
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
          setGameState('gameOver')
        }
        return
      }

      // Match timer pauses during goal celebration.
      if (gameState === 'playing') {
        timeLeftMsRef.current = Math.max(0, timeLeftMsRef.current - dt * 1000)
        if (timeLeftMsRef.current <= 0) {
          const explodedSides = new Set<'left' | 'right'>()
          if (redScore > blueScore) explodedSides.add('right')
          else if (blueScore > redScore) explodedSides.add('left')
          else {
            explodedSides.add('left')
            explodedSides.add('right')
          }

          const particles: ExplosionParticle[] = []
          const rings: ExplosionRing[] = []
          const spawnExplosion = (x: number, y: number, side: 'left' | 'right') => {
            const palette = side === 'left'
              ? [COLORS.red, COLORS.brass, COLORS.cream]
              : [COLORS.blue, '#bad3b0', COLORS.cream]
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

          const vehicle1 = vehicle1Ref.current
          const vehicle2 = vehicle2Ref.current
          if (explodedSides.has('left')) spawnExplosion(vehicle1.pos.x, vehicle1.pos.y, 'left')
          if (explodedSides.has('right')) spawnExplosion(vehicle2.pos.x, vehicle2.pos.y, 'right')

          sounds.silenceEngine()
          sounds.explosion()
          endSequenceRef.current = { msLeft: 1200, explodedSides, particles, rings }
          return
        }
      }

      const field = FIELD
      const vehicle1 = vehicle1Ref.current
      const vehicle2 = vehicle2Ref.current
      const ball = ballRef.current

      // Goal celebration pause
      if (gameState === 'goal') {
        settleVehicleAppearance(appearanceRef.current.left, dt)
        settleVehicleAppearance(appearanceRef.current.right, dt)
        goalCelebrationRef.current -= dt * 1000
        goalFlashRef.current = Math.max(0, goalFlashRef.current - dt * 2)
        
        // Let the scored ball settle against the net while the cars celebrate.
        ball.pos.x += ball.vel.x * dt
        ball.pos.y += ball.vel.y * dt
        resolveFieldBoundary(ball, ball.radius, goalsRef.current, 0.3)
        ball.vel.x *= Math.exp(-5 * dt)
        ball.vel.y *= Math.exp(-5 * dt)
        ballSpinAngleRef.current += Math.hypot(ball.vel.x, ball.vel.y) / ball.radius * dt
        if (goalCelebrationRef.current <= 0) {
          resetPositions()
          setGameState('playing')
        }
        return
      }
      
      const world = { field, vehicle1, vehicle2, ball, bumpers: bumpersRef.current, goals: goalsRef.current }
      const previous1 = { angle: vehicle1.angle, vel: { ...vehicle1.vel } }
      const previous2 = { angle: vehicle2.angle, vel: { ...vehicle2.vel } }
      const accel = 350
      const computerDriving = driveComputer(world, ai1Ref.current, dt)
      if (advanceComputerBoost(world, ai1Ref.current, dt)) sounds.boost()

      // Keyboard and controller share the same steering and acceleration limits.
      const input = controllerInputRef.current
      const left = keysRef.current.has('arrowleft') || keysRef.current.has('a')
      const right = keysRef.current.has('arrowright') || keysRef.current.has('d')
      const turn = left || right ? Number(right) - Number(left) : input.turn
      const forward = Math.max(Number(keysRef.current.has('arrowup') || keysRef.current.has('w')), input.thrust)
      const reverse = Math.max(Number(keysRef.current.has('arrowdown') || keysRef.current.has('s')), input.reverse)
      vehicle2.angle += turn * 4 * dt
      const drive = (forward - reverse * 0.5) * accel * dt
      vehicle2.vel.x += Math.cos(vehicle2.angle) * drive
      vehicle2.vel.y += Math.sin(vehicle2.angle) * drive

      if (boostRequestedRef.current) {
        if (startBoost(boostRef.current, vehicle2)) sounds.boost()
        boostRequestedRef.current = false
      }
      updateBoost(boostRef.current, vehicle2, dt)

      const goal = stepPhysics(world, dt, sounds)
      stepVehicleAppearance(appearanceRef.current.left, vehicle1, previous1, dt)
      stepVehicleAppearance(appearanceRef.current.right, vehicle2, previous2, dt)
      sounds.engine(
        { speed: Math.hypot(vehicle2.vel.x, vehicle2.vel.y), throttle: Math.max(forward, reverse * 0.5), boosting: boostRef.current.activeRemaining > 0 },
        { speed: Math.hypot(vehicle1.vel.x, vehicle1.vel.y), throttle: computerDriving ? 0.75 : 0, boosting: ai1Ref.current.boost.activeRemaining > 0 },
        vehicle1.pos.x - vehicle2.pos.x, vehicle1.pos.y - vehicle2.pos.y,
      )
      if (goal) {
        sounds.silenceEngine()
        boostRef.current.activeRemaining = 0
        ai1Ref.current.boost.activeRemaining = 0
        boostRequestedRef.current = false
        scoredGoalRef.current = goal.side
        goalFlashRef.current = 1.0

        if (goal.side === 'left') {
          // Ball went in the red goal - the blue player scored!
          setBlueScore(s => {
            const newScore = s + 1
            return newScore
          })
          lastScorerRef.current = 'blue'
        } else {
          // Ball went in the blue goal - the red computer scored!
          setRedScore(s => {
            const newScore = s + 1
            return newScore
          })
          lastScorerRef.current = 'red'
        }
        sounds.goal()
        goalCelebrationRef.current = 1500
        setGameState('goal')
        return
      }

      // Update ball spin so it visually rolls.
      // Rolling angular speed (no slip) is w = v / r, axis is perpendicular to velocity.
      const speedForSpin = Math.hypot(ball.vel.x, ball.vel.y)
      if (speedForSpin > 0.5) {
        const ax = -ball.vel.y
        const ay = ball.vel.x
        const al = Math.hypot(ax, ay)
        if (al > 0.0001) {
          ballSpinAxisRef.current = { x: ax / al, y: ay / al, z: 0 }
        }
        ballSpinAngleRef.current += (speedForSpin / Math.max(10, ball.radius)) * dt
      }
    }

    const draw = () => {
      const { width, height } = viewportSizeRef.current
      const visualTime = performance.now() / 1000
      ctx.fillStyle = INK
      ctx.fillRect(0, 0, width, height)

      // Keep the player exactly centered, including at the arena walls.
      // Enlarge the world on bigger screens without changing its geometry.
      // Smaller windows retain 1:1 scale; use one zoom factor to avoid stretching.
      const player = vehicle2Ref.current
      const zoom = Math.max(1, Math.min(width / BASE_VIEWPORT.width, height / BASE_VIEWPORT.height))
      ctx.save()
      ctx.translate(width / 2, height / 2)
      ctx.scale(zoom, zoom)
      ctx.translate(-player.pos.x, -player.pos.y)

      drawCourt(ctx, goalsRef.current)
      for (const goal of goalsRef.current) drawGoal(ctx, goal)
      for (const bumper of bumpersRef.current) drawBumper(ctx, bumper)
      drawBall(ctx, ballRef.current, ballSpinAxisRef.current, ballSpinAngleRef.current)
      for (const vehicle of [vehicle1Ref.current, vehicle2Ref.current]) {
        if (!endSequenceRef.current?.explodedSides.has(vehicle.side)) {
          const boost = vehicle.side === 'right' ? boostRef.current : ai1Ref.current.boost
          const boosting = boost.activeRemaining > 0 && !endSequenceRef.current
          drawVehicle(ctx, vehicle, visualTime, appearanceRef.current[vehicle.side], !!boosting)
        }
      }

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

      for (const goal of goalsRef.current) {
        drawGoalFrame(ctx, goal, visualTime, gameState === 'goal' && scoredGoalRef.current === goal.side)
      }
      ctx.restore()

      // The compact scoreboard stays independent of camera position and zoom.
      drawScoreboard(ctx, width, redScore, blueScore, timeLeftMsRef.current)
      drawBoostMeter(ctx, width, height, boostRef.current,
        controllerConnected ? controllerButtonLabel(controller.layout.buttons.confirm) : 'SPACE')
      if (gameState === 'goal') {
        const color = lastScorerRef.current === 'blue' ? COLORS.blue : COLORS.red
        const lift = Math.max(0, goalFlashRef.current) * 10
        ctx.save()
        ctx.textAlign = 'center'
        ctx.font = `bold 12px ${DISPLAY_FONT}`
        ctx.fillStyle = '#243e43ee'
        const bannerY = Math.max(148, height * 0.28)
        ctx.beginPath()
        ctx.roundRect(width / 2 - 130, bannerY - 66 - lift, 260, 90, 22)
        ctx.fill()
        ctx.fillStyle = color
        ctx.fillText(lastScorerRef.current === 'blue' ? 'NICELY BUMPED.' : 'THE LITTLE RASCAL.', width / 2, bannerY - 37 - lift)
        ctx.font = `900 42px ${DISPLAY_FONT}`
        ctx.fillStyle = COLORS.cream
        ctx.fillText('GOAL!', width / 2, bannerY - lift)
        ctx.restore()
      }
    }

    const gameLoop = (time: number) => {
      const dt = Math.min((time - lastTime) / 1000, 0.1)
      lastTime = time

      if (pollController(time, dt)) update(dt)
      else sounds.silenceEngine()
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
  }, [gameState, controller, controllerConnected, pauseGame, resumeGame, resetPositions, onExit, redScore, blueScore])

  return (
    <div ref={rootRef} data-controller-connected={controllerConnected} className="relative w-screen h-screen overflow-hidden bg-black"
      onPointerDown={() => soundsRef.current.init()}
      onPointerMove={event => {
        // Only actual mouse movement takes over selection. A parked pointer
        // must not undo keyboard/controller navigation or focus a new menu.
        if (event.pointerType !== 'mouse' || event.buttons !== 0) return
        const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.bumper-button')
        if (button && !button.disabled && button !== document.activeElement) button.focus({ preventScroll: true })
      }}>
      <canvas ref={canvasRef} tabIndex={0} aria-label="Bumper Ball arena" className="block w-full h-full outline-none" />

      {/* Menu */}
      {gameState === 'menu' && (
        <KeyboardDialog label="Bumper Ball" focusKey="bumper-menu" onClose={onExit} className="game-entry entry-bumper">
          <GameCover theme="bumper" menu />
          <div className="entry-content">
            <p className="bumper-eyebrow">Three-minute matches</p>
            <h1>BUMPER BALL</h1>
            <p className="bumper-tagline">Small cars. Questionable manners.</p>
            <div className="entry-actions">
              {['Play', 'Back'].map((label, i) => (
                <button
                  key={label}
                  onClick={() => {
                    if (i === 0) startGame()
                    else onExit()
                  }}
                  className={`bumper-button ${i === 0 ? 'entry-primary' : ''}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="bumper-help">
              {controllerConnected ? <div className="bumper-controls">
                <p>{controllerTurnLabel(controller.layout)}</p>
                <p>{controllerButtonLabel(controller.layout.buttons.thrust)} forward · {controllerButtonLabel(controller.layout.buttons.reverse)} reverse</p>
                <p>{controllerButtonLabel(controller.layout.buttons.confirm)} boosts · {controllerButtonLabel(controller.layout.buttons.pause)} pauses</p>
              </div> : <div className="bumper-controls">
                <p className="entry-recommendation">Use a controller for finer steering.</p>
                <p>Arrow keys / WASD to drive · P to pause</p>
                <p>Space to boost · 3-second cooldown</p>
              </div>}
              <p className="mt-3"><span className="bumper-blue">You are blue.</span> Aim for the <span className="bumper-red">red goal.</span> Highest score wins.</p>
              <p className="mt-2">{controllerConnected
                ? `Stick / D-pad · Choose · ${controllerButtonLabel(controller.layout.buttons.confirm)} · Play · ${controllerButtonLabel(controller.layout.buttons.back)} · Back`
                : 'Press Esc to exit'}</p>
            </div>
          </div>
        </KeyboardDialog>
      )}

      {/* Paused */}
      {gameState === 'paused' && (
        <KeyboardDialog label="Bumper Ball paused" focusKey="bumper-paused" onClose={onExit} className="bumper-overlay">
          <div className="bumper-menu">
            <p className="bumper-eyebrow">BUMPER BALL / TIME OUT</p>
            <h2 className="bumper-dialog-title">PAUSED</h2>
            <p className="bumper-tagline">{controllerConnected
              ? `${controllerButtonLabel(controller.layout.buttons.pause)} / ${controllerButtonLabel(controller.layout.buttons.back)} · Resume`
              : 'Press P to resume • Press Esc to exit'}</p>
            <div className="flex flex-col gap-3">
              <button
                onClick={resumeGame}
                className="menu-button bumper-button"
              >
                Resume
              </button>
              <button
                onClick={onExit}
                className="menu-button bumper-button bumper-button-secondary"
              >
                Back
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
              {redScore === blueScore ? 'TIE GAME!' : redScore > blueScore ? 'RED WINS!' : 'BLUE WINS!'}
            </p>
            <div className="bumper-final-score" aria-label={`Final Score: red ${redScore}, blue ${blueScore}`}>
              <span className="bumper-red"><small>RED</small>{redScore}</span><span className="bumper-score-divider">:</span><span className="bumper-blue"><small>BLUE / YOU</small>{blueScore}</span>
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

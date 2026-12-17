import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { FIELD, JEEP_MAX_HEALTH, JEEP_TUNING } from './urbanFire/types'
import type { ArmorUpgrade, Bullet, Debris, Helicopter, Jeep, RepairKit, Tank, Wall } from './urbanFire/types'
import { CrossingGame } from './urbanFire/crossing/CrossingGame'
import { ArmorSoundSystem } from './urbanFire/sound'
import { useGameMusic } from '../music/useGameMusic'
import { MusicControls } from '../music/MusicControls'
import { createStaticCityWalls } from './urbanFire/battlefield'
import { civilianCover, createCivilianVehicles, stepCivilianVehicles } from './urbanFire/civilianVehicles'
import { advanceRound, applyHit, launch, REPEAT_SECONDS, traceShot } from './urbanFire/combat'
import type { Hit } from './urbanFire/combat'
import { CITY } from './urbanFire/cityPlan'
import { driveJeep, steerJeep } from './urbanFire/driving'
import { closingImpactSpeed, createCollisionFeedback, stepCollisionFeedback } from './urbanFire/collisionFeedback'
import type { JeepCollisionContact } from './urbanFire/collisionFeedback'
import type { CivilianVehicle } from './urbanFire/civilianVehicles'
import { collectSupplies, createArmorUpgrade, createRepairKit, stepSupplyArrivals } from './urbanFire/supplies'
import { createHelicopterReinforcements, createTankReinforcements, stepHelicopterArrival, stepTankArrival, tankGrounded } from './urbanFire/reinforcements'
import { cityFor } from './urbanFire/cityView'
import { createNavigator } from './urbanFire/navigation'
import { createMission, MISSION_WAVES, missionTime, stepMission } from './urbanFire/mission'
import { createImpactDebris, stepImpactDebris } from './urbanFire/combatEffects'
import { aimTank, createContact, driveTank, flyHelicopter, observe } from './urbanFire/ai'
import { drawBattle } from './urbanFire/render'
import { createVehicleVisuals, stepVehicleVisuals, vehiclePose } from './urbanFire/appearance'
import { createControllerReader } from './hardVacuum/controllerInput'
import { neutralController } from './hardVacuum/flightInput'
import { controllerDialog, controlDialog, scrollDialog } from './hardVacuum/controllerUi'
import { KeyboardDialog } from './hardVacuum/KeyboardDialog'
import { GameCover } from '../arcade/GameCover'
import { controllerButtonLabel } from './hardVacuum/controllerLayouts'

/** The song Urban Fire plays (docs/music.md), a file in public/music/songs, or null for none yet. It starts on
 * deploying, and is turned down while paused and between missions. */
const URBAN_FIRE_SONG: string | null = null

type UrbanFireGameProps = { onExit: () => void }

export function UrbanFireGame({ onExit }: UrbanFireGameProps) {
  const [sounds] = useState(() => new ArmorSoundSystem())
  useEffect(() => sounds.prepare(), [sounds])
  const [crossing, setCrossing] = useState(() => new URLSearchParams(window.location.search).get('mission') === 'crossing')
  return crossing
    ? <CrossingGame sounds={sounds} onBack={() => setCrossing(false)} />
    : <Arcade sounds={sounds} onExit={onExit} onCrossing={() => setCrossing(true)} />
}

function Arcade({ onExit, sounds, onCrossing }: UrbanFireGameProps & { sounds: ArmorSoundSystem; onCrossing: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'paused' | 'gameOver' | 'victory'>('menu')
  const [score, setScore] = useState(0)
  const [wave, setWave] = useState(1)
  const [report,setReport]=useState({armor:JEEP_MAX_HEALTH,elapsed:0})
  const rootRef = useRef<HTMLDivElement>(null)
  const music = useGameMusic('urban-fire', URBAN_FIRE_SONG), musicChannel = music.channel
  useEffect(() => { sounds.setMusic(musicChannel); return () => sounds.setMusic(null) }, [sounds, musicChannel])
  useEffect(() => { musicChannel.setMood(gameState === 'playing' ? 'playing' : 'paused') }, [musicChannel, gameState])
  const [controller] = useState(() => createControllerReader())
  const controllerInputRef = useRef(neutralController())
  const [controllerConnected, setControllerConnected] = useState(false)
  const contactRef = useRef(createContact())
  const missionRef = useRef(createMission())
  const visualsRef = useRef(createVehicleVisuals())
  const collisionFeedbackRef = useRef(createCollisionFeedback())

  const jeepRef = useRef<Jeep>({
    pos: { x: 0, y: 0 },
    vel: { x: 0, y: 0 },
    angle: 0,
    health: JEEP_MAX_HEALTH,
    state: 'active',
    explodeTime: 0,
    wheelAngle: 0,
    hitFlash: 0,
  })
  const tanksRef = useRef<Tank[]>([])
  const helicoptersRef = useRef<Helicopter[]>([])
  const bulletsRef = useRef<Bullet[]>([])
  const wallsRef = useRef<Wall[]>([])
  const civilianVehiclesRef = useRef(createCivilianVehicles())
  const debrisRef = useRef<Debris[]>([])
  const effectSequenceRef = useRef(0)
  const repairKitsRef = useRef<RepairKit[]>([])
  const armorUpgradesRef = useRef<ArmorUpgrade[]>([])
  const keysRef = useRef<Set<string>>(new Set())
  const rafRef = useRef<number | null>(null)
  const lastTimeRef = useRef(0)

  const repeatRef = useRef(0)
  const battlefield = useCallback(() => ({
    jeep: jeepRef.current, tanks: tanksRef.current, helicopters: helicoptersRef.current,
    civilianVehicles: civilianVehiclesRef.current, walls: wallsRef.current,
  }), [])

  const spawnRepairKit = useCallback(() => {
    if (repairKitsRef.current.length) return
    const kit = createRepairKit(jeepRef.current.pos,
      [...wallsRef.current, ...civilianVehiclesRef.current.map(civilianCover)], armorUpgradesRef.current)
    if (kit) repairKitsRef.current = [kit]
  }, [])

  const createDebris = useCallback((x: number, y: number, count: number = 8, material:Debris['material']='metal',direction?:number) => {
    const particles=createImpactDebris(x,y,count,++effectSequenceRef.current,material,direction)
    debrisRef.current = [...debrisRef.current, ...particles].slice(-320)
  }, [])

  const spawnArmorUpgrade=useCallback((waveNum:number)=>{
    if(armorUpgradesRef.current.length)return
    const upgrade=createArmorUpgrade(waveNum,jeepRef.current.pos,
      [...wallsRef.current,...civilianVehiclesRef.current.map(civilianCover)],repairKitsRef.current)
    if(upgrade)armorUpgradesRef.current=[upgrade]
  },[])

  const generateWalls = useCallback(() => {
    // Permanent cover is immutable across deployments; only live cars reset.
    if(!wallsRef.current.length)wallsRef.current = createStaticCityWalls()
    civilianVehiclesRef.current = createCivilianVehicles()
  }, [])

  const spawnEnemies = useCallback((waveNum: number) => {
    const tanks=createTankReinforcements(waveNum,jeepRef.current.pos,
      [...wallsRef.current,...civilianVehiclesRef.current.map(civilianCover)])
    const helicopters=createHelicopterReinforcements(waveNum,jeepRef.current.pos,
      {width:canvasRef.current?.width||window.innerWidth,height:canvasRef.current?.height||window.innerHeight})

    tanksRef.current = tanks
    helicoptersRef.current = helicopters
  }, [])

  const resetJeep = useCallback(() => {
    jeepRef.current = {
      pos: { ...CITY.playerSpawn },
      vel: { x: 0, y: 0 },
      angle: -Math.PI / 2,
      health: JEEP_MAX_HEALTH,
      state: 'active',
      explodeTime: 0,
      wheelAngle: 0,
      hitFlash: 0,
    }
  }, [])

  const startGame = useCallback(() => {
    sounds.init()
    sounds.startEngine()
    keysRef.current.clear()
    controller.reset()
    contactRef.current = createContact()
    missionRef.current = createMission()
    generateWalls()
    resetJeep()
    visualsRef.current = createVehicleVisuals()
    collisionFeedbackRef.current = createCollisionFeedback()
    effectSequenceRef.current = 0
    bulletsRef.current = []
    debrisRef.current = []
    repairKitsRef.current = []
    armorUpgradesRef.current = []
    setScore(0)
    setWave(1)
    setReport({armor:JEEP_MAX_HEALTH,elapsed:0})
    spawnEnemies(1)
    spawnRepairKit()
    spawnArmorUpgrade(1)
    setGameState('playing')
  }, [generateWalls, resetJeep, spawnEnemies, spawnRepairKit, spawnArmorUpgrade, sounds, controller])

  useEffect(() => {
    if (gameState !== 'menu') return

    generateWalls()
    resetJeep()
    bulletsRef.current = []
    debrisRef.current = []
    repairKitsRef.current = []
    armorUpgradesRef.current = []
    if (tanksRef.current.length === 0 && helicoptersRef.current.length === 0) {
      spawnEnemies(1)
    }
  }, [gameState, generateWalls, resetJeep, spawnEnemies])

  const pauseGame = useCallback(() => {
    if (gameState !== 'playing') return
    keysRef.current.clear(); controller.reset(); sounds.stopEngine(); setGameState('paused')
  }, [gameState, controller, sounds])
  const resumeGame = useCallback(() => {
    keysRef.current.clear(); controller.reset(); sounds.startEngine(); setGameState('playing')
  }, [controller, sounds])
  const resolveHit = useCallback((hit: Hit, bullet: Bullet) => {
    const points = applyHit(hit, bullet)
    const { x, y } = hit.point
    if (points) setScore(score => score + points)
    if (hit.kind === 'actor' && hit.actor.state === 'exploding') {
      const actor = hit.actor
      createDebris(actor.pos.x, actor.pos.y, 'hitFlash' in actor ? 12 : 'health' in actor ? 10 : 8)
      if ('hitFlash' in actor) { sounds.play('death'); sounds.stopEngine() }
      else sounds.play('explosion',hit.point,jeepRef.current.pos)
    } else {
      createDebris(x, y, hit.kind === 'car' ? 3 : 4, hit.kind === 'wall' ? 'masonry' : 'metal',
        Math.atan2(-bullet.vel.y, -bullet.vel.x))
      sounds.play(hit.kind === 'actor' ? 'tankHit' : hit.kind === 'car' ? 'ricochet' : 'debris', hit.point, jeepRef.current.pos)
    }
  }, [createDebris, sounds])

  const fire = useCallback(() => {
    const field = battlefield(), { jeep } = field
    if (gameState !== 'playing' || jeep.state !== 'active') return
    const bullet = launch(jeep)
    const hit = traceShot(field, jeep.pos, bullet.pos, false)
    if (hit) resolveHit(hit, bullet)
    else bulletsRef.current.push(bullet)
    vehiclePose(visualsRef.current, jeep).recoil = 1
    sounds.play('shoot')
  }, [gameState, sounds, battlefield, resolveHit])

  const pollController = useEffectEvent((time: number, dt: number) => {
    let pads: (Gamepad | null)[] = []
    try { pads = [...navigator.getGamepads?.() ?? []] } catch { /* Keyboard remains available. */ }
    const dialog = controllerDialog(rootRef.current)
    const focused = document.hasFocus() && document.visibilityState !== 'hidden'
    const input = controller.sample(pads, dialog ? `menu:urban:${gameState}` : gameState === 'playing' ? 'flight' : gameState, time, focused)
    controllerInputRef.current = input.flight
    if (input.connected !== controllerConnected) setControllerConnected(input.connected)
    if (input.disconnected) { pauseGame(); return false }
    if (!focused) return false
    const buttons = controller.layout.buttons, pressed = (b: number) => input.pressed.includes(b)
    if (dialog) {
      if (gameState === 'paused' && (pressed(buttons.pause) || pressed(buttons.back))) resumeGame()
      else if (pressed(buttons.back)) controlDialog(dialog, 'back')
      else if (pressed(buttons.confirm)) controlDialog(dialog, 'confirm')
      else if (input.navigation) controlDialog(dialog, input.navigation)
      scrollDialog(dialog, input.scroll * 450 * dt)
      return false
    }
    if (pressed(buttons.pause)) { pauseGame(); return false }
    // Presses always fire immediately, including quick taps between frames.
    // Held fire repeats on simulation time and never crosses a menu boundary.
    if (pressed(buttons.confirm)) { fire(); repeatRef.current = REPEAT_SECONDS }
    else if (keysRef.current.has(' ') || input.held.includes(buttons.confirm)) {
      repeatRef.current -= dt
      if (repeatRef.current <= 0) { fire(); repeatRef.current += REPEAT_SECONDS }
    }
    return true
  })

  useEffect(() => {
    if (gameState === 'playing') canvasRef.current?.focus({ preventScroll: true })
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const key = e.key.toLowerCase()
      if (key === 'escape') { e.preventDefault(); sounds.stopEngine(); onExit(); return }
      if (key === 'p') { e.preventDefault(); if (!e.repeat) { if (gameState === 'paused') resumeGame(); else pauseGame() }; return }
      if (gameState !== 'playing') return
      if (['arrowleft','arrowright','arrowup','arrowdown','a','d','w','s',' '].includes(key)) {
        e.preventDefault()
        if (e.repeat) return
        keysRef.current.add(key)
        if (key === ' ') { fire(); repeatRef.current = REPEAT_SECONDS }
      }
    }
    const up = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase())
    const blur = () => { keysRef.current.clear(); controller.reset(); pauseGame() }
    const visibility = () => { if (document.visibilityState === 'hidden') blur(); else controller.reset() }
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', visibility)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); document.removeEventListener('visibilitychange', visibility) }
  }, [gameState, sounds, onExit, pauseGame, resumeGame, fire, controller])
  useEffect(() => () => sounds.stopEngine(), [sounds])

  const readFrameState = useEffectEvent(() => ({gameState,score,wave}))

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    let needsDraw=true
    let lastDrawState: string | undefined
    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
      needsDraw=true
    }

    resize()
    window.addEventListener('resize', resize)

    const rectCollision = (
      x: number,
      y: number,
      radius: number,
      rect: Wall,
    ): { pushX: number; pushY: number } | null => {
      if (x <= rect.x - radius || x >= rect.x + rect.width + radius ||
          y <= rect.y - radius || y >= rect.y + rect.height + radius) return null
      const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.width))
      const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.height))
      const dx = x - closestX
      const dy = y - closestY
      const dist = Math.hypot(dx, dy)

      if (dist < radius && dist > 0) {
        const overlap = radius - dist
        return {
          pushX: (dx / dist) * overlap,
          pushY: (dy / dist) * overlap,
        }
      }
      if (dist === 0) {
        const exits = [
          { pushX: rect.x - radius - x, pushY: 0 },
          { pushX: rect.x + rect.width + radius - x, pushY: 0 },
          { pushX: 0, pushY: rect.y - radius - y },
          { pushX: 0, pushY: rect.y + rect.height + radius - y },
        ].sort((a, b) => Math.hypot(a.pushX, a.pushY) - Math.hypot(b.pushX, b.pushY))
        return exits[0]
      }
      return null
    }

    const route = createNavigator(wallsRef.current)
    const city = cityFor(wallsRef.current)

    const update = (dt: number) => {
      const {gameState}=readFrameState()
      if (gameState !== 'playing') return

      const { width, height } = FIELD
      const jeep = jeepRef.current
      debrisRef.current = stepImpactDebris(debrisRef.current,dt)
      stepSupplyArrivals([...repairKitsRef.current,...armorUpgradesRef.current],dt)

      // Fairness: cap concurrent enemy bullets so difficulty stays readable.
      const maxEnemyBullets = 6
      let enemyBullets=0
      for(const bullet of bulletsRef.current)if(bullet.isEnemy)enemyBullets++

      if (jeep.state === 'exploding') {
        jeep.explodeTime -= dt * 1000
        if (jeep.explodeTime <= 0) {
          jeep.state = 'dead'
          sounds.stopEngine()
          setReport({armor:jeep.health,elapsed:missionRef.current.elapsed})
          setGameState('gameOver')
        }
        return
      }
      
      // Decay hit flash
      if (jeep.hitFlash > 0) {
        jeep.hitFlash -= dt * 1000
      }

      // Keyboard and controller share the same steering and acceleration limits.
      const input = controllerInputRef.current
      const turn = (Number(keysRef.current.has('arrowright') || keysRef.current.has('d')) - Number(keysRef.current.has('arrowleft') || keysRef.current.has('a'))) || input.turn
      const forward = keysRef.current.has('arrowup') || keysRef.current.has('w') ? 1 : input.thrust
      const reverse = keysRef.current.has('arrowdown') || keysRef.current.has('s') ? 1 : input.reverse
      const previousPosition={...jeep.pos},previousAngle=jeep.angle
      const collisionContacts:JeepCollisionContact[]=[]
      vehiclePose(visualsRef.current,jeep).steeringInput=turn
      sounds.setEngineSpeed(driveJeep(jeep,{turn,forward,reverse},dt), forward || reverse, vehiclePose(visualsRef.current,jeep).roughness)

      // Wall collision for jeep
      for (const wall of wallsRef.current) {
        const hit = rectCollision(jeep.pos.x, jeep.pos.y, JEEP_TUNING.collisionRadius, wall)
        if (hit) {
          const { pushX, pushY } = hit
          collisionContacts.push({body:wall,material:wall.impactMaterial??'masonry',
            speed:closingImpactSpeed(jeep.vel,{x:pushX,y:pushY})})
          jeep.pos.x += pushX
          jeep.pos.y += pushY
          jeep.vel.x *= JEEP_TUNING.collisionVelocityDamping
          jeep.vel.y *= JEEP_TUNING.collisionVelocityDamping
        }
      }

      // Battlefield bounds
      jeep.pos.x = Math.max(JEEP_TUNING.screenMargin, Math.min(width - JEEP_TUNING.screenMargin, jeep.pos.x))
      jeep.pos.y = Math.max(JEEP_TUNING.screenMargin, Math.min(height - JEEP_TUNING.screenMargin, jeep.pos.y))

      const cover=[...wallsRef.current,...civilianVehiclesRef.current.map(civilianCover)]
      observe(contactRef.current, jeep, [...tanksRef.current, ...helicoptersRef.current], cover, dt)
      tanksRef.current = tanksRef.current.filter(tank => {
        if (tank.state === 'exploding') { tank.explodeTime -= dt * 1000; return tank.explodeTime > 0 }
        if(tank.state==='incoming'){
          const traffic=[{pos:jeep.pos,radius:JEEP_TUNING.collisionRadius},
            ...tanksRef.current.filter(other=>other!==tank&&other.state!=='exploding').map(other=>({pos:other.pos,radius:28})),
            ...civilianVehiclesRef.current.map(car=>({pos:car.pos,radius:Math.hypot(car.length,car.width)/2}))]
          if(stepTankArrival(tank,dt,wallsRef.current,traffic))sounds.play('tankLanding',tank.pos,jeep.pos)
          if(!tankGrounded(tank))return true
        }
        const tankPreviousPosition={...tank.pos}
        if(tank.state==='active')driveTank(tank, tanksRef.current, contactRef.current, wallsRef.current, route, dt)
        // Physical contacts still constrain the tactical planner.
        for (const wall of wallsRef.current) {
          const hit = rectCollision(tank.pos.x, tank.pos.y, 28, wall)
          if (!hit) continue
          tank.pos.x += hit.pushX; tank.pos.y += hit.pushY
        }
        const dx = jeep.pos.x - tank.pos.x, dy = jeep.pos.y - tank.pos.y, dist = Math.hypot(dx, dy)
        if (dist > 0 && dist < 40) {
          const tankMotion=dt>0?{x:(tank.pos.x-tankPreviousPosition.x)/dt,y:(tank.pos.y-tankPreviousPosition.y)/dt}:{x:0,y:0}
          collisionContacts.push({body:tank,material:'armor',speed:closingImpactSpeed(jeep.vel,{x:dx,y:dy},tankMotion)})
          jeep.pos.x += dx / dist * (40 - dist); jeep.pos.y += dy / dist * (40 - dist)
        }
        const muzzle = tank.state==='active'?aimTank(tank, jeep, tanksRef.current, cover, dt):null
        if (muzzle && enemyBullets < maxEnemyBullets) {
          bulletsRef.current.push({ pos: muzzle, vel: { x: Math.cos(tank.turretAngle) * 250, y: Math.sin(tank.turretAngle) * 250 }, life: 2000, isEnemy: true })
          tank.shootCooldown = 2200 + Math.random() * 1700; tank.recoil = 1; sounds.play('tankShoot',muzzle,jeep.pos)
          enemyBullets++
        }
        return true
      })
      helicoptersRef.current = helicoptersRef.current.filter(heli => {
        if (heli.state === 'exploding') { heli.explodeTime -= dt * 1000; return heli.explodeTime > 0 }
        if(heli.state==='incoming'){stepHelicopterArrival(heli,dt);return true}
        if (flyHelicopter(heli, jeep, contactRef.current, cover, dt) && enemyBullets < maxEnemyBullets) {
          bulletsRef.current.push({ pos: { ...heli.pos }, vel: { x: Math.cos(heli.angle) * 220, y: Math.sin(heli.angle) * 220 }, life: 2000, isEnemy: true })
          heli.shootCooldown = 2400 + Math.random() * 1400; heli.recoil = 1; sounds.play('tankShoot',heli.pos,jeep.pos)
          enemyBullets++
        }
        return true
      })

      // Unpowered civilian cars remain solid, but trade momentum with the jeep
      // and tanks. Routing uses permanent structures; tanks can shove cars aside.
      const groundActors=[{pos:jeep.pos,vel:jeep.vel,radius:JEEP_TUNING.collisionRadius,mass:1,
        onContact:(car:CivilianVehicle,speed:number)=>collisionContacts.push({body:car,material:'metal',speed})},
        ...tanksRef.current.filter(tankGrounded).map(t=>({pos:t.pos,vel:t.vel,radius:28,mass:7}))]
      stepCivilianVehicles(civilianVehiclesRef.current,wallsRef.current,dt,groundActors)
      for(const actor of groundActors)for(const wall of wallsRef.current){
        const hit=rectCollision(actor.pos.x,actor.pos.y,actor.radius,wall)
        if(!hit)continue
        if(actor===groundActors[0])collisionContacts.push({body:wall,material:wall.impactMaterial??'masonry',
          speed:closingImpactSpeed(actor.vel,{x:hit.pushX,y:hit.pushY})})
        actor.pos.x+=hit.pushX;actor.pos.y+=hit.pushY
      }
      const impact=stepCollisionFeedback(collisionFeedbackRef.current,collisionContacts,dt)
      if(impact)sounds.jeepCollision(impact.material,impact.strength)
      steerJeep(jeep,turn,dt,previousPosition,previousAngle)
      // Cars may have moved during contacts; collection uses their new poses.
      const collectionCover=[...wallsRef.current,...civilianVehiclesRef.current.map(civilianCover)]
      const supplies=collectSupplies(jeep,repairKitsRef.current,armorUpgradesRef.current,collectionCover)
      if(supplies.armor||supplies.repaired){
        if(supplies.armor)sounds.play('armorPickup');else sounds.play('repairPickup')
      }

      // Resolve in launch order. Each round sees the current state, including
      // actors destroyed by earlier shots during this same frame.
      const field = battlefield()
      let liveShells = 0
      bulletsRef.current = bulletsRef.current.filter(bullet => {
        const hit = advanceRound(field, bullet, dt)
        if (hit) { resolveHit(hit, bullet); return false }
        if (bullet.life <= 0) return false
        if (bullet.isEnemy) liveShells++
        return true
      })

      const mission=missionRef.current
      const event=stepMission(mission,jeep,tanksRef.current,helicoptersRef.current,
        liveShells,dt)
      if(event==='secured'){
        spawnRepairKit();spawnArmorUpgrade(mission.wave+1);sounds.play('waveSecured')
      }else if(event==='deploy'){
        setWave(mission.wave);spawnEnemies(mission.wave)
      }else if(event==='victory'){
        keysRef.current.clear();controller.reset();sounds.stopEngine();sounds.play('victory')
        setReport({armor:jeep.health,elapsed:mission.elapsed})
        setGameState('victory')
      }
    }
    const draw = () => {
      const {score,wave}=readFrameState()
      drawBattle(ctx, city, {
        ...battlefield(), bullets: bulletsRef.current, debris: debrisRef.current,
        kits: repairKitsRef.current, armor: armorUpgradesRef.current,
      }, canvas.width, canvas.height, score, wave, visualsRef.current,missionRef.current)
    }

    const animate = (timestamp: number) => {
      const {gameState}=readFrameState()
      const dt = Math.max(0, Math.min((timestamp - lastTimeRef.current) / 1000, 0.05))
      lastTimeRef.current = timestamp

      if (pollController(timestamp, dt) && gameState === 'playing') {
        update(dt)
        stepVehicleVisuals(visualsRef.current, [
          [jeepRef.current, 'jeep'],
          ...tanksRef.current.map(tank => [tank, 'tank'] as const),
          ...helicoptersRef.current.map(heli => [heli, 'helicopter'] as const),
        ], dt)
        sounds.surroundings(jeepRef.current.pos,helicoptersRef.current)
        sounds.setTireSqueal(jeepRef.current.state==='active'?visualsRef.current.tires.squeal:0)
      }
      if(gameState==='playing' || needsDraw || lastDrawState!==gameState){
        draw();needsDraw=false;lastDrawState=gameState
      }

      rafRef.current = requestAnimationFrame(animate)
    }

    lastTimeRef.current = performance.now()
    rafRef.current = requestAnimationFrame(animate)

    return () => {
      window.removeEventListener('resize', resize)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [spawnEnemies, spawnRepairKit, spawnArmorUpgrade, battlefield, resolveHit, sounds, controller])

  const exitToGameSelect = () => {
    sounds.stopEngine()
    onExit()
  }

  return (
    <div ref={rootRef} className="relative w-screen h-screen overflow-hidden font-mono">
      <canvas ref={canvasRef} tabIndex={-1} role="img" aria-label="Urban Fire battlefield" className="absolute inset-0 outline-none" />
      {gameState !== 'playing' && <KeyboardDialog label={gameState === 'menu' ? 'Urban Fire' : gameState === 'paused' ? 'Paused' : gameState === 'victory' ? 'District secured' : 'Mission ended'} focusKey={gameState} onClose={gameState === 'paused' ? resumeGame : exitToGameSelect} className={gameState === 'menu' ? 'game-entry entry-urban' : 'urban-overlay'}>
        {gameState === 'menu' && <GameCover theme="urban" menu />}
        <div className={gameState === 'menu' ? 'entry-content' : 'urban-menu'}>
          <div className="urban-nameplate"><span className="urban-eyebrow">ARMORED RECON</span><span className="urban-sector">SECTOR <strong>04</strong></span></div>
          {gameState === 'menu' ? <>
            <h1>Urban Fire</h1>
            <p className="urban-brief"><strong>Hold the district through {MISSION_WAVES} waves.</strong><br />Steer to aim. Deploy for Arcade or evacuate the hospital in The Crossing.</p>
            <div className="entry-actions"><button className="urban-button entry-primary" onClick={startGame}>Deploy</button><button className="urban-button" onClick={onCrossing}>The Crossing</button><button className="urban-button" onClick={exitToGameSelect}>Back</button></div>
          </> : gameState === 'paused' ? <>
            <p className="urban-game-label">URBAN FIRE / FIELD REPORT</p>
            <h2>PAUSED</h2>
            <div className="urban-report"><span>WAVE <strong>{wave} / {MISSION_WAVES}</strong></span><span>POINTS <strong>{score.toString().padStart(6, '0')}</strong></span></div>
            <div className="urban-actions"><button className="urban-button urban-button-primary" onClick={resumeGame}>Resume</button><button className="urban-button" onClick={exitToGameSelect}>Back</button>
              {music.controls && <MusicControls {...music.controls} rowClassName="menu-music-volume" buttonClassName="urban-button" />}</div>
          </> : <>
            <p className="urban-game-label">URBAN FIRE / AFTER ACTION</p>
            <h2>{gameState==='victory'?'DISTRICT SECURED':'MISSION ENDED'}</h2>
            {gameState==='victory'&&<p className="urban-brief">All five assaults repelled. The sector is yours.</p>}
            <div className="urban-report"><span>WAVE <strong>{wave} / {MISSION_WAVES}</strong></span><span>POINTS <strong>{score.toString().padStart(6, '0')}</strong></span><span>ARMOR <strong>{report.armor}</strong></span><span>TIME <strong>{missionTime(report.elapsed)}</strong></span></div>
            <div className="urban-actions"><button className="urban-button urban-button-primary" onClick={startGame}>{gameState==='victory'?'Play again':'Redeploy'}</button><button className="urban-button" onClick={() => setGameState('menu')}>Main menu</button><button className="urban-button" onClick={exitToGameSelect}>Back</button></div>
          </>}
          <div className="urban-help">
            {gameState === 'menu' ? <>
              {!controllerConnected && <p className="entry-recommendation">Use a controller for finer steering.</p>}
              <p><strong>{controllerConnected ? 'Left stick turns · RT / R2 forward · LT / L2 reverse' : 'Arrow keys / WASD to drive'}</strong></p>
              <p>{controllerConnected ? `${controllerButtonLabel(controller.layout.buttons.confirm)} fires (hold to repeat) · ${controllerButtonLabel(controller.layout.buttons.pause)} pauses` : 'Space fires (hold to repeat) · P pauses'}</p>
              <p className="urban-field-note">Tanks: 2 hits · Helicopters: 1 hit<br />Medical cases repair to 3. Armor repairs to 3, then adds 1.</p>
            </> : gameState === 'paused' ? <p>{controllerConnected ? `${controllerButtonLabel(controller.layout.buttons.pause)} / ${controllerButtonLabel(controller.layout.buttons.back)} resumes · Back exits` : 'P / Esc resumes · Back exits'}</p> : null}
            {gameState !== 'paused' && <p>{controllerConnected ? `Stick / D-pad selects · ${controllerButtonLabel(controller.layout.buttons.confirm)} confirms · ${controllerButtonLabel(controller.layout.buttons.back)} exits` : '↑ ↓ / Tab selects · Enter confirms · Esc exits'}</p>}
          </div>
        </div>
      </KeyboardDialog>}
    </div>
  )
}

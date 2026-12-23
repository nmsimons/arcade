import type { BaseShot, Bullet, Debris, Harpoon, PhaserBeam, PhaserParticle, Rock, Ship, Vector2, V3 } from './types'
import { clamp } from './math'
import { glowFill, glowStroke, mineralStroke, vectorGlow, lightPool } from './glow'
import { projectRock } from './rockProjection'
import type { HardVacuumGameState } from './ui'
import { boundsOf, getDemoCavernMap } from './worldGeometry'
import { havenDeployment, havenPose, outerLockOpen } from './campaign'
import { drawHaven } from './havenRender'
import { havenColliders } from './havenGeometry'
import { HOPPER_WALLS, TRAINING_EMITTER_HOUSINGS, TRAINING_GATE, TRAINING_WALLS, trainingMap } from './training'
import { drawGateFoundations } from './gateRender'
import type { TrainingRuntime } from './training'
import { drawStationInfrastructure, drawStationWall } from './stationDetails'
import { drawTrainingWall, drawTrainingFloor } from './trainingRender'
import type { FloorHint } from './trainingRender'
import { drawDockGuides } from './flightGuides'
import { drawCampaignFloor, GL_DOCK_LABEL_OFFSET, havenDockStencilVisible } from './campaignFloor'
import { havenLinkDeployment } from './havenActivation'
import { drawHavenRecovery } from './havenRecoveryRender'
import { expeditionMap, maxShields } from './expedition'
import type { Expedition, ExpeditionRuntime } from './expedition'
import { drawBerthMarkings, drawExpeditionWorld, drawExpeditionMap, drawExpeditionDoorFoundations } from './expeditionRender'
import { drawTerrainWalls } from './terrainRender'
import { drawDeckMachinery } from './machineryRender'
import { drawRegionFloor, drawRegionRock } from './regionRender'
import { STATION_TERRAIN } from './stationLayout'
import { drawPowerCell } from './objectModels'
import { drawPlayerShip, shieldRechargeAppearance } from './shipRender'
import type { ShipAppearance } from './shipRender'
import { drawRadiationShield } from './radiationRender'
import { drawTeleporter } from './teleportRender'
import type { BlasterVisuals } from './blaster'
import { drawStationBots } from './stationBotRender'
import { drawDebris } from './debrisRender'
import type { BotRuntime } from './stationBots'
import type { FlightScene } from './webgl/scene'
import type { FlightMotion } from './flightMotion'
import { flightCameraZoom } from './flightCamera'
import { contourPath, terrainPath } from './renderPaths'
import { inRenderView } from './renderView'

const trainingTerrain: Vector2[][]=[]
const trainingRelief=[...TRAINING_WALLS,...TRAINING_EMITTER_HOUSINGS,...HOPPER_WALLS]
type Ref<T> = { current: T }

export function drawHardVacuumFrame(args: {
  gameState: HardVacuumGameState
  nowMs: number

  expedition: Expedition
  training?: TrainingRuntime
  floorHint?: FloorHint
  expeditionRuntime: ExpeditionRuntime
  mapOpen: boolean
  mapOverview?: boolean
  mapRevealed?: boolean
  mapZoom?: number
  mapFocus?: Vector2
  canvasSizeRef: Ref<{ width: number; height: number }>

  miningBaseAngleRef: Ref<number>

  RED_ROCK_DETONATION_DELAY: number

  baseShotsRef: Ref<BaseShot[]>
  rocksRef: Ref<Rock[]>
  bots: BotRuntime
  bulletsRef: Ref<Bullet[]>
  blasterRef: Ref<BlasterVisuals>
  phaserBeamRef: Ref<PhaserBeam>
  phaserParticlesRef: Ref<PhaserParticle[]>
  debrisRef: Ref<Debris[]>

  harpoonRef: Ref<Harpoon>
  shipRef: Ref<Ship>
  motion?: FlightMotion
  shipAppearance: ShipAppearance

  shields: number
  lastShieldHitAtRef: Ref<number>
  lastShieldRechargeAtRef: Ref<number>

} & ({scene:FlightScene} | {scene?:undefined; ctx:CanvasRenderingContext2D})) {
  const {
    gameState,

    expedition,
    expeditionRuntime,
    mapOpen,
    canvasSizeRef,
    miningBaseAngleRef,
    RED_ROCK_DETONATION_DELAY,
    baseShotsRef,
    rocksRef,
    bulletsRef,
    blasterRef,
    phaserBeamRef,
    phaserParticlesRef,
    debrisRef,
    harpoonRef,
    shipRef,
    shipAppearance,
    shields,
    lastShieldHitAtRef,
    lastShieldRechargeAtRef,
  } = args

  const width = canvasSizeRef.current.width
  const height = canvasSizeRef.current.height
  const scene = args.scene
  const ctx = args.scene ? args.scene.pen : args.ctx
  if (mapOpen) {
    scene?.beginSurvey(width,height)
    const pilot = gameState === 'menu' ? { ...shipRef.current, pos: expedition.position } : shipRef.current
    drawExpeditionMap(ctx,expedition,pilot,width,height,true,args.mapOverview,args.mapRevealed,args.mapZoom,args.mapFocus)
    scene?.finish()
    return
  }
  const cavernMap = args.training ? trainingMap(args.training.door) : gameState === 'menu' ? getDemoCavernMap(1) : expeditionMap(expedition)

  if (!scene) {
    ctx.fillStyle = '#050808'
    ctx.fillRect(0, 0, width, height)
  }

  const shipPosition = shipRef.current.pos
  const cameraZoom = flightCameraZoom(width,height)
  const regionView = { x:shipPosition.x-width/(2*cameraZoom), y:shipPosition.y-height/(2*cameraZoom), w:width/cameraZoom, h:height/cameraZoom }
  const regionalTerrain = !args.training && gameState !== 'menu'
  const islands=args.training ? trainingTerrain : gameState==='menu' ? cavernMap.obstacles : STATION_TERRAIN.islands
  scene?.begin(width,height,shipPosition,cameraZoom,cavernMap.boundary,islands,args.training ? trainingRelief : undefined)
  ctx.save()
  ctx.translate(width / 2, height / 2)
  ctx.scale(cameraZoom, cameraZoom)
  ctx.translate(-shipPosition.x, -shipPosition.y)

  ctx.save()
  if (!scene) {
    const boundaryPath=contourPath(cavernMap.boundary)
    ctx.fillStyle = '#081211'
    ctx.fill(boundaryPath)
    ctx.clip(boundaryPath)
  }
  if (scene) {
    scene.lights.update(shipPosition,cameraZoom,expedition,expeditionRuntime,!regionalTerrain)
    const beam=scene.lights.beam
    if(beam){
      const visible=gameState!=='menu' && gameState!=='dying' && gameState!=='gameOver' && !expedition.campaign.journey?.riding
      beam.begin(shipPosition,shipRef.current.angle,visible,cavernMap)
    }
    if(beam?.active){
      if(regionalTerrain){
        for(const leaf of havenColliders(havenPose(expedition,miningBaseAngleRef.current)))beam.contour(leaf)
        for(const bot of args.bots.units)if(bot.health>0)beam.body(args.motion?.position(bot) ?? bot.pos,bot.radius)
        for(const body of Object.values(expeditionRuntime.objects)){
          if(!body.retrieving)beam.body(args.motion?.position(body) ?? body.pos,body.radius)
        }
      }
      for(const rock of rocksRef.current)beam.body(args.motion?.position(rock) ?? rock.pos,rock.radius)
    }
  }

  // Passive artwork shares one wall projection, including the fixtures'
  // moving parts. Restore flight coordinates before drawing solid objects.
  const wallView = scene?.beginBackWall() ?? regionView
  if (regionalTerrain) drawRegionFloor(ctx,wallView)
  scene?.drawPanels()
  if (args.training) drawTrainingWall(ctx,args.training,args.floorHint ?? ((_action,key)=>key))
  else if (regionalTerrain) {
    drawStationInfrastructure(ctx,expedition,expeditionRuntime.elapsed,wallView)
    drawStationWall(ctx,expedition,outerLockOpen(expedition))
    drawDeckMachinery(ctx,expedition,expeditionRuntime,wallView)
    drawBerthMarkings(ctx,expedition,shipRef.current,wallView)
  }
  scene?.endBackWall()

  // Interior formations define the routes through later maps. They are drawn
  // as solid cavern mass, then added as holes in the gameplay clip below.
  ctx.lineJoin = 'round'
  ctx.fillStyle = '#030706'
  for (let i=scene ? islands.length : 0;i<cavernMap.obstacles.length;i++) {
    const obstacle=cavernMap.obstacles[i]
    if (cavernMap.modelColliders?.has(obstacle)) continue
    const box = boundsOf(obstacle)
    if (box.right < regionView.x || box.x > regionView.x + regionView.w ||
        box.bottom < regionView.y || box.y > regionView.y + regionView.h) continue
    if (scene) {
      ctx.beginPath()
      obstacle.forEach((p,i)=>i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y))
      ctx.closePath();ctx.fill()
    } else ctx.fill(contourPath(obstacle))
  }

  if (args.training) drawTrainingFloor(ctx,args.training,expedition,shipRef.current,regionView)
  else if (gameState !== 'menu') {
    if (gameState === 'playing' && havenDockStencilVisible(expedition, expeditionRuntime)) {
      drawDockGuides(ctx, shipRef.current, havenPose(expedition, miningBaseAngleRef.current))
    }
    drawCampaignFloor(ctx,expedition,args.floorHint ?? ((_action,key)=>key),expeditionRuntime,scene ? GL_DOCK_LABEL_OFFSET : 0)
    drawExpeditionWorld(ctx, expedition, expeditionRuntime, shipRef.current, regionView, cavernMap, args.motion)
  }

  // Hide ships, rocks, beams, and debris when they pass behind solid rock.
  if(scene) scene.clipBodies(cavernMap.obstacles)
  else ctx.clip(terrainPath(cavernMap.boundary,cavernMap.obstacles),'evenodd')

  // The same rigid leaves supply rendering and collision geometry.
  if (gameState !== 'menu' && !args.training && inRenderView(expedition.campaign.haven,220,regionView)) drawHaven(ctx, havenPose(expedition, miningBaseAngleRef.current), expeditionRuntime.elapsed,
    (expedition.campaign.journey?.speed ?? 0) / 210, expeditionRuntime.havenImpact ?? 0, expedition.rescuedPods.length, expedition.campaign.havenActivated, expeditionRuntime.havenActivation ?? 0,
    {deployment:havenLinkDeployment(expedition,expeditionRuntime),connected:expeditionRuntime.connectedTerminal==='first-light'})
  const recovery=expeditionRuntime.recovery
  if (gameState !== 'menu' && recovery && expeditionRuntime.objects[recovery.id]) {
    drawHavenRecovery(ctx,havenPose(expedition,miningBaseAngleRef.current),recovery,expeditionRuntime.objects[recovery.id],expeditionRuntime.elapsed)
  }

  // Draw base shots
  if (gameState !== 'menu' && baseShotsRef.current.length > 0) {
    ctx.save()
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'
    ctx.lineWidth = 1.4
    for (const s of baseShotsRef.current) {
      const tx = s.pos.x - s.vel.x * 0.02
      const ty = s.pos.y - s.vel.y * 0.02
      ctx.beginPath()
      ctx.moveTo(tx, ty)
      ctx.lineTo(s.pos.x, s.pos.y)
      ctx.stroke()
    }
    ctx.restore()
  }

  if (gameState !== 'menu' && !args.training) drawStationBots(ctx,args.bots,expedition,expeditionRuntime.elapsed,regionView,args.motion)

  // Submit contact shadows as one batch below the entire field. Interleaving
  // them with solid draws would split the batch and darken adjacent rocks.
  if(scene){
    for(const rock of rocksRef.current){
      if(!inRenderView(rock.pos,150,regionView))continue
      scene.shadow(args.motion?.position(rock) ?? rock.pos,rock.radius)
    }
  }
  // Keep the whole asteroid field in the mesh pass. Light pools can share
  // one vector draw, including the overlapping flashes of a chain reaction.
  const pools:{pos:Vector2;radius:number;color:string;strength:number}[]=[]
  rocksRef.current.forEach((rock) => {
    if (Math.abs(rock.pos.x-shipPosition.x) > width/(2*cameraZoom)+150 || Math.abs(rock.pos.y-shipPosition.y) > height/(2*cameraZoom)+150) return
    const position = args.motion?.position(rock) ?? rock.pos
    const rotation = args.motion?.rotation(rock) ?? rock.rot
    if (rock.sourceId && rock.kind === 'blue') {
      drawPowerCell(ctx, position, rotation, rock.laserGlow ?? 0)
      return
    }
    const isBlue = rock.kind === 'blue'
    const laserGlow = clamp(rock.laserGlow ?? 0, 0, 1)
    const isRed = rock.kind === 'red'
    const isArmedRed = isRed && rock.redFuseS != null
    const armedT = isArmedRed ? clamp(1 - (rock.redFuseS as number) / Math.max(1e-6, RED_ROCK_DETONATION_DELAY), 0, 1) : 0
    const now = args.nowMs
    const pulse01 = isArmedRed ? 0.5 + 0.5 * Math.sin((now / 1000) * Math.PI * 2 * (3.5 + 2.5 * armedT)) : 0
    const surfaceColor: V3 = isBlue ? [40, 170, 255] : isRed ? [192, 145, 130] : [255, 255, 255]

    let blur = isArmedRed ? 10 + 18 * pulse01 * (0.25 + 0.75 * armedT) : isBlue ? 10 : 0
    let glowColor = isBlue ? '40,170,255' : '255,68,68'
    let intensity = isArmedRed ? .28 + .42*pulse01 : .45
    let lineWidth = isArmedRed ? 1.4 + 0.9 * pulse01 * (0.25 + 0.75 * armedT) : 1.4
    if (laserGlow > 0.01) {
      blur = Math.max(blur, 20 * laserGlow)
      glowColor = '135,210,255'
      intensity = laserGlow * .8
      lineWidth += laserGlow * 0.65
    }
    if (scene) {
      const ink: V3 = isRed ? isArmedRed ? [255,68,68] : [192,145,130] : surfaceColor
      const brightness = isArmedRed ? .55+.45*pulse01 : .93
      scene.rock(rock,position,rotation,surfaceColor,[ink[0]*brightness,ink[1]*brightness,ink[2]*brightness],
        laserGlow,isRed && !isArmedRed,lineWidth)
      if (blur) pools.push({pos:position,radius:rock.radius+blur*1.65/cameraZoom,color:'rgb('+glowColor+')',strength:intensity*.75})
      return
    }
    ctx.save()
    ctx.translate(position.x, position.y)
    ctx.lineWidth=lineWidth
    const { points: proj2, edges, faces: faces2 } = projectRock(rock.mesh, rotation)

    {
      ctx.save()
      ctx.globalAlpha = 1
      ctx.shadowBlur = 0
      ctx.shadowColor = 'rgba(0, 0, 0, 0)'

      for (let j = faces2.length - 1; j >= 0; j--) {
        const f2 = faces2[j]
        if (!f2.isFront) continue
        // A little mineral color and directional light give the facets mass
        // while keeping the bright vector edges dominant.
        const brightness = 0.07 + f2.shade * 0.18
        ctx.fillStyle = `rgb(${4 + surfaceColor[0] * brightness + laserGlow * 24}, ${4 + surfaceColor[1] * brightness + laserGlow * 54}, ${4 + surfaceColor[2] * brightness + laserGlow * 72})`
        ctx.beginPath()
        const p0 = proj2[f2.idxs[0]]
        ctx.moveTo(p0.x, p0.y)
        for (let i = 1; i < f2.idxs.length; i++) {
          const p = proj2[f2.idxs[i]]
          ctx.lineTo(p.x, p.y)
        }
        ctx.closePath()
        ctx.fill()
      }

      ctx.restore()
    }

    ctx.strokeStyle = isBlue
      ? 'rgba(40, 170, 255, 0.95)'
      : isRed
        ? isArmedRed ? `rgba(255, 68, 68, ${0.55 + 0.45 * pulse01})` : 'rgba(192, 145, 130, 0.9)'
        : 'rgba(255,255,255,0.9)'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()

    for (const e of edges) {
      let front = 0, back = 0
      for (const face of e.faces) {
        if (face.isFront) front++
        if (face.isBack) back++
      }
      const visibleEdge = front && (back || (front === e.faces.length && front <= 2))
      if (!visibleEdge) continue
      const pa = proj2[e.a]
      const pb = proj2[e.b]
      ctx.moveTo(pa.x, pa.y)
      ctx.lineTo(pb.x, pb.y)
    }

    mineralStroke(ctx,rock.radius,glowColor,intensity,blur,cameraZoom)
    if (isRed && !isArmedRed) {
      // Idle mineral fissures tumble with the faces. Once armed, the entire
      // asteroid uses the original accelerating red warning pulse above.
      ctx.strokeStyle = 'rgba(255, 88, 65, 0.7)'
      ctx.shadowColor = '#ff6650'; ctx.shadowBlur = 3
      ctx.lineWidth = 1
      ctx.beginPath()
      for (let i = 0; i < faces2.length; i++) {
        const face = faces2[i]
        if (!face.isFront || i % 3 !== 0) continue
        const a = proj2[face.idxs[0]], b = proj2[face.idxs[1]], c = proj2[face.idxs[face.idxs.length - 1]]
        ctx.moveTo(a.x * 0.6 + b.x * 0.4, a.y * 0.6 + b.y * 0.4)
        ctx.lineTo(a.x * 0.22 + b.x * 0.43 + c.x * 0.35, a.y * 0.22 + b.y * 0.43 + c.y * 0.35)
        ctx.lineTo(a.x * 0.4 + c.x * 0.6, a.y * 0.4 + c.y * 0.6)
      }
      glowStroke(ctx,.7)
    }
    ctx.restore()
  })
  if(scene) for(const p of pools) scene.pool(p.pos,p.radius,p.color,p.strength)

  // Draw bullets
  bulletsRef.current.forEach((bullet) => {
    ctx.fillStyle = bullet.isEnemy ? '#ff4444' : '#00ff88'
    ctx.beginPath()
    ctx.arc(bullet.pos.x, bullet.pos.y, 2, 0, Math.PI * 2)
    ctx.fill()
  })

  // Discrete red bolts: a hard-edged body and short exhaust trail.
  if (gameState !== 'menu') {
    for (const shot of blasterRef.current.shots) {
      ctx.save(); ctx.translate(shot.pos.x, shot.pos.y); ctx.rotate(Math.atan2(shot.vel.y, shot.vel.x))
      ctx.strokeStyle = '#ff665e'; ctx.lineWidth = 2; ctx.fillStyle = '#741e23'
      ctx.shadowColor = 'rgba(255,70,60,0.3)'; ctx.shadowBlur = 6
      ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(3, -5); ctx.lineTo(-12, -4); ctx.lineTo(-17, 0); ctx.lineTo(-12, 4); ctx.lineTo(3, 5); ctx.closePath(); glowFill(ctx); glowStroke(ctx)
      ctx.strokeStyle = '#ffbbb2'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(8, 0); glowStroke(ctx)
      ctx.strokeStyle = '#ff665e80'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(-18, 0); glowStroke(ctx,.5)
      ctx.restore()
    }
    for (const burst of blasterRef.current.bursts) {
      const progress = 1 - burst.life / 0.28, radius = 10 + progress * 72
      ctx.save(); ctx.strokeStyle = `rgba(255,88,75,${1 - progress})`; ctx.lineWidth = 2.5 * (1 - progress)
      ctx.beginPath()
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4
        const x = burst.pos.x + Math.cos(angle) * radius, y = burst.pos.y + Math.sin(angle) * radius
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y)
      }
      ctx.closePath(); ctx.stroke(); ctx.restore()
    }
  }

  // Draw phaser beam (player)
  if (gameState === 'playing' && phaserBeamRef.current.active) {
    const beam = phaserBeamRef.current
    const origin = args.motion ? shipPosition : beam.start

    const now = Date.now()

    const drawWavyGradientStroke = (
      ax: number,
      ay: number,
      bx: number,
      by: number,
      color: string,
      alphaStart: number,
      alphaEnd: number,
      widthPx: number,
      wobbleAmp: number,
      wobbleFreq: number,
      phase: number,
      glowOpacity = 0,
    ) => {
      const dx = bx - ax
      const dy = by - ay
      const len = Math.max(1e-6, Math.hypot(dx, dy))
      const ux = dx / len
      const uy = dy / len
      const px = -uy
      const py = ux

      const g = ctx.createLinearGradient(ax, ay, bx, by)
      g.addColorStop(0, `rgba(${color}, ${alphaStart})`)
      g.addColorStop(0.72, `rgba(${color}, ${alphaStart})`)
      g.addColorStop(1, `rgba(${color}, ${alphaEnd})`)

      const segs = clamp(Math.round(len / 22), 8, 26)
      ctx.strokeStyle = g
      ctx.lineWidth = widthPx
      ctx.beginPath()
      for (let i = 0; i <= segs; i++) {
        const t = i / segs
        const baseX = ax + dx * t
        const baseY = ay + dy * t
        const env = 0.25 + 0.75 * (1 - t)
        const wobble = Math.sin(t * Math.PI * 2 * wobbleFreq + now * 0.018 + phase) * wobbleAmp * env
        const x = baseX + px * wobble
        const y = baseY + py * wobble
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      glowStroke(ctx,glowOpacity,g)
    }

    const beamEnd = {
      x: beam.start.x + beam.direction.x * beam.length,
      y: beam.start.y + beam.direction.y * beam.length,
    }

    const energyA = clamp(0.25 + 0.75 * beam.energy01, 0.25, 1)
    const flicker = 0.85 + 0.15 * Math.sin(now * 0.045)
    const a = energyA * flicker

    ctx.save()
    ctx.globalAlpha = 1
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    // Outer glow (soft fade-out near end-of-reach)
    ctx.shadowBlur = 18
    ctx.shadowColor = `rgba(40, 170, 255, ${0.35 * a})`
    drawWavyGradientStroke(origin.x, origin.y, beamEnd.x, beamEnd.y, '40, 170, 255', 0.14 * a, 0.0, 12, 2.2, 2.2, 0.3, .35*a)

    // Core
    ctx.shadowBlur = 22
    ctx.shadowColor = `rgba(40, 170, 255, ${0.5 * a})`
    drawWavyGradientStroke(origin.x, origin.y, beamEnd.x, beamEnd.y, '40, 170, 255', 0.92 * a, 0.05, 3.8, 1.6, 2.8, 1.1, .5*a)

    // White-hot center
    ctx.shadowBlur = 0
    drawWavyGradientStroke(origin.x, origin.y, beamEnd.x, beamEnd.y, '255,255,255', 0.7 * a, 0.0, 1.5, 0.9, 3.2, 2.7)

    ctx.restore()
  }

  // Phaser particles (player)
  if (gameState === 'playing' && phaserParticlesRef.current.length > 0) {
    for (const p of phaserParticlesRef.current) {
      const a = clamp(p.life / 280, 0, 1)
      ctx.save()
      ctx.globalAlpha = 1
      if (vectorGlow(ctx)) lightPool(ctx,p.pos.x,p.pos.y,13/cameraZoom,'40,170,255',.022*a*a*cameraZoom*cameraZoom)
      else {
        ctx.shadowBlur = 10
        ctx.shadowColor = `rgba(40, 170, 255, ${0.55 * a})`
      }
      ctx.fillStyle = `rgba(255,255,255,${0.85 * a})`
      ctx.beginPath()
      ctx.arc(p.pos.x, p.pos.y, 1.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }

  drawDebris(ctx, debrisRef.current)

  // Draw harpoon + tether in continuous world space.
  const hp = harpoonRef.current
  if (hp.state !== 'idle' && gameState === 'playing') {
    const ship = shipRef.current

    const end = hp.state === 'attached' ? args.motion?.position(hp.rock) ?? hp.rock.pos : hp.pos
    const dataLink = hp.state === 'attached' && (hp.rock.terminalId || hp.rock.identity?.type === 'haven-link')
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(ship.pos.x, ship.pos.y)
    for (const knot of hp.rope) ctx.lineTo(knot.x, knot.y)
    ctx.lineTo(end.x, end.y)
    ctx.strokeStyle = hp.state === 'attached' && !dataLink ? '#b6e5d4cc' : 'rgba(255,255,255,0.55)'
    ctx.lineWidth = 1.6
    ctx.stroke()
    if (dataLink) {
      ctx.strokeStyle = '#83eac1'; ctx.lineWidth = 1.8
      ctx.setLineDash([3, 19]); ctx.lineDashOffset = expeditionRuntime.elapsed * 36
      ctx.stroke()
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)'
    ctx.beginPath()
    ctx.arc(end.x, end.y, 3, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  if (gameState !== 'menu') drawTeleporter(ctx, expedition, expeditionRuntime, miningBaseAngleRef.current)
  // Draw ship
  if ((!expedition.campaign.journey?.riding || havenDeployment(expedition) > .3) && (gameState !== 'dying' && gameState !== 'gameOver')) {
    drawPlayerShip(ctx,shipRef.current,shipAppearance,{
      time:expeditionRuntime.elapsed,shields,maxShields:maxShields(expedition),
      hitAge:args.nowMs-lastShieldHitAtRef.current,rechargeAge:args.nowMs-lastShieldRechargeAtRef.current,
      ...shieldRechargeAppearance(expeditionRuntime),
      laser:phaserBeamRef.current.active,
    })
  }

  if (gameState === 'playing' && !expedition.campaign.journey?.riding) drawRadiationShield(ctx, shipRef.current, expeditionRuntime.radiation, expeditionRuntime.elapsed)
  ctx.restore() // cavern clip

  scene?.rockFace()
  if (regionalTerrain) drawRegionRock(ctx,regionView,expeditionRuntime.elapsed,outerLockOpen(expedition))
  scene?.trim()
  drawTerrainWalls(ctx, cavernMap.boundary, args.training ? TRAINING_WALLS : gameState === 'menu' ? cavernMap.obstacles : STATION_TERRAIN.islands)
  if (args.training) {
    if (inRenderView(TRAINING_GATE,TRAINING_GATE.w+32,regionView)) drawGateFoundations(ctx,TRAINING_GATE,args.training.door)
  }
  else if (gameState !== 'menu') drawExpeditionDoorFoundations(ctx, expedition,regionView)
  ctx.restore() // camera
  scene?.finish()
}

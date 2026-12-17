import { viewportScale } from './types.ts'
import { drawCityView } from './cityView.ts'
import { drawWarAtmosphere } from './warDamage.ts'
import { drawCivilianVehicles } from './civilianModels.ts'
import { drawArmorUpgrade, drawRepairKit } from './pickupModel.ts'
import { drawExplosion, drawImpactDebris, drawProjectile } from './combatEffects.ts'
import { drawTankArrival, drawSupplyArrivalGround, drawSupplyCargo, drawSupplyCanopy, drawTankArrivalGround, drawTankCanopy } from './reinforcementRender.ts'
import { drawSkidMarks } from './tireEffects.ts'
export { drawCity } from './cityRender.ts'
import { drawJeepModel, drawTankModel, drawHelicopterModel, drawVehicleDamage, drawVehicleShadow } from './vehicleModels.ts'
import { dropInView, inView } from './spatial.ts'
import { drawInstruments } from './instruments.ts'
import type { Display } from './instruments'
import type { Mission } from './mission'
import type { VehicleVisuals } from './appearance'
import type { Debris, Helicopter, Jeep, RepairKit, Tank } from './types'

export const INK = '#080d10'
export function drawJeep(ctx: CanvasRenderingContext2D, jeep: Jeep, visuals: VehicleVisuals,shadow=true) {
  if (jeep.state !== 'active') { drawExplosion(ctx, jeep.pos, jeep.explodeTime,1500); return }
  drawJeepModel(ctx, jeep, visuals,shadow)
}
export function drawTank(ctx: CanvasRenderingContext2D, tank: Tank, visuals: VehicleVisuals,shadow=true) {
  if(tank.state==='incoming'){if(shadow)drawTankArrival(ctx,tank,visuals);else drawTankModel(ctx,tank,visuals,false);return}
  if (tank.state !== 'active') { drawExplosion(ctx, tank.pos, tank.explodeTime); return }
  drawTankModel(ctx, tank, visuals,shadow)
}
export function drawHelicopter(ctx: CanvasRenderingContext2D, heli: Helicopter, visuals: VehicleVisuals,shadow=true) {
  if (heli.state === 'exploding') { drawExplosion(ctx, heli.pos, heli.explodeTime); return }
  drawHelicopterModel(ctx, heli, visuals,shadow)
}

type Scene = Display & { debris: Debris[] }
export function drawBattle(ctx: CanvasRenderingContext2D, city: HTMLCanvasElement, scene: Scene, width: number, height: number, score: number, wave: number, visuals: VehicleVisuals,mission?:Mission) {
  const { jeep, tanks, helicopters, bullets, debris, kits, armor } = scene
  const scale = viewportScale(width, height)
  const view={left:jeep.pos.x-width/scale/2,right:jeep.pos.x+width/scale/2,
    top:jeep.pos.y-height/scale/2,bottom:jeep.pos.y+height/scale/2}
  const visibleTanks=tanks.filter(t=>dropInView(view,t.pos,t.arrival?.height??0,120))
  const visibleHelis=helicopters.filter(h=>inView(view,h.pos,80))
  const supplies=[...kits.map(item=>({item,kind:'health' as const})),...armor.map(item=>({item,kind:'armor' as const}))]
    .filter(({item})=>dropInView(view,item.pos,item.arrival?.height??0,70))
  ctx.fillStyle = INK; ctx.fillRect(0, 0, width, height)
  ctx.save(); ctx.translate(width / 2, height / 2); ctx.scale(scale, scale); ctx.translate(-jeep.pos.x, -jeep.pos.y)
  drawCityView(ctx, city, jeep.pos, width, height, scale)
  drawSkidMarks(ctx,visuals.tires)
  drawWarAtmosphere(ctx,visuals.time)
  for(const tank of visibleTanks){if(tank.state==='incoming')drawTankArrivalGround(ctx,tank);drawVehicleShadow(ctx,tank,'tank')}
  for(const heli of visibleHelis)drawVehicleShadow(ctx,heli,'helicopter')
  drawVehicleShadow(ctx,jeep,'jeep')
  for(const {item} of supplies)if(item.arrival)drawSupplyArrivalGround(ctx,item)
  drawCivilianVehicles(ctx,scene.civilianVehicles,view,scale)
  for(const {item,kind} of supplies){
    if(item.arrival){if(item.arrival.height===0)drawSupplyCargo(ctx,item,kind)}
    else if(kind==='health')drawRepairKit(ctx,item as RepairKit);else drawArmorUpgrade(ctx,item)
  }
  for(const tank of visibleTanks)if(!tank.arrival||tank.arrival.height===0)drawTank(ctx,tank,visuals,false)
  drawJeep(ctx,jeep,visuals,false)
  drawVehicleDamage(ctx, visuals)
  for(const tank of visibleTanks)if(tank.state==='incoming'&&(tank.arrival?.height??0)>0)drawTank(ctx,tank,visuals,false)
  for(const {item,kind} of supplies)if((item.arrival?.height??0)>0)drawSupplyCargo(ctx,item,kind)
  for(const heli of visibleHelis)drawHelicopter(ctx,heli,visuals,false)
  for(const bullet of bullets)if(inView(view,bullet.pos,20))drawProjectile(ctx,bullet)
  drawImpactDebris(ctx,debris.filter(d=>inView(view,d.pos,80)))
  // Canopies and lines remain overhead even while grounded cargo settles.
  for(const tank of visibleTanks)if(tank.state==='incoming')drawTankCanopy(ctx,tank)
  for(const {item} of supplies)if(item.arrival)drawSupplyCanopy(ctx,item)
  ctx.restore()
  drawInstruments(ctx, scene, width, height, scale, score, wave, mission)
}

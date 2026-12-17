import { station } from './stationData'
import type { Expedition, ExpeditionRuntime } from './expedition'
import { CACHES, CORE_POSITION, GATES, PICKUPS, SECTORS, SOCKETS, doorProgress, expeditionMap } from './expedition'
import { moduleInstalled } from './equipment'
import { coreReleased, havenPosition, havenReady, outerLockOpen } from './campaign'
import { BERTHS, IGNITION_CRADLE, OUTER_LOCK, REGIONS, outerLockProgress } from './campaignWorld'
import { SURVIVAL_PODS, WARD_POD_BERTHS, WARD_POD_HOUSINGS, podReleased } from './survivalPods'
import type { FlightMotion } from './flightMotion'
import type { Ship, Vector2 } from './types'
import { drawExpeditionObject } from './objectModels'
import { drawCargo } from './cargoRender'
import { drawGateFoundations, drawGateObject } from './gateRender'
import { RADIATION_SOURCES, radiationFootprint } from './radiation'
import { drawRadiationFields, drawRadiationSources } from './radiationRender'
import { surveyContacts } from './surveyContacts'
import { drawSurveyKey, drawSurveySymbol } from './surveySymbols'
import { SURVEY_RADIUS, surveyPoint } from './survey'
import { drawReceiverCurrent } from './powerRender'
import { drawTerminals } from './terminalRender'
import { surveyView } from './surveyView'
import { drawIgnitionCradle } from './ignitionCradleRender'
import { drawAccessTunnel } from './accessTunnelRender'
import { inRenderView } from './renderView'
import type { RenderView } from './renderView'

const SURVEY_LABEL_POSITIONS: Record<string, Vector2> = {
  ...Object.fromEntries(SECTORS.map(r => [r.id,{ x:r.x+r.w/2,y:r.y+r.h*.27 }])),
  haven: { x: 1470, y: 945 }, salvage: { x: 490, y: 1230 }, foundry: { x: 500, y: 430 },
  archive: { x: 1470, y: 400 }, reactor: { x: 2480, y: 1280 }, engine: { x: 2500, y: 1940 }, vault: { x: 1430, y: 1910 },
}

const lockCenter={x:OUTER_LOCK.x+OUTER_LOCK.w/2,y:OUTER_LOCK.y+OUTER_LOCK.h/2}
const lockReach=Math.max(OUTER_LOCK.w,OUTER_LOCK.h)/2+30

export function drawExpeditionDoorFoundations(ctx: CanvasRenderingContext2D, state: Expedition, view?:RenderView) {
  for (const gate of GATES) if(inRenderView({x:gate.x+gate.w/2,y:gate.y+gate.h/2},Math.max(gate.w,gate.h)/2+30,view)) drawGateFoundations(ctx, gate, doorProgress(state, gate.id))
  if(inRenderView(lockCenter,lockReach,view)) drawGateFoundations(ctx,OUTER_LOCK,outerLockProgress(outerLockOpen(state)))
}

export function drawBerthMarkings(ctx: CanvasRenderingContext2D, s: Expedition, ship: Ship, view: RenderView) {
  for (const berth of BERTHS) {
    if(!inRenderView(berth.pos,200,view))continue
    if (berth.id === s.campaign.berth && havenReady(s)) continue
    const active = s.campaign.berths.includes(berth.id)
    ctx.save(); ctx.translate(berth.pos.x,berth.pos.y)
    ctx.strokeStyle = active ? '#67a28d' : '#394b47'; ctx.lineWidth = 1.4
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI/2); ctx.beginPath(); ctx.moveTo(-12,-140); ctx.lineTo(-12,-149); ctx.lineTo(12,-149); ctx.lineTo(12,-140); ctx.stroke()
    }
    if (Math.hypot(ship.pos.x-berth.pos.x,ship.pos.y-berth.pos.y) < 500) {
      ctx.font='10px monospace'; ctx.textAlign='center'; ctx.fillStyle = active ? '#78ae9a' : '#57625f'
      ctx.fillText(active ? 'SERVICE BERTH' : 'BERTH · NO POWER',0,175)
    }
    ctx.restore()
  }
}

export function drawExpeditionWorld(ctx: CanvasRenderingContext2D, s: Expedition, rt: ExpeditionRuntime, ship: Ship, view?:RenderView, map = expeditionMap(s), motion?: FlightMotion) {
  const cargoPos = (id: string, fallback: Vector2) => {
    const body = rt.objects[id]
    return body ? motion?.position(body) ?? body.pos : fallback
  }
  ctx.save()
  if(inRenderView(lockCenter,lockReach,view)) drawAccessTunnel(ctx,outerLockOpen(s))
  for (const housing of WARD_POD_HOUSINGS) {
    if (!inRenderView(housing[0], 120, view)) continue
    ctx.fillStyle='#0b1712';ctx.strokeStyle='#708f82';ctx.lineWidth=1
    ctx.beginPath();housing.forEach((p,i)=>i ? ctx.lineTo(p.x,p.y) : ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();ctx.stroke()
  }
  for (const [i,berth] of WARD_POD_BERTHS.entries()) {
    if (!inRenderView(berth, 55, view)) continue
    const locked = !podReleased(s,berth.id) && !s.rescuedPods.includes(berth.id)
    ctx.strokeStyle=locked ? '#c4ac74' : '#547d6b';ctx.lineWidth=1.5
    for(const side of [-1,1]) {
      ctx.beginPath();ctx.moveTo(berth.x+side*29,berth.y);ctx.lineTo(berth.x+side*(locked ? 16 : 28),berth.y);ctx.stroke()
    }
    ctx.font='8px monospace';ctx.textAlign='center';ctx.fillStyle=locked ? '#c4ac74' : '#789b89'
    ctx.fillText(String(i+1).padStart(2,'0'),berth.x,berth.y-berth.facing*44+3)
  }
  drawRadiationFields(ctx, map, rt.elapsed, view)
  if (rt.docking?.id === 'haven') {
    const docking = rt.docking, t = Math.min(1, docking.time / 0.7)
    const reach = 10 + 25 * (docking.phase === 'out' ? t : 1 - t)
    ctx.save(); ctx.translate(havenPosition(s).x, havenPosition(s).y); ctx.rotate(docking.targetAngle)
    ctx.strokeStyle = '#65efb2'; ctx.lineWidth = 1.6
    ctx.beginPath()
    for (const sign of [-1, 1]) { ctx.moveTo(-9, sign * reach); ctx.lineTo(4, sign * reach); ctx.lineTo(4, sign * (reach + 6)) }
    ctx.stroke(); ctx.restore()
  }
  drawTerminals(ctx,s,rt,ship,undefined,view)
  drawRadiationSources(ctx, ship, rt.elapsed, map, view)
  for (const gate of GATES) {
    if(!inRenderView({x:gate.x+gate.w/2,y:gate.y+gate.h/2},Math.max(gate.w,gate.h)/2+30,view))continue
    const progress = doorProgress(s, gate.id)
    if (progress >= 1 && gate.kind === 'rubble') continue
    drawGateObject(ctx, gate, progress)
  }
  for (const socket of SOCKETS) {
    if(!inRenderView(socket.pos,130,view))continue
    const powered = !!s.power[socket.id]
    drawExpeditionObject(ctx, 'socket', socket.pos, { active: powered, time: rt.elapsed })
    if (powered) drawReceiverCurrent(ctx, socket.pos, rt.elapsed)
  }
  if (inRenderView(IGNITION_CRADLE, 135, view)) drawIgnitionCradle(ctx,s,rt)
  for (const item of PICKUPS) {
    if (moduleInstalled(s, item.id) || rt.recovery?.id === item.id) continue
    const pos = cargoPos(item.id,item.pos)
    if(!inRenderView(pos,120,view))continue
    drawCargo(ctx,item.id,pos,{time:rt.elapsed,laserGlow:rt.objects[item.id]?.laserGlow})
  }
  CACHES.forEach(cache => {
    if (s.caches.includes(cache.id) || rt.recovery?.id === cache.id) return
    const pos = cargoPos(cache.id,cache.pos)
    if(!inRenderView(pos,120,view))return
    drawCargo(ctx,cache.id,pos,{time:rt.elapsed,laserGlow:rt.objects[cache.id]?.laserGlow})
  })
  for (const pod of SURVIVAL_PODS) {
    if (s.rescuedPods.includes(pod.id) || rt.recovery?.id===pod.id) continue
    const body=rt.objects[pod.id], released=podReleased(s,pod.id)
    const pos = cargoPos(pod.id,pod.pos)
    if(!inRenderView(pos,120,view))continue
    drawCargo(ctx,pod.id,pos,{time:released ? rt.elapsed : 0,laserGlow:body?.laserGlow})
  }
  if (!s.core) {
    const pos = cargoPos('core',CORE_POSITION)
    if(inRenderView(pos,120,view))drawCargo(ctx,'core',pos,{active:coreReleased(s),time:rt.coreLatch?.cargoTime ?? rt.elapsed,laserGlow:rt.objects.core?.laserGlow})
  }
  ctx.restore()
}

export function drawExpeditionMap(ctx: CanvasRenderingContext2D, s: Expedition, ship: Ship, width: number, height: number, expanded: boolean, overview = false, revealed = false, zoom = 1, focus?: Vector2) {
  const compact = width < 700
  const { region,w,h,x,y,header,scale,point } = surveyView(ship.pos,width,height,overview,zoom,focus)
  ctx.save()
  if (expanded) { ctx.fillStyle = '#000b'; ctx.fillRect(0, 0, width, height) }
  ctx.fillStyle = '#051111f7'; ctx.fillRect(x, y, w, h)
  ctx.strokeStyle = '#377669'; ctx.lineWidth = 1; ctx.strokeRect(x, y, w, h)
  ctx.fillStyle = '#112b27'; ctx.fillRect(x+1,y+1,w-2,header-1)
  ctx.fillStyle = '#82efbb'; ctx.fillRect(x,y,3,header)
  ctx.fillStyle = '#d1f8e7'; ctx.textAlign = 'left'
  ctx.font = `bold ${compact ? 12 : 15}px monospace`
  const title = overview ? `${station.name.toUpperCase()} / STATION SURVEY` : region.name.toUpperCase()
  ctx.fillText(revealed ? `${title} / DEV REVEAL` : title, x + 14, y + 21, w - 60)
  ctx.textAlign = 'right'
  ctx.fillStyle = '#9adebf'
  ctx.fillText(`${zoom}×`, x+w-14,y+21)
  if(!compact) {
    ctx.font = '12px monospace'
    ctx.fillStyle = '#b4d7cf'
    ctx.fillText(`X ${Math.round(ship.pos.x)}   Y ${Math.round(ship.pos.y)}`, x+w-70, y+21)
  }
  const contacts = surveyContacts(s, revealed)
  const visible = contacts.map(c => ({...c, pos: point(c.pos)})).filter(({pos}) =>
    pos.x >= x && pos.x <= x+w && pos.y >= y+header && pos.y <= y+h)
  drawSurveyKey(ctx, new Set(visible.map(c => c.kind)), width)
  ctx.beginPath(); ctx.rect(x+1,y+header,w-2,h-header-1); ctx.clip()
  ctx.strokeStyle = '#77b69d17'; ctx.lineWidth = 1
  const origin = point({x:0, y:0}), step = (scale < .15 ? 1000 : 250) * scale
  ctx.beginPath()
  for (let i = origin.x % step; i < width; i += step) { ctx.moveTo(i,y); ctx.lineTo(i,y+h) }
  for (let i = origin.y % step; i < y+h; i += step) { ctx.moveTo(x,i); ctx.lineTo(x+w,i) }
  ctx.stroke()
  const map = expeditionMap(s)
  const trace = (shape: readonly Vector2[]) => {
    shape.forEach((p, i) => { const q = point(p); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y) }); ctx.closePath()
  }
  // Round survey footprints reveal actual traversed geometry, with no room
  // boxes, route graph or hints about unseen rooms behind closed passages.
  ctx.save()
  if (!revealed) {
    ctx.beginPath()
    for (const id of s.surveyed ?? []) {
      const p = point(surveyPoint(id)), radius = SURVEY_RADIUS * scale
      if (p.x+radius<x || p.x-radius>x+w || p.y+radius<y+header || p.y-radius>y+h) continue
      ctx.moveTo(p.x + radius, p.y); ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
    }
    ctx.clip()
  }
  ctx.beginPath(); trace(map.boundary)
  // Use the stencil for the station's concave outline. Ear clipping the
  // entire perimeter on each pan would be quadratic in the vertex count.
  ctx.save(); ctx.clip()
  ctx.fillStyle = '#10241c'; ctx.fillRect(x,y,w,h)
  ctx.restore()
  ctx.strokeStyle = '#668d7d'; ctx.lineWidth = 1.2; ctx.stroke()
  for (const shape of map.obstacles) {
    ctx.beginPath(); trace(shape); ctx.fillStyle = '#040e10'; ctx.fill()
    ctx.strokeStyle = '#668d7d'; ctx.lineWidth = 1; ctx.stroke()
  }
  for (const source of RADIATION_SOURCES) {
    if (map.containedRadiation?.includes(source.id)) continue
    const footprint = radiationFootprint(source, map).map(point)
    ctx.beginPath(); footprint.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)); ctx.closePath()
    ctx.fillStyle = '#b8a0ff40'; ctx.fill()
    const p = point(source.pos); ctx.strokeStyle = '#c1adff'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(p.x, p.y - 4); ctx.lineTo(p.x + 4, p.y); ctx.lineTo(p.x, p.y + 4); ctx.lineTo(p.x - 4, p.y); ctx.closePath(); ctx.stroke()
  }
  for (const berth of BERTHS) {
    const active = s.campaign.berths.includes(berth.id)
    if (!revealed && !active) continue
    const p = point(berth.pos); ctx.strokeStyle = active ? '#65ab91' : '#394b47'; ctx.strokeRect(p.x-3,p.y-3,6,6)
  }
  ctx.restore()
  const pilot = point(ship.pos)
  // Keep small type clear of symbols at fit and zoom, including moving loads.
  const occupied = [...visible.map(c => c.pos), pilot]
  function label(text: string, origin: Vector2) {
    const halfWidth = ctx.measureText(text).width / 2 + 10
    const offset = [0,-15,15,-30,30].find(dy => occupied.every(p =>
      Math.abs(origin.x-p.x) > halfWidth || Math.abs(origin.y+dy-4-p.y) > 13)) ?? 0
    ctx.lineWidth = 3; ctx.strokeStyle = '#071615'
    ctx.strokeText(text, origin.x, origin.y + offset)
    ctx.fillText(text, origin.x, origin.y + offset)
  }
  if (expanded && !overview) for (const room of SECTORS) {
    if (!revealed && !s.visited.includes(room.id)) continue
    const p = point(SURVEY_LABEL_POSITIONS[room.id]); ctx.fillStyle = room.color
    ctx.font = `${compact ? 9 : 12}px monospace`; ctx.textAlign = 'center'; label(room.name.toUpperCase(), p)
  }
  if (overview) for (const region of REGIONS) {
    if (!revealed && !region.rooms.some(id => s.visited.includes(id))) continue
    const p = point({x:region.bounds[0]+region.bounds[2]/2,y:region.bounds[1]+80})
    ctx.fillStyle='#8ab8a7'; ctx.font=`${compact ? 9 : 12}px monospace`; ctx.textAlign='center'; label(region.name.toUpperCase(),p)
  }
  for (const contact of visible) drawSurveySymbol(ctx,contact.kind,contact.pos,contact.locked)
  ctx.translate(pilot.x, pilot.y); ctx.rotate(ship.angle)
  ctx.strokeStyle = '#081515'; ctx.lineWidth = 3
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3,0); ctx.lineTo(-6, 5); ctx.closePath(); ctx.stroke(); ctx.fill()
  ctx.restore()
}

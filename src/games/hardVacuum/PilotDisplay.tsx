import { memo } from 'react'
import { AudioLines, Map, Pause, ShieldOff } from 'lucide-react'
import type { FlightTelemetry } from './flightTelemetry'
import { ControlLabel } from './ControlPrompt'

/** The pilot's top-down silhouette follows the paired nacelles and nose of shipRender.
 * A small version is used on the drift scale, the full drawing in the maintenance view. */
const ShipPlan = memo(function ShipPlan({ detailed = false }: { detailed?: boolean }) {
  return <g stroke="currentColor" strokeWidth={detailed ? .32 : 1.2} fill="#173e39" strokeLinejoin="round">
    <path d="M18 0 5 8 -10 7 -14 3V-3L-10 -7 5 -8Z"/>
    {detailed && <path d="M16 0 4 5H-8L-11 2V-2L-8 -5H4Z M4 5 5 8 M4 -5 5 -8 M-8 5 -10 7 M-8 -5 -10 -7 M-11 2 -14 3 M-11 -2 -14 -3" fill="#0a2325"/>}
    {[-1,1].map(side=><g key={side} transform={`translate(0 ${side*8.5})`}>
      <path d="M-19 0 -18 -2.5 -4 -3 -1 0 -4 3 -18 2.5Z"/>
      {detailed && <path d="M-18 0 -17 -1.5 -5 -2 -3 0 -5 2 -17 1.5Z M-15 -1.5V1.5 M-14 -1.5V1.5 M-13 -1.5V1.5 M-6 -2V2" fill="#0b2020"/>}
    </g>)}
    <path d="M10 0 3 3 -3 2.5 -4 0 -3 -2.5 3 -3Z" fill="#81e3ff" stroke="#98eaff"/>
    {detailed && <path d="M8 0 2 2 -2 1.5 -3 0 -2 -1.5 2 -2Z M2 2V-2 M-6 -5V5 M-9 -4V4" fill="#135563"/>}
  </g>
})

const graduations = Array.from({length:36},(_,i)=>{
  const a=i*Math.PI/18, x=Math.cos(a), y=Math.sin(a), radius=i%9 ? 30 : 26
  return `M${x*33} ${y*33}L${x*radius} ${y*radius}`
}).join(' ')

export function DriftDial({heading, course}:Pick<FlightTelemetry,'heading'|'course'>) {
  return <svg className="hud-drift" viewBox="-40 -40 80 80" role="img" aria-label="Ship heading and direction of travel">
    <circle r="33" fill="#071616" stroke="#38625a"/>
    <path d={graduations} stroke="#78a89e" strokeWidth="1.5"/>
    <g className="hud-heading" style={{transform:`rotate(${heading}deg)`}}>
      <ShipPlan/>
      <path fill="#a5ffce" d="M25 0 20 -3V3Z"/>
    </g>
    {course!==undefined && <path className="hud-course" transform={`rotate(${course})`} d="M29 -6 39 0 29 6Z" fill="#ffc075" stroke="#ffce92"/>}
  </svg>
}

export function ShipBlueprint() {
  return <svg className="hv-blueprint" viewBox="-36 -18 72 36" aria-hidden="true">
    <g stroke="#478a78" strokeWidth=".22" fill="none">
      <path strokeDasharray="1 1" d="M-36 0H36 M0 -18V18 M-26 -11.5H26 M-26 11.5H26"/>
      <path d="M-19 -13V-17 M18 -13V-17 M-19 -15H18 M22 -11.5V11.5 M21 -11.5H23 M21 11.5H23 M-23 -8H-27V8H-23"/>
    </g>
    <ShipPlan detailed/>
  </svg>
}

export function FlightTools({onMap,onJournal,onPause}:{
  onMap?:()=>void;onJournal:()=>void;onPause:()=>void
}) {
  return <nav className="hud-console-nav" aria-label="Flight tools">
    {onMap && <button onClick={onMap} aria-label="Station map" aria-keyshortcuts="M"><Map/><span><ControlLabel label="Map" keyboard="M" action="map"/></span></button>}
    <button onClick={onJournal} aria-label="Flight recorder" aria-keyshortcuts="G"><AudioLines/><span><ControlLabel label="Log" keyboard="G" action="journal"/></span></button>
    <button onClick={onPause} aria-label="Pause game" aria-keyshortcuts="P Escape"><Pause/><span><ControlLabel label="Pause" keyboard="P" action="pause"/></span></button>
  </nav>
}

export function HullWarning() {
  return <div role="alert" className="hud-hull-warning"><ShieldOff/>Hull exposed</div>
}

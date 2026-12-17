import { SHIP_MAX_SPEED } from './tuning'
import { DOCK_SPEED } from './expeditionPhysics'
import type { FlightTelemetry } from './flightTelemetry'
import type { CSSProperties, ReactNode } from 'react'
import type { Expedition } from './expedition'
import { expeditionMap, maxShields, near } from './expedition'
import { havenPosition, havenReady } from './campaign'
import { blasterCapacity } from './upgrades'
import { radiationAt, RADIATION_CAPACITY, radiationFraction, RADIATION_HULL_LIMIT } from './radiation'
import { Rocket, RadioTower, Shield, Zap, Radiation } from 'lucide-react'
import { DriftDial, FlightTools, HullWarning } from './PilotDisplay'
import './flightHud.css'
import { ControlLabel } from './ControlPrompt'

function Meter({ label, value, max, color, segmented = false, valueText, shortcut, onClick, disabled }: {
  label: string; value: number; max: number; color: string; segmented?: boolean
  valueText?: string; shortcut?: string; onClick?: () => void; disabled?: boolean
}) {
  const reading = valueText ?? `${value}/${max}`
  const Symbol = label === 'Shields' ? Shield : label === 'Blaster' ? Rocket : Radiation
  const contents = <>
    <span className="hud-meter-label"><Symbol style={{color}}/><span>{shortcut ? <ControlLabel label={label} keyboard={shortcut} action="blaster" /> : label}</span></span>
    <span className="hud-meter-track" aria-hidden="true">
      {segmented ? Array.from({ length: max }, (_, index) => <span key={index} className={`hud-meter-segment ${index < value ? 'is-filled' : ''}`} />)
        : <span className="hud-meter-continuous"><span style={{ width: `${Math.max(0, Math.min(100, value / max * 100))}%` }} /></span>}
    </span>
    <span className="hud-meter-value">{reading}</span>
  </>
  return onClick
    ? <button className="hud-instrument" style={{ color }} onClick={onClick} disabled={disabled} aria-label={`Fire ${label.toLowerCase()}, ${value} of ${max} charges`} aria-keyshortcuts={shortcut}>{contents}</button>
    : <div className="hud-instrument" style={{ color }} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value} aria-valuetext={reading}>{contents}</div>
}

function EquipmentButton({ label, shortcut, onClick, disabled, children }: {
  label: string; shortcut: string; onClick: () => void; disabled: boolean; children?: ReactNode
}) {
  return <button className="hud-equipment-button" onClick={onClick} disabled={disabled} aria-label={label} aria-keyshortcuts={shortcut}>
    {children}
  </button>
}

const track = (fraction: number) => ({ '--empty': Math.max(0, 100 - fraction * 100) + '%' }) as CSSProperties

function FlightReadings({ instruments }: { instruments: FlightTelemetry }) {
  const { speed, fast, dock, laser, cooling, load } = instruments
  return <div className="hud-readings">
    <DriftDial {...instruments}/>
    <div className="hud-motion" data-tone={fast ? 'caution' : dock === 'ready' ? 'ready' : undefined}>
      <span>{dock === 'ready' ? 'Dock ready' : dock ? 'Dock limit' : 'Speed'}</span>
      <strong>{speed}{dock && <small>/{DOCK_SPEED}</small>}</strong>
      <i aria-hidden="true" style={track(speed / (dock ? DOCK_SPEED : SHIP_MAX_SPEED))} />
    </div>
    <div className="hud-beam" data-tone={cooling ? 'caution' : undefined}>
      <span><Zap/>{cooling ? 'Cooling' : 'Laser'}</span>
      <strong>{laser}%</strong>
      <i aria-hidden="true" style={track(laser / 100)} />
    </div>
    {load && <div className="hud-load" data-tone={load.fast ? 'caution' : undefined}>
      <span>{load.phase}</span><strong>{load.name}</strong>
      {load.progress !== undefined && <i aria-hidden="true" style={track(load.progress)} />}
    </div>}
  </div>
}

export function FlightInstruments({ state, shields, room, instruments, saveIssue, onMap, onJournal, onPause, onBlaster, onTeleport }: {
  state: Expedition; shields: number; room: string; instruments: FlightTelemetry; saveIssue?: string
  onMap: () => void; onJournal: () => void; onPause: () => void
  onBlaster: () => void; onTeleport: () => void
}) {
  const radiation = radiationAt(state.position, expeditionMap(state)), exposed = radiation.intensity > 0
  const radiationInstalled = state.upgrades.includes('radiation')
  const protectedFromRadiation = radiationInstalled && state.radiationCharge > 0
  const radiationLow = radiationFraction(state) < .3
  const radiationColor = exposed && (!protectedFromRadiation || radiationLow) ? '#ff927c' : '#c1adff'
  const radiationWarning = !protectedFromRadiation ? 'Radiation · Leave now' : radiationLow ? 'Radiation reserve low' : 'Radiation exposure'
  const hullExposed = !state.impactShieldInstalled || shields === 0
  return <div className="flight-hud flight-hud-expedition">
    <div className="hud-location">
      <div className="hud-room">{room}</div>
      {!state.campaign.journey?.riding && <FlightReadings instruments={instruments} />}
      <dl className="hud-credits" aria-label="Credits">
        <div><dt>Carried</dt><dd>{state.credits.toLocaleString()}</dd></div>
        <div><dt>Banked</dt><dd>{state.banked.toLocaleString()}</dd></div>
      </dl>
    </div>
    <section className="hud-console" aria-label="Ship systems">
      <FlightTools onMap={onMap} onJournal={onJournal} onPause={onPause}/>
      {(state.impactShieldInstalled || radiationInstalled || exposed || state.blasterInstalled) && <div className="hud-meters">
        {state.impactShieldInstalled && <Meter label="Shields" value={shields} max={maxShields(state)} color={shields === 0 ? '#ff927c' : '#69dbab'} segmented />}
        {(radiationInstalled || exposed) && <Meter label="Radiation" value={radiationInstalled ? Math.round(state.radiationCharge) : 0} max={RADIATION_CAPACITY} valueText={radiationInstalled ? `${Math.ceil(radiationFraction(state)*100)}%` : '—'} color={radiationColor} />}
        {state.blasterInstalled && <Meter label="Blaster" value={state.blasterCharges} max={blasterCapacity(state)} color="#ff8278" segmented shortcut="B" onClick={onBlaster} disabled={state.blasterCharges === 0} />}
      </div>}
      {(hullExposed || exposed || saveIssue) && <div className="hud-warnings">
        {saveIssue && <div role="alert" className="hud-save-warning">{saveIssue}</div>}
        {hullExposed && <HullWarning/>}
        {exposed && <div role="alert" style={{ color: radiationColor }}>
          <div>{radiationWarning}</div>
          <div className="hud-warning-detail">{protectedFromRadiation ? radiation.source?.name : `${(Math.max(0, RADIATION_HULL_LIMIT - state.radiationExposure) / radiation.intensity).toFixed(1)}s at current dose`}</div>
        </div>}
      </div>}
      {state.teleporterInstalled && <div className="hud-equipment" aria-label="Ship equipment">
        <EquipmentButton label="Teleport to Haven" shortcut="T" onClick={onTeleport} disabled={!havenReady(state) || near(state.position, havenPosition(state), 130)}><RadioTower/><span><ControlLabel label="Teleport" keyboard="T" action="teleport" /></span></EquipmentButton>
      </div>}
    </section>
  </div>
}

import { useState } from 'react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { CarPreview } from './CarPreview'
import { MODELS, PAINTS } from './cars'
import type { PlayerCar } from './cars'

export function Garage({ car, onApply, onClose }: {
  car: PlayerCar
  onApply: (car: PlayerCar) => void
  onClose: () => void
}) {
  const [chassis, setChassis] = useState(car.chassis)
  const [paint, setPaint] = useState(car.paint)
  return (
    <KeyboardDialog label="Bumper Ball garage" focusKey="bumper-garage" onClose={onClose} className="bumper-overlay">
      <div className="bumper-menu bumper-garage" data-menu-grid="rows">
        <p className="bumper-eyebrow">Bumper Ball / Blue team</p>
        <h2 className="bumper-dialog-title">GARAGE</h2>
        <div className="garage-models" role="radiogroup" aria-label="Car">
          {MODELS.map(model => (
            <button key={model.name} type="button" className="bumper-button" role="radio"
              aria-checked={model === chassis} aria-label={model.name} aria-describedby={`specs-${model.name}`}
              data-initial-focus={model === car.chassis || undefined} onClick={() => setChassis(model)}>
              <CarPreview car={{ chassis: model, paint }} />
              <strong>{model.name}</strong>
              <span className="garage-specs" id={`specs-${model.name}`}>
                <span>Top speed <b>{Math.round(model.speed)}</b></span>
                <span>Acceleration <b>{model.acceleration}</b></span>
                <span>Weight <b>{Math.round(model.weight * 100)}</b></span>
                <span>Boost cooldown <b>{model.cooldown.toFixed(1)}s</b></span>
              </span>
            </button>
          ))}
        </div>
        <p className="garage-hint">Heavier cars hit harder. Shorter cooldowns let you boost more often.</p>
        <div className="garage-paints" role="radiogroup" aria-label="Color scheme">
          {PAINTS.map(color => (
            <button key={color.name} type="button" className="bumper-button" role="radio"
              aria-checked={color === paint} onClick={() => setPaint(color)}>
              <span style={{ background: `linear-gradient(120deg, ${color.body} 50%, ${color.trim} 50% 67%, ${color.shade} 67%)` }} />
              {color.name}
            </button>
          ))}
        </div>
        <div className="garage-actions">
          <button type="button" className="bumper-button" onClick={() => onApply({ chassis, paint })}>Use {chassis.name}</button>
          <button type="button" className="bumper-button bumper-button-secondary" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </KeyboardDialog>
  )
}

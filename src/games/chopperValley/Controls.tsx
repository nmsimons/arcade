import { useState } from 'react'
import { ArrowLeft, Gamepad2, Keyboard } from 'lucide-react'
import { actionButton, chartButton, hoverButton, jumpButton, powerButton } from './buttons'

type Topic = 'On foot' | 'Helicopter' | 'Climbing' | 'Pickup'
type Binding = [action: string, keyboard: string, controller: string]

export function Controls({
  initial = 'On foot',
  working = true,
  training = false,
  pickup = true,
  back,
}: {
  initial?: Topic
  working?: boolean
  training?: boolean
  pickup?: boolean
  back: () => void
}) {
  const [topic, select] = useState(initial)
  const topics: Topic[] = ['On foot', 'Helicopter', 'Climbing']
  if (pickup) topics.push('Pickup')
  const action = actionButton.label
  const jump = jumpButton.label
  const power = powerButton.label
  const door = 'Y / △'
  const map = chartButton(topic === 'On foot' || topic === 'Climbing')
  const rows: Binding[] = []
  let tip = ''
  switch (topic) {
    case 'On foot':
      rows.push(
        ['Move', 'WASD or arrows', 'Left stick'],
        ['Run', 'Hold Shift', 'Full left stick'],
        ['Jump, vault or swim kick', 'Space', jump],
        ['Crouch or drop', 'Q', 'B / ○'],
        [working ? 'Use, carry or talk' : 'Use or carry', 'E', action],
        ['Enter vehicle', 'E', door],
        ['Look around', '—', 'Right stick'],
        ['First person', '—', 'Hold LT / L2'],
      )
      if (working) {
        rows.push(
          ['Rear door', 'X', action],
          ['Start conversation', 'T', 'D-pad →'],
          ['Choose reply', '← →', 'D-pad ← →'],
          ['Leave conversation', 'Q', 'B / ○'],
          ['Lift or set down patient', 'G', 'RT / R2'],
          ['Call Pepper out', 'Z', 'D-pad ←'],
          ['Pet Pepper or play fetch', 'X', action],
        )
        tip = 'Call Pepper beside a front door. Pick up the ball outside your cabin. Hold to wind up and release to throw.'
      } else tip = 'Hold jump for more height. Run and jump at a low obstacle to vault it.'
      break
    case 'Helicopter':
      rows.push(
        ['Start or shut down', 'Hold I', 'Hold ' + power],
        ['Flight RPM or idle', 'Tap I', 'Tap ' + power],
        ['Raise or lower collective', 'W / S', 'RT / R2'],
        ['Tilt helicopter', 'Arrow keys', 'Left stick'],
        ['Turn', 'A / D', 'Right stick ↔'],
        ['Auto-hover', 'H', hoverButton.label],
        ['Exit or rappel', 'E', door],
        ['Find fuel', 'Hold F', 'Hold B / ○'],
        ['Searchlight', 'L', 'D-pad ↓'],
        ['Overhead view', 'O', 'R3'],
        ['Camera tilt', '—', 'Right stick ↕'],
        ['Look around', '—', 'LT / L2 + right stick'],
      )
      if (working) rows.push(['Release tether', 'Q', jump])
      tip = 'The white tick marks hover power. Level off before engaging auto-hover. Holding the engine button for two seconds in flight cuts fuel.'
      break
    case 'Climbing':
      rows.push(
        ['Grab ladder or rope', 'E', action],
        ['Grab a hold or pilot line', 'Space', jump],
        ['Climb or descend', 'W / S', 'Left stick ↕'],
        ['Shimmy, swing or turn', 'A / D', 'Left stick ↔'],
        ['Push off a rope', 'E', 'RT / R2'],
        ['Leap or wall jump', 'Space', jump],
        ['Rappel from a ledge', '↓ while hanging', 'Left stick ↓ while hanging'],
        ['Let go', 'Q', 'B / ○'],
        ['Clip into pilot line', 'E', door],
        ['Steer parachute', 'WASD', 'Left stick'],
      )
      tip = 'The helicopter line reaches 25 m. Climb all the way up to board. Your parachute opens automatically on long drops.'
      break
    case 'Pickup':
      rows.push(
        ['Drive', 'W', 'RT / R2'],
        ['Reverse', 'S', 'LT / L2'],
        ['Steer', 'A / D', 'Left stick ↔'],
        ['Brake', 'Space', 'B / ○'],
        ['Headlights', 'L', 'D-pad ↓'],
        ['Look around', '—', 'Right stick ↔'],
        ['Exit when stopped', 'E', door],
      )
      tip = 'To stow the medical bag, carry it to the tailgate.'
  }
  rows.push(['Map', 'Hold C', 'Hold ' + map.label], ['Next landing site', 'M', map.short + ' + Y'])
  if (working || training) rows.push([training ? 'Pilot logbook' : 'Job board', 'J', 'D-pad ↑'])
  rows.push(['Pause', 'Esc or P', 'Menu / Options'])
  return (
    <section className="menu-surface valley-controls">
      <div className="valley-menu-heading">
        <h2>Controls</h2>
        <button data-slot="back" onClick={back}><ArrowLeft size={17} /> Back</button>
      </div>
      <div className="valley-topics" role="group" aria-label="Controls by activity">
        {/* Reopening the guide starts on the current activity, even if the dialog remembered a different button. */}
        {topics.map(name => (
          <button data-slot="topic" key={name} autoFocus={name === initial} data-initial-focus={name === initial || undefined}
            aria-pressed={name === topic} onClick={() => select(name)}>{name}</button>
        ))}
      </div>
      <div key={topic} className="valley-bindings" data-controller-scroll>
        <table aria-label={topic + ' controls'}>
          <thead><tr>
            <th scope="col">Action</th>
            <th scope="col"><Keyboard size={16} /> Keyboard</th>
            <th scope="col"><Gamepad2 size={16} /> Controller</th>
          </tr></thead>
          <tbody>
            {rows.map(([name, keys, pad]) => (
              <tr key={name}><th scope="row">{name}</th><td>{keys}</td><td>{pad}</td></tr>
            ))}
          </tbody>
        </table>
        {tip && <p>{tip}</p>}
      </div>
    </section>
  )
}

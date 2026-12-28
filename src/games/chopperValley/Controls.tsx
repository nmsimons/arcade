import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Gamepad2, Keyboard } from 'lucide-react'
import { actionButton, chartButton, hoverButton, jumpButton, powerButton, sprintButton } from './buttons'
import { DialogPad } from './DialogPad'
import { cycleTab } from './menuNavigation'

type Topic = 'On foot' | 'Helicopter' | 'Climbing' | 'SUV' | 'Menus'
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
  const bindings = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useLayoutEffect(() => {
    const list = bindings.current!
    const update = () => setMore(list.scrollTop + list.clientHeight < list.scrollHeight - 2)
    const observer = new ResizeObserver(update)
    observer.observe(list)
    list.addEventListener('scroll', update)
    update()
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', update)
    }
  }, [topic])
  const topics: Topic[] = ['On foot', 'Helicopter', 'Climbing']
  if (pickup) topics.push('SUV')
  topics.push('Menus')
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
        ['Move', 'WASD or arrows', 'Left stick · Full to jog'],
        ['Sprint', 'Hold Shift', 'Hold ' + sprintButton.label],
        ['Jump, vault or swim kick', 'Space', jump],
        ['Crouch or drop', 'Q', 'B / ○'],
        [working ? 'Interact or greet' : 'Use or carry', 'E', action],
        ['Enter vehicle', 'E', door],
        ['Unload at cockpit step', 'X', action],
        ['Look around', ', / . and [ / ]', 'Right stick'],
        ['First person', 'Hold B + arrows', 'Hold LT / L2 + right stick'],
        ['Binoculars · 2×, 4×, 8×, 1×', 'Hold B, tap Space', 'Hold LT / L2, click R3'],
      )
      if (working) {
        rows.push(
          ['Rear door', 'X', action],
          ['Lift or set down patient', 'G', 'RT / R2'],
          ['Call Pepper / let her out', 'Z', 'D-pad ←'],
          ['Pet Pepper or play fetch', 'X', action],
        )
        tip = 'Whistle from land or water. Call Pepper out beside a front door. Pick up the ball outside your cabin. Hold to wind up and release to throw.'
      } else tip = 'Hold jump for more height. Sprint and jump at a low obstacle to vault it.'
      if (!training) rows.push(
        ['Use mill controls', 'E', action],
        ['Move mill crane', 'WASD or arrows', 'Left stick'],
        ['Lift or lower bundle', 'E', action],
        ['Fine adjustments', 'Hold E + move', 'Hold ' + action + ' + stick'],
        ['Leave crane', 'Q', 'B / ○'],
      )
      break
    case 'Helicopter':
      rows.push(
        ['Start or shut down', 'Hold I', 'Hold ' + power],
        ['Flight RPM or idle', 'Tap I', 'Tap ' + power],
        ['Raise or lower collective', 'W / S', 'RT / R2'],
        ['Tilt helicopter', 'Arrows · Shift for half', 'Left stick'],
        ['Turn', 'A / D', 'Right stick ↔'],
        ['Auto-hover', 'H', hoverButton.label],
        ['Exit or rappel in auto-hover', 'E', door],
        ['Find fuel', 'Hold F', 'Hold B / ○'],
        ['Searchlight', 'L', 'D-pad ↓'],
        ['Overhead view', 'O', 'R3'],
        ['Camera tilt', '[ / ]', 'Right stick ↕'],
        ['Reset camera tilt', '\\', 'L3'],
        ['Look around', 'Hold , or .', 'LT / L2 + right stick'],
      )
      if (working) rows.push(
        ['Release tether', 'Q', jump],
        ['Open or stow aerial camera', 'Space', jump],
        ['Aim lens in auto-hover', 'Arrow keys', 'Left stick'],
        ['Inspect span / report gap', 'Space', jump],
        ['Choose marker position', '← / →', 'Left stick ↔'],
        ['Close span view', 'B', 'D-pad ←'],
      )
      tip = 'The white tick marks hover power. Level off before engaging auto-hover. Holding the engine button for two seconds in flight cuts fuel.'
      if (working) tip += ' For photo orders, hold a steady frame until the shutter clicks.'
      break
    case 'Climbing':
      rows.push(
        ['Grab ladder or rope', 'E', action],
        ['Grab a hold or pilot line', 'Space', jump],
        ['Climb or descend', 'W / S', 'Left stick ↕'],
        ['Shimmy, swing or turn', 'A / D', 'Left stick ↔'],
        ['Push off a rope', 'E', 'RT / R2'],
        ['Leap or wall jump', 'Space', jump],
        ['Lower over a rim', 'Q', 'B / ○'],
        ['Rappel from a ledge', 'S while hanging', 'Left stick ↓ while hanging'],
        ['Grab chimney wall', 'E', action],
        ['Let go', 'Q', 'B / ○'],
        ['Clip into pilot line', 'E', door],
        ['Hoist or rappel', 'W / S', 'Left stick ↕'],
        ['Swing on the pilot line', 'Tap WASD', 'Tilt lightly or flick'],
      )
      if (working) rows.push(['Fit rescue collar', 'E', action])
      tip = 'The helicopter line reaches 50 m. Center the stick to brake. Above 3 m, hold jump or drop to release. '
      if (working) tip += 'In auto-hover, bring anyone you can carry to the line. Fit the collar and ride up together. '
      tip += 'Walk into either end of a ladder and keep moving. Unprotected falls over 10 m end the flight.'
      break
    case 'SUV':
      rows.push(
        ['Drive', 'W', 'RT / R2'],
        ['Reverse', 'S', 'LT / L2'],
        ['Steer', 'A / D', 'Left stick ↔'],
        ['Brake', 'Space', 'B / ○'],
        ['Headlights', 'L', 'D-pad ↓'],
        ['Look around', 'Hold , or .', 'Right stick ↔'],
        ['Exit when stopped', 'E', door],
      )
      tip = 'To stow the medical bag, carry it to the tailgate.'
      break
    case 'Menus':
      rows.push(
        ['Move between choices', 'Arrows or Tab', 'D-pad or left stick'],
        ['Select', 'Enter or Space', jump],
        ['Go back', 'Esc', 'B / ○'],
        ['Change tab, site or print', 'Choose a button', 'LB / L1 or RB / R1'],
        ['Scroll', 'Mouse wheel', 'Right stick ↕'],
        ['Page up or down', 'PgUp or PgDn', 'LT / L2 or RT / R2'],
        ['Shortcuts', 'Choose a button', 'X / □ and Y / △'],
      )
      if (working) rows.push(
        ['Adjust payment', '← or → by 1¢', '← or → by $1'],
        ['Adjust by $25', 'Choose an amount', 'LB / L1 or RB / R1'],
      )
      tip = 'Look below the choices for shortcuts. Browsing with the bumpers keeps your current route.'
  }
  if (topic !== 'Menus') {
    if (working && topic !== 'Climbing') rows.push(['Reply when prompted', 'Tap X', 'Tap ' + action])
    rows.push(['Map', 'Hold C', 'Hold ' + map.label], ['Next landing site', 'M', map.short + ' + Y'])
    if (working || training) rows.push([training ? 'Pilot logbook' : 'Job board', 'J', 'D-pad ↑'])
    if (working) rows.push(['Switch tracked job', 'T', 'D-pad →'])
    rows.push(['Pause', 'Esc or P', 'Menu / Options'])
  }
  return (
    <section className="menu-surface valley-controls">
      <div className="valley-menu-heading">
        <h2>Controls</h2>
        <button data-slot="back" onClick={back}><ArrowLeft size={17} /> Back</button>
      </div>
      <div className="valley-topics" data-pad-tabs="topics" role="group" aria-label="Controls by activity">
        {/* Reopening the guide starts on the current activity, even if the dialog remembered a different button. */}
        {topics.map(name => (
          <button data-slot="topic" key={name} autoFocus={name === initial} data-initial-focus={name === initial || undefined}
            aria-pressed={name === topic} onClick={() => select(name)}>{name}</button>
        ))}
      </div>
      <div key={topic} ref={bindings} className="valley-bindings" data-controller-scroll>
        <table aria-label={topic === 'Menus' ? 'Menu controls' : topic + ' controls'}>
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
      {more && <button className="valley-more-controls" onClick={() => {
        const list = bindings.current!
        list.scrollBy({ top: list.clientHeight * .8, behavior: 'smooth' })
      }}>More controls ↓</button>}
      <DialogPad scroll bumpers={['Topic', cycleTab]} />
    </section>
  )
}

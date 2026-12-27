import { Check, ChevronRight, Pause } from 'lucide-react'
import { pinColors, type MissionRow } from './trackedJobs'
import type { MissionUpdate } from './daybook'

export function MissionStrip({ rows, updates, pad, switchJob }: {
  rows: MissionRow[]
  updates: MissionUpdate[]
  pad: boolean
  switchJob: () => void
}) {
  return <>
    {rows.map(({ slot, index, title, hint, held, focused, range, rescue }) => {
      const color = pinColors[slot]
      const active = focused && !held
      return (
        <span className="valley-objective" key={slot + index} data-slot={slot} data-focus={active}
          data-pad={pad && !held && !focused ? '' : undefined} data-held={held}>
          <b style={active ? { backgroundColor: color, borderColor: color, color: '#102321' } : { color }}>{slot}</b>
          <span className="valley-leg">
            <span className="valley-leg-heading" style={{ color }}>
              <strong>{rescue ? 'Rescue · ' : ''}{title}</strong>
              <span aria-hidden>{range}</span>
            </span>
            <span className="valley-leg-hint">{hint}</span>
          </span>
          {held ? <Pause size={14} aria-label="On hold" /> : focused ?
            <ChevronRight size={18} aria-label="Following" style={{ color }} /> :
            <button aria-keyshortcuts="T" aria-label={'Switch to job ' + slot} title={'Follow ' + title} onClick={switchJob}>
              <span>{pad ? 'D-pad →' : 'T'}</span>
            </button>}
        </span>
      )
    })}
    <MissionUpdates updates={updates} />
  </>
}

export function MissionUpdates({ updates }: { updates: MissionUpdate[] }) {
  return updates.map(n => (
    <span key={n.slot + n.until + n.message} className="valley-job-update" role="status">
      <b style={{ color: pinColors[n.slot] }}>{n.slot}</b>
      <span>{n.message}</span>
      {n.paid && <Check size={16} strokeWidth={3} aria-label="Complete" />}
    </span>
  ))
}

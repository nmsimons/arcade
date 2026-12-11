import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { STEPS_PER_BAR, STRIP_TARGETS, SYNTH_TARGETS } from '../music/musicPreset'
import type { Automation, AutomationPoint, AutomationTarget, Track } from '../music/musicPreset'
import { automationValue } from '../music/musicSequence'
import type { MusicEngine } from '../music/musicEngine'
import { Picker } from './EditorControls'
import { Button } from '@/components/ui/button'

/** A clip's automation (PianoRoll.tsx): one setting at a time, drawn as a line through points that loops with the
 * clip. Click to add a point and drag to place it; drag a point to move it; double-click or right-click to remove
 * it. Before the first point and after the last, the line holds level. */
const HEIGHT = 96, DOT = 5
const TARGET_LABELS: Record<AutomationTarget, string> = {
  level: 'Level', pan: 'Pan', reverb: 'Reverb send', delay: 'Delay send',
  cutoff: 'Cutoff', resonance: 'Resonance', osc1: 'Osc 1 level', osc2: 'Osc 2 level', osc3: 'Osc 3 level', noise: 'Noise',
}
/** The setting's own value, 0 to 1, where nothing is drawn. */
function resting(track: Track, target: AutomationTarget) {
  const p = track.synth
  switch (target) {
    case 'level': return track.level
    case 'pan': return (track.pan + 1) / 2
    case 'reverb': return track.reverb
    case 'delay': return track.delay
    case 'cutoff': return p?.cutoff ?? 0
    case 'resonance': return p?.resonance ?? 0
    case 'noise': return p?.noise ?? 0
    default: return p?.oscillators[Number(target[3]) - 1].level ?? 0
  }
}
const shown = (target: AutomationTarget, v: number) => target === 'pan'
  ? (Math.abs(v - .5) < .005 ? 'centre' : `${Math.round(Math.abs(v * 2 - 1) * 100)}% ${v < .5 ? 'L' : 'R'}`) : `${Math.round(v * 100)}%`

export function AutomationLane({ track, stepWidth, grid, keys, scrollLeft, engine, onChange }: {
  track: Track; stepWidth: number; grid: number; keys: number; scrollLeft: number
  engine: () => MusicEngine | null
  onChange: (automation: Automation | undefined) => void
}) {
  const targets = track.instrument === 'synth' ? [...STRIP_TARGETS, ...SYNTH_TARGETS] : STRIP_TARGETS
  const [chosen, setChosen] = useState<AutomationTarget>(() => targets.find(t => track.automation?.[t]?.length) ?? 'level')
  const target = targets.includes(chosen) ? chosen : 'level'
  const [drag, setDrag] = useState<{ index: number; points: AutomationPoint[] } | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const area = useRef<HTMLDivElement>(null), playhead = useRef<HTMLDivElement>(null)
  const loop = track.loopBars * STEPS_PER_BAR, width = loop * stepWidth
  const points = drag?.points ?? track.automation?.[target] ?? []

  useEffect(() => {
    let frame = 0
    const draw = () => {
      const e = engine(), line = playhead.current
      if (line) {
        const at = e?.playing ? e.position() : null
        line.style.display = at ? 'block' : 'none'
        if (at) line.style.transform = `translateX(${((at.bar * STEPS_PER_BAR + at.step) % loop) * stepWidth}px)`
      }
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [engine, loop, stepWidth])

  const save = (next: AutomationPoint[]) => {
    const automation: Automation = { ...track.automation }
    if (next.length) automation[target] = [...next].sort((a, b) => a.step - b.step)
    else delete automation[target]
    onChange(Object.keys(automation).length ? automation : undefined)
  }
  const place = (e: ReactPointerEvent): AutomationPoint => {
    const box = area.current!.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top
    return { step: Math.max(0, Math.min(loop, Math.round(x / stepWidth / grid) * grid)), value: Math.round(Math.max(0, Math.min(1, 1 - y / HEIGHT)) * 1000) / 1000 }
  }
  /** Points at the same step as the dragged one give way to it. */
  const settle = (list: AutomationPoint[], index: number) => list.filter((p, k) => k === index || p.step !== list[index].step)
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const hit = (e.target as HTMLElement).closest<SVGElement>('[data-point]')
    if (hit) { setDrag({ index: Number(hit.dataset.point), points: [...points] }); return }
    const point = place(e), next = [...points.filter(p => p.step !== point.step), point]
    setDrag({ index: next.length - 1, points: next })
  }
  const move = (e: ReactPointerEvent) => {
    if (!drag) { setHover(place(e).value); return }
    const next = drag.points.map((p, k) => k === drag.index ? place(e) : p)
    setDrag({ ...drag, points: next }); setHover(next[drag.index].value)
  }
  const up = () => {
    if (!drag) return
    save(settle(drag.points, drag.index)); setDrag(null)
  }
  const remove = (i: number) => save(points.filter((_, k) => k !== i))
  /** The point under the pointer. Found by position, as the lane holds the pointer while it is down. */
  const pointAt = (e: { clientX: number; clientY: number }) => {
    const box = area.current!.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top
    return points.findIndex(p => Math.hypot(p.step * stepWidth - x, (1 - p.value) * HEIGHT - y) <= DOT + 3)
  }

  const y = (v: number) => (1 - v) * HEIGHT
  const sortedPoints = [...points].sort((a, b) => a.step - b.step)
  const line = sortedPoints.length
    ? [[0, automationValue(sortedPoints, 0)!], ...sortedPoints.map(p => [p.step, p.value]), [loop, automationValue(sortedPoints, loop)!]]
    : [[0, resting(track, target)], [loop, resting(track, target)]]
  const label = hover ?? (sortedPoints.length ? null : resting(track, target))

  return <div className="automation-lane">
    <div className="automation-lane-head" style={{ width: keys }}>
      <Picker<AutomationTarget> label="Automated setting" value={target} className="w-full"
        options={targets.map(t => ({ value: t, label: `${track.automation?.[t]?.length ? '● ' : ''}${TARGET_LABELS[t]}` }))} onChange={setChosen} />
      <output>{label === null ? '' : shown(target, label)}</output>
      <Button type="button" variant="outline" size="xs" disabled={!points.length} onClick={() => save([])}>Clear</Button>
    </div>
    <div className="automation-lane-window">
      <div className="automation-lane-area" ref={area} style={{ width, height: HEIGHT, transform: `translateX(${-scrollLeft}px)`,
        backgroundSize: `${stepWidth * STEPS_PER_BAR}px 100%, ${stepWidth * 4}px 100%` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => { if (!drag) setHover(null) }}
        onDoubleClick={e => { const i = pointAt(e); if (i >= 0) remove(i) }}
        onContextMenu={e => { const i = pointAt(e); if (i >= 0) { e.preventDefault(); remove(i) } }}>
        <svg width={width} height={HEIGHT} aria-hidden={!points.length}>
          <polyline className={sortedPoints.length ? 'is-drawn' : 'is-resting'} fill="none" points={line.map(([s, v]) => `${s * stepWidth},${y(v)}`).join(' ')} />
          {points.map((p, i) => <circle key={i} data-point={i} cx={p.step * stepWidth} cy={y(p.value)} r={DOT} className={drag?.index === i ? 'is-dragged' : undefined} />)}
        </svg>
        <div className="automation-lane-playhead" ref={playhead} />
      </div>
    </div>
  </div>
}

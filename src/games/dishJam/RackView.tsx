import { ArrowDownToLine, ArrowUpFromLine, Check, DropletOff, X } from 'lucide-react'
import { address, blocker, dishes, occupant, same, type Cell, type Game, type Rack, type placement, type preview } from './puzzle'
import { Jet } from './Dishes'

const translate = ({ x, y }: Cell) => `translate(${x * 100 + 50} ${y * 100 + 50})`
const brackets = 'M-46 -28V-46H-28 M28 -46H46V-28 M46 28V46H28 M-28 46H-46V28'

export function RackView({ rack, game, view, landing, pointAt, select }: {
  rack: Rack; game: Game; view: ReturnType<typeof preview>; landing: ReturnType<typeof placement>
  pointAt: (point: Cell) => void; select: (point: Cell) => void
}) {
  const { load, zone, cursor, hand } = game
  const { board } = view
  const w = load.width * 100, h = load.height * 100
  const points = Array.from({ length: load.width * load.height }, (_, i) => ({ x: i % load.width, y: Math.floor(i / load.width) }))
  const active = zone === rack
  const title = rack === 'lower' ? 'Lower rack' : 'Upper rack'
  const canSelect = !hand || dishes[hand.id].rack === rack
  const focus = zone === 'lower' || zone === 'upper'
  const Icon = rack === 'lower' ? ArrowDownToLine : ArrowUpFromLine
  return <section aria-label={title} className={'dj-rack dj-' + rack} data-active={active}>
    <h2><Icon strokeWidth={3}/>{title}</h2>
    <div className="dj-rim">
      <div className="dj-rail" aria-hidden="true"/>
      <div className="dj-grid">
        <svg viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          <g className="dj-mechanism">
            {Array.from({ length: load.width * 4 }, (_, i) =>
              <path key={i} d={`M${12.5 + i * 25} 0v${h}`} stroke="#10383f" strokeWidth="2" opacity=".36"/>)}
            {Array.from({ length: load.height * 4 }, (_, i) =>
              <path key={i} d={`M0 ${12.5 + i * 25}h${w}`} stroke="#a6d5cf" strokeWidth="1" opacity=".23"/>)}
            {rack === 'lower' && <g transform={`translate(${w/2} ${h/2}) rotate(-15)`}>
              <circle r="36" fill="url(#dj-brushed)" stroke="#283e44" strokeWidth="3"/>
              <circle r="28" fill="#284f57" stroke="#183238" strokeWidth="6" strokeDasharray="2 4"/>
              {[-1, 1].map(side => <g key={side} transform={`scale(${side})`}>
                <path d={`M0 -10L${w*.4} -4q12 8 -1 14H0Z`} fill="url(#dj-brass)" stroke="#71492d" strokeWidth="1.5"/>
                {Array.from({ length: load.width * 2 }, (_, i) =>
                  <ellipse key={i} cx={24 + i * 16} cy="1" rx="3" ry="2" fill="#633e1d" stroke="#ffdf82"/>)}
              </g>)}
              <circle r="18" fill="url(#dj-brass)" stroke="#7e5826" strokeWidth="2"/>
              <circle r="10" fill="url(#dj-mug)" stroke="#885820"/>
            </g>}
          </g>
          <g className={active && hand ? 'dj-wire' : 'dj-wire dj-flex'} strokeLinecap="round">
            {Array.from({ length: load.width + 1 }, (_, i) => <g key={i}>
              <path d={`M${i*100} 0v${h}`} stroke="#805e40" strokeWidth="5"/>
              <path d={`M${i*100-0.6} 0v${h}`} stroke="#ffe4b9" strokeWidth="4"/>
              <path d={`M${i*100-1.4} 0v${h}`} stroke="#fffcf0" strokeWidth="1.3"/>
            </g>)}
            {Array.from({ length: load.height + 1 }, (_, i) => <rect key={i} x="-2" y={i*100-2.5} width={w+4} height="5" rx="2" fill="url(#dj-enamel)"/>)}
            {points.map(p => <g key={address(p)} transform={translate(p)}>
              {[-30, 30].map(x => <g key={x} transform={`translate(${x} 50)`}>
                <rect x="-2.4" y="-13" width="4.8" height="16" fill="url(#dj-enamel)" rx="2.4"/>
                <circle cy="-12" r="2.4" fill="#fff4d3"/>
              </g>)}
              {[-1,1].map(s => <g key={s} transform={`translate(${s*50} 0)`}>
                <rect x="-3.1" y="-7" width="6.2" height="12" rx="3" fill="url(#dj-enamel)"/>
                <circle cy="-6" r="3" fill="url(#dj-cream)"/>
              </g>)}
            </g>)}
          </g>
          {points.map(p => <g key={address(p)} transform={translate(p)}>
            <circle r="20" fill="#163e494d" stroke="#c4f5df55" strokeWidth="1"/>
            <circle r="15" stroke="#9ddccd55" fill="none" strokeDasharray="2 4"/>
            {blocker(board, p) && <circle r="6" fill="#254948" stroke="#c4f5df55"/>}
          </g>)}
          {points.map(p => !blocker(board, p) && !occupant(board, rack, p) &&
            <g key={address(p)} transform={translate(p)} opacity=".72">
              <g transform="scale(.73)"><Jet/></g>
            </g>)}
          {focus && !(active && landing) && <g transform={translate(cursor)} fill="none" strokeLinejoin="round" strokeLinecap="round">
            <path d={brackets} stroke="#143a40" strokeWidth="8"/>
            <path d={brackets} stroke={active ? '#ffce42' : '#d5ffff'} strokeWidth="5"/>
          </g>}
        </svg>
        {points.map(p => {
          const hit = occupant(board, rack, p)
          const wet = rack === 'upper' && hit ? !blocker(board, p) : undefined
          const dry = landing?.dry.some(cell => same(cell, p))
          const conflict = active && landing?.conflicts.some(cell => same(cell, p))
          const target = active && landing?.footprint.some(cell => same(cell, p))
          const mark = dry ? 'dry' : conflict ? 'invalid' : target ? landing?.kind === 'invalid' ? 'outline' : 'fit' : undefined
          const Badge = dry ? DropletOff : conflict ? X : mark === 'fit' ? Check : null
          return <button key={address(p)} tabIndex={-1} aria-label={title + ' ' + address(p) + (hit ? ', ' + dishes[hit.id].name : '')}
            disabled={!canSelect} data-point={address(p)} data-selected={focus && same(cursor, p)}
            style={{ left: p.x * 100/load.width + '%', top: p.y * 100/load.height + '%', width: 100/load.width + '%', height: 100/load.height + '%' }}
            onPointerMove={e => { if (e.pointerType === 'mouse' && canSelect) pointAt(p) }}
            onClick={() => select(p)}>
            {mark ? <span className="dj-target" data-placement={mark} aria-hidden="true">
              {Badge && <Badge/>}
            </span> : wet !== undefined && <span className="dj-lamp" data-wet={wet} aria-hidden="true">{wet ? '✓' : '×'}</span>}
            {p.y === 0 && <span className="dj-letter">{address(p)[0]}</span>}
            {p.x === 0 && <span className="dj-number">{p.y+1}</span>}
          </button>
        })}
      </div>
    </div>
  </section>
}

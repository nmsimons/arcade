import { lazy, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronLeft, ChevronRight, Helicopter, Navigation } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { cruiseSpeed } from './flight'
import { departureChart } from './riversideChart'
import { valleyName } from './blackwood'
import { savedMorning } from './autosave'
import { boundary, pads } from './valley'
import { mapCenter, mapRadius } from './relief'
import { chart } from './wattle/chart'
import { survey, grove, tileSize } from './wattle/survey'
import { rooms } from './wattle/rooms'
import { tile } from './wattle/scenery'
import { pads as wattlePads } from './wattle/plan'
import riversideImage from './riverside.webp'
import wattleImage from './wattle.webp'
import trainingImage from './training.webp'
import { airport } from './airport'
import { checkpoint, drills, lessons, logbook, qualified, stations } from './training'
import './dispatch.css'

const ChopperValleyGame = lazy(() => import('../ChopperValleyGame'))

const wattleNotes: Record<string, string> = {
  base: 'The apron opens onto a grass strip between the river and the highway. Follow the river south to town or cross Mill Bridge for the timber yard.',
  hospital:
    'Approach the roof over the east end of town. The stair tower and cooling plant are on the north side. The ambulance bay faces Hospital Road.',
  mill: 'The roof overlooks the log yard on the freight side of the river. Keep clear of the cyclone on the east wall.',
  works:
    'The turbine hall and pump house stand between the pond circuit and the road south. Follow the tailrace to the road bridge.',
  gorge:
    'A grass bench above the gorge. Pick up the narrow trail behind the cabin and follow the east bank upstream.',
  south:
    'The last service road ends at the intake. From here the river winds north through the gorge to the pondage.',
  lodge:
    'The mountain road swings across the spur below the guest rooms. Land beside the lodge and follow the road down towards town.',
  camp: 'A mess, bunkhouse and machinery shed at the end of the forestry road. The walking track climbs east towards Eagle Spur.',
  spur: 'A small clearing near the high shelter. The nearest vehicle access is back at Timber Camp, several kilometres down the track.',
  orchard:
    'Rows of fruit trees on the east bank. The packing shed trucks use Orchard Bridge to reach the highway without going through town.',
  stock:
    'The northern station sits between fenced pasture and the through road. Follow the lane west to the stock barn and shearing shed.',
  dairy:
    'A working dairy on the western flats. The farm lane meets the highway between Mill Bridge and Orchard Bridge.',
  pass: 'The western highway climbs through this saddle. The roadside shelter overlooks a clearing north of the road.',
  hut: 'The last section from the forestry turnaround is on foot. Look for the cabin below the tree line on the southwest ridge.',
}

const blackwoodNotes: Record<string, string> = {
  Riverside: 'Your blue-roofed cabin is just southwest of Dispatch. Follow the river west to the dam or the road south to Blackwood Tunnel.',
  'Mill yard': 'Set down on the gravel beside the log stacks. The haul road runs north to the logging camp.',
  'East field': 'Open pasture south of the river. Follow the road east to the Main Street shops and the volunteer fire hall.',
  'Riverside hospital': 'The hospital pad is across the lane from the covered patient entrance. Look northwest for the fire lookout.',
  'Fire lookout': 'The track from the tractor workshop climbs to the foot of the tower. Take the ladder up to the watch cabin.',
  Stockyard: 'Head north for Riverside or fly south over the pastures to South Muster.',
  'Town green': 'The only town landing during a working day. Look for four white marks north of Main Street. Walk west to Pike Hardware.',
  'Dam works': 'Fly west over the spillway to reach the lake, or follow the river east towards the mill.',
  'South cove': 'Approach over the water west of the south jetty. Follow the path from the four white marks to the cabin and cottage.',
  'Lake shore': 'Start by the cottages on the north shore. Follow the path down to the docks or fly east through the pass to the dam.',
  'Logging camp': 'Fly south over the timber country to reach the mill and the bridge.',
  'South muster': 'Follow the road south past the freight depot to the one-lane tunnel through the Cascades.',
  'Freight depot': 'Four markers pick out the freight clearing beside the tunnel road. Goods for the valley come in at the loading dock.',
  'Canyon camp': 'Land on the grass west of the camp office. Take the footpath east above the rapids into Box Canyon.',
  'Box Canyon': 'Land on the grass below the climbing walls. Follow the cairns east to see the river disappear into the mountain, or hike west to the campground.',
}

const wattle = { ...survey, rooms, chart, grove, tile, tileSize }
const valleys = [
  {
    id: 'blackwood', name: valleyName, image: riversideImage, chart: departureChart,
    center: mapCenter, radius: mapRadius, depth: boundary,
    sites: pads.map(p => ({ ...p, id: p.name.toLowerCase().replaceAll(' ', '-'), note: blackwoodNotes[p.name] })),
    scale: 200, region: undefined,
  },
  {
    id: 'training', name: 'Flight school', image: trainingImage, chart: airport.chart,
    center: 0, radius: airport.boundary, depth: airport.boundary,
    sites: stations, scale: 50, region: airport,
  },
  {
    id: 'wattle', name: survey.name, image: wattleImage, chart,
    center: 0, radius: survey.boundary, depth: survey.boundary,
    sites: wattlePads.map(p => ({ ...p, note: wattleNotes[p.id] })),
    scale: 1000, region: wattle,
  },
]
type Valley = (typeof valleys)[number]

function Dispatch({ initial, start, onExit }: { initial: Valley; start: number; onExit: () => void }) {
  const [morning] = useState(savedMorning)
  const ref = useRef<HTMLCanvasElement>(null)
  const [valley, choose] = useState(initial)
  const [starts, setStarts] = useState({ [initial.id]: start })
  const { sites, center, radius, depth, scale } = valley
  const index = starts[valley.id] ?? 0
  const select = (i: number) => setStarts({ ...starts, [valley.id]: (i + sites.length) % sites.length })
  const site = sites[index]
  const training = valley.id === 'training'
  const [book] = useState(logbook)
  const passed = lessons.filter(l => book.completed.includes(l.id)).length
  const returning = passed > 0 || book.current !== 'start'
  const lesson = lessons.find(l => l.id === book.current)!
  const next = checkpoint(book)
  const note = training && !index && qualified(book)
    ? 'Your wings are in the logbook. Take the Finch up for free practice or pick a lesson to fly again.'
    : training && !index && returning
      ? 'Continue ' + lesson.name + (next ? ' · ' + next : '') + '. ' + lesson.brief
      : site.note
  const metres = Math.hypot(site.x, site.y)
  const seconds = Math.round((index ? metres : radius * 2) / cruiseSpeed)
  const blackwood = valley.id === 'blackwood'
  const path = '/chopper-valley/' + valley.id + (index || blackwood ? '?start=' + site.id : '')
  useEffect(() => {
    if (!valley.chart) return
    const c = ref.current!.getContext('2d')!
    const zoom = c.canvas.width / (2 * radius)
    c.setTransform(zoom, 0, 0, zoom, (radius - center) * zoom, depth * zoom)
    c.clearRect(center - radius, -depth, 2 * radius, 2 * depth)
    valley.chart(c, zoom)
  }, [center, depth, radius, valley])
  return (
    <KeyboardDialog className="valley-dispatch" label="Chopper Valley" globalMenu focusKey="dispatch" onClose={onExit}>
      <main>
        <aside data-menu-grid>
          <header>
            <small><Helicopter size={24} /> CHOPPER VALLEY</small>
            <button data-slot="back" onClick={onExit}><ArrowLeft size={16} /> Arcade</button>
          </header>
          <h1>Choose a map</h1>
          <div className="valley-choices">
            {valleys.filter(v => v.id === 'blackwood' || v.id === (initial.id === 'wattle' ? 'wattle' : 'training')).map(v => (
              <button key={v.id} data-slot="valley" data-initial-focus={v === initial || undefined}
                aria-label={v.name} aria-pressed={valley === v} onClick={() => choose(v)}>
                <img src={v.image} alt="" width="512" height="256" />
                <strong>{v.name}</strong>
                <span>{v.id === 'training' ? (qualified(book) ? 'Qualified · Kestrel Field' : 'Kestrel Field · Optional') : (v.radius * 2 / 1000).toFixed(1) + ' km across'}</span>
                {valley === v && <Check size={20} strokeWidth={3} />}
              </button>
            ))}
          </div>
          <label htmlFor="departure-site">Starting site</label>
          <div className="valley-site">
            <button data-slot="previous" aria-label="Previous starting site" onClick={() => select(index - 1)}>
              <ChevronLeft />
            </button>
            <select id="departure-site" value={index} onChange={e => select(Number(e.target.value))}
              onKeyDown={e => { if (e.key !== 'Tab') e.stopPropagation() }}>
              {sites.map((p, i) => <option key={p.id} value={i}>{p.name}</option>)}
            </select>
            <button data-slot="next" aria-label="Next starting site" onClick={() => select(index + 1)}>
              <ChevronRight />
            </button>
          </div>
          <p aria-live="polite"><span className="sr-only">{site.name}. </span>{note}</p>
          <dl>
            {training ? (
              <>
                <div><dt>Flight lessons</dt><dd>{passed} / {lessons.length}</dd></div>
                <div><dt>Gym drills</dt><dd>{book.completed.length - passed} / {drills.length}</dd></div>
                <div><dt>Aircraft</dt><dd>Finch</dd></div>
              </>
            ) : index === 0 ? (
              <>
                <div><dt>Starting sites</dt><dd>{sites.length}</dd></div>
                <div><dt>Valley width</dt><dd>{(radius * 2).toLocaleString('en-US')} m</dd></div>
              </>
            ) : (
              <>
                <div><dt>Above base</dt><dd>{site.z} m</dd></div>
                <div><dt>From base</dt><dd>{metres < 1000 ? Math.round(metres) + ' m' : (metres / 1000).toFixed(2) + ' km'}</dd></div>
              </>
            )}
            {!training && <div><dt>{index ? 'At cruise' : 'Across at cruise'}</dt><dd>
              {seconds >= 60 && Math.floor(seconds / 60) + ' min '}{seconds % 60 > 0 && seconds % 60 + ' sec'}
            </dd></div>}
          </dl>
          <div className="valley-departures">
            {blackwood && <Link data-menu-link to="/chopper-valley/blackwood" className="valley-fly">
              {morning ? 'Continue day ' + morning.number : 'Start day 1'} <ArrowRight size={18}/>
            </Link>}
            <Link data-menu-link to={path} className="valley-fly" title={blackwood ? 'Free flight at the selected site' : undefined}>
              {training ? index || qualified(book) ? 'Start practice' : returning ? 'Continue training' : 'Start training' : 'Start flight'} <ArrowRight size={18} />
            </Link>
          </div>
        </aside>
        <section aria-label={valley.name + ' starting sites'} style={{ aspectRatio: radius / depth }} data-valley={valley.id}>
          <canvas ref={ref} width={1440} height={Math.round(1440 * depth / radius)} aria-hidden="true" />
          {sites.map((p, i) => training && i >= 2 && i !== Math.max(2, index) ? null : (
            <button key={p.id} data-slot="pin" data-menu-secondary data-site={p.id}
              className={'valley-pin' + (p.x - center > radius * 0.55 || p.id === 'mill' ? ' west' : '') +
                (training && ['ready-room','start-line','ropes'].includes(p.id) ? ' west' : '') +
                (valley.id === 'blackwood' && ['riverside', 'fire-lookout', 'riverside-hospital', 'dam-works', 'freight-depot'].includes(p.id) ? ' west' : '') +
                (p.id === 'town-green' ? ' north' : '')}
              style={{ left: 50 + (50 * (p.x - center)) / radius + '%', top: 50 + (50 * p.y) / depth + '%' }}
              aria-label={p.name === 'Riverside' ? 'Riverside pad' : p.id === 'helipad' ? 'Flight school pad' : p.name} aria-pressed={index === i} onClick={() => select(i)}>
              <span>{p.name}</span>
            </button>
          ))}
          <b><Navigation size={12} fill="currentColor" /> N</b>
          <em style={{width: 50 * scale / radius + '%'}}>{scale === 1000 ? '1 km' : scale + ' m'}</em>
        </section>
      </main>
    </KeyboardDialog>
  )
}

export default function ChopperValley({ onExit }: { onExit: () => void }) {
  const { valley } = useParams()
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const selected = valleys.find(v => v.id === (valley === 'riverside' ? 'blackwood' : valley))
  const initial = selected ?? valleys[0]
  const start = Math.max(0, initial.sites.findIndex(p => p.id === query.get('start')))
  if (!selected || query.has('chart')) return <Dispatch initial={initial} start={start} onExit={onExit} />
  const working = valley === 'blackwood' && !query.has('start') && !query.has('night')
  return <ChopperValleyGame key={selected.id + start + working} working={working} onExit={onExit} region={selected.region} start={start}
    onChooseValley={() => navigate('?chart&start=' + selected.sites[start].id, { replace: true })} />
}

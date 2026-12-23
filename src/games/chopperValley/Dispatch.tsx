import { lazy, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Helicopter, Navigation } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { MainMenu } from './MainMenu'
import { departureChart } from './riversideChart'
import { valleyName } from './blackwood'
import { DialogPad } from './DialogPad'
import { cycleFocus } from './menuNavigation'
import { boundary, pads } from './valley'
import { mapCenter, mapRadius } from './relief'
import { chart } from './wattle/chart'
import { survey, grove, tileSize } from './wattle/survey'
import { rooms } from './wattle/rooms'
import { tile } from './wattle/scenery'
import { pads as wattlePads } from './wattle/plan'
import { airport } from './airport'
import { checkpoint, lessons, logbook, qualified, stations } from './training'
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
  Riverside: 'Dispatch and the hospital share this pad. The covered hospital entrance is across the lane to the south. Your blue-roofed cabin is southwest of Dispatch.',
  'Mill yard': 'Set down on the gravel beside the log stacks. The haul road runs north to the logging camp.',
  'East field': 'Open pasture south of the river. Follow the road east to the Main Street shops and the volunteer fire hall.',
  'Fire lookout': 'The track from the tractor workshop climbs to the foot of the tower. Take the ladder up to the watch cabin.',
  Stockyard: 'Head north for Riverside or fly south over the pastures to South Muster.',
  'Town green': 'The only town landing during a working day. Look for four white marks north of Main Street. Walk west to Pike Hardware.',
  'Dam works': 'Fly west over the spillway to reach the lake, or follow the river east towards the mill.',
  'South cove': 'Approach over the water west of the south jetty. Follow the path from the four white marks to the cabin and cottage.',
  'Lake shore': 'Start by the cottages on the north shore. Follow the path down to the docks or fly east through the pass to the dam.',
  'Spruce hollow': 'Look for the orange tent in the northwest woods. The short path west from the grass clearing leads to camp.',
  'Fox ridge': 'Set down in the northeast woods. The trail sign east of the clearing points up the switchbacks to the ridge.',
  'Logging camp': 'Fly south over the timber country to reach the mill and the bridge.',
  'South muster': 'Follow the road south past the freight depot to the one-lane tunnel through the Cascades.',
  'Freight depot': 'Four markers pick out the freight clearing beside the tunnel road. Goods for the valley come in at the loading dock.',
  'Canyon camp': 'Land on the grass west of the camp office. Take the footpath east above the rapids into Box Canyon.',
  'Box Canyon': 'Land on the grass below the climbing walls. Follow the cairns east to see the river disappear into the mountain, or hike west to the campground.',
}

const wattle = { ...survey, rooms, chart, grove, tile, tileSize }
const valleys = [
  {
    id: 'blackwood', name: valleyName, chart: departureChart,
    center: mapCenter, radius: mapRadius, depth: boundary,
    sites: pads.map(p => ({ ...p, id: p.name.toLowerCase().replaceAll(' ', '-'), note: blackwoodNotes[p.name] })),
    scale: 200, region: undefined,
  },
  {
    id: 'training', name: 'Flight school', chart: airport.chart,
    center: 0, radius: airport.boundary, depth: airport.boundary,
    sites: stations, scale: 50, region: airport,
  },
  {
    id: 'wattle', name: survey.name, chart,
    center: 0, radius: survey.boundary, depth: survey.boundary,
    sites: wattlePads.map(p => ({ ...p, note: wattleNotes[p.id] })),
    scale: 1000, region: wattle,
  },
]
type Valley = (typeof valleys)[number]

function Dispatch({ valley, start, back }: { valley: Valley; start: number; back: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [index, setIndex] = useState(start)
  const { sites, center, radius, depth, scale } = valley
  const select = (i: number) => setIndex((i + sites.length) % sites.length)
  const site = sites[index]
  const training = valley.id === 'training'
  const [book] = useState(logbook)
  const returning = book.completed.length > 0 || book.current !== 'start'
  const lesson = lessons.find(l => l.id === book.current)!
  const next = checkpoint(book)
  const note = training && !index && qualified(book)
    ? 'Your wings are in the logbook. Take the Finch up for free practice or pick a lesson to fly again.'
    : training && !index && returning
      ? 'Continue ' + lesson.name + (next ? ' · ' + next : '') + '. ' + lesson.brief
      : site.note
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
    <KeyboardDialog className="valley-dispatch" label={training ? 'Training sites' : 'Free flight'} globalMenu focusKey="dispatch" onClose={back}>
      <main>
        <aside data-menu-grid>
          <header>
            <small><Helicopter size={24} /> CHOPPER VALLEY</small>
            <button data-slot="back" onClick={back}><ArrowLeft size={16} /> Main menu</button>
          </header>
          <h1>{training ? 'Training' : 'Free flight'}</h1>
          <h2>{valley.name}</h2>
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
          <Link data-menu-link data-initial-focus to={path} className="valley-fly">
            {training ? index || qualified(book) ? 'Start practice' : returning ? 'Continue training' : 'Start training' : 'Start flight'}
            <ArrowRight size={18} />
          </Link>
          <DialogPad bumpers={['Site', (step, root) => {
            select(index + step)
            cycleFocus(root, '.valley-fly')
          }]} horizontal={(step, current) => {
            if (!current.matches('.valley-fly')) return false
            select(index + step)
            return true
          }} />
        </aside>
        <section aria-label={valley.name + ' starting sites'} style={{ aspectRatio: radius / depth }} data-valley={valley.id}>
          <canvas ref={ref} width={1440} height={Math.round(1440 * depth / radius)} aria-hidden="true" />
          {sites.map((p, i) => training && i >= 2 && i !== Math.max(2, index) ? null : (
            <button key={p.id} data-slot="pin" data-menu-secondary data-site={p.id}
              className={'valley-pin' + (p.x - center > radius * 0.55 || p.id === 'mill' ? ' west' : '') +
                (training && ['ready-room','start-line','ropes'].includes(p.id) ? ' west' : '') +
                (valley.id === 'blackwood' && ['riverside', 'fire-lookout', 'dam-works', 'freight-depot'].includes(p.id) ? ' west' : '') +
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
  if (!selected) return <MainMenu onExit={onExit} />
  const start = Math.max(0, selected.sites.findIndex(p => p.id === query.get('start')))
  const working = valley === 'blackwood' && !query.has('start') && !query.has('night')
  const mainMenu = () => navigate('/chopper-valley', {
    replace: true, state: { from: selected.id === 'training' ? 'training' : working ? undefined : 'flight' },
  })
  if (query.has('chart')) return <Dispatch valley={selected} start={start} back={mainMenu} />
  return <ChopperValleyGame key={selected.id + start + working} working={working} onMainMenu={mainMenu}
    region={selected.region} start={start}
    onChangeSite={() => navigate('?chart&start=' + selected.sites[start].id, { replace: true })} />
}

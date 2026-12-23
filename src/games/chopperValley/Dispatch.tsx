import { lazy, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Helicopter, Moon, Navigation, Sun } from 'lucide-react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { departureChart } from './riversideChart'
import { valleyName } from './placeNames'
import { DialogPad } from './DialogPad'
import { cycleFocus } from './menuNavigation'
import { boundary, pads } from './valley'
import { mapCenter, mapRadius } from './relief'
import { airport } from './airport'
import { checkpoint, lessons, logbook, qualified, stations } from './training'
import './dispatch.css'

const ChopperValleyGame = lazy(() => import('../ChopperValleyGame'))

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

const valleys = {
  blackwood: {
    id: 'blackwood', name: valleyName, chart: departureChart,
    center: mapCenter, radius: mapRadius, depth: boundary,
    sites: pads.map(p => ({ ...p, id: p.name.toLowerCase().replaceAll(' ', '-'), note: blackwoodNotes[p.name] })),
    scale: 200, region: undefined,
  },
  training: {
    id: 'training', name: 'Flight school', chart: airport.chart,
    center: 0, radius: airport.boundary, depth: airport.boundary,
    sites: stations, scale: 50, region: airport,
  },
}
type Valley = (typeof valleys)[keyof typeof valleys]

function siteQuery(id: string, night: boolean) {
  return 'start=' + id + (night ? '&night=full' : '')
}

function Dispatch({ valley, start, initialNight, back }: {
  valley: Valley; start: number; initialNight: boolean; back: () => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [index, setIndex] = useState(start)
  const [night, setNight] = useState(initialNight)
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
  const path = '/chopper-valley/' + valley.id + (index || blackwood ? '?' + siteQuery(site.id, night) : '')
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
          <div className="valley-departure">
            <div>
              <h1>{training ? 'Training' : 'Free flight'}</h1>
              <h2>{valley.name}</h2>
            </div>
            {blackwood && <div className="valley-time" role="group" aria-label="Time of day">
              <button data-slot="day" aria-pressed={!night} onClick={() => setNight(false)}><Sun size={16} /> Day</button>
              <button data-slot="night" aria-pressed={night} onClick={() => setNight(true)}><Moon size={16} /> Night</button>
            </div>}
          </div>
          <label htmlFor="departure-site">Starting site</label>
          <div className="valley-site">
            <button data-slot="previous" aria-label="Previous starting site" onClick={() => select(index - 1)}>
              <ChevronLeft />
            </button>
            <select id="departure-site" data-menu-select data-menu-secondary data-menu-id="site"
              value={index} onChange={e => select(Number(e.target.value))}
              onKeyDown={e => { if (e.key !== 'Tab' && e.key !== 'Escape') e.stopPropagation() }}>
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
          <DialogPad x={blackwood ? ['Time', root => {
            setNight(value => !value)
            cycleFocus(root, '.valley-fly')
          }] : undefined} bumpers={['Site', (step, root) => {
            select(index + step)
            cycleFocus(root, '.valley-fly')
          }]} horizontal={(step, current) => {
            if (!current.matches('.valley-fly')) return false
            select(index + step)
            return true
          }} />
        </aside>
        <section data-menu-control aria-label={valley.name + ' starting sites'} style={{ aspectRatio: radius / depth }} data-valley={valley.id}>
          <canvas ref={ref} width={1440} height={Math.round(1440 * depth / radius)} aria-hidden="true" />
          {sites.map((p, i) => training && i >= 2 && i !== Math.max(2, index) ? null : (
            <button key={p.id} data-slot="pin" data-menu-secondary data-site={p.id}
              className={'valley-pin' + (p.x - center > radius * 0.55 ? ' west' : '') +
                (training && ['ready-room','start-line','ropes'].includes(p.id) ? ' west' : '') +
                (blackwood && ['riverside', 'fire-lookout', 'dam-works', 'freight-depot'].includes(p.id) ? ' west' : '') +
                (p.id === 'town-green' ? ' north' : '')}
              style={{ left: 50 + (50 * (p.x - center)) / radius + '%', top: 50 + (50 * p.y) / depth + '%' }}
              aria-label={p.name === 'Riverside' ? 'Riverside pad' : p.id === 'helipad' ? 'Flight school pad' : p.name} aria-pressed={index === i} onClick={() => select(i)}>
              <span>{p.name}</span>
            </button>
          ))}
          <b><Navigation size={12} fill="currentColor" /> N</b>
          <em style={{width: 50 * scale / radius + '%'}}>{scale} m</em>
        </section>
      </main>
    </KeyboardDialog>
  )
}

export default function Destination({ valley }: { valley: keyof typeof valleys | 'riverside' }) {
  const [query] = useSearchParams()
  const navigate = useNavigate()
  const selected = valleys[valley === 'riverside' ? 'blackwood' : valley]
  const start = Math.max(0, selected.sites.findIndex(p => p.id === query.get('start')))
  const night = selected.id === 'blackwood' && query.get('night') === 'full'
  const working = valley === 'blackwood' && !query.has('start') && !query.has('night')
  const mainMenu = () => navigate('/chopper-valley', {
    replace: true, state: { from: selected.id === 'training' ? 'training' : working ? undefined : 'flight' },
  })
  if (query.has('chart')) return <Dispatch valley={selected} start={start} initialNight={night} back={mainMenu} />
  return <ChopperValleyGame key={selected.id + start + working + night} working={working} onMainMenu={mainMenu}
    region={selected.region} start={start} fullMoon={night}
    onChangeSite={() => navigate('?chart&' + siteQuery(selected.sites[start].id, night), { replace: true })} />
}

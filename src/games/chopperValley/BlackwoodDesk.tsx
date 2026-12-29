import { useState } from 'react'
import { ArrowRight, Check, ChevronDown, Gift as GiftIcon, House, MailOpen, MapPinned, MessageSquareText, Star, Store } from 'lucide-react'
import type { BoardAction } from './autosave'
import { builds, favors, opened, projectOptions, projects, type Build, type Favor } from './community'
import { activeCall, money, type Day } from './daybook'
import { inCharge } from './extraWork'
import { canDisplay, errands, favorBlock, favorTask, openErrands } from './neighbors'
import { giftIds, gifts, ranks, reputation, reputationLines, reviewText, standing, type Review } from './reputation'
import { profileFor } from './residents'
import { seasonLength, settleSummer, type Settlement, type Summer } from './season'
import { roster } from './summerCalendar'
import { clearWorksite, type WorkingFlight } from './workingDay'
import './blackwood.css'

type Send = (action: BoardAction, stay?: boolean) => void

export function ReputationLine({ season }: { season: Summer }) {
  const score = reputation(season)
  return <span className="bw-score"><Star size={15} /> Blackwood · {score} · {standing(score).name}</span>
}

function ValleyStamp() {
  return <svg viewBox="0 0 132 74" className="bw-stamp" aria-hidden="true">
    <path fill="#edbd70" d="M16 60V41a42 42 0 0 1 84 0v19z" />
    <circle fill="#fff0b3" cx="56" cy="27" r="15" />
    <path fill="#ad6443" d="M9 48L29 27l10 8 6-4 18 15L92 9l32 42H9z" />
    <path fill="#fff1ce" d="M75 31L92 9l14 19-9-5-2 5-5-6-5 7-1-4zM19 38l10-11 10 8-9-3-3 5-1-3z" />
    <path fill="#33725e" d="M0 50l22-9 30 10 34-18 42 15v19H0z" />
    <path fill="#153f37" d="M0 51l25-2 47 9 39-10 21 5v21H0z" />
    <path fill="#a2cbbb" d="M49 74l26-8-20-6 20-5-11 5 24 5-15 9z" />
    <path fill="#f5d59d" d="M77 41h25v12H77z" />
    <path fill="#b0492b" d="M72 42l9-9h18l8 9z" />
    <path fill="#f7ad48" d="M79 45h5v5h-5zm16 0h5v5h-5z" />
    <path fill="#2d4a41" d="M86 44h7v9h-7z" />
    {[12, 24, 35, 108, 119].map((x, i) => <path key={x} transform={'translate(' + x + ' ' + [33, 25, 37, 34, 23][i] + ')'}
      fill="#0a302c" d="M0 0L-6 12h3l-5 9h4l-6 10h20L4 21h4l-5-9h3z"/>)}
  </svg>
}

function Standing({ season }: { season: Summer }) {
  const score = reputation(season), rank = standing(score), next = ranks.find(row => row.at > score)
  const [details, setDetails] = useState(false)
  return <div className="bw-standing">
    <div className="bw-rank">
      <ValleyStamp />
      <span className="valley-label">Blackwood reputation</span>
      <strong>{score} · {rank.name}</strong>
      <p>{rank.benefit}</p>
    </div>
    {next && <div className="bw-next">
      <div className="summer-progress"><progress value={score} max={next.at} /> {next.name} at {next.at}</div>
      <p>{next.benefit}</p>
    </div>}
    <button className="bw-expand" data-slot="button" aria-expanded={details} onClick={() => setDetails(!details)}>
      How you earned it <ChevronDown size={15} />
    </button>
    {details && <div className="bw-details">
      {score > 0 && <dl>{Object.entries(reputationLines(season)).map(([k, v]) => v > 0 &&
        <div key={k}><dt>{k}</dt><dd>+{v}</dd></div>)}</dl>}
      <p>Finish a regular helicopter job with no fines, damage or rough rides all day for one point. Every rescue earns two, even on a rough day.</p>
      <p>Fix up a home, restore your vehicles and help your neighbors. The first three personal touches at home count. Each favor counts once. Your score updates at bedtime.</p>
    </div>}
  </div>
}

function GuestReview({ review }: { review: Review }) {
  const guest = profileFor(review.guest)
  return <article className="bw-review">
    <div><b>{guest.name}</b><span role="img" aria-label="Five stars">{[0,1,2,3,4].map(n => <Star size={13} key={n} />)}</span></div>
    <p>“{reviewText(review)}”</p>
    <small>Day {review.day} · {review.from === review.to ? review.from + ' circuit' : review.from + ' → ' + review.to}</small>
  </article>
}

function Gifts({ flight, send }: { flight: WorkingFlight; send: Send }) {
  const { day } = flight, have = day.morning.season!.town?.gifts
  const delivered = giftIds.filter(id => have?.[id])
  const shown = favors(day).displayed ?? []
  const [notes, setNotes] = useState(false)
  if (!delivered.length) return null
  const waiting = delivered.filter(id => !shown.includes(id))
  return <section>
    {!!waiting.length && <h3><GiftIcon size={20} /> Gifts from town</h3>}
    {waiting.map(id => {
      const gift = gifts[id]
      return <div className="bw-slip" key={id}>
        <b>{gift.from} · {gift.name}</b><p>“{gift.note}”</p>
        {canDisplay(flight) ? <button data-slot="button" className="summer-choice" onClick={() => send({ display: id }, true)}>
            {id === 'lamp' ? 'Hang on the porch' : id === 'portrait' ? 'Display the picture' : 'Set out the mug'}
          </button> : <small>Open Blackwood inside your cabin to put this up.</small>}
      </div>
    })}
    {!!shown.length && <button data-slot="button" className="bw-expand" aria-expanded={notes} onClick={() => setNotes(!notes)}>
      <Check size={15} /> At home · {shown.length} {shown.length === 1 ? 'gift' : 'gifts'} from town <ChevronDown size={15} />
    </button>}
    {notes && shown.map(id => <div className="bw-slip" key={id}>
      <b>{gifts[id].from} · {gifts[id].name}</b><p>“{gifts[id].note}”</p>
    </div>)}
  </section>
}

function Request({ flight, id, send }: { flight: WorkingFlight; id: Favor; send: Send }) {
  const { day } = flight, shift = day.shift!, errand = errands[id], work = favors(day)
  const following = shift.favor === id
  const order = following && !!shift.orders.active && (id === 'rack' || shift.orders.practice === 'approach')
  const block = order ? undefined : favorBlock(flight, id)
  const progress = following || id === 'proof' && work.map || id === 'batch' && work.rolls ||
    id === 'boxes' && work.boxes || id === 'crate' && work.crate
  const name = favorTask(day, id)
  const free = id !== 'boxes' && id !== 'crate'
  return <article className="bw-request" data-active={following}>
    <h4>{errand.who} · {errand.name}</h4>
    {id === 'proof' && !work.map && <p>{day.morning.season!.keepsakes?.mapCorrection
      ? 'Doug’s red circle is still on the counter at Pike Hardware.' : 'Martin has pulled a box of maps off the shelf at Pike Hardware.'}</p>}
    {!progress && <p>“{errand.note}”</p>}
    <b>{name}</b>
    <p>{id === 'proof' && !work.map ? 'Use the flight camera, then bring the print to Pike Hardware.' :
      id === 'batch' && !work.rolls ? 'Walk the rolls across Main Street to Val at the Switchback.' :
      id === 'rack' ? 'Use the yellow crane controls inside the mill at Mill yard.' :
      id === 'boxes' ? 'Pike Hardware → Switchback Hotel → Canyon camp office.' :
      id === 'crate' ? 'Receiving at Freight depot → June’s Bakery.' : 'Look for the customer counter inside.'}</p>
    <small>{free ? 'No fare or time limit. You can help without placing an order.' : 'Already paid for. The van can finish the route.'}</small>
    <div className="summer-presets">
      {block ? <small>{block}</small> : <button data-slot="button" data-pad-entry
        disabled={order && (!!activeCall(day) || inCharge(flight))}
        onClick={() => send(order ? 'follow-extra' : { favor: id })}>
        {progress ? 'Follow route' : 'Help ' + errand.who} <ArrowRight size={15} /></button>}
      {following && !activeCall(day) && <button data-slot="button" onClick={() => send(order ? 'release' : { favor: 'pause' }, true)}>
        {order && id === 'rack' ? 'Reset rack & pause' : 'Pause favor'}</button>}
    </div>
  </article>
}

const results: Record<Build, string> = {
  maps: 'Martin’s maps are on Val’s desk and in the helicopter. Check the red circle on the chart. It’s a steep climb past the bridge. Box Canyon has a wider landing.',
  oven: 'June can bake both batches and sit down to breakfast with Jo. Guests can ask for a breakfast flight from Town green.',
  shelter: 'There’s a roof over the picnic table at Canyon camp. Lucia can take bookings for the bunkhouse.',
  lodge: 'The bunkhouse is ready. Look for overnight crew bookings on the regular winter schedule.',
}

function BuildingList({ season }: { season: Summer }) {
  return <>{builds.map(id => {
    const b = season.town?.builds[id]
    if (!b) return null
    const van = id === 'shelter' || id === 'lodge' ? 'Crew' : 'Van'
    return <p key={id}><b>{projects[id].name} · {b.opened ? 'Day ' + b.opened : van + ' due by day ' + (b.ordered + 3)}</b><br />
      {b.opened ? results[id] : projects[id].effect}</p>
  })}</>
}

export function TownNotice({ day, show }: { day: Day; show: () => void }) {
  const s = day.morning.season!, t = s.town, w = favors(day)
  const date = day.morning.number
  const id = giftIds.find(g => t?.gifts[g] === date && !w.displayed?.includes(g))
  const available = openErrands(day)
  const work = day.shift!.favor ?? available.find(key => key === 'boxes' || key === 'crate' || key === 'proof' && date === 25)
  const title = work ? errands[work].who + ' · ' + errands[work].name :
    id ? 'A gift from ' + gifts[id].from : t?.reviews[0]?.day === date - 1 ? 'New guest review' :
    available.length && date % 3 === 0 ? 'Around town · ' + errands[available[Math.floor(date / 3) % available.length]].name : ''
  if (!title) return null
  return <button className="bw-notice" data-slot="button" onClick={show}>
    <MailOpen size={18} /> {title} <b>Blackwood <ArrowRight size={14} /></b></button>
}

export function BlackwoodDesk({ flight, send }: { flight: WorkingFlight; send: Send }) {
  const { day } = flight, s = day.morning.season!, t = s.town
  const available = openErrands(day)
  const options = projectOptions(day)
  const proof = day.shift!.orders.approach ?? s.keepsakes?.approach
  return <div className="bw-desk">
    <Standing season={s} />
    {!!available.length && <section>
      <h3><MailOpen size={20} /> Around town</h3>
      {available.map(id => <Request key={id} flight={flight} id={id} send={send} />)}
    </section>}
    <Gifts flight={flight} send={send} />
    {(options.length > 0 || !!t?.invested || !!t?.referred || !!proof?.image) && <section className="bw-board">
      <h3><Store size={20} /> Local businesses</h3>
      {!!t?.invested && <p><b>Local orders to date · {money(t.invested)}</b></p>}
      {!!t?.referred && !t.breakfasts && <p><b>Val · Switchback Hotel</b><br />
        {t.referred === 1 ? 'That’s the first booking from the cards I put out.' : t.referred + ' bookings from the cards at the desk. I’ll put some more out.'}</p>}
      {!!t?.breakfasts && <p><b>Val · Switchback Hotel</b><br />
        We’ve sent {t.breakfasts === 1 ? 'our first breakfast order' : t.breakfasts + ' breakfast orders'} over to June for your passengers.</p>}
      {proof?.image && <figure className="bw-proof"><img src={proof.image} alt="Jason’s photograph of the North bank approach"/>
        <figcaption><MapPinned size={16} /> North bank · {favors(day).map === 'corrected' ? 'Corrected by Martin' : 'For Pike Hardware'}</figcaption>
      </figure>}
      <BuildingList season={s} />
      {options.map(id => <p key={id}><b>{projects[id].partner} · {projects[id].name}</b><br />
        {money(projects[id].price)} · Available in your bedtime report.</p>)}
      {t?.market && <p><b>Market day · {t.market.shore}</b><br />
        {t.market.remaining} round {t.market.remaining === 1 ? 'trip' : 'trips'} prepaid · {day.jobs.some(j => j.community === 'return')
        ? 'On today’s board' : 'Next free workday from day ' + t.market.earliest}.</p>}
      {!!t?.trips && <p>Groceries delivered · {t.trips} {t.trips === 1 ? 'trip' : 'trips'}</p>}
    </section>}
    <section>
      <h3><MessageSquareText size={20} /> Guest reviews</h3>
      {t?.reviews.length ? t.reviews.map(r => <GuestReview key={r.day + r.guest} review={r} />) :
        <p>A smooth ride can earn an online review. Val keeps the latest six here.</p>}
    </section>
  </div>
}

export function ReputationReport({ flight, choice }: { flight: WorkingFlight; choice: Settlement }) {
  const { day } = flight
  const s = day.morning.season!, result = settleSummer(day, choice)
  const before = reputationLines(s), after = reputationLines(result)
  const score = reputation(result), rank = standing(score), next = ranks.find(row => row.at > score)
  const changes = (Object.keys(after) as (keyof typeof after)[]).filter(k => after[k] > before[k])
  const old = standing(reputation(s))
  const gift = giftIds.find(id => result.town!.gifts[id] && !s.town?.gifts[id])
  const post = result.town!.reviews.find(r => r.day === day.morning.number)
  const ready = builds.filter(id => opened(result, id) && !opened(s, id))
  const moving = roster(s.seed, day.morning.number + 1, s.winterWeek) === 'parts' ? undefined : clearWorksite(flight, result)
  const review = post && <GuestReview review={post} />
  const first = !s.town?.breakfasts && !!result.town?.breakfasts
  const news = day.morning.number === 24 && 'Martin has a box of maps for you to look at.'
  return <div className="bw-report">
    <h3><Star size={17} /> Blackwood reputation · {score} · {rank.name}</h3>
    {!!changes.length && <b>{changes.map(k => k + ' +' + (after[k] - before[k])).join(' · ')}</b>}
    {old !== rank ? <p>{rank.benefit}</p> : next && <p>At {next.at} · {next.benefit}</p>}
    {gift && <p><GiftIcon size={15} /> {gifts[gift].from} left a gift. Open Blackwood in the cabin to put it up.</p>}
    {first && <p>Val · I’ve started asking about breakfast when your passengers book. June could use a hand. Check Blackwood tomorrow.</p>}
    {news && <p>{news} Look under Blackwood tomorrow.</p>}
    {old.at < 50 && rank.at >= 50 && <p>Leon’s looking for help in the mill. Check Blackwood tomorrow.</p>}
    {ready.map(id => <p key={id}><b>Tomorrow · </b>{results[id]}</p>)}
    {moving && <p>Lucia · We’ll clear the site before we start.
      {moving.aircraft && !choice.recover && ' Look for your helicopter at the camp landing.'}
      {moving.truck && ' Your SUV will be at the end of the road.'}</p>}
    {review && <><small>New guest review</small>{review}</>}
  </div>
}

export function TownSummary({ final }: { final: Summer }) {
  const t = final.town, review = t?.reviews[0]
  const score = reputation(final)
  return <div className="bw-board">
    <h3><House size={20} /> Blackwood · {score} · {standing(score).name}</h3>
    {!!t?.referred && <p>{t.referred} {t.referred === 1 ? 'party referred' : 'parties referred'} by Val · {t.breakfasts} breakfast {t.breakfasts === 1 ? 'order' : 'orders'} for June</p>}
    <BuildingList season={final} />
    {review && <GuestReview review={review} />}
    {score >= 75 && <p>Val left a note on the back of the day {seasonLength} sheet. “Sylvie’s coming back in winter. She wants you to pick two places to show her.”</p>}
  </div>
}

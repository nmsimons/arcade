import dialogue from './gameDialogue.ts'
import { movedIn } from './home'
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { summerLetters, winterTalk } from './summerStories'
import { useControlHints } from '../hardVacuum/controlHints'
import { actionButton } from './buttons'
import {
  ArrowRight, Camera, Check, ChevronLeft, Clock3, Fuel, HandCoins, Helicopter, Images, Info,
  MapPin, Moon, Navigation, Package, Radio, Route, Sun, Truck, Wrench, ZoomIn,
} from 'lucide-react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { DialogPad } from './DialogPad'
import { AircraftTitle, DispatchScene } from './DispatchScene'
import { BriefArt, RackArt } from './OrderArt'
import { briefs, practiceSubjects, cameraSubjects as subjects, timberBrief, type Exposure } from './aerial'
import { activeCall, fuelBudget, localRate, litrePrice, money, pending, rent, regularWork, workPay, workShare, type Booking, type Day } from './daybook'
import { order, passengerNames } from './jobs'
import { creditRoom, fuelCredit, helpBlock, roadManifest, type HelpAction } from './dispatchHelp'
import { availableSeconds, canPractise, currentPhoto, inCharge, limited, orderBlock, orderClock, orderPrice, orderQuote, rackNumber, riskWarning, straightStackBonus, type Order } from './extraWork'
import { chapter, extras, type Extra, operatingReserve, purchasePrice, seasonLength, statement, tabLimit, type Settlement, type WinterAction, type WinterChoice } from './season'
import { ReputationLine, TownSummary } from './BlackwoodDesk'
import { CommunityOrders } from './CommunityOrders'
import { errands, favorTask } from './neighbors'
import { atControls, millClosed } from './millStation'
import { charterWindow, roster } from './summerCalendar'
import { charterName } from './summerSchedule'
import { kitsAdvice } from './outlook'
import type { BoardAction } from './autosave'
import type { WorkingFlight } from './workingDay'
import './seasonDesk.css'

type Dispatch = (action: BoardAction, stay?: boolean) => void

function Progress({ left }: { left: number }) {
  return <div className="summer-progress">
    <progress max={purchasePrice} value={purchasePrice - left} aria-label="Helicopter ownership" />
    <span>{left && left < purchasePrice ? Math.min(99.9, 100 * (1 - left / purchasePrice)).toFixed(1) : left ? 0 : 100}%</span>
  </div>
}

function shareStatus(day: Day) {
  const total = money(workShare)
  if (!regularWork(day)) {
    if (!day.jobs.some(pending)) return 'No completed booking. No share today.'
    return day.morning.season?.owned || day.morning.season?.hired ? 'Finish a booking to earn today’s ' + total + ' in cash.' :
      'Finish a booking to earn today’s ' + total + '. Keep the cash after payoff.'
  }
  const cash = workPay(day)
  if (cash === workShare) return 'Earned today · ' + total + ' in cash'
  return 'Earned today · ' + money(workShare - cash) + ' off the helicopter' + (cash ? ' and ' + money(cash) + ' in cash' : '')
}

export function SummerStatus({ day }: { day: Day }) {
  const { morning } = day
  const s = morning.season!
  return (
    <div className="summer-stake">
      <div className="valley-label"><Helicopter size={16} /> {chapter(morning.number)}</div>
      <b>{s.hired ? 'Flying for Dispatch' : s.owned ? 'Yours since day ' + s.owned : money(s.owing) + ' to go'}</b>
      {!s.hired && <Progress left={s.owing} />}
      {s.owing > 0 && <span>Due at the end of summer.</span>}
      {!day.shift?.off && <span>{shareStatus(day)}</span>}
      {s.receipt && s.receipt.payment > 0 && <span>Last payment {money(s.receipt.payment)}</span>}
      <ReputationLine season={s} />
    </div>
  )
}

export function DispatchNote({ day }: { day: Day }) {
  const shift = day.shift!
  const call = activeCall(day)
  const { orders, service, recovery } = shift
  if (call) return <div className="summer-note" data-alert>
    <Radio size={23} /><div><b>{shift.alarm ? shift.alarm.clock + ' · ' : ''}Rescue · {passengerNames(call)}</b>
      <p>The other jobs can wait.</p></div>
  </div>
  if (service && service.stage !== 'ready') return <div className="summer-note" data-alert>
    <Wrench size={24} /><div><b>Bo Ward · Grounded</b>
      <p>{service.stage === 'collect' ? shift.note : service.stage === 'return'
        ? 'I’m by the helicopter. Bring the case round when you’re ready.'
        : 'That’s the right ' + service.part + '. Give me a moment.'}</p></div>
  </div>
  if (shift.favor && (!orders.active || shift.favor === 'rack' || orders.practice === 'approach'))
    return <div className="summer-note"><MapPin size={23} /><div>
      <b>{errands[shift.favor].who} · {favorTask(day, shift.favor)}</b>
      <p>Open Blackwood to follow or pause this favor.</p></div></div>
  if (orders.active) return <div className="summer-note"><Clock3 size={23} /><div>
    <b>{orders.practice ? 'Practice' : 'On order'} · {orders.active === 'rack' ? 'Cole Timber' : currentPhoto(orders)?.name}</b>
    <p>Open Extra work to follow the route or {orders.practice ? 'end practice' : 'release the order'}.</p></div></div>
  if (recovery && recovery.stops < 4) return <div className="summer-note"><Truck size={23} /><div>
    <b>SUV deliveries · {recovery.stops} of 4</b><p>Park at {roadManifest[recovery.stops].name} to deliver the next load.</p></div></div>
  if (limited(day)) return <div className="summer-note" data-alert><Fuel size={23} /><div>
    <b>Essential flights only</b><p>Dispatch can arrange fuel or a delivery run.</p></div></div>
  if (!shift.note && !shift.off && !service) return null
  const note = shift.off && !day.morning.season?.winterWeek && orders.camera.brief === timberBrief && !orders.prints.length && !orders.retired.includes('photos')
    ? 'No roster today. Evie left a postcard job under Extra work. Take the snow pass to Lost Timber if you feel like flying.'
    : shift.note
  return <div className="summer-note">
    {shift.off ? <Sun size={24} /> : <Radio size={23} />}
    <div><b>{shift.off && 'Day off · '}{day.morning.number === seasonLength && 'Kit Ward · '}{service ? 'Bo’s finished the repairs. You’re clear to fly.' : shift.title}</b>
      {!service && note && <p>{note}</p>}
    </div>
  </div>
}

// Kit gives a straight answer at the end of the shift. The route tip is
// for a new pilot's first week and goes away once they've tried it.
export function KitsAdvice({ flight, send, say, choice }: { flight: WorkingFlight; send: Dispatch; say?: (name: string, words: string) => void; choice: Settlement }) {
  const { day } = flight
  const advice = kitsAdvice(flight, choice)
  // Keep the offer in place once it's taken, so it can be undone here.
  const [learning] = useState(!day.shift?.landmarks && regularWork(day) && day.morning.number <= 7)
  const chosen = !!day.shift?.landmarks
  const words = advice ? advice.title + '. ' + advice.text : learning ?
    `You’re getting to know the valley. Fly a whole job by landmarks and the customer adds ${100 * localRate}%.` : ''
  useEffect(() => { if (words) say?.('Kit', words) }, [words, say])
  if (!advice && !learning) return null
  return <>
    {advice && <div className="summer-note" data-advice={advice.tone} data-alert={advice.tone === 'behind' || undefined}>
      <Radio size={23} /><div><b>Kit · {advice.title}</b><p>{advice.text}</p></div></div>}
    {learning && <div className="summer-note"><Navigation size={23} /><div>
      <b>Kit · You’re getting to know the valley</b>
      <p>Fly a whole job by landmarks and the customer adds {100 * localRate}%. This stays on until you restore the full route in Jobs.</p>
      <button className="summer-choice" data-slot="button" aria-pressed={chosen} onClick={() => send('landmarks', true)}>
        {chosen && <Check size={16} />} Fly by landmarks tomorrow</button>
    </div></div>}
  </>
}

export function EveningPayment({ day, choice, change }: { day: Day; choice: Settlement; change: (s: Settlement) => void }) {
  const { receipt, suggested, maximum, cash, short, room, pace, daysLeft, shiftsLeft, due,
    pumpCredit, automatic, repaymentLimit, canBuy } = statement(day, choice)
  const s = day.morning.season!
  const { owing, payment, share } = receipt
  const booked = s.charter && s.charter.date > day.morning.number ? s.charter : undefined
  const window = !s.hired && !owing && !booked && charterWindow(s.seed, day.morning.number, s.owned ?? day.morning.number)
  const options = new Map<number, string>([[0, 'Keep cash']])
  if (daysLeft && suggested > 0) options.set(suggested, 'Suggested')
  if (maximum > 5000) options.set(5000, '$50')
  if (maximum > 15000) options.set(15000, '$150')
  if (maximum) options.set(maximum, maximum === due ? 'Pay off' : 'All cash')
  return <div className="summer-payment">
    <h3><Helicopter size={21} /> {s.hired ? 'Dispatch helicopter' : s.owned ? 'Owner since day ' + s.owned : 'Your helicopter'}</h3>
    {roster(s.seed, day.morning.number + 1, s.winterWeek) === 'parts' &&
      <p className="summer-title">Service tomorrow. {movedIn(day) ? 'Bo will leave the helicopter at Riverside and the SUV at your cabin.' : 'Bo will bring both vehicles back to Riverside tonight.'} Take the SUV to Freight depot in the morning.</p>}
    {!s.owned && !s.hired && <>
      <dl><dt>Owed this morning</dt><dd>{money(s.owing)}</dd>
        <dt>Share earned</dt><dd data-credit={!!share}>{share ? '−' + money(share) : '—'}</dd></dl>
      <Progress left={owing} />
      {due > 0 && cash >= due + operatingReserve && payment < due &&
        <p className="summer-title">Pay off today and keep {money(cash - due)}. Future work shares go to you in cash.</p>}
      {maximum > 0 && <>
        <div className="summer-amount" data-menu-control>
          <label htmlFor="extra-payment">Extra payment <b>{money(payment, true)}</b></label>
          <input id="extra-payment" type="range" min={0} max={maximum} step={1} value={payment}
            data-menu-range data-menu-id="payment" aria-valuetext={money(payment, true)}
            onChange={e => change({ ...choice, payment: e.currentTarget.valueAsNumber })} />
        </div>
        <div className="summer-presets" data-menu-grid="rows">
          {[...options].map(([amount, label]) =>
            <button key={amount} data-slot="button" aria-pressed={payment === amount}
              onClick={() => change({ ...choice, payment: amount })}>{label}</button>)}
        </div>
        {daysLeft > 0 && suggested > 0 && <p>Kit suggests {money(suggested)}. That leaves at least {money(operatingReserve)} for tomorrow.</p>}
        {!receipt.cash && !!payment && <p className="summer-risk">This leaves you with no cash for fuel.</p>}
      </>}
      <dl><dt>After payment</dt><dd>{money(owing)} left</dd></dl>
      {owing ? <p>{!daysLeft ? cash >= due ? 'You have enough saved. Choose Pay off to keep the helicopter.' :
        'You need ' + money(due - cash) + ' more to keep the helicopter.' :
        pace ? shiftsLeft === 1 ? 'Aim to pay ' + money(pace) + ' on top of your share tomorrow.' :
        'Aim to pay ' + money(pace) + ' on top of your share on each of the ' + shiftsLeft + ' remaining workdays.' :
        'You can cover the rest with your work shares.'}</p> :
        <p className="summer-title">The helicopter’s yours when you turn in.</p>}
    </>}
    {(s.tab > 0 || short > 0 || s.invoices > 0) && <>
      {Math.min(short, room) > pumpCredit && <button className="summer-choice" data-slot="button" aria-pressed={!!choice.advance}
        onClick={() => change({ ...choice, advance: !choice.advance })}>
        {choice.advance && <Check size={16} />} Put {money(Math.min(short, room) - pumpCredit)} on the tab
      </button>}
      {repaymentLimit > automatic && <button className="summer-choice" data-slot="button" aria-pressed={!!choice.clearTab}
        onClick={() => change({ ...choice, clearTab: !choice.clearTab })}>
        {choice.clearTab && <Check size={16} />} Pay an extra {money(repaymentLimit - automatic)} off the tab
      </button>}
      <dl>
        {s.invoices > 0 && <><dt>Outstanding invoices</dt><dd>{money(s.invoices)}</dd></>}
        {pumpCredit > 0 && <><dt>Fuel on account</dt><dd>{money(pumpCredit)}</dd></>}
        <dt>Tab repayment</dt><dd>{money(receipt.repaid)}</dd>
        <dt>Tab tomorrow</dt><dd>{money(receipt.tab)} / $720</dd>
        {receipt.invoices > 0 && <><dt>Unpaid bills</dt><dd>{money(receipt.invoices)}</dd></>}
      </dl>
      {(receipt.invoices > 0 || receipt.tab > tabLimit - 10000) &&
        <p>Essential flights only tomorrow. Dispatch has deliveries for the SUV.</p>}
    </>}
    {booked && <p className="summer-title">Held for day {booked.date} · {charterName(booked.id)}</p>}
    {window && <div className="summer-charter">
      <h3>Day {window.date} · Your choice</h3>
      <p>Kit can hold one extra job for you. Your usual calls stay on the board.</p>
      <div className="summer-presets" data-menu-grid="rows">
        {[window.hydro, window.lift, undefined].map(id =>
          <button key={id ?? 'clear'} data-slot="button" aria-pressed={choice.charter === id}
            onClick={() => change({ ...choice, charter: id })}>{id ? charterName(id) : 'Keep it clear'}</button>)}
      </div>
    </div>}
    {(cash - receipt.payment >= operatingReserve + extras.scarf.price || s.extras) && <div className="summer-workshop">
      <h3>From Bo’s workshop</h3>
      <p>Optional · Ready tomorrow. Clear your tab and keep {money(operatingReserve)} for flying. Choose one or tap again to cancel.</p>
      {!(s.extras?.helicopter && s.extras.truck) && <p>You can charge more if your gear looks shiny and new.</p>}
      {!s.extras?.scarf && <p>Tourists tip for a smooth ride. They tip more when Pepper comes along, and she’d look good in a scarf.</p>}
      {!s.hired && movedIn(day) && !(s.extras?.gym && s.extras.helipad) && <p>{owing
        ? 'Pay off the helicopter to order a gym or a helipad for Turnoff Cabin.'
        : 'Bo can fit out the yard at Turnoff Cabin. Fuel costs the same as at Riverside.'}</p>}
      {(Object.keys(extras) as Extra[]).map(id => {
        if ((id === 'gym' || id === 'helipad') && (!movedIn(day) || owing || s.hired)) return null
        const item = extras[id]
        if (s.extras?.[id]) return <p key={id}>✓ {item.name}</p>
        return <button key={id} className="summer-choice" data-slot="button" disabled={!canBuy(id)}
          aria-pressed={receipt.extra === id} onClick={() => change({ ...choice, project: undefined, extra: receipt.extra === id ? undefined : id })}>
          {receipt.extra === id && <Check size={16} />}{item.name} · {money(item.price)}
        </button>
      })}
      {receipt.extra && <dl><dt>Workshop order</dt><dd>−{money(extras[receipt.extra].price)}</dd></dl>}
    </div>}
    <CommunityOrders day={day} choice={choice} change={change} />
    <div className="summer-cash" aria-live="polite"><span>Cash tomorrow</span><b>{money(receipt.cash, true)}</b></div>
  </div>
}

export function OrderReview({ day, choice }: { day: Day; choice: Order | 'release' }) {
  const book = day.shift!.orders
  const brief = briefs[book.camera.brief]
  const kind = choice === 'release' ? book.active! : choice
  const name = kind === 'rack' ? 'Stack the lumber' : kind === 'angle' ? subjects[brief.shots[2]].name : brief.title
  const price = money(orderQuote(book, kind))
  return <div className="summer-confirm">
    <span className="valley-label"><Radio size={18} /> Kit · Riverside Dispatch</span>
    <h3>{name} · {price}</h3>
    <p>{choice === 'release' ? 'You won’t be paid for this order. The time you’ve spent still counts.' :
      riskWarning(day)}</p>
  </div>
}

export function MillOrders({ flight, warning, send, close }: {
  flight: WorkingFlight; warning: string; send: Dispatch; close: () => void
}) {
  const [review, setReview] = useState(false)
  const { day } = flight, { orders } = day.shift!
  const kiln = rackNumber(orders) === 0
  const block = orderBlock(flight, 'rack')
  const risk = riskWarning(day)
  const back = () => review ? setReview(false) : close()
  const start = () => risk && !review ? setReview(true) : send({ crane: 'paid', acceptRisk: review })
  return <KeyboardDialog className="menu-overlay valley-menu" label="Cole Timber" globalMenu
    focusKey={review ? 'Review lumber order' : 'Crane controls'} confirmation={review} onClose={back}>
    <section className="menu-surface mill-orders">
      <div className="valley-menu-heading">
        <div><div className="valley-menu-context">Cole Timber</div>
          <h2>{review ? 'Take the order?' : 'Crane controls'}</h2></div>
        <RackArt kiln={kiln} />
      </div>
      {review ? <p>{risk}</p> : block ?
        <p>{block === 'Closed' ? 'No more lumber orders today.' : block}</p> :
        <p>Stack three bundles for {kiln ? 'Ruth’s kiln' : 'the Hydro walkway'}. Match the bands to the racks. A straight stack earns a {money(straightStackBonus)} bonus.</p>}
      {!block && <p>Order clock · {orderClock(orders)} left. Stepping away won’t pause it.</p>}
      {warning && <p role="alert">{warning}</p>}
      <div className="valley-menu-list">
        {!block && <button data-slot="button" className="valley-play" data-initial-focus={!review || undefined}
          onClick={start}><Package />Start rack<span>{money(orderPrice.rack)}</span></button>}
        {!review && !millClosed(flight) && canPractise(flight) && <button data-slot="button" data-initial-focus={!!block || undefined}
          onClick={() => send({ crane: 'practice', acceptRisk: false })}><Clock3 />Crane practice<span>Off the clock</span></button>}
        <button data-slot="cancel" data-initial-focus={review || undefined} onClick={back}><ChevronLeft />
          {review ? 'Go back' : 'Step away'}</button>
      </div>
      <DialogPad back={review ? 'Back' : 'Step away'} />
    </section>
  </KeyboardDialog>
}

export function ExtraOrders({ flight, send, showPrint, learning, showPractice, review }: {
  flight: WorkingFlight; send: Dispatch; showPrint: (print: Exposure) => void
  learning: boolean; showPractice: (learning: boolean) => void
  review: (choice: Order | 'release') => void
}) {
  const { day } = flight
  const { orders } = day.shift!
  const favourite = day.morning.season?.postcard
  const birthday = day.shift?.birthday ?? (day.morning.number >= 31 ? day.morning.season?.keepsakes?.birthday : undefined)
  const { camera, mill, prints, active } = orders
  const brief = briefs[camera.brief]
  const pair = orderQuote(orders, 'photos')
  const call = activeCall(day)
  const craneClosed = millClosed(flight)
  const practice = orders.practice
  const favor = active && (practice === 'approach' || day.shift?.favor === 'rack')
  const rack = rackNumber(orders)
  const racks = orders.receipts.filter(r => r.order === 'rack')
  const photoTotal = orders.receipts.reduce((sum, r) => sum + (r.order === 'rack' ? 0 : r.cents), 0)
  const time = availableSeconds(orders)
  const photo = prints.length >= 2 ? 'angle' : 'photos'
  const advice = !learning && !active && !call ? kitsAdvice(flight) : undefined
  const picture = photo === 'photos' ? 'Accept photo job' : 'Take one more angle'
  function take(kind: Order, label: string) {
    const block = orderBlock(flight, kind)
    if (block) return <span className="summer-reason"><Info size={16} />{block}</span>
    return <button data-slot="button" data-pad-entry className="summer-choice" onClick={() =>
      riskWarning(day) ? review(kind) : send({ order: kind, acceptRisk: false })}>{label}<ArrowRight size={17} /></button>
  }
  return <div className="summer-extras">
    <div className="summer-intro"><Clock3 size={22} />
      <div><b>{call ? 'On hold for ' + passengerNames(call) : learning ?
        (craneClosed ? 'Practice · Pick a subject' : 'Practice · Pick a subject or try the crane') :
        favor ? 'Blackwood · Unpaid favor' : active && practice ? 'Practice' :
        time && day.dusk === null ? 'Order clock · ' + orderClock(orders) + ' left' : 'No new orders'}</b>
        {call && <p>Pick up where you left off after the rescue.</p>}
        {advice && <p>Kit · {advice.title}.</p>}
      </div>
      {favourite?.image && <button data-slot="button" onClick={() => showPrint(favourite)}>Hotel print</button>}
      {birthday?.image && <button data-slot="button" onClick={() => showPrint(birthday)}>Sylvie’s photo</button>}
      {canPractise(flight) && <button data-slot="button" data-menu-id="practice"
        onClick={() => showPractice(!learning)}>{learning ? 'Paid work' : 'Practice'}</button>}
      {active && !call && <>
        {!inCharge(flight) && <button data-slot="button" data-pad-entry onClick={() => send('follow-extra')}>Follow route</button>}
        <button data-slot="button" onClick={() => practice ? send('release') : review('release')}>
          {favor ? 'Pause favor' : practice ? 'End practice' : 'Release order'}</button>
      </>}
    </div>
    {!learning && <div className="summer-orders">
      <article data-pad-column>
        <h3><Camera size={25} />{brief.title}<b>{money(photoTotal || pair)}</b></h3>
        <span className="valley-label">Evie · Aerial photography</span>
        <p>{brief.caption}{pair > orderPrice.photos && !photoTotal &&
          ' Includes ' + money(pair - orderPrice.photos) + (camera.brief === timberBrief ? ' for the mountain crossing.' : ' for the lake crossing.')}</p>
        <div className="summer-strip">
          {brief.shots.map((id, i) => {
            const shot = prints[i]
            return <div key={id} data-done={!!shot}>
              {shot?.image ? <button data-slot="button" onClick={() => showPrint(shot)} aria-label={'View print · ' + subjects[id].name}>
                <img src={shot.image} alt={subjects[id].name} /><span><ZoomIn size={13} /></span></button> :
                <><BriefArt subject={id} /><span>{shot ? <Check size={14} /> : i === 2 ? '+' : i + 1}</span></>}
              <b>{subjects[id].name}</b>
              <small>{subjects[id].site}</small>
              <small>{shot ? shot.score + ' / 100' : i === 2 ? 'Optional · +$36' : subjects[id].height + ' m above'}</small>
            </div>
          })}
        </div>
        <p>Press <b>Space</b> or <b>A / ×</b> for the camera. In auto-hover, aim with <b>arrows</b> or <b>left stick</b>. Hold steady until the click.</p>
        {!active && prints.length < 3 && <small>You can take this job in flight.</small>}
        {active === 'photos' || active === 'angle' ? <b>{favor ? 'For Martin' : practice ? 'Practice' : call ? 'Paused' : 'In progress'} · {currentPhoto(orders)?.name}</b> :
          prints.length === 3 ? <b>All prints delivered</b> : take(photo, picture)}
      </article>
      <article data-pad-column>
        <h3><Package size={25} />Stack the lumber<b>{money(orderPrice.rack)} each</b></h3>
        <span className="valley-label">Leon · Cole Timber</span>
        <p>{rack === 1 ? 'Ken needs planks for the Hydro walkway.' : 'Ruth needs the kiln loaded.'} Enter Cole Timber through the south door at Mill yard. The yellow console is on your right.</p>
        <div className="summer-racks" aria-label="Racks delivered">
          {['Ruth’s kiln', 'Hydro walkway'].map((name, i) => {
            const sale = racks.find((r, n) => (r.rack ?? n) === i)
            return <div key={i} data-done={!!sale}>
              <RackArt kiln={!i} />
              {sale && <span><Check size={14} /></span>}
              <div><b>{name}</b><small>{sale ? money(sale.cents) + (sale.accuracy != null ? ' · ' + sale.accuracy + ' / 100' : '') :
                i < rack ? 'Released' : active === 'rack' && !practice && i === rack ? (mill?.placed ?? 0) + ' of 3 bundles' : 'Three bundles'}</small></div>
            </div>
          })}
        </div>
        <p>Use <b>WASD</b> or the <b>left stick</b>. Tap <b>E</b> or <b>X / □</b> to lift or lower. Hold to make small adjustments. Match the bands to the rack. Lift a misplaced bundle again to correct it.</p>
        <small>Leon signals from the apron. A straight stack earns a {money(straightStackBonus)} bonus. The clock starts at the controls.</small>
        {active === 'rack' ? <b>{favor ? 'Trial rack' : practice ? 'Practice' : call ? 'Paused' : 'In progress'} · Mill yard</b> :
          rack === 2 ? <b>Racks closed for today</b> : take('rack', atControls(flight) ? 'Accept lumber job' : 'Go to the mill')}
      </article>
    </div>}
    {learning && <div className="summer-practice">
      <div className="summer-presets" data-menu-grid="rows">
        {!craneClosed && <button data-slot="button" data-initial-focus onClick={() => send({ practice: 'rack' })}><RackArt kiln />Crane practice</button>}
        {!limited(day) && practiceSubjects(day.morning.number).map((id, i) => <button key={id} data-slot="button"
          data-initial-focus={craneClosed && !i || undefined}
          onClick={() => send({ practice: id })}><BriefArt subject={id} />{subjects[id].name}</button>)}
      </div>
      {orders.proof?.image && <figure className="summer-print">
        <img src={orders.proof.image} alt={'Practice · ' + subjects[orders.proof.id].name} />
        <figcaption><Camera size={16} /> {subjects[orders.proof.id].name} · {orders.proof.score} / 100</figcaption>
        <button data-slot="button" className="summer-choice" onClick={() => showPrint(orders.proof!)}>View practice print</button>
      </figure>}
    </div>}
  </div>
}

export function DispatchHelp({ flight, send, rehearsal }: { flight: WorkingFlight; send: Dispatch; rehearsal?: boolean }) {
  const { day } = flight
  const saved = day.shift!.savedJobs
  const s = day.morning.season!
  const recovery = day.shift!.recovery
  const credit = fuelCredit(flight)
  const budget = fuelBudget(day)
  const room = creditRoom(day)
  const small = Math.max(0, Math.min(credit, 40 * litrePrice - budget))
  const towIncluded = !!recovery && !recovery.retrieved
  function option(action: HelpAction, text: string) {
    const reason = helpBlock(flight, action.help)
    if (reason) return <small>{reason}</small>
    return <button className="summer-choice" data-slot="button" onClick={() => send(action)}>{text} <ArrowRight size={17} /></button>
  }
  return <div className="summer-help">
    <div className="summer-intro"><HandCoins size={23} /><b>Operating tab · {money(s.tab)} of {money(tabLimit)}</b>
      <span>Unpaid bills · {money(s.invoices)}</span></div>
    <div className="summer-orders">
      <article data-pad-column>
        <h3><Truck />SUV deliveries</h3>
        <p>Give them a moment to unload at each stop. The run pays $36 a stop, plus up to $72 from the district.</p>
        <ol>{roadManifest.map((p, i) => <li key={p.name}>{(recovery?.stops ?? 0) > i && '✓ '}{p.name} · {p.load}</li>)}</ol>
        <small>Choose this run instead of photo and lumber jobs today.</small>
        {recovery ? <>
          <b>{recovery.stops} of 4 delivered</b>
          {recovery.stops < 4 && !inCharge(flight) && !activeCall(day) && <button className="summer-choice" data-slot="button"
            onClick={() => send('follow-extra')}>Track deliveries</button>}
        </> : option({ help: 'manifest' }, 'Take deliveries')}
      </article>
      <article data-pad-column>
        <h3><Fuel />Fuel at Riverside</h3>
        <p>{money(budget)} left for fuel · {money(room)} credit available</p>
        {small > 0 && small < credit && !helpBlock(flight, 'fuel') &&
          option({ help: 'fuel', cents: small }, '40 L · Authorise ' + money(small))}
        {option({ help: 'fuel', cents: credit }, 'Authorise up to ' + money(credit) + ' · ' + Math.floor((budget + credit) / litrePrice) + ' L')}
        <h3><Radio />Essential flights</h3>
        <p>Bo can bring fuel out to you.</p>
        {option({ help: 'supply' }, 'Request duty fuel')}
      </article>
      <article data-pad-column>
        <h3><Wrench />Bo’s recovery service</h3>
        <p>Bo can bring you and the helicopter back to Riverside. One pickup is included with the delivery run.</p>
        {option({ help: 'retrieve' }, towIncluded ? 'Return with Bo' : 'Return with Bo · $120')}
      </article>
      <article data-pad-column>
        <h3><Route />SUV recovery</h3>
        <p>Bo can bring the empty SUV back to the parking spot beside the pad.</p>
        {option({ help: 'truck' }, 'Return SUV to Riverside')}
      </article>
      {!rehearsal && <article data-pad-column>
        <h3><Helicopter />Crash recovery</h3>
        <p>{saved === undefined ? 'A crash restarts the morning.' : saved ?
          saved + (saved === 1 ? ' job kept' : ' jobs kept') + ' at your last safe stop.' : 'Waiting for your first safe stop.'}</p>
        <p>Finish paid work, including extra orders, let everyone out and shut down. Safe stops bring you back there after a crash or fall. Night rescues restart at the call.</p>
        <small>Choosing to restart the day or abandon a rescue still undoes the whole day.</small>
        <div className="summer-presets">
          <button data-slot="button" aria-pressed={saved !== undefined} onClick={() => send('safe-stops', true)}>
            {saved === undefined ? 'Enable safe stops' : 'Turn off safe stops'}
          </button>
        </div>
      </article>}
    </div>
  </div>
}

export function OrderLog({ day }: { day: Day }) {
  const shift = day.shift!
  const rows = shift.orders.receipts
  if (!rows.length && !shift.recovery && !shift.service) return null
  return <div className="summer-receipts">
    {rows.map((r, i) => <div key={i}><span>{r.order === 'rack' ? 'Cole Timber · Lumber' :
      r.order === 'photos' ? 'Evie · Two prints' : 'Evie · Extra angle'}</span><b>+{money(r.cents)}</b></div>)}
    {shift.recovery && <div>SUV deliveries<b>+{money(shift.recovery.total)}</b></div>}
    {shift.service && <div>Bo · {shift.service.part}<b>{shift.service.stage === 'ready' ? 'Fitted' : 'Grounded'}</b></div>}
  </div>
}

export function EmergencyChoice({ day, back, restart }: { day: Day; back: () => void; restart: () => void }) {
  const call = activeCall(day)!
  const action = call.offer ? 'Ignore call' : 'Abandon rescue'
  return <KeyboardDialog className="menu-overlay valley-menu" label={action + '?'} globalMenu focusKey={action} confirmation onClose={back}>
    <section className="menu-surface">
      <div className="valley-menu-heading"><h2>{action}?</h2></div>
      <p>{passengerNames(call)} needs help at {order(call).from}.</p>
      <p>Restarting day {day.morning.number} will undo everything since you woke up.</p>
      <div className="valley-menu-list">
        <button data-slot="cancel" data-initial-focus onClick={back}><ChevronLeft /> Return to rescue</button>
        <button data-slot="restart" onClick={restart}><Radio /> {action} and restart day</button>
      </div>
      <DialogPad back="Rescue" />
    </section>
  </KeyboardDialog>
}

type EndProps = {
  flight: WorkingFlight; keep: (action: WinterAction) => void; leave: () => void
  startOver?: () => void; warning: string; clickPen?: () => void
}

function WinterRoster({ flight, keep, leave, startOver, warning, report, clickPen }: EndProps & { report: () => void }) {
  const winter = flight.day.shift!.winter
  const final = flight.day.shift!.final!
  const owned = !!final.owned
  const home = final.cabin?.stage === 'home'
  const memories = final.keepsakes
  const [answer, setAnswer] = useState<WinterChoice>()
  const staying = winter?.choice === 'stay'
  const north = !staying && !!winter
  const race = memories?.mina === 'race' || memories?.mina === 'pinned'
  const title = !winter ? 'The winter roster' : winter.arrived ? staying ? 'Home' : 'Past the turnoff' : 'A call to Eddie'
  const { connected } = useControlHints()
  const last = useRef<HTMLDivElement>(null)
  const talk = winterTalk(flight.day.shift!)
  const [ink, setInk] = useState(!!memories?.ink)
  // Keep the silence and the caption together even on mute. Reopening
  // the report or reloading a save shows the finished line.
  useEffect(() => {
    if (!memories?.ink || ink) return
    const timer = window.setTimeout(() => {
      clickPen?.()
      setInk(true)
    }, 2600)
    return () => window.clearTimeout(timer)
  }, [memories?.ink, ink, clickPen])
  const next = talk?.next
  const label = next?.call ? 'Call ' + next.call : 'Reply'
  const reply = () => keep('reply')
  useLayoutEffect(() => {
    if (talk?.spoken.length) last.current?.lastElementChild?.scrollIntoView({ block: 'nearest' })
  }, [talk?.spoken.length, ink])
  const conversation = talk && <div className="winter-lines" aria-live="polite" ref={last}>
    <p><b>{talk.speaker}</b> {talk.first}</p>
    {talk.spoken.map(({ text, call, then }, i) => <Fragment key={i}>
      {call && <p className="winter-dial">Jason calls {call}.</p>}
      <p><b>Jason</b> {text}</p>
      {then && <p><b>{call || talk.speaker}</b> {then}</p>}
      {call === 'Mina' && ink && <p className="winter-dial">A ballpoint clicks.</p>}
    </Fragment>)}
    {next && <button type="button" className="winter-answer" data-menu-secondary onClick={reply}>
      <kbd>{connected ? actionButton.label : 'X'}</kbd> {label}
    </button>}
  </div>
  return <KeyboardDialog className="valley-book" globalMenu label={title}
    focusKey={title} onClose={winter ? leave : report}>
    <section className="summer-end winter-page" onKeyDown={event => {
      if (!next || event.code !== 'KeyX' || event.metaKey || event.ctrlKey || event.altKey) return
      event.preventDefault()
      event.stopPropagation()
      if (!event.repeat) reply()
    }}>
      <div className="valley-book-head">
        <DispatchScene evening />
        <div className="valley-heading">
          <span className="valley-label"><Moon size={19} /> Blackwood · Last watch</span>
          <h2>{title}</h2>
        </div>
      </div>
      <div className="valley-book-scroll" data-controller-scroll>
        <div className="winter-story">
          {!winter ? <>
            <p>Kit turns the page. There’s one line in the new book, in pencil.</p>
            {conversation}
            <div className="winter-offers">
              <div><h3>Stay in Blackwood</h3>
                <p>{owned ? 'Keep your helicopter and take the winter contract.' : 'Fly the Dispatch helicopter. No more purchase payments.'} Earn fares plus {money(workShare)} on days you complete a booking.</p>
                <p>{home ? 'Ruth says you can keep the cabin rent-free if you keep the stove going.' : `Stay in Kit’s Cabin for ${money(rent)} a day. Pepper’s welcome.`}</p>
              </div>
              <div><h3>Go north with Eddie</h3>
                <p>Survey crew. A 10% raise{owned ? ', plus the rate for bringing your own helicopter' : ''}. The end room with a back door for Pepper.</p>
                <p>Finish here and keep your summer report. {owned && 'Your helicopter follows on a ferry flight.'}</p>
              </div>
            </div>
          </> : winter.arrived ? <>
            {staying ? <>
              <p>When Jason first got here, he had to lean on those doors to get them shut.</p>
              <p>Everything else is in the house.</p>
            </> : <>
              <p>On the far side of the tunnel the radio goes quiet. Pepper puts her chin on the window ledge.</p>
              <p>{home ? (final.cabin?.swing ? 'Ruth has the key. The swing is tied up for the winter.' : 'Ruth has the key. There’s a full cord of dry wood under the porch.') : 'Kit’s back in the blue-roofed cabin. Tonight she gets to stretch her legs.'}</p>
              <p>{race ? 'On the visor, in Jason’s handwriting, is the date of Mina’s race.' : 'Jason pulls over at the first turnout and writes down the number for Dispatch. This time he saves it under Kit.'}</p>
            </>}
          </> : <>
            <p>{memories?.eddie?.talk === 'offer' ? 'Eddie picks up on the first ring.' : 'Jason calls the survey crew. In the background, somebody’s trying to start a truck.'}</p>
            {conversation}
            {staying && !next && !race && !home && <p>Kit hands him the pencil. He writes his name on every Tuesday through March.</p>}
            {north && <p>{owned ? 'Bo will ferry the helicopter north. ' : ''}Your summer report will be here when you come back.</p>}
          </>}
          {warning && <p role="alert">{warning}</p>}
        </div>
      </div>
      {!winter && <div className="winter-replies" data-menu-grid="rows">
        <button data-slot="button" data-initial-focus aria-pressed={answer === 'stay'} onClick={() => setAnswer('stay')}>“{dialogue.winter.stay}”</button>
        <button data-slot="button" aria-pressed={answer === 'north'} onClick={() => setAnswer('north')}>“{dialogue.winter.north}”</button>
      </div>}
      <div className="valley-book-buttons">
        <button data-slot="button" onClick={report}>Summer report</button>
        {!winter ? <button data-slot="button" className="valley-accept" disabled={!answer} onClick={() => answer && keep(answer)}>
          {answer === 'stay' ? 'Call Eddie · Stay' : answer === 'north' ? 'Call Eddie · Go north' : 'Call Eddie'}
        </button> : <>
          {north && startOver && <button data-slot="button" onClick={startOver}>New summer</button>}
          <button data-slot="button" className={winter.arrived ? 'valley-accept' : ''} data-initial-focus={winter.arrived} onClick={staying ? () => keep('morning') : leave}>
            {staying ? 'Wake up Tuesday' : 'Main menu'}
          </button>
          {!winter.arrived && <button data-slot="button" data-initial-focus className="valley-accept" onClick={() => keep('drive')}>
            <Truck size={18} /> {staying ? 'Drive home' : 'Drive to the tunnel'}
          </button>}
        </>}
      </div>
      <DialogPad scroll back={winter ? 'Main menu' : 'Report'} x={next ? [label, reply] : undefined} />
    </section>
  </KeyboardDialog>
}

export function SeasonEnd({ flight, warning, keep, leave, startOver, clickPen }: EndProps) {
  const final = flight.day.shift!.final!
  const winter = flight.day.shift!.winter
  const [roster, setRoster] = useState(!!winter)
  if (roster) return <WinterRoster {...{ flight, warning, keep, leave, startOver, clickPen }} report={() => setRoster(false)} />
  const letters = summerLetters(final)
  const wedding = final.keepsakes?.portrait
  const birthday = final.keepsakes?.birthday?.image
  return <KeyboardDialog className="valley-book" globalMenu label="Summer report" focusKey="summer" onClose={leave}>
    <section className="summer-end">
      <div className="valley-book-head">
        <DispatchScene evening />
        <div className="valley-heading">
          <span className="valley-label"><Moon size={19} /> Riverside Dispatch · Day {seasonLength}</span>
          <h2>{final.owned ? 'The helicopter is yours' : 'Summer’s end'}</h2>
        </div>
      </div>
      <div className="valley-book-scroll" data-controller-scroll>
        <div className="summer-finish">
          <div>
            {final.owned ? <>
              <AircraftTitle day={final.owned} />
              <p>{final.owned === seasonLength ? 'Kit slides the spare key across the counter. “That’s the last one. They’re both yours now.”' :
                'Kit draws a line under the last entry in the summer log. “Still got room for Pepper tomorrow?”'}</p>
              <p>Jason works the little metal tag off the key ring and hands it back. Kit slips it into the drawer.</p>
            </> : <>
              <h3><Helicopter />Dispatch keeps the helicopter</h3>
              <p>Jason hangs the key on its hook. Kit closes the ledger. “That takes care of the helicopter, Jason.”</p>
              <p>He picks up Pepper’s leash. “Hang on,” Kit says. “I’ve got one more thing.”</p>
            </>}
            <p>{final.worked} {final.worked === 1 ? 'day' : 'days'} on duty · {final.rescued} rescued · {final.prints} {final.prints === 1 ? 'photo' : 'photos'} · {final.racks} {final.racks === 1 ? 'rack' : 'racks'}</p>
            <TownSummary final={final} />
            {final.postcard?.image && <figure className="summer-print">
              <img src={final.postcard.image} alt={subjects[final.postcard.id].name} />
              <figcaption><Images size={16} /> {subjects[final.postcard.id].name} · Day {final.postcard.day}</figcaption>
            </figure>}
          </div>
          <div>
            <dl>
              <dt>Income</dt><dd>{money(final.income)}</dd>
              <dt>Running costs</dt><dd>{money(final.costs)}</dd>
              {!!final.town?.invested && <><dt>Local orders</dt><dd>{money(final.town.invested)}</dd></>}
              {final.extras && <><dt>Workshop purchases</dt><dd>{money((Object.keys(extras) as Extra[])
                .reduce((total, id) => total + (final.extras?.[id] ? extras[id].price : 0), 0))}</dd></>}
              <dt>Ownership earned</dt><dd>{money(purchasePrice - final.owing)}</dd>
              <dt>Cash remaining</dt><dd>{money(final.receipt!.cash)}</dd>
            </dl>
            {birthday && <figure className="summer-print">
              <img src={birthday} alt="The spillway from Sylvie’s window" />
              <figcaption><Images size={16} /> For Dad · Day 3</figcaption>
            </figure>}
            {wedding?.image && <figure className="summer-print">
              <img src={wedding.image} alt={wedding.withJason ? 'Jason with Fran and Nate at the pier' : 'Fran and Nate at the pier'} />
              <figcaption><Images size={16} /> Fran & Nate · Day 42</figcaption>
            </figure>}
            {letters.length > 0 && <aside aria-label="Notes left at Dispatch" className="summer-letters">
              {letters.map(({ from, text }) => <p key={from}>{text} <b>— {from}</b></p>)}
            </aside>}
          </div>
        </div>
        {warning && <p role="alert">{warning}</p>}
      </div>
      <div className="valley-book-buttons">
        <button data-slot="button" onClick={leave}><ChevronLeft size={17} /> Main menu</button>
        <button data-slot="button" data-initial-focus className="valley-accept" onClick={() => setRoster(true)}>
          {winter ? 'Your winter plans' : 'Kit’s winter roster'} <ArrowRight size={17} />
        </button>
      </div>
      <DialogPad scroll back="Main menu" />
    </section>
  </KeyboardDialog>
}

export function Choices({ flight, decline }: { flight: WorkingFlight; decline: (job: Booking) => void }) {
  const { day } = flight
  if (activeCall(day) || inCharge(flight)) return null
  return day.jobs.map(j => j.priority === 'outing' && pending(j) && !j.aboard && !j.visits && !j.transport &&
    j.offer !== 'standby' && day.invitation?.id !== j.id && (
    <div className="summer-decline" key={j.id}>
      <button data-slot="button" onClick={() => decline(j)}>Decline “{order(j).title}”…</button>
    </div>
  ))
}

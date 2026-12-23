import { useState } from 'react'
import {
  ArrowRight, Camera, Check, ChevronLeft, Clock3, Fuel, HandCoins, Helicopter, Images, Info,
  Moon, Package, Radio, Route, Sun, Truck, Wrench, ZoomIn,
} from 'lucide-react'
import { KeyboardDialog } from '../hardVacuum/KeyboardDialog'
import { DialogPad } from './DialogPad'
import { AircraftTitle, DispatchScene } from './DispatchScene'
import { BriefArt, RackArt } from './OrderArt'
import { briefs, subjects, type Exposure, type Subject } from './aerial'
import { activeCall, balance, litrePrice, money, pending, type Booking, type Day } from './daybook'
import { order, passengerNames } from './jobs'
import { fuelCredit, helpBlock, roadManifest, type HelpAction } from './dispatchHelp'
import { availableSeconds, canPractise, currentPhoto, inCharge, limited, orderBlock, orderClock, orderPrice, orderQuote, rackNumber, riskWarning, straightStackBonus, type Order } from './extraWork'
import { chapter, operatingReserve, purchasePrice, seasonLength, statement, tabLimit, workShare, type Settlement } from './season'
import { atControls, millClosed } from './millStation'
import { nextBreak, roster } from './summerCalendar'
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

export function SummerStatus({ day }: { day: Day }) {
  const { morning, shift } = day
  const s = morning.season!
  const rest = nextBreak(s.seed, morning.number)
  const credit = statement(day).receipt.share
  const left = s.owing - credit
  return (
    <div className="summer-stake">
      <div className="valley-label"><Helicopter size={16} /> {chapter(morning.number)}</div>
      <b>{s.owned ? 'Yours since day ' + s.owned : left ? money(left) + ' to go' : 'Title ready tonight'}</b>
      <Progress left={left} />
      {s.owing > 0 && <span>{credit ? money(credit) + ' share earned today' :
        shift?.off ? 'No credit due on a day off' : 'Earn ' + money(workShare) + ' a working day'}. Set your payment at bedtime.</span>}
      <span>{s.owing > 0 && 'Due on day 90'}{s.owing > 0 && rest && ' · '}{rest && 'Day ' + rest + ' off'}</span>
      {s.receipt && s.receipt.payment > 0 && <span>Last payment {money(s.receipt.payment)}</span>}
    </div>
  )
}

export function DispatchNote({ day }: { day: Day }) {
  const shift = day.shift!
  const call = activeCall(day)
  const { orders, service, recovery } = shift
  if (call) return <div className="summer-note" data-alert>
    <Radio size={23} /><div><b>{shift.alarm ? shift.alarm.clock + ' · ' : ''}Rescue · {passengerNames(call)}</b>
      <p>Make it safe first. Waiting fares and extra work are on hold. Take all the time you need.</p></div>
  </div>
  if (service && service.stage !== 'ready') return <div className="summer-note" data-alert>
    <Wrench size={24} /><div><b>Grounded · {service.part}</b><p>{shift.note} Look for the yellow case at Receiving.</p></div>
  </div>
  if (orders.active) return <div className="summer-note"><Clock3 size={23} /><div>
    <b>{orders.practice ? 'Practice' : 'On order'} · {orders.active === 'rack' ? 'Cole Timber' : currentPhoto(orders)?.name}</b>
    <p>Open Extra work to follow the route or {orders.practice ? 'end practice' : 'release the order'}.</p></div></div>
  if (recovery && recovery.stops < 4) return <div className="summer-note"><Truck size={23} /><div>
    <b>Road manifest · {recovery.stops} of 4</b><p>Park at {roadManifest[recovery.stops].name} to deliver the next load.</p></div></div>
  if (limited(day)) return <div className="summer-note" data-alert><Fuel size={23} /><div>
    <b>Essential flights only</b><p>Open Dispatch help for fuel and a paid road manifest.</p></div></div>
  if (!shift.note && !shift.off && !service) return null
  return <div className="summer-note">
    {shift.off ? <Sun size={24} /> : <Radio size={23} />}
    <div><b>{shift.off && 'Day off · '}{service ? 'Cleared by Bo' : shift.title}</b>
      <p>{service ? 'Your helicopter is ready.' : shift.note}</p>
    </div>
  </div>
}

export function EveningPayment({ day, choice, change }: { day: Day; choice: Settlement; change: (s: Settlement) => void }) {
  const { receipt, suggested, maximum, cash, short, room, pace, daysLeft, shiftsLeft, due,
    pumpCredit, automatic, repaymentLimit } = statement(day, choice)
  const s = day.morning.season!
  const { owing, payment, share } = receipt
  const options = new Map<number, string>([[0, 'Keep cash']])
  if (daysLeft && suggested > 0) options.set(suggested, 'Suggested')
  if (maximum > 5000) options.set(5000, '$50')
  if (maximum > 15000) options.set(15000, '$150')
  if (maximum) options.set(maximum, maximum === due ? 'Pay off' : 'All cash')
  return <div className="summer-payment">
    <h3><Helicopter size={21} /> {s.owned ? 'Owner since day ' + s.owned : 'Your helicopter'}</h3>
    {roster(s.seed, day.morning.number + 1) === 'parts' &&
      <p className="summer-title">Service tomorrow. Bo will bring both vehicles back to Riverside tonight. Take the SUV to Freight depot in the morning.</p>}
    {!s.owned && <>
      <dl><dt>Owing this morning</dt><dd>{money(s.owing)}</dd>
        <dt>Share earned</dt><dd data-credit={!!share}>{share ? '−' + money(share) : '—'}</dd></dl>
      <Progress left={owing} />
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
        {daysLeft > 0 && suggested > 0 && <p>Kit suggests {money(suggested)} · Up to 60% of today’s surplus, keeping {money(operatingReserve)} for flying.</p>}
        {!receipt.cash && !!payment && <p className="summer-risk">This leaves you with no cash for fuel.</p>}
      </>}
      <dl><dt>After payment</dt><dd>{money(owing)} left</dd></dl>
      {owing ? <p>{!daysLeft ? cash >= due ? 'You have enough saved. Choose Pay off to keep the helicopter.' :
        'You need ' + money(due - cash) + ' more to keep the helicopter.' :
        pace ? shiftsLeft === 1 ? 'Aim for ' + money(pace) + ' extra tomorrow.' :
        'Aim for ' + money(pace) + ' extra on each of the ' + shiftsLeft + ' remaining workdays.' :
        'Your remaining work shares can cover this.'}</p> :
        <p className="summer-title">Yours tonight. {daysLeft ? 'The season continues through day 90.' : 'The valley stays open.'}</p>}
    </>}
    {(s.tab > 0 || short > 0 || s.invoices > 0) && <>
      {Math.min(short, room) > pumpCredit && <button className="summer-choice" data-slot="button" aria-pressed={!!choice.advance}
        onClick={() => change({ ...choice, advance: !choice.advance })}>
        {choice.advance && <Check size={16} />} Borrow {money(Math.min(short, room) - pumpCredit)} against bills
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
        {receipt.invoices > 0 && <><dt>Carry to road duty</dt><dd>{money(receipt.invoices)}</dd></>}
      </dl>
      {(receipt.invoices > 0 || receipt.tab > tabLimit - 10000) &&
        <p>Essential flights only tomorrow. A road manifest helps pay down the tab.</p>}
    </>}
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
    <p>{choice === 'release' ? 'The buyer will find someone else. You keep your earlier earnings. Time spent on this order still counts.' :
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
        <p>{block === 'Closed' ? 'Both racks are closed for today.' : block}</p> :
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
  const { camera, mill, prints, active } = orders
  const brief = briefs[camera.brief]
  const pair = orderQuote(orders, 'photos')
  const call = activeCall(day)
  const craneClosed = millClosed(flight)
  const practice = orders.practice
  const rack = rackNumber(orders)
  const racks = orders.receipts.filter(r => r.order === 'rack')
  const photosPaid = orders.receipts.reduce((sum, r) => sum + (r.order === 'rack' ? 0 : r.cents), 0)
  const time = availableSeconds(orders)
  const photo = prints.length >= 2 ? 'angle' : 'photos'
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
        active && practice ? 'Practice · No time charged' :
        time && day.dusk === null ? 'Order clock · ' + orderClock(orders) + ' left' : 'New orders closed'}</b>
        <p>{call ? 'Return after the rescue. Your progress and waiting fares are safe.' :
          learning || (active && practice) ? 'No pay or time charged. Flying still costs fuel. A better retake replaces your print.' :
          'Only time on an order counts. Finish any order you’ve started. A rescue stops the clock.'}</p>
      </div>
      {favourite?.image && <button data-slot="button" onClick={() => showPrint(favourite)}>Hotel print</button>}
      {canPractise(flight) && <button data-slot="button" data-menu-id="practice"
        onClick={() => showPractice(!learning)}>{learning ? 'Paid work' : 'Practice'}</button>}
      {active && !call && <>
        {!inCharge(flight) && <button data-slot="button" data-pad-entry onClick={() => send('follow-extra')}>Follow route</button>}
        <button data-slot="button" onClick={() => practice ? send('release') : review('release')}>
          {practice ? 'End practice' : 'Release order'}</button>
      </>}
    </div>
    {!learning && <div className="summer-orders">
      <article data-pad-column>
        <h3><Camera size={25} />{brief.title}<b>{photosPaid ? '+' + money(photosPaid) : money(pair)}</b></h3>
        <span className="valley-label">Evie · Aerial photography</span>
        <p>{brief.caption}{pair > orderPrice.photos && !photosPaid &&
          ' Includes ' + money(pair - orderPrice.photos) + ' for the lake crossing.'}</p>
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
        <small>{photosPaid ? 'Evie paid ' + money(photosPaid) + ' for ' + prints.length + ' prints.' :
          active === 'photos' && practice ? 'This shot is off the clock.' :
          active === 'photos' ? 'Evie pays for the pair when you get the second shot.' :
          'Accept anywhere, even in flight. The clock runs from acceptance to the second shot.'}</small>
        {active === 'photos' || active === 'angle' ? <b>{practice ? 'Practice' : call ? 'Paused' : 'In progress'} · {currentPhoto(orders)?.name}</b> :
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
              <div><b>{name}</b><small>{sale ? '+' + money(sale.cents) + (sale.accuracy != null ? ' · ' + sale.accuracy + ' / 100' : '') :
                i < rack ? 'Released' : active === 'rack' && !practice && i === rack ? (mill?.placed ?? 0) + ' of 3 bundles' : 'Three bundles'}</small></div>
            </div>
          })}
        </div>
        <p>Use <b>WASD</b> or the <b>left stick</b>. Tap <b>E</b> or <b>X / □</b> to lift or lower. Hold to make small adjustments. Match the bands to the rack. Lift a misplaced bundle again to correct it.</p>
        <small>Leon signals from the apron. A straight stack earns a {money(straightStackBonus)} bonus. The clock starts at the controls.</small>
        {active === 'rack' ? <b>{practice ? 'Practice' : call ? 'Paused' : 'In progress'} · Mill yard</b> :
          rack === 2 ? <b>Racks closed for today</b> : take('rack', atControls(flight) ? 'Accept lumber job' : 'Go to the mill')}
      </article>
    </div>}
    {learning && <div className="summer-practice">
      <div className="summer-presets" data-menu-grid="rows">
        {!craneClosed && <button data-slot="button" data-initial-focus onClick={() => send({ practice: 'rack' })}><RackArt kiln />Crane practice</button>}
        {!limited(day) && (Object.keys(subjects) as Subject[]).map((id, i) => <button key={id} data-slot="button"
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

export function DispatchHelp({ flight, send }: { flight: WorkingFlight; send: Dispatch }) {
  const { day } = flight
  const s = day.morning.season!
  const recovery = day.shift!.recovery
  const credit = fuelCredit(flight)
  const cash = Math.max(0, balance(day))
  const room = Math.max(0, tabLimit - s.tab - s.invoices - (day.shift?.fuelAdvance ?? 0))
  const small = Math.max(0, Math.min(credit, 40 * litrePrice - cash))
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
        <h3><Truck />Road manifest</h3>
        <p>Four SUV stops at $36 each. District cover adds up to $72. Pull up at each stop and wait for the receipt.</p>
        <ol>{roadManifest.map((p, i) => <li key={p.name}>{(recovery?.stops ?? 0) > i && '✓ '}{p.name} · {p.load}</li>)}</ol>
        <small>Replaces today’s extra orders. No helicopter share for road duty alone.</small>
        {recovery ? <>
          <b>{recovery.stops} of 4 · {money(recovery.total)} paid</b>
          {recovery.stops < 4 && !inCharge(flight) && !activeCall(day) && <button className="summer-choice" data-slot="button"
            onClick={() => send('follow-extra')}>Follow manifest</button>}
        </> : option({ help: 'manifest' }, 'Take the manifest')}
      </article>
      <article data-pad-column>
        <h3><Fuel />Fuel and advances</h3>
        <p>{money(cash)} cash · {money(room)} credit available. Up to a quarter of fares goes to repayment after bills.</p>
        {credit > 0 && !helpBlock(flight, 'fuel') && <>
          <small>Pay only for fuel pumped. A full advance leaves {money(room - credit)} of credit.
            {room - credit < 10000 && ' Less than $100 left at bedtime means essential flights only tomorrow.'}</small>
          {small > 0 && small < credit && option({ help: 'fuel', cents: small }, '40 L · Authorise ' + money(small))}
        </>}
        {option({ help: 'fuel', cents: credit }, 'Authorise up to ' + money(credit) + ' · ' + Math.floor((cash + credit) / litrePrice) + ' L')}
        <h3><Radio />Essential flights</h3>
        <p>Bo can bring fuel to your aircraft. Return what’s left after the flight. You owe only what you burn.</p>
        {option({ help: 'supply' }, 'Request duty fuel')}
      </article>
      <article data-pad-column>
        <h3><Wrench />Bo’s recovery service</h3>
        <p>Bring the aircraft back to Riverside. A road manifest includes one retrieval.</p>
        {option({ help: 'retrieve' }, towIncluded ? 'Return with Bo' : 'Return with Bo · $120')}
      </article>
      <article data-pad-column>
        <h3><Route />Find the SUV</h3>
        <p>Bo can bring the empty SUV back to the parking spot beside the pad.</p>
        {option({ help: 'truck' }, 'Return SUV to Riverside')}
      </article>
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
    {shift.recovery && <div>Road manifest<b>+{money(shift.recovery.total)}</b></div>}
    {shift.service && <div>Bo · {shift.service.part}<b>{shift.service.stage === 'ready' ? 'Fitted' : 'Grounded'}</b></div>}
  </div>
}

export function EmergencyChoice({ day, back, restart }: { day: Day; back: () => void; restart: () => void }) {
  const call = activeCall(day)!
  const action = call.offer ? 'Ignore call' : 'Abandon rescue'
  return <KeyboardDialog className="menu-overlay valley-menu" label={action + '?'} globalMenu focusKey={action} confirmation onClose={back}>
    <section className="menu-surface">
      <div className="valley-menu-heading"><h2>{action}?</h2></div>
      <p>{passengerNames(call)} needs help at {order(call).from}. You can take as long as you need.</p>
      <p>Giving up the rescue restarts day {day.morning.number}. You lose {money(day.earnings)} in receipts and all progress since waking.</p>
      <div className="valley-menu-list">
        <button data-slot="cancel" data-initial-focus onClick={back}><ChevronLeft /> Return to rescue</button>
        <button data-slot="restart" onClick={restart}><Radio /> {action} and restart day</button>
      </div>
      <DialogPad back="Rescue" />
    </section>
  </KeyboardDialog>
}

export function SeasonEnd({ flight, warning, keep, leave, startOver }: {
  flight: WorkingFlight; warning: string; keep: () => void; leave: () => void; startOver: () => void
}) {
  const final = flight.day.shift!.final!
  const won = !!final.owned
  return <KeyboardDialog className="valley-book" globalMenu label="Summer report" focusKey="summer" onClose={leave}>
    <section className="summer-end">
      <div className="valley-book-head">
        <DispatchScene evening />
        <div className="valley-heading">
          <span className="valley-label"><Moon size={19} /> Riverside Dispatch · Day {seasonLength}</span>
          <h2>{won ? 'The helicopter is yours' : 'Summer’s end'}</h2>
        </div>
      </div>
      <div className="valley-book-scroll" data-controller-scroll>
        <div className="summer-finish">
          <div>
            {final.owned ? <>
              <AircraftTitle day={final.owned} />
              <p>{final.owned === seasonLength ? 'Kit slides the spare key across the counter. “That’s the last one. They’re both yours now.”' :
                'Kit draws a line under the last entry in the summer log. “Still got room for Pepper tomorrow?”'}</p>
              <p>Keep flying from day 91 with new jobs and no more helicopter payments.</p>
            </> : <>
              <h3><Helicopter />{money(final.owing)} still owing</h3>
              <p>Kit takes the keys back for Dispatch. You kept the valley moving for a whole summer. A new season starts with a clean slate.</p>
              <Progress left={final.owing} />
            </>}
            <p>{final.worked} {final.worked === 1 ? 'day' : 'days'} on duty · {final.rescued} rescued · {final.prints} {final.prints === 1 ? 'photo' : 'photos'} · {final.racks} {final.racks === 1 ? 'rack' : 'racks'}</p>
            {final.postcard?.image && <figure className="summer-print">
              <img src={final.postcard.image} alt={subjects[final.postcard.id].name} />
              <figcaption><Images size={16} /> {subjects[final.postcard.id].name} · Day {final.postcard.day}</figcaption>
            </figure>}
          </div>
          <dl>
            <dt>Income</dt><dd>{money(final.income)}</dd>
            <dt>Running costs</dt><dd>{money(final.costs)}</dd>
            <dt>Ownership earned</dt><dd>{money(purchasePrice - final.owing)}</dd>
            <dt>Cash remaining</dt><dd>{money(final.receipt!.cash)}</dd>
          </dl>
        </div>
        {warning && <p role="alert">{warning}</p>}
      </div>
      <div className="valley-book-buttons">
        <button data-slot="button" onClick={leave}><ChevronLeft size={17} /> Main menu</button>
        <button data-slot="button" data-initial-focus className="valley-accept" onClick={won ? keep : startOver}>
          {won ? 'Keep flying' : 'New summer'} <ArrowRight size={17} />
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

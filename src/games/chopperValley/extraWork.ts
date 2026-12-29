import dialogue from './gameDialogue.ts'
import { activeCall, dayClear, dispatchCalls, focusJob, missionUpdate, money, notify, pending, quote, resumeJob, type Booking, type Day } from './daybook.ts'
import { draw, seasonLength } from './summerCalendar.ts'
import { aimLens, briefs, cameraReady, expose, practiceSubjects, cameraSubjects as subjects, timberBrief, type Camera, type Exposure, type Subject } from './aerial.ts'
import { openMill, parkCrane, rackScore, type Mill } from './lumber.ts'
import { atControls, millClosed, operate } from './millStation.ts'
import { client, order } from './jobs.ts'
import type { WorkingFlight } from './workingDay.ts'
import type { Controls, Flight } from './flight.ts'
import { limited } from './season.ts'
export { limited }

export type Order = 'photos' | 'angle' | 'rack'
export type Practice = Subject | 'rack'
export const orderPrice = { photos: 18000, angle: 3600, rack: 7200 }
export const straightStackBonus = 1200
export const rackPay = (score: number) => orderPrice.rack + (score >= 90 ? straightStackBonus : 0)
export const minimumTime = { photos: 90, angle: 30, rack: 60 }
export const patience = 150
export const closing = 240
export type OrderBook = {
  ticks: number
  active?: Order
  practice?: Practice
  approach?: Exposure
  proof?: Exposure
  alert?: { message: string; until: number }
  started?: boolean
  risking?: string
  warned?: boolean
  nightRisk?: boolean
  racks: number
  prints: Exposure[]
  camera: Camera
  mill?: Mill
  retired: Order[]
  receipts: { order: Order; cents: number; accuracy?: number; rack?: number }[]
}

export function orderBook(seed: number, date: number): OrderBook {
  // Keep the early rotation intact. Evie's first trip across the pass
  // comes on a day off, then joins the rotation for owner flights.
  const brief = date === 1 || date === 3 ? 0 : date === 40 ? timberBrief :
    draw(seed, date, 22, date <= seasonLength ? timberBrief : briefs.length)
  return {
    ticks: 0, racks: 0, prints: [], receipts: [], retired: [],
    camera: { brief, open: false, steady: 0, quality: 0 },
  }
}

export const availableSeconds = (book: OrderBook) => Math.max(0, closing - Math.floor(book.ticks / 60))
function interval(seconds: number) {
  if (seconds < 60) return seconds + 's'
  const rest = seconds % 60
  return Math.floor(seconds / 60) + 'm' + (rest ? ' ' + rest + 's' : '')
}
export function orderClock(book: OrderBook) {
  const t = availableSeconds(book)
  return t ? Math.floor(t / 60) + 'm ' + String(t % 60).padStart(2, '0') + 's' : 'Closed'
}
// Evie includes one travel allowance for the longer round trips.
// The third print is always optional.
export function orderQuote(book: OrderBook, kind: Order) {
  if (kind !== 'photos') return orderPrice[kind]
  const brief = book.camera.brief
  const lake = briefs[brief].shots.slice(0, 2).some(id => id === 'cottages' || id === 'cove')
  return orderPrice.photos + (brief === timberBrief ? 9600 : lake ? 4800 : 0)
}
export const rackNumber = (book: OrderBook) => book.racks + book.retired.filter(k => k === 'rack').length
export const cameraTarget = (book: OrderBook) => book.practice && book.practice !== 'rack' ?
  book.practice : briefs[book.camera.brief].shots[book.prints.length]
export const latestPrint = (book: OrderBook) => book.practice === 'approach' ? book.approach : book.practice ? book.proof : book.prints.at(-1)
export const currentPhoto = (book: OrderBook) =>
  book.active === 'photos' || book.active === 'angle' ? subjects[cameraTarget(book)] : undefined
export const inCharge = (f: Flight) => !!(f.rider || f.carry || f.day?.invitation || f.cargo?.line || f.kit.transfer ||
  (f.kit.freight && !f.kit.delivered && (f.kit.place !== 'ground' || !f.kit.shelf)) ||
  f.day?.jobs.some(j => pending(j) && (j.aboard || j.transport)))
export const flexible = (day: Day) => day.jobs.find(j => !j.community && j.priority === 'outing' && j.offer !== 'standby' &&
  pending(j) && !j.aboard && !j.transport && !j.visits && j.id !== day.invitation?.id)
export const essential = (day: Day) => day.jobs.find(j => j.priority === 'duty' && pending(j) && j.offer !== 'standby')
export const serviceDue = (day?: Day) => day?.shift?.service && day.shift.service.stage !== 'ready'

export function millDesk(f: Flight) {
  if (!atControls(f) || inCharge(f)) return
  if (!f.day) return f.practiceMill && f.practiceMill.stage !== 'done' ? 'resume' : 'practice'
  const book = f.day.shift?.orders
  if (!book || activeCall(f.day) || serviceDue(f.day)) return
  if (!book.active) return 'orders'
  if (book.active === 'rack') return book.started ? 'resume' : 'operate'
}

// Protect anyone in transit when a new emergency interrupts the day.
// It is always possible to follow the route for a handoff in progress.
export function onHold(f: Flight, job: Booking) {
  const rescue = f.day && activeCall(f.day)
  if (!rescue || rescue === job || !pending(job)) return false
  if (job.offer) return true
  if (job.aboard || job.transport || f.day?.invitation?.id === job.id) return false
  const task = order(job)
  // The radio can ring while the pilot is landing at a booked pickup.
  // An invitation made before answering can finish during the rescue.
  if (rescue.offer === 'radio' && task.kind === 'passenger') return false
  if (task.kind === 'sling') return !f.cargo?.line
  if (task.kind === 'freight')
    return !f.kit.transfer && f.kit.place === 'ground' && !!f.kit.shelf
  return !f.riders.some(r => task.party.includes(r.person.profile.id))
}

export function followExtra(f: WorkingFlight) {
  const shift = f.day.shift
  if (!shift || activeCall(f.day) || inCharge(f) || serviceDue(f.day)) return false
  if (!shift.orders.active && !(shift.recovery && shift.recovery.stops < 4)) return false
  focusJob(f.day, -1)
  return true
}

export function orderBlock(f: WorkingFlight, kind: Order) {
  const day = f.day
  const book = day.shift!.orders
  if (activeCall(day)) return 'A rescue is in progress.'
  if (book.active) return 'Finish your current order first.'
  if ((kind !== 'rack' && book.retired.includes(kind)) || (kind === 'rack' && rackNumber(book) >= 2) ||
      (kind === 'photos' && book.prints.length >= 2) || (kind === 'angle' && book.prints.length !== 2)) return 'Closed'
  const remaining = availableSeconds(book)
  if (day.dusk !== null || !remaining) return 'Orders closed for today.'
  if (remaining < minimumTime[kind]) return 'Needs at least ' + interval(minimumTime[kind]) + ' left on the order clock.'
  if (day.shift?.recovery) return 'You’ve taken the SUV deliveries today.'
  if (limited(day)) return 'Essential flights only today.'
  if (day.checkedIn === undefined) return 'Check in with Kit first.'
  if (inCharge(f)) return 'Finish the passenger or cargo handoff first.'
  if (serviceDue(day)) return 'Bring Bo the part before taking extra work.'
  if (kind === 'angle' && !book.receipts.some(r => r.order === 'photos')) return 'Deliver the first two photos.'
  return ''
}

export function riskWarning(day: Day) {
  const book = day.shift!.orders
  const customer = flexible(day)
  const must = essential(day)
  const untilDiscount = patience - Math.floor(book.ticks / 60)
  const late = untilDiscount <= 0
  const lines: string[] = []
  if (late && (customer || must)) lines.push('Orders close after another ' + interval(availableSeconds(book)) + ' of paid work.')
  if (customer) {
    const name = client(customer).name.split(' ')[0]
    const full = order(customer).fare
    if (late) lines.push(name + ' may then cancel a ' + money(quote(customer, full)) + ' booking.')
    else lines.push(name + ' may ask for ' + money(Math.round(full / 1000) * 100) + ' off after ' +
      (book.ticks ? 'another ' : '') + interval(untilDiscount) + ' of paid work.')
  }
  if (late && must) lines.push('“' + order(must).title + '” could run into the night.')
  return lines.join(' ')
}

export function startOrder(f: WorkingFlight, kind: Order, acceptRisk = false) {
  const day = f.day
  if (!day.shift || orderBlock(f, kind)) return false
  const book = day.shift.orders
  const risk = riskWarning(day)
  if (risk && !acceptRisk) return false
  const late = book.ticks >= patience * 60
  book.risking = flexible(day)?.id
  book.warned = late && !!book.risking
  book.nightRisk = late && !!essential(day)
  begin(f, kind)
  return true
}

function begin(f: WorkingFlight, kind: Order, practice?: Practice) {
  const { day } = f
  const book = day.shift!.orders
  pauseOrder(book)
  delete book.camera.shutter
  delete book.camera.at
  delete book.alert
  book.active = kind
  book.practice = practice
  // Evie radios the brief to the pilot. Only the flight after acceptance
  // counts, so a carefully planned approach can save time on other jobs.
  book.started = kind !== 'rack'
  if (kind === 'rack') {
    // The second customer needs a different arrangement on the racks.
    const { number, season } = day.morning
    const first = draw(season!.seed, number, 24, 4)
    const next = (first + 1 + draw(season!.seed, number, 25, 3)) % 4
    book.mill = openMill(practice ? draw(season!.seed, Math.floor(f.time), 26, 4) : rackNumber(book) ? next : first)
  } else delete book.mill
  focusJob(day, -1)
}

export function canPractise(f: WorkingFlight) {
  const { day } = f
  return day.shift && !day.shift.orders.active && day.checkedIn !== undefined && (!limited(day) || !millClosed(f)) &&
    !serviceDue(day) && !inCharge(f) && !activeCall(day) && (!day.shift.recovery || day.shift.recovery.stops === 4)
}

export function practise(f: WorkingFlight, task: Practice) {
  if (!canPractise(f) || (task === 'rack' ? millClosed(f) : !practiceSubjects(f.day.morning.number).includes(task) || limited(f.day))) return false
  begin(f, task === 'rack' ? 'rack' : 'photos', task)
  return true
}

// Only the volunteer card starts these jobs. Ordinary practice, even at
// the same crane, doesn't sign the pilot up or earn a favor.
export function volunteer(f: WorkingFlight, task: 'approach' | 'rack') {
  if (!canPractise(f) || (task === 'rack' ? millClosed(f) : limited(f.day))) return false
  begin(f, task === 'rack' ? 'rack' : 'photos', task)
  return true
}

// A choice made at the machinery is both a booking and a turn of the
// switch. Remote bookings still require the walk to the levers.
export function startAtMill(f: WorkingFlight, practice: boolean, acceptRisk: boolean) {
  if (millDesk(f) !== 'orders') return false
  if (!(practice ? practise(f, 'rack') : startOrder(f, 'rack', acceptRisk))) return false
  const book = f.day.shift!.orders
  book.mill!.operating = book.started = true
  return true
}

export function retireOrder(day: Day) {
  const book = day.shift?.orders
  if (!book?.active || activeCall(day)) return false
  if (!book.practice) book.retired.push(book.active)
  if (day.shift?.favor === 'rack' || book.practice === 'approach') delete day.shift!.favor
  pauseOrder(book)
  delete book.camera.shutter
  delete book.mill
  delete book.practice
  delete book.alert
  delete book.active
  resumeJob(day)
  return true
}

function finishOrder(day: Day, book: OrderBook, now: number) {
  const order = book.active!
  const accuracy = order === 'rack' ? rackScore(book.mill!) : undefined
  const cents = accuracy !== undefined ? rackPay(accuracy) : orderQuote(book, order)
  const note = order === 'rack' ? cents > orderPrice.rack ? 'Straight stack bonus · Leon' : 'Strapped and ready · Leon' :
    order === 'photos' && book.camera.brief === timberBrief && availableSeconds(book) >= minimumTime.angle ?
      'Evie · ' + dialogue.incidental.evieSprings :
    order === 'photos' ? 'Postcards delivered · Evie' : 'Extra print · Evie'
  day.earnings += cents
  book.receipts.push({ order, cents, ...(order === 'rack' && { rack: rackNumber(book), accuracy }) })
  if (order === 'rack') book.racks++
  missionUpdate(day, -1, now, note, true)
  delete book.active
  resumeJob(day)
}

export function closeBooking(day: Day, job: Booking, now: number, reason: 'declined' | 'cancelled') {
  if (job.priority !== 'outing' || !pending(job) || job.aboard || job.visits || job.transport ||
      job.offer === 'standby' || job.id === day.invitation?.id) return false
  job.closed = job.terms?.hitch ? 'unneeded' : reason
  job.offer = 'board'
  delete job.discount
  for (const next of day.jobs) {
    const call = next.call
    if (next.offer === 'standby' && call && 'after' in call && call.after === job.id && !('seconds' in call)) {
      if (call.when === 'accepted' || next.terms?.hitch) next.closed = 'unneeded'
      else next.offer = 'radio'
    }
  }
  dispatchCalls(day, now)
  if (day.jobs[day.selected] === job) resumeJob(day)
  if (dayClear(day)) day.finished = now
  return true
}

// Time is measured in active simulation steps. A rescue and the entire
// journey to the mill are free. A go-around can never cancel a first fare.
function advance(day: Day, book: OrderBook, now: number) {
  if (book.ticks >= closing * 60) return
  const tick = ++book.ticks
  if (tick !== (patience - 30) * 60 && tick !== patience * 60 && tick !== (closing - 30) * 60 && tick !== closing * 60) return
  const clientJob = day.jobs.find(j => j.id === book.risking && pending(j) && !j.aboard && !j.visits && !j.transport && j.id !== day.invitation?.id)
  const name = clientJob && client(clientJob).name.split(' ')[0]
  function warn(message: string) {
    book.alert = { message, until: now + 5 }
    notify(day, now, message)
  }
  if (tick === (patience - 30) * 60 && name) warn(name + ' is waiting · Discount in 30s')
  if (tick === patience * 60 && clientJob) {
    clientJob.discount = Math.round((order(clientJob).fare - (clientJob.premium ?? 0)) / 1000) * 100
    warn(name + ' asked for ' + money(clientJob.discount) + ' off')
  }
  if (tick === (closing - 30) * 60) {
    if (name && book.warned) warn(name + ' may cancel in 30s')
    else if (book.nightRisk && essential(day)) warn('30s to closing · Night duty ahead')
  }
  if (tick !== closing * 60) return
  const cancelled = clientJob && book.warned && closeBooking(day, clientJob, now, 'cancelled')
  day.shift!.late = book.nightRisk && !!essential(day)
  warn((cancelled ? name + ' cancelled' : 'Orders closed') +
    (day.shift!.late ? ' · Night duty ahead' : ' · Finish at your pace'))
}

export function pauseOrder(book: OrderBook) {
  book.camera.open = false
  book.camera.quality = book.camera.steady = 0
  if (book.mill) book.mill.operating = false
}

export function stepOrder(f: WorkingFlight, input: Controls, dt: number) {
  const day = f.day
  const book = day.shift!.orders
  const mill = book.mill
  if (mill && !mill.operating) parkCrane(mill, dt)
  if (book.alert && f.time >= book.alert.until) delete book.alert
  if (book.camera.shutter !== undefined && f.time - book.camera.shutter > .65) {
    book.camera.open = false
    delete book.camera.shutter
  }
  if (mill?.stage === 'done' && mill.operating) operate(f, mill, input, dt)
  if (activeCall(day)) return pauseOrder(book)
  if (!book.active) return
  if (book.active === 'rack' && millClosed(f)) {
    // Older saves can have a practice rack booked after sunset.
    if (book.practice) retireOrder(day)
    else pauseOrder(book)
    return
  }
  if (book.started && !book.practice) advance(day, book, f.time)
  if (inCharge(f)) return pauseOrder(book)
  if (book.active === 'rack' && mill) {
    operate(f, mill, input, dt)
    if (mill.operating) book.started = true
    if (mill.stage === 'done') {
      if (book.practice) {
        if (day.shift?.favor === 'rack') {
          day.shift.favors = { ...day.shift.favors, sample: true }
          delete day.shift.favor
          notify(day, f.time, 'Leon · That’s the width. I’ll put a price on the lumber tonight.')
        }
        delete book.active
        resumeJob(day)
      } else finishOrder(day, book, f.time)
    }
    return
  }
  const camera = book.camera
  if (camera.shutter !== undefined) {
    if (f.time - camera.shutter < .75) return
    delete camera.shutter
  }
  if (input.chart) camera.open = false
  else if (input.camera && !f.grounded && f.pilot.mode === 'seated') camera.open = !camera.open
  if (camera.open) {
    const block = cameraReady(f)
    if (block) {
      camera.open = false
      notify(day, f.time, block)
    }
  }
  aimLens(f, camera, input, dt)
  const id = cameraTarget(book)
  const print = expose(f, camera, id, dt)
  if (!print) return
  if (id === 'approach') {
    book.approach = print
    day.shift!.favors = { ...day.shift!.favors, map: 'proof' }
    delete book.active
    focusJob(day, -1)
    notify(day, f.time, 'The approach is in frame. Take the print to the counter at Pike Hardware.')
    return
  }
  if (book.practice) {
    book.proof = print
    const earlier = book.prints.findIndex(p => p.id === id)
    if (earlier >= 0 && print.score > book.prints[earlier].score) book.prints[earlier] = print
    delete book.active
    resumeJob(day)
    notify(day, f.time, 'Practice print · ' + subjects[id].name + ' · ' + print.score + ' / 100')
    return
  }
  book.prints.push(print)
  if (book.prints.length >= 2) finishOrder(day, book, f.time)
  else missionUpdate(day, -1, f.time, subjects[id].name + ' · 1 of 2 · ' +
    (day.slot ? print.score + ' / 100' : 'Next · ' + subjects[cameraTarget(book)].name))
}

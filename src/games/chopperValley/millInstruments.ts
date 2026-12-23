import { money } from './daybook.ts'
import { availableSeconds, orderClock, rackPay, straightStackBonus } from './extraWork.ts'
import type { Flight } from './flight.ts'
import { rackScore, type Mill } from './lumber.ts'
import { signalling } from './millStation.ts'
import { millLayout, type View } from './view.ts'

// Leave the hook, the work and the spotter in plain view. The order
// clock belongs to the shift. In practice even that strip stays clear.
export function millInstruments(c: CanvasRenderingContext2D, v: View, f: Flight, m: Mill, pad: boolean) {
  const book = f.day?.shift?.orders
  const { w, h } = v
  const { scale } = millLayout(w, h)
  const paid = book && !book.practice
  const done = m.stage === 'done'
  c.clearRect(0, 0, w, h)
  c.save()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  function caption(value: string, y: number, size: number, color = '#fff8de') {
    c.font = '700 ' + Math.max(12, size * scale) + 'px "Archivo",system-ui,sans-serif'
    const width = Math.min(w - 20, c.measureText(value).width + 24 * scale)
    const height = (size + 14) * scale
    c.fillStyle = '#0b2221db'
    c.beginPath()
    c.roundRect((w - width) / 2, y - height / 2, width, height, 5 * scale)
    c.fill()
    c.fillStyle = color
    c.fillText(value, w / 2, y, width - 18 * scale)
  }
  if (paid && !done) {
    const row = w < 500 ? 51 : h <= 560 ? 22 : 34
    caption(orderClock(book), row, 15, availableSeconds(book) <= 30 ? '#ffd16f' : '#fff8de')
  }
  const bottom = h - 27 * scale
  if (book?.alert) caption(book.alert.message, bottom, 16, '#ffd16f')
  else if (done) {
    const price = rackPay(rackScore(m))
    const extra = paid && rackScore(m) >= 90 ? '   ·   Includes ' + money(straightStackBonus) + ' bonus' : ''
    caption('Rack ready' + (paid ? '   +' + money(price) + extra : ''), bottom, 16)
  } else if (m.signal) {
    const leon = f.staff.some(a => signalling(a.trip))
    c.globalAlpha = Math.min(1, Math.max(0, (m.until - m.elapsed) * 3))
    caption(leon ? 'Leon   “' + m.signal + '”' : m.signal, bottom, 16)
  } else if (!m.placed && !m.seats && m.stage === 'empty' && m.elapsed < 5) {
    c.globalAlpha = Math.min(1, 5 - m.elapsed)
    caption(pad ? 'Left stick  Move     X / □  Lift or lower · Hold to adjust     B / ○  Leave'
      : 'WASD  Move     E  Lift or lower · Hold to adjust     Q  Leave', bottom, 15)
  }
  c.restore()
}

import { Check, Store } from 'lucide-react'
import { nextMarketDay, projectOptions, projects, type Project, type Shore } from './community'
import { money, type Day } from './daybook'
import { seasonOutlook } from './outlook'
import { extras, operatingReserve, seasonLength, statement, type Settlement } from './season'

function forecast(day: Day, draft: Settlement) {
  const view = seasonOutlook(day, draft)
  if (!view) return
  return { label: view.short ? money(view.short) + ' short' : 'day ' + (view.payoff ?? seasonLength), short: !!view.short }
}

// Keep the signed amounts in view while comparing Bo’s work with the
// businesses further down the page. The narrow report has inline quotes.
export function OrderPreview({ day, choice }: { day: Day; choice: Settlement }) {
  if (!projectOptions(day).length) return null
  const { receipt, cash } = statement(day, choice)
  const { extra, project, payment } = receipt
  const order = project ? projects[project] : extra && extras[extra]
  const prediction = forecast(day, choice)
  return <div className="bw-preview">
    <h3>Tonight’s plan</h3>
    <dl>
      <dt>After bills and tab</dt><dd>{money(cash, true)}</dd>
      {!!payment && <><dt>Extra payment</dt><dd>−{money(payment, true)}</dd></>}
      <dt>{order ? order.name : 'No order'}</dt><dd>{order ? '−' + money(order.price, true) : '—'}</dd>
    </dl>
    <div><b>Morning cash</b><strong>{money(receipt.cash, true)}</strong></div>
    <small>{receipt.tab || receipt.invoices ? 'Orders can wait until the tab and bills are clear.' :
      receipt.cash < operatingReserve ? 'Below the ' + money(operatingReserve) + ' flying reserve.' :
      money(receipt.cash - operatingReserve, true) + ' above the flying reserve.'}</small>
    {prediction && <div data-risk={prediction.short}>Payoff estimate <b>{prediction.label}</b></div>}
  </div>
}

export function CommunityOrders({ day, choice, change }: {
  day: Day; choice: Settlement; change: (draft: Settlement) => void
}) {
  const list = projectOptions(day)
  if (!list.length) return null
  const keep = { ...choice, extra: undefined, project: undefined, shore: undefined }
  const { canFund, receipt } = statement(day, choice)
  const { cash } = statement(day, keep).receipt
  const date = day.morning.number
  const before = forecast(day, keep)
  const shore = choice.shore ?? 'Lake shore'
  const order = (id: Project, dock?: Shore) => change(receipt.project === id ? keep : { ...keep, project: id, shore: dock })
  return <div className="bw-orders">
    <h3><Store size={20} /> Orders around town</h3>
    <p>Choose one order here or at Bo’s. Keep {money(operatingReserve)} for flying. Orders are paid when you turn in.</p>
    {list.map(id => {
      const item = projects[id], selected = id === receipt.project, possible = canFund(id)
      const route = id === 'trip' || id === 'month'
      const after = possible && forecast(day, { ...keep, project: id })
      const reason = receipt.tab || receipt.invoices ? 'Clear outstanding bills and the tab first.' :
        date === seasonLength && receipt.owing ? 'Pay off the helicopter first tonight.' :
        !possible ? 'Save another ' + money(operatingReserve + item.price - cash, true) + ' to keep your reserve.' : ''
      return <article key={id} data-selected={selected}>
        <h4>{item.partner} · {item.name}</h4>
        <p>“{item.offer}”</p>
        <p>{item.effect}</p>
        {route ? <small>Miho and Ken · Both flights on the same day. {id === 'month' && 'No passenger fares. '}
          Dispatch books the first free workday from day {nextMarketDay(day)}.</small> :
          <small>{id === 'lodge' ? 'Crew finishes' : id === 'shelter' ? 'The crew delivers' : 'The van delivers'} by day {date + 3}.
            {(id === 'oven' || id === 'maps') && ' Make the delivery yourself for an earlier start.'}</small>}
        {id === 'month' && <div className="summer-presets" data-menu-grid="rows">
          {(['Lake shore', 'South cove'] as const).map(p => <button key={p} data-slot="button" disabled={!possible}
            aria-pressed={shore === p} onClick={() => change({ ...choice, shore: p })}>{p} ↔ Town green</button>)}
        </div>}
        <button data-slot="button" className="summer-choice" data-menu-id={'project-' + id} disabled={!possible}
          aria-pressed={selected} onClick={() => order(id, id === 'month' ? shore : undefined)}>
          {selected ? <><Check size={16} /> Cancel</> : 'Order'} {id === 'month' ? shore : item.name} · {money(item.price)}
        </button>
        {reason ? <small>{reason}</small> : <div className="bw-trade">
          <span>Cash tomorrow <b>{money(cash, true)} → {money(cash - item.price, true)}</b></span>
          {before && after && <span data-risk={after.short}>Kit’s payoff estimate <b>{before.label}{before.label !== after.label ? ' → ' + after.label : ' · unchanged'}</b></span>}
        </div>}
      </article>
    })}
    {receipt.project && <dl><dt>{projects[receipt.project].name}</dt><dd>−{money(projects[receipt.project].price)}</dd></dl>}
  </div>
}

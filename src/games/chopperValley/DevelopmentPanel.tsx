import { ArrowLeft, ArrowUpRight } from 'lucide-react'
import { DialogPad } from './DialogPad'

type Overrides = { wind: number; passengers: number; follow: boolean; steep: boolean }

export function DevelopmentPanel({ close, flight }: {
  close: () => void
  flight?: {
    settings: Overrides
    change: (values: Partial<Overrides>) => void
    driving: boolean
    freeFlight: boolean
  }
}) {
  const settings = flight?.settings
  return (
    <section className="menu-surface valley-development" data-controller-scroll>
      <div className="valley-menu-heading">
        <h2>Developer panel</h2>
        <button data-slot="back" onClick={close} aria-keyshortcuts="` Escape"><ArrowLeft size={16} /> Close</button>
      </div>
      {flight && settings && (
        <div className="valley-menu-list">
          <button data-slot="option" data-initial-focus onClick={() => flight.change({ follow: !settings.follow })}>
            View <span>{settings.follow ? 'Follow' : 'Fixed'}</span>
          </button>
          {!flight.driving && <button data-slot="option" onClick={() => flight.change({ steep: !settings.steep })}>
            Tilt preset <span>{settings.steep ? '45°' : '35°'}</span>
          </button>}
          <button data-slot="option" onClick={() => flight.change({ wind: settings.wind ? 0 : 4 })}>
            Base wind <span>{settings.wind ? 'West · 4 m/s' : 'Calm'}</span>
          </button>
          {flight.freeFlight && <button data-slot="option" onClick={() => flight.change({ passengers: settings.passengers ? 0 : 3 })}>
            Ballast <span>{settings.passengers ? 'Heavy' : 'None'}</span>
          </button>}
        </div>
      )}
      <div className="valley-menu-list">
        <a data-menu-link href="/chopper-valley/blackwood?night=full">Blackwood at night <ArrowUpRight /></a>
        <a data-menu-link href="/chopper-valley/training?chart">Training sites <ArrowUpRight /></a>
        <a data-menu-link href="/chopper-valley/story">Story editor <ArrowUpRight /></a>
        <a data-menu-link href="/dev/chopper-valley/teleplay/">Season one teleplay <ArrowUpRight /></a>
        <a data-menu-link href="/dev/chopper-valley/">Building inventory <ArrowUpRight /></a>
      </div>
      <DialogPad scroll />
    </section>
  )
}

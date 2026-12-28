import { ArrowLeft, ArrowUpRight, Check, CircleAlert, Cloud, CloudCheck, LoaderCircle, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { SITE_NAME } from '../branding/names'
import { KeyboardDialog } from '../games/hardVacuum/KeyboardDialog'

export type Notice = { title: string; detail: string; tone?: 'success' | 'error' | 'warning' }
export type Confirmation = { label: string; description: string; action: () => Promise<void> }

export function AccountLogo() {
  return <img className="account-logo" src={`${import.meta.env.BASE_URL}bring-a-controller.svg`} width="537" height="112" alt={SITE_NAME} />
}

export function AccountPanel({ children, title, identity, focusKey, back, close, locked, decision, confirmation, cancel }: {
  children: ReactNode; title: string; identity?: string; focusKey: string
  back?: { label: string; action: () => void }; close: () => void; locked: boolean
  decision: boolean; confirmation?: Confirmation; cancel: () => void
}) {
  // Keep game-specific window shortcuts out of both dialogs, including any
  // keys that KeyboardDialog leaves to the browser.
  return <div onKeyDown={event => event.stopPropagation()}>
    <KeyboardDialog label="Player account" focusKey={focusKey} globalMenu onClose={back?.action ?? close} className="account-overlay">
      <section className="account-panel" inert={!!confirmation}>
        <header className="account-top">
          {back && <button className="account-icon-button" aria-label={back.label} title={back.label} data-initial-focus onClick={back.action}><ArrowLeft /></button>}
          <AccountLogo />
          <button className="account-icon-button" aria-label="Close account" title="Close account" data-initial-focus={!back && !decision || undefined} disabled={locked} onClick={close}><X /></button>
        </header>
        <div className="account-body" data-controller-scroll key={focusKey}>
          <div className="account-heading">
            <h2>{title}</h2>
            {identity && <span className="account-identity">{identity}</span>}
          </div>
          {children}
        </div>
      </section>
    </KeyboardDialog>
    {confirmation && <KeyboardDialog label={confirmation.label} focusKey="account-confirm" confirmation globalMenu onClose={cancel} className="account-overlay account-confirmation">
      <section className="account-panel" data-controller-scroll>
        <h2>{confirmation.label}</h2>
        <p>{confirmation.description}</p>
        <div className="account-actions">
          <button data-initial-focus onClick={cancel}>Cancel</button>
          <button className="account-primary" onClick={() => { cancel(); void confirmation.action() }}>{confirmation.label}</button>
        </div>
      </section>
    </KeyboardDialog>}
  </div>
}

export function AccountSetup({ signedIn }: { signedIn: boolean }) {
  return <ol className="account-steps" aria-label="Cloud save setup">
    <li aria-current={!signedIn ? 'step' : undefined}><span>{signedIn ? <Check size={15} strokeWidth={3} /> : 1}</span>Sign in</li>
    <li aria-current={signedIn ? 'step' : undefined}><span>2</span>Connect saves</li>
  </ol>
}

export function AccountStatus({ notice, busy, compact }: { notice: Notice; busy: boolean; compact: boolean }) {
  const tone = busy ? 'busy' : notice.tone ?? 'info'
  const Icon = busy ? LoaderCircle : tone === 'success' ? CloudCheck : tone === 'info' ? Cloud : CircleAlert
  return <div className={`account-status is-${tone}${compact ? ' is-compact' : ''}`} role="status" aria-live="polite" aria-atomic="true">
    <Icon className="account-status-icon" aria-hidden="true" />
    <div>
      <strong>{notice.title}</strong>
      {notice.detail && <p>{notice.detail}</p>}
    </div>
  </div>
}

export function AccountPolicies() {
  return <footer className="account-policies">
    <a data-menu-link href={`${import.meta.env.BASE_URL}privacy.html`} target="_blank" rel="noopener noreferrer">Data and privacy <ArrowUpRight /></a>
    <a data-menu-link href={`${import.meta.env.BASE_URL}terms.html`} target="_blank" rel="noopener noreferrer">Terms of service <ArrowUpRight /></a>
  </footer>
}

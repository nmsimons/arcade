import { ArrowUpRight, ChevronRight, Download, FolderOpen, History, Undo2, Upload, UserRound } from 'lucide-react'
import type { CloudEntry, CloudFolder } from './cloudStore'
import type { Provider } from './auth'
import { gameStorage, SAVE_SLOTS } from './profileStorage'

function availableSaves(owner: string) {
  try {
    const guest = gameStorage('')
    const hasGuest = SAVE_SLOTS.some(key => guest.getItem(key) !== null)
    const hasRecovery = !!gameStorage(owner).getItem('arcade.cloud.recovery.v1')
    return { hasGuest, hasRecovery }
  } catch { return undefined }
}

export function SaveOptions({ busy, cloudEnabled, owner, importGuest, download, upload, recover, history }: {
  busy: boolean; cloudEnabled: boolean; owner: string
  importGuest: () => void; download: () => void; upload: () => void; recover: () => void; history: () => void
}) {
  const available = availableSaves(owner)
  if (!available) return <p className="account-note" role="alert">Browser storage is unavailable. Allow site data to manage your saves on this device.</p>
  const { hasGuest, hasRecovery } = available
  return <>
    <section className="account-option">
      <h3>Guest progress</h3>
      <p>{hasGuest ? 'Replace your account’s progress with the games you played as a guest in this browser.' : 'No guest progress in this browser.'}</p>
      {hasGuest && <button disabled={busy} onClick={importGuest}><UserRound /> Import guest progress</button>}
    </section>
    <section className="account-option">
      <h3>Backups</h3>
      <p>Keep a copy of your saves on this device or restore a backup file.</p>
      <div className="account-actions">
        <button disabled={busy} onClick={download}><Download /> Download backup</button>
        <button disabled={busy} onClick={upload}><Upload /> Import backup</button>
      </div>
    </section>
    <section className="account-option">
      <h3>Recovery</h3>
      <p>{hasRecovery ? 'Your recovery copy holds the saves from before your last import or restore.' : 'A recovery copy is kept here when you replace local saves.'}</p>
      <div className="account-actions">
        {hasRecovery && <button disabled={busy} onClick={recover}><Undo2 /> Restore local recovery copy</button>}
        {cloudEnabled && <button onClick={history}><History /> Cloud history</button>}
      </div>
    </section>
  </>
}

export function CloudHistory({ entries, current, busy, restore }: {
  entries: CloudEntry[]; current?: string; busy: boolean; restore: (entry: CloudEntry) => void
}) {
  const sorted = [...entries].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30)
  return <div className="account-history">
    <p>{!sorted.length ? 'Your first version will appear here when you sync game progress.'
      : sorted.length === 1 && current ? 'Earlier versions will appear here as you play.'
      : 'Choose a version to restore. We’ll back up your current progress first.'}</p>
    {sorted.map(entry => {
      const date = new Date(entry.at)
      const time = <time dateTime={entry.at}>
        <strong>{date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</strong>
        <span>{date.toLocaleTimeString()}</span>
      </time>
      if (entry.id === current) return <div key={entry.id} className="account-current" aria-current="true">{time} Current</div>
      return <button key={entry.id} data-menu-id={entry.id} disabled={busy} onClick={() => restore(entry)}>
        {time}<span>Restore</span><ChevronRight />
      </button>
    })}
  </div>
}

export function FolderLink({ href, drive }: { href: string; drive: string }) {
  return <a className="account-folder-link" data-menu-link href={href} target="_blank" rel="noopener noreferrer">
    <FolderOpen /> Open {drive} folder <ArrowUpRight />
  </a>
}

export function CloudSessionNotice({ drive }: { drive: string }) {
  return <>Each successful sync renews this browser’s connection for 90 days. We store an encrypted access grant in Azure. Saves go directly to {drive}.</>
}

export function AccountSettings({ drive, provider, folder, connected, renewable, upgrade, busy, disconnect, signOut }: {
  drive: string; provider: Provider; folder?: CloudFolder; connected: boolean; busy: boolean
  renewable: boolean; upgrade?: () => void
  disconnect: () => void; signOut: () => void
}) {
  const permissions = provider === 'google' ? 'https://myaccount.google.com/connections' : 'https://account.live.com/consent/Manage'
  return <>
    <section className="account-option">
      <h3>{drive}</h3>
      {folder ? <p>Your {drive} folder is <strong>{folder.name}</strong>.</p> : <p>{connected ? 'Waiting for your save folder.' : `Connect ${drive} and sync to find your app folder.`}</p>}
      {folder?.webUrl && <FolderLink href={folder.webUrl} drive={drive} />}
      {connected && renewable && <p>This browser stays connected for 90 days after each successful sync. Disconnect or sign out to end the session.</p>}
      {connected && upgrade && <>
        <p><CloudSessionNotice drive={drive} /></p>
        <button disabled={busy} onClick={upgrade}>Keep me connected</button>
      </>}
      <p>Bring a Controller requests access only to {provider === 'google' ? 'files you create or select through the app' : 'its OneDrive app folder'}.</p>
      <a data-menu-link href={permissions} target="_blank" rel="noopener noreferrer">Review provider permissions <ArrowUpRight /></a>
      {connected && <div className="account-actions">
        <button disabled={busy} onClick={disconnect}>Disconnect cloud</button>
      </div>}
    </section>
    <section className="account-option">
      <h3>Your account</h3>
      <p>Signing out returns you to guest play. Your account’s saves stay on this device.</p>
      <button disabled={busy} onClick={signOut}>Sign out</button>
    </section>
  </>
}

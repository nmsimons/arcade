import type { Identity, Login, Provider } from './auth'
import { CloudAccessError, CloudConnectionError } from './errors.ts'

export const cloudSessions = import.meta.env?.VITE_CLOUD_SESSIONS === 'true'
const pendingKey = 'arcade.cloud.disconnect.v1'
const correlation = /^[\w-]{43}$/
const expired = () => new CloudAccessError('Reconnect to renew access to your saves.')
const unavailable = () => new CloudConnectionError('The cloud connection service is temporarily unavailable.')
const wrongAccount = () => new CloudAccessError('The account changed. Sign out before connecting a different account.')

async function request(provider: Provider, action: 'start' | 'token' | 'synced' | 'disconnect', body: object, signal?: AbortSignal) {
  const deadline = AbortSignal.timeout(25000)
  const response = await fetch('/api/cloud/' + provider + '/' + action, {
    method: 'POST', mode: 'same-origin', credentials: 'same-origin', redirect: 'error', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-BAC-Cloud': '1' }, body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, deadline]) : deadline, keepalive: action === 'disconnect' || action === 'synced',
  }).catch(() => { signal?.throwIfAborted(); throw unavailable() })
  if (response.status === 401) throw expired()
  if (response.status === 409) throw wrongAccount()
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw unavailable()
  return response.json().catch(() => { throw unavailable() })
}

// A failed sign-out still clears local access immediately. Keep only a public
// connection reference for cleanup. It cannot authenticate a request, and a
// delayed cleanup cannot revoke a subsequent connection in the same browser.
async function forget(provider: Provider, connection: string) {
  const pending = JSON.stringify({ provider, connection })
  try { localStorage.setItem(pendingKey, pending) } catch { /* Still try the server. */ }
  try { await request(provider, 'disconnect', { connection }) }
  catch (error) {
    if (!(error instanceof CloudAccessError)) throw new Error('Sync has stopped here. We’ll retry removing the cloud session when you’re online. You can also revoke access with your provider.')
  }
  try { if (localStorage.getItem(pendingKey) === pending) localStorage.removeItem(pendingKey) } catch { /* Nothing else to clear. */ }
}
export function retryDisconnect() {
  if (!cloudSessions) return
  try {
    const pending = JSON.parse(localStorage.getItem(pendingKey) ?? 'null')
    if (pending && ['google', 'microsoft'].includes(pending.provider) && correlation.test(pending.connection)) {
      void forget(pending.provider, pending.connection).catch(() => {})
    }
  } catch { /* Storage may be blocked. */ }
}

// WebKit can leave an aborted fetch pending until the first response arrives.
// Let the player close the popup and continue even during a cold start.
async function cancellable<T>(task: Promise<T>, signal: AbortSignal) {
  let cancel: () => void
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason)
    if (signal.aborted) cancel()
    else signal.addEventListener('abort', cancel, { once: true })
  })
  try { return await Promise.race([task, cancelled]) }
  finally { signal.removeEventListener('abort', cancel!) }
}

async function authorizeCloud(identity: Identity, signal: AbortSignal) {
  if (!window.BroadcastChannel) throw new Error('Use a browser with support for connected tabs to enable cloud saves.')
  // Open synchronously inside the click. A cold function may take long enough
  // for popup activation to expire. The provider never needs an opener.
  const popup = window.open('/cloud-connection.html', '_blank', 'popup,width=540,height=700')
  if (!popup) throw new Error('Allow popups from this site and try connecting again.')
  popup.opener = null
  try {
    const { url, state } = await cancellable(request(identity.provider, 'start', { id: identity.id }, signal), signal)
    signal.throwIfAborted()
    const target = new URL(url)
    const origin = identity.provider === 'google' ? 'https://accounts.google.com' : 'https://login.microsoftonline.com'
    if (target.origin !== origin || !correlation.test(state) || target.searchParams.get('state') !== state) throw unavailable()
    const channel = new BroadcastChannel('bac-cloud-' + state)
    try {
      await cancellable(new Promise<void>((resolve, reject) => {
        channel.onmessage = ({ data }) => {
          if (data === 'connected') resolve()
          else if (data === 'wrong_account') reject(wrongAccount())
          else if (data === 'unavailable') reject(unavailable())
          else reject(new Error('Cloud access wasn’t approved. You can keep playing on this device.'))
        }
        popup.location.replace(target.href)
      }), signal)
      return state as string
    } finally { channel.close() }
  } finally { popup.close() }
}

/** Keep sign-in and storage consent separate. Existing browser-only grants
 * keep working until the player explicitly connects through the service. */
export function withCloudSession(local: Login, saved?: string): Login {
  if (!cloudSessions) return local
  const { identity } = local
  let connection = saved && correlation.test(saved) ? saved : undefined
  let cached: { access: string; expires: number; serverExpiry: number } | undefined
  let loading: Promise<string> | undefined
  let popup: AbortController | undefined
  let reports = new AbortController()
  let live = true

  function cancelReports() {
    reports.abort()
    reports = new AbortController()
  }
  function reset(next?: string) {
    cancelReports()
    connection = next && correlation.test(next) ? next : undefined
    cached = undefined; loading = undefined
    popup?.abort()
    return local.disconnect()
  }
  async function disconnect() {
    const previous = connection
    await reset()
    if (previous) await forget(identity.provider, previous)
  }
  return {
    identity,
    get connection() { return connection },
    cancelAuthorization() { popup?.abort() },
    // A different tab already changed the shared cookie and ended the old
    // grant. Drop our cached access without disconnecting the new session.
    replaceConnection(next) { void reset(next) },
    async authorize() {
      if (!live || popup) throw expired()
      cancelReports()
      popup = new AbortController()
      try {
        const next = await authorizeCloud(identity, AbortSignal.any([popup.signal, AbortSignal.timeout(300000)]))
        if (!live || popup.signal.aborted) throw expired()
        connection = next; cached = undefined; loading = undefined
        await local.disconnect()
      } finally { popup = undefined }
    },
    async token(rejected) {
      if (!live) throw expired()
      if (!connection) return local.token()
      const rejectedExpiry = cached && rejected === cached.access ? cached.serverExpiry : undefined
      if (rejectedExpiry) cached = undefined
      if (cached && cached.expires > Date.now() + 60000) return cached.access
      const expected = connection
      // Each storage operation can make many concurrent requests. They all
      // share one renewal. Short-lived access stays only in this page's memory.
      loading ??= request(identity.provider, 'token', { id: identity.id, connection, rejectedExpiry }).then(grant => {
        if (!live || expected !== connection) throw expired()
        if (grant?.id !== identity.id || grant.provider !== identity.provider) throw wrongAccount()
        if (typeof grant.access !== 'string' || !grant.access || grant.access.length > 16000 ||
            !Number.isSafeInteger(grant.expires) || !Number.isFinite(grant.remainingMs) ||
            grant.remainingMs <= 0 || grant.remainingMs > 86400000) throw unavailable()
        // Use the server's remaining lifetime even when the device clock is off.
        cached = { access: grant.access, expires: Date.now() + grant.remainingMs, serverExpiry: grant.expires }
        return cached.access
      }).finally(() => { if (expected === connection) loading = undefined })
      return loading
    },
    recordSync() {
      if (!live || !connection || popup) return
      // A slow service must not delay play or turn a completed drive sync into
      // a failed save. The next success reports again, even with cached access.
      const { signal } = reports
      void request(identity.provider, 'synced', { id: identity.id, connection }, signal).catch(error => {
        if (!signal.aborted && error instanceof CloudAccessError) cached = undefined
      })
    },
    disconnect,
    async signOut() {
      live = false
      try { await disconnect() } finally { await local.signOut() }
    },
  }
}

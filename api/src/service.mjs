import { GrantError, WrongAccount } from './oauth.mjs'
import { sessionSeconds } from './sessions.mjs'

const origins = new Set(['https://bringacontroller.com', 'https://arcade.dreamlarge.com'])
const headers = {
  'Cache-Control': 'no-store, private',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
}
const flowName = '__Host-bac-connect', sessionName = '__Host-bac-session'
const cookie = (name, value = '', maxAge = 0) => ({
  name, value, maxAge, path: '/', secure: true, httpOnly: true, sameSite: 'Lax',
})
function readCookie(request, name) {
  const parts = (request.headers.get('cookie') ?? '').split(';').map(v => v.trim()).filter(v => v.startsWith(name + '='))
  return parts.length === 1 ? parts[0].slice(name.length + 1) : ''
}
const json = (status, jsonBody, cookies = []) => ({ status, headers, jsonBody, cookies })
const failure = (status, error) => json(status, { error })
const invalid = () => failure(400, 'invalid_request')
const inactive = () => failure(401, 'reconnect')
export const unavailable = () => failure(503, 'temporarily_unavailable')
const handlePattern = /^[\w-]{43}$/

async function parameters(request, action) {
  if (!request.body || Number(request.headers.get('content-length')) > 2048) return
  const reader = request.body.getReader()
  let size = 0
  const chunks = []
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 2048) { await reader.cancel(); return }
    chunks.push(value)
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    const keys = action === 'start' ? ['id'] : action === 'disconnect' ? ['connection'] : ['id', 'connection']
    if (action === 'token' && body.rejectedExpiry !== undefined) {
      if (!Number.isSafeInteger(body.rejectedExpiry) || body.rejectedExpiry <= 0) return
      keys.push('rejectedExpiry')
    }
    if (Object.keys(body).length !== keys.length) return
    if (keys.includes('id') && (typeof body.id !== 'string' || !/^[\w.-]{1,1024}$/.test(body.id))) return
    if (keys.includes('connection') && (typeof body.connection !== 'string' || !handlePattern.test(body.connection))) return
    return body
  } catch { /* Reject malformed input without echoing it. */ }
}

export function cloudService({ clients, sessions, encryption }) {
  async function callback(request, provider, client) {
    const query = new URL(request.url).searchParams
    const state = query.get('state')
    if (!handlePattern.test(state ?? '') || query.getAll('state').length !== 1) return invalid()
    const flow = await encryption.open('oauth', readCookie(request, flowName)).catch(() => undefined)
    if (!flow || flow.state !== state || flow.provider !== provider || !origins.has(flow.origin) || flow.until <= Date.now()) return invalid()
    // Return only a status and the random correlation ID. Neither the code nor
    // any credential is placed in the page URL or sent through postMessage.
    const finish = (result, cookies = []) => ({
      status: 303, headers: { ...headers, Location: flow.origin + '/cloud-connection.html#' + state + '/' + result },
      cookies: [cookie(flowName), ...cookies],
    })
    const code = query.get('code')
    if (query.has('error') || !code || code.length > 8192 || query.getAll('code').length !== 1) return finish('cancelled')
    try {
      const session = await client.exchange(flow, code)
      const previous = readCookie(request, sessionName)
      const handle = await sessions.create({ ...session, connection: state }, handlePattern.test(previous) ? previous : undefined)
      return finish('connected', [cookie(sessionName, handle, sessionSeconds)])
    } catch (error) {
      return finish(error instanceof WrongAccount ? 'wrong_account' : error instanceof GrantError ? 'denied' : 'unavailable')
    }
  }

  return async function handle(request) {
    const { provider, action } = request.params
    if (provider !== 'google' && provider !== 'microsoft') return failure(404, 'unknown_provider')
    const client = clients[provider]
    if (!client) return unavailable()
    try {
      if (request.method === 'GET' && action === 'callback') return await callback(request, provider, client)
      if (request.method === 'GET' && action === 'status') return json(200, { provider, configured: true })
      if (request.method !== 'POST' || !['start', 'token', 'synced', 'disconnect'].includes(action)) return failure(405, 'method_not_allowed')
      // All browser calls are same-origin JSON fetches. No CORS. This also
      // excludes cross-site forms and untrusted Static Web Apps preview URLs.
      const origin = request.headers.get('origin')
      const site = request.headers.get('sec-fetch-site')
      if (!origins.has(origin) || (site && site !== 'same-origin') || request.headers.get('x-bac-cloud') !== '1' ||
          request.headers.get('content-type')?.split(';')[0] !== 'application/json') return failure(403, 'origin_denied')
      const body = await parameters(request, action)
      if (!body) return invalid()
      const { id, connection } = body
      if (action === 'start') {
        const { flow, url } = client.begin(origin, id)
        const sealed = await encryption.seal('oauth', { ...flow, until: Date.now() + 600000 })
        return json(200, { url, state: flow.state }, [cookie(flowName, sealed, 600)])
      }
      const handle = readCookie(request, sessionName)
      if (action === 'disconnect') {
        if (handlePattern.test(handle)) await sessions.disconnect(handle, origin, provider, connection)
        // Don't clear an in-progress connection in a different tab.
        return json(200, { disconnected: true }, [cookie(sessionName)])
      }
      if (!handlePattern.test(handle)) return inactive()
      if (action === 'synced') {
        await sessions.synced(handle, origin, provider, id, connection)
        return json(200, { synced: true }, [cookie(sessionName, handle, sessionSeconds)])
      }
      const session = await sessions.access(handle, origin, provider, id, connection, client.renew, body.rejectedExpiry)
      const { access, expires } = session
      return json(200, { provider, id: session.id, access, expires, remainingMs: expires - Date.now() })
    } catch (error) {
      if (error instanceof WrongAccount) return failure(409, 'wrong_account')
      if (error instanceof GrantError) return inactive()
      // Never log request URLs, raw provider failures, table paths or tokens.
      return unavailable()
    }
  }
}

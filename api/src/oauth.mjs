import { createHash, randomBytes } from 'node:crypto'
import { createRemoteJWKSet, jwtVerify } from 'jose'

const tenant = '9188040d-6c67-4c5b-b112-36a304b66dad'
const graph = 'https://graph.microsoft.com/'
const drive = 'https://www.googleapis.com/auth/drive.file'
const appFolder = 'Files.ReadWrite.AppFolder'
const microsoft = 'https://login.microsoftonline.com/consumers'

// Fixed endpoints from each issuer's OpenID discovery document. Neither the
// callback nor the caller supplies a token URL, issuer, scope or signing key.
const providers = {
  google: {
    authorize: 'https://accounts.google.com/o/oauth2/v2/auth',
    token: 'https://oauth2.googleapis.com/token',
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    jwks: 'https://www.googleapis.com/oauth2/v3/certs',
    scope: 'openid profile email ' + drive,
  },
  microsoft: {
    authorize: microsoft + '/oauth2/v2.0/authorize',
    token: microsoft + '/oauth2/v2.0/token',
    issuer: 'https://login.microsoftonline.com/' + tenant + '/v2.0',
    jwks: microsoft + '/discovery/v2.0/keys',
    scope: 'openid profile offline_access ' + graph + appFolder,
  },
}

export const randomId = () => randomBytes(32).toString('base64url')
export const hash = value => createHash('sha256').update(value).digest('base64url')
export class GrantError extends Error {}
export class WrongAccount extends Error {}
export class ServiceError extends Error {}

export function oauthClient(provider, clientId, clientSecret, {
  fetcher = fetch, keys = createRemoteJWKSet(new URL(providers[provider].jwks), { timeoutDuration: 6000 }),
} = {}) {
  const config = providers[provider]
  if (!clientId || !clientSecret) throw new ServiceError()
  const redirect = origin => origin + '/api/cloud/' + provider + '/callback'

  function begin(origin, id) {
    const flow = { provider, origin, id, clientId, state: randomId(), nonce: randomId(), verifier: randomId() }
    const url = new URL(config.authorize)
    url.search = new URLSearchParams({
      client_id: clientId, response_type: 'code', redirect_uri: redirect(origin), scope: config.scope,
      state: flow.state, nonce: flow.nonce, code_challenge: hash(flow.verifier), code_challenge_method: 'S256',
      ...(provider === 'google'
        ? { access_type: 'offline', include_granted_scopes: 'false', login_hint: id, prompt: 'consent' }
        : { response_mode: 'query', prompt: 'select_account' }),
    })
    return { url: url.href, flow }
  }

  async function request(grant) {
    const response = await fetcher(config.token, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: clientId, client_secret: clientSecret, ...grant,
        ...(provider === 'microsoft' && { client_info: '1', scope: config.scope }),
      }),
    })
    const result = await response.json()
    if (!response.ok) {
      if (['invalid_grant', 'interaction_required', 'consent_required', 'login_required'].includes(result.error)) throw new GrantError()
      throw new ServiceError()
    }
    if (typeof result.access_token !== 'string' || !result.access_token || result.access_token.length > 16000 ||
        result.token_type?.toLowerCase() !== 'bearer' || !Number.isFinite(result.expires_in) || result.expires_in <= 60) throw new ServiceError()
    // A refresh response may omit scope if the grant is unchanged.
    if (grant.code || result.scope !== undefined) {
      const granted = String(result.scope ?? '').toLowerCase().split(/\s+/)
      const storage = provider === 'google' ? drive : appFolder.toLowerCase()
      const scopes = provider === 'google' ? granted : granted.map(scope => scope.startsWith(graph) ? scope.slice(graph.length) : scope)
      const allowed = new Set(['openid', 'profile', 'email', 'offline_access', storage,
        'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/userinfo.profile'])
      if (!scopes.includes(storage) || scopes.some(scope => scope && !allowed.has(scope))) throw new GrantError()
    }
    return result
  }

  async function identity(result, nonce) {
    const { payload } = await jwtVerify(result.id_token, keys, {
      issuer: config.issuer, audience: clientId, algorithms: ['RS256'], clockTolerance: 30,
      requiredClaims: ['iat', 'exp', 'sub', ...(nonce ? ['nonce'] : [])],
    })
    if (!payload.sub || typeof payload.sub !== 'string' || (nonce && payload.nonce !== nonce) ||
        (payload.azp && payload.azp !== clientId) || (Array.isArray(payload.aud) && payload.aud.length > 1 && !payload.azp)) throw new GrantError()
    if (provider === 'google') return { subject: payload.sub, id: payload.sub }
    if (payload.tid !== tenant) throw new GrantError()
    // Match MSAL's homeAccountId. client_info comes solely from the direct
    // token exchange. Never identify a player by email or a display name.
    const info = result.client_info && JSON.parse(Buffer.from(result.client_info, 'base64url').toString('utf8'))
    const id = info?.uid && info?.utid ? info.uid + '.' + info.utid : payload.sub
    return { subject: payload.sub, id }
  }

  function credentials(result, previous) {
    const refresh = result.refresh_token ?? previous
    if (typeof refresh !== 'string' || !refresh || refresh.length > 16000) throw new GrantError()
    return { access: result.access_token, expires: Date.now() + Math.min(result.expires_in, 86400) * 1000, refresh }
  }

  async function exchange(flow, code) {
    if (flow.provider !== provider || flow.clientId !== clientId) throw new GrantError()
    const result = await request({ grant_type: 'authorization_code', code, code_verifier: flow.verifier, redirect_uri: redirect(flow.origin) })
    const { subject, id } = await identity(result, flow.nonce)
    if (id !== flow.id) throw new WrongAccount()
    return { provider, origin: flow.origin, id, clientId, subject, ...credentials(result) }
  }

  async function renew(session) {
    if (session.provider !== provider || session.clientId !== clientId) throw new GrantError()
    const result = await request({ grant_type: 'refresh_token', refresh_token: session.refresh })
    if (result.id_token && (await identity(result)).subject !== session.subject) throw new GrantError()
    return { ...session, ...credentials(result, session.refresh) }
  }

  return { begin, exchange, renew }
}

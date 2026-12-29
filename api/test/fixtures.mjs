import functions from '@azure/functions'
import { generateKeyPair, SignJWT } from 'jose'
import { randomId, oauthClient } from '../src/oauth.mjs'
import { sessionStore, vault } from '../src/sessions.mjs'
import { cloudService } from '../src/service.mjs'

export const origin = 'https://bringacontroller.com'
export const legacy = 'https://arcade.dreamlarge.com'
export const tenant = '9188040d-6c67-4c5b-b112-36a304b66dad'
export const drive = 'https://www.googleapis.com/auth/drive.file'
export const graph = 'https://graph.microsoft.com/Files.ReadWrite.AppFolder'
const { privateKey, publicKey } = await generateKeyPair('RS256')

export function memoryTable() {
  const rows = new Map()
  let version = 0
  const fail = statusCode => { throw Object.assign(new Error('table'), { statusCode }) }
  function get(key, match) {
    const row = rows.get(key)
    if (!row) fail(404)
    if (match !== '*' && match !== row.etag) fail(412)
    return { ...row }
  }
  function put(row) {
    const etag = String(++version)
    rows.set(row.rowKey, { ...row, etag })
    return { etag }
  }
  return {
    rows,
    async createEntity(row) {
      if (rows.has(row.rowKey)) fail(409)
      return put(row)
    },
    async getEntity(partition, key) { return get(key, '*') },
    async updateEntity(row, mode, { etag }) {
      if (mode !== 'Replace') fail(400)
      get(row.rowKey, etag)
      return put(row)
    },
    async deleteEntity(partition, key, { etag }) {
      get(key, etag)
      rows.delete(key)
    },
    listEntities({ queryOptions: { filter } }) {
      const until = filter.match(/expiresOn le '([^']+)'/)[1]
      return { async *byPage({ maxPageSize }) {
        yield Array.from(rows.values()).filter(row => row.expiresOn <= until).slice(0, maxPageSize)
      } }
    },
  }
}

export function request(provider, action, { method = 'POST', data, headers, cookie = '', query = '', raw } = {}) {
  return new functions.HttpRequest({
    method, url: origin + '/api/cloud/' + provider + '/' + action + query, params: { provider, action },
    headers: { origin, cookie, 'sec-fetch-site': 'same-origin', 'x-bac-cloud': '1', 'content-type': 'application/json', ...headers },
    body: method === 'GET' ? undefined : { string: raw ?? JSON.stringify(data ?? {}) },
  })
}

export function fixture(provider = 'google', now) {
  const microsoft = provider === 'microsoft'
  const id = microsoft ? 'user.' + tenant : 'user'
  const table = memoryTable(), encryption = vault(randomId())
  const sessions = sessionStore(table, encryption, now)
  const calls = []
  const override = { claims: {}, grant: {} }
  let nonce
  const fetcher = async (url, options) => {
    const form = Object.fromEntries(options.body)
    calls.push({ url, form, redirect: options.redirect })
    if (override.failure) return Response.json({ error: override.failure, error_description: 'private detail' }, { status: 400 })
    const claims = { sub: microsoft ? 'pairwise-subject' : id, aud: 'client', ...(microsoft ? { tid: tenant } : {}),
      iss: microsoft ? 'https://login.microsoftonline.com/' + tenant + '/v2.0' : 'https://accounts.google.com', nonce,
      ...override.claims }
    const jwt = await new SignJWT(claims).setProtectedHeader({ alg: 'RS256' }).setIssuedAt().setExpirationTime('5m').sign(privateKey)
    return Response.json({
      id_token: jwt, access_token: 'access-' + calls.length, expires_in: 3600, token_type: 'Bearer',
      refresh_token: 'refresh-' + calls.length, scope: 'openid profile ' + (microsoft ? graph : drive),
      ...(microsoft && { client_info: Buffer.from(JSON.stringify({ uid: 'user', utid: tenant })).toString('base64url') }),
      ...override.grant,
    })
  }
  const client = oauthClient(provider, 'client', 'secret', { fetcher, keys: publicKey })
  const handle = cloudService({ clients: { [provider]: client }, sessions, encryption })
  const call = (action, options) => handle(request(provider, action, options))
  const start = async (expected = id, from = origin) => {
    const result = await call('start', { data: { id: expected }, headers: { origin: from } })
    const { url, state } = result.jsonBody
    const auth = new URL(url)
    nonce = auth.searchParams.get('nonce')
    const cookie = result.cookies[0].name + '=' + result.cookies[0].value
    const callback = (params = 'code=one-use', options = {}) =>
      call('callback', { method: 'GET', cookie, query: '?state=' + state + '&' + params, ...options })
    return { result, auth, state, cookie, callback }
  }
  return { calls, id, table, encryption, sessions, override, start, call, client }
}

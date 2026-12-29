import test from 'node:test'
import assert from 'node:assert/strict'
import { hash, randomId } from '../src/oauth.mjs'
import { cloudService } from '../src/service.mjs'
import { sessionSeconds } from '../src/sessions.mjs'
import { drive, graph, fixture, legacy, origin, request } from './fixtures.mjs'

function checkCookie(cookie, name, maxAge) {
  const { value, ...options } = cookie
  assert.deepEqual(options, { name, maxAge, secure: true, httpOnly: true, sameSite: 'Lax', path: '/' })
  if (maxAge) assert.ok(value)
  else assert.equal(value, '')
  return name + '=' + value
}
function safe(result) {
  assert.match(result.headers['Cache-Control'], /no-store/)
  assert.equal(result.headers['Referrer-Policy'], 'no-referrer')
  assert.doesNotMatch(JSON.stringify(result), /refresh-\d|one-use|private detail|client_secret|code_verifier/)
}

for (const provider of ['google', 'microsoft']) {
  const google = provider === 'google'
  test(provider + ' binds offline consent, the cookie, the selected account and the storage grant', async () => {
    const { start, call, id, calls, table, encryption } = fixture(provider)
    const { state, auth, result, callback } = await start()
    const options = auth.searchParams
    assert.equal(auth.origin, google ? 'https://accounts.google.com' : 'https://login.microsoftonline.com')
    assert.equal(options.get('response_type'), 'code')
    assert.equal(options.get('client_id'), 'client')
    assert.equal(options.get('state'), state)
    assert.equal(options.get('redirect_uri'), origin + '/api/cloud/' + provider + '/callback')
    assert.equal(options.get('code_challenge_method'), 'S256')
    assert.equal(options.get('scope'), google ? 'openid profile email ' + drive : 'openid profile offline_access ' + graph)
    if (google) {
      assert.equal(options.get('access_type'), 'offline')
      assert.equal(options.get('include_granted_scopes'), 'false')
    }
    safe(result)
    checkCookie(result.cookies[0], '__Host-bac-connect', 600)
    const answer = await callback()
    assert.equal(answer.status, 303)
    assert.equal(answer.headers.Location, origin + '/cloud-connection.html#' + state + '/connected')
    safe(answer)
    checkCookie(answer.cookies[0], '__Host-bac-connect', 0)
    const cookie = checkCookie(answer.cookies[1], '__Host-bac-session', sessionSeconds)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].url, google ? 'https://oauth2.googleapis.com/token' : 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token')
    assert.equal(calls[0].form.redirect_uri, options.get('redirect_uri'))
    assert.equal(calls[0].form.client_secret, 'secret')
    assert.equal(calls[0].redirect, 'error')
    assert.equal(hash(calls[0].form.code_verifier), options.get('code_challenge'))
    if (!google) assert.equal(calls[0].form.client_info, '1')
    const [row] = table.rows.values()
    assert.doesNotMatch(JSON.stringify(row), /access-1|refresh-1|pairwise-subject/)
    assert.equal(row.rowKey, hash(answer.cookies[1].value))
    assert.equal((await encryption.open(row.rowKey, row.sealed)).id, id)
    const data = { id, connection: state }
    for (const input of [{ cookie: '' }, { cookie: cookie + '; ' + cookie }, { cookie: cookie.slice(0, -2) }]) {
      assert.equal((await call('token', { ...input, data })).status, 401)
    }
    for (const input of [{ data: { ...data, id: 'another' } }, { data: { ...data, connection: randomId() } }, { headers: { origin: legacy } }]) {
      const response = await call('token', { cookie, data, ...input })
      assert.equal(response.status, 409)
      safe(response)
    }
    const delayed = await call('disconnect', { cookie, data: { connection: randomId() } })
    assert.equal(delayed.status, 409)
    assert.deepEqual(delayed.cookies, [])
    const credentials = await call('token', { cookie, data })
    assert.equal(credentials.status, 200)
    const { expires, remainingMs } = credentials.jsonBody
    assert.deepEqual(credentials.jsonBody, { provider, id, access: 'access-1', expires, remainingMs })
    assert.ok(remainingMs > 3500000 && remainingMs <= 3600000)
    assert.ok(credentials.jsonBody.expires > Date.now())
    safe(credentials)
    assert.equal(calls.length, 1)
    const rejected = { ...data, rejectedExpiry: expires }
    // A delayed 401 in a second tab must reuse the first tab's renewal.
    for (let i = 0; i < 2; i++) {
      const fresh = await call('token', { cookie, data: rejected })
      assert.equal(fresh.jsonBody.access, 'access-2')
    }
    assert.equal(calls.length, 2)
    const bye = await call('disconnect', { cookie, data: { connection: state } })
    checkCookie(bye.cookies[0], '__Host-bac-session', 0)
    assert.equal(table.rows.size, 0)
    assert.equal((await call('token', { cookie, data })).status, 401)
  })

  test(provider + ' rolls the cookie and both stored deadlines only for a matching successful sync', async () => {
    let time = Date.now()
    const { start, call, calls, id, table, encryption } = fixture(provider, () => time)
    const { state, callback } = await start()
    const cookie = checkCookie((await callback()).cookies[1], '__Host-bac-session', 90 * 86400)
    const data = { id, connection: state }
    const row = () => [...table.rows.values()][0]
    const read = () => encryption.open(row().rowKey, row().sealed)
    const original = await read(), initial = row()
    const lifetime = 90 * 86400000
    assert.equal(original.until, time + lifetime)
    time += 60000
    assert.deepEqual((await call('token', { cookie, data })).cookies, [])
    for (const [status, options] of [
      [401, { cookie: '' }], [401, { cookie: cookie + '; ' + cookie }],
      [409, { data: { ...data, connection: randomId() } }], [409, { data: { ...data, id: 'other' } }],
      [409, { headers: { origin: legacy } }], [403, { headers: { 'x-bac-cloud': '' } }],
      [400, { data: { id } }], [400, { data: { connection: state } }],
      [400, { data: { ...data, until: time + lifetime } }], [400, { data: { ...data, rejectedExpiry: 42 } }],
    ]) {
      const denied = await call('synced', { cookie, data, ...options })
      assert.equal(denied.status, status)
      assert.deepEqual(denied.cookies, [])
    }
    assert.deepEqual(row(), initial)
    // An existing grant can keep rolling beyond its original expiry without
    // requesting extra provider credentials, even when the token is cached.
    time = original.until - 1
    for (let i = 0; i < 2; i++) {
      const result = await call('synced', { cookie, data })
      assert.equal(result.status, 200)
      safe(result)
      assert.deepEqual(result.jsonBody, { synced: true })
      assert.equal(checkCookie(result.cookies[0], '__Host-bac-session', 90 * 86400), cookie)
      assert.deepEqual(await read(), { ...original, until: time + lifetime })
      assert.equal(row().expiresOn, new Date(time + lifetime).toISOString())
      assert.equal(calls.length, 1)
      time += lifetime - 1
    }
    time++
    const expired = await call('synced', { cookie, data })
    assert.equal(expired.status, 401)
    assert.deepEqual(expired.cookies, [])
    assert.equal(table.rows.size, 0)
    assert.equal((await call('token', { cookie, data })).status, 401)
  })

  test(provider + ' rejects mismatched, tampered, expired or repeated state before using a code', async () => {
    const { start, call, calls, encryption } = fixture(provider)
    const { cookie, state, callback } = await start()
    const flow = await encryption.open('oauth', cookie.split('=')[1])
    const expired = '__Host-bac-connect=' + await encryption.seal('oauth', { ...flow, until: 1 })
    const mixed = '__Host-bac-connect=' + await encryption.seal('oauth', { ...flow, provider: 'other' })
    for (const invalid of ['', cookie + 'x', cookie + '; ' + cookie, expired, mixed]) {
      assert.equal((await callback(undefined, { cookie: invalid })).status, 400)
    }
    assert.equal((await callback('state=' + state + '&code=one-use')).status, 400)
    assert.equal((await call('callback', { method: 'GET', cookie, query: '?state=' + randomId() + '&code=one-use' })).status, 400)
    for (const args of ['error=access_denied', 'code=one-use&code=second', 'code=one-use&error=no', '']) {
      const result = await callback(args)
      assert.match(result.headers.Location, /\/cancelled$/)
      assert.equal(result.cookies.length, 1)
      safe(result)
    }
    assert.equal(calls.length, 0)
  })

  test(provider + ' refuses partial consent, invalid signatures, account switches and unexpected claims', async () => {
    for (const bad of [
      { claims: { nonce: 'foreign' } }, { claims: { aud: 'foreign' } }, { claims: { azp: 'another-app' } },
      { claims: { iss: 'https://invalid.example' } }, { grant: { refresh_token: undefined } },
      { grant: { scope: 'openid profile' } }, { grant: { id_token: 'invalid' } }, { account: 'different' },
      { grant: { scope: google ? drive + ' https://www.googleapis.com/auth/drive' : graph + ' Files.ReadWrite.All' } },
      ...(google ? [{ claims: { sub: 'another' } }] : [{ claims: { tid: 'organization' } }, { grant: { client_info: undefined } }]),
    ]) {
      const { start, override, table } = fixture(provider)
      Object.assign(override, bad)
      const result = await (await start(bad.account)).callback()
      assert.match(result.headers.Location, /\/(wrong_account|denied|unavailable)$/)
      assert.equal(result.cookies.length, 1)
      assert.equal(table.rows.size, 0)
      safe(result)
    }
  })

  test(provider + ' renews access on demand, rotates the grant and handles revocation separately from outages', async () => {
    const { start, calls, override, table, id, call } = fixture(provider)
    override.grant.expires_in = 90
    const { callback, state } = await start(id, legacy)
    const result = await callback()
    assert.ok(result.headers.Location.startsWith(legacy + '/'))
    const cookie = checkCookie(result.cookies[1], '__Host-bac-session', sessionSeconds)
    const refresh = () => call('token', { cookie, headers: { origin: legacy }, data: { id, connection: state } })
    override.failure = 'temporarily_unavailable'
    const failed = await refresh()
    safe(failed)
    assert.equal(failed.status, 503)
    assert.equal(table.rows.size, 1)
    override.failure = undefined
    const next = await refresh()
    safe(next)
    assert.equal(next.jsonBody.access, 'access-3')
    assert.equal(calls[2].form.refresh_token, 'refresh-1')
    override.grant = { expires_in: 90, scope: undefined, id_token: undefined, refresh_token: undefined }
    assert.equal((await refresh()).status, 200)
    assert.equal(calls[3].form.refresh_token, 'refresh-3')
    override.failure = 'invalid_grant'
    const revoked = await refresh()
    assert.equal(calls[4].form.refresh_token, 'refresh-3')
    assert.equal(revoked.status, 401)
    safe(revoked)
    assert.equal(table.rows.size, 0)
  })
}

test('a failed session write leaves the previous deadline and browser cookie alone', async () => {
  let time = Date.now()
  const { start, call, id, table } = fixture('google', () => time)
  const { state, callback } = await start()
  const cookie = checkCookie((await callback()).cookies[1], '__Host-bac-session', sessionSeconds)
  const initial = [...table.rows.values()]
  time += 1000
  table.updateEntity = async () => { throw new Error('private detail') }
  const result = await call('synced', { cookie, data: { id, connection: state } })
  assert.equal(result.status, 503)
  safe(result)
  assert.deepEqual(result.cookies, [])
  assert.deepEqual([...table.rows.values()], initial)
})

test('only same-origin JSON requests with the application header reach the provider', async () => {
  const { call, id } = fixture()
  for (const headers of [
    { origin: 'null' }, { origin: 'https://untrusted.example' }, { origin: origin + '.invalid' },
    { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { 'x-bac-cloud': '' },
    { 'content-type': 'text/plain' }, { 'content-type': 'application/x-www-form-urlencoded' },
  ]) {
    const result = await call('start', { data: { id }, headers })
    assert.equal(result.status, 403)
    assert.equal(result.headers['Access-Control-Allow-Origin'], undefined)
    safe(result)
  }
  for (const raw of ['null', '[]', 'oops', '{}', '{"id":"a","url":"custom"}', '{"id":"a/b"}', '{"id":2}', ' '.repeat(2100) + '{"id":"a"}']) {
    assert.equal((await call('start', { raw })).status, 400)
  }
  assert.equal((await call('start', { data: { id }, headers: { 'content-length': '9000' } })).status, 400)
  assert.equal((await call('token', { method: 'GET' })).status, 405)
  assert.equal((await call('token', { data: { id } })).status, 400)
  assert.equal((await call('token', { data: { id, connection: randomId(), rejectedExpiry: 'bad' } })).status, 400)
  assert.equal((await call('disconnect', { data: {} })).status, 400)
  const handle = cloudService({ clients: {} })
  assert.equal((await handle(request('google', 'status', { method: 'GET' }))).status, 503)
  assert.equal((await handle(request('constructor', 'start'))).status, 404)
})

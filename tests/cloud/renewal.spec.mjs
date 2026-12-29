import { randomBytes } from 'node:crypto'
import { test, expect } from '../browser/helpers/test.mjs'
import { providers, login } from '../browser/helpers/googleAccount.mjs'
import { microsoftPrompt } from '../browser/helpers/accountSession.mjs'
import { googleDrive } from '../helpers/googleDrive.mjs'
import { oneDrive } from '../helpers/oneDrive.mjs'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const profile = page => page.evaluate(() => JSON.parse(localStorage.getItem('arcade.account.v1')))
const status = page => page.locator('.account-status')
const tenant = '9188040d-6c67-4c5b-b112-36a304b66dad'
const settings = async page => button(page, 'Account settings').click()

test('closing a Microsoft popup permits an explicit retry without waiting for the bridge timeout', async ({ page, context }) => {
  await providers(page)
  await microsoftPrompt(context)
  await page.goto('/')
  await button(page, 'Sign in').click()
  const start = async label => {
    const popup = page.waitForEvent('popup', { timeout: 10000 })
    await button(page, label).click()
    const prompt = await popup
    await expect(prompt.getByText('Microsoft login test')).toBeVisible()
    await expect(status(page)).toContainText('Signing in with Microsoft')
    return prompt
  }
  const first = await start('Sign in with Microsoft')
  const state = new URL(first.url()).searchParams.get('state')
  await first.close()
  await expect(button(page, 'Retry sign-in')).toBeEnabled()
  expect(context.pages()).toHaveLength(1)
  const second = await start('Retry sign-in')
  expect(new URL(second.url()).searchParams.get('state')).not.toBe(state)
  await second.close()
  await button(page, 'Cancel sign-in').click()
  await button(page, 'Sign in').click()
  const third = await start('Sign in with Microsoft')
  const params = new URL(third.url()).searchParams
  await third.goto(params.get('redirect_uri') + '#error=access_denied&error_description=private-detail&state=' + encodeURIComponent(params.get('state')), { waitUntil: 'commit' })
  await expect(button(page, 'Sign in with Microsoft')).toBeEnabled()
  await expect(status(page)).toContainText('keep playing as a guest')
  await expect(status(page)).not.toContainText(/private-detail|interaction_in_progress|access_denied/)
  await expect(button(page, 'Retry sign-in')).toHaveCount(0)
  expect(await profile(page)).toBeNull()
})

test('a late Microsoft response cannot replace the account selected on retry', async ({ page }) => {
  await providers(page)
  await page.goto('/')
  await page.evaluate(async tenant => {
    const app = await (await import('/src/accounts/auth.ts')).prepareAuth('microsoft')
    window.prompts = []
    app.loginPopup = options => new Promise(resolve => {
      window.prompts.push({
        retry: options.overrideInteractionInProgress,
        finish: name => resolve({ account: { tenantId: tenant, homeAccountId: name + '.' + tenant, name } }),
      })
    })
    app.clearCache = async ({ account }) => { window.discarded = account.name }
  }, tenant)
  await button(page, 'Sign in').click()
  await button(page, 'Sign in with Microsoft').click()
  await button(page, 'Retry sign-in').click()
  expect(await page.evaluate(() => window.prompts.map(p => p.retry))).toEqual([false, true])
  await page.evaluate(() => window.prompts[1].finish('Bob'))
  await expect(page.getByRole('heading', { name: 'Bob', exact: true })).toBeVisible()
  await page.evaluate(() => window.prompts[0].finish('Alice'))
  await expect.poll(() => page.evaluate(() => window.discarded)).toBe('Alice')
  expect((await profile(page)).identity.name).toBe('Bob')
  await expect(button(page, 'Connect OneDrive')).toBeEnabled()
})

// Keep a real popup, cross-origin navigation and the site's completion page.
// Replace both external providers and the service at their HTTP boundaries.
async function setup({ page, context, baseURL }, provider = 'google') {
  const google = provider === 'google'
  const identity = { provider, id: google ? 'alice' : 'alice.' + tenant, name: 'Alice Example' }
  const drive = google ? googleDrive() : oneDrive()
  const destination = google ? 'https://accounts.google.com/o/oauth2/v2/auth'
    : 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize'
  const state = { starts: 0, tokens: 0, syncs: 0, disconnects: 0, result: 'connected', failure: 0, clock: 0, drive }
  await context.route('**/api/cloud/**', async route => {
    const request = route.request(), url = new URL(request.url()), body = request.postDataJSON()
    expect(request.method()).toBe('POST')
    expect(request.headers()['x-bac-cloud']).toBe('1')
    expect(url.origin).toBe(baseURL)
    expect(url.pathname).toMatch(new RegExp('^/api/cloud/' + provider + '/(start|token|synced|disconnect)$'))
    if (url.pathname.endsWith('/start')) {
      expect(body).toEqual({ id: identity.id })
      state.starts++
      const connection = randomBytes(32).toString('base64url')
      if (state.waitForStart) await state.waitForStart
      return route.fulfill({ json: { url: destination + '?state=' + connection, state: connection } })
    }
    if (url.pathname.endsWith('/disconnect')) {
      expect(body).toEqual({ connection: state.connection })
      state.disconnects++
      if (state.offline) return route.abort()
      return route.fulfill({ json: { disconnected: true } })
    }
    if (url.pathname.endsWith('/synced')) {
      expect(body).toEqual({ id: identity.id, connection: state.connection })
      state.syncs++
      if (state.syncFailure) return route.fulfill({ status: state.syncFailure, json: { error: 'temporarily_unavailable' } })
      return route.fulfill({ json: { synced: true } })
    }
    if (body.rejectedExpiry) expect(body.rejectedExpiry).toBe(state.expires)
    expect(body).toEqual({ id: identity.id, connection: state.connection, rejectedExpiry: body.rejectedExpiry })
    state.tokens++
    if (state.waitForToken) await state.waitForToken
    if (state.failure) return route.fulfill({ status: state.failure, json: { error: 'provider unavailable' } })
    state.expires = Date.now() + state.clock + 3600000
    return route.fulfill({ json: {
      id: state.other ? 'bob' : identity.id, provider,
      access: 'short-lived-' + state.tokens, expires: state.expires, remainingMs: 3600000,
    } })
  })
  await context.route(destination + '**', async route => {
    const key = new URL(route.request().url()).searchParams.get('state')
    if (state.result === 'connected') state.connection = key
    const destination = baseURL + '/cloud-connection.html#' + key + '/' + state.result
    await route.fulfill({ contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(destination) + ')</script>' })
  })
  const handle = async route => {
    const request = route.request()
    const response = await drive.fetch(request.url(), { method: request.method(), headers: request.headers(), body: request.postData() ?? undefined })
    await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() })
  }
  await context.route(google ? 'https://www.googleapis.com/**' : 'https://graph.microsoft.com/**', handle)
  if (google) {
    await providers(page, drive)
    await page.goto('/')
    await login(page)
  } else {
    await context.route('https://files.1drv.com/**', handle)
    // Start with a remembered player and an empty MSAL cache. Reloading
    // while WebKit is still fetching the account UI can abort the next load.
    const value = JSON.stringify({ identity, cloudEnabled: false })
    await context.setStorageState({
      cookies: [],
      origins: [{ origin: baseURL, localStorage: [{ name: 'arcade.account.v1', value }] }],
    })
    await page.goto('/')
    await button(page, identity.name).click()
  }
  expect(state.starts).toBe(0)
  expect(state.tokens).toBe(0)
  expect(drive.requests.length).toBe(0)
  return state
}

for (const [provider, name] of [['google', 'Google Drive'], ['microsoft', 'OneDrive']]) {
  test(name + ' renews automatically after reopening and coalesces parallel token requests', async ({ page, context, baseURL }) => {
    const state = await setup({ page, context, baseURL }, provider)
    await expect(page.getByText(/Each successful sync renews this browser’s connection for 90 days/)).toBeVisible()
    await button(page, 'Connect ' + name).click()
    await expect(status(page)).toContainText('Synced with ' + name)
    expect(state.tokens).toBe(1)
    expect(state.starts).toBe(1)
    expect((await profile(page)).connection).toBe(state.connection)
    expect(state.drive.requests[0].headers.get('authorization')).toBe('Bearer short-lived-1')
    await settings(page)
    await expect(page.getByText(/90 days after each successful sync/)).toBeVisible()
    await expect.poll(() => state.syncs).toBe(1)
    expect(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))).not.toContain('short-lived-')
    await page.close()
    const tab = await context.newPage()
    const requests = []
    tab.on('request', r => { if (/accounts.google.com|microsoftonline.com|openidconnect.googleapis.com/.test(r.url())) requests.push(r.url()) })
    await tab.goto('/')
    await expect(tab.locator('.arcade-account-bar')).toContainText('Saved to ' + name)
    await expect.poll(() => state.syncs).toBe(2)
    expect(state.tokens).toBe(2)
    expect(requests).toEqual([])
    expect(context.pages()).toHaveLength(1)
    state.clock = 3600000
    await tab.clock.setFixedTime(Date.now() + state.clock)
    const values = await tab.evaluate(async () => {
      const { getSession } = await import('/src/accounts/session.ts')
      return Promise.all(Array.from({ length: 8 }, () => getSession().login.token()))
    })
    expect([...new Set(values)]).toEqual(['short-lived-3'])
    expect(state.tokens).toBe(3)
    expect(state.syncs).toBe(2)
    expect(state.starts).toBe(1)
    await button(tab, 'Alice Example').click()
    await settings(tab)
    await button(tab, 'Disconnect cloud').click()
    await expect(button(tab, 'Connect ' + name)).toBeEnabled()
    expect(state.disconnects).toBe(1)
    expect((await profile(tab)).connection).toBeUndefined()
    await tab.reload()
    await button(tab, 'Alice Example').click()
    await expect(button(tab, 'Connect ' + name)).toBeEnabled()
    expect(state.tokens).toBe(3)
  })

  test(name + ' reports successful syncs with cached access and tolerates an unavailable session service', async ({ page, context, baseURL }) => {
    const state = await setup({ page, context, baseURL }, provider)
    state.syncFailure = 503
    await button(page, 'Connect ' + name).click()
    await expect(status(page)).toContainText('Synced with ' + name)
    await expect.poll(() => state.syncs).toBe(1)
    state.syncFailure = 0
    await button(page, 'Sync now').click()
    await expect.poll(() => state.syncs).toBe(2)
    await expect(status(page)).toContainText('Synced with ' + name)
    state.drive.before = () => Response.json({ error: { code: 'unavailable' } }, { status: 503 })
    await button(page, 'Sync now').click()
    await expect(button(page, 'Try sync again')).toBeEnabled()
    expect(state.syncs).toBe(2)
    state.drive.before = undefined
    await button(page, 'Try sync again').click()
    await expect.poll(() => state.syncs).toBe(3)
    expect(state.tokens).toBe(1)
    expect(state.starts).toBe(1)
  })

  test(name + ' retries an early rejection once without reopening consent', async ({ page, context, baseURL }) => {
    const state = await setup({ page, context, baseURL }, provider)
    const unauthorized = () => Response.json({ error: { code: 'invalid_token' } }, { status: 401 })
    state.drive.before = req => req.headers.get('authorization') === 'Bearer short-lived-1' ? unauthorized() : undefined
    await button(page, 'Connect ' + name).click()
    await expect(status(page)).toContainText('Synced with ' + name)
    expect(state.tokens).toBe(2)
    expect(state.starts).toBe(1)
    state.drive.before = unauthorized
    await button(page, 'Sync now').click()
    await expect(button(page, 'Reconnect ' + name)).toBeEnabled()
    expect(state.tokens).toBe(3)
    expect(state.syncs).toBe(1)
    expect(state.starts).toBe(1)
  })

  test(name + ' recovers from an outage without consent and refuses another player’s token', async ({ page, context, baseURL }) => {
    const state = await setup({ page, context, baseURL }, provider)
    state.failure = 503
    await button(page, 'Connect ' + name).click()
    await expect(status(page)).toContainText('We’ll try syncing again automatically')
    await expect(button(page, 'Reconnect ' + name)).toHaveCount(0)
    state.failure = 0
    state.other = true
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect(button(page, 'Reconnect ' + name)).toBeEnabled()
    expect(state.drive.requests.length).toBe(0)
    expect(state.starts).toBe(1)
    state.other = false
    await button(page, 'Reconnect ' + name).click()
    await expect(status(page)).toContainText('Synced with ' + name)
    state.failure = 401
    await page.reload()
    await button(page, 'Alice Example').click()
    await expect(button(page, 'Reconnect ' + name)).toBeEnabled()
    expect(state.starts).toBe(2)
    expect(context.pages()).toHaveLength(1)
  })
}

test('a pending sync report never blocks play and is cancelled on disconnect', async ({ page, context, baseURL }) => {
  const state = await setup({ page, context, baseURL })
  await page.evaluate(() => {
    const send = window.fetch
    window.fetch = (url, init) => {
      if (!String(url).endsWith('/synced')) return send(url, init)
      window.reportSignal = init.signal
      return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason)))
    }
  })
  await button(page, 'Connect Google Drive').click()
  await expect(status(page)).toContainText('Synced with Google Drive')
  expect(await page.evaluate(() => window.reportSignal.aborted)).toBe(false)
  await settings(page)
  await button(page, 'Disconnect cloud').click()
  await expect(button(page, 'Connect Google Drive')).toBeEnabled()
  expect(await page.evaluate(() => window.reportSignal.aborted)).toBe(true)
  expect(state.disconnects).toBe(1)
})

test('a deferred download extends the session when the new saves are applied', async ({ page, context, baseURL }) => {
  const state = await setup({ page, context, baseURL }, 'microsoft')
  await button(page, 'Connect OneDrive').click()
  await expect.poll(() => state.syncs).toBe(1)
  state.drive.put('L.A.B. Experiments/personal-bests.json', '{"Tower":110}')
  const best = () => page.evaluate(async () => (await import('/src/accounts/profileStorage.ts')).gameStorage().getItem('arcade.jumping.times.v1'))
  await page.goto('/bumper-ball')
  await expect.poll(() => state.tokens).toBe(2)
  await expect.poll(() => page.evaluate(async () => (await import('/src/accounts/runtime.ts')).cloudCheckPending())).toBe(false)
  expect(await best()).toBeNull()
  expect(state.syncs).toBe(1)
  await page.goto('/')
  await expect.poll(() => state.syncs).toBe(2)
  expect(await best()).toBe('{"Tower":110}')
})

test('a conflict extends the session only after a successful resolution', async ({ page, context, baseURL }) => {
  const state = await setup({ page, context, baseURL }, 'microsoft')
  const save = time => page.evaluate(async time => {
    const { gameStorage } = await import('/src/accounts/profileStorage.ts')
    gameStorage().setItem('arcade.jumping.times.v1', JSON.stringify({ Tower: time }))
  }, time)
  await save(123)
  await button(page, 'Connect OneDrive').click()
  await expect.poll(() => state.syncs).toBe(1)
  await save(100)
  state.drive.put('L.A.B. Experiments/personal-bests.json', '{"Tower":110}')
  await button(page, 'Sync now').click()
  await expect(status(page)).toContainText('Which progress would you like to keep playing?')
  expect(state.syncs).toBe(1)
  await page.getByRole('button', { name: /^Use this device/ }).click()
  await button(page.getByRole('alertdialog'), 'Use this device').click()
  await expect(status(page)).toContainText('Synced with OneDrive')
  await expect.poll(() => state.syncs).toBe(2)
})

test('cancelling, denying consent and choosing a different account leave saves local', async ({ page, context, baseURL }) => {
  const state = await setup({ page, context, baseURL })
  state.result = 'cancelled'
  await button(page, 'Connect Google Drive').click()
  await expect(status(page)).toContainText('wasn’t approved')
  state.result = 'wrong_account'
  await button(page, 'Connect Google Drive').click()
  await expect(status(page)).toContainText('account changed')
  let finish
  state.waitForStart = new Promise(resolve => { finish = resolve })
  await button(page, 'Connect Google Drive').click()
  await expect.poll(() => state.starts).toBe(3)
  await button(page, 'Cancel connection').click()
  await expect(button(page, 'Connect Google Drive')).toBeEnabled()
  finish()
  expect((await profile(page)).cloudEnabled).toBe(false)
  await expect.poll(() => context.pages().length).toBe(1)
  expect(state.tokens).toBe(0)
  expect(state.drive.requests).toEqual([])
  await page.evaluate(() => { window.open = () => null })
  await button(page, 'Connect Google Drive').click()
  await expect(status(page)).toContainText('Allow popups')
  expect(state.starts).toBe(3)
})

test('offline sign-out stops every tab immediately and retries only deletion when online', async ({ page, context, baseURL }) => {
  const state = await setup({ page, context, baseURL })
  await button(page, 'Connect Google Drive').click()
  await expect(status(page)).toContainText('Synced with Google Drive')
  const other = await context.newPage()
  await other.goto('/')
  await expect(other.locator('.arcade-account-bar')).toContainText('Saved to Google Drive')
  await button(other, 'Alice Example').click()
  await settings(other)
  state.offline = true
  await other.route('https://accounts.google.com/gsi/client', route => route.abort())
  await button(other, 'Sign out').click()
  await expect(button(other, 'Google sign-in unavailable')).toBeDisabled()
  await expect(status(other)).toContainText('retry removing')
  await expect(button(page, 'Sign in')).toBeVisible()
  expect(await profile(page)).toBeNull()
  const pending = () => other.evaluate(() => JSON.parse(localStorage.getItem('arcade.cloud.disconnect.v1')))
  expect(await pending()).toEqual({ provider: 'google', connection: state.connection })
  state.offline = false
  await other.route('https://accounts.google.com/gsi/client', route => route.fulfill({
    contentType: 'text/javascript', body: 'window.google = { accounts: { oauth2: {} } }',
  }))
  await other.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(pending).toBeNull()
  await expect(button(other, 'Sign in with Google')).toBeEnabled()
  expect(state.disconnects).toBe(2)
  expect(state.tokens).toBe(2)
  await page.reload()
  await expect(button(page, 'Sign in')).toBeVisible()
})

test('an existing grant stays in the tab until the player explicitly upgrades', async ({ page, context, baseURL }) => {
  const state = await setup({ page, context, baseURL })
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('arcade.account.v1'))
    localStorage.setItem('arcade.account.v1', JSON.stringify({ ...saved, cloudEnabled: true }))
    sessionStorage.setItem('arcade.google.access.v1', JSON.stringify({
      access: 'old-tab-only', id: 'alice', client: 'arcade-browser-test.apps.googleusercontent.com', expires: Date.now() + 1200000,
    }))
  })
  await page.reload()
  await expect(page.locator('.arcade-account-bar')).toContainText('Saved to Google Drive')
  expect(state.starts).toBe(0)
  expect(state.tokens).toBe(0)
  expect(state.drive.requests[0].headers.get('authorization')).toBe('Bearer old-tab-only')
  expect(state.syncs).toBe(0)
  await button(page, 'Alice Example').click()
  await settings(page)
  let resume
  state.waitForToken = new Promise(resolve => { resume = resolve })
  await button(page, 'Keep me connected').click()
  await expect.poll(() => state.tokens).toBe(1)
  await expect(status(page)).not.toContainText('Synced with Google Drive')
  resume()
  await expect(status(page)).toContainText('Synced with Google Drive')
  await expect.poll(() => state.syncs).toBe(1)
  expect(state.starts).toBe(1)
  expect(state.tokens).toBe(1)
  expect(await page.evaluate(() => sessionStorage.getItem('arcade.google.access.v1'))).toBeNull()
  expect((await profile(page)).connection).toBe(state.connection)
  expect(state.drive.requests.at(-1).headers.get('authorization')).toBe('Bearer short-lived-1')
})

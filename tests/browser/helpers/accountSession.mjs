/** Reopen with persistent browser data only: no tab storage or session cookies. */
export async function newBrowserSession(browser, context, testInfo) {
  const storageState = await context.storageState({ indexedDB: true })
  storageState.cookies = storageState.cookies.filter(cookie => cookie.expires > Date.now() / 1000)
  await context.close()
  const reopened = await browser.newContext({ baseURL: testInfo.project.use.baseURL, storageState })
  await reopened.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, writable: true, value: () => [] })
  })
  return reopened
}

/** Exercise MSAL itself, keeping the actual sign-in form and credentials out of the test. */
export async function microsoftPrompt(context) {
  const authority = 'https://login.microsoftonline.com/consumers'
  await context.route('https://login.microsoftonline.com/**', route => {
    const url = new URL(route.request().url())
    if (url.pathname.includes('/discovery/instance')) return route.fulfill({ json: {
      tenant_discovery_endpoint: authority + '/v2.0/.well-known/openid-configuration',
      metadata: [{ preferred_network: 'login.microsoftonline.com', preferred_cache: 'login.windows.net', aliases: ['login.microsoftonline.com', 'login.windows.net', 'sts.windows.net'] }],
    } })
    if (url.pathname.includes('.well-known')) return route.fulfill({ json: {
      authorization_endpoint: authority + '/oauth2/v2.0/authorize', token_endpoint: authority + '/oauth2/v2.0/token',
      end_session_endpoint: authority + '/oauth2/v2.0/logout', issuer: 'https://login.microsoftonline.com/{tenantid}/v2.0',
      jwks_uri: authority + '/discovery/v2.0/keys',
    } })
    return route.fulfill({ contentType: 'text/html', body: '<p>Microsoft login test</p>' })
  })
}

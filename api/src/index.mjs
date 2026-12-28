import functions from '@azure/functions'
import { oauthClient } from './oauth.mjs'
import { sessionStore, sessionTable, vault } from './sessions.mjs'
import { cloudService, unavailable } from './service.mjs'

function configure(env) {
  const encryption = vault(env.CLOUD_SESSION_KEY)
  const sessions = sessionStore(sessionTable(env.CLOUD_TABLE_ENDPOINT, env.CLOUD_TABLE_SAS), encryption)
  const clients = {}
  for (const provider of ['google', 'microsoft']) {
    const prefix = 'CLOUD_' + provider.toUpperCase()
    const id = env[prefix + '_ID'], secret = env[prefix + '_SECRET']
    if (id && secret) clients[provider] = oauthClient(provider, id, secret)
  }
  return cloudService({ clients, sessions, encryption })
}

let service
functions.app.http('cloud', {
  authLevel: 'anonymous', route: 'cloud/{provider}/{action}', methods: ['GET', 'POST'],
  async handler(request) {
    try {
      service ??= configure(process.env)
      return await service(request)
    } catch { return unavailable() }
  },
})

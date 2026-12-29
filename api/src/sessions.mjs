import { TableClient, AzureSASCredential } from '@azure/data-tables'
import { CompactEncrypt, compactDecrypt } from 'jose'
import { setTimeout as delay } from 'node:timers/promises'
import { GrantError, ServiceError, WrongAccount, hash, randomId } from './oauth.mjs'

const partitionKey = 'sessions'
export const sessionSeconds = 90 * 24 * 60 * 60
const leaseMs = 20000
const renewalMargin = 120000

export function sessionTable(endpoint, sas) {
  if (!/^https:\/\/[a-z0-9]{3,24}\.table\.core\.windows\.net$/.test(endpoint) || !sas) throw new ServiceError()
  return new TableClient(endpoint, 'CloudSessions', new AzureSASCredential(sas), {
    retryOptions: { maxRetries: 1, retryDelayInMs: 300 },
  })
}

// Bind each encrypted payload to its purpose and row. A table dump contains
// neither a usable session handle nor account names or plaintext credentials.
export function vault(secret) {
  const key = Buffer.from(secret, 'base64url')
  if (key.length !== 32) throw new ServiceError()
  return {
    async seal(binding, value) {
      return new CompactEncrypt(Buffer.from(JSON.stringify(value)))
        .setProtectedHeader({ alg: 'dir', enc: 'A256GCM', kid: binding }).encrypt(key)
    },
    async open(binding, text) {
      const { protectedHeader, plaintext } = await compactDecrypt(text, key, {
        keyManagementAlgorithms: ['dir'], contentEncryptionAlgorithms: ['A256GCM'],
      })
      if (protectedHeader.kid !== binding) throw new GrantError()
      return JSON.parse(Buffer.from(plaintext).toString('utf8'))
    },
  }
}

export function sessionStore(table, encryption, now = Date.now) {
  async function find(rowKey) {
    try { return await table.getEntity(partitionKey, rowKey) }
    catch (error) { if (error.statusCode !== 404) throw error }
  }
  async function remove(rowKey, etag) {
    try { await table.deleteEntity(partitionKey, rowKey, { etag }) }
    catch (error) { if (error.statusCode !== 404) throw error }
  }
  // Managed Static Web Apps functions have HTTP triggers only. Collect a
  // bounded batch during new connections. Expiration is enforced on every read.
  async function collect() {
    const filter = "PartitionKey eq 'sessions' and expiresOn le '" + new Date(now()).toISOString() + "'"
    const pages = table.listEntities({ queryOptions: { filter, select: ['RowKey'] } }).byPage({ maxPageSize: 10 })
    const { value } = await pages.next()
    await Promise.all((value ?? []).map(row => remove(row.rowKey, row.etag)))
  }
  async function withExpiry(rowKey, session, until) {
    const sealed = await encryption.seal(rowKey, { ...session, until })
    return { sealed, expiresOn: new Date(until).toISOString() }
  }
  async function create(session, previous) {
    const handle = randomId(), rowKey = hash(handle), until = now() + sessionSeconds * 1000
    await table.createEntity({ partitionKey, rowKey, ...await withExpiry(rowKey, session, until) })
    // Reconnecting replaces the browser cookie. Drop the superseded grant
    // for this player even if the original disconnect happened offline.
    if (previous) {
      const old = await read(previous, session.origin, session.provider, session.id).catch(() => undefined)
      if (old) await remove(old.row.rowKey, '*').catch(() => {})
    }
    await collect().catch(() => {})
    return handle
  }
  async function read(handle, origin, provider, id, connection) {
    const row = await find(hash(handle))
    if (!row) return
    const session = await encryption.open(row.rowKey, row.sealed)
    if (session.until <= now()) {
      await remove(row.rowKey, row.etag)
      return
    }
    if (session.origin !== origin || session.provider !== provider || (id && session.id !== id) ||
        (connection && session.connection !== connection)) throw new WrongAccount()
    return { row, session }
  }
  async function disconnect(handle, origin, provider, connection) {
    const record = await read(handle, origin, provider, undefined, connection)
    // Handles are unique per grant. A concurrent refresh must not undo sign-out.
    if (record) await remove(record.row.rowKey, '*')
  }
  // Session extensions and token rotations share the same conditional writes.
  // On a race, reread the latest credentials and deadline before trying again.
  async function updateSession(handle, origin, provider, id, connection, needsUpdate, change) {
    for (let attempt = 0; attempt < 12; attempt++) {
      const record = await read(handle, origin, provider, id, connection)
      if (!record) throw new GrantError()
      const { session, row } = record
      if (!needsUpdate(session)) return session
      if (row.lease > now()) { await delay(250); continue }
      if (!row.etag) throw new ServiceError()
      const update = (fields, etag = row.etag) => table.updateEntity(
        { partitionKey, rowKey: row.rowKey, expiresOn: row.expiresOn, ...fields }, 'Replace', { etag })
      try { return await change(session, row, update) }
      catch (error) {
        if (error.statusCode === 404) throw new GrantError()
        if (error.statusCode !== 412) throw error
      }
    }
    throw new ServiceError()
  }
  function synced(handle, origin, provider, id, connection) {
    // Use the server's receipt time, even if a token rotation makes us wait.
    const until = now() + sessionSeconds * 1000
    return updateSession(handle, origin, provider, id, connection, session => session.until < until,
      async (session, { rowKey }, update) => update(await withExpiry(rowKey, session, until)))
  }
  function access(handle, origin, provider, id, connection, renew, rejectedExpiry) {
    // If a drive rejected a token early, renew only that specific generation.
    const needsToken = session => session.expires === rejectedExpiry || session.expires <= now() + renewalMargin
    return updateSession(handle, origin, provider, id, connection, needsToken, async (session, { rowKey, sealed }, update) => {
      const lock = await update({ sealed, lease: now() + leaseMs })
      if (!lock.etag) throw new ServiceError()
      let next
      try { next = await renew(session) }
      catch (error) {
        if (error instanceof GrantError) await remove(rowKey, lock.etag)
        else await update({ sealed }, lock.etag)
        throw error
      }
      if (session.until <= now()) {
        await remove(rowKey, lock.etag)
        throw new GrantError()
      }
      await update({ sealed: await encryption.seal(rowKey, next) }, lock.etag)
      return next
    })
  }
  return { create, access, synced, disconnect }
}

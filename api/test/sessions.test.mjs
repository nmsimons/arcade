import test from 'node:test'
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { GrantError, ServiceError, WrongAccount, hash, randomId } from '../src/oauth.mjs'
import { vault, sessionSeconds, sessionStore, sessionTable } from '../src/sessions.mjs'
import { memoryTable, origin } from './fixtures.mjs'

function setup() {
  let time = Date.now()
  const table = memoryTable(), encryption = vault(randomId())
  const worker = () => sessionStore(table, encryption, () => time)
  const fields = { origin, provider: 'google', id: 'player', connection: randomId(), access: 'old', refresh: 'grant', expires: time }
  const args = [origin, fields.provider, fields.id, fields.connection]
  return { table, encryption, fields, worker, args, advance: ms => { time += ms } }
}

test('vault rejects wrong keys, switched rows, altered ciphertext and cross-purpose cookies', async () => {
  const key = randomId(), encryption = vault(key), id = randomId()
  const text = await encryption.seal(id, { refresh: 'secret' })
  await assert.rejects(encryption.open('oauth', text))
  await assert.rejects(encryption.open(randomId(), text))
  await assert.rejects(vault(randomId()).open(id, text))
  await assert.rejects(encryption.open(id, text.slice(0, -3) + '!!!'))
  assert.deepEqual(await vault(key).open(id, text), { refresh: 'secret' })
  assert.throws(() => vault('too-short'), ServiceError)
  assert.throws(() => sessionTable('https://example.org', 'bad'), ServiceError)
  assert.throws(() => sessionTable('http://test.table.core.windows.net', 'bad'), ServiceError)
})

test('a single worker renews a rotating grant while other instances wait for the result', async () => {
  const { fields, worker, args } = setup()
  const handle = await worker().create(fields)
  let calls = 0
  const renew = async session => {
    calls++
    await delay(20)
    return { ...session, access: 'renewed', refresh: 'new', expires: Date.now() + 3600000 }
  }
  const batch = await Promise.all(Array.from({ length: 5 }, () => worker().access(handle, ...args, renew)))
  assert.equal(calls, 1)
  for (const value of batch) {
    assert.equal(value.access, 'renewed')
    assert.equal(value.refresh, 'new')
  }
})

test('disconnect wins against an in-flight renewal and cannot be undone by the late response', async () => {
  const { worker, fields, args, table } = setup()
  const handle = await worker().create(fields)
  let resolved
  const wait = new Promise(resolve => { resolved = resolve })
  const pending = worker().access(handle, ...args, async session => {
    resolved()
    await delay(20)
    return { ...session, refresh: 'rotated', expires: Date.now() + 3600000 }
  })
  await wait
  await worker().disconnect(handle, origin, fields.provider, fields.connection)
  await assert.rejects(pending, GrantError)
  assert.equal(table.rows.size, 0)
  await assert.rejects(worker().access(handle, ...args, () => assert.fail()), GrantError)
})

test('a crashed lease expires, the wrong provider cannot use a session and no access extends its lifetime', async () => {
  const { worker, fields, args, advance, table } = setup()
  const handle = await worker().create(fields)
  const row = table.rows.get(hash(handle))
  row.lease = fields.expires + 20000
  await assert.rejects(worker().access(handle, origin, 'microsoft', fields.id, fields.connection, () => assert.fail()), WrongAccount)
  advance(21000)
  const grant = await worker().access(handle, ...args, async session => ({ ...session, access: 'new', expires: session.until + 1000 }))
  assert.equal(grant.access, 'new')
  assert.equal(grant.until, fields.expires + sessionSeconds * 1000)
  advance(sessionSeconds * 1000)
  await assert.rejects(worker().access(handle, ...args, () => assert.fail()), GrantError)
  assert.equal(table.rows.size, 0)
})

test('new connections prune expired records in bounded batches and preserve live grants', async () => {
  const { worker, fields, advance, table } = setup()
  for (let i = 0; i < 14; i++) await worker().create(fields)
  advance(sessionSeconds * 1000 + 1)
  const live = await worker().create(fields)
  assert.equal(table.rows.size, 5)
  await worker().create(fields)
  assert.equal(table.rows.size, 2)
  assert.ok(table.rows.has(hash(live)))
})

test('reconnecting the same browser clears only its superseded session for that player', async () => {
  const { worker, fields, table } = setup()
  const original = await worker().create(fields)
  const other = await worker().create({ ...fields, id: 'other' }, original)
  assert.equal(table.rows.size, 2)
  const updated = await worker().create({ ...fields, connection: randomId() }, original)
  assert.equal(table.rows.size, 2)
  assert.ok(table.rows.has(hash(other)))
  assert.ok(table.rows.has(hash(updated)))
  assert.ok(!table.rows.has(hash(original)))
})

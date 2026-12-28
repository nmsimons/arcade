import assert from 'node:assert/strict'
import test from 'node:test'
import { googleDrive } from './helpers/googleDrive.mjs'
import { oneDrive } from './helpers/oneDrive.mjs'
import { createCloudStore } from '../src/accounts/cloudStore.ts'
import { createSync } from '../src/accounts/sync.ts'
import { readWorkspace, serializeWorkspace } from '../src/accounts/data.ts'

const site = 'Bring a Controller', oldSite = 'Dream Large Arcade'
const lab = 'L.A.B. Experiments', oldLab = 'Untitled Jumping Game'
const times = 'arcade.jumping.times.v1', place = 'arcade.jumping.facility.v1'
const signal = () => new AbortController().signal
function device() {
  const data = new Map()
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) }
}

for (const [provider, mock, name] of [['google', googleDrive, 'title'], ['microsoft', oneDrive, 'name']]) {
  const connect = (drive, report) => createCloudStore(provider, async () => 'test-token', drive.fetch, report)
  async function legacyDrive() {
    const drive = mock(), local = device(), sync = createSync(local, connect(drive))
    local.setItem(times, '{"tower":55}')
    local.setItem(place, '{"room":"A"}')
    local.setItem('hard-vacuum-expedition-v1', '{"banked":10}')
    const original = serializeWorkspace(readWorkspace(local))
    const first = (await sync.sync(signal())).heads[0]
    local.setItem(times, '{"tower":45}')
    const second = (await sync.sync(signal())).heads[0]
    // Recreate the old directory tree and manifests, including a shared recovery
    // payload and a replaced live file. The workspace bytes have never changed.
    for (const entry of [first, second]) {
      const record = drive.find(`Sync history/Versions/${entry.id}.json`)
      record.text = record.text.replaceAll(lab + '/', oldLab + '/')
      record.size = record.fileSize = record.text.length
    }
    drive.find(lab)[name] = oldLab
    drive.find('')[name] = oldSite
    drive.requests.length = 0
    return { drive, first, second, original }
  }
  test(`${provider} upgrades the old defaults in place and restores pre-rename history`, async () => {
    const { drive, first, second, original } = await legacyDrive()
    const root = drive.find(''), game = drive.find(oldLab), oldFiles = drive.paths().map(path => drive.find(path))
    if (provider === 'microsoft') root[name] = 'Dreamlarge Arcade'
    const reported = [], cloud = connect(drive, folder => reported.push(folder))
    const other = device(), sync = createSync(other, cloud)
    const result = await sync.sync(signal())
    assert.equal(result.status, 'synced')
    assert.equal(result.heads[0].id, second.id)
    assert.equal(other.getItem(times), '{"tower":45}')
    assert.equal(drive.find(''), root)
    assert.equal(root[name], site)
    assert.equal(reported[0].name, site)
    assert.equal(drive.find(lab), game)
    assert.equal(drive.find(oldLab), undefined)
    assert.deepEqual(drive.paths().map(path => drive.find(path).id).sort(), oldFiles.map(file => file.id).sort())
    const writes = drive.requests.filter(request => request.method !== 'GET')
    assert.equal(writes.length, 2)
    assert.ok(writes.every(request => request.method === 'PATCH' && request.headers.get('if-match')))
    assert.equal(await cloud.read(first, signal()), original)
    assert.equal((await sync.resolve(first, signal())).status, 'synced')
    assert.equal(other.getItem(times), '{"tower":55}')
    assert.equal(drive.find(lab + '/personal-bests.json').text, '{"tower":55}')
    assert.equal(await connect(drive).read(first, signal()), original)
    assert.equal(drive.paths().filter(path => path.endsWith('/facility-place.json')).length, 2)
    drive.requests.length = 0
    assert.equal((await sync.sync(signal())).status, 'synced')
    assert.ok(drive.requests.every(request => request.method === 'GET'))
  })
  test(`${provider} preserves custom names and still syncs if the default root cannot be renamed`, async () => {
    const { drive } = await legacyDrive()
    const root = drive.find(''), reported = []
    drive.before = request => request.method === 'PATCH' && request.url.pathname.endsWith('/' + root.id)
      ? Response.json({ error: { code: 'accessDenied' } }, { status: 403 }) : undefined
    const local = device()
    for (const title of [oldSite, 'Games by Sam']) {
      root[name] = title
      const result = await createSync(local, connect(drive, folder => reported.push(folder))).sync(signal())
      assert.equal(result.status, 'synced')
      assert.equal(root[name], title)
      assert.equal(reported.at(-1).name, title)
      assert.equal(local.getItem(times), '{"tower":45}')
      drive.before = undefined
    }
  })
  test(`${provider} will not merge two game folders or apply an incomplete snapshot`, async () => {
    const { drive } = await legacyDrive()
    drive.find('')[name] = site
    drive.put(lab + '/personal-bests.json', '{"tower":12}')
    const local = device()
    local.setItem(times, '{"tower":14}')
    await assert.rejects(createSync(local, connect(drive)).sync(signal()), /Both .* exist/)
    assert.equal(local.getItem(times), '{"tower":14}')
    assert.ok(drive.requests.every(request => request.method === 'GET'))
  })
  test(`${provider} retries a raced folder rename without creating an empty save`, async () => {
    const { drive, first } = await legacyDrive()
    const game = drive.find(oldLab)
    drive.before = request => {
      if (request.method === 'PATCH' && request.url.pathname.endsWith('/' + game.id)) {
        game[name] = lab
        return new Response(null, { status: 412 })
      }
    }
    const local = device(), sync = createSync(local, connect(drive))
    await assert.rejects(sync.sync(signal()), /changed during sync/)
    assert.equal(local.getItem(times), null)
    assert.ok(drive.requests.every(request => ['GET', 'PATCH'].includes(request.method)))
    assert.equal((await sync.sync(signal())).status, 'synced')
    assert.equal(local.getItem(times), '{"tower":45}')
    const file = drive.find(`Sync history/Versions/${first.id}.json`), manifest = JSON.parse(file.text)
    const old = manifest.files.find(item => item.path.startsWith(oldLab + '/'))
    manifest.files.push({ ...old, path: old.path.replace(oldLab, lab) })
    file.text = JSON.stringify(manifest)
    await assert.rejects(connect(drive).read(first, signal()), /duplicate cloud version path/)
  })
}

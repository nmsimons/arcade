import { randomBytes } from 'node:crypto'
import { lstat, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { LIBRARY_DIRECTORY, LIBRARY_KINDS, MAX_MUSIC_FILE_BYTES, READERS, fileName, isMusicFileName } from '../src/games/jumping/music/musicLibrary.ts'
import type { Library, LibraryKind } from '../src/games/jumping/music/musicLibrary.ts'

/** The music lab's files (docs/jumping-music.md): songs, patches and kits as JSON in public/music. No generic
 * filesystem API: only listing, writing and deleting those files, from this machine, in a development session. */
const endpoint = '/__arcade/music'
const failure = (status: number, message: string) => Object.assign(new Error(message), { status })
const object = (value: unknown): Record<string, unknown> => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw failure(400, 'Invalid request.')
  return value as Record<string, unknown>
}
const kindOf = (value: unknown) => { if (!LIBRARY_KINDS.includes(value as LibraryKind)) throw failure(400, 'Unknown kind of music file.'); return value as LibraryKind }
const fileOf = (value: unknown) => { if (typeof value !== 'string' || !isMusicFileName(value)) throw failure(400, 'Invalid music file name.'); return value }

export function devMusicMiddleware(project: string) {
  const token = randomBytes(32).toString('hex'), directory = (kind: LibraryKind) => join(project, 'public', LIBRARY_DIRECTORY, kind)
  let queue: Promise<unknown> = Promise.resolve()
  async function exists(path: string) { try { return (await lstat(path)).isFile() } catch { return false } }
  async function list(): Promise<Library> {
    const library = { songs: [], patches: [], kits: [] } as Library
    for (const kind of LIBRARY_KINDS) {
      const files = await readdir(directory(kind)).catch(() => [] as string[])
      for (const file of files.filter(isMusicFileName).sort()) {
        const path = join(directory(kind), file), info = await lstat(path)
        if (!info.isFile() || info.nlink !== 1 || info.size > MAX_MUSIC_FILE_BYTES) continue
        try { (library[kind] as { file: string; data: unknown }[]).push({ file, data: READERS[kind](JSON.parse(await readFile(path, 'utf8'))) }) } catch { /* Not a music file: left out. */ }
      }
    }
    return library
  }
  async function operation(value: unknown) {
    const request = object(value)
    switch (request.method) {
      case 'list': return list()
      case 'write': {
        // Written under its name's file. Renaming moves it; a name another file already has is refused unless asked.
        const kind = kindOf(request.kind), data = READERS[kind](request.data), file = fileName(data.name), dir = directory(kind)
        const previous = request.file == null ? null : fileOf(request.file)
        if (file !== previous && await exists(join(dir, file)) && request.overwrite !== true) throw failure(409, `There is already a ${kind === 'songs' ? 'song' : kind === 'kits' ? 'kit' : 'patch'} called “${data.name}”.`)
        const text = `${JSON.stringify(data, null, 2)}\n`
        if (Buffer.byteLength(text) > MAX_MUSIC_FILE_BYTES) throw failure(413, 'That file is too large.')
        await mkdir(dir, { recursive: true })
        const temporary = join(dir, `.${file}.${randomBytes(4).toString('hex')}.tmp`)
        await writeFile(temporary, text); await rename(temporary, join(dir, file))
        if (previous && previous !== file && await exists(join(dir, previous))) await unlink(join(dir, previous))
        return { file, data }
      }
      case 'delete': {
        const kind = kindOf(request.kind), file = fileOf(request.file), path = join(directory(kind), file)
        if (await exists(path)) await unlink(path)
        return null
      }
      default: throw failure(400, 'Unknown music operation.')
    }
  }
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.split('?')[0] !== endpoint) { next(); return }
    const send = (status: number, value: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(value))
    }
    void (async () => {
      const host = req.headers.host ?? '', origin = req.headers.origin
      const requestOrigin = `${'encrypted' in req.socket && req.socket.encrypted ? 'https' : 'http'}://${host}`
      if (!/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)
        || !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
        || origin && origin !== requestOrigin
        || req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') throw failure(403, 'Music files can be saved only from this local dev server.')
      res.setHeader('Access-Control-Allow-Origin', requestOrigin)
      if (req.method === 'GET') { send(200, { token }); return }
      if (req.method !== 'POST') throw failure(405, 'Use GET or POST.')
      if (req.headers['x-arcade-music-token'] !== token || req.headers['content-type'] !== 'application/json') throw failure(403, 'Invalid development session. Refresh and try again.')
      const chunks: Buffer[] = []; let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > MAX_MUSIC_FILE_BYTES * 2) throw failure(413, 'Request is too large.')
        chunks.push(chunk)
      }
      const result = queue.then(() => operation(JSON.parse(Buffer.concat(chunks).toString('utf8'))))
      queue = result.catch(() => {})
      send(200, await result)
    })().catch(error => send(error.status ?? 400, { error: error.message }))
  }
}

export function devMusicPlugin(): Plugin {
  return { name: 'local-music-library', apply: 'serve', configureServer(server) {
    if (!server.config.isProduction) server.middlewares.use(devMusicMiddleware(server.config.root))
  } }
}

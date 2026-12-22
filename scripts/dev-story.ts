import { createHash, randomUUID } from 'node:crypto'
import { lstat, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import type { Story } from '../src/games/chopperValley/story/schema.ts'

const limit = 2 * 1024 * 1024
const endpoint = '/__arcade/blackwood-story'
const revision = (text: string) => createHash('sha256').update(text).digest('hex')
const failure = (status: number, message: string) => Object.assign(new Error(message), { status })

// Only the local web dev server can revise this one book. A second tab
// or an external text editor may have saved since this editor opened.
export function devStoryMiddleware(project: string) {
  const token = randomUUID()
  let queue = Promise.resolve()
  async function read() {
    const path = join(await realpath(project), 'public/stories/blackwood.json')
    const stats = await lstat(path)
    if (!stats.isFile() || stats.nlink !== 1 || stats.size > limit || (await realpath(path)) !== path)
      throw failure(400, 'Expected a local Blackwood story file.')
    const text = await readFile(path, 'utf8')
    return { path, revision: revision(text), story: JSON.parse(text) as Story }
  }
  async function save(request: { revision: string; story: unknown }) {
    const book = await read()
    if (book.revision !== request?.revision)
      throw failure(409, 'The story changed on disk. Your draft is safe. Review the new version before saving.')
    const problem = validateStory(request.story, book.story)[0]
    if (problem) throw failure(400, problem.message)
    const text = JSON.stringify(request.story, null, 2) + '\n'
    if (Buffer.byteLength(text) > limit) throw failure(413, 'The story file is too large.')
    const temp = book.path + '.' + randomUUID() + '.tmp'
    await writeFile(temp, text, { flag: 'wx' })
    try {
      if ((await read()).revision !== book.revision) throw failure(409, 'The story changed during the save.')
      await rename(temp, book.path)
    } catch (error) {
      await unlink(temp).catch(() => {})
      throw error
    }
    return revision(text)
  }
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url?.split('?')[0] !== endpoint) {
      next()
      return
    }
    const send = (status: number, data: unknown) => {
      res.writeHead(status, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      res.end(JSON.stringify(data))
    }
    void (async () => {
      const host = req.headers.host ?? ''
      const origin = ('encrypted' in req.socket ? 'https://' : 'http://') + host
      if (
        !/^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host) ||
        !['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '') ||
        (req.headers.origin && req.headers.origin !== origin) ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
      )
        throw failure(403, 'The editor is only available on this computer.')
      if (req.method === 'GET') {
        const { story, revision } = await read()
        send(200, { story, revision, token })
        return
      }
      if (req.method !== 'POST') throw failure(405, 'Use GET or POST.')
      if (
        req.headers.origin !== origin ||
        req.headers['x-blackwood-session'] !== token ||
        req.headers['content-type'] !== 'application/json'
      )
        throw failure(403, 'Reload to renew this editing session.')
      let bytes = 0
      const chunks: Buffer[] = []
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > limit) throw failure(413, 'The story file is too large.')
        chunks.push(chunk)
      }
      const result = queue.then(() => save(JSON.parse(Buffer.concat(chunks).toString('utf8'))))
      queue = result.then(
        () => {},
        () => {},
      )
      send(200, { revision: await result })
    })().catch((error) => {
      if (error.status) send(error.status, { error: error.message })
      else if (error instanceof SyntaxError) send(400, { error: 'The story contains invalid JSON.' })
      else send(500, { error: 'Could not access blackwood.json in this checkout.' })
    })
  }
}

export function devStoryPlugin(): Plugin {
  return {
    name: 'blackwood-story',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(devStoryMiddleware(server.config.root))
    },
  }
}

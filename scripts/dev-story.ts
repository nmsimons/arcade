import { createHash, randomUUID } from 'node:crypto'
import { lstat, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { join } from 'node:path'
import type { Plugin } from 'vite'
import { validateStory } from '../src/games/chopperValley/story/validate.ts'
import type { Story } from '../src/games/chopperValley/story/schema.ts'
import { patchLines, type Lines } from '../dev/chopper-valley/teleplay/gameLines.ts'

const limit = 2 * 1024 * 1024
const files = {
  story: 'public/stories/blackwood.json',
  dialogue: 'src/games/chopperValley/dialogue.json',
}
type Book = keyof typeof files
const revision = (text: string) => createHash('sha256').update(text).digest('hex')
const failure = (status: number, message: string) => Object.assign(new Error(message), { status })

// Two fixed books, both local only. A second tab or an external text
// editor may have saved since the writer last reviewed the changes.
export function devStoryMiddleware(project: string) {
  const token = randomUUID()
  let queue = Promise.resolve()
  async function read(kind: Book) {
    const path = join(await realpath(project), files[kind])
    const stats = await lstat(path)
    if (!stats.isFile() || stats.nlink !== 1 || stats.size > limit || (await realpath(path)) !== path)
      throw failure(400, 'Expected a local Blackwood story file.')
    const text = await readFile(path, 'utf8')
    return { path, text, revision: revision(text), data: JSON.parse(text) as Story | Lines }
  }
  type Request = { revision: string; story?: unknown; changes?: unknown; dialogueRevision?: string }
  async function save(kind: Book, request: Request) {
    const pending = []
    // Validate both revisions before replacing either file. The teleplay
    // and the season editor share this queue and the same line checks.
    const combined = kind === 'story' && request?.dialogueRevision !== undefined
    const targets: Book[] = combined ? ['story', 'dialogue'] : [kind]
    for (const target of targets) {
      const book = await read(target)
      const expected = target === kind ? request?.revision : request.dialogueRevision
      if (book.revision !== expected)
        throw failure(409, `The ${target} changed on disk. Your draft is safe. Review the new version before saving.`)
      let data
      if (target === 'dialogue') {
        if (combined && !request.changes) continue
        try {
          data = patchLines(book.data as Lines, request.changes)
        } catch (error) {
          throw failure(400, error instanceof Error ? error.message : 'Invalid changes.')
        }
      } else {
        if (combined && !request.story) continue
        const problem = validateStory(request.story, book.data as Story)[0]
        if (problem) throw failure(400, problem.message)
        data = request.story
      }
      const text = JSON.stringify(data, null, 2) + '\n'
      if (Buffer.byteLength(text) > limit) throw failure(413, 'The story file is too large.')
      pending.push({ target, book, text, temp: book.path + '.' + randomUUID() + '.tmp' })
    }
    const result = { revision: request.revision, dialogueRevision: request.dialogueRevision }
    const written = []
    try {
      for (const { temp, text } of pending) await writeFile(temp, text, { flag: 'wx' })
      for (const item of pending) {
        const { book, temp, target, text } = item
        if ((await read(target)).revision !== book.revision) throw failure(409, `The ${target} changed during the save.`)
        await rename(temp, book.path)
        written.push(item)
        if (target === kind) result.revision = revision(text)
        else result.dialogueRevision = revision(text)
      }
    } catch (error) {
      for (const { target, book, text, temp } of written) {
        if ((await read(target)).revision !== revision(text)) continue
        await writeFile(temp, book.text, { flag: 'wx' })
        await rename(temp, book.path)
      }
      throw error
    } finally {
      for (const { temp } of pending) await unlink(temp).catch(() => {})
    }
    return result
  }
  return (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const endpoint = req.url?.split('?')[0]
    const kind = endpoint === '/__arcade/blackwood-story' ? 'story' :
      endpoint === '/__arcade/blackwood-dialogue' ? 'dialogue' : undefined
    if (!kind) {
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
        const { data, revision } = await read(kind)
        send(200, { [kind]: data, revision, token })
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
      const result = queue.then(() => save(kind, JSON.parse(Buffer.concat(chunks).toString('utf8'))))
      queue = result.then(
        () => {},
        () => {},
      )
      send(200, await result)
    })().catch((error) => {
      if (error.status) send(error.status, { error: error.message })
      else if (error instanceof SyntaxError) send(400, { error: 'The story contains invalid JSON.' })
      else send(500, { error: `Could not access ${files[kind]} in this checkout.` })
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

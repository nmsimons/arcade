import { checkedStory } from './validate.ts'
import { preview } from './preview.ts'
import type { Story } from './schema.ts'

export { preview }
export type { PreviewContext } from './preview.ts'

async function readBook(): Promise<Story> {
  const path = 'stories/blackwood.json'
  if (import.meta.env?.MODE === undefined) {
    // The simulation tests run directly in Node, without a web server.
    const url = new URL(/* @vite-ignore */ '../../../../public/' + path, import.meta.url)
    const module: string = 'node:fs/promises'
    const { readFile } = await import(/* @vite-ignore */ module)
    return JSON.parse(await readFile(url, 'utf8'))
  }
  if (preview) return preview.story
  const response = await fetch(import.meta.env.BASE_URL + path, { cache: 'no-cache' })
  if (!response.ok) throw Error('Unable to load the Blackwood story.')
  return response.json()
}

export const story = checkedStory(await readBook())

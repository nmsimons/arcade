import { checkedStory } from './validate.ts'
import type { Memories, StoryState } from './runtime.ts'
import type { Period, Story } from './schema.ts'

// A preview tab gets a frozen draft and an isolated in-memory day. Both
// its random key and its practice URL must match. Ordinary games always
// use the checked-in content, even on a development server.
export type PreviewContext = { resident?: { id: string; part: Period }; scene?: { key: string; state: StoryState }; memories?: Memories }
type Preview = PreviewContext & { story: Story; day: number }
function previewTab(): Preview | undefined {
  const params = new URLSearchParams(window.location.search)
  const key = params.get('draft')
  if (!key || !/^day-\d+$/.test(params.get('practice') ?? '')) return
  const copy = sessionStorage.getItem('blackwood-preview:' + key)
  if (copy) return JSON.parse(copy)
}
export const preview = import.meta.env?.DEV ? previewTab() : undefined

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

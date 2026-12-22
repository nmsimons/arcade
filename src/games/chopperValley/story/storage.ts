import type { PreviewContext } from './book.ts'
import { migrateStory, type Story } from './schema.ts'

export type Source = { token: string; revision: string; story: Story }
const url = '/__arcade/blackwood-story'
const draftKey = 'blackwood-story:unsaved'
type Draft = { revision: string; story: Story }

async function request(init?: RequestInit) {
  const response = await fetch(url, init)
  const data = await response.json()
  if (!response.ok) throw Error(data.error || 'Could not reach the development server.')
  return data
}

export async function loadSource(): Promise<Source> {
  const file = await request()
  return { ...file, story: migrateStory(file.story) as Story }
}

export async function writeSource({ token, revision }: Source, story: Story): Promise<Source> {
  const result = await request({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Blackwood-Session': token },
    body: JSON.stringify({ revision, story }),
  })
  return { token, revision: result.revision, story }
}

export function previousDraft(): Draft | undefined {
  try {
    const raw = sessionStorage.getItem(draftKey)
    if (raw) {
      const draft = JSON.parse(raw)
      return { ...draft, story: migrateStory(draft.story) as Story }
    }
  } catch {
    /* The editor works without web storage. */
  }
}

export function keepDraft(draft?: Draft) {
  try {
    if (draft) sessionStorage.setItem(draftKey, JSON.stringify(draft))
    else sessionStorage.removeItem(draftKey)
    return true
  } catch {
    return false
  }
}

export function exportDraft(story: Story) {
  const a = document.createElement('a')
  a.download = 'blackwood-draft.json'
  a.href = URL.createObjectURL(new Blob([JSON.stringify(story, null, 2) + '\n'], { type: 'application/json' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

export function rehearse(story: Story, day: number, context: PreviewContext = {}) {
  const tab = window.open('about:blank', '_blank')
  if (!tab) throw Error('Allow a new tab to play this day.')
  try {
    tab.opener = null
    const draft = crypto.randomUUID()
    tab.sessionStorage.removeItem(draftKey)
    tab.sessionStorage.setItem('blackwood-preview:' + draft, JSON.stringify({ story, day, ...context }))
    tab.location.replace(
      import.meta.env.BASE_URL + 'chopper-valley/blackwood?practice=day-' + day + '&draft=' + draft,
    )
  } catch {
    tab.close()
    throw Error('Allow session storage to try a draft in a separate tab.')
  }
}

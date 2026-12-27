import { markEdits, reopenSeason, seasonBook } from './edition.ts'
import { story as base, type PreviewContext } from './book.ts'
import { migrateStory, type Story } from './schema.ts'

export type Source = { token: string; revision: string; story: Story; dialogueRevision?: string; original: Story }
const url = '/__arcade/blackwood-story'
const classic = new URLSearchParams(location.search).has('classic')
const draftKey = classic ? 'blackwood-story:unsaved' : 'blackwood-summer:unsaved'
const reference = classic ? undefined : seasonBook(base)
type Draft = { revision: string; story: Story }

async function request(init?: RequestInit, endpoint = url) {
  const response = await fetch(endpoint, init)
  const data = await response.json()
  if (!response.ok) throw Error(data.error || 'Could not reach the development server.')
  return data
}

export async function loadSource(): Promise<Source> {
  const [file, lines] = await Promise.all([request(), classic ? null : request(undefined, '/__arcade/blackwood-dialogue')])
  const original = migrateStory(file.story) as Story
  if (!lines) return { ...file, original, story: original }
  const story = { ...reopenSeason(original.summer, reference!), dialogue: lines.dialogue }
  return { ...file, original, story, dialogueRevision: lines.revision }
}

export const draftRevision = (source: Source) => source.revision + (source.dialogueRevision ? ':' + source.dialogueRevision : '')

export async function writeSource(source: Source, story: Story): Promise<Source> {
  const { token, revision, dialogueRevision } = source
  const changes: Record<string, string> = {}
  for (const [group, lines] of Object.entries(story.dialogue ?? {}))
    for (const [key, value] of Object.entries(lines))
      if (source.story.dialogue?.[group][key] !== value) changes[group + '.' + key] = value
  const different = JSON.stringify({ ...story, dialogue: undefined }) !==
    JSON.stringify({ ...source.story, dialogue: undefined })
  const original = !different ? source.original : reference ?
    { ...source.original, summer: markEdits(story, reference) } : story
  const result = await request({
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Blackwood-Session': token },
    body: JSON.stringify({ revision, dialogueRevision, story: different ? original : undefined,
      changes: Object.keys(changes).length ? changes : undefined }),
  })
  return { ...source, ...result, original, story }
}

export function previousDraft(current: Story): Draft | undefined {
  try {
    const raw = sessionStorage.getItem(draftKey)
    if (raw) {
      const draft = JSON.parse(raw)
      const story = migrateStory(draft.story) as Story
      // Keep a recoverable draft readable when another editor has added lines.
      if (current.dialogue && story.dialogue) {
        for (const [group, lines] of Object.entries(current.dialogue))
          story.dialogue[group] = { ...lines, ...story.dialogue[group] }
      }
      return { ...draft, story }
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
    if (reference && day <= reference.days.length)
      story = { ...base, summer: markEdits(story, reference), dialogue: story.dialogue }
    tab.sessionStorage.setItem('blackwood-preview:' + draft, JSON.stringify({ story, day, ...context }))
    tab.location.replace(
      import.meta.env.BASE_URL + 'chopper-valley/blackwood?practice=day-' + day + '&draft=' + draft,
    )
  } catch {
    tab.close()
    throw Error('Allow session storage to try a draft in a separate tab.')
  }
}

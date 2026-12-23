import type { Memories } from './runtime.ts'
import type { Period, Story } from './schema.ts'

// A preview tab gets a frozen draft and an isolated in-memory day. Both
// its random key and its practice URL must match. Ordinary games always
// use the checked-in content, even on a development server.
export type PreviewContext = { resident?: { id: string; part: Period }; memories?: Memories }
type Preview = PreviewContext & { story: Story; day: number }
function previewTab(): Preview | undefined {
  const params = new URLSearchParams(window.location.search)
  const key = params.get('draft')
  if (!key || !/^day-\d+$/.test(params.get('practice') ?? '')) return
  const copy = sessionStorage.getItem('blackwood-preview:' + key)
  if (copy) return JSON.parse(copy)
}
export const preview = import.meta.env?.DEV ? previewTab() : undefined

import { readFileSync } from 'node:fs'

// Assert what the player should read against the authored script. Wording
// can change independently of input, branch selection and presentation.
export const book = JSON.parse(
  readFileSync(new URL('../../../public/stories/blackwood.json', import.meta.url), 'utf8'),
)
export const storyEvent = (id) => book.events.find((e) => e.id === id)

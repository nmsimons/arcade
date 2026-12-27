import lines from './dialogue.json' with { type: 'json' }
import { preview } from './story/preview.ts'

// A rehearsal can hear unsaved dialogue without writing the game's script.
const dialogue = (preview?.story.dialogue ?? lines) as typeof lines
export default dialogue

import { tunnel } from './blackwood.ts'
import { pitches } from './cliffRoutes.ts'
import type { Runs } from './runs.ts'
import type { sceneryBlocks } from './sceneryBlocks.ts'

export type Scenery = ReturnType<typeof sceneryBlocks>

// Shared keys keep an object's pieces together during a foreground fade.
// These particular objects also participate in live camera and cliff tests.
export const liveSceneryKeys: object[] = [tunnel, ...pitches]

export function readScenery(index: string, data: Scenery['data']) {
  type StoredPart = Omit<Scenery['parts'][number], 'key' | 'facade' | 'xyz'> & { group: number }
  const { blocks, water, parts, length } = JSON.parse(index) as
    Pick<Scenery, 'blocks' | 'water'> & { parts: StoredPart[]; length: number }
  if (!length || data.length !== length || length % 15) throw Error('Incomplete scenery')
  const keys = [...liveSceneryKeys]
  const objects = parts.map(({ group, ...part }) => {
    const { first, end } = part
    const xyz = new Float32Array((end - first) * 3)
    for (let i = first * 5, j = 0; i < end * 5; i += 5) {
      xyz[j++] = data[i]
      xyz[j++] = data[i + 1]
      xyz[j++] = data[i + 2]
    }
    return { ...part, xyz, key: keys[group] ??= {}, facade: undefined }
  })
  function restore(runs: Runs) {
    // Bounds may contain infinity for the projected tunnel backdrop. The
    // index carries each float's exact bit pattern through JSON.
    runs.bounds = new Float32Array(Uint32Array.from(runs.bounds).buffer)
    runs.banks = Uint8Array.from(runs.banks)
  }
  for (const block of blocks) for (const cell of block.cells) {
    restore(cell.runs)
    for (const list of cell.lists) if (list) restore(list.runs)
    if (cell.distant) restore(cell.distant.runs)
    if (cell.crops) restore(cell.crops.runs)
  }
  return { data, blocks, water, parts: objects } satisfies Scenery
}

export async function loadScenery(signal: AbortSignal) {
  const open = async (file: string) => {
    const response = await fetch('/scenery/' + file + '.gz', { signal })
    if (!response.ok || !response.body) throw Error('Missing scenery')
    return new Response(response.body.pipeThrough(new DecompressionStream('gzip')))
  }
  const [index, payload] = await Promise.all([
    open('blocks').then(r => r.text()), open('vertices').then(r => r.arrayBuffer()),
  ])
  return readScenery(index, new Float32Array(payload))
}

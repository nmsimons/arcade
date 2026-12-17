import { levelProblems } from './level.ts'
import { collectLevelFiles, decodeLevelFile, decodeLevelManifest, orderLevelFiles } from './levelCollection.ts'
import type { LevelCatalog, LevelFile } from './levelCollection.ts'
import { checkCollectionSize, readInBatches, readLevelResponse } from './levelLimits.ts'
export * from './levelCollection.ts'

export function playableLevelFile(file: LevelFile) {
  const problems = levelProblems(file.level)
  if (problems.length) throw new Error(problems.join(' '))
  return file
}
/** Public assets are fetched afresh, never imported into the JavaScript bundle. */
export async function loadLevelCatalog(base: string, fetchFile: typeof fetch = fetch, assetPath = 'levels/jumping/'): Promise<LevelCatalog> {
  const root = `${base.replace(/\/?$/, '/')}${assetPath}`
  let bytes = 0
  const read = async (path: string) => {
    checkCollectionSize(bytes, 0)
    const response = await fetchFile(root + path, { cache: 'no-store' })
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      throw new Error(`Could not load ${path} (HTTP ${response.status}).`)
    }
    return readLevelResponse(response, count => { bytes += count; checkCollectionSize(bytes, 0) })
  }
  const manifest = decodeLevelManifest(await read('index.json')), files = manifest.levels
  const result = collectLevelFiles(await readInBatches(files, async fileName => {
    const sourceText = await read(encodeURIComponent(fileName))
    return playableLevelFile({ fileName, level: decodeLevelFile(sourceText), sourceText })
  }), files)
  return { ...result, files: orderLevelFiles(result.files, manifest) }
}

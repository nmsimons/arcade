// The music studio's side of the development server's music files (scripts/dev-music.ts).
import type { Library, LibraryKind, LibraryEntry, PatchFile, KitFile, SongFile } from './musicLibrary.ts'

const ENDPOINT = '/__arcade/music'
let token: Promise<string> | null = null

async function call<T>(body: Record<string, unknown>): Promise<T> {
  token ??= fetch(ENDPOINT, { cache: 'no-store' }).then(async response => {
    if (!response.ok) throw new Error((await response.json().catch(() => null))?.error ?? 'The music library needs the local dev server.')
    return (await response.json()).token as string
  })
  const response = await fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Arcade-Music-Token': await token }, body: JSON.stringify(body) })
  const result = await response.json().catch(() => ({ error: 'The dev server did not answer.' }))
  if (!response.ok) {
    if (response.status === 403) token = null
    throw Object.assign(new Error(result.error ?? 'That did not work.'), { status: response.status })
  }
  return result as T
}

export const listMusic = () => call<Library>({ method: 'list' })
type Data<K extends LibraryKind> = K extends 'songs' ? SongFile : K extends 'patches' ? PatchFile : KitFile
/** Write a file under its name. `file` is the file it was opened from, if any (renaming moves it). A name another
 * file already has is refused with status 409 unless `overwrite`. */
export const writeMusic = <K extends LibraryKind>(kind: K, data: Data<K>, file: string | null, overwrite = false) =>
  call<LibraryEntry<Data<K>>>({ method: 'write', kind, data, file, overwrite })
export const deleteMusic = (kind: LibraryKind, file: string) => call<null>({ method: 'delete', kind, file })

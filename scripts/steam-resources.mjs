import { cpSync, mkdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

export function steamLibrary(platform) {
  const library = {
    win32: 'win64/steam_api64.dll',
    darwin: 'osx/libsteam_api.dylib',
    linux: 'linux64/libsteam_api.so',
  }[platform]
  if (!library) throw Error('Unsupported Steam platform.')
  return join('redistributable_bin', library)
}

// Only the redistributable for this target belongs in an opt-in Steam
// package. Never include the SDK tree, steam_appid.txt or upload credentials.
export function stageSteam({ sdk, target, modules, output }) {
  if (!sdk) throw Error('Set STEAMWORKS_SDK to the SDK directory containing redistributable_bin.')
  const redistributable = steamLibrary(target.platform)
  const source = resolve(sdk, redistributable)
  if (!statSync(source, { throwIfNoEntry: false })?.isFile()) throw Error('Missing Steamworks ' + redistributable)
  const folder = join(output, 'steam')
  mkdirSync(folder)
  cpSync(source, join(folder, redistributable))
  for (const name of ['steamworks-ffi-node', 'koffi', '@koromix/koffi-' + target.platform + '-' + target.arch]) {
    const from = join(modules, name)
    const to = join(folder, 'node_modules', name)
    const files = name === 'steamworks-ffi-node' ? ['LICENSE', 'package.json', 'dist']
      : name === 'koffi' ? ['LICENSE.txt', 'package.json', 'index.cjs', 'src/koffi']
      : ['.']
    for (const file of files) cpSync(join(from, file), join(to, file), { recursive: true })
  }
  return folder
}

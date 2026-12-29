import { createRequire } from 'node:module'
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { desktopTarget } from '../../desktop/packaging.mjs'
import { steamConfigs } from '../steam-config.mjs'
import { steamLibrary } from '../steam-resources.mjs'

const root = resolve(import.meta.dirname, '../..')
const product = JSON.parse(readFileSync(join(root, 'release/products/chopper-valley.json')))

// Validate both packages before touching the output. This creates a local
// SteamPipe directory only. It never authenticates, uploads or changes a branch.
export function stageDepots({ packages, output, appId, windowsDepot, linuxDepot, branch }) {
  const files = steamConfigs({ appId, windowsDepot, linuxDepot, branch, product: product.id })
  if (!output || existsSync(output)) throw Error('Choose a new staging directory.')
  const { extractFile } = createRequire(join(root, 'desktop/package.json'))('@electron/asar')
  let source
  const packagesToCopy = ['win32', 'linux'].map(platform => {
    const target = desktopTarget(product, platform, 'x64')
    const directory = join(packages, target.directory)
    const resources = join(directory, 'resources')
    const release = JSON.parse(extractFile(join(resources, 'app.asar'), 'renderer-chopper-valley/release.json'))
    if (release.product !== product.id || release.executable !== product.executable ||
        release.steamAppId !== Number(appId) || !release.version || !release.commit) {
      throw Error('Expected a Chopper Valley Steam package for this App ID on ' + platform)
    }
    if (source && (source.version !== release.version || source.commit !== release.commit)) {
      throw Error('Use the same commit and version for both Steam depots.')
    }
    source = release
    const modules = join(resources, 'steam/node_modules')
    const native = join(modules, '@koromix/koffi-' + platform + '-x64')
    for (const file of [join(directory, target.executable), join(resources, 'steam', steamLibrary(platform)),
      join(modules, 'steamworks-ffi-node/package.json'), join(modules, 'steamworks-ffi-node/dist/index.js'),
      join(modules, 'koffi/index.cjs'), join(modules, 'koffi/src/koffi/index.cjs'),
      join(native, 'index.js'), join(native, platform + '_x64', 'koffi.node')]) {
      if (!statSync(file, { throwIfNoEntry: false })?.isFile()) throw Error('Missing Steam release file ' + file)
    }
    if (readdirSync(directory, { recursive: true }).some(p => /(^|[/\\])steam_appid\.txt$/i.test(p))) {
      throw Error('Remove developer steam_appid.txt from the package.')
    }
    return [directory, platform + '-x64']
  })
  mkdirSync(output, { recursive: true })
  for (const [directory, platform] of packagesToCopy) {
    cpSync(directory, join(output, 'content', platform), { recursive: true, errorOnExist: true, force: false })
  }
  const scripts = join(output, 'scripts')
  mkdirSync(scripts)
  for (const [name, text] of Object.entries(files)) writeFileSync(join(scripts, name), text, { flag: 'wx' })
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [output, appId, windowsDepot, linuxDepot, branch] = process.argv.slice(2)
  if (!output) throw Error('Usage: npm run stage:chopper:steam -- OUTPUT APP_ID WINDOWS_DEPOT LINUX_DEPOT [BETA_BRANCH]')
  stageDepots({ packages: join(root, 'desktop/out'), output, appId, windowsDepot, linuxDepot, branch })
}

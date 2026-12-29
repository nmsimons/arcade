import { packager } from '@electron/packager'
import { basename, join, resolve } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { stageSteam } from '../scripts/steam-resources.mjs'
import { desktopRuntime, desktopTarget, macSigningOptions } from './packaging.mjs'

const chopper = process.env.ARCADE_PRODUCT === 'chopper-valley'
const renderer = chopper ? 'renderer-chopper-valley' : 'renderer'
const product = JSON.parse(readFileSync(join(import.meta.dirname, renderer, 'release.json'), 'utf8'))
if (product.product !== (chopper ? 'chopper-valley' : 'arcade')) throw Error('Incorrect renderer product.')
const runtime = desktopRuntime(product.product, process.argv.includes('--stable'))
const pc = chopper && ['win32', 'linux'].find(platform => process.argv.includes('--' + platform))
const target = pc ? desktopTarget(product, pc, 'x64') : desktopTarget(product)
const temporary = resolve(import.meta.dirname, '../.local/desktop-packager')
mkdirSync(temporary, { recursive: true })

const staging = chopper && product.steamAppId && mkdtempSync(join(temporary, 'resources-'))
try {
  const steam = staging && stageSteam({ sdk: process.env.STEAMWORKS_SDK, target, modules: join(import.meta.dirname, 'node_modules'), output: staging })
  await packager({
    dir: import.meta.dirname,
    out: join(import.meta.dirname, 'out', runtime.subdirectory),
    electronVersion: runtime.version,
    ...(chopper && { icon: resolve(import.meta.dirname, '../release/products/chopper-valley/icon') }),
    arch: target.arch, platform: target.platform,
    ...(chopper && target.platform === 'win32' && {
      win32metadata: { FileDescription: product.name, ProductName: product.name, InternalName: product.executable },
    }),
    name: target.name,
    tmpdir: temporary,
    asar: true, overwrite: true,
    // Packager also uses the Mac executable name for CFBundleDisplayName.
    executableName: target.platform === 'darwin' ? basename(target.executable) : product.executable,
    extraResource: steam ? [steam] : [],
    appBundleId: runtime.bundleId,
    appCategoryType: 'public.app-category.games',
    ...macSigningOptions(target.platform),
    ignore: [
      // Chopper Valley bundles its renderer. Optional Steam libraries are
      // staged separately, so keep the entire development tree out of ASAR.
      chopper ? /^\/(?:renderer|node_modules)(?:\/|$)/ : /^\/renderer-chopper-valley(?:\/|$)/,
      /^\/plist-compat(?:\/|$)/, /^\/out(?:\/|$)/, /^\/package(?:-lock\.json|\.mjs)$/,
      /^\/(?:packaging|windows-archive)\.mjs$/,
    ],
  })
} finally {
  if (staging) rmSync(staging, { recursive: true, force: true })
}

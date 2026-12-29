import { execFileSync } from 'node:child_process'
import { closeSync, copyFileSync, mkdirSync, openSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { desktopTarget } from '../desktop/packaging.mjs'
import { createWindowsArchive } from '../desktop/windows-archive.mjs'

const root = resolve(import.meta.dirname, '..')
const chopper = process.argv[2] === 'chopper-valley'
const product = JSON.parse(readFileSync(join(root, 'desktop', chopper ? 'renderer-chopper-valley' : 'renderer', 'release.json'), 'utf8'))
const packages = join(root, 'desktop/out')
const downloads = join(packages, chopper ? 'chopper-downloads' : 'downloads')
mkdirSync(downloads, { recursive: true })
const targets = chopper && process.argv.includes('--pc')
  ? ['win32', 'linux'].map(os => desktopTarget(product, os, 'x64')) : [desktopTarget(product)]
for (const target of targets) {
  // Keep the existing Steam artifact contract; tar preserves mode bits and links.
  const bundle = join(packages, `${product.product}-${target.platform}-${target.arch}.tar.gz`)
  execFileSync('tar', ['-czf', bundle, '-C', packages, target.directory], { stdio: 'inherit' })
  const archive = join(downloads, target.download)
  if (target.platform === 'win32') {
    if (process.platform === 'win32') createWindowsArchive(join(packages, target.directory), archive)
    else {
      // A fresh stream avoids retaining obsolete entries when rebuilding.
      const fd = openSync(archive, 'w')
      try { execFileSync('zip', ['-q', '-r', '-', target.directory], { cwd: packages, stdio: ['ignore', fd, 'inherit'] }) }
      finally { closeSync(fd) }
    }
  } else if (target.platform === 'linux') {
    copyFileSync(bundle, archive)
  } else if (process.env.ARCADE_MAC_SIGNED === '1') {
    const app = join(packages, target.directory, `${target.name}.app`)
    execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' })
    execFileSync('xcrun', ['stapler', 'validate', app], { stdio: 'inherit' })
    execFileSync('spctl', ['--assess', '--type', 'execute', '--verbose=2', app], { stdio: 'inherit' })
    execFileSync('ditto', ['-c', '-k', '--sequesterRsrc', '--keepParent', app, archive], { stdio: 'inherit' })
  }
}

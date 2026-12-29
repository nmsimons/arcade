import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { steamAppId } from '../desktop/steam.mjs'
import { desktopRuntime } from '../desktop/packaging.mjs'

const action = process.argv[2], root = resolve(import.meta.dirname, '..')
const id = process.argv[3] ?? 'arcade'
const stable = process.argv.includes('--stable')
const runtime = desktopRuntime(id, stable)
const chopper = id === 'chopper-valley'
const renderer = chopper ? 'renderer-chopper-valley' : 'renderer'
const environment = { ...process.env, ARCADE_PRODUCT: id }
if (action === 'test' && chopper) environment.ARCADE_TEST_STABLE = stable ? '1' : '0'
if (!['build', 'dev', 'package', 'test'].includes(action)) throw new Error('Expected build, dev, package, or test.')
function run(script, args = [], cwd = root, env = process.env) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}
if (action !== 'test') {
  const steam = chopper ? steamAppId(process.env.CHOPPER_STEAM_APP_ID) : undefined
  if (steam && process.argv.includes('--pc')) throw Error('The two-platform bundle is offline only. Package Steam builds on each target OS for native dependencies.')
  const { version } = JSON.parse(readFileSync(resolve(root, 'desktop/package.json'), 'utf8'))
  const tagPrefix = 'refs/tags/desktop-v'
  if (process.env.GITHUB_REF?.startsWith(tagPrefix) && process.env.GITHUB_REF.slice(tagPrefix.length) !== version) throw new Error('The desktop release tag must match desktop/package.json version.')
  if (!chopper) run(resolve(root, 'scripts/jumping-levels.mjs'), ['index'])
  run(resolve(root, 'node_modules/typescript/bin/tsc'), ['-b'])
  run(resolve(root, 'node_modules/vite/bin/vite.js'), ['build', '--mode', chopper ? id : 'desktop'])
  if (chopper) {
    const { bakeScenery } = await import('./chopper-valley/bake.mjs')
    bakeScenery(resolve(root, 'desktop', renderer))
  }
  const product = JSON.parse(readFileSync(resolve(root, 'release/products', id + '.json'), 'utf8'))
  const commit = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' })
  writeFileSync(resolve(root, 'desktop', renderer, 'release.json'), JSON.stringify({
    product: product.id, name: product.name, startPath: product.startPath, executable: product.executable,
    version, steamAppId: steam, commit: commit.status === 0 ? commit.stdout.trim() : null,
  }, null, 2) + '\n')
}
const electron = resolve(root, 'desktop/node_modules', runtime.dependency, 'cli.js')
const needsDevelopmentElectron = action === 'dev' || action === 'package'
  || action === 'test' && !stable && environment.ARCADE_TEST_PACKAGED !== '1' && !environment.ARCADE_TEST_EXECUTABLE
if (needsDevelopmentElectron && !existsSync(electron)) throw new Error('Install desktop dependencies first: npm ci --prefix desktop')
if (action === 'dev') run(electron, ['.'], resolve(root, 'desktop'), environment)
if (action === 'package') {
  const packages = chopper && process.argv.includes('--pc') ? [['--win32'], ['--linux']] : [[]]
  for (const args of packages) run(resolve(root, 'desktop/package.mjs'), stable ? [...args, '--stable'] : args, resolve(root, 'desktop'), environment)
}
if (action === 'test') run(resolve(root, 'node_modules/@playwright/test/cli.js'), ['test', '--config=playwright.desktop.config.mjs', chopper ? 'chopper.spec.mjs' : 'app.spec.mjs'], root, environment)

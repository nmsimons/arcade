// Optional single-file copy for a laptop without the Arcade dev server.
// The same page, script and draft format are used on and off the network.
import { build } from 'vite'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'

const source = name => fileURLToPath(new URL(name, import.meta.url))
const target = resolve(process.argv[2] ?? '.local/teleplay/output/Chopper-Valley-Season-1.html')
const result = await build({
  configFile: false, publicDir: false, logLevel: 'error',
  build: {
    write: false,
    lib: { entry: source('editor.mjs'), name: 'TheTurnoff', formats: ['iife'] },
  },
})
const bundle = result[0].output.find(entry => entry.type === 'chunk')
const html = await readFile(source('index.html'), 'utf8')
const css = await readFile(source('desk.css'), 'utf8')
const page = html
  .replace('<link rel="stylesheet" href="./desk.css">', () => '<style>\n' + css + '\n</style>')
  .replace('<script type="module" src="./editor.mjs"></script>', () =>
    '<script>\n' + bundle.code.replace(/<\/script/gi, '<\\/script') + '\n</script>')
await mkdir(dirname(target), { recursive: true })
await writeFile(target, page)
console.log(target)

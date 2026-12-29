// Regenerate the checked-in desktop icons on macOS with librsvg installed.
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const base = resolve(import.meta.dirname, '../../release/products/chopper-valley/icon')
const render = n => execFileSync('rsvg-convert', ['-w', String(n), base + '.svg'])
writeFileSync(base + '.png', render(256))

// Each ICO directory entry points at a complete PNG. Width zero denotes 256.
const sizes = [16, 24, 32, 48, 64, 128, 256]
const pngs = sizes.map(render)
const header = Buffer.alloc(6 + 16 * sizes.length)
header.writeUInt16LE(1, 2)
header.writeUInt16LE(sizes.length, 4)
let offset = header.length
for (const [i, data] of pngs.entries()) {
  const at = 6 + i * 16
  header[at] = header[at + 1] = sizes[i] % 256
  header.writeUInt16LE(1, at + 4)
  header.writeUInt16LE(32, at + 6)
  header.writeUInt32LE(data.length, at + 8)
  header.writeUInt32LE(offset, at + 12)
  offset += data.length
}
writeFileSync(base + '.ico', Buffer.concat([header, ...pngs]))

const temp = mkdtempSync(join(tmpdir(), 'chopper-icon-'))
try {
  const dir = join(temp, 'Chopper.iconset')
  mkdirSync(dir)
  for (const size of [16, 32, 128, 256, 512]) {
    const name = join(dir, 'icon_' + size + 'x' + size)
    writeFileSync(name + '.png', render(size))
    writeFileSync(name + '@2x.png', render(2 * size))
  }
  execFileSync('iconutil', ['-c', 'icns', dir, '-o', base + '.icns'])
} finally { rmSync(temp, { recursive: true, force: true }) }

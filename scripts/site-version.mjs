import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

function releaseLine(version) {
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(version)
  if (!match) throw new Error(`Expected a stable site version, got ${version}`)
  return match.slice(1).map(BigInt)
}

// Run inside the production deploy lock, after checkout has fetched all tags.
export function siteVersion(base, cwd = process.cwd()) {
  const [major, minor, patch] = releaseLine(base)
  if (patch !== 0n) throw new Error('The package version must start a release line at patch zero.')
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  const tag = git('tag', '--list', 'site-v*', '--sort=-version:refname').split('\n')[0]
  if (!tag) return base

  const latest = tag.slice('site-v'.length)
  const [lastMajor, lastMinor, lastPatch] = releaseLine(latest)
  const previous = git('rev-parse', `refs/tags/${tag}^{commit}`)
  if (previous === git('rev-parse', 'HEAD')) return latest
  // A slower run can finish validation after a newer commit is already live.
  git('merge-base', '--is-ancestor', previous, 'HEAD')
  if (major > lastMajor || (major === lastMajor && minor > lastMinor)) return base
  if (major !== lastMajor || minor !== lastMinor) throw new Error(`Cannot release ${base} after ${latest}`)
  return `${major}.${minor}.${lastPatch + 1n}`
}

export function stampVersion(html, base, version) {
  const preview = `<meta name="site-version" content="${base}-preview"`
  if (html.split(preview).length !== 2) throw new Error('Expected one matching site version in the validated build.')
  return html.replace(preview, `<meta name="site-version" content="${version}"`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { version: base } = JSON.parse(readFileSync('package.json', 'utf8'))
  const version = siteVersion(base)
  const path = 'dist/web/index.html'
  writeFileSync(path, stampVersion(readFileSync(path, 'utf8'), base, version))
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`)
  console.log(`Prepared site v${version}`)
}

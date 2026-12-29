import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Exact allowlists. Shared code, other game assets, dependencies,
// and the workflow/classifier itself always require the full suite.
const homepagePaths = new Set([
  'src/arcade/ArcadeMenu.tsx',
  'src/arcade/arcade.css',
  'public/arcade-logo.svg',
  'public/favicon.svg',
])

const storyPaths = new Set([
  'public/stories/blackwood.json',
  'src/games/chopperValley/dialogue.json',
])

export function classifyChanges(changes) {
  if (!changes.length || changes.some(change => change.status !== 'M')) return 'full'
  if (changes.every(({ path }) => homepagePaths.has(path))) return 'homepage'
  if (changes.every(({ path }) => storyPaths.has(path))) return 'story'
  return 'full'
}

export function scopeFromRuns(runs, { cwd = process.cwd(), head = 'HEAD' } = {}) {
  // Comparing only the last push would let an unvalidated game change ride along
  // with a later content edit. Compare with a successful ancestor instead.
  const baseline = runs.find(run => run.conclusion === 'success' && run.event === 'push'
    && run.head_branch === 'main' && /^[a-f0-9]{40}$/.test(run.head_sha ?? '')
    && spawnSync('git', ['merge-base', '--is-ancestor', run.head_sha, head], { cwd }).status === 0)
  if (!baseline) return { scope: 'full', reason: 'No successful deployment ancestor was found.' }
  const base = baseline.head_sha
  const fields = execFileSync('git', ['diff', '--no-ext-diff', '--no-renames', '--name-status', '-z', base, head, '--'],
    { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\0')
  fields.pop()
  if (fields.length % 2) throw new Error('Unexpected Git diff output.')
  const changes = []
  for (let i = 0; i < fields.length; i += 2) changes.push({ status: fields[i], path: fields[i + 1] })
  const scope = classifyChanges(changes)
  const reason = {
    story: 'Only Blackwood story, mission or dialogue data changed since the last successful run.',
    homepage: 'Only existing homepage presentation files changed since the successful deployment.',
    full: 'The complete diff needs full validation (or contains no changes).',
  }[scope]
  return { scope, base, changes, reason }
}

export async function deploymentScope({ repository, token, apiUrl = 'https://api.github.com', request = fetch, cwd, head, desktop = false } = {}) {
  try {
    if (!repository || !token) throw new Error('GitHub API credentials are unavailable.')
    const repo = repository.split('/').map(encodeURIComponent).join('/')
    const workflow = desktop ? 'desktop-build.yml' : 'azure-static-web-apps-agreeable-glacier-048815c10.yml'
    // The filtered runs endpoint can lag recent deployments. Read recent runs
    // and select successful main pushes locally, including the ancestry check.
    const url = `${apiUrl}/repos/${repo}/actions/workflows/${workflow}/runs?per_page=100`
    const response = await request(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error(`Workflow history returned HTTP ${response.status}.`)
    const { workflow_runs: runs } = await response.json()
    if (!Array.isArray(runs)) throw new Error('Workflow history is unavailable.')
    const result = scopeFromRuns(runs, { cwd, head })
    if (desktop && result.scope === 'homepage')
      return { ...result, scope: 'full', reason: 'Desktop builds only shorten testing for Blackwood content.' }
    return result
  } catch {
    // An API outage, missing Git history or unknown diff must never skip tests.
    return { scope: 'full', reason: 'Could not establish a verified deployment baseline; using full validation.' }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await deploymentScope({
    desktop: process.argv.includes('--desktop'),
    repository: process.env.GITHUB_REPOSITORY,
    token: process.env.GH_TOKEN,
    apiUrl: process.env.GITHUB_API_URL,
    head: process.env.GITHUB_SHA || 'HEAD',
  })
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `scope=${result.scope}\n`)
  const summary = `## ${result.scope === 'full' ? 'Full' : 'Fast ' + result.scope} deployment checks\n\n${result.reason}\n`
    + (result.base ? `\nBaseline: \`${result.base}\`\n` : '')
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
  console.log(summary)
}

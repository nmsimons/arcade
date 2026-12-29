import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { classifyChanges, deploymentScope, scopeFromRuns } from '../scripts/deploy-scope.mjs'

function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'arcade-deploy-scope-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
  const write = (path, value) => { mkdirSync(dirname(join(cwd, path)), { recursive: true }); writeFileSync(join(cwd, path), value) }
  const commit = () => { git('add', '.'); git('commit', '-m', 'fixture'); return git('rev-parse', 'HEAD') }
  git('init', '--initial-branch=main')
  git('config', 'user.name', 'Deployment test')
  git('config', 'user.email', 'deployment-test@example.invalid')
  write('src/arcade/ArcadeMenu.tsx', 'original menu')
  write('src/arcade/arcade.css', 'original style')
  write('src/games/example.ts', 'original game')
  write('public/stories/blackwood.json', '{}')
  write('src/games/chopperValley/dialogue.json', '{}')
  const base = commit()
  const successfulRun = { head_sha: base, conclusion: 'success', event: 'push', head_branch: 'main' }
  return { cwd, git, write, commit, successfulRun }
}

test('only modifications to the explicit homepage allowlist qualify', () => {
  for (const path of ['src/arcade/ArcadeMenu.tsx', 'src/arcade/arcade.css', 'public/arcade-logo.svg', 'public/favicon.svg']) {
    assert.equal(classifyChanges([{ status: 'M', path }]), 'homepage')
    for (const status of ['A', 'D', 'T', 'R100']) assert.equal(classifyChanges([{ status, path }]), 'full')
  }
  for (const path of ['src/accounts/accounts.css', 'src/index.css', 'src/arcade/games.ts', 'src/games/example.ts',
    'public/levels/jumping/00.json', 'package-lock.json', 'vite.config.ts', '.github/workflows/deploy.yml',
    'scripts/deploy-scope.mjs', 'tests/browser/homepage.spec.mjs', 'src/arcade/arcade.css\nother-path']) {
    assert.equal(classifyChanges([{ status: 'M', path: 'src/arcade/arcade.css' }, { status: 'M', path }]), 'full', path)
  }
  assert.equal(classifyChanges([]), 'full')
})

test('homepage changes since a successful deployment use the fast path', t => {
  const repo = repository(t)
  repo.write('src/arcade/arcade.css', 'new layout')
  repo.write('src/arcade/ArcadeMenu.tsx', 'new slogan')
  repo.commit()
  assert.equal(scopeFromRuns([repo.successfulRun], repo).scope, 'homepage')
})

test('a homepage follow-up cannot bypass an earlier unvalidated game change', t => {
  const repo = repository(t)
  repo.write('src/games/example.ts', 'untested game change')
  const gameSha = repo.commit()
  repo.write('src/arcade/arcade.css', 'safe follow-up')
  repo.commit()
  for (const conclusion of ['failure', null, 'cancelled']) {
    const runs = [{ ...repo.successfulRun, head_sha: gameSha, conclusion }, repo.successfulRun]
    const result = scopeFromRuns(runs, repo)
    assert.equal(result.scope, 'full')
    assert.equal(result.base, repo.successfulRun.head_sha)
  }
})

test('renaming an allowed file is not a presentation-only modification', t => {
  const repo = repository(t)
  repo.git('mv', 'src/arcade/arcade.css', 'src/arcade/moved.css')
  repo.commit()
  assert.equal(scopeFromRuns([repo.successfulRun], repo).scope, 'full')
})

test('a successful deployment from a different history cannot approve this one', t => {
  const repo = repository(t)
  repo.git('switch', '-c', 'other-history')
  repo.write('src/games/example.ts', 'other game change')
  const unrelated = repo.commit()
  repo.git('switch', 'main')
  repo.write('src/arcade/arcade.css', 'new layout')
  repo.commit()
  assert.equal(scopeFromRuns([{ ...repo.successfulRun, head_sha: unrelated }], repo).scope, 'full')
  assert.equal(scopeFromRuns([{ ...repo.successfulRun, event: 'pull_request' }], repo).scope, 'full')
  assert.equal(scopeFromRuns([{ ...repo.successfulRun, head_branch: 'feature' }], repo).scope, 'full')
  assert.equal(scopeFromRuns([{ ...repo.successfulRun, head_sha: '--help' }], repo).scope, 'full')
})

test('missing or failed deployment history falls back to full validation', async () => {
  assert.equal((await deploymentScope()).scope, 'full')
  for (const request of [async () => { throw new Error('offline') },
    async () => ({ ok: false, status: 403 }), async () => ({ ok: true, json: async () => ({}) }),
    async () => ({ ok: true, json: async () => ({ workflow_runs: [] }) })]) {
    assert.equal((await deploymentScope({ repository: 'owner/repo', token: 'test-only', request })).scope, 'full')
  }
})


test('recent mixed workflow history selects a successful main deployment locally', async t => {
  const repo = repository(t)
  repo.write('src/arcade/arcade.css', 'new layout')
  const current = repo.commit()
  const runs = [
    { ...repo.successfulRun, head_sha: current, conclusion: null },
    { ...repo.successfulRun, head_sha: current, event: 'pull_request', head_branch: 'feature' },
    repo.successfulRun,
  ]
  const result = await deploymentScope({ ...repo, repository: 'owner/repo', token: 'test-only',
    request: async () => ({ ok: true, json: async () => ({ workflow_runs: runs }) }) })
  assert.equal(result.scope, 'homepage')
  assert.equal(result.base, repo.successfulRun.head_sha)
})

test('only existing Blackwood content files qualify for story checks', () => {
  const story = { status: 'M', path: 'public/stories/blackwood.json' }
  const dialogue = { status: 'M', path: 'src/games/chopperValley/dialogue.json' }
  for (const change of [story, dialogue]) {
    assert.equal(classifyChanges([change]), 'story')
    for (const status of ['A', 'D', 'T', 'R100']) assert.equal(classifyChanges([{ ...change, status }]), 'full')
    for (const path of ['src/arcade/arcade.css', 'public/stories/new.json', 'src/games/chopperValley/rescue.ts',
      'src/games/chopperValley/summerSchedule.ts', 'scripts/deploy-scope.mjs', '.github/workflows/desktop-build.yml'])
      assert.equal(classifyChanges([change, { status: 'M', path }]), 'full', path)
  }
  assert.equal(classifyChanges([story, dialogue]), 'story')
})

test('story follow-ups require a successful baseline for the same workflow', async t => {
  const repo = repository(t)
  repo.write('src/games/example.ts', 'unvalidated')
  const game = repo.commit()
  repo.write('public/stories/blackwood.json', '{"version":3}')
  repo.commit()
  for (const desktop of [true, false]) {
    const run = { ...repo.successfulRun, head_sha: game }
    const check = conclusion => deploymentScope({ ...repo, desktop, repository: 'owner/repo', token: 'test',
      request: async url => {
        assert.ok(url.includes(desktop ? '/desktop-build.yml/' : '/azure-static-web-apps-'))
        return { ok: true, json: async () => ({ workflow_runs: [{ ...run, conclusion }, repo.successfulRun] }) }
      } })
    assert.equal((await check('failure')).scope, 'full')
    assert.equal((await check('success')).scope, 'story')
  }
})

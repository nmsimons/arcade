import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { siteVersion, stampVersion } from '../scripts/site-version.mjs'

function repository(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'arcade-site-version-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd, stdio: 'pipe' })
  const commit = () => git('commit', '--allow-empty', '-m', 'release fixture')
  git('init', '--initial-branch=main')
  git('config', 'user.name', 'Deployment test')
  git('config', 'user.email', 'deployment-test@example.invalid')
  commit()
  return { cwd, git, commit }
}

test('only released site tags advance the patch, including across decimal boundaries', t => {
  const { cwd, git, commit } = repository(t)
  git('tag', 'desktop-v1.0.0')
  const next = () => siteVersion('0.3.0', cwd)
  assert.equal(next(), '0.3.0')
  git('tag', 'site-v0.3.0')
  assert.equal(next(), '0.3.0') // rerun of the deployed commit
  commit()
  assert.equal(next(), '0.3.1')
  commit() // previous upload failed, no tag
  assert.equal(next(), '0.3.1')
  git('tag', 'site-v0.3.9')
  commit()
  assert.equal(next(), '0.3.10')
  git('tag', 'site-v0.3.10')
  commit()
  assert.equal(next(), '0.3.11')
  assert.equal(siteVersion('0.4.0', cwd), '0.4.0')
  assert.equal(siteVersion('1.0.0', cwd), '1.0.0')
  for (const invalid of ['0.2.0', '0.3.1', '0.04.0', '0.4.0-rc.1']) {
    assert.throws(() => siteVersion(invalid, cwd))
  }
})

test('an older build cannot deploy over a newer site tag', t => {
  const { cwd, git, commit } = repository(t)
  commit()
  git('tag', 'site-v0.3.0')
  git('checkout', 'HEAD~1')
  assert.throws(() => siteVersion('0.3.0', cwd), /merge-base/)
})

test('the validated HTML must contain exactly one matching preview version', () => {
  const html = '<meta name="site-version" content="0.3.0-preview" /><title>0.3.0-preview</title>'
  const stamp = input => stampVersion(input, '0.3.0', '0.3.19')
  assert.equal(stamp(html), '<meta name="site-version" content="0.3.19" /><title>0.3.0-preview</title>')
  for (const invalid of ['', html + html, html.replace('0.3.0', '0.4.0')]) {
    assert.throws(() => stamp(invalid))
  }
})

// node --test tools/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickAsset, withLinks } from './latest-links.mjs'

const rel = (tag, names, draft = false) => ({ tag_name: tag, draft, assets: names.map((name) => ({ name, browser_download_url: `https://dl/${tag}/${name}` })) })
// Newest first, as GitHub lists them: beta.7 is still a draft, beta.6 has only the Windows half so far.
const LIST = [
  rel('v0.9.0-beta.7', ['Hewn-0.9.0-beta.7-arm64.dmg', 'Hewn-Setup-0.9.0-beta.7.exe'], true),
  rel('v0.9.0-beta.6', ['Hewn-Setup-0.9.0-beta.6.exe', 'latest.yml']),
  rel('v0.9.0-beta.5', ['Hewn-0.9.0-beta.5-arm64.dmg', 'Hewn-Setup-0.9.0-beta.5.exe'])
]
const PAGE = `<a class="btn" data-dl="mac" href="https://old/mac.dmg">Mac</a>
<a class="btn" data-dl="win" href="https://old/win.exe"><span data-dl-label>Download for Windows</span></a>
<p><span data-dl-version>Free beta 0.9.0-beta.4.</span> other text</p>
<a href="https://old/mac.dmg">not a button</a>`

test('each system gets its own newest published installer; drafts are skipped', () => {
  assert.deepEqual(pickAsset(LIST, '.dmg'), { url: 'https://dl/v0.9.0-beta.5/Hewn-0.9.0-beta.5-arm64.dmg', version: '0.9.0-beta.5' })
  assert.deepEqual(pickAsset(LIST, '.exe'), { url: 'https://dl/v0.9.0-beta.6/Hewn-Setup-0.9.0-beta.6.exe', version: '0.9.0-beta.6' })
  assert.equal(pickAsset([], '.exe'), null)
})

test('the buttons and the version line are rewritten, nothing else', () => {
  const out = withLinks(PAGE, pickAsset(LIST, '.dmg'), pickAsset(LIST, '.exe'))
  assert.equal(
    out,
    `<a class="btn" data-dl="mac" href="https://dl/v0.9.0-beta.5/Hewn-0.9.0-beta.5-arm64.dmg">Mac</a>
<a class="btn" data-dl="win" href="https://dl/v0.9.0-beta.6/Hewn-Setup-0.9.0-beta.6.exe"><span data-dl-label>Download for Windows</span></a>
<p><span data-dl-version>Free beta 0.9.0-beta.5.</span> other text</p>
<a href="https://old/mac.dmg">not a button</a>`
  )
})

test('a system with no installer keeps its link', () => {
  assert.equal(withLinks(PAGE, null, null), PAGE)
})

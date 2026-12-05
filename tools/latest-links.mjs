// Writes the newest Mac and Windows installers into the download buttons of site/*.html, so the page's own links (what a
// visitor gets when download.js can't reach GitHub) are never older than the newest release. Run by
// .github/workflows/latest-links.yml whenever a release is published; `node tools/latest-links.mjs` also works by hand.
// The same choice as download.js: for each system, the newest published release (betas included) with its installer.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const SITE = join(import.meta.dirname, '..', 'site')

/** The newest published installer ending in `ext` (GitHub lists newest first), as { url, version }, or null. */
export function pickAsset(list, ext) {
  for (const r of Array.isArray(list) ? list : []) {
    if (r.draft) continue
    const a = (r.assets ?? []).find((x) => x.name.endsWith(ext))
    if (a) return { url: a.browser_download_url, version: r.tag_name.replace(/^v/, '') }
  }
  return null
}

/** One page with its buttons pointed at `mac` / `win` (either may be null: that button is left as it is). */
export function withLinks(html, mac, win) {
  const href = (which, url) => (s) => s.replace(new RegExp(`(data-dl="${which}"[^>]*?href=")[^"]*(")`, 'g'), `$1${url}$2`)
  let out = html
  if (mac) out = href('mac', mac.url)(out)
  if (win) out = href('win', win.url)(out)
  // The version line names the Mac's, as download.js does (it is set from the Mac release there too).
  const version = mac?.version ?? win?.version
  if (version) out = out.replace(/(<span data-dl-version>)[^<]*(<\/span>)/g, `$1Free beta ${version}.$2`)
  return out
}

async function main() {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'hewn-site-latest-links' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const r = await fetch('https://api.github.com/repos/gitseff/hewn-releases/releases?per_page=20', { headers })
  if (!r.ok) throw new Error(`GitHub said ${r.status} for the release list`)
  const list = await r.json()
  const mac = pickAsset(list, '.dmg')
  const win = pickAsset(list, '.exe')
  console.log(`Mac: ${mac?.url ?? 'none'}\nWindows: ${win?.url ?? 'none'}`)
  let changed = 0
  for (const name of readdirSync(SITE).filter((n) => n.endsWith('.html'))) {
    const path = join(SITE, name)
    const before = readFileSync(path, 'utf8')
    const after = withLinks(before, mac, win)
    if (after !== before) {
      writeFileSync(path, after)
      changed++
      console.log(`updated ${name}`)
    }
  }
  console.log(changed ? `${changed} page(s) updated` : 'already up to date')
}

// Run as a script (the tests import it).
if (process.argv[1]?.endsWith('latest-links.mjs')) await main()

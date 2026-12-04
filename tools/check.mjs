// Checks the built site (dist/) before it is published. Fails on:
//  - a missing page the app or App Store Connect links to (/, /privacy.html, /support.html), or a wrong CNAME
//  - a local link, picture, video, font or script that points at a file that isn't there, or at an anchor
//    (#id) that a page doesn't have
//  - anything a page loads from another site (the privacy policy promises no trackers and no font services):
//    pages and stylesheets may load only this site's own files; scripts may talk only to GitHub's API (the
//    download buttons). Plain links to other sites are fine.
//  - a download button that doesn't go to a GitHub release's .dmg (Mac) or .exe (Windows); the Windows one may go to
//    support.html#install while there is no Windows installer ("Windows: back soon")
//
//   node tools/check.mjs [dist folder]
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const DIST = process.argv[2] ? resolve(process.argv[2]) : join(import.meta.dirname, '..', 'dist')
const problems = []
const bad = (msg) => problems.push(msg)

const walk = (dir) => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]))
const files = walk(DIST)
const rel = (f) => relative(DIST, f)

// The fixed addresses.
for (const page of ['index.html', 'privacy.html', 'support.html', 'icon.svg', 'CNAME']) if (!existsSync(join(DIST, page))) bad(`missing ${page}`)
if (existsSync(join(DIST, 'CNAME')) && readFileSync(join(DIST, 'CNAME'), 'utf8').trim() !== 'tryhewn.app') bad('CNAME is not tryhewn.app')

const ids = new Map()
const html = files.filter((f) => f.endsWith('.html'))
for (const f of html) ids.set(rel(f), new Set([...readFileSync(f, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])))

/** A local reference from `from` (a file in dist): its file must exist (and its #anchor, on a page). */
function local(from, ref, what) {
  const [pathPart, hash] = ref.split('#')
  const path = pathPart.split('?')[0]
  let target = path === '' ? rel(from) : relative(DIST, join(dirname(from), path))
  if (target === '' || path.endsWith('/')) target = join(target, 'index.html')
  if (target.startsWith('..')) return bad(`${rel(from)}: ${what} ${ref} points outside the site`)
  if (!existsSync(join(DIST, target))) return bad(`${rel(from)}: ${what} ${ref} is missing`)
  if (hash && target.endsWith('.html') && !ids.get(target)?.has(hash)) bad(`${rel(from)}: ${ref} has no #${hash}`)
}
const external = (u) => /^(https?:)?\/\//i.test(u)

for (const f of html) {
  const s = readFileSync(f, 'utf8')
  // Things a page loads: they must all be local.
  const loads = [
    ...[...s.matchAll(/<(?:img|source|video|script|iframe|audio|track|embed)\b[^>]*?\s(?:src|poster)="([^"]+)"/gi)].map((m) => ['loads', m[1]]),
    ...[...s.matchAll(/<link\b[^>]*?\shref="([^"]+)"/gi)].filter((m) => !/rel="canonical"/.test(m[0])).map((m) => ['loads', m[1]]),
    ...[...s.matchAll(/\ssrcset="([^"]+)"/gi)].flatMap((m) => m[1].split(',').map((x) => ['loads', x.trim().split(/\s+/)[0]])),
    ...[...s.matchAll(/url\(['"]?([^'")]+)['"]?\)/gi)].map((m) => ['loads', m[1]])
  ]
  for (const [what, u] of loads) {
    if (u.startsWith('data:')) continue
    if (external(u)) bad(`${rel(f)}: loads ${u} from another site`)
    else local(f, u, what)
  }
  if (/<script\b(?![^>]*\bsrc=)[^>]*>[^<]*\b(fetch|XMLHttpRequest|import\()/i.test(s)) bad(`${rel(f)}: an inline script talks to the network`)
  // Links: local ones must resolve; others are fine.
  for (const m of s.matchAll(/<a\b[^>]*?\shref="([^"]+)"/gi)) {
    const u = m[1]
    if (external(u) || /^(mailto|tel):/i.test(u)) continue
    local(f, u, 'link')
  }
  // Download buttons.
  for (const m of s.matchAll(/<a\b[^>]*data-dl="(\w+)"[^>]*>/gi)) {
    const href = (m[0].match(/href="([^"]+)"/) || [])[1] || ''
    const ext = { mac: '.dmg', win: '.exe' }[m[1]]
    if (m[1] === 'win' && href === 'support.html#install') continue
    if (!ext || !href.startsWith('https://github.com/gitseff/hewn-releases/releases/download/') || !href.endsWith(ext)) bad(`${rel(f)}: download button ${m[1]} goes to ${href}`)
  }
}

for (const f of files.filter((x) => x.endsWith('.css'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/url\(['"]?([^'")]+)['"]?\)/gi)) {
    if (m[1].startsWith('data:')) continue
    if (external(m[1])) bad(`${rel(f)}: loads ${m[1]} from another site`)
    else local(f, m[1], 'url()')
  }
  if (/@import/i.test(readFileSync(f, 'utf8'))) bad(`${rel(f)}: @import`)
}

for (const f of files.filter((x) => x.endsWith('.js'))) {
  for (const m of readFileSync(f, 'utf8').matchAll(/https?:\/\/[^\s'"`)]+/g)) {
    if (!m[0].startsWith('https://api.github.com/repos/gitseff/hewn-releases/')) bad(`${rel(f)}: talks to ${m[0]}`)
  }
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`checked ${html.length} pages and ${files.length} files: ok`)

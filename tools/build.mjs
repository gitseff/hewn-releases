// Builds the site: site/ -> dist/. No dependencies.
//  - HTML: `<!--#include name-->` inserts site/_partials/name.html; `<!--#include nav page="support"-->` also marks
//    that page's nav link as the current page; `{{hash:path}}` becomes a short content hash of that file, so a
//    changed stylesheet or script is never served stale from a cache.
//  - Everything else is copied as is. Files and folders starting with `_` are not published.
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const SRC = join(ROOT, 'site')
const OUT = process.argv[2] ? resolve(process.argv[2]) : join(ROOT, 'dist')

const hash = (file) => createHash('sha256').update(readFileSync(join(SRC, file))).digest('hex').slice(0, 10)

export function render(html, partial) {
  let out = html.replace(/<!--#include (\w+)(?: page="(\w+)")?-->/g, (_, name, page) => {
    const text = partial(name)
    return text.replace(/\{\{current:(\w+)\}\}/g, (_m, p) => (p === page ? ' aria-current="page"' : '')).replace(/\n$/, '')
  })
  out = out.replace(/\{\{hash:([^}]+)\}\}/g, (_, f) => hash(f))
  const left = out.match(/<!--#include[^>]*-->|\{\{[^}]*\}\}/)
  if (left) throw new Error(`unresolved template text: ${left[0]}`)
  return out
}

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith('_')) return []
    const p = join(dir, name)
    return statSync(p).isDirectory() ? walk(p) : [p]
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(OUT, { recursive: true })
  const partial = (name) => {
    const f = join(SRC, '_partials', `${name}.html`)
    if (!existsSync(f)) throw new Error(`no partial ${name}`)
    return readFileSync(f, 'utf8')
  }
  let n = 0
  for (const file of walk(SRC)) {
    const rel = relative(SRC, file)
    const dest = join(OUT, rel)
    mkdirSync(dirname(dest), { recursive: true })
    if (rel.endsWith('.html')) writeFileSync(dest, render(readFileSync(file, 'utf8'), partial))
    else cpSync(file, dest)
    n++
  }
  console.log(`built ${n} files into ${relative(process.cwd(), OUT) || '.'}`)
}

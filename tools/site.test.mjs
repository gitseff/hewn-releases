// node --test tools/
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import vm from 'node:vm'
import { render } from './build.mjs'

const HERE = import.meta.dirname
const DOWNLOAD_JS = readFileSync(join(HERE, '..', 'site', 'assets', 'js', 'download.js'), 'utf8')

test('render: partials, the current page in the nav, and content hashes', () => {
  const partial = (n) => ({ nav: '<a href="support.html"{{current:support}}>S</a><a href="privacy.html"{{current:privacy}}>P</a>\n' })[n]
  const out = render('<!--#include nav page="support"-->|<link href="x.css?v={{hash:assets/css/site.css}}">', partial)
  assert.equal(out.split('|')[0], '<a href="support.html" aria-current="page">S</a><a href="privacy.html">P</a>')
  assert.match(out, /x\.css\?v=[0-9a-f]{10}"/)
  assert.throws(() => render('{{oops}}', partial), /unresolved/)
})

// ── The download buttons ──
const asset = (name) => ({ name, browser_download_url: `https://github.com/gitseff/hewn-releases/releases/download/v/${name}` })
function runDownload(releases, ua = 'Mozilla/5.0 (Macintosh)') {
  const els = {
    mac: [{ href: 'old-mac', dataset: {} }],
    win: [{ href: 'old-win', dataset: {}, label: { textContent: 'Windows: back soon' }, querySelector() { return this.label } }],
    ver: [{ textContent: 'Free beta old.' }]
  }
  const document = {
    querySelectorAll: (s) => (s === '[data-dl="mac"]' ? els.mac : s === '[data-dl="win"]' ? els.win : s === '[data-dl-version]' ? els.ver : [])
  }
  let done
  const finished = new Promise((r) => (done = r))
  const fetch = async () => ({ ok: true, json: async () => releases })
  const ctx = { document, navigator: { userAgent: ua }, fetch, window: {}, module: { exports: {} } }
  ctx.window.fetch = fetch
  vm.runInNewContext(DOWNLOAD_JS, ctx)
  setTimeout(() => done(els), 20)
  return finished.then(() => ({ els, pick: ctx.module.exports.pickAsset }))
}

test('each download button goes to the newest installer for its system', async () => {
  const { els } = await runDownload([
    { tag_name: 'v0.10.0-beta.1', draft: true, assets: [asset('a.dmg'), asset('a.exe')] },
    { tag_name: 'v0.9.0-beta.4', draft: false, assets: [asset('Hewn-0.9.0-beta.4-arm64.dmg'), asset('Hewn-Setup-0.9.0-beta.4.exe.blockmap')] },
    { tag_name: 'v0.9.0-beta.3', draft: false, assets: [asset('old.dmg'), asset('old.exe')] }
  ])
  assert.equal(els.mac[0].href, 'https://github.com/gitseff/hewn-releases/releases/download/v/Hewn-0.9.0-beta.4-arm64.dmg')
  assert.equal(els.win[0].href, 'https://github.com/gitseff/hewn-releases/releases/download/v/old.exe')
  assert.equal(els.win[0].label.textContent, 'Download for Windows')
  assert.equal(els.ver[0].textContent, 'Free beta 0.9.0-beta.4.')
})

test('no Windows installer: its button stays as the page has it; an odd answer changes nothing', async () => {
  const mac = [{ tag_name: 'v1', draft: false, assets: [asset('x.dmg')] }]
  for (const answer of [mac, [], { message: 'rate limited' }]) {
    const { els } = await runDownload(answer)
    assert.equal(els.win[0].href, 'old-win')
    assert.equal(els.win[0].label.textContent, 'Windows: back soon')
    if (answer !== mac) assert.equal(els.mac[0].href, 'old-mac')
  }
})

// ── The "Watch Claude edit" video ──
const player = (() => {
  const ctx = { module: { exports: {} } }
  vm.runInNewContext(readFileSync(join(HERE, '..', 'site', 'assets', 'js', 'player.js'), 'utf8'), ctx)
  return ctx.module.exports
})()
function fakeVideo({ blocked = false } = {}) {
  const on = {}
  return {
    paused: true, ended: false, currentTime: 0, blocked,
    addEventListener: (n, f) => (on[n] = f),
    play() { if (this.blocked) return Promise.reject(new Error('NotAllowedError')); this.paused = false; this.ended = false; return Promise.resolve() },
    pause() { this.paused = true },
    finish() { this.paused = true; this.ended = true; this.currentTime = 37; on.ended() }
  }
}
const start = (auto, o) => { const v = fakeVideo(o); return { v, p: player.control(v, auto, () => {}) } }

test('video: starts at 60% on screen, pauses when scrolled away, carries on from the same moment', () => {
  const { v, p } = start(true)
  p.seen(0.55); assert.equal(v.paused, true)
  p.seen(0.6); assert.equal(v.paused, false)
  v.currentTime = 12
  p.seen(0.45); assert.equal(v.paused, false)
  p.seen(0.3); assert.equal(v.paused, true)
  assert.equal(p.resting(), false) // it will carry on by itself, so no big Play button
  p.seen(0.9); assert.equal(v.paused, false)
  assert.equal(v.currentTime, 12)
})

test('video: after the end it rests; only Replay, Play or a chapter starts it again', () => {
  const { v, p } = start(true)
  p.seen(1); v.finish()
  p.seen(0); p.seen(1)
  assert.equal(v.paused, true); assert.equal(v.currentTime, 37); assert.equal(p.resting(), true)
  p.toggle(); assert.equal(v.paused, false); assert.equal(v.currentTime, 0)
  v.finish(); p.playFrom(30.5); assert.equal(v.paused, false); assert.equal(v.currentTime, 30.5)
})

test('video: a Pause by the visitor holds through scrolling', () => {
  const { v, p } = start(true)
  p.seen(1); p.toggle(); assert.equal(v.paused, true)
  p.seen(0); p.seen(1); assert.equal(v.paused, true)
  p.toggle(); assert.equal(v.paused, false)
})

test('video: with reduced motion it never starts or resumes by itself', () => {
  const { v, p } = start(false)
  p.seen(1); assert.equal(v.paused, true); assert.equal(p.resting(), true)
  p.toggle(); assert.equal(v.paused, false)
  p.seen(0); p.seen(1); assert.equal(v.paused, true)
})

test('video: when the browser refuses to start it, the Play button shows and works', async () => {
  const { v, p } = start(true, { blocked: true })
  p.seen(1); await null
  assert.equal(p.resting(), true)
  v.blocked = false; p.toggle(); assert.equal(v.paused, false)
})

test('video: chapters and captions follow the time, and the page has a chapter for each start', () => {
  const starts = [...readFileSync(join(HERE, '..', 'site', 'index.html'), 'utf8').matchAll(/data-t="([\d.]+)"/g)].map((m) => Number(m[1]))
  assert.deepEqual(starts, [0, 5.4, 30.5])
  assert.deepEqual([0, 5.3, 5.39, 30.4, 30.5, 37].map((t) => player.indexAt(starts, t)), [0, 0, 1, 1, 2, 2])
  const at = player.CAPTIONS.map((c) => c[0])
  assert.deepEqual([...at], [...at].sort((a, b) => a - b))
  for (const s of starts) assert.ok(at.includes(s), `a caption starts with the chapter at ${s}`)
})

// ── The checker ──
function site(files) {
  const dir = mkdtempSync(join(tmpdir(), 'hewn-site-'))
  const base = {
    'index.html': '<a href="support.html#install">i</a><a data-dl="mac" href="https://github.com/gitseff/hewn-releases/releases/download/v1/H.dmg">m</a><a data-dl="win" href="https://github.com/gitseff/hewn-releases/releases/download/v1/H.exe">w</a><img src="a.webp" alt="">',
    'privacy.html': '<p>p</p>',
    'support.html': '<h2 id="install">i</h2>',
    'icon.svg': '<svg/>',
    CNAME: 'tryhewn.app\n',
    'a.webp': 'x'
  }
  for (const [name, text] of Object.entries({ ...base, ...files })) {
    if (text === null) continue
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  const r = spawnSync(process.execPath, [join(HERE, 'check.mjs'), dir], { encoding: 'utf8' })
  return { ok: r.status === 0, out: r.stdout + r.stderr }
}

test('check: a healthy site passes', () => {
  const r = site({})
  assert.ok(r.ok, r.out)
})

test('check: fails on a missing required page, a wrong CNAME, a broken link or anchor, a missing picture', () => {
  assert.match(site({ 'privacy.html': null }).out, /missing privacy\.html/)
  assert.match(site({ CNAME: 'example.com' }).out, /CNAME/)
  assert.match(site({ 'index.html': '<a href="nope.html">x</a>' }).out, /nope\.html is missing/)
  assert.match(site({ 'index.html': '<a href="support.html#nope">x</a>' }).out, /no #nope/)
  assert.match(site({ 'index.html': '<img srcset="a.webp 1x, b.webp 2x" alt="">' }).out, /b\.webp is missing/)
})

test('check: fails when a page or stylesheet loads anything from another site', () => {
  assert.match(site({ 'index.html': '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">' }).out, /from another site/)
  assert.match(site({ 'index.html': '<script src="https://www.googletagmanager.com/gtag/js"></script>' }).out, /from another site/)
  assert.match(site({ 'index.html': '<img src="//cdn.example.com/x.png" alt="">' }).out, /from another site/)
  assert.match(site({ 's.css': '@font-face { src: url(https://fonts.gstatic.com/x.woff2) }' }).out, /from another site/)
  assert.match(site({ 'a.js': 'fetch("https://plausible.io/api/event")' }).out, /talks to https:\/\/plausible\.io/)
  assert.ok(site({ 'a.js': 'fetch("https://api.github.com/repos/gitseff/hewn-releases/releases")' }).ok)
  // A plain link to another site is fine, and so is the canonical address.
  assert.ok(site({ 'index.html': '<link rel="canonical" href="https://tryhewn.app/"><a href="https://github.com/x">g</a>' }).ok)
})

test('check: fails when a download button goes anywhere but a GitHub release installer', () => {
  assert.match(site({ 'index.html': '<a data-dl="mac" href="https://example.com/H.dmg">m</a>' }).out, /download button mac/)
  assert.match(site({ 'index.html': '<a data-dl="win" href="https://github.com/gitseff/hewn-releases/releases/download/v1/H.dmg">w</a>' }).out, /download button win/)
})

// ── Every page ──
test('every page links the legal pages, carries the non-affiliation notice, and has a skip link target', () => {
  const site = join(HERE, '..', 'site')
  const partial = (n) => readFileSync(join(site, '_partials', `${n}.html`), 'utf8')
  for (const page of ['index', 'support', 'terms', 'privacy', 'accessibility', 'licences']) {
    const html = render(readFileSync(join(site, `${page}.html`), 'utf8'), partial)
    const footer = html.slice(html.indexOf('<footer>'))
    for (const href of ['terms.html', 'privacy.html', 'accessibility.html', 'licences.html']) assert.ok(footer.includes(`href="${href}"`), `${page}: footer link ${href}`)
    assert.match(footer.replace(/\s+/g, ' '), /Hewn is an independent project and is not affiliated with, endorsed by or sponsored by any of them\./, page)
    assert.match(html, /<html lang="en">/, page)
    assert.match(html, /<a class="skip" href="#main">/, page)
    assert.match(html, /<main id="main"[^>]* tabindex="-1"/, page)
  }
})

// ── The looping picture behind the headline ──
function runMotion({ reduce }) {
  const listeners = () => {
    const on = {}
    return { on, addEventListener: (n, f) => (on[n] = f) }
  }
  const video = { ...listeners(), paused: true, classList: { add() {} } }
  video.play = () => { video.paused = false; video.on.playing?.() }
  video.pause = () => { video.paused = true; video.on.pause?.() }
  const button = { ...listeners(), hidden: true, dataset: {}, attrs: {}, setAttribute(n, v) { this.attrs[n] = v } }
  const document = {
    querySelector: (s) => ({ '[data-autoplay]': video, '[data-ambient]': button })[s] ?? null,
    querySelectorAll: () => [],
    documentElement: { scrollHeight: 0 }
  }
  vm.runInNewContext(readFileSync(join(HERE, '..', 'site', 'assets', 'js', 'motion.js'), 'utf8'), {
    document,
    navigator: {},
    matchMedia: (q) => ({ matches: reduce && q.includes('reduce') }),
    IntersectionObserver: class { observe() {} },
    addEventListener() {},
    scrollY: 0,
    innerHeight: 800
  })
  return { video, button }
}

test('background video: its button shows once it plays, then stops and restarts it', () => {
  const { video, button } = runMotion({ reduce: false })
  assert.equal(video.paused, false)
  assert.equal(button.hidden, false)
  assert.equal(button.attrs['aria-label'], 'Pause background video')
  button.on.click()
  assert.equal(video.paused, true)
  assert.equal(button.attrs['aria-label'], 'Play background video')
  button.on.click()
  assert.equal(video.paused, false)
  assert.equal(button.attrs['aria-label'], 'Pause background video')
})

test('background video: with reduced motion it never plays and there is no button', () => {
  const { video, button } = runMotion({ reduce: true })
  assert.equal(video.paused, true)
  assert.equal(button.hidden, true)
})

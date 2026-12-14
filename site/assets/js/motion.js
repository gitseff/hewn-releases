// The home page's motion, all transform and opacity. People who prefer reduced motion get the plain page: no
// video loops, and everything in place from the start. The "Watch Claude edit" video has its own player.js.
;(function () {
  'use strict'
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  var $ = function (s, el) { return (el || document).querySelector(s) }
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)) }
  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)) }

  if (reduce) return

  // ── The hero's ambient loop: fades in once it can play, with a button to stop it. ──
  var hero = $('[data-autoplay]')
  if (hero && !(navigator.connection && navigator.connection.saveData)) {
    hero.preload = 'auto'
    var pause = $('[data-ambient]')
    var label = function () {
      pause.setAttribute('aria-label', hero.paused ? 'Play background video' : 'Pause background video')
      pause.dataset.state = hero.paused ? 'paused' : 'playing'
    }
    hero.addEventListener('playing', function () { pause.hidden = false; label() })
    hero.addEventListener('pause', label)
    pause.addEventListener('click', function () {
      if (hero.paused) hero.play()
      else hero.pause()
    })
    hero.addEventListener('canplay', function () { hero.classList.add('ready') }, { once: true })
    var hp = hero.play()
    if (hp && hp.catch) hp.catch(function () {})
  }

  // ── Reveal on scroll, once. ──
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } })
  }, { rootMargin: '0px 0px -8% 0px' })
  $$('.reveal').forEach(function (el) { io.observe(el) })

  // ── Scroll-driven pieces, one frame at a time. ──
  var drift = $('.hero-media .drift')
  var copy = $('.hero-copy')
  var bar = $('.progress')
  var stages = $$('.stage > .bg')
  var scrub = $('[data-scrub]')
  var words = []
  if (scrub) {
    var text = scrub.textContent
    scrub.textContent = ''
    // Screen readers read the sentence once, whole; the lit-up words are only a picture of it.
    var whole = document.createElement('span')
    whole.className = 'sr-only'
    whole.textContent = text
    scrub.appendChild(whole)
    text.split(' ').forEach(function (w, i, all) {
      var s = document.createElement('span')
      s.className = 'w'
      s.setAttribute('aria-hidden', 'true')
      s.textContent = w + (i < all.length - 1 ? ' ' : '')
      scrub.appendChild(s)
      words.push(s)
    })
  }
  var marquees = $$('[data-marquee]')
  var closing = $('.closing')
  var ticking = false
  function frame() {
    ticking = false
    var y = scrollY, vh = innerHeight
    if (drift && y < vh * 1.5) drift.style.transform = 'translate3d(0,' + (Math.min(y, 900) * 0.18).toFixed(1) + 'px,0) scale(' + (1 + Math.min(y, 900) / 15000).toFixed(4) + ')'
    if (copy && y < vh * 1.5) {
      copy.style.transform = 'translate3d(0,' + (-Math.min(y, 520) * 0.135).toFixed(1) + 'px,0)'
    }
    var max = document.documentElement.scrollHeight - vh
    if (bar) bar.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0)
    stages.forEach(function (bg) {
      var r = bg.parentNode.getBoundingClientRect()
      if (r.bottom < 0 || r.top > vh) return
      var p = (vh - r.top) / (vh + r.height)
      bg.style.transform = 'translate3d(0,' + ((p - 0.5) * 14).toFixed(2) + '%,0)'
    })
    if (scrub) {
      var sr = scrub.getBoundingClientRect()
      var a = vh * 0.85, b = vh * 0.45
      var prog = clamp((a - sr.top) / (a - b + sr.height), 0, 1)
      words.forEach(function (w, i) {
        var from = i / words.length, to = (i + 1) / words.length
        w.style.setProperty('--o', (0.46 + 0.54 * clamp((prog - from) / (to - from), 0, 1)).toFixed(3))
      })
    }
    if (closing && marquees.length) {
      var cr = closing.getBoundingClientRect()
      if (cr.bottom > 0 && cr.top < vh) {
        var q = clamp((vh - cr.top) / (vh + cr.height), 0, 1)
        marquees.forEach(function (m) {
          var dir = Number(m.dataset.marquee)
          var x = dir > 0 ? 6 - 40 * q : -34 + 40 * q
          m.style.transform = 'translate3d(' + x.toFixed(2) + '%,0,0)'
        })
      }
    }
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame) } }
  addEventListener('scroll', onScroll, { passive: true })
  addEventListener('resize', onScroll)
  frame()

  // ── For a mouse only: the grid lights up under the cursor, and buttons lean toward it a little. ──
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
  var glow = $('.grid-glow')
  var grid = $('.grid-bg')
  var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0
  var REACH = 150, PULL = 9, DRIFT = 12
  function glowFrame() {
    cx += (tx - cx) * 0.14
    cy += (ty - cy) * 0.14
    var gx = ((cx / innerWidth) * 2 - 1) * -DRIFT, gy = ((cy / innerHeight) * 2 - 1) * -DRIFT
    if (glow) { glow.style.setProperty('--mx', cx + 'px'); glow.style.setProperty('--my', cy + 'px'); glow.style.setProperty('--gx', gx + 'px'); glow.style.setProperty('--gy', gy + 'px') }
    if (grid) { grid.style.setProperty('--gx', gx + 'px'); grid.style.setProperty('--gy', gy + 'px') }
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.5 ? requestAnimationFrame(glowFrame) : 0
  }
  var btns = $$('.btn')
  function lean(x, y) {
    btns.forEach(function (b) {
      var r = b.getBoundingClientRect()
      var dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2)
      var gap = Math.hypot(Math.max(Math.abs(dx) - r.width / 2, 0), Math.max(Math.abs(dy) - r.height / 2, 0))
      var near = Math.max(0, 1 - gap / REACH), dist = Math.hypot(dx, dy) || 1, pull = near * near * PULL
      b.style.transition = 'transform 900ms cubic-bezier(0.22, 1, 0.36, 1), background-color 160ms, opacity 160ms'
      b.style.transform = near > 0 ? 'translate3d(' + (dx / dist) * pull + 'px,' + (dy / dist) * pull + 'px,0)' : ''
    })
  }
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return
    tx = e.clientX; ty = e.clientY
    if (glow) glow.style.opacity = '1'
    if (!raf) raf = requestAnimationFrame(glowFrame)
    lean(e.clientX, e.clientY)
  }, { passive: true })
  document.documentElement.addEventListener('mouseleave', function () {
    if (glow) glow.style.opacity = '0'
    btns.forEach(function (b) { b.style.transform = '' })
  })
})()

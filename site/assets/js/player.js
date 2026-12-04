// The "Watch Claude edit" video. It starts by itself when most of it is on screen, plays through once and rests on its
// last frame. Scrolled away it pauses; back on screen it carries on. Scrolling never moves it to another moment.
// People who prefer reduced motion (or save data) start it themselves. Without this script: the browser's own controls.
;(function () {
  'use strict'
  var ENTER = 0.6 // this much of the video on screen starts it
  var LEAVE = 0.4 // less than this pauses it

  // What Claude is doing, from this many seconds on (measured on the recording's frames).
  var CAPTIONS = [
    [0, 'You say what you want.'],
    [5.4, 'Claude looks over the project.'],
    [8.25, 'Adds a title.'],
    [12.75, 'Puts music under it.'],
    [15, 'Turns the river down.'],
    [17.25, 'Adds a chapter card.'],
    [19.75, 'Softens the cut into the sunset.'],
    [22, 'Captions the sunset.'],
    [24.5, 'Trims the ending.'],
    [27.25, 'Adds a slow zoom.'],
    [30.5, 'You review all 8 changes.'],
    [33.2, 'Compare Before and After.'],
    [34.9, 'Keep it, or don’t.']
  ]

  /** Which of these start times `t` falls in. A seek can land a hair before the time it was given. */
  function indexAt(starts, t) {
    var i = 0
    while (i + 1 < starts.length && t + 0.05 >= starts[i + 1]) i++
    return i
  }

  /** Decides when the video plays. `auto`: may start and resume by itself. `changed`: redraw the controls. */
  function control(video, auto, changed) {
    var wants = auto // should be playing whenever it is on screen
    var share = 0, inView = false, hidden = false
    function sync() {
      if (wants && inView && !hidden) {
        if (video.paused) {
          var p = video.play()
          if (p && p.catch) p.catch(changed) // not allowed to start by itself: the Play button shows
        }
      } else if (!video.paused) video.pause()
      changed()
    }
    function play() {
      wants = true
      if (share >= LEAVE) inView = true
      sync()
    }
    video.addEventListener('ended', function () { wants = false; changed() })
    return {
      /** How much of the video is on screen, 0 to 1. */
      seen: function (s) {
        share = s
        var now = s >= (inView ? LEAVE : ENTER)
        if (now === inView) return
        inView = now
        if (!now && !auto) wants = false
        sync()
      },
      hidden: function (h) { hidden = h; sync() },
      toggle: function () {
        if (!video.paused) { wants = false; sync(); return }
        if (video.ended) video.currentTime = 0
        play()
      },
      playFrom: function (t) { video.currentTime = t; play() },
      /** Paused, and not just waiting to be scrolled back into view. */
      resting: function () { return video.paused && !(wants && !inView) }
    }
  }

  if (typeof module === 'object' && module.exports) { module.exports = { control: control, indexAt: indexAt, CAPTIONS: CAPTIONS }; return }

  var root = document.querySelector('[data-player]')
  if (!root || !window.IntersectionObserver) return
  var $ = function (s) { return root.querySelector(s) }
  var list = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)) }
  var video = $('video'), toggle = $('[data-toggle]'), seek = $('[data-seek]'), range = $('[data-seek] input'), caption = $('[data-caption]')
  var chips = list('[data-t]'), fills = list('[data-seek] i')
  var starts = chips.map(function (c) { return Number(c.dataset.t) })
  var length = function () { return video.duration || Number(range.max) }
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  var saveData = !!(navigator.connection && navigator.connection.saveData)
  var raf = 0, second = -1, chapter = -1, line = -1

  function drawTime() {
    var t = video.currentTime, n = length()
    fills.forEach(function (f, i) {
      var from = starts[i], to = i + 1 < starts.length ? starts[i + 1] : n
      f.style.transform = 'scaleX(' + Math.max(0, Math.min(1, (t - from) / (to - from))).toFixed(4) + ')'
    })
    var s = Math.round(t)
    if (s !== second) {
      second = s
      range.value = s
      range.setAttribute('aria-valuetext', s + ' of ' + Math.round(n) + ' seconds')
    }
    var c = indexAt(starts, t)
    if (c !== chapter) {
      chapter = c
      chips.forEach(function (b, i) { if (i === c) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current') })
    }
    var l = indexAt(CAPTIONS.map(function (x) { return x[0] }), t)
    if (l !== line) { line = l; caption.textContent = CAPTIONS[l][1] }
  }
  function tick() {
    drawTime()
    raf = video.paused ? 0 : requestAnimationFrame(tick)
  }
  function draw() {
    root.dataset.state = !video.paused ? 'playing' : video.ended ? 'ended' : 'paused'
    root.classList.toggle('resting', player.resting())
    toggle.setAttribute('aria-label', video.paused ? 'Play' : 'Pause')
    if (!raf) tick()
  }
  var player = control(video, !reduce && !saveData, draw)

  // Started from the controls while the video itself is off screen: bring it back too.
  function show() { video.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }) }
  ;[toggle, video].forEach(function (el) { el.addEventListener('click', function () { if (video.paused) show(); player.toggle() }) })
  $('[data-replay]').addEventListener('click', function () { show(); player.playFrom(0) })
  chips.forEach(function (b, i) { b.addEventListener('click', function () { show(); player.playFrom(starts[i]) }) })

  // The progress bar: arrow keys through the range input; a click, a tap or a sideways drag anywhere on the bar.
  // A finger that lands on it to scroll the page doesn't move the video.
  range.addEventListener('input', function () { video.currentTime = Number(range.value) })
  var down = null, dragging = false
  function seekTo(e) {
    var r = seek.getBoundingClientRect()
    video.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * length()
  }
  seek.addEventListener('pointerdown', function (e) { if (e.button === 0) { down = e; dragging = false; seek.setPointerCapture(e.pointerId) } })
  seek.addEventListener('pointermove', function (e) {
    if (!down) return
    var dx = Math.abs(e.clientX - down.clientX)
    if (dx > 8 && dx > Math.abs(e.clientY - down.clientY)) dragging = true
    if (dragging) seekTo(e)
  })
  ;['pointerup', 'pointercancel'].forEach(function (n) { seek.addEventListener(n, function () { down = null }) })
  seek.addEventListener('click', seekTo)
  seek.addEventListener('mousedown', function (e) { e.preventDefault() }) // a drag doesn't select the text below

  ;['play', 'pause', 'ended', 'seeking', 'seeked', 'loadedmetadata'].forEach(function (n) { video.addEventListener(n, draw) })

  video.controls = false
  list('[hidden]').forEach(function (el) { el.hidden = false })
  draw()

  var steps = []
  for (var i = 0; i <= 20; i++) steps.push(i / 20)
  new IntersectionObserver(function (entries) {
    var e = entries[entries.length - 1]
    var full = Math.min(e.boundingClientRect.height, e.rootBounds ? e.rootBounds.height : innerHeight)
    player.seen(full ? e.intersectionRect.height / full : 0)
  }, { threshold: steps }).observe(video)
  document.addEventListener('visibilitychange', function () { player.hidden(document.hidden) })
})()

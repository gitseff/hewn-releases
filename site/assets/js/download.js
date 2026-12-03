// Point the download buttons at the newest release (betas included) that has both a Mac (.dmg) and a Windows (.exe)
// installer. The links in the page already go to a fixed release, so if GitHub can't be reached they still work.
;(function () {
  'use strict'
  // Visitors on Windows get the Windows button first and blue; everyone else (and phones) see the Mac one first.
  if (/Windows/i.test(navigator.userAgent) && !/Mobile|Android/i.test(navigator.userAgent)) {
    document.querySelectorAll('[data-dl="win"]').forEach(function (win) {
      var mac = win.parentNode.querySelector('[data-dl="mac"]')
      if (!mac) return
      mac.classList.replace('btn-primary', 'btn-glass')
      win.classList.replace('btn-glass', 'btn-primary')
      win.parentNode.insertBefore(win, mac)
    })
  }
  if (!window.fetch) return
  fetch('https://api.github.com/repos/gitseff/hewn-releases/releases?per_page=10')
    .then(function (r) { return r.ok ? r.json() : [] })
    .then(function (list) {
      var rel = pickRelease(list)
      if (!rel) return
      var url = function (ext) { return rel.assets.find(function (a) { return a.name.endsWith(ext) }).browser_download_url }
      document.querySelectorAll('[data-dl="mac"]').forEach(function (a) { a.href = url('.dmg') })
      document.querySelectorAll('[data-dl="win"]').forEach(function (a) { a.href = url('.exe') })
      document.querySelectorAll('[data-dl-version]').forEach(function (s) { s.textContent = 'Free beta ' + rel.tag_name.replace(/^v/, '') + '.' })
    })
    .catch(function () {})

  /** The first release in GitHub's list (newest first) that isn't a draft and has both installers. */
  function pickRelease(list) {
    if (!Array.isArray(list)) return null
    return list.find(function (r) {
      return !r.draft && r.assets.some(function (a) { return a.name.endsWith('.dmg') }) && r.assets.some(function (a) { return a.name.endsWith('.exe') })
    }) || null
  }
  if (typeof module === 'object' && module.exports) module.exports = { pickRelease: pickRelease }
})()

// Point each download button at the newest installer for its system (betas included). The Mac link in the page already
// goes to a fixed release, so it works when GitHub can't be reached; without a Windows installer the page says so.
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
      var mac = pickAsset(list, '.dmg')
      var win = pickAsset(list, '.exe')
      if (mac) {
        document.querySelectorAll('[data-dl="mac"]').forEach(function (a) { a.href = mac.url })
        document.querySelectorAll('[data-dl-version]').forEach(function (s) { s.textContent = 'Free beta ' + mac.version + '.' })
      }
      if (win) {
        document.querySelectorAll('[data-dl="win"]').forEach(function (a) {
          a.href = win.url
          var label = a.querySelector('[data-dl-label]')
          if (label) label.textContent = 'Download for Windows'
        })
      }
    })
    .catch(function () {})

  /** The newest published installer with this ending (GitHub's list is newest first), or null. */
  function pickAsset(list, ext) {
    if (!Array.isArray(list)) return null
    for (var i = 0; i < list.length; i++) {
      if (list[i].draft) continue
      var a = list[i].assets.find(function (x) { return x.name.endsWith(ext) })
      if (a) return { url: a.browser_download_url, version: list[i].tag_name.replace(/^v/, '') }
    }
    return null
  }
  if (typeof module === 'object' && module.exports) module.exports = { pickAsset: pickAsset }
})()

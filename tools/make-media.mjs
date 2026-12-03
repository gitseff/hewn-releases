// Turns the raw captures of the real Hewn app (and the public-domain demo footage) into the site's web media in
// site/assets/media. Run it by hand when the captures change; its output is committed, so the site build doesn't
// need FFmpeg.
//
//   FFMPEG=/path/to/ffmpeg node tools/make-media.mjs <raw folder>
//
// The raw folder holds: watch-review.png, ed-chapter.png, ed-caption.png, ph-generate.png, ph-adjust.png (2x window
// captures), watch-take-60.mp4 (the Watch live recording, put on a 60 fps grid by the capture's retime.py) and clouds.webm (the hero footage). How they were made:
// tools/MEDIA.md.
import { spawnSync } from 'node:child_process'
import { mkdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const raw = process.argv[2]
if (!raw) throw new Error('usage: node tools/make-media.mjs <raw folder>')
const out = join(import.meta.dirname, '..', 'site', 'assets', 'media')
mkdirSync(out, { recursive: true })
const FF = process.env.FFMPEG || 'ffmpeg'
// ONLY=stills,watch,hero,og,stages makes just those parts.
const only = (part) => !process.env.ONLY || process.env.ONLY.split(',').includes(part)

function ff(args) {
  const r = spawnSync(FF, ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + args.join(' '))
}
const kb = (f) => Math.round(statSync(join(out, f)).size / 1024) + ' KB'

// Stills: a crop of a 2x capture (x, y, w, h in capture pixels), as WebP at each width.
const STILLS = [
  // The hero: the whole window, Claude's edit waiting for review.
  { name: 'app-review', src: 'watch-review.png', crop: null, widths: [1200, 2000, 2800] },
  // Studio's graphics and the chapter card in the player: the media panel and the player.
  { name: 'studio-graphics', src: 'ed-chapter.png', crop: [0, 80, 2256, 920], widths: [900, 1500, 2256] },
  // Captions: the text panel, the player with a lit word, and the timeline under them.
  { name: 'editor-captions', src: 'ed-caption.png', crop: [0, 80, 2860, 1620], widths: [900, 1500, 2400] },
  // Hewn Photo: the canvas and the Generate panel (ChatGPT, Gemini, Higgsfield).
  { name: 'photo-generate', src: 'ph-generate.png', crop: [170, 76, 2080, 1444], widths: [900, 1500, 2080] },
  // Hewn Photo: tools, canvas, Adjust and Layers.
  { name: 'photo-adjust', src: 'ph-adjust.png', crop: [0, 76, 2256, 1444], widths: [900, 1500, 2256] }
]
for (const s of only('stills') ? STILLS : []) {
  for (const w of s.widths) {
    const vf = [s.crop ? `crop=${s.crop[2]}:${s.crop[3]}:${s.crop[0]}:${s.crop[1]}` : null, `scale=${w}:-2:flags=lanczos`].filter(Boolean).join(',')
    const file = `${s.name}-${w}.webp`
    ff(['-i', join(raw, s.src), '-vf', vf, '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', join(out, file)])
    console.log(file, kb(file))
  }
}

// The Watch live clip: one continuous real-time take at 60 fps (2x), from typing the request to the review with
// Before/After compared and Accept showing. It stops at LEN, 0.1 s before Accept is pressed: Hewn beta 3's job card
// then shows a wrong change count (gitseff/Hewn#130 fixes it; re-take after the release that has it), so no frame after the press is used. It is made constant 60 fps
// (a still screen repeats its frame), holds its last frame, then fades back to its first frame so it loops cleanly.
// motion.js's Keep step stops at LEN, inside the hold, before the fade. H.264 High, yuv420p, faststart: 1920 wide for
// computers, 1280 wide for phones.
const WATCH = join(raw, 'watch-take-60.mp4')
const LEN = 36.2, HOLD = 1.2, FADE = 0.6
const watchVf = (w) =>
  `[0]trim=0:${LEN},setpts=PTS-STARTPTS,fps=60,scale=${w}:-2:flags=lanczos,setsar=1,format=yuv420p,split[m][f];` +
  `[f]trim=end_frame=1,loop=loop=${Math.round(FADE * 60)}:size=1:start=0,setpts=N/60/TB[first];` +
  `[m]tpad=stop_mode=clone:stop_duration=${HOLD}[mm];[mm][first]xfade=transition=fade:duration=${FADE}:offset=${LEN + HOLD - FADE}[v]`
for (const w of only('watch') ? [1280, 1920] : []) {
  ff(['-i', WATCH, '-filter_complex', watchVf(w), '-map', '[v]', '-an', '-r', '60', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-tune', 'animation', '-crf', w > 1280 ? '22' : '24', '-g', '120', '-movflags', '+faststart', join(out, `watch-live-${w}.mp4`)])
  console.log(`watch-live-${w}`, kb(`watch-live-${w}.mp4`))
}
// Its poster: the request typed, just before it is sent (where the first step ends).
if (only('watch')) {
  ff(['-ss', '5.2', '-i', join(out, 'watch-live-1920.mp4'), '-frames:v', '1', '-c:v', 'libwebp', '-quality', '82', join(out, 'watch-live-poster.webp')])
  console.log('watch-live-poster.webp', kb('watch-live-poster.webp'))
}

// The hero background: six seconds of clouds over the canyon, slow and dark (it sits under a black veil), looping.
const CLOUDS = join(raw, 'clouds.webm')
if (only('hero')) {
const heroVf = 'trim=3:9,setpts=PTS-STARTPTS,scale=1600:-2:flags=lanczos,eq=brightness=-0.04:saturation=0.9,format=yuv420p'
ff(['-i', CLOUDS, '-vf', heroVf, '-an', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '47', '-row-mt', '1', join(out, 'hero.webm')])
ff(['-i', CLOUDS, '-vf', heroVf, '-an', '-c:v', 'libx264', '-crf', '32', '-preset', 'slow', '-movflags', '+faststart', join(out, 'hero.mp4')])
ff(['-ss', '3', '-i', CLOUDS, '-frames:v', '1', '-vf', 'scale=1600:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '72', join(out, 'hero.webp')])
console.log('hero', kb('hero.webm'), kb('hero.mp4'), kb('hero.webp'))
}

// The social card (og:image): the app over the canyon, 1200x630.
if (only('og')) {
ff(['-i', join(out, 'hero.webp'), '-i', join(raw, 'watch-review.png'), '-filter_complex',
  '[0]scale=1200:630:force_original_aspect_ratio=increase,crop=1200:630,eq=brightness=-0.25[bg];[1]scale=1000:-2:flags=lanczos[app];[bg][app]overlay=100:90',
  '-frames:v', '1', join(out, 'og.png')])
console.log('og.png', kb('og.png'))
}

// Backdrops for the feature pictures: one frame each of the sunset and the river (from the demo footage).
if (only('stages')) {
  for (const [name, src, at] of [['stage-sunset', 'sunset.webm', 70], ['stage-river', 'rapids.webm', 20]]) {
    ff(['-ss', String(at), '-i', join(raw, src), '-frames:v', '1', '-vf', 'scale=1600:900:force_original_aspect_ratio=increase,crop=1600:900', '-c:v', 'libwebp', '-quality', '70', join(out, `${name}.webp`)])
    console.log(`${name}.webp`, kb(`${name}.webp`))
  }
}

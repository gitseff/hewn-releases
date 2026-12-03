# Where the site's pictures and video come from

Everything on the page that shows Hewn is a capture of the real app (beta 3, `main` of the Hewn repository on
2026-12-03), not a mock-up. The app ran from a build of the repository with throwaway data folders (a temporary
user-data folder, `HEWN_PHOTOS_DIR`, `HEWN_TEMPLATES_DIR` and `HEWN_AGENT_ROOT`), its window off screen, driven by
Hewn's own scripted-run hooks (`--script` / `--photo-script`, as its end-to-end tests do).

- **The demo project**, "Grand Canyon trip": four clips and a still from public-domain U.S. National Park Service
  footage (Wikimedia Commons), a music bed generated with FFmpeg, a title, a Studio chapter card and captions.
  - [Time-lapse of clouds over the canyon](https://commons.wikimedia.org/wiki/File:B-roll_Video_-_Time-lapse_of_Clouds_over_the_Canyon_-_November_20,_2025_(55087231001).webm) (also the hero background)
  - [Cape Royal sunset time-lapse](https://commons.wikimedia.org/wiki/File:Grand_Canyon_National_Park_B-roll_Video-_Cape_Royal_Sunset_-_Time-lapse_(8661965788).webm)
  - [River rapids, slow motion](https://commons.wikimedia.org/wiki/File:Grand_Canyon_National_Park_B-roll_Video-_River_Rapids_-_Slow_Motion_(8660897919).webm)
- **Watch live** (`watch-live-*`, and the `app-review` still): one continuous take of a real Claude job in the app
  with Watch live on. Claude's side was Hewn's test stand-in for Claude Code (`tests/fakes/fake-claude.mjs`), which
  calls Hewn's real tools in a fixed order with short pauses: add a title, add the music, turn the river clip down,
  add a chapter card, a dissolve and captions, cut the end of the last shot, keyframe a slow zoom, finish. The
  cursor, the step list, the live preview, Before/After and the review are Hewn's own. The clip ends on the review,
  just before Accept is pressed.
  Recorded in real time at 60 fps from the window at 2x (Chromium's own capture of the window, H.264), after a warm
  start (proxies, thumbnails and waveforms already made), and checked: every app frame on which Claude's cursor
  moved has a recorded frame, and the app drew no long frames. The web files are constant 60 fps (a still screen
  repeats its frame), hold the last frame, then fade back to the first frame so the clip loops.
- **Stills** (`app-review`, `editor-captions`, `studio-graphics`, `photo-*`): window captures at 2x, cropped. Studio's
  chapter card is drawn by Studio's real motion-graphics kit.
- **Backdrops** (`hero`, `stage-*`): frames of the same footage.

`node tools/make-media.mjs <raw folder>` (needs FFmpeg with libwebp, libvpx-vp9 and libx264) makes the web files
from the raw captures; `ONLY=stills,watch,hero,og,stages` limits it to some of them.

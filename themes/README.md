# The look: Frutiger Aero

Frutiger Aero is the app's only look (owner decision, 29 Nov 2026; the Dark and Candy Gloss looks were removed).
Its colours and other tokens live inline in `index.html` (`:root`), so the first paint is always right. This folder
holds what the look adds on top. `<html>` always carries `data-theme="aero"`, which the rules here are scoped to.

| File | What it is | When it loads |
|---|---|---|
| `aero/theme.css` | Component styles. Every rule starts with `:root[data-theme="aero"]`. | Linked in `<head>`, render-blocking (no flash). |
| `aero/theme.js` | Registers `window.ExhaleThemes.aero = {start(el, env), stop(), skins, count, sosOrb, podSVG, weekCell}`: the background scene and the component skins. | A plain `<script>` just before the main script. |

`skins` maps a skin name to `(w, h, el) => SVG string`. Components carry `<div class="skin" data-skin="NAME">` as
their first child; the engine fills it at the parent's size and redraws it when the parent resizes.
`count(el)` can add an animation to a number that just changed (the puff count).

Rules for the scene (`start`/`stop`):
- `start(el, env)`: draw into `el` (`#scene`, fixed behind the page). `env.reduced` true means draw one still frame
  and do not loop. `env.tok(name)` reads a token, `env.app` is the app root (for positions).
- `stop()`: cancel every timer and animation frame. The engine empties `el` after calling it.
- The engine calls `stop()` when the page is hidden or the motion level changes, then `start()` again, so the
  scene costs nothing while the app is in the background.
- Performance (measured on a real phone): anything that moves gets its own element, moved only with `transform`
  or `opacity`. Never animate inside a large SVG, never animate gradients or filters, and never put
  `backdrop-filter` over something that moves. Draw static parts once.

Motion: CSS puts animations under `:root[data-motion="full"]`, so "Less motion" (and the phone's reduce-motion
setting, or Android's animations off) stops them.

The Android bubble is drawn natively in `BubbleView.kt` (the Aero liquid bubble); the page sends the colours
from the `--bubble-*` and role tokens at startup (`bubblePalette()`).

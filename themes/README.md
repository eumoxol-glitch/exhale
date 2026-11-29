# Theme extras

Each theme's colours and other tokens live inline in `index.html` (`:root[data-theme="ID"]`), so the first
paint is always right. This folder holds what a theme adds on top, loaded only while that theme is on.
The main (dark) theme has no folder and loads nothing extra.

| File | What it is | When it loads |
|---|---|---|
| `ID/theme.css` | Component styles. Every rule starts with `:root[data-theme="ID"]`. | Before the first paint if the theme is saved (render-blocking, no flash). On a switch: first, then the theme flips. |
| `ID/theme.js` | Registers `window.ExhaleThemes.ID = {start(el, env), stop(), skins, count}`: the background scene and the component skins. | After the theme is applied. |

`skins` maps a skin name to `(w, h, el) => SVG string`. Components carry `<div class="skin" data-skin="NAME">` as
their first child; the engine fills it at the parent's size and redraws it when the parent resizes. Names used
now: `orb`, `console`, `podtrack`, `pod`, `start`, `go`, `sess`, `end`, `sos`, `sec`, `dock`, `slide`, `knob`.
`count(el)` can add an animation to a number that just changed (the puff count).

Rules for the scene (`start`/`stop`):
- `start(el, env)`: draw into `el` (`#scene`, fixed behind the page). `env.reduced` true means draw one still frame
  and do not loop. `env.tok(name)` reads a token, `env.app` is the app root (for positions).
- `stop()`: cancel every timer and animation frame. The engine empties `el` after calling it.
- The engine calls `stop()` when the page is hidden, the theme changes or the motion level changes, then `start()`
  again, so a scene costs nothing while the app is in the background.
- Performance (measured on a real phone): anything that moves gets its own element, moved only with `transform`
  or `opacity`. Never animate inside a large SVG, never animate gradients or filters, and never put
  `backdrop-filter` over something that moves. Draw static parts once.

To add a theme: add the token block in `index.html`, the id to `THEMES` in the script and to the first `<script>` in
`<head>`, the files here, and the id to the Settings tests. Motion: theme CSS should put animations under
`:root[data-motion="full"]`, so "Less motion" (and the phone's reduce-motion setting) stops them.

Placeholders: the files here now only prove the layers work. The final looks come from the design.

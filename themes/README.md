# Theme extras

Each theme's colours and other tokens live inline in `index.html` (`:root[data-theme="ID"]`), so the first
paint is always right. This folder holds what a theme adds on top, loaded only while that theme is on.
The main (dark) theme has no folder and loads nothing extra.

| File | What it is | When it loads |
|---|---|---|
| `ID/theme.css` | Component skins and scene styles. Every rule starts with `:root[data-theme="ID"]`. | Before the first paint if the theme is saved (render-blocking, no flash). On a switch: first, then the theme flips. |
| `ID/defs.svg` | An SVG file with one `<defs>`: gradients, filters, clip paths. Copied into `#theme-defs`, so CSS can use `fill:url(#candy-gloss)` or `filter:url(#...)`. | After the theme is applied. |
| `ID/scene.js` | Moving or still background in `#scene` (fixed, behind the page). Registers `window.ExhaleScenes.ID = {start(el, env), stop()}`. | After the theme is applied, and again after the page was hidden. |

Rules for `scene.js`:
- `start(el, env)`: draw into `el`. `env.reduced` true means draw one still frame and do not loop. `env.tok(name)` reads a token.
- `stop()`: cancel every timer and animation frame. The engine empties `el` after calling it.
- The engine calls `stop()` when the page is hidden, the theme changes or the motion level changes, then `start()` again,
  so a scene costs nothing while the app is in the background.

To add a theme: add the token block in `index.html`, the id to `THEMES` in the script and to the first `<script>` in
`<head>`, the files here, and the id to the Settings tests. Motion: theme CSS should put animations under
`:root[data-motion="full"]`, so "Less motion" (and the phone's reduce-motion setting) stops them.

Placeholders: the files here now only prove the layers work. The final looks come from the design.

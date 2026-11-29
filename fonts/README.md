# Bundled fonts

The app never loads fonts from the network. The files here ship inside the Android APK (see `copyWeb` in
`android/app/build.gradle.kts`) and are cached by the service worker for the web version (`sw.js`).

| File | Family | Used by |
| --- | --- | --- |
| `hind-Regular.woff2`, `hind-SemiBold.woff2`, `hind-Bold.woff2` | Hind 400, 600, 700 | all text and numbers (Frutiger Aero, the only look) |

Hind is under the SIL Open Font License 1.1 (`OFL-Hind.txt`). Hind Regular is preloaded. Characters a font lacks (such as Ω in pod names)
come from the system font.

## Changing fonts

1. Put the new `.woff2` files here (Latin subset keeps them small).
2. Edit the `@font-face` blocks at the top of the `<style>` in `index.html` (and the preload line).
3. Point the `--font-display` and `--font-body` tokens at the new families.
4. Add the files to `SHELL` in `sw.js` and bump its cache version `V`.
5. Add the licence file. `copyWeb` already bundles everything in `fonts/`.

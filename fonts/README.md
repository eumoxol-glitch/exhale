# Bundled fonts

The app never loads fonts from the network. The files here ship inside the Android APK (see `copyWeb` in
`android/app/build.gradle.kts`) and are cached by the service worker for the web version (`sw.js`).

| File | Family | Used by |
| --- | --- | --- |
| `geist.woff2` | Geist (variable, 100 to 900) | Dark theme (main), all text and numbers |
| `nunito.woff2` | Nunito (variable, 200 to 1000) | Candy Gloss |
| `hind-Regular.woff2`, `hind-SemiBold.woff2`, `hind-Bold.woff2` | Hind 400, 600, 700 | Frutiger Aero |

All are under the SIL Open Font License 1.1 (`OFL-*.txt`). A browser downloads a font only when text uses it,
so Nunito and Hind cost nothing while the Dark theme is on. Characters a font lacks (such as Ω in pod names)
come from the system font.

## Changing fonts

1. Put the new `.woff2` files here (Latin subset keeps them small).
2. Edit the `@font-face` blocks at the top of the `<style>` in `index.html` (and the preload line for the main font).
3. Point the theme's `--font-display` and `--font-body` tokens at the new families.
4. Add the files to `SHELL` in `sw.js` and bump its cache version `V`.
5. Add the licence file. `copyWeb` already bundles everything in `fonts/`.

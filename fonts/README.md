# Bundled fonts

The app never loads fonts from the network. The files here ship inside the Android APK (see `copyWeb` in
`android/app/build.gradle.kts`) and are cached by the service worker for the web version (`sw.js`).

| File | Family | Covers |
| --- | --- | --- |
| `outfit-latin.woff2` | Outfit (variable, weights 100 to 900) | headings and numbers (`--font-display`) |
| `manrope-latin.woff2` | Manrope (variable, weights 200 to 800) | body text (`--font-body`) |
| `manrope-greek.woff2` | Manrope, Greek subset | the Ω in pod names |

Both are under the SIL Open Font License 1.1 (`OFL-*.txt`), taken from Google Fonts.

## Changing fonts

1. Put the new `.woff2` files here (subset to Latin to keep them small; add a subset for any other
   characters the app shows, like Greek for Ω).
2. Edit the `@font-face` blocks at the top of the `<style>` in `index.html`, and the two
   `<link rel="preload">` lines above it.
3. Point `--font-display` and `--font-body` (theme tokens on `:root`) at the new families.
4. Add the files to `SHELL` in `sw.js` and bump its cache version `V`.
5. Add the licence file. `copyWeb` already bundles everything in `fonts/`.

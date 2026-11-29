# Exhale perf test

A separate Android app (package `app.exhale.perftest`) that measures how this phone's WebView and Canvas cope with
the visual effects the themes use: frosted glass, glossy plastic, the moving wave, soap-film shimmer, the Today
screen in each theme and the native bubble skins. It runs on its own (about 3 minutes), then shows the results with
a **Copy results** button. It has no permissions, sends nothing anywhere, and can't see Exhale's data.

- `web/lab.html`: the effect tests (`?t=<test>`), each measured for 6 s with requestAnimationFrame.
- `web/app/` (copied at build time from the repo root): the real app, used by the Today tests in each theme.
- `app/`: the runner. It also records Android frame metrics, CPU time of the app process, and bubble draw times.

Build: `gradle assembleRelease` in this folder (needs ANDROID_HOME). Signed with the debug key on purpose:
it is a test tool, not the app. Published as its own GitHub release (`perftest-v*`), never as "Latest".

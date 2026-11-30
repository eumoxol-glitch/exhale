# Exhale data model (schema v2)

All data lives on the phone in `localStorage` under the key `exhale.v1` (the key name is historical; the schema
version is inside, at `core.v`). The model and every rule that reads it are pure functions in the
`<script id="exhale-core">` block of `index.html`, exposed as `ExhaleCore`. Nothing in that block touches the DOM,
storage or the clock: functions that need the time take `now` in ms. Tests load that block on its own.

```
{ core: {...}, months: { "YYYY-MM": {...}, ... } }
```

`core` holds settings, kit and the plan. `months` holds logged events, one bucket per calendar month of the event
time `t`. The split exists so the optional cloud sync can write one small document per month.

## Loading and migration

On every load the app runs `ExhaleCore.migrate(stored, now)`:

1. `core.v` missing or 1: convert from v1 (see below), then normalise.
2. `core.v` 2: normalise only. Normalise fills missing fields with defaults, coerces types, drops items without a
   valid time and month keys that aren't `YYYY-MM`.
   It also drops `set.theme` (the old look picker: Frutiger Aero is now the only look), so old data and backups load as Aero.
3. `core.v` above 2: refused (`newer`). Restore shows "That backup is from a newer version of Exhale".

Migration is idempotent: `migrate(migrate(x))` deep-equals `migrate(x)`, also after a JSON round trip. Before the
first v1 to v2 migration, the untouched v1 text is copied to `exhale.v1.pre2` (once, never overwritten). If the
stored text can't be parsed or migrated at all, it is copied to `exhale.broken` and the app starts fresh, so nothing is
overwritten without a copy.

### v1 to v2

v1 is the format of the original web app (`main` branch) and of the Android app before this change. Both share one
shape: `core.set`, `core.plan.phases` (week-based), `core.prods` and month lists `s x c b`.

| v1 | v2 |
| --- | --- |
| `plan.phases` with `weeks`, `adj`, `post` | Replaced by the rule-gated plan. The old plan is kept as `core.legacy.plan`. The phase running at migration time maps to the new step with the nearest strength (ties to the higher strength); the open-ended last phase maps to "Stop the vape". Old postpone counts are dropped. |
| pod `fitted` | One `p` (new pod) event at that time; `fitted` is removed. |
| pod name `"... 0.6 Ω"` | `ohm: 0.6` |
| liquid `pod: "0.6 Ω pod"` | `podId` of the pod with that resistance, `''` if none |
| session `tag` | kept verbatim; `trigger` set when the tag maps onto the shared list (Boredom to Phone/bored, Social to With smokers, Coffee, After a meal, Waking up, Stress, Alcohol unchanged), else `''` |
| session without pod | `pod` from its liquid's `podId`; `''` means "Pod unknown" and is left out of per-pod stats |
| slip `tag` "Stress, Vape empty" | kept; `trigger` = first tag that maps; `hadVape: 'empty'` if "Vape empty" was ticked |
| SOS `ok: true / false` | `outcome: 'passed' / 'session'` (the old second button was "I vaped anyway"); `ok` kept |

## core

| Field | Meaning |
| --- | --- |
| `v` | schema version, 2 |
| `u` | last change (ms), used by cloud sync |
| `set` | settings, below |
| `plan` | step-down plan and history, below |
| `prods` | liquids and pods, below |
| `plans` | if-then plans, at most 3: `{id, trigger, text, t}` |
| `away` | unconfirmed day ranges `{from, to, t}` (day keys `YYYY-MM-DD`), see "Away days" |
| `legacy` | `{plan}` from v1, for reference only; `null` on new installs |

### core.set

| Field | Default | Meaning |
| --- | --- | --- |
| `quit` | 28 Nov 2026 00:00 (owner default) | quit date and time |
| `cpd` | 20 | cigarettes a day before |
| `pack`, `per` | 10, 20 | pack price in EUR, cigarettes per pack (editable prices) |
| `limP`, `limM` | 12, 10 | session soft guide: puffs, minutes (advisory, never a cap) |
| `vib`, `snd`, `sosHaptics` | true | feedback |
| `popMode` | `auto` | web pop-out counter style |
| `scheme` | `auto` | appearance: `auto` = dark from sunset to sunrise at `place` (sun times worked out on the phone, `ExhaleSun` in `<head>`), `light` / `dark` fixed. Settings > Appearance. Applied before the first paint as `data-scheme` on `<html>`; re-checked at the next sunrise or sunset and on every return to the app |
| `place` | `null` | where the sun times are for: `null` = the time zone's own city (`ExhaleSun.ZONES`, e.g. Europe/Berlin is Berlin; unknown zones use the UTC offset); else `{name, lat, lon}` from the bundled city list, or "My location" (coarse Android location or the browser's, rounded to 0.1°, asked only when the user taps it). Never leaves the phone except in a backup |
| `motion` | `auto` | `auto` follows the phone; `reduce` = the app's "Less motion" |
| `poison` | `bonn` | poison centre shown in Guide > Urgent help (ids in `POISON_CENTRES`) |
| `cur` | first liquid | liquid in use |
| `lastBackup`, `restored` | 0 | times (ms) |
| `lastOpen` | 0 | last app open, for away days |
| `safetySeen` | 0 | when the one-time safety screen was seen (0 = not yet) |
| `whatsNew` | 0 | last schema whose "What's changed" screen was seen |
| `reason` | `''` | "My reason" line |
| `remind` | false | opt-in plan reminders |
| `checkinHour` | 4 | the check-in day starts at this hour |

### core.prods

Liquid: `{id, kind:'liquid', name, flav, mg, mix, podId, pod, price, bottleMl, stock, rate, again, notes}`

- `mg`: free number. Presets offered: 20, 12, 10, 6, 3, 0 (`ExhaleCore.STRENGTH_PRESETS`).
- `mix`: `null` or `{a, b, ra, rb}`: two strengths and their parts. `liquidMg()` uses the mix when set, e.g.
  6 + 0 at 1:1 = 3 mg. The mix only sets the strength; it does not track the two source bottles.
- `price`: per bottle, editable. `bottleMl`: default 10.
- `stock`: `null` (not counted) or `{ml, at}`: what was counted at time `at`. Remaining =
  `ml + bottles bought after at x bottleMl - ml refilled after at` (`stockMl()`). Derived, so undoing a refill or a
  purchase fixes the stock too.

Pod: `{id, kind:'pod', name, flav, ohm, pod, fillMl, price, rate, again, notes}`. `fillMl` default 2. When it was
last fitted comes from the `p` events (`podFitted()`).

### core.plan

```
{ start, steps: [step...], history: [entry...] }
step  = {id, name, mg, options, minDays, target, note, skippable, final}
entry = {id, step, mg, pod, start, end, by: 'start'|'down'|'back', postpones: [{t, until, reasons, auto}], dismissed: [ids]}
```

Default steps (`defaultSteps()`): Settle 20 mg (84 days, and 84 days since the last cigarette), Step 1 10 or 12 mg
(21), Step 2 6 mg (21), Step 3 3 mg (14, skippable), Step 4 0 mg (14), Stop the vape (final). `target` is the old
sessions-a-day guide, still shown by the current screens until the new design replaces them.

The current step is the last history entry. Step down, step back and postpone each add to the history; nothing is
rewritten, so the history shows every step, strength, start, postpone and step back.

## months

Each bucket: `{u, del: [ids], s, x, c, b, k, r, n, p}`. `del` lists deleted ids so cloud sync can merge.

| List | Item | Notes |
| --- | --- | --- |
| `s` session | `{id, t, e, p, d, prod, pod, mg, tag, trigger}` | `p` puffs, `d` draw ms, `prod` liquid id, `mg` strength at the time |
| `x` cigarette (slip) | `{id, t, note, trigger, hadVape, next, tag, unknownTime?}` | `hadVape`: `yes`, `no`, `empty` or `null`; `next`: "Next time, I'll..." |
| `c` SOS | `{id, t, kind, outcome, ok, trigger}` | `kind`: `smoke`, `vape`, `null` (no longer asked; kept for old data); `outcome`: `passed`, `eased`, `session`, `closed`; `trigger`: optional reason picked after It passed or Have a session instead, `''` if skipped (added in 1.0.20, filled with `''` on load, schema stays 2) |
| `b` purchase | `{id, t, pid, name, price, qty}` | `price` is what was paid; `qty` bottles or items |
| `k` check-in | `{id, t, day, cigs, urge, stress, close, closeNote, alcohol, conf, confT, edited?}` | about `day` (yesterday by default), one per day, editable |
| `r` refill | `{id, t, ml, mg, pod, liquid}` | `mg` copied from the liquid at the time |
| `n` said no | `{id, t, trigger}` | `trigger`: optional reason picked right after "Said no to one" (asked since 1.0.20) |
| `p` new pod fitted | `{id, t, pod}` | also used to leave coil changes out of the compensation check |

Check-in fields: `urge` 0 to 5 (none, slight, moderate, strong, very strong, extremely strong; 3+ is "strong"),
`stress` and `close` ("nearly smoked") yes/no, `alcohol` optional, `conf` 0 to 10 with its own time `confT`.
`null` always means "not answered". A missing day has no check-in at all: missing is missing, never zero.

Cigarettes have one source of truth, the `x` list. The check-in's `cigs` records what was entered; raising it is
meant to create time-unknown slips for that day.

Triggers: one shared list for sessions, slips, said-no and SOS (`ExhaleCore.TRIGGERS`): Coffee, After a meal, Waking
up, Stress, Alcohol, With smokers, Phone/bored, Tired, Low mood, Hungry, Lonely.

## Away days

`markAway(state, now)` runs on every open. If 3 or more whole days passed without an open, those days are stored in
`core.away` as unconfirmed. Smoke-free days skip them (paused, not zero) until "Any cigarettes while you were away?"
is answered with `confirmAway(state, now, {day: count})`, which logs time-unknown cigarettes at midday and clears
the list. The cigarette readiness rule is amber while unconfirmed days fall in its 14-day window.

## Rules

All in `ExhaleCore`; thresholds in `ExhaleCore.RULES`. They are working choices, not published values.

- `smokeFreeDays`: days from the quit day to today with no cigarette logged, away days paused.
- `canStepDown(state, now)` returns `{ok, failing, rules, due, dueAt, next}`. Each rule is green, red or amber
  (not enough data; amber does not pass):
  - Settle only: 84 days since the last cigarette (or the quit date).
  - days in step at least the step's `minDays`.
  - no cigarettes in the last 14 days (amber if unconfirmed away days are in that window).
  - at least 5 check-ins in the last 7 days (amber otherwise).
  - strong urge (3+) on at most 1 of the last 7 days.
  - latest confidence at least 7, answered in the last 7 days (amber if none).
  - stressful days at most 2 of the last 7.
  - no compensation (after a drop).
- `compensation`: from day 8 of a step entered by stepping down, same pod only. Mean per day over the last 7 full
  days against the 14 days before the drop, on puffs and on ml refilled. Over 1.3x on either counts; ml only counts
  with at least 2 refills in each window, otherwise puffs decide alone. The day of a
  new pod and the day after, and away days, are left out of both windows. Needs 7 usable baseline days and 4
  recent ones, else unknown. At day 21 and later, still over suggests an in-between strength (`inBetweenMg`) or one
  step back.
- `dueAt`: step start + `minDays` (Settle: also 84 days after the last cigarette), moved by postpones.
  `autoPostpone` runs on every open: due and not ready postpones 7 days and stores the failing rule ids.
- `stepBackOffer`: any cigarette since the step started, or 2+ "nearly smoked" in the last 7 days. Never in Settle.
  Offered once per event: `dismissStepBack` stores the ids behind the offer in the history entry's `dismissed`, and
  only a new cigarette or a new near miss brings it back.
  `applyStepBack` starts the previous step again (the step clock resets); smoke-free days are untouched.
- `lowStock`: per counted liquid, low when under one pod fill, or not enough (at the last 14 days' rate) to last
  until shops reopen after a Sunday or German national public holiday starting in the next 2 days.
- `podStats`, `nicotineWeek` (ml x mg): per pod, never pooled; sessions without a pod are left out.
- `savings`: cigarette money not spent minus everything bought since the quit date.

## Stats

`ExhaleCore.stats(state, now, period)` returns everything a Stats screen needs for one period, built only from
what is already logged. Periods (`STATS_PERIODS`): `week` = this calendar week, Monday 00:00 to now; `4weeks` =
the last 28 days including today; `all` = from the quit day, or the first thing logged if earlier. Items after
`now` are never counted. Returned fields:

| Field | From | Meaning |
| --- | --- | --- |
| `period`, `from`, `to`, `days` | | the period; `days` counts calendar days including today |
| `slips` `{total, given, none, reasons, time}` | `x` | cigarettes. `reasons`: `[{reason, n}]`, most first (ties by name). Every reason ticked on a cigarette counts once (`tag`, comma list; legacy tags mapped by `LEGACY_TRIGGERS`; "Vape empty" is a fact, not a reason); `trigger` is used only when `tag` is empty. `none`: cigarettes with no reason |
| `sessions` `{total, given, none, reasons, puffs, time}` | `s` | vape sessions, one reason each (`trigger`, else the legacy `tag`) |
| `*.time` `{hours[24], bands, weekday[7], weekdayDays[7], unknownTime, peakHour, busiestDay}` | `t` | `bands` (`BANDS`): morning 4-11, midday 11-15, afternoon 15-19, evening 19-23, night 23-4. Weekdays (Monday = 0) follow the check-in day, which starts at `set.checkinHour` (04:00), so 01:00 Saturday counts for Friday. Time-unknown cigarettes (`unknownTime`: "Earlier", away days) count for the weekday only. `weekdayDays`: how many of each weekday the period holds. `busiestDay`: `null` on a tie or with no data; `peakHour`: `null` with no data |
| `sos` `{total, outcomes, helped, kinds}` | `c` | Craving SOS uses; `outcomes` per `SOS_OUTCOMES`; `helped` = passed + eased; `kinds` smoke / vape / unknown |
| `slips.hadVape` `{answered, without, no, empty}` | `x` | cigarettes where "Did you have your vape with you?" was answered, and how many of those were without it (`no` or `empty`) |
| `resisted` `{total, given, none, reasons, saidNo, sos, time}` | `n`, `c` | the Stats "Said no" view: said no, plus SOS uses that `passed` or `eased`; reasons from their `trigger` |
| `saidNo` `{total, given, none, reasons}` | `n` | said no only |
| `cigarettes` `{thisWeek, lastWeek}` | `x` | cigarettes this calendar week (Monday to now) and last week, whatever the period |
| `checkins` `{days, nearlySmoked, stressful, strongUrge}` | `k` | check-ins about days in the period; strong urge = `urge` 3+ |
| `smokeFree` `{days, free, slipDays, paused}` | `x`, `core.away` | days from the quit day on: free, with a cigarette, or paused (unconfirmed away) |
| `weeks` `[{start, days, free, slipDays, paused}]` | same | the smoke-free trend per calendar week (Monday `start` key), oldest first, from the quit week on; the current week runs to today. 1 week for `week`, 4 for `4weeks`, all for `all` |
| `money` `{notSmoked, notSpent, spent, net, cigs}` | `set`, `x`, `b` | as `savings()` but for the period, from the quit date on |

Helpers also exported: `weekStart`, `statsRange`, `dayStrip(state, now, n)` (last n days: `{day, slips, paused, before}`), `cigWeeks(state, now)`, `smokeFreeRange(state, from, now)`,
`smokeFreeWeeks(state, now, weeks)`, `moneyRange(state, from, now)`.

Not logged, on purpose (owner wants fewer questions): where/who for any event, craving strength per event (only the
daily check-in urge exists).

## Backups

`backup()` writes `{app: 'exhale', v: 2, at, core, months}`. `checkBackup(text, now)` accepts v1 and v2 backups (from
this app and from the original web app), with or without mail text around the JSON. It returns the migrated data or
an error message and never touches the current data: Restore only replaces anything after a valid backup and a
confirm.

## Tests

```
npm test        # node unit tests for ExhaleCore (tests/core.test.mjs)
npm run e2e     # headless browser checks (tests/e2e.mjs), needs playwright-core and Chromium
```

`tests/fixtures/main-backup.json` and `android-v1-backup.json` are real v1 backups made by running the old apps
headless with test data.

## Android bridge queue

The native bubble and session notification never change the data directly. They append to a queue in the app's
SharedPreferences (`Store.kt`), which the page folds in through `window.exhaleNativeSync()`:
`{op:'puff', t, d}` adds a puff (d = hold time in ms), `{op:'undo', t}` removes the latest puff, `{op:'end', t}`
ends the session at `t`. While an `end` is queued, the native side treats the session as off.
Launcher shortcuts call `window.exhaleShortcut('sos' | 'start')`; the web version uses `index.html?go=sos|start`.

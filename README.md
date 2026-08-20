# Shab

A week planner for people whose shifts change every week.

Most calendar apps assume you decide when you work. On a rotating roster you don't —
the shift is handed to you, it changes with little notice, and it can change again
mid-week. Shab treats the roster as an input you can edit at any moment, and spends
its attention on the things that actually get squeezed out: prayer, sleep, health,
food, and long-term work that has no deadline this week.

**Live:** https://USERNAME.github.io/shab/

---

## What it does

- **Roster you can edit any time.** Set one day, paste a whole week, or copy last
  week. Nothing assumes Monday. Any start time, any length.
- **Shift-relative scheduling.** The day is built from the shift outward — home,
  wind-down, core sleep, wake, focus, meal, nap, leave. The clock times slide; the
  shape doesn't.
- **Split sleep by default.** A core block after the shift plus a nap before the
  next one. Daytime sleep fragments in the heat, so eight hours in bed yields less
  than eight at night; the nap recovers the difference.
- **Free-hours forecast.** Every day header shows the discretionary time that
  roster leaves you, so a crushed turnaround is visible before you live it.
- **Commitments, not fixed blocks.** Add what you're working on with a weekly
  target. Tier 1 runs daily and shrinks before it is skipped. Tier 2 gets exactly
  one slot per work day, given to whichever is furthest behind. Tier 3 waits for
  off days.
- **Break timer.** Start and stop it as many times as you like; it tracks against
  your allowance instead of pretending the break happens on schedule.
- **Logging that earns its keep.** Namaz per prayer, sleep hours and what disrupted
  them, food in plain words, and — when a block doesn't happen — what you did
  instead. The weekly review is built from these, not from the plan.
- **Prayer times** fetched monthly from AlAdhan and cached offline, with a manual
  fallback. A prayer falling inside sleep moves to waking; Fajr instead delays
  sleep by twenty minutes so it isn't slept through.
- **Zoom** from 20 to 140 px per hour — buttons, `+`/`−`, Ctrl-scroll, or pinch.
  Block text thins out as blocks shrink so it never overlaps.
- Works offline, installs as a PWA, and prints.

## Running it

Any static host. No build step, no dependencies, no API keys.

```bash
git clone https://github.com/USERNAME/shab.git
cd shab
python3 -m http.server 8000   # then open http://localhost:8000
```

A plain `file://` open mostly works, but service workers and geolocation need
`http://localhost` or HTTPS.

## Deploying to GitHub Pages

```bash
git init && git add -A
git commit -m "Shab: shift-week planner"
git branch -M main
git remote add origin https://github.com/USERNAME/shab.git
git push -u origin main
```

Then **Settings → Pages → Source: Deploy from a branch → `main` / root**.
Live in a minute or two. `.nojekyll` is included so nothing gets filtered.

After deploying a change, bump `CACHE` in `sw.js` or the service worker will keep
serving the old files.

## First run

1. **Set week** — enter the roster. Quick-paste accepts `Mon 20, Tue 20, Wed 18,
   Thu off, Fri 23:30`.
2. **Commitments** — adjust the defaults, add your own, set weekly targets.
3. **Settings** — commute, sleep, and your coordinates, then *Refresh prayer times*.
4. **Log day** each day. The review is only as good as this.

## Data

Everything lives in this browser's `localStorage` under the `shab:` prefix. Nothing
is sent anywhere. The only network call is to AlAdhan for prayer times.

Export a backup from Settings every few weeks — clearing site data wipes it.

## Files

| | |
|---|---|
| `index.html` | structure |
| `styles.css` | all styling, print and density rules |
| `app.js` | schedule engine, rendering, storage |
| `sw.js` | offline cache |

`app.js` exports its engine functions under CommonJS, so `buildDay`, `freeMins` and
`normalize` can be tested headlessly.

## Design notes

**A day with no roster entry is unknown, not off.** Assuming otherwise invents free
time that doesn't exist, so unset days render as a prompt.

**One rotating project per work day, not two.** The realistic cognitive ceiling after
a nine-hour night shift is two to three hours. Scheduling five is how a plan dies in
week two.

**Backward rotation is the thing that hurts.** Finishing at 08:00 and starting again
at 18:00 leaves almost nothing. Days like that are labelled rather than filled with
work that won't happen. If you can influence the roster, ask for forward rotation —
early, then mid, then late.

**The break carries no study.** After hours on the phones it is recovery time, and
loading it means doing neither thing properly.

## Licence

MIT.

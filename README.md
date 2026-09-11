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
  wind-down, sleep, wake, focus, meal, nap, leave. The clock times slide; the
  shape doesn't.
- **Sleep that follows the rotation.** After a night shift the block is split: a
  core after the shift plus a nap before the next one, because daytime sleep
  fragments in the heat. After a day or evening shift it is one unbroken block,
  placed so it lands you awake in time rather than at the moment you walk in.
- **Nights that carry over.** A shift finishing at 05:00 draws its commute, its
  wind-down and its sleep onto the following morning, whether or not that day has
  a roster of its own yet.
- **Free-hours forecast.** Every day header shows the discretionary time that
  roster leaves you — on both sides of the shift — so a crushed turnaround is
  visible before you live it.
- **Commitments, not fixed blocks.** Add what you're working on with a weekly
  target. Tier 1 runs daily and shrinks before it is skipped. Tier 2 gets exactly
  one slot per work day, given to whichever is furthest behind. Tier 3 waits for
  off days.
- **Break timer.** Start and stop it as many times as you like; it tracks against
  your allowance instead of pretending the break happens on schedule.
- **Logging that earns its keep.** Namaz per prayer, sleep hours and what disrupted
  them, food in plain words, and — when a block doesn't happen — what you did
  instead. Saved as you tap, and you can step back a day, which is what a night
  worker finishing at 06:00 actually needs. The weekly review is built from these,
  not from the plan.
- **Prayer times** fetched monthly from AlAdhan and cached offline, with a manual
  fallback. A prayer falling inside sleep moves to waking; Fajr instead delays
  sleep by twenty minutes so it isn't slept through.
- **Zoom** from 24 to 160 px per hour — buttons, `+`/`−`, Ctrl-scroll, or pinch.
  Block text thins out as blocks shrink so it never overlaps.
- Works offline, installs to the Home Screen, and prints.

## Getting around

Five tabs, and settings are not one of them floating over the calendar:

| | |
|---|---|
| **Now** | What is happening this minute, the three buttons that log it, today at a glance, and what is next |
| **Week** | The calendar — one day, three days, or seven |
| **Log** | Namaz, sleep, food, for today or any earlier day |
| **Review** | The week you actually had, built from the logs |
| **More** | Set the week, commitments, settings, backup, and the health and food guides |

Everything under **More** opens as its own page with a back button, rather than a
sheet dropped on top of whatever you were looking at.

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

The service worker is network-first for `index.html`, `app.js` and `styles.css`,
so a deploy reaches phones on the next load without any cache-busting ritual.
Bumping `CACHE` in `sw.js` is still good hygiene — it sweeps stale entries — but
it is no longer what decides whether anyone sees your change. When a new version
installs while the app is open, the page offers a Reload button.

## First run

1. **More → Set the week** — enter the roster. Quick-paste accepts
   `Mon 20, Tue 20, Wed 18, Thu off, Fri 23:30`. Set yesterday too, or this
   morning has nothing to build from.
2. **More → Commitments** — adjust the defaults, add your own, set weekly targets.
3. **More → Sleep & shift** and **Prayer times** — commute, sleep, coordinates,
   then *Refresh prayer times*.
4. **Log** each day. The review is only as good as this.

On iPhone, open the site in Safari and use **Share → Add to Home Screen**. It then
runs full-screen with its own icon, respects the notch and the home indicator, and
works with no signal.

## Data

Everything lives in this browser's `localStorage` under the `shab:` prefix. Nothing
is sent anywhere. The only network call is to AlAdhan for prayer times.

Export a backup from **More → Backup & data** every few weeks — clearing site data wipes it.

## Files

| | |
|---|---|
| `index.html` | the shell: five tab panels, a page stack, a sheet |
| `styles.css` | all styling — safe areas, density tiers, print |
| `app.js` | schedule engine, rendering, storage |
| `sw.js` | offline cache, network-first on the app shell |
| `icon-*.png` | Home Screen icons; iOS ignores an SVG `apple-touch-icon` |

`app.js` exports its engine under CommonJS, so `buildDay`, `nightPlan`, `freeMins`
and `normalize` can be tested headlessly with nothing but a `localStorage` stub.

## Design notes

**A day with no roster entry is unknown, not off.** Assuming otherwise invents free
time that doesn't exist, so unset days render as a prompt.

**One rotating project per work day, not two.** The realistic cognitive ceiling after
a nine-hour night shift is two to three hours. Scheduling five is how a plan dies in
week two.

**Backward rotation is the thing that hurts.** Finishing at 07:00 and starting again
at 14:00 leaves almost nothing, and no arrangement of that day yields eight hours.
The shift time is a fact, so the sleep is what gets cut: the block is clipped
against the moment you have to leave and labelled as cut short, rather than the
shift being drawn as if it started late. If you can influence the roster, ask for
forward rotation — early, then mid, then late.

**A day with no roster is unknown in both directions.** If yesterday is unset there
is no way to know when you got to bed, so this morning says so instead of filling
itself with study at one o'clock.

**The break carries no study.** After hours on the phones it is recovery time, and
loading it means doing neither thing properly.

## Licence

MIT.

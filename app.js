/* Shab — a week planner for people whose shifts change every week.
   The roster is an input you don't control. The point of the app is what
   survives it: prayer, sleep, health, and the long-term work. */
'use strict';

const BUILD = '2';

/* ==================== constants ==================== */
const CAT = {
  sleep:['Sleep','#3D5A8A'], nap:['Nap','#4A6A9E'], shift:['Shift','#6E4A7E'],
  pray:['Prayer','#2E7D6B'], deep:['Focus','#C77D3E'], lang:['Language','#9C5B6B'],
  admin:['Errands','#4A6D8C'], body:['Food / body','#7A6A4A'], move:['Commute','#3A4258'],
  free:['Open','#2E3A52'], brk:['Break','#3F7A6E'], unset:['Not set','#2E3A52']
};
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const DAYFULL = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const PRAYERS = ['Fajr','Zuhr','Asr','Maghrib','Isha'];
const NZ = ['ontime','late','missed'];

const DEFAULT_COMMITMENTS = [
  {id:'hsk',  name:'HSK 3',                 cat:'deep', tier:1, target:420, min:45, color:'#C77D3E', active:true,
   why:'Unlocks the MSc certificate, HEC equivalence and PhD applications at once. Everything else is downstream of it.'},
  {id:'ger',  name:'German A1–A2',          cat:'lang', tier:2, target:180, min:45, color:'#9C5B6B', active:true, why:''},
  {id:'app',  name:'Applications / Chevening', cat:'deep', tier:2, target:240, min:60, color:'#D08A4E', active:true, why:''},
  {id:'res',  name:'Research article',      cat:'deep', tier:2, target:240, min:60, color:'#B8703A', active:true, why:''},
  {id:'walk', name:'Exercise / walk',       cat:'body', tier:2, target:150, min:30, color:'#7A6A4A', active:true, why:''},
  {id:'docs', name:'Errands / documents',   cat:'admin',tier:3, target:240, min:60, color:'#4A6D8C', active:true,
   why:'Public offices open roughly 09:00–17:00. Whether you get any overlap at all depends entirely on this week’s roster.'}
];

const DEF = {
  sleepTotal: 8, napOn: true, napMins: 90,
  windDown: 30, commute: 30, defaultShiftHours: 9,
  breakEntitlement: 60,
  lat: 31.5204, lng: 74.3587, city: 'Lahore', method: 1, school: 1,
  hourH: 52, notify: false,
  pray: {Fajr:'04:15', Zuhr:'12:25', Asr:'17:00', Maghrib:'18:50', Isha:'20:20'},
  commitments: DEFAULT_COMMITMENTS,
  tab: 'now', view: null
};

const FOOD = {
  wake:"Break the fast properly: eggs, daal, chicken, yogurt, fruit. This is your real breakfast whatever the clock says. Protein first — it is what makes the block after it work instead of being an hour of staring.",
  main:"The largest meal of the day, before the shift, never inside it. Roti or rice, daal or chicken, a cooked vegetable, salad, yogurt. Insulin sensitivity is far better in the evening than in the small hours, so front-load carbohydrate here. Cook double — tomorrow's box comes out of this pot.",
  brk:"Light and protein-forward. Boiled eggs, chicken or egg sandwich on brown bread, chana chaat, yogurt, fruit, a few almonds. Not biryani, paratha, samosa or sugary chai — a heavy load mid-shift is what builds the crash a few hours later.",
  post:"Ideally nothing. If you are truly hungry: milk with two or three dates, or a small yogurt. Nothing fried, nothing heavy, no chai. A full meal here is the commonest reason shift workers cannot stay asleep."
};

const NOTE = {
  commuteHome:'Audio only — podcast or listening practice. No bright screen; light on the way home is what delays sleep.',
  core:'Blackout curtains, eye mask, fan for white noise, phone in another room. Daytime sleep fragments badly in the heat, which is exactly why the evening nap exists — the two together are the eight hours, not the core alone.',
  coreNight:'A normal night for once. Same wake time tomorrow even if it was a bad night — sleeping in is what drags the rest of the week out of shape.',
  nap:'The single highest-value ninety minutes on a night roster. Shower straight after and you start the shift genuinely awake instead of pushing through on chai.',
  crushed:'You finished late and start early. There is no usable time today, and pretending otherwise just means the meal gets skipped instead. Eat, dress, leave. Take the loss deliberately rather than by accident.',
  box:'Freeze a water bottle overnight and pack it against the box. It keeps yogurt and chicken safe through a Lahore evening and you drink it as it thaws.',
  onShift:'Your break is not scheduled — start and stop it from the button whenever you actually take it.',
  unknown:'No shift saved for this day yet. Until you set it, this is unknown time rather than free time — guessing here would invent hours you may not have.',
  unclaimed:'Left unclaimed on purpose. A week with no unscheduled hours is a week you abandon by Thursday.'
};

/* ==================== helpers ==================== */
const $  = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const pad = n => String(n).padStart(2,'0');
const t2m = t => { const [a,b] = String(t||'0:0').split(':').map(Number); return (a||0)*60 + (b||0); };
const m2s = m => { const x = ((Math.round(m)%1440)+1440)%1440; return pad(Math.floor(x/60))+':'+pad(x%60); };
const hm  = m => Math.floor(Math.max(0,m)/60)+'h'+pad(Math.round(Math.max(0,m)%60));
const key = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const midnight = d => { const x = new Date(d); x.setHours(0,0,0,0); return x; };
const monday = d => { const x=midnight(d); x.setDate(x.getDate()-((x.getDay()+6)%7)); return x; };
const addD = (d,n) => { const x=midnight(d); x.setDate(x.getDate()+n); return x; };
const dow = d => (d.getDay()+6)%7;
const esc = s => String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const nowMins = () => { const n = new Date(); return n.getHours()*60 + n.getMinutes() + n.getSeconds()/60; };
const fmtDay = (d, long) => d.toLocaleDateString('en-GB',
  long ? {weekday:'long', day:'numeric', month:'long'} : {weekday:'short', day:'numeric', month:'short'});

/* ==================== storage ==================== */
function lsGet(k, f){ try { const v = localStorage.getItem('shab:'+k); return v ? JSON.parse(v) : f; } catch(e){ return f; } }
function lsSet(k, v){ try { localStorage.setItem('shab:'+k, JSON.stringify(v)); return true; }
  catch(e){ toast('Could not save — storage is full or blocked.'); return false; } }

let S = {}, tab = 'now', view = 'day', anchor = new Date(), sel = null, lastNotified = null;

function loadSettings(){
  S = Object.assign({}, JSON.parse(JSON.stringify(DEF)), lsGet('settings', {}));
  S.pray = Object.assign({}, DEF.pray, S.pray || {});
  if (!Array.isArray(S.commitments) || !S.commitments.length) S.commitments = JSON.parse(JSON.stringify(DEFAULT_COMMITMENTS));
}
const saveSettings = () => lsSet('settings', S);

/* Every derived value is a pure function of the roster, the logs and the
   settings, so one cache keyed by date covers the lot. Anything that writes
   clears it rather than trying to work out what it invalidated. */
let dayCache = new Map(), prayCache = new Map();
function bust(){ dayCache.clear(); prayCache.clear(); }

const roster = d => lsGet('roster:'+key(d), null);
function setRoster(d, r){
  r ? lsSet('roster:'+key(d), r) : localStorage.removeItem('shab:roster:'+key(d));
  bust();
}
const dayLog = d => lsGet('log:'+key(d), {blocks:{}, namaz:{}, sleep:null, food:{}, breaks:[]});
function setDayLog(d, l){ lsSet('log:'+key(d), l); bust(); }

/* A day with no roster entry yet is genuinely unknown, not assumed off.
   Guessing here would quietly invent free time that does not exist. */
const isSet = r => !!r;
const isOff = r => !r || r.off === true;
const isWork = r => !!r && r.off !== true;
const shiftStart = r => t2m(r.start);
const shiftMins = r => Math.round((r.hours != null ? r.hours : S.defaultShiftHours) * 60);
const shiftEnd = r => (shiftStart(r) + shiftMins(r)) % 1440;
const crossesMidnight = r => shiftStart(r) + shiftMins(r) >= 1440;

/* ==================== prayer times ==================== */
async function fetchPrayerMonth(y, m){
  const ck = `pray:${y}-${pad(m)}:${S.lat.toFixed(2)},${S.lng.toFixed(2)}:${S.method}:${S.school}`;
  const hit = lsGet(ck, null);
  if (hit) return hit;
  const url = `https://api.aladhan.com/v1/calendar?latitude=${S.lat}&longitude=${S.lng}`
            + `&method=${S.method}&school=${S.school}&month=${m}&year=${y}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP '+res.status);
  const j = await res.json();
  if (!j || !Array.isArray(j.data)) throw new Error('unexpected response');
  const out = {};
  j.data.forEach(d => {
    const [dd,mm,yy] = d.date.gregorian.date.split('-');
    const t = d.timings, cut = s => String(s).split(' ')[0];
    out[`${yy}-${mm}-${dd}`] = {Fajr:cut(t.Fajr), Zuhr:cut(t.Dhuhr), Asr:cut(t.Asr),
                               Maghrib:cut(t.Maghrib), Isha:cut(t.Isha)};
  });
  lsSet(ck, out);
  return out;
}
/* Synchronous lookup used by the schedule builder; falls back to manual times.
   Memoised — the builder asks for this on every block of every visible day. */
function prayFor(d){
  const k = key(d);
  if (prayCache.has(k)) return prayCache.get(k);
  const ck = `pray:${d.getFullYear()}-${pad(d.getMonth()+1)}:${S.lat.toFixed(2)},${S.lng.toFixed(2)}:${S.method}:${S.school}`;
  const mo = lsGet(ck, null);
  const v = (mo && mo[k]) || S.pray;
  prayCache.set(k, v);
  return v;
}
async function ensurePrayer(d){
  try { await fetchPrayerMonth(d.getFullYear(), d.getMonth()+1); return true; }
  catch(e){ return false; }
}

/* ==================== schedule builder ==================== */
function seq(start){
  const o = []; let t = start || 0;
  return {
    add(title, mins, c, n, cid){ if (mins > 0.5){ o.push({t:title, s:t, e:t+mins, c, n, cid}); t += mins; } return this; },
    until(m, title, c, n, cid){ if (m > t){ o.push({t:title, s:t, e:m, c, n, cid}); t = m; } return this; },
    push(b){ o.push(b); t = Math.max(t, b.e); return this; },
    out(){ return o; }, cur(){ return t; }
  };
}

function insertPrayers(blocks, P){
  let out = blocks.map(b => ({...b}));
  PRAYERS.map(n => ({n, m: t2m(P[n])})).sort((a,b) => a.m - b.m).forEach(p => {
    let m = p.m;
    /* Sleeping through a prayer moves it to waking, which keeps Zuhr and Asr
       inside their windows. Fajr is handled earlier, by delaying sleep. */
    const sl = out.find(b => (b.c === 'sleep' || b.c === 'nap') && m >= b.s && m < b.e);
    if (sl) m = sl.e;
    let guard = 0;
    while (guard++ < 12){
      const clash = out.find(b => b.c === 'pray' && m < b.e && m + 20 > b.s);
      if (!clash) break;
      m = clash.e;
    }
    /* Late Isha used to be dropped off the end of the day entirely. Trim it
       against midnight instead so it is still visible and still loggable. */
    if (m >= 1435) return;
    const e = Math.min(m + 20, 1440);
    const i = out.findIndex(b => m >= b.s && m < b.e);
    const pb = {t:p.n, s:m, e, c:'pray'};
    if (i < 0) out.push(pb);
    else {
      const b = out[i], rep = [];
      if (m - b.s >= 5) rep.push({...b, e:m});
      rep.push(pb);
      if (b.e - e >= 5) rep.push({...b, s:e});
      out.splice(i, 1, ...rep);
    }
    out.sort((a,b) => a.s - b.s);
  });
  return out;
}

function normalize(bl, fillTitle, fillCat, fillNote){
  bl = bl.filter(b => b.e > b.s).sort((a,b) => a.s - b.s || a.e - b.e);
  const out = []; let c = 0;
  const gap = (s, e) => out.push({t: fillTitle || 'Open', s, e, c: fillCat || 'free', n: fillNote});
  bl.forEach(b => {
    let s = Math.max(b.s, c);
    const e = Math.min(b.e, 1440);
    if (e - s < 3) return;
    /* A real hole gets an Open block; a couple of minutes of rounding drift
       just gets absorbed, otherwise the day is littered with 2-minute slivers. */
    if (s > c + 8) gap(c, s);
    else if (s > c) s = c;
    out.push({...b, s, e}); c = e;
  });
  if (c < 1440 - 8) gap(c, 1440);
  return out.map((b,i) => ({...b, id: b.s + '_' + b.c + '_' + i}));
}

/* --- sleep geometry ---------------------------------------------------
   Split sleep is the night-shift case: a core block after the shift plus a
   nap immediately before the next one, because daytime sleep in Lahore
   fragments and the nap recovers what the core loses.

   A day or evening shift is a different animal. There the hours between
   getting home and a sane bedtime are usable, so the block is single and
   unbroken and gets placed where it lands you awake in time — not the
   moment you walk through the door. Sleeping at 19:00 after a 09–18 shift
   is what the old build did, and nobody does that. */
const coreMins = split => Math.round(S.sleepTotal*60 - ((split && S.napOn) ? S.napMins : 0));
const leaveFor = r => shiftStart(r) - S.commute - 5;
const MIN_BED = 21*60 + 30;
const PRE_SHIFT = 120;   /* meal, shower, dress — the routine before leaving */

/* Everything below works in minutes from the PREVIOUS day's midnight, so a
   shift, its commute and its sleep can run past 24:00 without special cases.
   buildDay clips the result into today. */
function nightPlan(date, prevR, r){
  const prevDate = addD(date, -1);
  const segs = [];
  const push = (t, s, e, c, n) => { if (e > s + 0.5) segs.push({t, s, e, c, n}); };

  if (!isWork(prevR)){
    if (!isSet(prevR)){
      /* No shift saved for yesterday, so there is no way to know when you got
         to bed. Say so instead of scheduling HSK at one in the morning. */
      const P = prayFor(date), w = 1440 + t2m(P.Fajr) + 35 + coreMins(true);
      push('Last night not set', 1440, w, 'unset',
        'Yesterday has no shift saved, so when you slept is unknown. Set yesterday and this morning fills itself in.');
      return {segs, end: w - 1440, split: S.napOn, known: false};
    }
    /* Yesterday was off: today's small hours are yours, and the sleep before
       them is anchored to Fajr rather than to a shift. */
    {
      const P = prayFor(date), F = 1440 + t2m(P.Fajr);
      push('Open — quiet hours', 1440, F, 'free',
        'You were off yesterday, so this is unclaimed. If you are awake anyway it is the most undisturbed stretch in the week.');
      push('Light snack, wind-down', F, F + 35, 'body', FOOD.post);
      const core = coreMins(true);
      push('SLEEP — core', F + 35, F + 35 + core, 'sleep', 'Off days keep the length even when the clock times move.');
      push('Wake, meal, house', F + 35 + core, F + 35 + core + 55, 'body', FOOD.wake);
      return {segs, end: F + 35 + core + 55 - 1440, split: true, known: true};
    }
  }

  const st = shiftStart(prevR), en = st + shiftMins(prevR);
  push('Shift', st, en, 'shift', NOTE.onShift);
  let t = en;
  push('Commute home', t, t + S.commute, 'move', NOTE.commuteHome);  t += S.commute;
  push('Wind-down: shower, no screens', t, t + S.windDown, 'body', FOOD.post); t += S.windDown;

  const wdEnd = t;
  const clock = ((wdEnd % 1440) + 1440) % 1440;
  /* Home between 01:00 and 14:00 means a night shift just ended: go straight
     down, split the sleep, nap before the next one. */
  const split = clock >= 60 && clock < 14*60;
  const core = coreMins(split);
  let bed = wdEnd;

  if (split){
    /* Fajr landing just after you get in: pray it, then sleep, rather than
       sleeping through it and being woken by it twenty minutes later. */
    const dayIdx = Math.floor(wdEnd / 1440);
    const P = prayFor(addD(prevDate, dayIdx));
    const F = dayIdx*1440 + t2m(P.Fajr);
    if (bed < F && F < bed + 100) bed = F + 20;
  } else if (clock >= 15*60 && clock < MIN_BED){
    /* Home in the afternoon or early evening. Use the evening; go to bed at a
       normal hour, or earlier if tomorrow starts early enough to demand it. */
    bed = Math.floor(wdEnd/1440)*1440 + MIN_BED;
    if (isWork(r)) bed = Math.min(bed, Math.max(wdEnd, 1440 + leaveFor(r) - PRE_SHIFT - core));
  }

  if (bed > wdEnd) push('Open — evening', wdEnd, bed, 'free',
    'Awake and at home with the next shift still far off. This is the most reliable working time an early or mid shift gives you.');
  push('SLEEP — core', bed, bed + core, 'sleep', split ? NOTE.core : NOTE.coreNight);
  push('Wake, wudu, first meal', bed + core, bed + core + 40, 'body', FOOD.wake);

  return {segs, end: bed + core + 40 - 1440, split, known: true};
}

/* The visible slice of last night, in today's clock.

   Backward rotation — finishing at 07:00 and starting again at 14:00 — is
   the case that hurts, and there the sleep simply does not fit. The shift
   time is a fact and the sleep is what gets cut, so clip it against the
   moment you have to leave and say so, rather than drawing the shift as if
   it started an hour and a half late. */
function nightHalf(date, prevR, r){
  const p = nightPlan(date, prevR, r);
  let segs = [];
  p.segs.forEach(b => {
    const s = Math.max(0, b.s - 1440), e = Math.min(1440, b.e - 1440);
    if (e > s + 0.5) segs.push({...b, s, e});
  });
  let end = clamp(p.end, 0, 1440), cut = false;
  if (isWork(r)){
    const latest = leaveFor(r) - 15;
    if (end > latest){
      cut = true;
      segs = segs.map(b => b.e > latest
        ? {...b, e: latest, t: b.c === 'sleep' ? b.t + ' (cut short)' : b.t,
           n: b.c === 'sleep' ? 'Cut short: you finish at ' + m2s(shiftEnd(prevR))
              + ' and start again at ' + r.start + '. There is no arrangement of this day that gives you '
              + S.sleepTotal + ' hours — take the nap seriously and, if you can influence the roster at all, '
              + 'ask for forward rotation: early, then mid, then late.' : b.n}
        : b).filter(b => b.e > b.s + 0.5);
      end = latest;
    }
  }
  return {segs, end, split: p.split, known: p.known, cut};
}

/* The part of tonight's wind-down and sleep that happens before midnight.
   nightPlan for tomorrow already works in today's minutes, so this is just
   the slice of it that lands before 24:00, minus the shift it already drew. */
function eveningTail(date, r){
  const nx = addD(date, 1);
  return nightPlan(nx, r, roster(nx)).segs
    .filter(b => b.c !== 'shift' && b.s < 1440)
    .map(b => ({...b, e: Math.min(b.e, 1440)}))
    .filter(b => b.e > b.s + 0.5);
}

function freeMins(date){
  const r = roster(date);
  if (!isSet(r)) return null;
  const n = nightHalf(date, roster(addD(date,-1)), r);
  let f = (r.off ? 1440 : leaveFor(r)) - n.end;
  /* A day or evening shift leaves its free time on the far side of the shift,
     which the morning-only measure used to miss entirely. */
  if (!r.off && !crossesMidnight(r))
    eveningTail(date, r).forEach(b => { if (b.c === 'free') f += b.e - b.s; });
  return f;
}

/* --- commitment allocation --------------------------------------------
   Which project gets the rotating slot is decided by which is furthest
   behind its weekly target, not by a fixed weekday map. That way the
   roster can do whatever it likes and the portfolio still balances. */
function weekProgress(ws){
  const done = {};
  for (let i = 0; i < 7; i++){
    const lg = dayLog(addD(ws, i));
    Object.values(lg.blocks || {}).forEach(v => {
      if (v.st === 'done' && v.cid && v.mins) done[v.cid] = (done[v.cid] || 0) + v.mins;
    });
  }
  return done;
}
const activeC = tier => S.commitments.filter(c => c.active && c.tier === tier);

function pickRotating(ws, exclude){
  const done = weekProgress(ws);
  const pool = activeC(2).filter(c => !exclude.includes(c.id));
  if (!pool.length) return null;
  return pool.map(c => ({c, deficit: c.target - (done[c.id] || 0)}))
             .sort((a,b) => b.deficit - a.deficit)[0].c;
}

function buildDayRaw(date, r, prevR){
  const P = prayFor(date);
  const ws = monday(date);
  const night = nightHalf(date, prevR, r);
  const s = seq(night.end);
  night.segs.forEach(b => s.push(b));

  /* An unknown day is not an off day. Show the night you already know about
     and leave the rest explicitly blank rather than inventing free hours. */
  if (!isSet(r)){
    s.until(1440, 'Shift not set', 'unset', NOTE.unknown);
    return normalize(insertPrayers(s.out(), P), 'Shift not set', 'unset', NOTE.unknown);
  }

  if (!r.off){
    const leave = leaveFor(r);
    const napM = (night.split && S.napOn) ? S.napMins : 0;
    let avail = leave - s.cur();

    if (avail < 90){
      s.until(leave, 'CRUSHED TURNAROUND — eat, dress, go', 'body', NOTE.crushed);
    } else {
      const meal   = clamp(Math.round(avail*0.22), 30, 60);
      const shower = clamp(Math.round(avail*0.10), 18, 30);
      const nap    = (avail - meal - shower > napM + 45) ? napM : 0;
      let work = avail - meal - shower - nap;

      /* tier 1 — every single day, shrink before you skip */
      activeC(1).forEach(c => {
        if (work <= 0) return;
        const want = Math.min(Math.round(c.target/7), work);
        if (want >= Math.min(c.min, work)){ s.add(c.name, want, c.cat, c.why, c.id); work -= want; }
      });
      /* tier 2 — exactly one per work day. Two long blocks after a nine-hour
         night shift is a plan that dies in week two. */
      const used = activeC(1).map(c => c.id);
      const pick = work >= 40 ? pickRotating(ws, used) : null;
      if (pick){
        s.add('Break — walk, water', 12, 'free');
        s.add(pick.name, Math.min(Math.max(pick.min, work-12), 100), pick.cat, pick.why, pick.id);
      }
      s.until(leave - shower - nap - meal, 'Open', 'free');
      s.add('Main meal + pack tomorrow’s box', meal, 'body', FOOD.main);
      if (nap) s.add('NAP before shift', nap, 'nap', NOTE.nap);
      s.until(leave, 'Shower, dress, box in the bag', 'body', NOTE.box);
    }
    s.add('Commute to office', S.commute, 'move');
    s.until(shiftStart(r), 'Settle in', 'free');
    s.until(crossesMidnight(r) ? 1440 : shiftEnd(r), 'Shift', 'shift', NOTE.onShift);
    /* A shift that ends before midnight leaves an evening, and the sleep it
       runs into starts tonight — draw the part of it that falls today rather
       than letting it appear out of nowhere at 00:00 tomorrow. */
    if (!crossesMidnight(r)) eveningTail(date, r).forEach(b => s.push(b));
  } else {
    s.until(Math.max(t2m(P.Asr)+20, s.cur()+60), 'ERRANDS WINDOW — offices open', 'admin',
      'Public offices run roughly 09:00–17:00. Whether you get any overlap on a work day depends entirely on the roster, so off days carry the bureaucratic load. One trip, several errands, written down before you leave.', 'docs');
    s.add('BATCH COOK — boxes for three days', 75, 'body',
      'Cook once, eat three days. One protein pot, one vegetable, one cold item like chana chaat that needs no reheating. Portion into boxes while hot, then refrigerate — not one big dish you dig into later, which is how a system becomes a good intention.');
    s.until(Math.max(t2m(P.Maghrib), s.cur()), 'Open', 'free');
    s.until(Math.max(t2m(P.Isha), s.cur()+50), 'Main meal + family', 'body', FOOD.main);
    const t3 = activeC(3).concat(activeC(2));
    const pick = pickRotating(ws, []) || t3[0];
    if (pick) s.add(pick.name, 110, pick.cat, pick.why, pick.id);
    s.until(1400, 'Rest / social — genuinely off', 'free', NOTE.unclaimed);
    s.until(1440, 'Check tomorrow’s shift', 'admin',
      'Look at tomorrow before you sleep. If the roster changed, update it now while you remember.');
  }
  return normalize(insertPrayers(s.out(), P));
}

/* buildDay is called from the render loop, the up-next list and the clock,
   several times a second between them. Each call parses a week of logs, so
   it is memoised and every write clears the cache. */
function buildDay(date, r, prevR){
  const k = key(date);
  if (dayCache.has(k)) return dayCache.get(k);
  const v = buildDayRaw(date, arguments.length > 1 ? r : roster(date),
                              arguments.length > 2 ? prevR : roster(addD(date,-1)));
  dayCache.set(k, v);
  return v;
}
/* A day is worth drawing if it has its own roster, or if last night's shift
   spills into it. This is what makes a shift added on Sunday show up on
   Monday morning instead of vanishing behind a "not set" placeholder. */
const hasContent = date => isSet(roster(date)) || isWork(roster(addD(date,-1)));

/* live break segments, drawn over the generated day */
function breakBlocks(date){
  const lg = dayLog(date), out = [];
  const d0 = midnight(date).getTime(), d1 = d0 + 86400000;
  (lg.breaks || []).forEach((b, i) => {
    const st = b.s, en = b.e || Date.now();
    if (en <= d0 || st >= d1) return;
    const s = Math.max(0, (st - d0)/60000);
    let e = Math.min(1440, (en - d0)/60000);
    if (e <= s) e = s + 1;
    out.push({t: b.e ? 'Break' : 'Break (running)', s, e, c:'brk', id:'brk'+i, isBreak:true});
  });
  return out;
}
function breakUsed(date){
  return (dayLog(date).breaks || []).reduce((a,b) => a + ((b.e || Date.now()) - b.s)/60000, 0);
}
const runningBreak = date => (dayLog(date).breaks || []).find(b => !b.e);

/* ==================== chrome: tabs, pages, sheets ==================== */
const ICON = {
  now:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 1.8"/>',
  week:'<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8.5 3v4M15.5 3v4"/>',
  log:'<path d="M6 3.5h9l4 4V20a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1z"/><path d="M14.5 3.5V8H19M8.5 12.5h7M8.5 16.5h4.5"/>',
  review:'<path d="M4 20V10M9.5 20V4M15 20v-7M20.5 20V7"/>',
  more:'<circle cx="6" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18" cy="12" r="1.4"/>'
};
const TABS = [['now','Now'],['week','Week'],['log','Log'],['review','Review'],['more','More']];
const svgIcon = n => `<svg class="ti" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;

function buildTabs(){
  $('#tabs').innerHTML = TABS.map(([k,label]) =>
    `<button class="tab" data-tab="${k}" role="tab" aria-selected="false">
       ${svgIcon(k)}<span>${label}</span></button>`).join('');
  $$('#tabs .tab').forEach(b => b.onclick = () => showTab(b.dataset.tab));
}

function showTab(name){
  tab = name;
  S.tab = name; saveSettings();
  $$('#tabs .tab').forEach(b => {
    const on = b.dataset.tab === name;
    b.classList.toggle('on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $$('.page').forEach(p => p.hidden = (p.id !== 'p-'+name));
  if (name !== 'week') weekEntered = false;
  renderTab();
}

const PAGE = {};
function renderTab(){
  bust();
  (PAGE[tab] || (()=>{}))();
}

/* --- pushed detail pages: the whole point is that Settings is somewhere,
       not floating on top of the calendar --- */
let stack = [];
function pushPage(title, html, mount){
  stack.push({title, html, mount});
  paintStack();
  overlayChanged();
}
function popPage(){
  stack.pop();
  if (stack.length) paintStack();
  else {
    $('#stack').hidden = true;
    document.body.classList.remove('haspage');
  }
  overlayChanged();
}
function paintStack(){
  const top = stack[stack.length-1];
  const el = $('#stack');
  el.hidden = false;
  document.body.classList.add('haspage');
  $('#stacktitle').textContent = top.title;
  const parent = stack.length > 1 ? stack[stack.length-2].title
                                  : (TABS.find(t => t[0] === tab) || [,'Back'])[1];
  $('#stackback').innerHTML = `<span class="chev">‹</span> ${esc(parent)}`;
  $('#stackbody').innerHTML = top.html;
  $('#stackbody').scrollTop = 0;
  if (top.mount) top.mount();
}
/* --- sheets: quick, transient actions only --- */
let sheetOpen = false;
function showSheet(html, mount){
  const sh = $('#sheet');
  sheetOpen = true;
  $('#veil').hidden = false;
  sh.hidden = false; sh.innerHTML = html; sh.scrollTop = 0;
  requestAnimationFrame(() => sh.classList.add('up'));
  if (mount) mount();
  overlayChanged();
}
function closeSheet(){
  const sh = $('#sheet');
  sheetOpen = false;
  sh.classList.remove('up');
  $('#veil').hidden = true;
  setTimeout(() => { if (!sheetOpen) sh.hidden = true; }, 220);
  overlayChanged();
}
function toast(msg){
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  requestAnimationFrame(() => t.classList.add('up'));
  setTimeout(() => { t.classList.remove('up'); setTimeout(() => t.remove(), 250); }, 2600);
}

/* ==================== now ==================== */
function currentBlock(){
  const d = midnight(new Date()), mins = nowMins();
  const r = roster(d), prevR = roster(addD(d,-1));
  if (!isSet(r) && !isWork(prevR)) return {b:null, d, mins, unset:true};
  return {b: buildDay(d, r, prevR).find(x => mins >= x.s && mins < x.e), d, mins, unset:false};
}

PAGE.now = function(){
  const d = midnight(new Date());
  const r = roster(d), fm = freeMins(d);
  const lg = dayLog(d);
  const nzDone = Object.keys(lg.namaz || {}).length;

  $('#p-now').innerHTML = `
    <div class="phead">
      <div><div class="ph-title">Now</div><div class="ph-sub" id="datel">${esc(fmtDay(new Date()))}</div></div>
      <div class="clock" id="clock">--:--:--</div>
    </div>
    <div class="pbody">
      <div class="card now" id="nowcard"></div>
      <div class="acts">
        <button class="pri big" id="bDone">I did this</button>
        <button class="big" id="bOther">Something else</button>
        <button class="big" id="bBreak">Start break</button>
      </div>
      <div class="grid2">
        <button class="tile" id="tRoster">
          <small>Today’s shift</small>
          <b>${!isSet(r) ? 'Not set' : r.off ? 'Off' : r.start + ' · ' + (r.hours != null ? r.hours : S.defaultShiftHours) + 'h'}</b>
          <em>${!isSet(r) ? 'Tap to set' : 'Tap to change'}</em>
        </button>
        <div class="tile static">
          <small>Free today</small>
          <b class="${fm == null ? '' : fm < 120 ? 'crush' : fm > 480 ? 'bonus' : ''}">${fm == null ? '—' : hm(fm)}</b>
          <em>${fm == null ? 'set the shift first' : fm < 120 ? 'crushed turnaround' : 'discretionary'}</em>
        </div>
        <div class="tile static">
          <small>Break used</small><b>${Math.round(breakUsed(d))}<span class="u">/${S.breakEntitlement}m</span></b>
          <em>${(lg.breaks||[]).length} segment${(lg.breaks||[]).length===1?'':'s'}</em>
        </div>
        <button class="tile" id="tLog">
          <small>Namaz logged</small><b>${nzDone}<span class="u">/5</span></b>
          <em>Tap to log</em>
        </button>
      </div>
      <h4>Up next</h4>
      <div id="upnext"></div>
    </div>`;

  $('#tRoster').onclick = () => openDayRoster(d);
  $('#tLog').onclick = () => { logDate = midnight(new Date()); showTab('log'); };
  $('#bDone').onclick = () => {
    if (!sel) return toast('Nothing scheduled right now');
    const l = dayLog(sel.d); l.blocks = l.blocks || {};
    l.blocks[sel.b.id] = {st:'done', note:'', cid: sel.b.cid||null, mins: Math.round(sel.b.e-sel.b.s), at: Date.now()};
    setDayLog(sel.d, l); renderTab(); toast('Marked done');
  };
  $('#bOther').onclick = () => sel ? openBlock(sel.d, sel.b) : toast('Nothing scheduled right now');
  $('#bBreak').onclick = toggleBreak;
  renderUpNext();
  tick();
};

function renderUpNext(){
  const host = $('#upnext');
  if (!host) return;
  const now = new Date(), mins = nowMins();
  const out = [];
  for (let i = 0; i < 5 && out.length < 8; i++){
    const d = addD(now, i);
    if (!hasContent(d)){
      if (i === 0) out.push({unset:true, d});
      continue;
    }
    buildDay(d).forEach(b => {
      if (i === 0 && b.s <= mins) return;      /* running or past — the card has it */
      if (b.c === 'unset') return;
      if (out.length < 8) out.push({d, b});
    });
  }
  if (!out.length){
    host.innerHTML = `<div class="note">Nothing scheduled ahead. Set the roster and this fills in.</div>`;
    return;
  }
  let last = '';
  host.innerHTML = out.map(o => {
    if (o.unset) return `<div class="note warn">No shift saved for today. Set it from the tile above and the day builds itself.</div>`;
    let head = '';
    const dk = key(o.d);
    if (dk !== last){
      last = dk;
      head = `<div class="ndate">${dk === key(new Date()) ? 'Later today' : fmtDay(o.d, true)}</div>`;
    }
    const st = (dayLog(o.d).blocks || {})[o.b.id];
    return head + `<button class="nrow" data-d="${dk}" data-b="${esc(o.b.id)}"
      style="--c:${(CAT[o.b.c]||CAT.free)[1]}">
      <span class="ntime">${m2s(o.b.s)}</span>
      <span class="nbody"><span class="ntitle">${esc(o.b.t)}</span>
      <span class="nsub">${(CAT[o.b.c]||CAT.free)[0]} · ${hm(o.b.e-o.b.s)}${st ? (st.st==='done'?' · ✓ done':' · ↯ logged') : ''}</span></span></button>`;
  }).join('');
  $$('.nrow', host).forEach(el => el.onclick = () => {
    const d = new Date(el.dataset.d + 'T00:00:00');
    const b = buildDay(d).find(x => x.id === el.dataset.b);
    if (b) openBlock(d, b);
  });
}

/* ==================== week / calendar ====================
   Absolutely positioned panes with JS-synced scroll. Deliberately not CSS
   grid: the header and gutter stay put without sticky, and #nowline lives
   inside #canvas so it tracks the 00–24 content rather than the viewport. */
const GUT = 46, HEADH = 76;
const VIEWS = {day:{n:1, min:240}, d3:{n:3, min:108}, week:{n:7, min:96}};
let colGeom = [];

function visibleDays(){
  if (view === 'week') return [...Array(7)].map((_,i) => addD(monday(anchor), i));
  return [...Array(VIEWS[view].n)].map((_,i) => addD(anchor, i));
}

let weekEntered = false;
PAGE.week = function(){
  $$('#viewseg button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  drawCal();
  if (!weekEntered){ weekEntered = true; requestAnimationFrame(() => scrollToNow(false)); }
};

function drawCal(){
  const days = visibleDays(), hourH = S.hourH;
  const avail = Math.max(120, $('#cal').clientWidth - GUT);
  const colW = Math.max(VIEWS[view].min, Math.floor(avail / days.length));
  const totalW = colW * days.length;

  const canvas = $('#canvas'), head = $('#headinner'), gut = $('#gutinner');
  canvas.style.width = totalW + 'px';
  canvas.style.height = (hourH * 24) + 'px';
  head.style.width = totalW + 'px';
  gut.style.height = (hourH * 24) + 'px';
  canvas.innerHTML = ''; head.innerHTML = ''; gut.innerHTML = '';

  for (let h = 0; h <= 24; h++){
    const l = document.createElement('div');
    l.className = 'hlabel';
    l.style.top = (h * hourH) + 'px';
    l.textContent = h === 24 ? '' : pad(h) + ':00';
    gut.appendChild(l);
  }

  const tk = key(new Date());
  colGeom = [];

  days.forEach((d, i) => {
    const r = roster(d), left = i * colW;
    colGeom.push({d, left, w: colW});

    const h = document.createElement('button');
    h.className = 'dayhead' + (key(d) === tk ? ' today' : '');
    h.style.left = left + 'px'; h.style.width = colW + 'px';
    h.setAttribute('aria-label', 'Edit the shift for ' + fmtDay(d));
    const fm = freeMins(d);
    h.innerHTML = `<span class="dname">${DAYS[dow(d)]}</span><span class="dnum">${d.getDate()}</span>`
      + `<span class="chip${!isSet(r) ? ' unset' : (r.off ? ' off' : '')}">`
      + `${!isSet(r) ? 'set' : (r.off ? 'OFF' : r.start + '·' + (r.hours != null ? r.hours : S.defaultShiftHours) + 'h')}</span>`
      + `<span class="fh${fm == null ? '' : fm < 120 ? ' crush' : fm > 480 ? ' bonus' : ''}">`
      + `${fm == null ? 'not set' : hm(fm) + ' free'}</span>`;
    h.onclick = () => openDayRoster(d);
    head.appendChild(h);

    const col = document.createElement('div');
    col.className = 'col' + (key(d) === tk ? ' today' : '');
    col.style.left = left + 'px'; col.style.width = colW + 'px';
    const sky = document.createElement('div'); sky.className = 'sky'; col.appendChild(sky);
    for (let x = 1; x < 24; x++){
      const hr = document.createElement('div');
      hr.className = 'hr'; hr.style.top = (x * hourH) + 'px';
      col.appendChild(hr);
    }
    const lg = dayLog(d);
    buildDay(d).concat(breakBlocks(d)).forEach(bk => col.appendChild(makeBlock(d, bk, hourH, lg)));
    canvas.appendChild(col);
  });

  const nl = document.createElement('div');
  nl.id = 'nowline';
  canvas.appendChild(nl);

  $('#wklabel').textContent = view === 'day'
    ? fmtDay(anchor, true)
    : days[0].toLocaleDateString('en-GB', {day:'numeric', month:'short'}) + ' – '
      + days[days.length-1].toLocaleDateString('en-GB', {day:'numeric', month:'short'});
  tick();
}

function makeBlock(d, bk, hourH, lg){
  const el = document.createElement('div');
  const px = (bk.e - bk.s) / 60 * hourH;
  const h = Math.max(px - 1.5, 4);
  el.className = 'blk' + (h < 17 ? ' d1' : h < 34 ? ' d2' : '')
    + (bk.isBreak ? ' brk' : '') + (bk.c === 'unset' ? ' unsetblk' : '');
  el.style.setProperty('--c', (CAT[bk.c] || CAT.free)[1]);
  el.style.top = (bk.s / 60 * hourH) + 'px';
  el.style.height = h + 'px';
  const st = (lg.blocks || {})[bk.id];
  if (st && !bk.isBreak) el.classList.add(st.st);
  el.innerHTML = `<div class="t">${esc(bk.t)}</div><div class="h">${m2s(bk.s)}–${m2s(bk.e)}</div>`
    + (st && !bk.isBreak ? `<div class="tick">${st.st === 'done' ? '✓' : '↯'}</div>` : '');
  el.title = `${bk.t} · ${m2s(bk.s)}–${m2s(bk.e)}`;
  el.tabIndex = 0;
  el.onclick = () => bk.isBreak ? openBreakSheet(d) : bk.c === 'unset' ? openDayRoster(d) : openBlock(d, bk);
  el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); el.click(); } };
  return el;
}

function setZoom(px){
  const sc = $('#scroll');
  const centre = (sc.scrollTop + sc.clientHeight/2) / S.hourH * 60;
  S.hourH = clamp(Math.round(px), 24, 160);
  saveSettings(); drawCal();
  sc.scrollTop = Math.max(0, centre/60*S.hourH - sc.clientHeight/2);
}
function scrollToNow(smooth){
  const sc = $('#scroll');
  if (!sc || !sc.clientHeight) return;
  sc.scrollTo({top: Math.max(0, nowMins()/60*S.hourH - sc.clientHeight*0.35), behavior: smooth ? 'smooth' : 'auto'});
}

/* ==================== live clock ==================== */
let lastTickMin = -1, lastBlockId = null;

function tick(){
  const now = new Date();
  const cl = $('#clock');
  if (cl) cl.textContent = pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds());
  const ang = (now.getHours()*60 + now.getMinutes())/1440*360, R = 7.5;
  const hand = $('#logohand');
  if (hand){
    hand.setAttribute('x2', (16 + R*Math.sin(ang*Math.PI/180)).toFixed(2));
    hand.setAttribute('y2', (16 - R*Math.cos(ang*Math.PI/180)).toFixed(2));
  }

  const {b, d, mins, unset} = currentBlock();

  const nl = $('#nowline');
  if (nl){
    const gi = colGeom.find(g => key(g.d) === key(d));
    if (gi && tab === 'week'){
      nl.style.display = 'block';
      nl.style.top = (mins/60*S.hourH) + 'px';
      nl.style.left = gi.left + 'px';
      nl.style.width = gi.w + 'px';
    } else nl.style.display = 'none';
  }

  const bb = $('#bBreak');
  if (bb){
    const rb = runningBreak(d);
    if (rb){
      const el = Math.floor((Date.now() - rb.s)/1000);
      bb.textContent = `End break · ${Math.floor(el/60)}:${pad(el%60)}`;
      bb.classList.add('onbreak');
    } else {
      const u = Math.round(breakUsed(d));
      bb.textContent = u > 0 ? `Break · ${u}/${S.breakEntitlement}m` : 'Start break';
      bb.classList.remove('onbreak');
    }
  }

  sel = b ? {d, b} : null;
  const card = $('#nowcard');
  if (card){
    if (unset){
      card.className = 'card now empty';
      card.innerHTML = `<div class="nc-t">No shift set for today</div>
        <div class="nc-m">Set today’s shift and the whole day — sleep, meals, prayer, study — builds itself around it.</div>`;
    } else if (!b){
      card.className = 'card now empty';
      card.innerHTML = `<div class="nc-t">Nothing scheduled right now</div>
        <div class="nc-m">Open the Week tab to see where the gap is.</div>`;
    } else {
      const st = (dayLog(d).blocks || {})[b.id];
      const pc = clamp((mins - b.s) / Math.max(1, b.e - b.s) * 100, 0, 100);
      card.className = 'card now';
      card.style.setProperty('--c', (CAT[b.c]||CAT.free)[1]);
      card.innerHTML = `<div class="nc-cat"><span class="dot" style="background:${(CAT[b.c]||CAT.free)[1]}"></span>
          ${(CAT[b.c]||CAT.free)[0]}${st ? (st.st==='done'?' · ✓ logged':' · ↯ logged') : ''}</div>
        <div class="nc-t">${esc(b.t)}</div>
        <div class="nc-m">${m2s(b.s)}–${m2s(b.e)} · ${Math.max(0, Math.round(b.e-mins))} min left</div>
        <div class="bar"><i style="width:${pc}%"></i></div>
        ${b.n ? `<div class="nc-n">${esc(b.n)}</div>` : ''}`;
    }
  }

  /* Refresh the list only when it can actually have changed. */
  const curMin = now.getHours()*60 + now.getMinutes();
  const bid = b ? b.id : null;
  if (tab === 'now' && (curMin !== lastTickMin || bid !== lastBlockId)) renderUpNext();
  lastTickMin = curMin; lastBlockId = bid;
}

/* ==================== sheets ==================== */
function sheetHead(title, sub){
  return `<div class="grab"></div><h3>${esc(title)}</h3>${sub ? `<div class="sub">${esc(sub)}</div>` : ''}`;
}

function openBlock(d, b){
  const lg = dayLog(d), st = (lg.blocks || {})[b.id];
  showSheet(sheetHead(b.t, `${fmtDay(d, true)} · ${m2s(b.s)}–${m2s(b.e)} · ${(CAT[b.c]||CAT.free)[0]}`) + `
    ${b.n ? `<div class="note ${b.c==='body'?'food':''}">${esc(b.n)}</div>` : ''}
    ${st ? `<div class="note ${st.st==='done'?'good':'warn'}">Logged ${st.st==='done'?'as done':'as a deviation'}${st.note?': '+esc(st.note):''}</div>` : ''}
    ${b.c === 'unset' ? '<div class="sheetacts"><button class="pri" id="kr">Set this day</button><button class="ghost" id="k4">Close</button></div>' : `
    <label for="ta">If you didn’t do this — what did you do instead?</label>
    <textarea id="ta" placeholder="Be specific. After two weeks this is the most useful data you own.">${esc(st && st.note || '')}</textarea>
    <div class="sheetacts">
      <button class="pri" id="k1">Mark done</button>
      <button id="k2">Log what I did instead</button>
      ${st ? '<button class="ghost" id="k3">Clear</button>' : ''}
      <button class="ghost" id="k4">Close</button></div>`}`,
  () => {
    if ($('#kr')) $('#kr').onclick = () => { closeSheet(); openDayRoster(d); };
    const write = state => {
      const lg2 = dayLog(d); lg2.blocks = lg2.blocks || {};
      lg2.blocks[b.id] = {st: state, note: $('#ta').value.trim(), cid: b.cid || null,
                          mins: Math.round(b.e - b.s), at: Date.now()};
      setDayLog(d, lg2); closeSheet(); renderTab();
    };
    if ($('#k1')) $('#k1').onclick = () => write('done');
    if ($('#k2')) $('#k2').onclick = () => {
      if (!$('#ta').value.trim()){ $('#ta').focus(); $('#ta').classList.add('bad'); return; }
      write('other');
    };
    if ($('#k3')) $('#k3').onclick = () => {
      const l = dayLog(d); delete l.blocks[b.id]; setDayLog(d, l); closeSheet(); renderTab();
    };
    $('#k4').onclick = closeSheet;
  });
}

function openDayRoster(d){
  const r = roster(d) || {start:'20:00', hours:S.defaultShiftHours};
  showSheet(sheetHead(fmtDay(d, true), 'Change this any time — the roster is not fixed on Mondays') + `
    <div class="segwide" id="onoff">
      <button data-o="0" class="${r.off?'':'on'}">Working</button>
      <button data-o="1" class="${r.off?'on':''}">Off day</button>
    </div>
    <div id="wrap" ${r.off?'hidden':''}>
      <div class="row2">
        <div><label for="rs">Shift starts</label><input type="time" id="rs" value="${r.start||'20:00'}"></div>
        <div><label for="rh">Length (hours)</label><input type="number" inputmode="decimal" id="rh" step="0.5" min="1" max="16" value="${r.hours!=null?r.hours:S.defaultShiftHours}"></div>
      </div>
      <div class="note" id="prev"></div>
    </div>
    <div class="sheetacts"><button class="pri" id="sv">Save</button>
      <button class="ghost" id="cl">Clear day</button><button class="ghost" id="cx">Close</button></div>`,
  () => {
    let off = !!r.off;
    const upd = () => {
      $('#wrap').hidden = off;
      $$('#onoff button').forEach(b => b.classList.toggle('on', (b.dataset.o === '1') === off));
      if (off) return;
      const rr = {start: $('#rs').value, hours: +$('#rh').value};
      if (!rr.start || !(rr.hours > 0)) return;
      const nx = addD(d, 1);
      const np = nightPlan(nx, rr, roster(nx));
      const sl = np.segs.find(b => b.c === 'sleep');
      $('#prev').innerHTML = `Ends <b>${m2s(shiftEnd(rr))}</b>${crossesMidnight(rr) ? ' the next morning' : ''}.`
        + (sl ? ` Sleep <b>${m2s(sl.s)}</b> to <b>${m2s(sl.e)}</b>, fed and moving by <b>${m2s(np.end)}</b>.` : '');
    };
    $$('#onoff button').forEach(b => b.onclick = () => { off = b.dataset.o === '1'; upd(); });
    $('#rs').oninput = upd; $('#rh').oninput = upd;
    upd();
    $('#sv').onclick = () => {
      const hrs = +$('#rh').value;
      if (!off && (!$('#rs').value || !(hrs > 0))) return toast('Enter a start time and a length');
      setRoster(d, off ? {off:true} : {start: $('#rs').value, hours: hrs});
      closeSheet(); renderTab(); toast('Saved');
    };
    $('#cl').onclick = () => { setRoster(d, null); closeSheet(); renderTab(); };
    $('#cx').onclick = closeSheet;
  });
}

function toggleBreak(){
  const d = midnight(new Date());
  const lg = dayLog(d); lg.breaks = lg.breaks || [];
  const run = lg.breaks.find(b => !b.e);
  if (run){ run.e = Date.now(); setDayLog(d, lg); toast('Break ended'); }
  else { lg.breaks.push({s: Date.now(), e: null}); setDayLog(d, lg); toast('Break started — stop it whenever'); }
  renderTab();
}

function openBreakSheet(d){
  const bs = dayLog(d).breaks || [];
  const used = Math.round(breakUsed(d));
  showSheet(sheetHead('Break log', `${used} of ${S.breakEntitlement} minutes used · ${bs.length} segment${bs.length===1?'':'s'}`) + `
    <div class="bar"><i class="${used>=S.breakEntitlement?'full':''}" style="width:${Math.min(100,used/S.breakEntitlement*100)}%"></i></div>
    <div class="note">Split it however suits the night. Eat in one piece, walk in another, sit outside in a third.</div>
    <div class="note food">${esc(FOOD.brk)}</div>
    <div class="note warn">Deliberately no study here. After hours on the phones this is recovery time, and loading it with HSK is how you end up doing neither properly.</div>
    <h4>Segments</h4>
    ${bs.length ? bs.map((b,i) => `<div class="stat"><span>${new Date(b.s).toTimeString().slice(0,5)} – ${b.e?new Date(b.e).toTimeString().slice(0,5):'running'}</span>
      <b>${Math.round(((b.e||Date.now())-b.s)/60000)}m <button class="ghost tiny" data-del="${i}" aria-label="Delete segment">✕</button></b></div>`).join('')
      : '<div class="note">Nothing logged today.</div>'}
    <div class="sheetacts"><button class="pri" id="cx">Close</button></div>`,
  () => {
    $$('#sheet [data-del]').forEach(btn => btn.onclick = () => {
      const l = dayLog(d); l.breaks.splice(+btn.dataset.del, 1); setDayLog(d, l); closeSheet(); renderTab();
    });
    $('#cx').onclick = closeSheet;
  });
}

/* ==================== log tab ====================
   A night worker finishes at 06:00 and logs the shift they just did — which
   by then is yesterday. The old build hard-coded today and made that
   impossible, so this one steps. */
let logDate = midnight(new Date());

PAGE.log = function(){
  const d = logDate, lg = dayLog(d), sl = lg.sleep || {};
  const isToday = key(d) === key(new Date());
  const blocks = Object.values(lg.blocks || {});
  $('#p-log').innerHTML = `
    <div class="phead">
      <div><div class="ph-title">Log</div><div class="ph-sub">${isToday ? 'Today' : fmtDay(d, true)}</div></div>
      <div class="stepper">
        <button id="lPrev" aria-label="Previous day">‹</button>
        <button id="lToday" class="${isToday?'on':''}">${isToday ? fmtDay(d) : 'Today'}</button>
        <button id="lNext" aria-label="Next day" ${addD(d,1) > midnight(new Date()) ? 'disabled' : ''}>›</button>
      </div>
    </div>
    <div class="pbody">
      <div class="note">Saved as you tap — there is no Save button to forget.</div>
      <h4>Namaz</h4>
      ${PRAYERS.map(p => `<div class="lrow"><label>${p}</label><div class="nz" data-p="${p}">
        ${NZ.map(v => `<button data-v="${v}" class="${(lg.namaz||{})[p]===v?'sel '+(v==='late'?'late':v==='missed'?'miss':''):''}">${v==='ontime'?'On time':v==='late'?'Late':'Missed'}</button>`).join('')}
      </div></div>`).join('')}
      <h4>Sleep</h4>
      <div class="row2">
        <div><label for="sh">Hours actually slept</label><input type="number" inputmode="decimal" id="sh" step="0.5" min="0" max="14" value="${sl.hours!=null?sl.hours:''}" placeholder="—"></div>
        <div><label for="sq">Quality 1–5</label><input type="number" inputmode="numeric" id="sq" min="1" max="5" value="${sl.q!=null?sl.q:''}" placeholder="—"></div>
      </div>
      <label>What disrupted it</label>
      <div class="nz wrap" id="flags">${['heat','power cut','noise','light','couldn’t settle'].map(f =>
        `<button data-f="${esc(f)}" class="${(sl.flags||[]).includes(f)?'sel':''}">${esc(f)}</button>`).join('')}</div>
      <h4>What I actually ate</h4>
      ${[['wake','On waking'],['main','Pre-shift main meal'],['brk','Shift break'],['post','After the shift']].map(([k,lab]) =>
        `<label for="f_${k}">${lab}</label><input id="f_${k}" value="${esc((lg.food||{})[k]||'')}" placeholder="plain words — no counting">`).join('')}
      <div class="note">Written down, not scored. After a couple of weeks the pattern tells you more than any target would.</div>
      <h4>Blocks</h4>
      <div class="note">${blocks.length
        ? `${blocks.filter(b=>b.st==='done').length} done, ${blocks.filter(b=>b.st==='other').length} logged as something else. Tap a block in the <b>Week</b> tab to change one.`
        : 'Nothing marked yet. Use <b>I did this</b> on the Now tab as the day goes.'}</div>
    </div>`;

  $('#lPrev').onclick = () => { logDate = addD(logDate, -1); PAGE.log(); };
  $('#lNext').onclick = () => { if (addD(logDate,1) <= midnight(new Date())){ logDate = addD(logDate, 1); PAGE.log(); } };
  $('#lToday').onclick = () => { logDate = midnight(new Date()); PAGE.log(); };

  const save = fn => { const l = dayLog(d); fn(l); setDayLog(d, l); };

  $$('#p-log .nz[data-p]').forEach(g => $$('button', g).forEach(b => b.onclick = () => {
    const p = g.dataset.p, v = b.dataset.v;
    save(l => {
      l.namaz = l.namaz || {};
      if (l.namaz[p] === v) delete l.namaz[p]; else l.namaz[p] = v;
      $$('button', g).forEach(x => x.className = '');
      if (l.namaz[p]) b.className = 'sel ' + (v==='late'?'late':v==='missed'?'miss':'');
    });
  }));

  $$('#flags button').forEach(b => b.onclick = () => {
    save(l => {
      l.sleep = l.sleep || {hours:null, q:null, flags:[]};
      l.sleep.flags = l.sleep.flags || [];
      const f = b.dataset.f;
      l.sleep.flags = l.sleep.flags.includes(f) ? l.sleep.flags.filter(x => x !== f) : l.sleep.flags.concat(f);
      b.classList.toggle('sel', l.sleep.flags.includes(f));
    });
  });

  const sleepField = (el, prop, lo, hi) => el.onchange = () => {
    const v = el.value === '' ? null : clamp(+el.value, lo, hi);
    if (v != null) el.value = v;
    save(l => {
      l.sleep = l.sleep || {hours:null, q:null, flags:[]};
      l.sleep[prop] = v;
      if (l.sleep.hours == null && l.sleep.q == null && !(l.sleep.flags||[]).length) l.sleep = null;
    });
  };
  sleepField($('#sh'), 'hours', 0, 14);
  sleepField($('#sq'), 'q', 1, 5);

  ['wake','main','brk','post'].forEach(k => $('#f_'+k).onchange = e => save(l => {
    l.food = l.food || {};
    const v = e.target.value.trim();
    if (v) l.food[k] = v; else delete l.food[k];
  }));
};

/* ==================== review ==================== */
PAGE.review = function(){
  const ws = monday(anchor), done = weekProgress(ws);
  const nz = {ontime:0, late:0, missed:0};
  let slH = [], slQ = [], flags = {}, devs = [], shiftMin = 0, freeTot = 0, unset = 0;
  for (let i = 0; i < 7; i++){
    const d = addD(ws,i), r = roster(d), lg = dayLog(d);
    if (!isSet(r)) unset++;
    else {
      if (!r.off) shiftMin += shiftMins(r);
      freeTot += Math.max(0, freeMins(d) || 0);
    }
    Object.values(lg.namaz||{}).forEach(v => { if (nz[v] != null) nz[v]++; });
    if (lg.sleep){
      if (lg.sleep.hours) slH.push(lg.sleep.hours);
      if (lg.sleep.q) slQ.push(lg.sleep.q);
      (lg.sleep.flags||[]).forEach(f => flags[f] = (flags[f]||0)+1);
    }
    Object.values(lg.blocks||{}).forEach(v => { if (v.st === 'other' && v.note) devs.push(`${DAYS[i]} · ${v.note}`); });
  }
  const avg = a => a.length ? (a.reduce((x,y)=>x+y,0)/a.length) : null;
  const nzTot = nz.ontime + nz.late + nz.missed;
  const avgH = avg(slH), avgQ = avg(slQ);
  const thisWeek = key(ws) === key(monday(new Date()));

  $('#p-review').innerHTML = `
    <div class="phead">
      <div><div class="ph-title">Review</div><div class="ph-sub">${ws.toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${addD(ws,6).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}${unset?` · ${unset} day${unset>1?'s':''} not set`:''}</div></div>
      <div class="stepper">
        <button id="rPrev" aria-label="Previous week">‹</button>
        <button id="rThis" class="${thisWeek?'on':''}">${thisWeek ? 'This week' : 'Now'}</button>
        <button id="rNext" aria-label="Next week">›</button>
      </div>
    </div>
    <div class="pbody">
      <h4>Namaz</h4>
      ${nzTot ? `<div class="stat"><span>On time</span><b>${nz.ontime} / ${nzTot}</b></div>
        <div class="stat"><span>Late</span><b>${nz.late}</b></div>
        <div class="stat"><span>Missed</span><b>${nz.missed}</b></div>
        <div class="bar"><i class="${nz.ontime===nzTot?'full':''}" style="width:${Math.round(nz.ontime/nzTot*100)}%"></i></div>`
        : '<div class="note">Not logged yet. This is the first thing a rotating roster erodes, and the first thing worth watching.</div>'}
      <h4>Sleep</h4>
      ${slH.length ? `<div class="stat"><span>Average slept</span><b>${avgH.toFixed(1)}h</b></div>
        ${avgQ!=null?`<div class="stat"><span>Average quality</span><b>${avgQ.toFixed(1)} / 5</b></div>`:''}
        <div class="stat"><span>Against ${S.sleepTotal}h target</span><b class="${avgH<S.sleepTotal-1?'crush':''}">${(avgH-S.sleepTotal).toFixed(1)}h</b></div>
        ${Object.keys(flags).length?`<div class="note warn">Disrupted by: ${Object.entries(flags).sort((a,b)=>b[1]-a[1]).map(([f,n])=>`${esc(f)} (${n})`).join(', ')}. If heat leads this list every week, that is an equipment problem with a solution, not a character problem.</div>`:''}`
        : '<div class="note">Not logged yet.</div>'}
      <h4>Commitments</h4>
      ${S.commitments.filter(c=>c.active).map(c => {
        const m = Math.round(done[c.id]||0), pc = c.target?Math.min(100,Math.round(m/c.target*100)):0;
        return `<div class="stat block"><div class="statline"><span>${esc(c.name)}</span><b>${m} / ${c.target}m</b></div>
          <div class="bar"><i class="${pc>=100?'full':''}" style="width:${pc}%"></i></div></div>`;
      }).join('') || '<div class="note">No active commitments.</div>'}
      <h4>The roster you were given</h4>
      <div class="stat"><span>Shift hours</span><b>${hm(shiftMin)}</b></div>
      <div class="stat"><span>Discretionary time</span><b>${hm(freeTot)}</b></div>
      <h4>Where the time actually went</h4>
      ${devs.length ? devs.map(x => `<div class="note warn">${esc(x)}</div>`).join('')
        : '<div class="note">No deviations logged. Either a clean week, or only the wins are getting logged — the second is far more common and it makes this screen useless.</div>'}
      <div class="sheetacts"><button id="pr">Print this week</button></div>
    </div>`;

  $('#rPrev').onclick = () => { anchor = addD(monday(anchor), -7); PAGE.review(); };
  $('#rNext').onclick = () => { anchor = addD(monday(anchor),  7); PAGE.review(); };
  $('#rThis').onclick = () => { anchor = new Date(); PAGE.review(); };
  $('#pr').onclick = () => print();
};

/* ==================== more ==================== */
const listRow = (id, title, sub) =>
  `<button class="lrow-nav" id="${id}"><span><b>${title}</b>${sub?`<small>${sub}</small>`:''}</span><span class="chev">›</span></button>`;

PAGE.more = function(){
  $('#p-more').innerHTML = `
    <div class="phead"><div><div class="ph-title">More</div>
      <div class="ph-sub">Everything that isn’t the day in front of you</div></div></div>
    <div class="pbody">
      <h4>Plan</h4>
      <div class="lgroup">
        ${listRow('mWeek','Set the week','Paste a roster, copy last week, edit one day')}
        ${listRow('mComm','Commitments','What the roster keeps trying to take')}
      </div>
      <h4>Settings</h4>
      <div class="lgroup">
        ${listRow('mSleep','Sleep &amp; shift', `${S.sleepTotal}h in bed${S.napOn?` · ${S.napMins}m nap`:''} · ${S.commute}m commute`)}
        ${listRow('mPray','Prayer times &amp; location', `${esc(S.city||'')} ${S.lat.toFixed(2)}, ${S.lng.toFixed(2)}`)}
        ${listRow('mData','Backup &amp; data', `Alerts ${S.notify?'on':'off'} · export, import, reset`)}
      </div>
      <h4>Guides</h4>
      <div class="lgroup">
        ${listRow('mHealth','Health on nights','Heat, hydration, caffeine, nine hours in a chair')}
        ${listRow('mFood','Food on a moving clock','Three occasions anchored to the shift')}
      </div>
      <div class="foot">Shab · build ${BUILD} · everything stays in this browser</div>
    </div>`;
  $('#mWeek').onclick   = pageWeekRoster;
  $('#mComm').onclick   = pageCommitments;
  $('#mSleep').onclick  = pageSleep;
  $('#mPray').onclick   = pagePrayer;
  $('#mData').onclick   = pageData;
  $('#mHealth').onclick = pageHealth;
  $('#mFood').onclick   = pageFood;
};

/* ---- set the week ----
   One card per day. The old three-column grid put a native time picker in a
   74px cell, which on iOS simply overflowed the sheet. */
function pageWeekRoster(){
  const ws = monday(anchor);
  const card = i => {
    const d = addD(ws,i), r = roster(d) || {};
    const state = r.off ? 'o' : r.start ? 'w' : 'u';
    return `<div class="daycard" data-i="${i}">
      <div class="dc-h"><b>${DAYFULL[i]}</b><span>${d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</span></div>
      <div class="segwide" data-state>
        <button data-s="w" class="${state==='w'?'on':''}">Working</button>
        <button data-s="o" class="${state==='o'?'on':''}">Off</button>
        <button data-s="u" class="${state==='u'?'on':''}">Not set</button>
      </div>
      <div class="row2 dc-in" ${state==='w'?'':'hidden'}>
        <div><label>Starts</label><input type="time" data-t value="${r.start||'20:00'}"></div>
        <div><label>Hours</label><input type="number" inputmode="decimal" data-h step="0.5" min="1" max="16" value="${r.hours!=null?r.hours:S.defaultShiftHours}"></div>
      </div>
    </div>`;
  };
  pushPage('Set the week', `
    <div class="pbody">
      <div class="note">Edit this whenever the roster lands or changes — mid-week is fine. Nothing here assumes a Monday.</div>
      <div class="stepper wide">
        <button id="wPrev" aria-label="Previous week">‹</button>
        <button id="wThis">${ws.toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${addD(ws,6).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</button>
        <button id="wNext" aria-label="Next week">›</button>
      </div>
      <label for="qp">Quick paste</label>
      <input id="qp" placeholder="Mon 20, Tue 20, Wed 18, Thu off, Fri 23:30">
      <div class="sheetacts"><button id="qpGo">Apply paste</button>
        <button id="copyPrev">Copy last week</button><button id="allOff">All off</button></div>
      <h4>Days</h4>
      ${[...Array(7)].map((_,i) => card(i)).join('')}
      <div class="sheetacts sticky"><button class="pri big" id="sv">Save week</button></div>
    </div>`,
  () => {
    const cards = $$('#stackbody .daycard');
    const stateOf = c => ($('[data-state] .on', c) || {dataset:{s:'u'}}).dataset.s;
    const setRow = (i, st, t, h) => {
      const c = cards[i];
      $$('[data-state] button', c).forEach(b => b.classList.toggle('on', b.dataset.s === st));
      $('.dc-in', c).hidden = st !== 'w';
      if (t) $('[data-t]', c).value = t;
      if (h) $('[data-h]', c).value = h;
    };
    cards.forEach((c, i) => $$('[data-state] button', c).forEach(b =>
      b.onclick = () => setRow(i, b.dataset.s)));

    $('#wPrev').onclick = () => { anchor = addD(ws, -7); popPage(); pageWeekRoster(); };
    $('#wNext').onclick = () => { anchor = addD(ws,  7); popPage(); pageWeekRoster(); };
    $('#wThis').onclick = () => { anchor = new Date();   popPage(); pageWeekRoster(); };

    $('#qpGo').onclick = () => {
      const txt = $('#qp').value.toLowerCase();
      let hits = 0;
      DAYS.forEach((nm, i) => {
        const m = txt.match(new RegExp(nm.toLowerCase() + '\\s*[:\\-]?\\s*(off|\\d{1,2}(?::\\d{2})?)', 'i'));
        if (!m) return;
        hits++;
        if (m[1] === 'off') setRow(i, 'o');
        else {
          let v = m[1];
          if (!v.includes(':')) v = pad(+v) + ':00';
          setRow(i, 'w', v);
        }
      });
      toast(hits ? `Applied ${hits} day${hits>1?'s':''} — check them, then Save week` : 'Could not read that. Try: Mon 20, Tue off');
    };
    $('#copyPrev').onclick = () => {
      let n = 0;
      for (let i = 0; i < 7; i++){
        const pr = roster(addD(ws, i-7));
        if (!pr) continue;
        n++;
        pr.off ? setRow(i,'o') : setRow(i,'w', pr.start, pr.hours);
      }
      toast(n ? `Copied ${n} day${n>1?'s':''} from last week` : 'Last week has no roster saved');
    };
    $('#allOff').onclick = () => { for (let i=0;i<7;i++) setRow(i,'o'); };
    $('#sv').onclick = () => {
      cards.forEach((c, i) => {
        const d = addD(ws,i), st = stateOf(c);
        if (st === 'u') setRoster(d, null);
        else if (st === 'o') setRoster(d, {off:true});
        else setRoster(d, {start: $('[data-t]', c).value, hours: +$('[data-h]', c).value});
      });
      popPage(); renderTab(); toast('Week saved');
    };
  });
}

/* ---- commitments ---- */
function pageCommitments(){
  const done = weekProgress(monday(anchor));
  pushPage('Commitments', `
    <div class="pbody">
      <div class="note">Tier 1 runs every day and shrinks before it is skipped. Tier 2 gets <b>one</b> slot per work day, given to whichever is furthest behind. Tier 3 waits for off days. Two long blocks after a nine-hour night is a plan that dies in week two.</div>
      ${[1,2,3].map(t => `<h4>Tier ${t} — ${t===1?'every day':t===2?'one per work day':'off days'}</h4>
        ${S.commitments.filter(c => c.tier===t).map(c => {
          const pc = c.target ? Math.min(100, Math.round((done[c.id]||0)/c.target*100)) : 0;
          return `<button class="cmt" data-ed="${esc(c.id)}"><span class="cmt-b">
            <span class="cmt-n"><span class="dot" style="background:${c.color}"></span>
              <b class="${c.active?'':'off'}">${esc(c.name)}</b></span>
            <small>${Math.round(done[c.id]||0)} of ${c.target} min this week · min session ${c.min}m${c.active?'':' · paused'}</small>
            <span class="bar"><i class="${pc>=100?'full':''}" style="width:${pc}%"></i></span>
          </span><span class="chev">›</span></button>`;
        }).join('') || '<div class="note">Nothing in this tier.</div>'}`).join('')}
      <div class="sheetacts"><button class="pri" id="add">Add commitment</button></div>
    </div>`,
  () => {
    $$('#stackbody [data-ed]').forEach(b => b.onclick = () => pageEditCommitment(b.dataset.ed));
    $('#add').onclick = () => pageEditCommitment(null);
  });
}

function pageEditCommitment(id){
  const c = S.commitments.find(x => x.id === id)
    || {id:'c'+Date.now(), name:'', cat:'deep', tier:2, target:180, min:45, color:'#C77D3E', active:true, why:''};
  pushPage(id ? 'Edit commitment' : 'New commitment', `
    <div class="pbody">
      <label for="cn">Name</label><input id="cn" value="${esc(c.name)}" placeholder="e.g. IELTS, Quran, thesis chapter 3">
      <label for="ct">Tier</label>
      <select id="ct">
        <option value="1" ${c.tier===1?'selected':''}>1 — every day</option>
        <option value="2" ${c.tier===2?'selected':''}>2 — one per work day</option>
        <option value="3" ${c.tier===3?'selected':''}>3 — off days</option></select>
      <div class="row2">
        <div><label for="cg">Minutes / week</label><input type="number" inputmode="numeric" id="cg" min="0" step="30" value="${c.target}"></div>
        <div><label for="cms">Min session</label><input type="number" inputmode="numeric" id="cms" min="10" step="5" value="${c.min}"></div>
      </div>
      <div class="row2">
        <div><label for="cc">Kind</label><select id="cc">${Object.entries(CAT).filter(([k]) =>
          ['deep','lang','admin','body'].includes(k)).map(([k,v]) =>
          `<option value="${k}" ${c.cat===k?'selected':''}>${v[0]}</option>`).join('')}</select></div>
        <div><label for="ca">Active</label><select id="ca">
          <option value="1" ${c.active?'selected':''}>Yes</option>
          <option value="0" ${c.active?'':'selected'}>Paused</option></select></div>
      </div>
      <label for="cw">Why it matters (shown when the block comes up)</label>
      <textarea id="cw">${esc(c.why||'')}</textarea>
      <div class="sheetacts"><button class="pri big" id="sv">Save</button>
        ${id?'<button class="danger" id="del">Delete</button>':''}</div>
    </div>`,
  () => {
    $('#sv').onclick = () => {
      const nm = $('#cn').value.trim();
      if (!nm){ $('#cn').focus(); $('#cn').classList.add('bad'); return toast('Give it a name'); }
      const upd = {...c, name:nm, tier:+$('#ct').value, target:+$('#cg').value, min:+$('#cms').value,
                   cat:$('#cc').value, active:$('#ca').value === '1', why:$('#cw').value.trim(),
                   color:(CAT[$('#cc').value]||CAT.deep)[1]};
      const i = S.commitments.findIndex(x => x.id === c.id);
      i >= 0 ? S.commitments[i] = upd : S.commitments.push(upd);
      saveSettings(); bust(); popPage(); popPage(); pageCommitments(); renderTab();
    };
    if ($('#del')) $('#del').onclick = () => {
      if (!confirm('Delete "'+c.name+'"? Past logs are kept.')) return;
      S.commitments = S.commitments.filter(x => x.id !== c.id);
      saveSettings(); bust(); popPage(); popPage(); pageCommitments(); renderTab();
    };
  });
}

/* ---- settings: sleep & shift ---- */
function pageSleep(){
  pushPage('Sleep & shift', `
    <div class="pbody">
      <h4>Sleep</h4>
      <div class="row2">
        <div><label for="st">Total in bed (h)</label><input type="number" inputmode="decimal" id="st" step="0.5" min="5" max="11" value="${S.sleepTotal}"></div>
        <div><label for="sm">Nap length (min)</label><input type="number" inputmode="numeric" id="sm" step="15" min="20" max="180" value="${S.napMins}"></div>
      </div>
      <label for="sn">Split with a pre-shift nap</label>
      <select id="sn"><option value="1" ${S.napOn?'selected':''}>Yes — core block plus a nap</option>
        <option value="0" ${S.napOn?'':'selected'}>No — one block</option></select>
      <div class="note">Split applies to night shifts only, where you get home at dawn: daytime sleep in this heat fragments, and the nap recovers what the core loses. After a day or evening shift the block is single, and placed so it lands you awake in time rather than the moment you walk in.</div>
      <h4>Around the shift</h4>
      <div class="row2">
        <div><label for="cmm">Commute (min)</label><input type="number" inputmode="numeric" id="cmm" min="0" max="180" value="${S.commute}"></div>
        <div><label for="wd">Wind-down (min)</label><input type="number" inputmode="numeric" id="wd" min="0" max="120" value="${S.windDown}"></div>
      </div>
      <div class="row2">
        <div><label for="be">Break allowance (min)</label><input type="number" inputmode="numeric" id="be" min="0" max="180" value="${S.breakEntitlement}"></div>
        <div><label for="ds">Default shift (h)</label><input type="number" inputmode="decimal" id="ds" step="0.5" min="1" max="16" value="${S.defaultShiftHours}"></div>
      </div>
      <div class="sheetacts sticky"><button class="pri big" id="sv">Save</button></div>
    </div>`,
  () => {
    $('#sv').onclick = () => {
      S.sleepTotal = clamp(+$('#st').value || 8, 5, 11);
      S.napOn = $('#sn').value === '1';
      S.napMins = clamp(+$('#sm').value || 90, 20, 180);
      S.commute = clamp(+$('#cmm').value || 0, 0, 180);
      S.windDown = clamp(+$('#wd').value || 0, 0, 120);
      S.breakEntitlement = clamp(+$('#be').value || 0, 0, 180);
      S.defaultShiftHours = clamp(+$('#ds').value || 9, 1, 16);
      saveSettings(); bust(); popPage(); renderTab(); toast('Saved');
    };
  });
}

/* ---- settings: prayer ---- */
function pagePrayer(){
  pushPage('Prayer times', `
    <div class="pbody">
      <div class="note">Fetched monthly from AlAdhan and cached offline, so it keeps working with no signal.</div>
      <div class="row2">
        <div><label for="la">Latitude</label><input type="number" inputmode="decimal" id="la" step="0.0001" value="${S.lat}"></div>
        <div><label for="lo">Longitude</label><input type="number" inputmode="decimal" id="lo" step="0.0001" value="${S.lng}"></div>
      </div>
      <label for="sc">School</label>
      <select id="sc"><option value="1" ${S.school==1?'selected':''}>Hanafi</option>
        <option value="0" ${S.school==0?'selected':''}>Shafi / Maliki / Hanbali</option></select>
      <div class="sheetacts"><button id="geo">Use my location</button><button id="fetchp">Refresh prayer times</button></div>
      <div class="note" id="pstat">Cached for the current month and the next.</div>
      <h4>Manual fallback</h4>
      <div class="row2">${PRAYERS.map(p => `<div><label for="p_${p}">${p}</label><input type="time" id="p_${p}" value="${S.pray[p]}"></div>`).join('')}</div>
      <div class="note">Only used for dates the fetch has not covered.</div>
      <div class="sheetacts sticky"><button class="pri big" id="sv">Save</button></div>
    </div>`,
  () => {
    $('#sv').onclick = () => {
      S.lat = +$('#la').value; S.lng = +$('#lo').value; S.school = +$('#sc').value;
      PRAYERS.forEach(p => S.pray[p] = $('#p_'+p).value);
      saveSettings(); bust(); popPage(); renderTab(); warmPrayer(); toast('Saved');
    };
    $('#geo').onclick = () => {
      if (!navigator.geolocation) return toast('Geolocation not available');
      $('#pstat').textContent = 'Locating…';
      navigator.geolocation.getCurrentPosition(
        p => { $('#la').value = p.coords.latitude.toFixed(4); $('#lo').value = p.coords.longitude.toFixed(4);
               $('#pstat').textContent = 'Location set — Save, then Refresh prayer times.'; },
        () => { $('#pstat').textContent = 'Could not get location. Enter coordinates manually.'; });
    };
    $('#fetchp').onclick = async () => {
      $('#pstat').textContent = 'Fetching…';
      S.lat = +$('#la').value; S.lng = +$('#lo').value; S.school = +$('#sc').value;
      const now = new Date();
      const ok = await ensurePrayer(now) && await ensurePrayer(addD(now, 32));
      $('#pstat').textContent = ok ? 'Fetched and cached for this month and next.'
        : 'Fetch failed — check the connection. The manual times below are being used.';
      bust(); renderTab();
    };
  });
}

/* ---- settings: data ---- */
function pageData(){
  let n = 0;
  for (let i = 0; i < localStorage.length; i++) if (String(localStorage.key(i)).startsWith('shab:')) n++;
  pushPage('Backup & data', `
    <div class="pbody">
      <h4>Alerts</h4>
      <div class="sheetacts"><button id="nt" class="${S.notify?'pri':''}">${S.notify?'Alerts on':'Alerts off'}</button></div>
      <div class="note">A notification when a block starts. On iPhone this only works once Shab is added to the Home Screen and opened from there.</div>
      <h4>Backup</h4>
      <div class="sheetacts"><button id="ex">Export backup</button><button id="im">Import backup</button></div>
      <div class="note warn">Everything lives in this browser only — ${n} entries right now. Clearing site data wipes it, so export every few weeks.</div>
      <h4>Reset</h4>
      <div class="sheetacts"><button class="danger" id="rs">Erase everything</button></div>
      <div class="note">Removes every roster, log and setting on this device. There is no undo without a backup file.</div>
    </div>`,
  () => {
    $('#nt').onclick = async () => {
      if (!S.notify){
        if (!('Notification' in window)) return toast('Not supported in this browser');
        let perm;
        try { perm = await Notification.requestPermission(); } catch(e){ perm = 'denied'; }
        if (perm !== 'granted') return toast('Permission denied');
        S.notify = true; lastNotified = null;
      } else S.notify = false;
      saveSettings();
      $('#nt').textContent = S.notify ? 'Alerts on' : 'Alerts off';
      $('#nt').className = S.notify ? 'pri' : '';
    };
    $('#ex').onclick = () => {
      const data = {};
      for (let i = 0; i < localStorage.length; i++){
        const k = localStorage.key(i);
        if (k.startsWith('shab:')) data[k] = localStorage.getItem(k);
      }
      const blob = new Blob([JSON.stringify({v:3, at:new Date().toISOString(), data}, null, 1)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'shab-backup-' + key(new Date()) + '.json';
      /* Safari needs the anchor in the document, and an installed PWA has no
         download UI at all — so open it in a tab there to be shared out. */
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      if (matchMedia('(display-mode: standalone)').matches) window.open(url, '_blank');
    };
    $('#im').onclick = () => {
      const f = document.createElement('input');
      f.type = 'file'; f.accept = '.json,application/json';
      f.onchange = () => {
        const rd = new FileReader();
        rd.onload = () => {
          try {
            const j = JSON.parse(rd.result);
            if (!j.data) throw 0;
            if (!confirm('Replace everything stored with this backup?')) return;
            /* Replace means replace — the old build merged, so days deleted
               since the backup came back from the dead. */
            const old = [];
            for (let i = 0; i < localStorage.length; i++){
              const k = localStorage.key(i);
              if (k.startsWith('shab:')) old.push(k);
            }
            old.forEach(k => localStorage.removeItem(k));
            Object.entries(j.data).forEach(([k,v]) => localStorage.setItem(k,v));
            loadSettings(); bust(); popPage(); renderTab(); toast('Backup restored');
          } catch(e){ toast('That is not a Shab backup file.'); }
        };
        rd.readAsText(f.files[0]);
      };
      f.click();
    };
    $('#rs').onclick = () => {
      if (!confirm('Erase every roster, log and setting on this device?')) return;
      if (!confirm('Really erase everything? Export a backup first if you are not sure.')) return;
      const old = [];
      for (let i = 0; i < localStorage.length; i++){
        const k = localStorage.key(i);
        if (k.startsWith('shab:')) old.push(k);
      }
      old.forEach(k => localStorage.removeItem(k));
      loadSettings(); bust(); popPage(); renderTab(); toast('Erased');
    };
  });
}

/* ---- guides ---- */
function pageHealth(){
  pushPage('Health on nights', `
    <div class="pbody">
      <div class="note">The parts that quietly decide whether any of the rest happens.</div>
      <h4>Sleeping through a Lahore day</h4>
      <div class="note">Daytime sleep is lighter and more broken than night sleep even in perfect conditions, and heat makes it worse — you surface half-awake and cannot get back down. That is why the plan is split: a core block after the shift and a nap before the next one. Eight hours in bed, not seven, because the yield is lower than at night.</div>
      <ul>
        <li>Cool the room before you lie down, not after — it takes far longer than you think</li>
        <li>Blackout curtains matter more than temperature for staying asleep</li>
        <li>Eye mask and earplugs are cheap and do most of the work</li>
        <li>A damp towel in front of a fan drops the felt temperature several degrees</li>
        <li>Sleep on the lowest floor available; heat collects upstairs</li>
        <li>Plan for load-shedding — a charged UPS or battery fan protects the block that matters</li>
        <li>Wake at the same clock time even after a bad night; sleeping in drags the whole week</li>
      </ul>
      <h4>Hydration</h4>
      <div class="note warn">Dehydration on a night shift is almost indistinguishable from sleepiness. Before reaching for more chai at 3 AM, drink 300ml and wait ten minutes. A frozen bottle packed against your food box thaws into exactly the water you need.</div>
      <h4>Caffeine</h4>
      <div class="note warn">Half-life is roughly five hours, so half of what you drink four hours before bed is still working when you lie down. Rule that survives any roster: <b>nothing caffeinated in the last four hours of the shift</b>.</div>
      <h4>Nine hours in a chair</h4>
      <ul>
        <li>Stand and walk every hour, even for two minutes — it beats one long walk</li>
        <li>Screen at arm's length, top of screen at eye level</li>
        <li>Look at something twenty metres away for twenty seconds, every twenty minutes</li>
        <li>Night-shift work is sedentary by default; the exercise commitment is a health measure, not a hobby</li>
      </ul>
      <h4>When to take it seriously</h4>
      <div class="note bad">Falling asleep on the commute, chest symptoms, persistent low mood, or sleeping under five hours for a week straight are not things to push through. Rotating night work is a recognised occupational health risk and a doctor will take it seriously if you describe the pattern.</div>
    </div>`);
}

function pageFood(){
  const rows = [];
  for (let i = 0; i < 14; i++){
    const d = addD(new Date(), -i), lg = dayLog(d);
    if (lg.food && Object.keys(lg.food).length) rows.push({d, f: lg.food});
  }
  pushPage('Food on a moving clock', `
    <div class="pbody">
      <div class="note">Your eating is not broken because the hours are strange. It is broken because they move without a rule. The rule: one meal on waking, one before the shift, one in the break. Those slide with the roster and nothing else gets added.</div>
      <h4>1 · On waking</h4><div class="note food">${esc(FOOD.wake)}</div>
      <h4>2 · Before the shift — the big one</h4><div class="note food">${esc(FOOD.main)}</div>
      <h4>3 · In the break</h4><div class="note food">${esc(FOOD.brk)}</div>
      <h4>After the shift</h4><div class="note warn">${esc(FOOD.post)}</div>
      <h4>What travels in a box</h4>
      <ul><li>Boiled eggs</li><li>Dry chicken chunks with brown bread</li><li>Thick daal with one roti</li>
        <li>Chana chaat — needs no reheating at all</li><li>Yogurt in its own container</li>
        <li>Cucumber and carrot sticks, an apple or banana</li><li>A small handful of almonds</li></ul>
      <div class="note bad">Meat or dairy sitting in a bag for five hours in this heat is genuinely unsafe, not just unappetising. Freeze a water bottle overnight and pack it against the box. Keep reheated rice out of the box entirely.</div>
      <h4>What you actually ate</h4>
      ${rows.length ? rows.map(r => `<div class="foodrow">
        <span class="fd">${DAYS[dow(r.d)]} ${r.d.getDate()}</span>
        <span class="fb">${Object.entries(r.f).map(([k,v]) => `<span class="pill">${k}</span>${esc(v)}`).join('<br>')}</span></div>`).join('')
        : '<div class="note">Nothing logged yet. Use the <b>Log</b> tab and write it in plain words — after two weeks the pattern is worth more than any advice given in advance.</div>'}
    </div>`);
}

/* ==================== wiring ==================== */
/* The back gesture should close a sheet or a pushed page, not leave the app. */
let histOpen = false;
function overlayChanged(){
  const open = sheetOpen || stack.length > 0;
  if (open && !histOpen){ histOpen = true; try { history.pushState({shab:1}, ''); } catch(e){} }
  else if (!open && histOpen){
    histOpen = false;
    if (history.state && history.state.shab) try { history.back(); } catch(e){}
  }
}

function wire(){
  const sc = $('#scroll');
  sc.addEventListener('scroll', () => {
    $('#headinner').style.transform = `translateX(${-sc.scrollLeft}px)`;
    $('#gutinner').style.transform  = `translateY(${-sc.scrollTop}px)`;
  }, {passive:true});

  sc.addEventListener('wheel', e => {
    if (!e.ctrlKey) return;
    e.preventDefault();
    setZoom(S.hourH * (e.deltaY < 0 ? 1.12 : 0.89));
  }, {passive:false});

  /* Pinch the calendar to zoom the hour height. Non-passive so the browser
     does not zoom the whole page underneath it at the same time. */
  let pd = 0;
  sc.addEventListener('touchstart', e => {
    if (e.touches.length === 2) pd = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  }, {passive:true});
  sc.addEventListener('touchmove', e => {
    if (e.touches.length !== 2 || !pd) return;
    e.preventDefault();
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (Math.abs(d - pd) > 12){ setZoom(S.hourH * (d/pd)); pd = d; }
  }, {passive:false});
  sc.addEventListener('touchend', () => { pd = 0; }, {passive:true});

  $('#bZoomIn').onclick  = () => setZoom(S.hourH * 1.25);
  $('#bZoomOut').onclick = () => setZoom(S.hourH * 0.8);
  const step = n => { anchor = addD(anchor, n * (view === 'day' ? 1 : view === 'd3' ? 3 : 7)); drawCal(); };
  $('#bPrev').onclick  = () => step(-1);
  $('#bNext').onclick  = () => step(1);
  $('#bToday').onclick = () => { anchor = new Date(); drawCal(); scrollToNow(true); };

  $$('#viewseg button').forEach(b => b.onclick = () => {
    view = b.dataset.v; S.view = view; saveSettings();
    if (view !== 'week') anchor = midnight(anchor);
    drawCal(); scrollToNow(false);
  });

  $('#veil').onclick = closeSheet;
  $('#stackback').onclick = popPage;

  addEventListener('popstate', () => {
    histOpen = false;
    if (sheetOpen) closeSheet();
    else if (stack.length) popPage();
    overlayChanged();
  });

  addEventListener('keydown', e => {
    if (e.key === 'Escape'){
      if (sheetOpen) return closeSheet();
      if (stack.length) return popPage();
    }
    if (sheetOpen || stack.length) return;
    if (e.target.matches('input,textarea,select')) return;
    if (tab === 'week'){
      if (e.key === '+' || e.key === '=') setZoom(S.hourH*1.25);
      if (e.key === '-') setZoom(S.hourH*0.8);
      if (e.key === 'ArrowLeft')  $('#bPrev').click();
      if (e.key === 'ArrowRight') $('#bNext').click();
      if (e.key === 't') $('#bToday').click();
    }
    const i = TABS.findIndex(t => t[0] === tab);
    if (e.key >= '1' && e.key <= '5') showTab(TABS[+e.key - 1][0]);
    if (e.key === 'ArrowDown' && i < 4) showTab(TABS[i+1][0]);
  });

  let rt;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => { if (tab === 'week') drawCal(); }, 140);
  });

  /* iOS restores a backgrounded PWA without re-running anything, so the
     clock and the day can both be stale on return. */
  addEventListener('visibilitychange', () => { if (!document.hidden){ bust(); renderTab(); } });
}

function maybeNotify(b){
  if (!S.notify || !b) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  if (lastNotified === b.id) return;
  if (lastNotified !== null){
    try { new Notification('Shab · ' + b.t, {body: `${m2s(b.s)}–${m2s(b.e)}`, tag: b.id}); } catch(e){}
  }
  lastNotified = b.id;
}

async function warmPrayer(){
  const n = new Date();
  const ok = await ensurePrayer(n);
  await ensurePrayer(addD(n, 32));
  if (ok){ bust(); renderTab(); }
}

/* ==================== service worker ====================
   The old build was cache-first on index.html and app.js with a cache name
   that never changed, so every deploy was invisible: the phone kept serving
   v1 forever. This registers, watches for a new worker and offers a reload. */
function registerSW(){
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(reg => {
    if (reg.waiting) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
      });
    });
    setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    addEventListener('focus', () => reg.update().catch(() => {}));
  }).catch(() => {});

  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  });
}
function offerUpdate(worker){
  const t = document.createElement('div');
  t.className = 'toast up act';
  t.innerHTML = '<span>A new version of Shab is ready.</span><button>Reload</button>';
  $('button', t).onclick = () => { worker.postMessage({type:'SKIP_WAITING'}); t.remove(); };
  document.body.appendChild(t);
}

/* ==================== boot ==================== */
function boot(){
  loadSettings();
  view = S.view || (innerWidth < 700 ? 'd3' : 'week');
  if (!VIEWS[view]) view = 'day';
  tab = S.tab && PAGE[S.tab] ? S.tab : 'now';
  anchor = new Date();
  logDate = midnight(new Date());

  document.documentElement.style.setProperty('--gut', GUT + 'px');
  document.documentElement.style.setProperty('--headh', HEADH + 'px');

  buildTabs();
  wire();
  showTab(tab);
  if (tab === 'week') scrollToNow(false);

  setInterval(() => { tick(); maybeNotify(currentBlock().b); }, 1000);
  /* Redraw on the hour: block boundaries and the free-hours forecast move. */
  setInterval(() => { if (!sheetOpen && !stack.length) renderTab(); }, 15 * 60 * 1000);
  warmPrayer();
  registerSW();
}

if (typeof document !== 'undefined' && document.getElementById('tabs')) boot();
if (typeof module !== 'undefined') module.exports =
  {buildDay: buildDayRaw, freeMins, normalize, insertPrayers, nightPlan, nightHalf, coreMins,
   loadSettings, roster, setRoster, hasContent, addD, key, m2s, settings: () => S};

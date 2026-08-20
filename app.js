/* Shab — a week planner for people whose shifts change every week.
   The roster is an input you don't control. The point of the app is what
   survives it: prayer, sleep, health, and the long-term work. */
'use strict';

/* ==================== constants ==================== */
const CAT = {
  sleep:['Sleep','#3D5A8A'], nap:['Nap','#4A6A9E'], shift:['Shift','#6E4A7E'],
  pray:['Prayer','#2E7D6B'], deep:['Focus','#C77D3E'], lang:['Language','#9C5B6B'],
  admin:['Errands','#4A6D8C'], body:['Food / body','#7A6A4A'], move:['Commute','#3A4258'],
  free:['Open','#2E3A52'], brk:['Break','#3F7A6E']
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
   why:'Public offices open roughly 09:00–17:00. Whether you get any overlap at all depends entirely on this week\u2019s roster.'}
];

const DEF = {
  sleepTotal: 8, napOn: true, napMins: 90,
  windDown: 30, commute: 30, defaultShiftHours: 9,
  breakEntitlement: 60,
  lat: 31.5204, lng: 74.3587, city: 'Lahore', method: 1, school: 1,
  hourH: 44, notify: false,
  pray: {Fajr:'04:15', Zuhr:'12:25', Asr:'17:00', Maghrib:'18:50', Isha:'20:20'},
  commitments: DEFAULT_COMMITMENTS
};

const FOOD = {
  wake:"Break the fast properly: eggs, daal, chicken, yogurt, fruit. This is your real breakfast whatever the clock says. Protein first — it is what makes the block after it work instead of being an hour of staring.",
  main:"The largest meal of the day, before the shift, never inside it. Roti or rice, daal or chicken, a cooked vegetable, salad, yogurt. Insulin sensitivity is far better in the evening than in the small hours, so front-load carbohydrate here. Cook double — tomorrow's box comes out of this pot.",
  brk:"Light and protein-forward. Boiled eggs, chicken or egg sandwich on brown bread, chana chaat, yogurt, fruit, a few almonds. Not biryani, paratha, samosa or sugary chai — a heavy load mid-shift is what builds the crash a few hours later.",
  post:"Ideally nothing. If you are truly hungry: milk with two or three dates, or a small yogurt. Nothing fried, nothing heavy, no chai. A full meal here is the commonest reason shift workers cannot stay asleep."
};

/* ==================== helpers ==================== */
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2,'0');
const t2m = t => { const [a,b] = String(t||'0:0').split(':').map(Number); return (a||0)*60 + (b||0); };
const m2s = m => { const x = ((Math.round(m)%1440)+1440)%1440; return pad(Math.floor(x/60))+':'+pad(x%60); };
const hm  = m => Math.floor(Math.max(0,m)/60)+'h'+pad(Math.round(Math.max(0,m)%60));
const key = d => d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const monday = d => { const x=new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate()-((x.getDay()+6)%7)); return x; };
const addD = (d,n) => { const x=new Date(d); x.setHours(0,0,0,0); x.setDate(x.getDate()+n); return x; };
const dow = d => (d.getDay()+6)%7;
const esc = s => String(s==null?'':s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const clamp = (v,a,b) => Math.max(a, Math.min(b, v));

/* ==================== storage ==================== */
function lsGet(k, f){ try { const v = localStorage.getItem('shab:'+k); return v ? JSON.parse(v) : f; } catch(e){ return f; } }
function lsSet(k, v){ try { localStorage.setItem('shab:'+k, JSON.stringify(v)); return true; }
  catch(e){ toast('Could not save — private browsing blocks storage.'); return false; } }

let S = {}, view = 'week', anchor = new Date(), sel = null, lastNotified = null;

function loadSettings(){
  S = Object.assign({}, JSON.parse(JSON.stringify(DEF)), lsGet('settings', {}));
  S.pray = Object.assign({}, DEF.pray, S.pray || {});
  if (!Array.isArray(S.commitments) || !S.commitments.length) S.commitments = JSON.parse(JSON.stringify(DEFAULT_COMMITMENTS));
}
const saveSettings = () => lsSet('settings', S);

/* roster: one record per date, edited any time */
const roster = d => lsGet('roster:'+key(d), null);
const setRoster = (d, r) => { r ? lsSet('roster:'+key(d), r) : localStorage.removeItem('shab:roster:'+key(d)); };
const dayLog = d => lsGet('log:'+key(d), {blocks:{}, namaz:{}, sleep:null, food:{}, breaks:[]});
const setDayLog = (d, l) => lsSet('log:'+key(d), l);

/* A day with no roster entry yet is genuinely unknown, not assumed off.
   Guessing here would quietly invent free time that does not exist. */
const isOff = r => !r || r.off === true;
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
/* Synchronous lookup used by the schedule builder; falls back to manual times. */
function prayFor(d){
  const ck = `pray:${d.getFullYear()}-${pad(d.getMonth()+1)}:${S.lat.toFixed(2)},${S.lng.toFixed(2)}:${S.method}:${S.school}`;
  const mo = lsGet(ck, null);
  return (mo && mo[key(d)]) || S.pray;
}
async function ensurePrayer(d){
  try { await fetchPrayerMonth(d.getFullYear(), d.getMonth()+1); return true; }
  catch(e){ return false; }
}

/* ==================== schedule builder ==================== */
function seq(){
  const o = []; let t = 0;
  return {
    add(title, mins, c, n, cid){ if (mins > 0.5){ o.push({t:title, s:t, e:t+mins, c, n, cid}); t += mins; } return this; },
    until(m, title, c, n, cid){ if (m > t){ o.push({t:title, s:t, e:m, c, n, cid}); t = m; } return this; },
    skip(m){ t = Math.max(t, m); return this; },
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
    if (m + 20 > 1440) return;
    const i = out.findIndex(b => m >= b.s && m < b.e);
    const pb = {t:p.n, s:m, e:m+20, c:'pray'};
    if (i < 0) out.push(pb);
    else {
      const b = out[i], rep = [];
      if (m - b.s >= 5) rep.push({...b, e:m});
      rep.push(pb);
      if (b.e - (m+20) >= 5) rep.push({...b, s:m+20});
      out.splice(i, 1, ...rep);
    }
    out.sort((a,b) => a.s - b.s);
  });
  return out;
}

function normalize(bl){
  bl = bl.filter(b => b.e > b.s).sort((a,b) => a.s - b.s || a.e - b.e);
  const out = []; let c = 0;
  bl.forEach(b => {
    let s = Math.max(b.s, c);
    const e = Math.min(b.e, 1440);
    if (e - s < 3) return;
    /* A real hole gets an Open block; a couple of minutes of rounding drift
       just gets absorbed, otherwise the day is littered with 2-minute slivers. */
    if (s > c + 8) out.push({t:'Open', s:c, e:s, c:'free'});
    else if (s > c) s = c;
    out.push({...b, s, e}); c = e;
  });
  if (c < 1440 - 8) out.push({t:'Open', s:c, e:1440, c:'free'});
  return out.map((b,i) => ({...b, id: b.s + '_' + b.c + '_' + i}));
}

/* --- sleep geometry ---------------------------------------------------
   Split sleep by default: a core block after the shift, plus a nap
   immediately before the next one. Daytime sleep in Lahore fragments,
   so the nap recovers what the core loses rather than being a luxury. */
function coreMins(){ return Math.round(S.sleepTotal*60 - (S.napOn ? S.napMins : 0)); }

function sleepStartAfter(prevR, P){
  const F = t2m(P.Fajr);
  let s = shiftEnd(prevR) + S.commute + S.windDown;
  if (s < F && F < s + 100) s = F + 20;   /* pray Fajr first, then sleep */
  return s;
}
function wakeAfter(prevR, P){
  if (isOff(prevR)) return t2m(P.Fajr) + 35 + coreMins();
  return sleepStartAfter(prevR, P) + coreMins();
}
const leaveFor = r => shiftStart(r) - S.commute - 5;

function freeMins(r, prevR, P){
  const w = wakeAfter(prevR, P) + 40;
  return (isOff(r) ? 1440 : leaveFor(r)) - w;
}

/* --- commitment allocation --------------------------------------------
   Which project gets the rotating slot is decided by which is furthest
   behind its weekly target, not by a fixed weekday map. That way the
   roster can do whatever it likes and the portfolio still balances. */
function weekProgress(ws){
  const done = {};
  for (let i = 0; i < 7; i++){
    const d = addD(ws, i), lg = dayLog(d);
    Object.entries(lg.blocks || {}).forEach(([bid, v]) => {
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

function buildDay(date, r, prevR){
  const P = prefetched[key(date)] || prayFor(date);
  const s = seq();
  const ws = monday(date);

  /* ---- night half: belongs to yesterday's shift ---- */
  if (!isOff(prevR)){
    const pe = crossesMidnight(prevR) ? shiftEnd(prevR) : 0;
    if (pe > 0){
      s.until(pe, 'Shift', 'shift');
      s.add('Commute home', S.commute, 'move', 'Audio only — podcast or listening practice. No bright screen; light on the way home is what delays sleep.');
      s.add('Wind-down: shower, no screens', S.windDown, 'body', FOOD.post);
      s.until(sleepStartAfter(prevR, P), 'Open', 'free');
      s.add('SLEEP — core', coreMins(), 'sleep',
        'Blackout curtains, eye mask, fan for white noise, phone in another room. Daytime sleep fragments badly in the heat, which is exactly why the evening nap exists — the two together are the eight hours, not the core alone.');
      s.add('Wake, wudu, first meal', 40, 'body', FOOD.wake);
    }
  } else {
    s.until(t2m(P.Fajr), 'Open — quiet hours', 'free',
      'You were off yesterday, so this is unclaimed. If you are awake anyway it is the most undisturbed stretch in the week.');
    s.until(t2m(P.Fajr) + 35, 'Light snack, wind-down', 'body', FOOD.post);
    s.add('SLEEP — core', coreMins(), 'sleep', 'Off days keep the length even when the clock times move.');
    s.add('Wake, meal, house', 55, 'body', FOOD.wake);
  }

  /* ---- day half: belongs to today ---- */
  if (!isOff(r)){
    const leave = leaveFor(r);
    const napM = S.napOn ? S.napMins : 0;
    let avail = leave - s.cur();

    if (avail < 90){
      s.until(leave, 'CRUSHED TURNAROUND — eat, dress, go', 'body',
        'You finished late and start early. There is no usable time today, and pretending otherwise just means the meal gets skipped instead. Eat, dress, leave. Take the loss deliberately rather than by accident.');
    } else {
      const meal   = clamp(Math.round(avail*0.22), 30, 60);
      const shower = clamp(Math.round(avail*0.10), 18, 30);
      const nap    = (avail - meal - shower > napM + 45) ? napM : 0;
      let work = avail - meal - shower - nap;

      /* tier 1 — every single day, shrink before you skip */
      activeC(1).forEach(c => {
        if (work <= 0) return;
        const want = Math.min(Math.round(c.target/7), work);
        if (want >= Math.min(c.min, work)){
          s.add(c.name, want, c.cat, c.why, c.id);
          work -= want;
        }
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
      s.add('Main meal + pack tomorrow\u2019s box', meal, 'body', FOOD.main);
      if (nap) s.add('NAP before shift', nap, 'nap',
        'The single highest-value ninety minutes on a night roster. Shower straight after and you start the shift genuinely awake instead of pushing through on chai.');
      s.until(leave, 'Shower, dress, box in the bag', 'body',
        'Freeze a water bottle overnight and pack it against the box. It keeps yogurt and chicken safe through a Lahore evening and you drink it as it thaws.');
    }
    s.add('Commute to office', S.commute, 'move');
    s.until(shiftStart(r), 'Settle in', 'free');
    s.until(crossesMidnight(r) ? 1440 : shiftEnd(r), 'Shift', 'shift',
      'Your break is not scheduled — start and stop it from the button whenever you actually take it.');
  } else {
    const P2 = P;
    s.until(Math.max(t2m(P2.Asr)+20, s.cur()+60), 'ERRANDS WINDOW — offices open', 'admin',
      'Public offices run roughly 09:00–17:00. Whether you get any overlap on a work day depends entirely on the roster, so off days carry the bureaucratic load. One trip, several errands, written down before you leave.', 'docs');
    s.add('BATCH COOK — boxes for three days', 75, 'body',
      'Cook once, eat three days. One protein pot, one vegetable, one cold item like chana chaat that needs no reheating. Portion into boxes while hot, then refrigerate — not one big dish you dig into later, which is how a system becomes a good intention.');
    s.until(Math.max(t2m(P2.Maghrib), s.cur()), 'Open', 'free');
    s.until(Math.max(t2m(P2.Isha), s.cur()+50), 'Main meal + family', 'body', FOOD.main);
    const t3 = activeC(3).concat(activeC(2));
    const pick = pickRotating(monday(date), []) || t3[0];
    if (pick) s.add(pick.name, 110, pick.cat, pick.why, pick.id);
    s.until(1400, 'Rest / social — genuinely off', 'free',
      'Left unclaimed on purpose. A week with no unscheduled hours is a week you abandon by Thursday.');
    s.until(1440, 'Check tomorrow\u2019s shift', 'admin',
      'Look at tomorrow before you sleep. If the roster changed, update it now while you remember.');
  }
  return normalize(insertPrayers(s.out(), P));
}

/* live break segments, drawn over the generated day */
function breakBlocks(date){
  const lg = dayLog(date), out = [];
  (lg.breaks || []).forEach((b, i) => {
    const st = new Date(b.s), en = b.e ? new Date(b.e) : new Date();
    if (key(st) !== key(date)) return;
    const s = st.getHours()*60 + st.getMinutes();
    let e = (key(en) === key(date)) ? en.getHours()*60 + en.getMinutes() : 1440;
    if (e <= s) e = s + 1;
    out.push({t: b.e ? 'Break' : 'Break (running)', s, e, c:'brk', id:'brk'+i, isBreak:true});
  });
  return out;
}
function breakUsed(date){
  return (dayLog(date).breaks || []).reduce((a,b) => a + ((b.e || Date.now()) - b.s)/60000, 0);
}
const runningBreak = date => (dayLog(date).breaks || []).find(b => !b.e);

let prefetched = {};

/* ==================== rendering ==================== */
const GUT = 52, HEADH = 62;
let colGeom = [];

function visibleDays(){
  if (view === 'week') return [...Array(7)].map((_,i) => addD(monday(anchor), i));
  return [new Date(anchor)];
}

function render(){
  $('#nextview').hidden = (view !== 'next');
  $('#scroll').style.display = (view === 'next') ? 'none' : '';
  $('#headstrip').style.display = (view === 'next') ? 'none' : '';
  $('#gutter').style.display = (view === 'next') ? 'none' : '';
  if (view === 'next'){ renderNext(); setLabel(); return; }

  const days = visibleDays();
  const hourH = S.hourH;
  const avail = $('#main').clientWidth - GUT;
  const colW = Math.max(view === 'week' ? 104 : 260, Math.floor(avail / days.length));
  const totalW = colW * days.length;

  const canvas = $('#canvas'), head = $('#headinner'), gut = $('#gutinner');
  canvas.style.width = totalW + 'px';
  canvas.style.height = (hourH * 24) + 'px';
  head.style.width = totalW + 'px';
  gut.style.height = (hourH * 24) + 'px';
  canvas.innerHTML = ''; head.innerHTML = ''; gut.innerHTML = '';

  /* hour labels */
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
    const r = roster(d), prevR = roster(addD(d, -1)), P = prefetched[key(d)] || prayFor(d);
    const left = i * colW;
    colGeom.push({d, left, w: colW});

    /* header */
    const h = document.createElement('div');
    h.className = 'dayhead' + (key(d) === tk ? ' today' : '');
    h.style.left = left + 'px'; h.style.width = colW + 'px';
    h.innerHTML = `<div class="dname">${DAYS[dow(d)]}</div><div class="dnum">${d.getDate()}</div>`;
    const chip = document.createElement('button');
    chip.className = 'chip' + (!r ? ' unset' : (r.off ? ' off' : ''));
    chip.textContent = !r ? 'set' : (r.off ? 'OFF' : r.start + '·' + (r.hours || S.defaultShiftHours) + 'h');
    chip.title = 'Edit this day';
    chip.onclick = e => { e.stopPropagation(); openDayRoster(d); };
    h.appendChild(chip);
    if (r){
      const fm = freeMins(r, prevR, P);
      const f = document.createElement('div');
      f.className = 'fh' + (fm < 120 ? ' crush' : fm > 480 ? ' bonus' : '');
      f.textContent = hm(fm) + ' free';
      h.appendChild(f);
    }
    head.appendChild(h);

    /* column */
    const col = document.createElement('div');
    col.className = 'col' + (key(d) === tk ? ' today' : '');
    col.style.left = left + 'px'; col.style.width = colW + 'px';
    const sky = document.createElement('div'); sky.className = 'sky'; col.appendChild(sky);
    for (let x = 1; x < 24; x++){
      const hr = document.createElement('div');
      hr.className = 'hr'; hr.style.top = (x * hourH) + 'px';
      col.appendChild(hr);
    }
    if (r){
      const lg = dayLog(d);
      buildDay(d, r, prevR).concat(breakBlocks(d)).forEach(bk => {
        col.appendChild(makeBlock(d, bk, hourH, lg));
      });
    } else {
      const ph = document.createElement('div');
      ph.className = 'blk d2';
      ph.style.cssText = `--c:#2E3A52;top:${8*hourH}px;height:${2*hourH}px;`;
      ph.innerHTML = '<div class="t">No shift set — tap “set” above</div>';
      ph.onclick = () => openDayRoster(d);
      col.appendChild(ph);
    }
    canvas.appendChild(col);
  });

  const nl = document.createElement('div');
  nl.id = 'nowline';
  canvas.appendChild(nl);

  setLabel();
  tick();
}

function makeBlock(d, bk, hourH, lg){
  const el = document.createElement('div');
  const px = (bk.e - bk.s) / 60 * hourH;
  const h = Math.max(px - 1.5, 4);
  el.className = 'blk' + (h < 16 ? ' d1' : h < 32 ? ' d2' : '') + (bk.isBreak ? ' brk' : '');
  el.style.setProperty('--c', (CAT[bk.c] || CAT.free)[1]);
  el.style.top = (bk.s / 60 * hourH) + 'px';
  el.style.height = h + 'px';
  const st = (lg.blocks || {})[bk.id];
  if (st && !bk.isBreak) el.classList.add(st.st);
  el.innerHTML = `<div class="t">${esc(bk.t)}</div><div class="h">${m2s(bk.s)}–${m2s(bk.e)}</div>`
    + (st && !bk.isBreak ? `<div class="tick">${st.st === 'done' ? '✓' : '↯'}</div>` : '');
  el.title = `${bk.t} · ${m2s(bk.s)}–${m2s(bk.e)}`;
  el.tabIndex = 0;
  el.onclick = () => bk.isBreak ? openBreakSheet(d) : openBlock(d, bk);
  el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); el.click(); } };
  return el;
}

function renderNext(){
  const nv = $('#nextview'); nv.innerHTML = '';
  const now = new Date();
  const mins = now.getHours()*60 + now.getMinutes();
  let out = [], seen = 0;
  for (let i = 0; i < 4 && out.length < 9; i++){
    const d = addD(now, i), r = roster(d);
    if (!r){
      if (i === 0){
        const w = document.createElement('div');
        w.className = 'note warn';
        w.innerHTML = 'No shift set for today. Tap <b>Set week</b> to enter the roster.';
        nv.appendChild(w);
      }
      continue;
    }
    buildDay(d, r, roster(addD(d,-1))).forEach(b => {
      if (i === 0 && b.e <= mins) return;
      if (out.length < 9) out.push({d, b, isNow: i === 0 && mins >= b.s && mins < b.e});
    });
  }
  if (!out.length){ nv.innerHTML = '<div class="note">Nothing scheduled ahead. Set the roster to fill this in.</div>'; return; }
  let lastDate = '';
  out.forEach(o => {
    const dk = key(o.d);
    if (dk !== lastDate){
      const h = document.createElement('div');
      h.className = 'ndate';
      h.textContent = key(o.d) === key(new Date()) ? 'Today' : DAYFULL[dow(o.d)];
      nv.appendChild(h); lastDate = dk;
    }
    const lg = dayLog(o.d), st = (lg.blocks || {})[o.b.id];
    const row = document.createElement('div');
    row.className = 'nrow' + (o.isNow ? ' now' : '');
    row.style.setProperty('--c', (CAT[o.b.c] || CAT.free)[1]);
    row.innerHTML = `<div class="ntime">${m2s(o.b.s)}–${m2s(o.b.e)}</div>
      <div><div class="ntitle">${esc(o.b.t)}</div>
      <div class="nsub">${(CAT[o.b.c]||CAT.free)[0]} · ${hm(o.b.e-o.b.s)}${st ? (st.st==='done'?' · ✓ done':' · ↯ logged') : ''}</div></div>`;
    row.onclick = () => openBlock(o.d, o.b);
    nv.appendChild(row);
  });
}

function setLabel(){
  const ws = monday(anchor);
  $('#wklabel').textContent = view === 'day'
    ? anchor.toLocaleDateString('en-GB', {weekday:'long', day:'numeric', month:'long'})
    : ws.toLocaleDateString('en-GB', {day:'numeric', month:'short'}) + ' – '
      + addD(ws,6).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
}

/* ==================== live clock ==================== */
function currentBlock(){
  const now = new Date(), d = new Date(); d.setHours(0,0,0,0);
  const mins = now.getHours()*60 + now.getMinutes() + now.getSeconds()/60;
  const r = roster(d);
  if (!r) return {b:null, d, mins, unset:true};
  return {b: buildDay(d, r, roster(addD(d,-1))).find(x => mins >= x.s && mins < x.e), d, mins};
}

function tick(){
  const now = new Date();
  $('#clock').textContent = pad(now.getHours())+':'+pad(now.getMinutes())+':'+pad(now.getSeconds());
  $('#datel').textContent = now.toLocaleDateString('en-GB', {weekday:'short', day:'numeric', month:'short'});
  const ang = (now.getHours()*60 + now.getMinutes())/1440*360, R = 7.5;
  $('#logohand').setAttribute('x2', (16 + R*Math.sin(ang*Math.PI/180)).toFixed(2));
  $('#logohand').setAttribute('y2', (16 - R*Math.cos(ang*Math.PI/180)).toFixed(2));

  const {b, d, mins, unset} = currentBlock();
  const nl = $('#nowline');
  if (nl){
    const gi = colGeom.find(g => key(g.d) === key(d));
    if (gi && view !== 'next'){
      nl.style.display = 'block';
      nl.style.top = (mins/60*S.hourH) + 'px';
      nl.style.left = gi.left + 'px';
      nl.style.width = gi.w + 'px';
      nl.style.right = 'auto';
    } else nl.style.display = 'none';
  }

  const rb = runningBreak(d);
  const bb = $('#bBreak');
  if (rb){
    const el = Math.floor((Date.now() - rb.s)/1000);
    bb.textContent = `End break · ${Math.floor(el/60)}:${pad(el%60)}`;
    bb.classList.add('onbreak');
  } else {
    const u = Math.round(breakUsed(d));
    bb.textContent = u > 0 ? `Start break · ${u}/${S.breakEntitlement}m used` : 'Start break';
    bb.classList.remove('onbreak');
  }

  if (unset){
    $('#nowblock').textContent = 'No shift set for today';
    $('#nowmeta').textContent = 'Tap “Set week” to enter the roster';
    sel = null;
    return;
  }
  if (b){
    sel = {d, b};
    const st = (dayLog(d).blocks || {})[b.id];
    $('#nowblock').textContent = b.t;
    $('#nowmeta').textContent = `${m2s(b.s)}–${m2s(b.e)} · ${(CAT[b.c]||CAT.free)[0]} · ${Math.round(b.e-mins)} min left`
      + (st ? (st.st === 'done' ? ' · ✓ logged' : ' · ↯ logged') : '');
    document.querySelectorAll('.blk.live').forEach(x => x.classList.remove('live'));
    if (S.notify && lastNotified !== b.id && 'Notification' in window && Notification.permission === 'granted'){
      if (lastNotified !== null) new Notification('Shab · ' + b.t, {body: `${m2s(b.s)}–${m2s(b.e)}`});
      lastNotified = b.id;
    }
  }
}

/* ==================== sheets ==================== */
function showSheet(html){ $('#veil').hidden = false; $('#sheet').hidden = false; $('#sheet').innerHTML = html; $('#sheet').scrollTop = 0; }
function closeSheet(){ $('#veil').hidden = true; $('#sheet').hidden = true; }
function toast(msg){
  const t = document.createElement('div');
  t.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#1B2340;'
    + 'border:1px solid #26304F;padding:10px 16px;border-radius:10px;z-index:40;font-size:13px;max-width:88vw';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

/* ---- block detail + logging ---- */
function openBlock(d, b){
  const lg = dayLog(d), st = (lg.blocks || {})[b.id];
  showSheet(`<h3>${esc(b.t)}</h3>
    <div class="sub">${d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'})} · ${m2s(b.s)}–${m2s(b.e)} · ${(CAT[b.c]||CAT.free)[0]}</div>
    ${b.n ? `<div class="note ${b.c==='body'?'food':''}">${esc(b.n)}</div>` : ''}
    ${st ? `<div class="note ${st.st==='done'?'good':'warn'}">Logged ${st.st==='done'?'as done':'as a deviation'}${st.note?': '+esc(st.note):''}</div>` : ''}
    <label>If you didn't do this — what did you do instead?</label>
    <textarea id="ta" placeholder="Be specific. After two weeks this is the most useful data you own.">${esc(st && st.note || '')}</textarea>
    <div class="sheetacts">
      <button class="pri" id="k1">Mark done</button>
      <button id="k2">Log what I did instead</button>
      ${st ? '<button class="ghost" id="k3">Clear</button>' : ''}
      <button class="ghost" id="k4">Close</button></div>`);
  const write = (state) => {
    const lg2 = dayLog(d); lg2.blocks = lg2.blocks || {};
    lg2.blocks[b.id] = {st: state, note: $('#ta').value.trim(), cid: b.cid || null, mins: Math.round(b.e - b.s), at: Date.now()};
    setDayLog(d, lg2); closeSheet(); render();
  };
  $('#k1').onclick = () => write('done');
  $('#k2').onclick = () => {
    if (!$('#ta').value.trim()){ $('#ta').focus(); $('#ta').style.borderColor = '#FF4D6D'; return; }
    write('other');
  };
  if ($('#k3')) $('#k3').onclick = () => { const l = dayLog(d); delete l.blocks[b.id]; setDayLog(d, l); closeSheet(); render(); };
  $('#k4').onclick = closeSheet;
}

/* ---- roster: one day ---- */
function openDayRoster(d){
  const r = roster(d) || {start:'20:00', hours:S.defaultShiftHours};
  showSheet(`<h3>${DAYFULL[dow(d)]} ${d.getDate()}</h3>
    <div class="sub">Change this any time — the roster is not fixed on Mondays</div>
    <div class="sheetacts"><button id="mOff" class="${r.off?'pri':''}">Off day</button>
      <button id="mOn" class="${r.off?'':'pri'}">Working</button></div>
    <div id="wrap" ${r.off?'hidden':''}>
      <div class="row2">
        <div><label>Shift starts</label><input type="time" id="rs" value="${r.start||'20:00'}"></div>
        <div><label>Length (hours)</label><input type="number" id="rh" step="0.5" min="1" max="16" value="${r.hours!=null?r.hours:S.defaultShiftHours}"></div>
      </div>
      <div class="note" id="prev"></div>
    </div>
    <div class="sheetacts"><button class="pri" id="sv">Save</button>
      <button class="ghost" id="cl">Clear day</button><button class="ghost" id="cx">Close</button></div>`);
  let off = !!r.off;
  const upd = () => {
    $('#wrap').hidden = off;
    $('#mOff').className = off ? 'pri' : '';
    $('#mOn').className  = off ? '' : 'pri';
    if (!off){
      const rr = {start: $('#rs').value, hours: +$('#rh').value};
      const P = prayFor(d);
      $('#prev').innerHTML = `Ends <b>${m2s(shiftEnd(rr))}</b>. Core sleep from about `
        + `<b>${m2s(sleepStartAfter(rr, P))}</b>, waking <b>${m2s(wakeAfter(rr, P))}</b>.`;
    }
  };
  $('#mOff').onclick = () => { off = true; upd(); };
  $('#mOn').onclick  = () => { off = false; upd(); };
  $('#rs').oninput = upd; $('#rh').oninput = upd;
  upd();
  $('#sv').onclick = () => {
    setRoster(d, off ? {off:true} : {start: $('#rs').value, hours: +$('#rh').value});
    closeSheet(); render();
  };
  $('#cl').onclick = () => { setRoster(d, null); closeSheet(); render(); };
  $('#cx').onclick = closeSheet;
}

/* ---- roster: whole week, editable at any moment ---- */
function openWeekRoster(){
  const ws = monday(anchor);
  const rows = [...Array(7)].map((_,i) => {
    const d = addD(ws,i), r = roster(d) || {};
    return `<div class="rrow">
      <span>${DAYS[i]} ${d.getDate()}</span>
      <select id="k${i}">
        <option value="w" ${r.off||!r.start?'':'selected'}>Working</option>
        <option value="o" ${r.off?'selected':''}>Off</option>
        <option value="u" ${!r.start&&!r.off?'selected':''}>Not set</option>
      </select>
      <input type="time" id="t${i}" value="${r.start||'20:00'}">
      <input type="number" id="h${i}" step="0.5" min="1" max="16" value="${r.hours!=null?r.hours:S.defaultShiftHours}">
    </div>`;
  }).join('');
  showSheet(`<h3>Set the week</h3>
    <div class="sub">${ws.toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${addD(ws,6).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}</div>
    <div class="note">Edit this whenever the roster lands or changes — mid-week is fine. Nothing here assumes a Monday.</div>
    <label>Quick paste</label>
    <input id="qp" placeholder="Mon 20, Tue 20, Wed 18, Thu 18, Fri off, Sat off, Sun 17">
    <div class="sheetacts"><button id="qpGo">Apply paste</button>
      <button id="copyPrev">Copy last week</button><button id="allOff">All off</button></div>
    <h4>Days</h4>
    <div class="rrow" style="color:var(--muted);font-size:10px;letter-spacing:.1em;text-transform:uppercase">
      <span></span><span>State</span><span>Start</span><span>Hrs</span></div>
    ${rows}
    <div class="sheetacts"><button class="pri" id="sv">Save week</button><button class="ghost" id="cx">Close</button></div>`);

  const setRow = (i, st, t, h) => {
    $('#k'+i).value = st;
    if (t) $('#t'+i).value = t;
    if (h) $('#h'+i).value = h;
  };
  $('#qpGo').onclick = () => {
    const txt = $('#qp').value.toLowerCase();
    let hits = 0;
    DAYS.forEach((nm, i) => {
      const re = new RegExp(nm.toLowerCase() + '\\s*[:\\-]?\\s*(off|\\d{1,2}(?::\\d{2})?)', 'i');
      const m = txt.match(re);
      if (!m) return;
      hits++;
      if (m[1] === 'off') setRow(i, 'o');
      else {
        let v = m[1];
        if (!v.includes(':')) v = pad(+v) + ':00';
        setRow(i, 'w', v);
      }
    });
    toast(hits ? `Applied ${hits} day${hits>1?'s':''} — review, then Save week` : 'Could not read that. Try: Mon 20, Tue off');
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
    for (let i = 0; i < 7; i++){
      const d = addD(ws,i), st = $('#k'+i).value;
      if (st === 'u') setRoster(d, null);
      else if (st === 'o') setRoster(d, {off:true});
      else setRoster(d, {start: $('#t'+i).value, hours: +$('#h'+i).value});
    }
    closeSheet(); render(); toast('Week saved');
  };
  $('#cx').onclick = closeSheet;
}

/* ---- break: start/stop as many times as you like ---- */
function toggleBreak(){
  const d = new Date(); d.setHours(0,0,0,0);
  const lg = dayLog(d); lg.breaks = lg.breaks || [];
  const run = lg.breaks.find(b => !b.e);
  if (run){ run.e = Date.now(); setDayLog(d, lg); toast('Break ended'); }
  else { lg.breaks.push({s: Date.now(), e: null}); setDayLog(d, lg); toast('Break started — stop it whenever'); }
  render();
}
function openBreakSheet(d){
  const lg = dayLog(d), bs = lg.breaks || [];
  const used = Math.round(breakUsed(d));
  showSheet(`<h3>Break log</h3>
    <div class="sub">${used} of ${S.breakEntitlement} minutes used · ${bs.length} segment${bs.length===1?'':'s'}</div>
    <div class="bar"><i class="${used>=S.breakEntitlement?'full':''}" style="width:${Math.min(100,used/S.breakEntitlement*100)}%"></i></div>
    <div class="note">Split it however suits the night. Eat in one piece, walk in another, sit outside in a third.</div>
    <div class="note food">${FOOD.brk}</div>
    <div class="note warn">Deliberately no study here. After hours on the phones this is recovery time, and loading it with HSK is how you end up doing neither properly.</div>
    <h4>Segments</h4>
    ${bs.length ? bs.map((b,i) => `<div class="stat"><span>${new Date(b.s).toTimeString().slice(0,5)} – ${b.e?new Date(b.e).toTimeString().slice(0,5):'running'}</span>
      <b>${Math.round(((b.e||Date.now())-b.s)/60000)}m <button class="ghost" data-del="${i}" style="padding:3px 8px;font-size:11px">✕</button></b></div>`).join('')
      : '<div class="note">Nothing logged today.</div>'}
    <div class="sheetacts"><button class="pri" id="cx">Close</button></div>`);
  $('#sheet').querySelectorAll('[data-del]').forEach(btn => btn.onclick = () => {
    const l = dayLog(d); l.breaks.splice(+btn.dataset.del, 1); setDayLog(d, l); closeSheet(); render();
  });
  $('#cx').onclick = closeSheet;
}

/* ---- day log: namaz, sleep, food ---- */
function openDayLog(){
  const d = new Date(); d.setHours(0,0,0,0);
  const lg = dayLog(d);
  const sl = lg.sleep || {};
  showSheet(`<h3>Log today</h3>
    <div class="sub">${d.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'})}</div>
    <h4>Namaz</h4>
    ${PRAYERS.map(p => `<label>${p}</label><div class="nz" data-p="${p}">
      ${NZ.map(v => `<button data-v="${v}" class="${(lg.namaz||{})[p]===v?'sel '+(v==='late'?'late':v==='missed'?'miss':''):''}">${v==='ontime'?'On time':v==='late'?'Late':'Missed'}</button>`).join('')}
    </div>`).join('')}
    <h4>Sleep</h4>
    <div class="row2">
      <div><label>Hours actually slept</label><input type="number" id="sh" step="0.5" min="0" max="14" value="${sl.hours!=null?sl.hours:''}"></div>
      <div><label>Quality 1–5</label><input type="number" id="sq" min="1" max="5" value="${sl.q!=null?sl.q:''}"></div>
    </div>
    <label>What disrupted it</label>
    <div class="nz" id="flags">${['heat','power cut','noise','light','couldn\'t settle'].map(f =>
      `<button data-f="${f}" class="${(sl.flags||[]).includes(f)?'sel':''}">${f}</button>`).join('')}</div>
    <h4>What I actually ate</h4>
    ${[['wake','On waking'],['main','Pre-shift main meal'],['brk','Shift break'],['post','After the shift']].map(([k,lab]) =>
      `<label>${lab}</label><input id="f_${k}" value="${esc((lg.food||{})[k]||'')}" placeholder="plain words — no counting">`).join('')}
    <div class="note">Written down, not scored. After a couple of weeks the pattern tells you more than any target would.</div>
    <div class="sheetacts"><button class="pri" id="sv">Save</button><button class="ghost" id="cx">Close</button></div>`);

  const nz = {...(lg.namaz||{})};
  $('#sheet').querySelectorAll('.nz[data-p]').forEach(g => {
    g.querySelectorAll('button').forEach(b => b.onclick = () => {
      const p = g.dataset.p, v = b.dataset.v;
      nz[p] = (nz[p] === v) ? undefined : v;
      g.querySelectorAll('button').forEach(x => x.className = '');
      if (nz[p]) b.className = 'sel ' + (v==='late'?'late':v==='missed'?'miss':'');
    });
  });
  let flags = [...(sl.flags||[])];
  $('#flags').querySelectorAll('button').forEach(b => b.onclick = () => {
    const f = b.dataset.f;
    flags.includes(f) ? flags = flags.filter(x => x!==f) : flags.push(f);
    b.className = flags.includes(f) ? 'sel' : '';
  });
  $('#sv').onclick = () => {
    const l = dayLog(d);
    l.namaz = {}; Object.entries(nz).forEach(([k,v]) => { if (v) l.namaz[k] = v; });
    const h = $('#sh').value, q = $('#sq').value;
    l.sleep = (h||q||flags.length) ? {hours: h?+h:null, q: q?+q:null, flags} : null;
    l.food = {}; ['wake','main','brk','post'].forEach(k => { const v = $('#f_'+k).value.trim(); if (v) l.food[k] = v; });
    setDayLog(d, l); closeSheet(); toast('Logged'); render();
  };
  $('#cx').onclick = closeSheet;
}

/* ---- commitments ---- */
function openCommitments(){
  const done = weekProgress(monday(anchor));
  showSheet(`<h3>Commitments</h3>
    <div class="sub">What the roster keeps trying to take from you</div>
    <div class="note">Tier 1 runs every day and shrinks before it is skipped. Tier 2 gets <b>one</b> slot per work day, given to whichever is furthest behind. Tier 3 waits for off days. Two long blocks after a nine-hour night is a plan that dies in week two.</div>
    ${[1,2,3].map(t => `<h4>Tier ${t} — ${t===1?'every day':t===2?'one per work day':'off days'}</h4>
      ${S.commitments.filter(c => c.tier===t).map(c => {
        const pc = c.target ? Math.min(100, Math.round((done[c.id]||0)/c.target*100)) : 0;
        return `<div class="cmt"><div style="flex:1">
          <div style="display:flex;align-items:center;gap:7px">
            <span class="dot" style="background:${c.color}"></span>
            <b style="${c.active?'':'opacity:.45'}">${esc(c.name)}</b></div>
          <small>${Math.round(done[c.id]||0)} of ${c.target} min this week · min session ${c.min}m</small>
          <div class="bar"><i class="${pc>=100?'full':''}" style="width:${pc}%"></i></div>
        </div>
        <button class="ghost" data-ed="${c.id}" style="padding:5px 9px;font-size:11px">Edit</button></div>`;
      }).join('') || '<div class="note">Nothing here yet.</div>'}`).join('')}
    <div class="sheetacts"><button class="pri" id="add">Add commitment</button><button class="ghost" id="cx">Close</button></div>`);
  $('#sheet').querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editCommitment(b.dataset.ed));
  $('#add').onclick = () => editCommitment(null);
  $('#cx').onclick = closeSheet;
}
function editCommitment(id){
  const c = S.commitments.find(x => x.id === id)
    || {id:'c'+Date.now(), name:'', cat:'deep', tier:2, target:180, min:45, color:'#C77D3E', active:true, why:''};
  showSheet(`<h3>${id?'Edit':'New'} commitment</h3>
    <label>Name</label><input id="cn" value="${esc(c.name)}" placeholder="e.g. IELTS, Quran, thesis chapter 3">
    <div class="row3">
      <div><label>Tier</label><select id="ct">
        <option value="1" ${c.tier===1?'selected':''}>1 — daily</option>
        <option value="2" ${c.tier===2?'selected':''}>2 — rotating</option>
        <option value="3" ${c.tier===3?'selected':''}>3 — off days</option></select></div>
      <div><label>Min/week</label><input type="number" id="cg" min="0" step="30" value="${c.target}"></div>
      <div><label>Min session</label><input type="number" id="cm" min="10" step="5" value="${c.min}"></div>
    </div>
    <div class="row2">
      <div><label>Kind</label><select id="cc">${Object.entries(CAT).filter(([k]) =>
        ['deep','lang','admin','body'].includes(k)).map(([k,v]) =>
        `<option value="${k}" ${c.cat===k?'selected':''}>${v[0]}</option>`).join('')}</select></div>
      <div><label>Active</label><select id="ca">
        <option value="1" ${c.active?'selected':''}>Yes</option>
        <option value="0" ${c.active?'':'selected'}>Paused</option></select></div>
    </div>
    <label>Why it matters (shown when the block comes up)</label>
    <textarea id="cw">${esc(c.why||'')}</textarea>
    <div class="sheetacts"><button class="pri" id="sv">Save</button>
      ${id?'<button class="danger" id="del">Delete</button>':''}
      <button class="ghost" id="cx">Back</button></div>`);
  $('#sv').onclick = () => {
    const nm = $('#cn').value.trim();
    if (!nm){ $('#cn').focus(); return; }
    const upd = {...c, name:nm, tier:+$('#ct').value, target:+$('#cg').value, min:+$('#cm').value,
                 cat:$('#cc').value, active:$('#ca').value === '1', why:$('#cw').value.trim(),
                 color:(CAT[$('#cc').value]||CAT.deep)[1]};
    const i = S.commitments.findIndex(x => x.id === c.id);
    i >= 0 ? S.commitments[i] = upd : S.commitments.push(upd);
    saveSettings(); openCommitments(); render();
  };
  if ($('#del')) $('#del').onclick = () => {
    if (!confirm('Delete "'+c.name+'"? Past logs are kept.')) return;
    S.commitments = S.commitments.filter(x => x.id !== c.id);
    saveSettings(); openCommitments(); render();
  };
  $('#cx').onclick = openCommitments;
}

/* ---- health (heat, hydration, sleep) ---- */
function openHealth(){
  showSheet(`<h3>Health on nights, in this heat</h3>
    <div class="sub">The parts that quietly decide whether any of the rest happens</div>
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
    <div class="sheetacts"><button class="pri" id="cx">Close</button></div>`);
  $('#cx').onclick = closeSheet;
}

/* ---- food ---- */
function openFood(){
  const rows = [];
  for (let i = 0; i < 14; i++){
    const d = addD(new Date(), -i), lg = dayLog(d);
    if (lg.food && Object.keys(lg.food).length) rows.push({d, f: lg.food});
  }
  showSheet(`<h3>Food on a moving clock</h3>
    <div class="sub">Three occasions, anchored to the shift rather than the hour</div>
    <div class="note">Your eating is not broken because the hours are strange. It is broken because they move without a rule. The rule: one meal on waking, one before the shift, one in the break. Those slide with the roster and nothing else gets added.</div>
    <h4>1 · On waking</h4><div class="note food">${FOOD.wake}</div>
    <h4>2 · Before the shift — the big one</h4><div class="note food">${FOOD.main}</div>
    <h4>3 · In the break</h4><div class="note food">${FOOD.brk}</div>
    <h4>After the shift</h4><div class="note warn">${FOOD.post}</div>
    <h4>What travels in a box</h4>
    <ul><li>Boiled eggs</li><li>Dry chicken chunks with brown bread</li><li>Thick daal with one roti</li>
      <li>Chana chaat — needs no reheating at all</li><li>Yogurt in its own container</li>
      <li>Cucumber and carrot sticks, an apple or banana</li><li>A small handful of almonds</li></ul>
    <div class="note bad">Meat or dairy sitting in a bag for five hours in this heat is genuinely unsafe, not just unappetising. Freeze a water bottle overnight and pack it against the box. Keep reheated rice out of the box entirely.</div>
    <h4>What you actually ate</h4>
    ${rows.length ? rows.map(r => `<div class="stat" style="align-items:flex-start">
      <span style="font-family:var(--mono);font-size:11px;color:var(--muted);min-width:52px">${DAYS[dow(r.d)]} ${r.d.getDate()}</span>
      <span style="flex:1;text-align:left;font-size:12px">${Object.entries(r.f).map(([k,v]) =>
        `<span class="pill">${k}</span>${esc(v)}`).join('<br>')}</span></div>`).join('')
      : '<div class="note">Nothing logged yet. Use <b>Log day</b> and write it in plain words — after two weeks the pattern is worth more than any advice I could give in advance.</div>'}
    <div class="sheetacts"><button class="pri" id="cx">Close</button></div>`);
  $('#cx').onclick = closeSheet;
}

/* ---- review ---- */
function openReview(){
  const ws = monday(anchor), done = weekProgress(ws);
  let nz = {ontime:0, late:0, missed:0}, slH = [], slQ = [], flags = {}, devs = [], shiftMin = 0, freeTot = 0, unset = 0;
  for (let i = 0; i < 7; i++){
    const d = addD(ws,i), r = roster(d), lg = dayLog(d);
    if (!r) unset++;
    else if (!r.off){ shiftMin += shiftMins(r); freeTot += Math.max(0, freeMins(r, roster(addD(d,-1)), prayFor(d))); }
    else freeTot += Math.max(0, freeMins(r, roster(addD(d,-1)), prayFor(d)));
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
  showSheet(`<h3>Week review</h3>
    <div class="sub">${ws.toLocaleDateString('en-GB',{day:'numeric',month:'short'})} – ${addD(ws,6).toLocaleDateString('en-GB',{day:'numeric',month:'short'})}${unset?` · ${unset} day${unset>1?'s':''} not set`:''}</div>
    <h4>Namaz</h4>
    ${nzTot ? `<div class="stat"><span>On time</span><b>${nz.ontime} / ${nzTot}</b></div>
      <div class="stat"><span>Late</span><b>${nz.late}</b></div>
      <div class="stat"><span>Missed</span><b>${nz.missed}</b></div>
      <div class="bar"><i class="${nz.ontime===nzTot?'full':''}" style="width:${Math.round(nz.ontime/nzTot*100)}%"></i></div>`
      : '<div class="note">Not logged yet. This is the first thing a rotating roster erodes, and the first thing worth watching.</div>'}
    <h4>Sleep</h4>
    ${slH.length ? `<div class="stat"><span>Average slept</span><b>${avgH.toFixed(1)}h</b></div>
      ${avgQ!=null?`<div class="stat"><span>Average quality</span><b>${avgQ.toFixed(1)} / 5</b></div>`:''}
      <div class="stat"><span>Against ${S.sleepTotal}h target</span><b style="color:${avgH<S.sleepTotal-1?'#FF4D6D':'inherit'}">${(avgH-S.sleepTotal).toFixed(1)}h</b></div>
      ${Object.keys(flags).length?`<div class="note warn">Disrupted by: ${Object.entries(flags).sort((a,b)=>b[1]-a[1]).map(([f,n])=>`${f} (${n})`).join(', ')}. If heat leads this list every week, that is an equipment problem with a solution, not a character problem.</div>`:''}`
      : '<div class="note">Not logged yet.</div>'}
    <h4>Commitments</h4>
    ${S.commitments.filter(c=>c.active).map(c => {
      const m = Math.round(done[c.id]||0), pc = c.target?Math.min(100,Math.round(m/c.target*100)):0;
      return `<div class="stat" style="display:block"><div style="display:flex;justify-content:space-between">
        <span>${esc(c.name)}</span><b>${m} / ${c.target}m</b></div>
        <div class="bar"><i class="${pc>=100?'full':''}" style="width:${pc}%"></i></div></div>`;
    }).join('')}
    <h4>The roster you were given</h4>
    <div class="stat"><span>Shift hours</span><b>${hm(shiftMin)}</b></div>
    <div class="stat"><span>Discretionary time</span><b>${hm(freeTot)}</b></div>
    <h4>Where the time actually went</h4>
    ${devs.length ? devs.map(x => `<div class="note warn">${esc(x)}</div>`).join('')
      : '<div class="note">No deviations logged. Either a clean week, or only the wins are getting logged — the second is far more common and it makes this screen useless.</div>'}
    <div class="sheetacts"><button class="pri" id="cx">Close</button><button class="ghost" id="pr">Print week</button></div>`);
  $('#cx').onclick = closeSheet;
  $('#pr').onclick = () => { closeSheet(); setTimeout(() => print(), 200); };
}

/* ---- settings ---- */
function openSettings(){
  showSheet(`<h3>Settings</h3><div class="sub">Everything rebuilds from these</div>
    <h4>Sleep</h4>
    <div class="row3">
      <div><label>Total in bed (h)</label><input type="number" id="st" step="0.5" min="5" max="11" value="${S.sleepTotal}"></div>
      <div><label>Split with nap</label><select id="sn"><option value="1" ${S.napOn?'selected':''}>Yes</option><option value="0" ${S.napOn?'':'selected'}>No</option></select></div>
      <div><label>Nap (min)</label><input type="number" id="sm" step="15" min="20" max="180" value="${S.napMins}"></div>
    </div>
    <div class="note">Split by default because daytime sleep in this heat fragments — you surface half-awake and the nap recovers what the core loses. Core works out at ${hm(coreMins())} plus the nap.</div>
    <h4>Around the shift</h4>
    <div class="row3">
      <div><label>Commute (min)</label><input type="number" id="cm" min="0" max="180" value="${S.commute}"></div>
      <div><label>Wind-down (min)</label><input type="number" id="wd" min="0" max="120" value="${S.windDown}"></div>
      <div><label>Break allowance</label><input type="number" id="be" min="0" max="180" value="${S.breakEntitlement}"></div>
    </div>
    <div><label>Default shift length (h)</label><input type="number" id="ds" step="0.5" min="1" max="16" value="${S.defaultShiftHours}"></div>
    <h4>Prayer times</h4>
    <div class="row3">
      <div><label>Latitude</label><input type="number" id="la" step="0.0001" value="${S.lat}"></div>
      <div><label>Longitude</label><input type="number" id="lo" step="0.0001" value="${S.lng}"></div>
      <div><label>School</label><select id="sc"><option value="1" ${S.school==1?'selected':''}>Hanafi</option><option value="0" ${S.school==0?'selected':''}>Shafi</option></select></div>
    </div>
    <div class="sheetacts"><button id="geo">Use my location</button><button id="fetchp">Refresh prayer times</button></div>
    <div class="note" id="pstat">Fetched monthly from AlAdhan using the Karachi calculation and cached offline, so it keeps working with no signal.</div>
    <h4>Manual fallback</h4>
    <div class="row3">${PRAYERS.map(p => `<div><label>${p}</label><input type="time" id="p_${p}" value="${S.pray[p]}"></div>`).join('')}</div>
    <div class="note">Only used for dates the fetch has not covered.</div>
    <h4>Alerts and data</h4>
    <div class="sheetacts">
      <button id="nt">${S.notify?'Alerts on':'Alerts off'}</button>
      <button id="ex">Export backup</button><button id="im">Import backup</button></div>
    <div class="note warn">Stored in this browser only. Clearing site data wipes it — export every few weeks.</div>
    <div class="sheetacts"><button class="pri" id="sv">Save</button><button class="ghost" id="cx">Close</button></div>`);

  $('#sv').onclick = () => {
    S.sleepTotal = +$('#st').value; S.napOn = $('#sn').value === '1'; S.napMins = +$('#sm').value;
    S.commute = +$('#cm').value; S.windDown = +$('#wd').value; S.breakEntitlement = +$('#be').value;
    S.defaultShiftHours = +$('#ds').value;
    S.lat = +$('#la').value; S.lng = +$('#lo').value; S.school = +$('#sc').value;
    PRAYERS.forEach(p => S.pray[p] = $('#p_'+p).value);
    saveSettings(); closeSheet(); warmPrayer(); render(); toast('Saved');
  };
  $('#cx').onclick = closeSheet;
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
    const now = new Date();
    const ok = await ensurePrayer(now) && await ensurePrayer(addD(now, 32));
    $('#pstat').textContent = ok ? 'Prayer times fetched and cached for this month and next.'
      : 'Fetch failed — check the connection. The manual times below are being used.';
    prefetched = {}; render();
  };
  $('#nt').onclick = async () => {
    if (!S.notify){
      if (!('Notification' in window)) return toast('Not supported here');
      if (await Notification.requestPermission() !== 'granted') return toast('Permission denied');
      S.notify = true; lastNotified = null;
    } else S.notify = false;
    saveSettings(); $('#nt').textContent = S.notify ? 'Alerts on' : 'Alerts off';
  };
  $('#ex').onclick = () => {
    const data = {};
    for (let i = 0; i < localStorage.length; i++){
      const k = localStorage.key(i);
      if (k.startsWith('shab:')) data[k] = localStorage.getItem(k);
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify({v:3, at:new Date().toISOString(), data}, null, 1)], {type:'application/json'}));
    a.download = 'shab-backup-' + key(new Date()) + '.json';
    a.click();
  };
  $('#im').onclick = () => {
    const f = document.createElement('input'); f.type = 'file'; f.accept = '.json,application/json';
    f.onchange = () => {
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const j = JSON.parse(rd.result);
          if (!j.data) throw 0;
          if (!confirm('Replace everything stored with this backup?')) return;
          Object.entries(j.data).forEach(([k,v]) => localStorage.setItem(k,v));
          loadSettings(); prefetched = {}; closeSheet(); render(); toast('Backup restored');
        } catch(e){ toast('That is not a Shab backup file.'); }
      };
      rd.readAsText(f.files[0]);
    };
    f.click();
  };
}

/* ==================== zoom + scroll sync ==================== */
function setZoom(px, keepMins){
  const sc = $('#scroll');
  const centre = keepMins != null ? keepMins : (sc.scrollTop + sc.clientHeight/2) / S.hourH * 60;
  S.hourH = clamp(Math.round(px), 20, 140);
  saveSettings(); render();
  sc.scrollTop = Math.max(0, centre/60*S.hourH - sc.clientHeight/2);
}
function scrollToNow(smooth){
  const sc = $('#scroll');
  const n = new Date(), mins = n.getHours()*60 + n.getMinutes();
  sc.scrollTo({top: Math.max(0, mins/60*S.hourH - sc.clientHeight*0.35), behavior: smooth ? 'smooth' : 'auto'});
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

  /* pinch to zoom */
  let pd = 0;
  sc.addEventListener('touchstart', e => {
    if (e.touches.length === 2) pd = Math.hypot(
      e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  }, {passive:true});
  sc.addEventListener('touchmove', e => {
    if (e.touches.length !== 2 || !pd) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (Math.abs(d - pd) > 12){ setZoom(S.hourH * (d/pd)); pd = d; }
  }, {passive:true});
  sc.addEventListener('touchend', () => { pd = 0; }, {passive:true});

  $('#bZoomIn').onclick  = () => setZoom(S.hourH * 1.25);
  $('#bZoomOut').onclick = () => setZoom(S.hourH * 0.8);
  $('#bDone').onclick = () => {
    if (!sel) return toast('Nothing scheduled right now');
    const l = dayLog(sel.d); l.blocks = l.blocks || {};
    l.blocks[sel.b.id] = {st:'done', note:'', cid: sel.b.cid||null, mins: Math.round(sel.b.e-sel.b.s), at: Date.now()};
    setDayLog(sel.d, l); render(); toast('Marked done');
  };
  $('#bOther').onclick = () => sel ? openBlock(sel.d, sel.b) : toast('Nothing scheduled right now');
  $('#bBreak').onclick = toggleBreak;
  $('#bPrev').onclick = () => { anchor = addD(anchor, view === 'day' ? -1 : -7); render(); };
  $('#bNext').onclick = () => { anchor = addD(anchor, view === 'day' ?  1 :  7); render(); };
  $('#bToday').onclick = () => { anchor = new Date(); render(); scrollToNow(true); };
  $('#bRoster').onclick = openWeekRoster;
  $('#bLog').onclick = openDayLog;
  $('#bComm').onclick = openCommitments;
  $('#bHealth').onclick = openHealth;
  $('#bFood').onclick = openFood;
  $('#bReview').onclick = openReview;
  $('#bSet').onclick = openSettings;
  $('#veil').onclick = closeSheet;
  document.querySelectorAll('#viewseg button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#viewseg button').forEach(x => x.classList.remove('on'));
    b.classList.add('on'); view = b.dataset.v; render();
    if (view !== 'next') scrollToNow(false);
  });
  addEventListener('keydown', e => {
    if (e.key === 'Escape') closeSheet();
    if ($('#sheet').hidden === false) return;
    if (e.key === '+' || e.key === '=') setZoom(S.hourH*1.25);
    if (e.key === '-') setZoom(S.hourH*0.8);
    if (e.key === 't') $('#bToday').click();
    if (e.key === 'ArrowLeft')  $('#bPrev').click();
    if (e.key === 'ArrowRight') $('#bNext').click();
  });
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 140); });
}

async function warmPrayer(){
  const n = new Date();
  const ok = await ensurePrayer(n);
  await ensurePrayer(addD(n, 32));
  if (ok){ prefetched = {}; render(); }
}

/* ==================== boot ==================== */
function boot(){
  loadSettings();
  if (innerWidth < 620) {
    view = 'day';
    document.querySelectorAll('#viewseg button').forEach(x => x.classList.toggle('on', x.dataset.v === 'day'));
  }
  wire();
  render();
  scrollToNow(false);
  setInterval(tick, 1000);
  setInterval(() => { if (!$('#sheet') || $('#sheet').hidden) render(); }, 300000);
  warmPrayer();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
if (typeof document !== 'undefined' && document.getElementById('hero')) boot();
if (typeof module !== 'undefined') module.exports = {buildDay, freeMins, normalize, insertPrayers, wakeAfter, sleepStartAfter, coreMins};

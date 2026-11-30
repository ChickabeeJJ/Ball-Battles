// Picks the matchup for one Short and finds a seed whose fight is a good length with a close finish.
// Deterministic: the same slot key (e.g. "2026-11-29#1") always gives the same video, so a re-run of a
// failed upload re-creates the identical clip. Runs the real sim headless (no browser).
//   node tools/shorts/pick.cjs [slotKey]
global.window = globalThis;
for (const f of ['core', 'data', 'data2', 'abilities', 'balance', 'sim', 'kami', 'data3', 'data4', 'data5', 'flair']) require('../../js/' + f + '.js');
const BB = globalThis.BB;

// Must match the settings record.mjs gives the page, so headless and browser fights are identical.
const SETTINGS = { sound: 0.8, dark: false, hitlag: true, parrylag: true, reverseB: false, vibrate: false, dmgNumbers: true, impact: false, callouts: true, kamiCine: true, finisher: true, speed: 1 };
const MIN_T = 12, MAX_T = 27; // sim seconds; hit-pauses stretch this ~25% on video, + ~1.4s hook + ~3.4s winner card

function rng(str) { // small string-seeded PRNG (mulberry32 over an FNV hash)
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pickOne = (r, arr) => arr[Math.floor(r() * arr.length)];
function pickN(r, arr, n) { const a = arr.slice(), out = []; while (out.length < n && a.length) out.push(a.splice(Math.floor(r() * a.length), 1)[0]); return out; }

const ITEMS = BB.ITEMS;
const NAME = (id) => BB.ITEMS.find((i) => i.id === id).name;

// Ball progression (1v1 only, default Classic map). Balls enter in the order of the game's normal
// ball menu (Weapon tab, sorted by rarity). Start with the first 8; once 35% of all possible pairs in
// the current pool have been posted, the next 2 balls join. Repeats until every ball is in, then the
// remaining unplayed pairs; after every pair has had a video, a fresh cycle starts.
const RANK = { common: 0, rare: 1, epic: 2, legendary: 3, iridescent: 4 };
const tabOf = (it) => (it.kami || it.dailyOnly || it.eventOnly || it.seasonBall ? 'special' : 'weapon');
// Dummy never fights back, so it is left out of the videos entirely.
const EXCLUDE = ['dummy'];
const byTab = (tab) => ITEMS.filter((i) => i.cat !== 'hidden' && tabOf(i) === tab && !EXCLUDE.includes(i.id)).sort((a, b) => RANK[a.rarity] - RANK[b.rarity]).map((i) => i.id);
// Weapons tab first (menu order), then the Specials tab (Kami, King, BALL, Nova) once every weapon is in.
const MENU = [...byTab('weapon'), ...byTab('special')];
const START = 8, STEP = 2, GROW_AT = 0.35;
const pairKey = (a, b) => [a, b].sort().join('|');

function freshState() { return { version: 1, pool: START, done: [], cycle: 1 }; }
// Kami joins the Shorts from 7 Dec 2026 (UTC), whatever the progression is at.
const KAMI_FROM = Date.UTC(2026, 11, 7);
function pairsOf(n) { const ids = MENU.slice(0, n), out = []; if (Date.now() >= KAMI_FROM && !ids.includes('kami')) ids.push('kami'); for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) out.push([ids[i], ids[j]]); return out; }
// Records a posted (or unplayable) pair and grows the pool when the 35% mark is reached.
function advance(state, ids) {
  const st = JSON.parse(JSON.stringify(state || freshState()));
  const k = pairKey(ids[0], ids[1]);
  if (!st.done.includes(k)) st.done.push(k);
  for (;;) {
    const all = pairsOf(st.pool), done = all.filter(([a, b]) => st.done.includes(pairKey(a, b))).length;
    if (st.pool < MENU.length && done >= Math.ceil(all.length * GROW_AT)) { st.pool = Math.min(MENU.length, st.pool + STEP); continue; }
    if (st.pool >= MENU.length && done >= all.length) st.finished = true; // every matchup has had its video: never repeat
    break;
  }
  return st;
}

function teamsFor(mode, ids) {
  const slots = ids.map((id, i) => ({ id, hp: 100, scale: 1, ov: { damage: 0, spin: 0, speed: 0 }, slot: i }));
  while (slots.length < 6) slots.push(Object.assign({}, slots[slots.length - 1], { slot: slots.length }));
  return BB.MODE[mode].teams.map((t) => t.map((i) => slots[i]));
}

// Mirrors BBCapture.advance at 30fps (App.tick does 4 x 1/120 steps per frame).
function simulate(mode, map, ids, seed, maxT = MAX_T + 2) {
  const s = new BB.Sim({ seed, map, teams: teamsFor(mode, ids), settings: SETTINGS, controlSlot: null });
  while (!s.over && s.t < maxT) { for (let k = 0; k < 4; k++) s.step(1 / 120); s.events.length = 0; }
  if (!s.over) return null;
  const win = s.balls.filter((b) => b.main && b.team === s.over.winner);
  const hpLeft = win.length ? Math.max(...win.map((b) => b.hp / b.maxHp)) : 1;
  return { t: s.over.t, winner: s.over.winner, hpLeft, winnerIds: win.map((b) => b.def.id) };
}

// Every fight plays at 1.1x. Seeds are searched in widening length windows so the shortest watchable
// fight wins (long Common-vs-Common fights only when nothing shorter exists).
const SPEED = 1.1, WINDOWS = [[MIN_T, MAX_T], [MIN_T, 42], [10, 65], [8, 100]];
function findSeed(ids, r) {
  for (const [lo, hi] of WINDOWS) {
    const found = [];
    for (let seed = 1 + Math.floor(r() * 5000), n = 0; n < 60 && found.length < 4; seed++, n++) {
      const res = simulate('1v1', 'classic', ids, seed, hi + 0.5);
      if (res && res.winner >= 0 && res.t >= lo && res.t <= hi) found.push(Object.assign({ seed, speed: SPEED }, res));
    }
    if (found.length) return found.sort((a, b) => a.hpLeft - b.hpLeft)[0]; // closest finish = most drama
  }
  return null;
}

// Returns { spec, state }: the video to make, and the progression state to save once it's posted.
// Pairs that never land in a watchable length are marked done (skipped) so they don't block growth.
function pick(slotKey, state) {
  const r = rng('ball-battles-shorts|' + slotKey);
  let st = state && state.version === 1 ? state : freshState();
  const skipped = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const left = pairsOf(st.pool).filter(([a, b]) => !st.done.includes(pairKey(a, b)));
    if (!left.length) { const e = new Error('every matchup has already been posted'); e.finished = true; throw e; }
    const pair = pickOne(r, left);
    const ids = r() < 0.5 ? pair : [pair[1], pair[0]];
    const best = findSeed(ids, r);
    if (!best) { skipped.push(pairKey(...ids)); st = advance(st, ids); continue; }
    const names = ids.map(NAME);
    const spec = { mode: '1v1', ids, hook: 'WHO WINS?', title: `${names[0]} vs ${names[1]}`, slotKey, map: 'classic', mapName: BB.MAP.classic.name,
      seed: best.seed, speed: best.speed, simT: +best.t.toFixed(2), winner: best.winner, winnerName: NAME(best.winnerIds[0]), hpLeft: +best.hpLeft.toFixed(3), names,
      pool: st.pool, skipped };
    return { spec, state: advance(st, ids) };
  }
  throw new Error('no playable matchup found for ' + slotKey);
}

module.exports = { pick, advance, freshState, simulate, findSeed, rng, SETTINGS, BB, MENU };
if (require.main === module) {
  const key = process.argv[2] || new Date().toISOString().slice(0, 13);
  console.log(JSON.stringify(pick(key, process.argv[3] ? JSON.parse(require('fs').readFileSync(process.argv[3], 'utf8')) : null), null, 2));
}

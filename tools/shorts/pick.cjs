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
const byRarity = (rs) => ITEMS.filter((i) => rs.includes(i.rarity));
const NAME = (id) => BB.ITEMS.find((i) => i.id === id).name;

// 1v1 only, on the default (Classic) map. Formats rotate by weight; every hook is "WHO WINS?"
// so it matches the narrator's line ("<A> versus <B>... who wins?").
const FORMATS = [
  { w: 70, make(r) { // straight duel
    const [a, b] = pickN(r, ITEMS.filter((i) => i.id !== 'kami'), 2);
    return { mode: '1v1', ids: [a.id, b.id], hook: 'WHO WINS?', title: `${a.name} vs ${b.name}` };
  } },
  { w: 20, make(r) { // underdog: Common vs Legendary
    const a = pickOne(r, byRarity(['common'])), b = pickOne(r, byRarity(['legendary']));
    return { mode: '1v1', ids: r() < 0.5 ? [a.id, b.id] : [b.id, a.id], hook: 'WHO WINS?', title: `${a.name} (Common) vs ${b.name} (Legendary)` };
  } },
  { w: 10, make(r) { // boss fight: Kami, the 1 HP god ball
    const b = pickOne(r, byRarity(['legendary']));
    return { mode: '1v1', ids: ['kami', b.id], hook: 'WHO WINS?', title: `Kami (1 HP god) vs ${b.name}` };
  } },
];

function teamsFor(mode, ids) {
  const slots = ids.map((id, i) => ({ id, hp: 100, scale: 1, ov: { damage: 0, spin: 0, speed: 0 }, slot: i }));
  while (slots.length < 6) slots.push(Object.assign({}, slots[slots.length - 1], { slot: slots.length }));
  return BB.MODE[mode].teams.map((t) => t.map((i) => slots[i]));
}

// Mirrors BBCapture.advance at 30fps (App.tick does 4 x 1/120 steps per frame).
function simulate(mode, map, ids, seed) {
  const s = new BB.Sim({ seed, map, teams: teamsFor(mode, ids), settings: SETTINGS, controlSlot: null });
  while (!s.over && s.t < MAX_T + 2) { for (let k = 0; k < 4; k++) s.step(1 / 120); s.events.length = 0; }
  if (!s.over) return null;
  const win = s.balls.filter((b) => b.main && b.team === s.over.winner);
  const hpLeft = win.length ? Math.max(...win.map((b) => b.hp / b.maxHp)) : 1;
  return { t: s.over.t, winner: s.over.winner, hpLeft, winnerIds: win.map((b) => b.def.id) };
}

function pick(slotKey) {
  const r = rng('ball-battles-shorts|' + slotKey);
  const total = FORMATS.reduce((a, f) => a + f.w, 0);
  for (let attempt = 0; attempt < 20; attempt++) {
    let x = r() * total, fmt = FORMATS[0];
    for (const f of FORMATS) { if ((x -= f.w) < 0) { fmt = f; break; } }
    const m = fmt.make(r);
    const map = 'classic';
    const found = [];
    for (let seed = 1 + Math.floor(r() * 5000), n = 0; n < 160 && found.length < 6; seed++, n++) {
      const res = simulate(m.mode, map, m.ids, seed);
      if (res && res.winner >= 0 && res.t >= MIN_T && res.t <= MAX_T) found.push(Object.assign({ seed }, res));
    }
    if (!found.length) continue; // matchup never lands in the window (e.g. one-sided stomps): re-roll
    found.sort((a, b) => a.hpLeft - b.hpLeft); // closest finish = most drama
    const best = found[0];
    const winnerName = NAME(best.winnerIds[0]);
    return Object.assign(m, { slotKey, map, mapName: BB.MAP[map].name, seed: best.seed, simT: +best.t.toFixed(2), winner: best.winner, winnerName, hpLeft: +best.hpLeft.toFixed(3), names: m.ids.map(NAME) });
  }
  throw new Error('no playable matchup found for ' + slotKey);
}

module.exports = { pick, simulate, SETTINGS, BB };
if (require.main === module) {
  const key = process.argv[2] || new Date().toISOString().slice(0, 13);
  console.log(JSON.stringify(pick(key), null, 2));
}

// Weekly Ball Vs Ball tournament: 16 balls, single elimination, 15 fights, one 16:9 long-form video.
//   node tools/tournament/make.mjs out.mp4          env: WEEK (number), SEED_KEY, PIPER_MODEL (narrator)
// Every fight is recorded with the Shorts recorder (no music), placed next to a live bracket, and one
// continuous music track runs under the whole video, ducked under narration. Writes out.json with the
// title, chapters and results.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as narrator from '../shorts/narrator.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const P = require('../shorts/pick.cjs');
const outFile = path.resolve(process.argv[2] || 'tournament-out/tournament.mp4');
const tmp = path.join(path.dirname(outFile), '_t'); fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
const WEEK = process.env.WEEK || '1', KEY = process.env.SEED_KEY || `tournament-${WEEK}`;
const r = P.rng(KEY), NAME = (id) => P.BB.ITEM[id].name;
const durOf = (f) => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args]);

// ---------------------------------------------------------------- the field: 16 weapon balls (never Dummy)
// FIELD (comma-separated ids, chosen by run.mjs so balls don't repeat across tournaments); otherwise random.
const pool = P.MENU.filter((id) => id !== 'kami');
const field = process.env.FIELD ? process.env.FIELD.split(',') : [];
while (field.length < 16) { const id = pool[Math.floor(r() * pool.length)]; if (!field.includes(id)) field.push(id); }
for (let i = field.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [field[i], field[j]] = [field[j], field[i]]; } // random bracket
const ROUND_NAMES = ['ROUND OF 16', 'QUARTERFINALS', 'SEMIFINALS', 'THE FINAL'];
const rounds = [[]];
for (let i = 0; i < 8; i++) rounds[0].push({ a: field[2 * i], b: field[2 * i + 1], winner: null });
// fight results come from the deterministic sim (same seed the recorder will use)
for (let k = 0; k < 4; k++) {
  for (const m of rounds[k]) {
    const ids = [m.a, m.b], best = P.findSeed(ids, r) || P.findSeed(ids, P.rng(KEY + m.a + m.b));
    if (!best) { m.seed = null; m.winner = r() < 0.5 ? m.a : m.b; continue; } // no watchable fight: coin flip, shown as a quick result
    Object.assign(m, { seed: best.seed, speed: best.speed, simT: best.t, winner: best.winnerIds[0], hpLeft: best.hpLeft });
  }
  if (k < 3) { rounds.push([]); for (let i = 0; i < rounds[k].length; i += 2) rounds[k + 1].push({ a: rounds[k][i].winner, b: rounds[k][i + 1].winner, winner: null }); }
}
const champion = rounds[3][0].winner;
console.error('field:', field.map(NAME).join(', '), '| champion:', NAME(champion));
// what the bracket shows at a given moment: winners only of matches already played
const shown = (upto) => rounds.map((rd, k) => rd.map((m, i) => Object.assign({}, m, { winner: (k < upto[0] || (k === upto[0] && i < upto[1])) ? m.winner : null })));

// ---------------------------------------------------------------- bracket frames (rendered in the game page for real icons)
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, 'http://x').pathname), p = path.join(ROOT, u === '/' ? 'index.html' : u);
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.route(/crazygames/, (rt) => rt.abort());
await page.goto(`http://127.0.0.1:${server.address().port}/index.html`);
await page.waitForFunction(() => window.BB && BB.drawIcon && BB.ITEM, null, { timeout: 30000 });
await page.evaluate(() => document.fonts.ready);
await page.addScriptTag({ path: path.join(ROOT, 'tools/tournament/bracket.js') });
let nImg = 0;
async function frame(o) {
  const data = await page.evaluate((x) => window.drawBracket(x), Object.assign({ week: WEEK }, o));
  const f = path.join(tmp, `b${nImg++}.png`); fs.writeFileSync(f, Buffer.from(data.split(',')[1], 'base64')); return f;
}

// ---------------------------------------------------------------- segments
const V = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30'], A = ['-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'];
const segs = [], chapters = [];
let clock = 0, fights = 0;
function addSeg(file, chapter) { const d = durOf(file); if (chapter) chapters.push([clock, chapter]); segs.push(file); clock += d; }
const say = (line, name) => { try { return process.env.PIPER_MODEL ? narrator.speak(line, path.join(tmp, name)) : null; } catch (e) { console.error('narrator:', e.message); return null; } };
async function card(lines, line, o, chapter, pad = 1.2) {
  const img = await frame(Object.assign({ card: lines }, o)), v = say(line, `n${segs.length}`), out = path.join(tmp, `s${segs.length}.mp4`);
  const d = (v ? v.dur : 2) + pad;
  const aud = v ? ['-i', v.file, '-filter_complex', `[1:a]aresample=48000,aformat=channel_layouts=stereo,adelay=300|300,apad,atrim=0:${d.toFixed(2)}[a]`, '-map', '0:v', '-map', '[a]']
    : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo', '-map', '0:v', '-map', '1:a'];
  ff(['-loop', '1', '-framerate', '30', '-i', img, ...aud, '-t', d.toFixed(2), ...V, ...A, out]);
  addSeg(out, chapter);
}

await card(['WEEKLY', 'TOURNAMENT', `#${WEEK}`], 'Welcome to the Ball versus Ball weekly tournament. Sixteen balls. Fifteen fights. Only one champion.', { rounds: shown([0, 0]), stage: 'ROUND OF 16', current: null }, 'Intro', 1.6);
for (let k = 0; k < 4; k++) {
  await card([ROUND_NAMES[k]], k === 3 ? 'The final!' : `${ROUND_NAMES[k].toLowerCase().replace('round of 16', 'round of sixteen')}!`, { rounds: shown([k, 0]), stage: ROUND_NAMES[k], current: null }, null, 0.8);
  for (let i = 0; i < rounds[k].length; i++) {
    const m = rounds[k][i], names = [NAME(m.a), NAME(m.b)], img = await frame({ rounds: shown([k, i]), stage: ROUND_NAMES[k], current: [k, i] });
    const out = path.join(tmp, `s${segs.length}.mp4`), chapter = `${ROUND_NAMES[k] === 'THE FINAL' ? 'Final' : ROUND_NAMES[k][0] + ROUND_NAMES[k].slice(1).toLowerCase()}: ${names[0]} vs ${names[1]}`;
    if (process.env.TEST_FIGHTS && fights >= +process.env.TEST_FIGHTS) m.seed = null; // quick test: only record a few
    if (m.seed != null) fights++;
    if (m.seed == null) { await card([names[0], 'VS', names[1]], `${NAME(m.winner)} advances.`, { rounds: shown([k, i + 1]), stage: ROUND_NAMES[k], current: [k, i] }, chapter); continue; }
    const spec = { mode: '1v1', ids: [m.a, m.b], hook: 'WHO WINS?', title: `${names[0]} vs ${names[1]}`, slotKey: `${KEY}-${k}-${i}`, map: 'classic', mapName: P.BB.MAP.classic.name,
      seed: m.seed, speed: m.speed, simT: m.simT, winner: m.winner === m.a ? 0 : 1, winnerName: NAME(m.winner), hpLeft: m.hpLeft, names };
    const specFile = path.join(tmp, `spec${k}${i}.json`), clip = path.join(tmp, `clip${k}${i}.mp4`);
    fs.writeFileSync(specFile, JSON.stringify(spec));
    execFileSync('node', [path.join(ROOT, 'tools/shorts/record.mjs'), specFile, clip], { stdio: ['ignore', 'ignore', 'inherit'], env: Object.assign({}, process.env, { NO_MUSIC: '1' }) });
    // bracket on the right, the fight (9:16, scaled to full height) in the left panel; bracket updates to show the winner for the last 2.5s
    const after = await frame({ rounds: shown([k, i + 1]), stage: ROUND_NAMES[k], current: [k, i] }), cd = durOf(clip);
    ff(['-loop', '1', '-framerate', '30', '-i', img, '-loop', '1', '-framerate', '30', '-i', after, '-i', clip, '-filter_complex',
      `[0:v][1:v]overlay=enable='gte(t,${(cd - 2.5).toFixed(2)})'[bg];[2:v]scale=608:1080[c];[bg][c]overlay=78:0[v];[2:a]aresample=48000,aformat=channel_layouts=stereo[a]`,
      '-map', '[v]', '-map', '[a]', '-t', cd.toFixed(2), ...V, ...A, out]);
    addSeg(out, chapter);
    console.error(`${chapter}: ${NAME(m.winner)} wins`);
  }
}
await card(['CHAMPION', NAME(champion).toUpperCase()], `${NAME(champion)} is this week's champion! Play Ball versus Ball free at ball vs ball dot vercel dot app. See you next week.`, { rounds: shown([4, 0]), stage: 'CHAMPION', current: null, champion }, 'Champion', 2.5);
await browser.close(); server.close();

// ---------------------------------------------------------------- join, then one continuous music bed for the whole video
const list = path.join(tmp, 'list.txt'); fs.writeFileSync(list, segs.map((f) => `file '${f}'`).join('\n'));
const joined = path.join(tmp, 'joined.mp4'); ff(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', joined]);
const total = durOf(joined);
const tracks = ['music/arcade-groove.mp3', 'music/arcade-groove-2.mp3'].map((p) => path.join(ROOT, p)).filter((p) => fs.existsSync(p));
const bed = path.join(tmp, 'bed.wav');
{ // alternate the two tracks back to back until the video is covered, with a short crossfade between
  const n = Math.max(1, Math.ceil(total / Math.min(...tracks.map(durOf))) + 1), ins = [], fc = [];
  for (let i = 0; i < n; i++) ins.push('-i', tracks[i % tracks.length]);
  let last = '[0:a]';
  for (let i = 1; i < n; i++) { fc.push(`${last}[${i}:a]acrossfade=d=2[x${i}]`); last = `[x${i}]`; }
  ff([...ins, '-filter_complex', (fc.length ? fc.join(';') + ';' : '') + `${last}atrim=0:${(total + 1).toFixed(2)},aresample=48000,aformat=channel_layouts=stereo[o]`, '-map', '[o]', bed]);
}
const mixWav = path.join(tmp, 'mix.wav');
ff(['-i', joined, '-i', bed, '-filter_complex',
  `[0:a]asplit[p][sc];[1:a]volume=0.32,afade=t=in:d=1.5,afade=t=out:st=${(total - 3).toFixed(2)}:d=3[m];[m][sc]sidechaincompress=threshold=0.05:ratio=5:attack=15:release=400[md];[p][md]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95[a]`,
  '-map', '[a]', mixWav]);
const meas = (await import('node:child_process')).spawnSync('ffmpeg', ['-hide_banner', '-i', mixWav, '-af', 'loudnorm=I=-14:TP=-1.5:print_format=json', '-f', 'null', '-']).stderr.toString();
let gain = 0; try { gain = -14 - parseFloat(JSON.parse(meas.slice(meas.lastIndexOf('{'))).input_i); if (!isFinite(gain)) gain = 0; } catch {}
ff(['-i', joined, '-i', mixWav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=false`, ...A, '-movflags', '+faststart', outFile]);

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const info = { week: WEEK, champion: NAME(champion), field: field.map(NAME), seconds: +durOf(outFile).toFixed(1),
  chapters: chapters.map(([t, c]) => `${fmt(t)} ${c}`), results: rounds.flat().map((m) => `${NAME(m.a)} vs ${NAME(m.b)}: ${NAME(m.winner)}`) };
fs.writeFileSync(outFile.replace(/\.mp4$/, '.json'), JSON.stringify(info, null, 2));
if (!process.env.KEEP_FRAMES) fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({ out: outFile, seconds: info.seconds, champion: info.champion }));

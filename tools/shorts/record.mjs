// Records one vertical Short (1080x1920, 30fps, H.264 + AAC) of a real Ball Battles fight.
// The game is frame-stepped through BBCapture, so no frames drop however slow the machine is.
// Game sound effects are captured by swapping the page's AudioContext for an OfflineAudioContext
// driven by a virtual clock, so every hit/parry/KO lands on the exact video frame.
//   node tools/shorts/record.mjs spec.json out.mp4
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [specFile, outFile = 'shorts-out/short.mp4'] = process.argv.slice(2);
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
const FPS = 30, W = 1080, H = 1920, SR = 48000;
const HOOK = 1.4;      // seconds of title card before the fight starts
const OUTRO = 3.8;     // seconds after the K.O. (finisher + winner card)
const MAX_FIGHT = 50;  // hard cap on fight seconds in the video
const SETTINGS = { sound: 0.8, dark: false, hitlag: true, parrylag: true, reverseB: false, vibrate: false, dmgNumbers: true, impact: false, callouts: true, kamiCine: true, finisher: true, speed: 1 };

// --- tiny static server for the game
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${server.address().port}`;

const tmp = path.join(path.dirname(outFile), '_frames');
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.route(/crazygames/, (r) => r.abort()); // the store SDK is optional and not wanted here

// Offline audio: every AudioContext the game makes is an OfflineAudioContext on our virtual clock.
await page.addInitScript(({ SR, secs }) => {
  window.__vt = 0;
  const Off = window.OfflineAudioContext;
  function FakeAC() {
    const c = new Off(1, Math.ceil(SR * secs), SR);
    Object.defineProperty(c, 'currentTime', { get: () => window.__vt });
    Object.defineProperty(c, 'state', { get: () => 'running' });
    c.resume = () => Promise.resolve(); c.suspend = () => Promise.resolve(); c.close = () => Promise.resolve();
    window.__ac = c;
    return c;
  }
  window.AudioContext = FakeAC; window.webkitAudioContext = FakeAC;
  // keep the HTML music element silent: music is mixed in by ffmpeg instead
  HTMLMediaElement.prototype.play = function () { return Promise.resolve(); };
}, { SR, secs: HOOK + MAX_FIGHT + OUTRO + 8 });

await page.goto(`${BASE}/index.html?capture`);
await page.waitForFunction(() => window.BB && BB.app && BB.app.state === 'menu');
await page.evaluate(() => document.fonts.ready);

const slots = spec.ids.map((id) => ({ id, hp: 100, scale: 1, ov: { damage: 0, spin: 0, speed: 0 } }));
while (slots.length < 6) slots.push(slots[slots.length - 1]);
await page.evaluate(([setup, st]) => { BBCapture.configure(setup, st); BB.audio.unlock(); }, [{ mode: spec.mode, map: spec.map, control: false, slots }, Object.assign({}, SETTINGS, { speed: spec.speed || 1 })]);
await page.evaluate((seed) => { BBCapture.start(seed); BB.app.impact = null; BBCapture.hideBanner(); }, spec.seed);

// Compositor living in the page: draws the 9:16 frame around the game's own arena canvas.
// Light, clean layout: cream background, coloured outlined title right above a white arena,
// live HP + weapon stats underneath (the same stat lines the game shows under its arena).
await page.evaluate(({ W, H, spec }) => {
  const C = document.createElement('canvas'); C.width = W; C.height = H;
  let g = C.getContext('2d');
  const A = 1000, AX = (W - A) / 2, AY = 470; // arena box; top ~200px and bottom ~300px are app UI
  const sim = () => BB.app.sim;
  const INK = '#1d1d22';
  const font = (px) => `${px}px "Anton", Impact, sans-serif`;
  const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  const col = (b) => BB.itemColor(b.def.id);
  function text(s, x, y, px, fill, o = {}) {
    g.save(); g.font = font(px); g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    let fit = px; while (g.measureText(s).width > (o.max || W - 80) && fit > 18) { fit -= 2; g.font = font(fit); }
    if (o.scale && o.scale !== 1) { g.translate(x, y); g.scale(o.scale, o.scale); x = 0; y = 0; }
    g.lineJoin = 'round'; g.strokeStyle = INK; g.lineWidth = Math.max(5, fit * 0.16);
    g.strokeText(s, x, y + fit * 0.05); g.strokeText(s, x, y); g.fillStyle = fill; g.fillText(s, x, y);
    const w = g.measureText(s).width; g.restore(); return w * (o.scale || 1);
  }
  const width = (s, px) => { g.font = font(px); return g.measureText(s).width; };
  function bg() {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#fbf3e6'); gr.addColorStop(1, '#efe2cc');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
  }
  // "WHO WINS?" + [icon] NAME  VS  NAME [icon], sized to fit one line
  function header(t) {
    const k = ease(t / 0.3);
    text(spec.hook, W / 2, 255, 92, '#e8103a', { scale: 1 + (1 - k) * 0.5 });
    const [a, b] = sim().balls.filter((x) => x.main);
    const A1 = a.def.name.toUpperCase(), B1 = b.def.name.toUpperCase();
    let px = 84, ic = 76, gap = 22, vs = 'VS';
    const total = (p) => width(A1, p) + width(B1, p) + width(vs, p * 0.75) + 2 * (p * 0.9) + 4 * gap;
    while (total(px) > W - 70 && px > 40) px -= 2;
    ic = px * 0.9;
    const k2 = ease((t - 0.12) / 0.3), y = 372;
    let x = (W - total(px)) / 2;
    BB.drawIcon(g, a.def.id, x + ic / 2, y, ic * k2); x += ic + gap;
    text(A1, x, y, px, col(a), { align: 'left' }); x += width(A1, px) + gap;
    text(vs, x + width(vs, px * 0.75) / 2, y + 4, px * 0.75, '#ffffff'); x += width(vs, px * 0.75) + gap;
    text(B1, x, y, px, col(b), { align: 'left' }); x += width(B1, px) + gap;
    BB.drawIcon(g, b.def.id, x + ic / 2, y, ic * k2);
  }
  function arena() {
    g.fillStyle = INK; g.fillRect(AX - 7, AY - 7, A + 14, A + 14);
    g.drawImage(document.getElementById('arena'), AX, AY, A, A);
    const fsC = document.querySelector('.kami-fs'); if (fsC) g.drawImage(fsC, AX, AY, A, A);
  }
  // under the arena: HP bar + the ball's live stat line, left ball left, right ball right
  function stats() {
    const s0 = sim(), mains = s0.balls.filter((b) => b.main);
    mains.forEach((b, i) => {
      const left = i === 0, bw = 430, x0 = left ? AX : AX + A - bw, y0 = AY + A + 28;
      const k = Math.max(0, b.hp / b.maxHp);
      g.fillStyle = INK; g.fillRect(x0 - 4, y0 - 4, bw + 8, 50);
      g.fillStyle = '#fff'; g.fillRect(x0, y0, bw, 42);
      g.fillStyle = b.alive ? col(b) : '#aaa'; g.fillRect(left ? x0 : x0 + bw * (1 - k), y0, bw * k, 42);
      text(b.alive ? String(Math.ceil(b.hp)) : 'K.O.', x0 + bw / 2, y0 + 22, 34, '#ffffff');
      const line = (s0.stats(b)[0] || '').toUpperCase();
      if (line) text(line, left ? x0 : x0 + bw, y0 + 88, 44, col(b), { align: left ? 'left' : 'right', max: bw + 40 });
    });
  }
  // winner card: the panel and each line fade in one after another (no pops)
  function winnerCard(t) {
    const fade = (t0, d = 0.45) => ease((t - t0) / d);
    const s0 = sim(), w = s0.over ? s0.over.winner : -1, win = s0.balls.find((b) => b.main && b.team === w);
    const cy = AY + A / 2;
    // draw each element fully opaque on a scratch layer, then fade the layer (keeps outlines clean)
    const L = window.__layer || (window.__layer = Object.assign(document.createElement('canvas'), { width: W, height: H }));
    const at = (a, fn) => {
      if (a <= 0) return;
      if (a >= 1) { fn(); return; }
      const main = g; L.getContext('2d').clearRect(0, 0, W, H); g = L.getContext('2d'); fn(); g = main;
      g.save(); g.globalAlpha = a; g.drawImage(L, 0, 0); g.restore();
    };
    at(fade(0, 0.5) * 0.85, () => { g.fillStyle = '#fbf3e6'; g.fillRect(AX, AY, A, A); });
    at(fade(0.15), () => text('WINNER', W / 2, cy - 330, 120, '#ffd23f'));
    at(fade(0.35), () => { if (win) BB.drawIcon(g, win.def.id, W / 2, cy - 90, 260); });
    at(fade(0.55), () => text(spec.winnerName.toUpperCase(), W / 2, cy + 140, 110, win ? col(win) : '#fff'));
    at(fade(1.0), () => text('DID YOU CALL IT?', W / 2, cy + 270, 62, '#ffffff'));
    at(fade(1.45), () => text('PLAY FREE: BALLVSBALL.VERCEL.APP', W / 2, cy + 370, 46, '#9be7ff'));
  }
  function stamp(label, t, dur) {
    if (t < 0 || t > dur) return;
    const k = ease(t / 0.15); g.save(); g.globalAlpha = t > dur - 0.2 ? (dur - t) / 0.2 : 1;
    text(label, W / 2, AY + A / 2, 180, '#ffffff', { scale: 2 - k }); g.restore();
  }
  window.__compose = (phase, t) => {
    bg(); header(phase === 'hook' ? t : 1); arena(); stats();
    if (phase === 'fight') stamp('FIGHT!', t, 0.7);
    if (phase === 'outro') winnerCard(t);
    return C.toDataURL('image/jpeg', 0.92);
  };
}, { W, H, spec });

let frame = 0;
async function shoot(phase, t, step) {
  const data = await page.evaluate(([phase, t, step, vt, fps]) => {
    window.__vt = vt;
    if (step) BBCapture.advance(1, fps); else if (BB.app.renderer.px !== 1000) BB.app.renderer.resize(1000);
    BB.app.draw(); BBCapture.hideBanner();
    return window.__compose(phase, t);
  }, [phase, t, step, frame / FPS, FPS]);
  fs.writeFileSync(path.join(tmp, String(frame).padStart(5, '0') + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
  frame++;
}
await page.evaluate(() => BB.app.renderer.resize(1000));

for (let f = 0; f < Math.round(HOOK * FPS); f++) await shoot('hook', f / FPS, false);
await page.evaluate(() => BB.audio.play('start'));
let fightFrames = 0, overAt = -1;
while (fightFrames < MAX_FIGHT * FPS) {
  await shoot('fight', fightFrames / FPS, true);
  fightFrames++;
  const over = await page.evaluate(() => !!(BB.app.sim && BB.app.sim.over));
  if (over && overAt < 0) overAt = fightFrames;
  if (overAt >= 0 && fightFrames - overAt > 0.45 * FPS) break; // a beat on the K.O., then straight to the winner
}
await page.evaluate(() => BB.audio.play('win'));
const outroAt = frame / FPS;
for (let f = 0; f < Math.round(OUTRO * FPS); f++) await shoot('outro', f / FPS, true);
const total = frame / FPS;

// Render the captured game audio to WAV (16-bit mono).
const wavB64 = await page.evaluate(async (len) => {
  const buf = await window.__ac.startRendering();
  const ch = buf.getChannelData(0), n = Math.min(ch.length, Math.ceil(len * buf.sampleRate));
  const out = new DataView(new ArrayBuffer(44 + n * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * 2, true);
  out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, ch[i])) * 32767, true);
  const bytes = new Uint8Array(out.buffer); let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}, total);
const sfx = path.join(tmp, 'sfx.wav');
fs.writeFileSync(sfx, Buffer.from(wavB64, 'base64'));
await browser.close(); server.close();

// Narrator (optional), spoken by Piper, an open-source offline TTS. The workflow installs it and sets
// PIPER_MODEL; without it the video simply has no voice-over.
//   intro:  "<A> versus <B>. Who wins?"   (two sentences, so Piper pauses naturally after the names)
//   winner: "<W> wins!"                   (as the winner's name fades in)
function speak(line, name) {
  const raw = path.join(tmp, name + '_raw.wav'), out = path.join(tmp, name + '.wav');
  execFileSync(process.env.PIPER_BIN || 'piper', ['--model', process.env.PIPER_MODEL, '--output_file', raw,
    '--length_scale', process.env.PIPER_SPEED || '1.08', '--sentence_silence', '0.28'], { input: line, stdio: ['pipe', 'ignore', 'inherit'] });
  // a touch deeper, keeping the formants so it stays clear (rubberband); fall back to a plain resample
  const PITCH = +(process.env.PIPER_PITCH || 0.95);
  const clean = `highpass=f=70,equalizer=f=250:t=q:w=1.2:g=-2,equalizer=f=3200:t=q:w=1:g=3,deesser=i=0.4`;
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', `aresample=48000,rubberband=pitch=${PITCH}:formant=preserved:pitchq=quality,${clean}`, out]);
  } catch {
    const sr = parseInt(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=sample_rate', '-of', 'csv=p=0', raw]).toString(), 10);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', `asetrate=${Math.round(sr * PITCH)},aresample=48000,atempo=${(1 / PITCH).toFixed(4)},${clean}`, out]);
  }
  const dur = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', out]).toString());
  console.error(`narrator: "${line}" (${dur.toFixed(2)}s)`);
  return { file: out, dur };
}
let narr = null, narrDur = 0, win = null;
const WIN_AT = outroAt + 0.5; // when the winner's name appears on the card
if (process.env.PIPER_MODEL) {
  try { ({ file: narr, dur: narrDur } = speak(`${spec.names[0]} versus ${spec.names[1]}. Who wins?`, 'narr')); }
  catch (e) { console.error('narrator failed, continuing without voice-over:', e.message); narr = null; }
  try { win = speak(`${spec.winnerName} wins!`, 'win'); } catch (e) { console.error('winner line failed:', e.message); }
}

// Music bed: alternate the owner's two tracks, ducked under the narrator, faded out at the end.
const tracks = ['music/arcade-groove.mp3', 'music/arcade-groove-2.mp3'].map((p) => path.join(ROOT, p)).filter((p) => fs.existsSync(p));
const music = tracks[spec.seed % tracks.length];
const args = ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(tmp, '%05d.jpg'), '-i', sfx];
const mix = ['[s]'], parts = ['[1:a]volume=1.5,aresample=48000[s]'];
let idx = 2;
if (music) {
  args.push('-stream_loop', '-1', '-i', music);
  const duckEnd = narr ? (narrDur + 0.5).toFixed(2) : '0';
  parts.push(`[${idx}:a]aresample=48000,volume='if(lt(t,${duckEnd})+between(t,${(WIN_AT - 0.2).toFixed(2)},${(WIN_AT + (win ? win.dur : 0) + 0.3).toFixed(2)}),0.10,0.30)':eval=frame,afade=t=out:st=${(total - 1).toFixed(2)}:d=1[m]`);
  mix.push('[m]'); idx++;
}
if (narr) {
  args.push('-i', narr);
  parts.push(`[${idx}:a]aresample=48000,acompressor=threshold=0.2:ratio=3:attack=5:release=80,volume=2.2,adelay=200[n]`);
  mix.push('[n]'); idx++;
}
if (win) {
  args.push('-i', win.file);
  parts.push(`[${idx}:a]aresample=48000,acompressor=threshold=0.2:ratio=3:attack=5:release=80,volume=2.2,adelay=${Math.round(WIN_AT * 1000)}[w]`);
  mix.push('[w]'); idx++;
}
const fc = parts.join(';') + `;${mix.join('')}amix=inputs=${mix.length}:duration=first:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5:LRA=11[a]`;
fs.mkdirSync(path.dirname(outFile), { recursive: true });
execFileSync('ffmpeg', [...args, '-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-t', total.toFixed(3),
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outFile]);
if (!process.env.KEEP_FRAMES) fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({ out: outFile, seconds: +total.toFixed(2), fightSeconds: +(fightFrames / FPS).toFixed(2), koFrame: overAt }));

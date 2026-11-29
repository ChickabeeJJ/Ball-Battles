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
const OUTRO = 3.4;     // seconds after the K.O. (finisher + winner card)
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
await page.evaluate(([setup, st]) => { BBCapture.configure(setup, st); BB.audio.unlock(); }, [{ mode: spec.mode, map: spec.map, control: false, slots }, SETTINGS]);
await page.evaluate((seed) => { BBCapture.start(seed); BB.app.impact = null; BBCapture.hideBanner(); }, spec.seed);

// Compositor living in the page: draws the 9:16 frame around the game's own arena canvas.
await page.evaluate(({ W, H, spec, FPS, HOOK }) => {
  const C = document.createElement('canvas'); C.width = W; C.height = H;
  const g = C.getContext('2d');
  const A = 1000, AX = (W - A) / 2, AY = 560; // arena box (top ~180px and bottom ~300px are covered by app UI)
  const DY = 90;
  const sim = () => BB.app.sim;
  const font = (px, fam = 'Anton') => `${px}px "${fam}", Impact, sans-serif`;
  const teamCol = (t) => BB.TEAMS[t] ? BB.TEAMS[t].fill : '#fff';
  const ease = (k) => 1 - Math.pow(1 - Math.min(1, Math.max(0, k)), 3);
  function text(s, x, y, px, col, opts = {}) {
    g.save(); g.font = font(px, opts.fam); g.textAlign = opts.align || 'center'; g.textBaseline = 'middle';
    let fit = px; while (g.measureText(s).width > (opts.max || W - 80) && fit > 20) { fit -= 2; g.font = font(fit, opts.fam); }
    if (opts.scale && opts.scale !== 1) { g.translate(x, y); g.scale(opts.scale, opts.scale); x = 0; y = 0; }
    g.lineJoin = 'round'; g.lineWidth = Math.max(6, fit * 0.14); g.strokeStyle = '#0b0b10'; g.strokeText(s, x, y + fit * 0.06);
    g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.restore();
  }
  function bg(t) {
    const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#191428'); gr.addColorStop(1, '#0c0b14');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // slow diagonal stripes for motion
    g.save(); g.globalAlpha = 0.05; g.fillStyle = '#fff';
    const off = (t * 40) % 120;
    for (let x = -H; x < W + H; x += 120) { g.beginPath(); g.moveTo(x + off, 0); g.lineTo(x + off + 50, 0); g.lineTo(x + off + 50 - H, H); g.lineTo(x + off - H, H); g.fill(); }
    g.restore();
  }
  function header(t) {
    const k = ease(t / 0.35), s = 1 + (1 - k) * 0.6;
    text(spec.hook, W / 2, 130 + DY, 112, '#ffd23f', { scale: s });
    // names, coloured by their team
    const s0 = sim();
    const mains = s0.balls.filter((b) => b.main);
    const teams = [...new Set(mains.map((b) => b.team))];
    if (teams.length === 2) {
      const L = mains.filter((b) => b.team === teams[0]).map((b) => b.def.name.toUpperCase()).join(' + ');
      const R = mains.filter((b) => b.team === teams[1]).map((b) => b.def.name.toUpperCase()).join(' + ');
      const k2 = ease((t - 0.15) / 0.35);
      const small = mains.length > 2 ? 52 : 76, duel = mains.length === 2;
      const c0 = duel ? BB.itemColor(mains[0].def.id) : teamCol(teams[0]), c1 = duel ? BB.itemColor(mains[1].def.id) : teamCol(teams[1]);
      text(L, W / 2, 255 + DY - (1 - k2) * 40, small, c0, { max: W - 60 });
      text('VS', W / 2, 255 + DY + small * 0.95, small * 0.7, '#ffffff');
      text(R, W / 2, 255 + DY + small * 1.9 + (1 - k2) * 40, small, c1, { max: W - 60 });
    } else {
      mains.forEach((b, i) => text(b.def.name.toUpperCase(), W / 2 + (i % 2 ? 1 : -1) * W / 4, 250 + DY + Math.floor(i / 2) * 78, 64, BB.itemColor(b.def.id), { max: W / 2 - 40 }));
    }
  }
  function arena() {
    g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 40; g.fillStyle = '#0d0d12';
    g.fillRect(AX - 8, AY - 8, A + 16, A + 16); g.restore();
    g.drawImage(document.getElementById('arena'), AX, AY, A, A);
    const fsC = document.querySelector('.kami-fs'); if (fsC) g.drawImage(fsC, AX, AY, A, A);
  }
  function bars() {
    const mains = sim().balls.filter((b) => b.main);
    const cols = mains.length > 2 ? 2 : mains.length, bw = (W - 120 - (cols - 1) * 40) / cols, bh = 46;
    mains.forEach((b, i) => {
      const cx = 60 + (i % cols) * (bw + 40), cy = AY + A + 50 + Math.floor(i / cols) * 92;
      const k = Math.max(0, b.hp / b.maxHp);
      BB.drawIcon(g, b.def.id, cx + 30, cy + bh / 2, 64);
      const x0 = cx + 72, w0 = bw - 72;
      g.fillStyle = '#26232f'; g.fillRect(x0, cy, w0, bh);
      g.fillStyle = b.alive ? BB.itemColor(b.def.id) : '#555'; g.fillRect(x0, cy, w0 * k, bh);
      g.strokeStyle = '#0b0b10'; g.lineWidth = 5; g.strokeRect(x0, cy, w0, bh);
      text(b.alive ? String(Math.ceil(b.hp)) : 'K.O.', x0 + w0 / 2, cy + bh / 2 + 2, 36, '#fff');
    });
  }
  function winnerCard(t) {
    const k = ease(t / 0.3);
    g.save(); g.globalAlpha = 0.72 * k; g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.restore();
    text('WINNER', W / 2, 650 + DY, 120, '#ffd23f', { scale: 1 + (1 - k) * 0.8 });
    const s0 = sim(), w = s0.over ? s0.over.winner : -1;
    const winners = s0.balls.filter((b) => b.main && b.team === w);
    winners.forEach((b, i) => BB.drawIcon(g, b.def.id, W / 2 + (i - (winners.length - 1) / 2) * 260, 930 + DY, 240 * k));
    text(spec.winnerName.toUpperCase(), W / 2, 1190 + DY, 108, winners.length === 1 ? BB.itemColor(winners[0].def.id) : teamCol(w), { scale: 1 + (1 - k) * 0.5 });
    if (t > 0.8) text('DID YOU CALL IT?', W / 2, 1340 + DY, 64, '#ffffff');
    if (t > 1.3) text('PLAY FREE: BALLVSBALL.VERCEL.APP', W / 2, 1450 + DY, 50, '#9be7ff');
  }
  function stamp(label, t, dur = 0.7) {
    if (t < 0 || t > dur) return;
    const k = ease(t / 0.15); g.save(); g.globalAlpha = t > dur - 0.2 ? (dur - t) / 0.2 : 1;
    text(label, W / 2, AY + A / 2, 190, '#ffffff', { scale: 2 - k }); g.restore();
  }
  window.__compose = (phase, t) => {
    bg(t);
    header(phase === 'hook' ? t : 1);
    arena(); bars();
    if (phase === 'hook') stamp('READY?', t - 0.4, 1.0);
    if (phase === 'fight') stamp('FIGHT!', t, 0.7);
    if (phase === 'outro') winnerCard(t);
    return C.toDataURL('image/jpeg', 0.9);
  };
}, { W, H, spec, FPS, HOOK });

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
  if (overAt >= 0 && fightFrames - overAt > 1.2 * FPS) break; // let the K.O. / finisher play out a little
}
await page.evaluate(() => BB.audio.play('win'));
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

// Music bed: alternate the owner's two tracks by slot, start somewhere lively, duck under the SFX.
const tracks = ['music/arcade-groove.mp3', 'music/arcade-groove-2.mp3'].map((p) => path.join(ROOT, p)).filter((p) => fs.existsSync(p));
const music = tracks[spec.seed % tracks.length];
const args = ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(tmp, '%05d.jpg'), '-i', sfx];
let fc = '[1:a]volume=1.6,aresample=48000[s]';
if (music) {
  args.push('-stream_loop', '-1', '-i', music);
  fc = `[1:a]volume=1.6,aresample=48000[s];[2:a]volume=0.32,afade=t=out:st=${(total - 1).toFixed(2)}:d=1,aresample=48000[m];[s][m]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95,loudnorm=I=-14:TP=-1.5:LRA=11[a]`;
} else fc += ';[s]loudnorm=I=-14:TP=-1.5:LRA=11[a]';
fs.mkdirSync(path.dirname(outFile), { recursive: true });
execFileSync('ffmpeg', [...args, '-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-t', total.toFixed(3),
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outFile]);
if (!process.env.KEEP_FRAMES) fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({ out: outFile, seconds: +total.toFixed(2), fightSeconds: +(fightFrames / FPS).toFixed(2), koFrame: overAt }));

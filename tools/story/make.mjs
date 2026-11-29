// Renders one "In this town..." story (tools/story/FORMAT.md) into a 1080x1920 TikTok video:
// fast pitched-up narration (Piper), one-word captions, blocky 3D town, music bed.
//   node tools/story/make.mjs story.json out.mp4
// Env: PIPER_MODEL (voice; without it the video has no voice), STORY_MUSIC (music bed; default
// music/story-bed.mp3, falling back to a small original loop rendered in the page).
import { chromium } from 'playwright';
import { execFileSync, spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const [storyFile, outFile = 'story-out/story.mp4'] = process.argv.slice(2);
const story = JSON.parse(fs.readFileSync(storyFile, 'utf8'));
const FPS = 30, W = 1080, H = 1920, SR = 48000;
const tmp = path.join(path.dirname(path.resolve(outFile)), '_story');
fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
const durOf = (f) => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());

// ---------------------------------------------------------------- narration, one clip per beat
// Voice (see the voice spec in FORMAT.md): Piper en_US-john-medium, measured median F0 ~113 Hz, lifted
// 7% to ~119 Hz (spec: 115-125 Hz), casual ~155 wpm, dry, gentle compression, no reverb, no music.
// ElevenLabs text-to-speech (used when ELEVENLABS_API_KEY is set). Voice: STORY_ELEVEN_VOICE (a voice id).
async function eleven(text, out) {
  const voice = process.env.STORY_ELEVEN_VOICE || 'pNInz6obpgDQGcFmaJgB'; // "Adam" (premade)
  const body = { text, model_id: process.env.STORY_ELEVEN_MODEL || 'eleven_multilingual_v2',
    voice_settings: { stability: +(process.env.STORY_ELEVEN_STABILITY || 0.35), similarity_boost: 0.8, style: +(process.env.STORY_ELEVEN_STYLE || 0.45), use_speaker_boost: true, speed: +(process.env.STORY_ELEVEN_SPEED || 1.05) } };
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, { method: 'POST', headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) { fs.writeFileSync(out, Buffer.from(await res.arrayBuffer())); return; }
    const msg = (await res.text()).slice(0, 300);
    if (res.status !== 429 && res.status < 500) throw new Error(`elevenlabs: HTTP ${res.status} ${msg}`);
    await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
  }
  throw new Error('elevenlabs: gave up after retries');
}
const SPEED = process.env.STORY_SPEED || '0.97', PITCH = process.env.STORY_PITCH || '1.07';
const GAP = +(process.env.STORY_BEAT_GAP || 0.3), LEAD = 0.15;
// Narrator: ElevenLabs "Adam" when ELEVENLABS_API_KEY is set; if ElevenLabs fails (e.g. the monthly
// allowance runs out) the whole story is re-voiced with the free Kokoro "am_adam". Either way the voice
// gets a CapCut-style pitch-up (STORY_VOICE_PITCH, default 1.3 = what 1.3x speed would sound like)
// without changing the talking speed; formants move with it, so it sounds younger.
const VOICE_PITCH = process.env.STORY_VOICE_PITCH || '1.3';
let ENGINE = process.env.ELEVENLABS_API_KEY ? 'eleven' : process.env.KOKORO_MODEL ? 'kokoro' : process.env.PIPER_MODEL ? 'piper' : 'none';
async function sentenceClip(sen, raw) {
  if (ENGINE === 'eleven') { await eleven(sen, raw + '.mp3'); return raw + '.mp3'; }
  execFileSync('python3', [path.join(ROOT, 'tools/story/kokoro_tts.py'), process.env.STORY_KOKORO_VOICE || 'am_adam', process.env.STORY_KOKORO_SPEED || '1.05', raw + '.wav'],
    { input: sen.split(/\s+/).length <= 5 ? sen.replace(/\.+$/, '!') : sen, stdio: ['pipe', 'ignore', 'inherit'] });
  return raw + '.wav';
}
let beats = [], t = LEAD;
async function narrate() {
  beats = []; t = LEAD;
  for (const [i, b] of story.beats.entries()) {
    let file = null, dur;
    if (ENGINE === 'eleven' || ENGINE === 'kokoro') {
      // each sentence spoken separately, with a short break between (captions keep the real text)
      file = path.join(tmp, `b${i}.wav`);
      const sentences = b.say.match(/[^.!?]+[.!?]*/g).map((x) => x.trim()).filter(Boolean), parts = [];
      for (const [j, sen] of sentences.entries()) {
        const src = await sentenceClip(sen, path.join(tmp, `b${i}_${j}_raw`)), clean = path.join(tmp, `b${i}_${j}.wav`);
        // CapCut-style pitch-up: resample (formants move up too, like sped-up audio), then stretch back to the
        // original speed with atempo (clean on speech, unlike the raspier phase-vocoder pitch shift).
        // Each sentence gets a slightly different pitch and pace so the read never goes flat.
        const vary = 1 + 0.035 * Math.sin(i * 2.3 + j * 1.7), pf = +(process.env.STORY_VOICE_PITCH || (ENGINE === 'kokoro' ? 1.36 : 1.3)) * vary, pace = ENGINE === 'kokoro' ? 1 + 0.05 * Math.sin(i * 1.3 + j * 2.9) : 1;
        execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-af', `aresample=${SR},asetrate=${Math.round(SR * pf)},aresample=${SR},atempo=${(pace / pf).toFixed(4)},silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse`, '-ac', '1', clean]);
        parts.push(clean);
      }
      const SENT_GAP = +(process.env.STORY_SENTENCE_GAP || 0.32);
      const chain = parts.map((_, j) => j < parts.length - 1 ? `[${j}:a]apad=pad_dur=${SENT_GAP}[p${j}]` : `[${j}:a]anull[p${j}]`).join(';');
      execFileSync('ffmpeg', ['-v', 'error', '-y', ...parts.flatMap((f) => ['-i', f]), '-filter_complex',
        `${chain};${parts.map((_, j) => `[p${j}]`).join('')}concat=n=${parts.length}:v=0:a=1,highpass=f=70,acompressor=threshold=0.2:ratio=2.5:attack=8:release=120[o]`, '-map', '[o]', file]);
      dur = durOf(file);
    } else if (ENGINE === 'piper') {
      const raw = path.join(tmp, `b${i}_raw.wav`); file = path.join(tmp, `b${i}.wav`);
      execFileSync(process.env.PIPER_BIN || 'piper', ['--model', process.env.STORY_VOICE || process.env.PIPER_MODEL, '--output_file', raw, '--length_scale', SPEED, '--sentence_silence', '0.2'], { input: b.say, stdio: ['pipe', 'ignore', 'inherit'] });
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', `aresample=${SR},silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,highpass=f=70`, file]);
      dur = durOf(file);
    } else dur = Math.max(0.6, b.say.split(/\s+/).length * 0.27);
    const hold = b.hold || 0; // optional extra beat of silence for a punchline
    beats.push({ start: t, speechEnd: t + dur, end: t + dur + GAP + hold, file, say: b.say });
    t += dur + GAP + hold;
  }
}
try { await narrate(); }
catch (e) {
  if (ENGINE !== 'eleven' || !process.env.KOKORO_MODEL) throw e;
  console.error(`::warning::ElevenLabs failed (${e.message.slice(0, 160)}); using the free Kokoro Adam voice instead`);
  ENGINE = 'kokoro'; await narrate();
}
console.error(`narrator engine: ${ENGINE}`);
const TOTAL = t + 0.9;
// sound effects: an explosion on every "bang" beat (synthesised: crack + rumble + sub boom)
const sfx = [];
story.beats.forEach((b, i) => {
  if (b.fx !== 'bang') return;
  const f = path.join(tmp, `boom${i}.wav`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'anoisesrc=color=white:d=0.25:a=1:seed=7', '-f', 'lavfi', '-i', 'anoisesrc=color=brown:d=2.2:a=1:seed=3', '-f', 'lavfi', '-i', 'sine=f=46:d=1.6',
    '-filter_complex', '[0:a]highpass=f=900,afade=t=out:st=0:d=0.25,volume=0.9[c];[1:a]lowpass=f=700,afade=t=out:st=0.05:d=2.1,volume=2.6[r];[2:a]afade=t=out:st=0:d=1.6,volume=1.3[s];[c][r][s]amix=inputs=3:normalize=0,alimiter=limit=0.95,aresample=' + SR,
    '-ac', '1', f]);
  sfx.push({ file: f, at: beats[i].start + 0.02 });
});
beats[beats.length - 1].end = TOTAL;
// word timing inside each clip, weighted by word length (+ a little for punctuation pauses)
for (const b of beats) {
  const words = b.say.split(/\s+/).filter(Boolean);
  const wt = words.map((w) => w.replace(/[^\w']/g, '').length + 2 + (/[.,!?…]$/.test(w) ? 3 : 0));
  const sum = wt.reduce((a, x) => a + x, 0); let acc = 0;
  b.words = words.map((w, i) => { const x = { t: b.start + (acc / sum) * (b.speechEnd - b.start), w: w.replace(/[",]/g, '') }; acc += wt[i]; return x; });
}
console.error(`story ${story.id}: ${beats.length} beats, ${TOTAL.toFixed(1)}s`);

// ---------------------------------------------------------------- frames
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', (e) => console.error('pageerror', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/tools/story/scene.html`);
await page.evaluate(() => document.fonts.load('118px "Lilita One"'));
await page.evaluate(([s, tl]) => window.setup(s, tl), [story, { beats }]);
const N = Math.ceil(TOTAL * FPS);
for (let f = 0; f < N; f++) {
  const data = await page.evaluate((tt) => { window.draw(tt); return window.frame(); }, f / FPS);
  fs.writeFileSync(path.join(tmp, String(f).padStart(5, '0') + '.jpg'), Buffer.from(data.split(',')[1], 'base64'));
}

// ---------------------------------------------------------------- music bed
// Music bed: music/story-bed.mp3 (the owner's track), ducked under the voice. STORY_MUSIC=<file> swaps
// it, STORY_MUSIC=none turns it off, STORY_MUSIC=loop uses a small original loop.
const BED = process.env.STORY_MUSIC || path.join(ROOT, 'music/story-bed.mp3');
let music = BED !== 'loop' && BED !== 'none' && fs.existsSync(BED) ? BED : null;
if (!music && BED === 'loop') {
  // small original loop: soft plucked chords + bass + light hats, 100 bpm
  const b64 = await page.evaluate(async ({ secs, SR, seed }) => {
    const ac = new OfflineAudioContext(1, Math.ceil(secs * SR), SR), out = ac.createGain(); out.gain.value = 0.5; out.connect(ac.destination);
    const bpm = 100, beat = 60 / bpm, f = (m) => 440 * Math.pow(2, (m - 69) / 12);
    const progs = [[[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], [[57, 60, 64], [53, 57, 60], [60, 64, 67], [55, 59, 62]], [[62, 65, 69], [55, 59, 62], [60, 64, 67], [57, 60, 64]]];
    let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const prog = progs[h % progs.length];
    const note = (m, t0, d, type, vol) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f(m); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol, t0 + 0.01); g.gain.exponentialRampToValueAtTime(0.0008, t0 + d); o.connect(g).connect(out); o.start(t0); o.stop(t0 + d + 0.05); };
    const noise = ac.createBuffer(1, SR * 0.05, SR); const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = (Math.random() * 2 - 1) * (1 - i / nd.length);
    for (let bar = 0; bar * 4 * beat < secs; bar++) {
      const ch = prog[bar % 4], t0 = bar * 4 * beat;
      note(ch[0] - 24, t0, beat * 3.5, 'sine', 0.35); note(ch[0] - 24, t0 + beat * 2.5, beat * 1.4, 'sine', 0.25);
      for (let s = 0; s < 8; s++) note(ch[[0, 1, 2, 1, 0, 2, 1, 2][s]] + 12, t0 + s * beat / 2, beat * 0.9, 'triangle', s % 2 ? 0.07 : 0.1);
      for (let s = 0; s < 8; s++) { const src = ac.createBufferSource(), hp = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 7000; g.gain.value = s % 2 ? 0.05 : 0.1; src.connect(hp).connect(g).connect(out); src.start(t0 + s * beat / 2); }
      for (const k of [0, 2]) { const o = ac.createOscillator(), g = ac.createGain(), t1 = t0 + k * beat; o.frequency.setValueAtTime(120, t1); o.frequency.exponentialRampToValueAtTime(45, t1 + 0.15); g.gain.setValueAtTime(0.5, t1); g.gain.exponentialRampToValueAtTime(0.001, t1 + 0.2); o.connect(g).connect(out); o.start(t1); o.stop(t1 + 0.25); }
    }
    const buf = await ac.startRendering(), d = buf.getChannelData(0), n = d.length;
    const dv = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
    const bytes = new Uint8Array(dv.buffer); let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s);
  }, { secs: TOTAL + 1, SR, seed: story.id || 'x' });
  music = path.join(tmp, 'music.wav'); fs.writeFileSync(music, Buffer.from(b64, 'base64'));
}
await browser.close(); server.close();

// ---------------------------------------------------------------- mix + encode
// audio-only mix (inputs: [music], voice clips), then a measured fixed gain, then mux with the frames
const ain = [], parts = [], voice = [];
let idx = 0, mIdx = -1;
if (music) { ain.push('-stream_loop', '-1', '-i', music); mIdx = idx++; parts.push(`[${mIdx}:a]aresample=${SR},volume=${process.env.STORY_MUSIC_VOL || 0.35},afade=t=in:d=1.2,afade=t=out:st=${(TOTAL - 1).toFixed(2)}:d=1[m]`); }
for (const x of sfx) { ain.push('-i', x.file); parts.push(`[${idx}:a]aresample=${SR},volume=${process.env.STORY_SFX_VOL || 0.9},adelay=${Math.round(x.at * 1000)}[v${idx}]`); voice.push(`[v${idx}]`); idx++; }
for (const b of beats) if (b.file) { ain.push('-i', b.file); parts.push(`[${idx}:a]aresample=${SR},adelay=${Math.round(b.start * 1000)}[v${idx}]`); voice.push(`[v${idx}]`); idx++; }
let fc;
if (!voice.length && !music) { ain.push('-f', 'lavfi', '-i', `anullsrc=r=${SR}:cl=mono`); fc = '[0:a]anull[a]'; }
else if (!voice.length) fc = parts.join(';') + ';[m]anull[a]';
else if (!music) fc = parts.join(';') + `;${voice.join('')}amix=inputs=${voice.length}:normalize=0,apad[a]`;
else fc = parts.join(';') + `;${voice.join('')}amix=inputs=${voice.length}:normalize=0,apad,asplit[vo][sc];[m][sc]sidechaincompress=threshold=0.02:ratio=10:attack=10:release=350[md];[vo][md]amix=inputs=2:duration=longest:normalize=0[a]`;
const mixWav = path.join(tmp, 'mix.wav');
execFileSync('ffmpeg', ['-v', 'error', '-y', ...ain, '-filter_complex', fc, '-map', '[a]', '-t', TOTAL.toFixed(3), '-ac', '1', '-ar', String(SR), mixWav]);
// measure once, then one fixed gain to about -14 LUFS (no dynamic levelling, so no pumping at the start)
const meas = spawnSync('ffmpeg', ['-hide_banner', '-i', mixWav, '-af', 'loudnorm=I=-14:TP=-1.5:print_format=json', '-f', 'null', '-']).stderr.toString();
let gain = 0; try { gain = -14 - parseFloat(JSON.parse(meas.slice(meas.lastIndexOf('{'))).input_i); if (!isFinite(gain)) gain = 0; } catch {}
fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(tmp, '%05d.jpg'), '-i', mixWav, '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:level=false`,
  '-map', '0:v', '-map', '1:a', '-t', TOTAL.toFixed(3), '-vf', `eq=saturation=${process.env.STORY_SATURATION || 1.4}:contrast=1.05`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-ac', '1', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outFile]);
if (!process.env.KEEP_FRAMES) fs.rmSync(tmp, { recursive: true, force: true });
console.log(JSON.stringify({ out: outFile, seconds: +TOTAL.toFixed(2), beats: beats.length }));

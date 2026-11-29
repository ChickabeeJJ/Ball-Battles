// Ball video narrator, spoken by Piper (open-source offline TTS, voice en_US-ryan-high).
//   intro:  "<A> versus <B>. Who wins?"  natural pitch (clear), warmed with a low shelf so it sounds
//           deeper without the rasp a pitch-shift adds
//   winner: "<W>... wins!"               announcer style: slower, weighty, clear (no echo), soft low hit
// Both take an output path without extension and return { file, dur }.
//   node tools/shorts/narrator.mjs "Fibonacci" "Axe" outdir   (renders a sample of both lines)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const CLEAN = 'highpass=f=70,equalizer=f=250:t=q:w=1.2:g=-2,equalizer=f=3200:t=q:w=1:g=3,deesser=i=0.4';
const durOf = (f) => parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString());
function piper(line, raw, speed, gap) {
  execFileSync(process.env.PIPER_BIN || 'piper', ['--model', process.env.PIPER_MODEL, '--output_file', raw,
    '--length_scale', String(speed), '--sentence_silence', String(gap)], { input: line, stdio: ['pipe', 'ignore', 'inherit'] });
}
export function speak(line, base) {
  const raw = base + '_raw.wav', out = base + '.wav';
  piper(line, raw, process.env.PIPER_SPEED || '1.08', 0.28);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-af', `aresample=48000,bass=g=4:f=110:w=0.7,${CLEAN}`, out]);
  const dur = durOf(out);
  console.error(`narrator: "${line}" (${dur.toFixed(2)}s)`);
  return { file: out, dur };
}
export function announce(winner, base) {
  const raw = base + '_raw.wav', out = base + '.wav', line = `${winner}. Wins!`;
  piper(line, raw, 1.15, 0.3);
  const fx = `aresample=48000,bass=g=4:f=110:w=0.7,${CLEAN},acompressor=threshold=0.2:ratio=3:attack=5:release=100,volume=1.5,apad=pad_dur=0.6`;
  const boom = 'sine=f=50:d=1.0,volume=0.5,afade=t=out:st=0:d=1.0,aresample=48000';
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', raw, '-f', 'lavfi', '-i', boom, '-filter_complex',
    `[0:a]${fx}[v];[1:a]lowpass=f=120[b];[v][b]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95`, out]);
  const dur = durOf(out);
  console.error(`winner call: "${line}" (${dur.toFixed(2)}s)`);
  return { file: out, dur };
}

if (import.meta.url === `file://${process.argv[1]}`) { // sample: intro, a beat, then the winner call
  const [a = 'Fibonacci', b = 'Axe', dir = '.'] = process.argv.slice(2);
  fs.mkdirSync(dir, { recursive: true });
  const i = speak(`${a} versus ${b}. Who wins?`, path.join(dir, 'intro')), w = announce(b, path.join(dir, 'win'));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', i.file, '-i', w.file, '-filter_complex', '[0:a]apad=pad_dur=1.0[x];[x][1:a]concat=n=2:v=0:a=1,loudnorm=I=-14', '-b:a', '160k', path.join(dir, 'ball-narrator-sample.mp3')]);
}

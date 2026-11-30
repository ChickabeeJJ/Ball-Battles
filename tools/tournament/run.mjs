// Weekly tournament: render, then hand to Zernio for YouTube at AT (UTC). Progress in tournament-out/state.json
// (the workflow keeps it on the 'tournament-state' branch).   DRY_RUN=1 renders only.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zernio } from '../shorts/publish.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = 'tournament-out';
fs.mkdirSync(OUT, { recursive: true });
const stFile = path.join(OUT, 'state.json');
const st = fs.existsSync(stFile) ? JSON.parse(fs.readFileSync(stFile, 'utf8')) : { week: 0, scheduled: [] };
const week = String(st.week + 1), video = path.join(OUT, 'tournament.mp4');
execFileSync('node', [path.join(here, 'make.mjs'), video], { stdio: 'inherit', env: Object.assign({}, process.env, { WEEK: week, SEED_KEY: `tournament-${week}-${process.env.SLOT || ''}` }) });
const info = JSON.parse(fs.readFileSync(video.replace(/\.mp4$/, '.json'), 'utf8'));
const game = process.env.GAME_URL || 'https://ballvsball.vercel.app';
const title = `Ball Vs Ball Weekly Tournament #${week} | 16 Balls, 1 Champion 🏆`;
const description = [
  `16 balls. 15 fights. One champion. Who takes Weekly Tournament #${week}?`,
  'Make your pick in the comments before the final!', '',
  ...info.chapters, '',
  `Play Ball Vs Ball free in your browser: ${game}`, '',
  '#ballvsball #tournament #ballbattles #simulation #gaming',
].join('\n');
console.log(title); console.log(info.chapters.join('\n'));
if (process.env.DRY_RUN) process.exit(0);
const res = await zernio(video, { title, description, caption: description, tags: ['ballvsball', 'tournament', 'ballbattles', 'simulation', 'gaming', 'bracket'], key: `tournament-${week}-${process.env.SLOT || ''}`, at: process.env.AT || null }, ['youtube']);
console.log('zernio:youtube ok', JSON.stringify(res), process.env.AT ? 'scheduled for ' + process.env.AT + ' UTC' : '');
fs.writeFileSync(path.join(OUT, 'state-next.json'), JSON.stringify({ week: +week, scheduled: [...st.scheduled, process.env.SLOT || null].slice(-30), last: { week: +week, champion: info.champion, at: process.env.AT || new Date().toISOString(), post: res.id } }, null, 2));

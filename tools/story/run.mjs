// Daily TikTok run: take the next unposted story from the queue (the 'stories' branch, checked out
// into STORY_DIR), render it, post it to TikTok through Zernio, and record it as posted.
//   STORY_DIR=queue node tools/story/run.mjs        STORY=004-dance  (force one)   DRY_RUN=1
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zernio } from '../shorts/publish.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const DIR = process.env.STORY_DIR || 'queue', OUT = 'story-out';
fs.mkdirSync(OUT, { recursive: true });
const postedFile = path.join(DIR, 'posted.json');
const posted = fs.existsSync(postedFile) ? JSON.parse(fs.readFileSync(postedFile, 'utf8')) : [];
const files = fs.readdirSync(DIR).filter((f) => /^\d.*\.json$/.test(f)).sort();
const pickFile = process.env.STORY ? fs.readdirSync(DIR).find((f) => f.startsWith(process.env.STORY) && f.endsWith('.json')) : files.slice().reverse().find((f) => !posted.some((p) => p.id === f.replace(/\.json$/, ''))); // newest first: today's trend story; older ones are the backup
if (!pickFile) { console.log(`::warning::No unposted stories left in the queue (${files.length} total). Nothing posted today.`); process.exit(0); }
const story = JSON.parse(fs.readFileSync(path.join(DIR, pickFile), 'utf8'));
story.id = story.id || pickFile.replace(/\.json$/, '');
console.log(`story ${story.id}: ${story.beats.map((b) => b.say).join(' ')}`);

// Videos are rendered ahead of time (MODE=prerender, ~25 min before posting) into READY_DIR/<id>.mp4;
// at post time a ready video for the same story text is posted as-is, otherwise it renders now.
const MODE = process.env.MODE || 'post', READY = process.env.READY_DIR || 'ready';
const video = path.join(OUT, 'story.mp4');
const sig = createHash('sha1').update(fs.readFileSync(path.join(DIR, pickFile))).digest('hex').slice(0, 12);
const ready = path.join(READY, `${story.id}-${sig}.mp4`);
if (MODE === 'post' && fs.existsSync(ready)) { fs.copyFileSync(ready, video); console.log('using the pre-rendered video', ready); }
else execFileSync('node', [path.join(here, 'make.mjs'), path.join(DIR, pickFile), video], { stdio: 'inherit' });
if (MODE === 'prerender') {
  fs.mkdirSync(path.join(OUT, 'ready'), { recursive: true });
  fs.copyFileSync(video, path.join(OUT, 'ready', path.basename(ready)));
  console.log('pre-rendered', path.basename(ready)); process.exit(0);
}

const tags = story.hashtags || ['inthistown', 'storytime', 'animation', 'fyp'];
const caption = `${story.caption} ${tags.map((t) => '#' + t).join(' ')}`.slice(0, 2200);
const md = { caption, title: story.caption.slice(0, 90), description: caption, tags, key: 'story-' + story.id, ai: true, at: process.env.AT || null };
console.log('caption:', caption);
if (process.env.DRY_RUN) { console.log('dry run: not posting'); process.exit(0); }
const res = await zernio(video, md, ['tiktok']);
console.log('zernio:tiktok ok', JSON.stringify(res), process.env.AT ? 'scheduled for ' + process.env.AT + ' UTC' : '');
posted.push({ id: story.id, at: new Date().toISOString(), post: res.id, slot: process.env.DUE_SLOT || null });
fs.writeFileSync(path.join(OUT, 'posted.json'), JSON.stringify(posted, null, 1));

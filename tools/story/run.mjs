// Daily TikTok run: take the next unposted story from the queue (the 'stories' branch, checked out
// into STORY_DIR), render it, post it to TikTok through Zernio, and record it as posted.
//   STORY_DIR=queue node tools/story/run.mjs        STORY=004-dance  (force one)   DRY_RUN=1
import { execFileSync } from 'node:child_process';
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
const pickFile = process.env.STORY ? files.find((f) => f.startsWith(process.env.STORY)) : files.find((f) => !posted.some((p) => p.id === f.replace(/\.json$/, '')));
if (!pickFile) { console.log(`::warning::No unposted stories left in the queue (${files.length} total). Nothing posted today.`); process.exit(0); }
const story = JSON.parse(fs.readFileSync(path.join(DIR, pickFile), 'utf8'));
story.id = story.id || pickFile.replace(/\.json$/, '');
console.log(`story ${story.id}: ${story.beats.map((b) => b.say).join(' ')}`);

const video = path.join(OUT, 'story.mp4');
execFileSync('node', [path.join(here, 'make.mjs'), path.join(DIR, pickFile), video], { stdio: 'inherit' });

const tags = story.hashtags || ['inthistown', 'storytime', 'animation', 'fyp'];
const caption = `${story.caption} ${tags.map((t) => '#' + t).join(' ')}`.slice(0, 2200);
const md = { caption, title: story.caption.slice(0, 90), description: caption, tags, key: 'story-' + story.id, ai: true };
console.log('caption:', caption);
if (process.env.DRY_RUN) { console.log('dry run: not posting'); process.exit(0); }
const res = await zernio(video, md, ['tiktok']);
console.log('zernio:tiktok ok', JSON.stringify(res));
posted.push({ id: story.id, at: new Date().toISOString(), post: res.id });
fs.writeFileSync(path.join(OUT, 'posted.json'), JSON.stringify(posted, null, 1));

// One scheduled run: pick today's matchup for this slot, record it, publish it.
//   node tools/shorts/run.mjs            (slot from the current UTC date + hour)
//   SLOT=2026-12-01#14 node tools/shorts/run.mjs   (re-make a specific slot)
//   DRY_RUN=1 ...                        (render only, print what would be posted)
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { publish } from './publish.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const { pick } = createRequire(import.meta.url)('./pick.cjs');
const now = new Date();
const slot = process.env.SLOT || `${now.toISOString().slice(0, 10)}#${now.getUTCHours()}`;
const OUT = 'shorts-out';
fs.mkdirSync(OUT, { recursive: true });

const spec = pick(slot);
fs.writeFileSync(path.join(OUT, 'spec.json'), JSON.stringify(spec, null, 2));
console.log(`slot ${slot}: ${spec.title} | ${spec.mode} on ${spec.mapName} | seed ${spec.seed} | ${spec.winnerName} wins`);

const video = path.join(OUT, 'short.mp4');
execFileSync('node', [path.join(here, 'record.mjs'), path.join(OUT, 'spec.json'), video], { stdio: 'inherit' });

const result = await publish(spec, video);
fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify(Object.assign({ slot, spec }, result), null, 2));
if (result.errors && result.errors.length) process.exit(1);

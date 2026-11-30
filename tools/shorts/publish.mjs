// Publishes a Short to YouTube and TikTok. Each platform goes out one of two ways, picked from the
// secrets that exist (see docs/SHORTS.md):
//   direct      your own Google / TikTok developer app (free; posts stay PRIVATE until the app passes
//               the platform's API audit)
//   zernio      Zernio (zernio.com), free for up to 2 connected accounts
//   uploadpost  Upload-Post (upload-post.com), an already-audited service: public from day one
// node tools/shorts/publish.mjs spec.json video.mp4
import fs from 'node:fs';

const env = process.env;
const DRY = !!env.DRY_RUN;

// Title templates: a different one every video (run.mjs picks the index and avoids recent ones).
// Never gives away the winner.
export const TITLES = [
  (A, B) => `${A} and ${B} walk in. Only one walks out 🏆`,
  (A, B) => `Can ${A} beat ${B}? 👀`,
  (A, B) => `${A} or ${B}? Place your bets ⚔️`,
  (A, B) => `${A} vs ${B}... this one got close 😳`,
  (A, B) => `Nobody expected this ${A} vs ${B} ending 😱`,
  (A, B) => `${B} thought it could beat ${A}...`,
  (A, B) => `Is ${A} stronger than ${B}? 🧐`,
  (A, B) => `${A} vs ${B}: call it before the end!`,
  (A, B) => `The ${A} vs ${B} matchup nobody asked for 💀`,
  (A, B) => `I made ${A} fight ${B} 🔥`,
  (A, B) => `${A} vs ${B} but only one survives`,
  (A, B) => `Ball battle: ${A} vs ${B} 🏆`,
  (A, B) => `${A} just met ${B}... uh oh`,
  (A, B) => `Who's taking this one, ${A} or ${B}?`,
  (A, B) => `${A} vs ${B} (wait for the ending)`,
  (A, B) => `${A} against ${B}? Easy... right? 😬`,
];
const DESC_HOOKS = ['Comment who you picked before the end!', 'Did you call it? Tell me in the comments.', 'Which ball should fight next? Comment below!', 'Pause now and make your pick.', 'Be honest, did you guess right?'];
export function metadata(spec) {
  const tags = ['shorts', 'ballbattles', 'ballvsball', 'satisfying', 'simulation', 'gaming', 'whowins'];
  const [A, B] = spec.names;
  const i = Number.isInteger(spec.titleIdx) ? spec.titleIdx : [...(spec.slotKey || '')].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TITLES.length;
  const title = `${TITLES[i % TITLES.length](A, B).slice(0, 88)} #shorts`;
  const game = env.GAME_URL || 'https://ballvsball.vercel.app';
  const description = [
    TITLES[i % TITLES.length](A, B),
    `${A} vs ${B} on the ${spec.mapName} map.`,
    DESC_HOOKS[(i + (spec.seed || 0)) % DESC_HOOKS.length],
    '',
    `Play Ball Vs Ball free in your browser: ${game}`,
    '',
    tags.map((t) => '#' + t).join(' '),
  ].join('\n');
  const caption = `${TITLES[i % TITLES.length](A, B)} Play free: ${game.replace(/^https?:\/\//, '')} ${tags.filter((t) => t !== 'shorts').map((t) => '#' + t).join(' ')} #fyp`.slice(0, 2200);
  return { title, description, caption, tags };
}

async function json(res, what) {
  const txt = await res.text();
  let body; try { body = JSON.parse(txt); } catch { body = txt; }
  if (!res.ok) throw new Error(`${what}: HTTP ${res.status} ${txt.slice(0, 500)}`);
  return body;
}

// ---------------------------------------------------------------- YouTube (Data API v3)
async function youtubeDirect(file, md) {
  const tok = await json(await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.YT_CLIENT_ID, client_secret: env.YT_CLIENT_SECRET, refresh_token: env.YT_REFRESH_TOKEN, grant_type: 'refresh_token' }),
  }), 'youtube token');
  const size = fs.statSync(file).size;
  const meta = {
    snippet: { title: md.title, description: md.description, tags: md.tags, categoryId: '20' },
    status: { privacyStatus: env.YT_PRIVACY || 'public', selfDeclaredMadeForKids: false, containsSyntheticMedia: false },
  };
  const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
    method: 'POST',
    headers: { authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json; charset=UTF-8', 'x-upload-content-type': 'video/mp4', 'x-upload-content-length': String(size) },
    body: JSON.stringify(meta),
  });
  if (!init.ok) throw new Error(`youtube init: HTTP ${init.status} ${(await init.text()).slice(0, 500)}`);
  const video = await json(await fetch(init.headers.get('location'), { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-length': String(size) }, body: fs.readFileSync(file) }), 'youtube upload');
  return { id: video.id, url: `https://youtube.com/shorts/${video.id}`, privacy: video.status && video.status.privacyStatus };
}

// ---------------------------------------------------------------- TikTok (Content Posting API, Direct Post)
async function tiktokDirect(file, md) {
  const T = 'https://open.tiktokapis.com/v2';
  const tok = await json(await fetch(`${T}/oauth/token/`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_key: env.TIKTOK_CLIENT_KEY, client_secret: env.TIKTOK_CLIENT_SECRET, grant_type: 'refresh_token', refresh_token: env.TIKTOK_REFRESH_TOKEN }),
  }), 'tiktok token');
  if (!tok.access_token) throw new Error('tiktok token: ' + JSON.stringify(tok));
  if (tok.refresh_token && tok.refresh_token !== env.TIKTOK_REFRESH_TOKEN) {
    // TikTok can rotate the refresh token. The workflow stores the new one when it has a PAT for that.
    fs.writeFileSync('shorts-out/tiktok_refresh_token.txt', tok.refresh_token);
  }
  const auth = { authorization: `Bearer ${tok.access_token}`, 'content-type': 'application/json; charset=UTF-8' };
  const info = await json(await fetch(`${T}/post/publish/creator_info/query/`, { method: 'POST', headers: auth }), 'tiktok creator_info');
  const opts = (info.data && info.data.privacy_level_options) || [];
  const want = env.TIKTOK_PRIVACY || 'PUBLIC_TO_EVERYONE';
  const privacy = opts.includes(want) ? want : (opts.includes('SELF_ONLY') ? 'SELF_ONLY' : opts[0]);
  const size = fs.statSync(file).size;
  if (size > 64 * 1024 * 1024) throw new Error('video over 64 MB: chunked upload not implemented');
  const init = await json(await fetch(`${T}/post/publish/video/init/`, {
    method: 'POST', headers: auth,
    body: JSON.stringify({
      post_info: { title: md.caption, privacy_level: privacy, disable_comment: false, disable_duet: false, disable_stitch: false, video_cover_timestamp_ms: 2500 },
      source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: size, total_chunk_count: 1 },
    }),
  }), 'tiktok init');
  const { publish_id, upload_url } = init.data;
  const put = await fetch(upload_url, { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-length': String(size), 'content-range': `bytes 0-${size - 1}/${size}` }, body: fs.readFileSync(file) });
  if (!put.ok) throw new Error(`tiktok upload: HTTP ${put.status} ${(await put.text()).slice(0, 300)}`);
  let status = 'PROCESSING_UPLOAD';
  for (let i = 0; i < 40 && !/COMPLETE|FAILED/.test(status); i++) {
    await new Promise((r) => setTimeout(r, 6000));
    const st = await json(await fetch(`${T}/post/publish/status/fetch/`, { method: 'POST', headers: auth, body: JSON.stringify({ publish_id }) }), 'tiktok status');
    status = st.data.status;
    if (status === 'FAILED') throw new Error('tiktok publish failed: ' + st.data.fail_reason);
  }
  return { publish_id, status, privacy };
}

// ---------------------------------------------------------------- Upload-Post (audited third party)
async function uploadPost(file, md, platforms) {
  const fd = new FormData();
  fd.append('user', env.UPLOADPOST_USER);
  for (const p of platforms) fd.append('platform[]', p);
  fd.append('title', md.title);
  fd.append('description', md.description);
  fd.append('tiktok_title', md.caption); // TikTok uses the caption; YouTube uses title + description
  fd.append('privacyStatus', env.YT_PRIVACY || 'public');
  fd.append('categoryId', '20');
  fd.append('tags', md.tags.join(','));
  fd.append('selfDeclaredMadeForKids', 'false');
  fd.append('video', new Blob([fs.readFileSync(file)], { type: 'video/mp4' }), 'short.mp4');
  return json(await fetch('https://api.upload-post.com/api/upload', {
    method: 'POST', headers: { authorization: `Apikey ${env.UPLOADPOST_API_KEY}`, 'idempotency-key': md.key }, body: fd,
  }), 'upload-post');
}

// ---------------------------------------------------------------- Zernio (zernio.com; free for 2 accounts)
export async function zernio(file, md, platforms) {
  const Z = 'https://zernio.com/api/v1', auth = { authorization: `Bearer ${env.ZERNIO_API_KEY}` };
  const jsonH = Object.assign({ 'content-type': 'application/json' }, auth);
  const acc = await json(await fetch(`${Z}/accounts`, { headers: auth }), 'zernio accounts');
  const list = Array.isArray(acc) ? acc : (acc.accounts || acc.data || []);
  const idOf = (p) => env[`ZERNIO_${p.toUpperCase()}_ACCOUNT_ID`] || ((list.find((a) => a.platform === p) || {})._id || (list.find((a) => a.platform === p) || {}).id);
  const targets = platforms.map((p) => ({ platform: p, accountId: idOf(p) }));
  const missing = targets.filter((t) => !t.accountId).map((t) => t.platform);
  if (missing.length) throw new Error(`zernio: no connected ${missing.join(' + ')} account (connect it in the Zernio dashboard)`);
  const pre = await json(await fetch(`${Z}/media/presign`, { method: 'POST', headers: jsonH, body: JSON.stringify({ filename: `ballbattles-${Date.now()}.mp4`, contentType: 'video/mp4' }) }), 'zernio presign');
  const put = await fetch(pre.uploadUrl, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: fs.readFileSync(file) });
  if (!put.ok) throw new Error(`zernio media upload: HTTP ${put.status}`);
  // YouTube takes its title ONLY from platformSpecificData.title on the youtube target (the root
  // 'title' is ignored; without it YouTube uses the first line of the description).
  for (const t of targets) if (t.platform === 'youtube') t.platformSpecificData = Object.assign({}, t.platformSpecificData, { title: md.title.slice(0, 100), visibility: env.YT_PRIVACY || 'public' });
  const body = {
    content: platforms.includes('tiktok') ? md.caption : md.description,
    mediaItems: [{ type: 'video', url: pre.publicUrl, mimeType: 'video/mp4' }],
    platforms: targets,
    // post at an exact time when md.at is set (Zernio publishes it itself; a time already passed posts now)
    ...(md.at ? { scheduledFor: md.at, timezone: 'UTC' } : { publishNow: true }),
    title: md.title, tags: md.tags, visibility: env.YT_PRIVACY || 'public',
  };
  if (platforms.includes('tiktok')) body.tiktokSettings = {
    privacy_level: env.TIKTOK_PRIVACY || 'PUBLIC_TO_EVERYONE', allow_comment: true, allow_duet: true, allow_stitch: true,
    content_preview_confirmed: true, express_consent_given: true, media_type: 'video', video_made_with_ai: !!md.ai,
  };
  const res = await json(await fetch(`${Z}/posts`, { method: 'POST', headers: Object.assign({ 'idempotency-key': md.key }, jsonH), body: JSON.stringify(body) }), 'zernio post');
  const post = res.post || res;
  return { id: post._id || post.id, status: post.status, platforms: (post.platforms || []).map((p) => `${p.platform}:${p.status}`) };
}

export async function publish(spec, file, opts = {}) {
  const md = Object.assign(metadata(spec), { key: 'ballbattles-' + spec.slotKey + '-' + spec.ids.join('-'), at: opts.at || null });
  const route = {
    youtube: env.YT_REFRESH_TOKEN ? 'direct' : env.ZERNIO_API_KEY ? 'zernio' : env.UPLOADPOST_API_KEY ? 'uploadpost' : 'off',
    tiktok: env.TIKTOK_REFRESH_TOKEN ? 'direct' : env.ZERNIO_API_KEY ? 'zernio' : env.UPLOADPOST_API_KEY ? 'uploadpost' : 'off',
  };
  for (const p of ['youtube', 'tiktok']) { const v = env[`PUBLISH_${p.toUpperCase()}`]; if (v) route[p] = v; }
  console.log('routes', JSON.stringify(route), '\n', md.title, '\n', md.caption);
  if (DRY) return { dryRun: true, route, md };
  const results = {}, errors = [];
  const run = async (name, fn) => { try { results[name] = await fn(); console.log(name, 'ok', JSON.stringify(results[name])); } catch (e) { errors.push(name); results[name] = { error: e.message }; console.error(name, 'FAILED', e.message); } };
  if (route.youtube === 'direct') await run('youtube', () => youtubeDirect(file, md));
  if (route.tiktok === 'direct') await run('tiktok', () => tiktokDirect(file, md));
  const viaZ = ['youtube', 'tiktok'].filter((p) => route[p] === 'zernio');
  if (viaZ.length) await run('zernio:' + viaZ.join('+'), () => zernio(file, md, viaZ));
  const viaUP = ['youtube', 'tiktok'].filter((p) => route[p] === 'uploadpost');
  if (viaUP.length) await run('uploadpost:' + viaUP.join('+'), () => uploadPost(file, md, viaUP));
  return { route, results, errors, attempted: Object.keys(results).length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [specFile, file] = process.argv.slice(2);
  const r = await publish(JSON.parse(fs.readFileSync(specFile, 'utf8')), file);
  if (r.errors && r.errors.length) process.exit(1);
}

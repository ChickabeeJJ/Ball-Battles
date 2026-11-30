// One-off: give every still-scheduled YouTube Short in Zernio a proper title (platformSpecificData.title).
//   ZERNIO_API_KEY=... node tools/shorts/retitle.mjs
import { TITLES } from './publish.mjs';
const Z = 'https://zernio.com/api/v1', H = { Authorization: `Bearer ${process.env.ZERNIO_API_KEY}`, 'content-type': 'application/json' };
const res = await (await fetch(`${Z}/posts?status=scheduled&limit=100`, { headers: H })).json();
const posts = (res.posts || res.data || []).filter((p) => (p.platforms || []).some((t) => t.platform === 'youtube'));
console.log(`${posts.length} scheduled YouTube posts`);
const used = [];
for (const p of posts) {
  const m = String(p.content || '').match(/([A-Za-z0-9' .-]+?) vs ([A-Za-z0-9' .-]+?) on the /);
  if (!m) { console.log('skip (no matchup found):', p._id); continue; }
  const [A, B] = [m[1].trim(), m[2].trim()];
  const free = TITLES.map((_, i) => i).filter((i) => i !== 3 && !used.slice(-8).includes(i));
  const i = free[[...p._id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % free.length]; used.push(i);
  const title = `${TITLES[i](A, B)} #shorts`.slice(0, 100);
  const platforms = p.platforms.filter((t) => t.platform === 'youtube').map((t) => ({ platform: 'youtube', accountId: t.accountId?._id || t.accountId, platformSpecificData: Object.assign({}, t.platformSpecificData, { title }) }));
  const r = await fetch(`${Z}/posts/${p._id}`, { method: 'PUT', headers: H, body: JSON.stringify({ platforms }) });
  console.log(r.ok ? 'retitled' : `FAILED ${r.status} ${(await r.text()).slice(0, 200)}`, p._id, p.scheduledFor, '->', title);
}

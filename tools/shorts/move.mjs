// Move one scheduled Zernio post to a new time:  MOVE="<postId>=2026-12-01T05:07:00" (UTC)
const [id, at] = (process.env.MOVE || '').split('=');
const r = await fetch(`https://zernio.com/api/v1/posts/${id}`, { method: 'PUT', headers: { Authorization: `Bearer ${process.env.ZERNIO_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ scheduledFor: at, timezone: 'UTC' }) });
const body = await r.text();
console.log(r.ok ? `moved ${id} to ${at} UTC` : `FAILED ${r.status} ${body.slice(0, 300)}`);
try { const p = JSON.parse(body).post || JSON.parse(body); console.log('now scheduled for', p.scheduledFor, p.status); } catch {}
if (!r.ok) process.exit(1);

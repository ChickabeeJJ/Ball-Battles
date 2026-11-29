// Renders the Gary opening in ElevenLabs' stock male voices (needs ELEVENLABS_API_KEY).
import fs from 'node:fs';
const KEY = process.env.ELEVENLABS_API_KEY, H = { 'xi-api-key': KEY, 'content-type': 'application/json' };
const TEXT = 'In this town, everyone has a dog that follows them everywhere. Except me. I have a pigeon. His name is Gary. Gary does not follow me. I follow Gary.';
const all = (await (await fetch('https://api.elevenlabs.io/v1/voices', { headers: H })).json()).voices || [];
const male = all.filter((v) => (v.labels?.gender || '').toLowerCase() === 'male');
console.log('voices:', male.map((v) => `${v.name} [${Object.values(v.labels || {}).join(', ')}]`).join(' | '));
fs.mkdirSync('samples', { recursive: true });
for (const [i, v] of male.slice(0, 14).entries()) {
  const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${v.voice_id}?output_format=mp3_44100_128`, { method: 'POST', headers: H,
    body: JSON.stringify({ text: TEXT, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.35, similarity_boost: 0.8, style: 0.45, use_speaker_boost: true, speed: 1.05 } }) });
  if (!res.ok) { console.log('FAILED', v.name, res.status, (await res.text()).slice(0, 200)); continue; }
  const name = `eleven-${String(i + 1).padStart(2, '0')}-${v.name.split(' ')[0].replace(/\W/g, '')}-${v.voice_id}.mp3`;
  fs.writeFileSync('samples/' + name, Buffer.from(await res.arrayBuffer())); console.log('ok', name);
}

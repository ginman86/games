// Usage: node gen.mjs <out.png> <prompt> [reference.png ...]
import fs from 'node:fs';
const [out, prompt, ...refs] = process.argv.slice(2);
const model = process.env.MODEL || 'google/gemini-nano-banana-2.1';
const content = [{ type: 'text', text: prompt }, ...refs.map((f) => ({ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}` } }))];
const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ model, modalities: ['image', 'text'], ...(process.env.ASPECT ? { image_config: { aspect_ratio: process.env.ASPECT } } : {}), messages: [{ role: 'user', content }] }),
});
const json = await res.json();
const url = json.choices?.[0]?.message?.images?.[0]?.image_url?.url;
if (!url) { console.error(out, 'FAILED', res.status, JSON.stringify(json).slice(0, 600)); process.exit(1); }
fs.writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
console.log(out, 'ok', url.slice(0, 22), 'cost', json.usage?.cost ?? '?');

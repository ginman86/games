// Usage: node music.mjs <out-basename> <prompt>   (MODEL env picks the Lyria model)
import fs from 'node:fs';
const [out, prompt] = process.argv.slice(2);
const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ model: process.env.MODEL || 'google/lyria-3-clip-preview', modalities: ['text', 'audio'], stream: true, messages: [{ role: 'user', content: prompt }] }),
});
const text = await res.text();
fs.writeFileSync(out + '.sse.txt', text.replace(/"data":"[^"]{200,}"/g, '"data":"<audio>"'));
let audio = '', words = '', format = '', keys = new Set(), usage = null;
for (const line of text.split('\n')) {
  if (!line.startsWith('data: ') || line.includes('[DONE]')) continue;
  let j; try { j = JSON.parse(line.slice(6)); } catch { continue; }
  if (j.error) { console.error('ERROR', JSON.stringify(j.error).slice(0, 400)); }
  if (j.usage) usage = j.usage;
  const d = j.choices?.[0]?.delta ?? {};
  Object.keys(d).forEach((k) => keys.add(k));
  if (d.content) words += d.content;
  if (d.audio) { Object.keys(d.audio).forEach((k) => keys.add('audio.' + k)); if (d.audio.data) audio += d.audio.data; if (d.audio.format) format = d.audio.format; if (d.audio.transcript) words += d.audio.transcript; }
}
console.log('status', res.status, 'keys', [...keys].join(','), 'format', format, 'b64 chars', audio.length, 'cost', usage?.cost);
if (words) console.log('text:', words.slice(0, 300));
if (audio) fs.writeFileSync(out + '.bin', Buffer.from(audio, 'base64'));

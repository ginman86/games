// Usage: node say.mjs <out.mp3> <instruction>   Makes one short spoken clip.
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const [out, prompt] = process.argv.slice(2);
const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
  method: 'POST',
  headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: process.env.MODEL || 'openai/gpt-audio',
    modalities: ['text', 'audio'],
    audio: { voice: process.env.VOICE || 'coral', format: 'pcm16' },
    stream: true,
    messages: [
      { role: 'system', content: 'You are a recording tool for a phonics teacher. You make exactly the one sound asked for, once, clearly and warmly, and nothing else: no greeting, no explanation, no extra words.' },
      { role: 'user', content: prompt },
    ],
  }),
});
const text = await res.text();
let audio = '', transcript = '', cost = null, err = '';
for (const line of text.split('\n')) {
  if (!line.startsWith('data: ') || line.includes('[DONE]')) continue;
  let j; try { j = JSON.parse(line.slice(6)); } catch { continue; }
  if (j.error) err = JSON.stringify(j.error).slice(0, 300);
  if (j.usage?.cost != null) cost = j.usage.cost;
  const a = j.choices?.[0]?.delta?.audio;
  if (a?.data) audio += a.data;
  if (a?.transcript) transcript += a.transcript;
}
if (!audio) { console.error(out, 'FAILED', res.status, err || text.slice(0, 300)); process.exit(1); }
// Keep the raw recording (24 kHz mono 16-bit) as a WAV; trimming is a separate step.
fs.writeFileSync(out + '.pcm', Buffer.from(audio, 'base64'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', out + '.pcm', out]);
fs.unlinkSync(out + '.pcm');
console.log(out, 'ok', `"${transcript.trim()}"`, 'cost', cost);

// Records the lines in shared/lines.js that do not have a recording yet.
// Usage: node tools/gen-voice.mjs        To redo a line, delete its file first.
// Each take is checked against the words asked for, trimmed, set to a common
// loudness and saved as shared/voice/<line>.m4a. Needs a Mac (afconvert).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { LINES, clipName } from '../shared/lines.js';

const RATE = 24000;
const TRIES = 4;
const out = new URL('../shared/voice/', import.meta.url).pathname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'voice-'));
const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (s) => s.replace(/\d+/g, (n) => WORDS[n] ?? n);
const plain = (s) => inWords(s).toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
let spent = 0;

async function record(line) {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.MODEL || 'openai/gpt-audio',
      modalities: ['text', 'audio'],
      audio: { voice: process.env.VOICE || 'marin', format: 'pcm16' },
      stream: true,
      messages: [
        { role: 'system', content: 'You are the voice of a friendly felt monster game for children aged 4 to 10. Read out exactly the line you are given, once, warmly and playfully, clearly and not too fast, with real delight but no shouting. Say nothing else: no greeting, no comment, no extra words.' },
        { role: 'user', content: `Read out this line: ${inWords(line)}` },
      ],
    }),
  });
  let audio = '', said = '', problem = res.ok ? '' : `HTTP ${res.status}`;
  for (const row of (await res.text()).split('\n')) {
    if (!row.startsWith('data: ') || row.includes('[DONE]')) continue;
    let j;
    try { j = JSON.parse(row.slice(6)); } catch { continue; }
    if (j.error) problem = JSON.stringify(j.error).slice(0, 200);
    spent += j.usage?.cost ?? 0;
    const a = j.choices?.[0]?.delta?.audio;
    audio += a?.data ?? '';
    said += a?.transcript ?? '';
  }
  if (problem) throw new Error(problem);
  if (plain(said) !== plain(line)) throw new Error(`said "${said.trim()}"`);
  const raw = Buffer.from(audio, 'base64');
  return Float32Array.from({ length: raw.length >> 1 }, (_, i) => raw.readInt16LE(i * 2) / 32768);
}

// Cuts the silence off both ends and evens out the loudness.
function tidy(sound) {
  let from = 0, to = sound.length - 1;
  while (from < to && Math.abs(sound[from]) < 0.012) from++;
  while (to > from && Math.abs(sound[to]) < 0.012) to--;
  const part = sound.slice(Math.max(0, from - RATE * 0.03), Math.min(sound.length, to + RATE * 0.1));
  if (part.length < RATE * 0.25) throw new Error('silent');
  const loud = Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
  const peak = part.reduce((most, x) => Math.max(most, Math.abs(x)), 0);
  const gain = Math.min(0.12 / loud, 0.95 / peak);
  return part.map((x, i) => x * gain * Math.min(1, i / 120, (part.length - 1 - i) / 480));
}

function save(sound, name) {
  const wav = Buffer.alloc(44 + sound.length * 2);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + sound.length * 2, 4); wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write('data', 36); wav.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((x, i) => wav.writeInt16LE(Math.round(x * 32767), 44 + i * 2));
  const file = path.join(tmp, `${name}.wav`);
  fs.writeFileSync(file, wav);
  execFileSync('/usr/bin/afconvert', ['-f', 'm4af', '-d', 'aac', '-b', '48000', file, path.join(out, `${name}.m4a`)]);
}

fs.mkdirSync(out, { recursive: true });
const todo = [...new Set(Object.values(LINES).flat())].filter((line) => !fs.existsSync(path.join(out, `${clipName(line)}.m4a`)));
let failed = 0;
async function worker() {
  for (let line; (line = todo.shift()); ) {
    for (let i = 1; ; i++) {
      try {
        const sound = tidy(await record(line));
        save(sound, clipName(line));
        console.log('ok', (sound.length / RATE).toFixed(1) + 's', line);
        break;
      } catch (e) {
        console.log('again', line, '-', e.message);
        if (i === TRIES) { failed++; break; }
      }
    }
  }
}
await Promise.all([1, 2, 3, 4].map(worker));
fs.rmSync(tmp, { recursive: true });
console.log(`cost $${spent.toFixed(3)}, ${failed} failed`);
process.exit(failed ? 1 : 0);

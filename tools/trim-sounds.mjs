// Trims each raw clip to the sound itself, caps its length, and sets a common loudness.
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
const MAX_S = 1.1;
const only = process.argv.slice(2);
for (const f of fs.readdirSync('snd/raw').filter((x) => x.endsWith('.wav') && !x.includes('.tmp') && (!only.length || only.includes(x.slice(0, -4))))) {
  const name = f.slice(0, -4), tmp = 'snd/raw/' + name + '.tmp.wav', out = 'snd/' + name + '.wav';
  fs.rmSync(out, { force: true });
  const cut = 'silenceremove=start_periods=1:start_threshold=-52dB:start_silence=0.03,areverse,silenceremove=start_periods=1:start_threshold=-52dB:start_silence=0.05,areverse';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'snd/raw/' + f, '-af', cut, tmp]);
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', tmp]).toString()) || 0;
  const loud = Number(/max_volume: (-?[\d.]+) dB/.exec(spawnSync('ffmpeg', ['-hide_banner', '-i', 'snd/raw/' + f, '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString())?.[1] ?? -99);
  if (dur < 0.03 || loud < -30) { console.log(name, 'EMPTY'); fs.unlinkSync(tmp); continue; }
  const info = spawnSync('ffmpeg', ['-hide_banner', '-i', tmp, '-af', 'volumedetect', '-f', 'null', '-']).stderr.toString();
  const peak = Number(/max_volume: (-?[\d.]+) dB/.exec(info)?.[1] ?? 0);
  const len = Math.min(dur, MAX_S);
  const af = 'volume=' + (-3 - peak).toFixed(1) + 'dB,atrim=0:' + len.toFixed(2) + ',afade=t=out:st=' + Math.max(0, len - 0.06).toFixed(2) + ':d=0.06,apad=pad_dur=0.05';
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-af', af, '-ar', '24000', '-ac', '1', out]);
  fs.unlinkSync(tmp);
  console.log(name, dur.toFixed(2) + 's -> ' + len.toFixed(2) + 's', 'peak', peak);
}

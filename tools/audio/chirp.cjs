// Rebuild the short two-note bird call with node tools/audio/chirp.cjs.
const {execFileSync} = require('node:child_process');
const {join} = require('node:path');

const rate = 44100;
const pcm = Buffer.alloc(Math.floor(rate * .355) * 2);
for (const [start, duration, hz, bend, drop, gain] of [
  [.004, .124, 1140, 1050, 575, .5],
  [.139, .187, 1560, 1440, 1610, .43],
]) {
  let phase = 0;
  for (let i = 0; i < Math.floor(duration * rate); i++) {
    const t = i / rate, p = t / duration;
    const pitch = hz + bend * p - drop * p * p + 26 * Math.sin(95 * t);
    phase += 2 * Math.PI * pitch / rate;
    const envelope = Math.sin(Math.PI * p) ** 1.3 * (1 - .34 * p);
    const note = Math.sin(phase) + .108 * Math.sin(2 * phase + .67) + .041 * Math.sin(3 * phase);
    pcm.writeInt16LE(Math.round(note * gain * envelope * 32767), 2 * (Math.floor(rate * start) + i));
  }
}
execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', '-',
  '-c:a', 'aac', '-b:a', '96k', join(__dirname, '../../android/app/src/main/res/raw/chirp.m4a')], {input: pcm});

// Synthesizes Kensai's own UI sounds (short bell tones) into the runtime assets.
// Run: node scripts/generate-ui-sounds.mjs
// Output: apps/website/public/assets/Audio/Sounds/Kensai/*.wav (16-bit mono, 44.1 kHz)
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SAMPLE_RATE = 44100;
const OUTPUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "apps/website/public/assets/Audio/Sounds/Kensai");

/** A bell-like note: a fundamental with soft inharmonic partials and an exponential decay. */
function bell(frequency, durationSeconds, decayPerSecond, gain = 1) {
  const length = Math.round(durationSeconds * SAMPLE_RATE);
  const samples = new Float32Array(length);
  const partials = [
    { ratio: 1, amplitude: 1 },
    { ratio: 2.76, amplitude: 0.28 },
    { ratio: 5.4, amplitude: 0.08 },
  ];
  const attackSamples = Math.round(0.004 * SAMPLE_RATE);
  for (let index = 0; index < length; index += 1) {
    const time = index / SAMPLE_RATE;
    const attack = Math.min(1, index / attackSamples);
    let value = 0;
    for (const partial of partials) {
      value += partial.amplitude * Math.exp(-decayPerSecond * partial.ratio * 0.6 * time) * Math.sin(2 * Math.PI * frequency * partial.ratio * time);
    }
    samples[index] = gain * attack * value * Math.exp(-decayPerSecond * time);
  }
  return samples;
}

/** Mix notes, each starting at its offset (seconds). */
function mix(notes, totalSeconds) {
  const output = new Float32Array(Math.round(totalSeconds * SAMPLE_RATE));
  for (const { offset, samples } of notes) {
    const start = Math.round(offset * SAMPLE_RATE);
    for (let index = 0; index < samples.length && start + index < output.length; index += 1) output[start + index] += samples[index];
  }
  return output;
}

function toWav(samples, peak = 0.7) {
  let max = 0;
  for (const sample of samples) max = Math.max(max, Math.abs(sample));
  const scale = max > 0 ? peak / max : 0;
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, index) => buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample * scale)) * 32767), 44 + index * 2));
  return buffer;
}

const SOUNDS = {
  // Level up: one clear high ding.
  "Ding.wav": mix([{ offset: 0, samples: bell(1318.5, 0.7, 6) }], 0.7),
  // Room cleared: a soft low ding, quieter than the level-up.
  "SoftDing.wav": mix([{ offset: 0, samples: bell(880, 0.5, 8) }], 0.5),
  // Augment draft opens: two rising notes.
  "Chime.wav": mix(
    [
      { offset: 0, samples: bell(987.8, 0.5, 7) },
      { offset: 0.09, samples: bell(1318.5, 0.6, 6) },
    ],
    0.7
  ),
};

mkdirSync(OUTPUT_DIR, { recursive: true });
for (const [name, samples] of Object.entries(SOUNDS)) {
  writeFileSync(join(OUTPUT_DIR, name), toWav(samples));
  console.log(`wrote ${name}`);
}

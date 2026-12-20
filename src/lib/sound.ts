"use client";
// Move sounds, synthesized with the Web Audio API: no audio files, nothing borrowed. A short
// filtered noise "tap" (wood on wood) plus a low body thump; captures are sharper, checks add a
// high ping, castling is two taps, game end a soft two-note chime.
import { useSettings } from "@/lib/settings";

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window)) return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume(); // first sound follows a user gesture
  return ctx;
}

function tap(a: AudioContext, at: number, { pitch = 1, gain = 0.5 } = {}) {
  // Noise burst through a band-pass: the click.
  const len = Math.floor(a.sampleRate * 0.05);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const noise = a.createBufferSource();
  noise.buffer = buf;
  const bp = a.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 1800 * pitch;
  bp.Q.value = 1.2;
  const g = a.createGain();
  g.gain.value = gain;
  noise.connect(bp).connect(g).connect(a.destination);
  noise.start(at);
  // Low sine thump: the body.
  const osc = a.createOscillator();
  osc.frequency.setValueAtTime(180 * pitch, at);
  osc.frequency.exponentialRampToValueAtTime(70 * pitch, at + 0.08);
  const og = a.createGain();
  og.gain.setValueAtTime(gain * 0.9, at);
  og.gain.exponentialRampToValueAtTime(0.001, at + 0.1);
  osc.connect(og).connect(a.destination);
  osc.start(at);
  osc.stop(at + 0.11);
}

function tone(a: AudioContext, at: number, freq: number, dur: number, gain = 0.12) {
  const osc = a.createOscillator();
  osc.type = "triangle";
  osc.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  osc.connect(g).connect(a.destination);
  osc.start(at);
  osc.stop(at + dur + 0.02);
}

export type MoveSound = "move" | "capture" | "check" | "castle" | "end";

/** Sound for a SAN move ("Nxe5+", "O-O", "e8=Q#"). */
export function soundForSan(san: string): MoveSound {
  if (san.includes("#")) return "end";
  if (san.includes("+")) return "check";
  if (san.startsWith("O-O")) return "castle";
  if (san.includes("x")) return "capture";
  return "move";
}

export function playSound(kind: MoveSound) {
  if (!useSettings.getState().sounds) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  if (kind === "capture") {
    tap(a, t, { pitch: 1.35, gain: 0.75 });
    return;
  }
  tap(a, t);
  if (kind === "castle") tap(a, t + 0.09, { pitch: 0.9 });
  if (kind === "check") tone(a, t + 0.02, 1320, 0.18);
  if (kind === "end") {
    tone(a, t + 0.05, 660, 0.35);
    tone(a, t + 0.2, 880, 0.5);
  }
}

export const playMoveSound = (san: string) => playSound(soundForSan(san));

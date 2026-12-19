// All sound is synthesised in code: a puttering radial engine, wind over
// the wings, and little chimes for rings, crates and landings. Nothing
// loads from disk; the context starts on the first key or click.

let ctx = null;
let master = null;
let engineOsc = null;
let engineGain = null;
let engineFilter = null;
let windSource = null;
let windGain = null;
let windFilter = null;
let muted = false;

export function startAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  ctx = new AudioCtor();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ctx.destination);
  buildEngine();
  buildWind();
}

function buildEngine() {
  // Two detuned saws through a lowpass: a small radial at work.
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 62;
  const sub = ctx.createOscillator();
  sub.type = 'square';
  sub.frequency.value = 31;
  const subGain = ctx.createGain();
  subGain.gain.value = 0.5;
  engineFilter = ctx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 420;
  engineFilter.Q.value = 2.2;
  engineGain = ctx.createGain();
  engineGain.gain.value = 0.0;
  engineOsc.connect(engineFilter);
  sub.connect(subGain);
  subGain.connect(engineFilter);
  engineFilter.connect(engineGain);
  engineGain.connect(master);
  engineOsc.start();
  sub.start();
  engineOsc._sub = sub;
}

function buildWind() {
  // Looping filtered noise; its gain follows airspeed.
  const length = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.72 + white * 0.28; // soften into a whoosh
    data[i] = last * 1.6;
  }
  windSource = ctx.createBufferSource();
  windSource.buffer = buffer;
  windSource.loop = true;
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 640;
  windFilter.Q.value = 0.6;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  windSource.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(master);
  windSource.start();
}

// Called every frame with the plane's state; smooths all parameters so
// the engine note bends rather than steps.
export function updateAudio(plane, flying) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = plane.engineOn && flying ? 0.35 + plane.throttle * 0.95 : 0;
  engineOsc.frequency.setTargetAtTime(48 + rpm * 74, t, 0.08);
  engineOsc._sub.frequency.setTargetAtTime(24 + rpm * 37, t, 0.08);
  engineFilter.frequency.setTargetAtTime(300 + rpm * 900, t, 0.1);
  engineGain.gain.setTargetAtTime(flying ? 0.028 + rpm * 0.05 : 0, t, 0.12);
  const windLevel = flying ? Math.min(0.16, Math.max(0, (plane.speed - 55) / 900)) : 0;
  windGain.gain.setTargetAtTime(windLevel, t, 0.15);
  windFilter.frequency.setTargetAtTime(420 + plane.speed * 4.4, t, 0.15);
}

function tone(freq, startOffset, duration, type = 'sine', volume = 0.16) {
  if (!ctx) return;
  const t = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(volume, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

function thump(volume = 0.4, duration = 0.35) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(110, t);
  osc.frequency.exponentialRampToValueAtTime(38, t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t);
  osc.stop(t + duration + 0.05);
}

// One-shot cues for mission events, named as the sortie emits them.
export function playCue(name) {
  if (!ctx || muted) return;
  switch (name) {
    case 'ring':
      tone(880, 0, 0.28); tone(1318, 0.09, 0.34);
      break;
    case 'ring-centre':
      tone(880, 0, 0.24); tone(1174, 0.08, 0.26); tone(1568, 0.16, 0.42);
      break;
    case 'checkpoint':
      tone(659, 0, 0.2, 'triangle'); tone(988, 0.1, 0.3, 'triangle');
      break;
    case 'drop':
      tone(520, 0, 0.5, 'sine', 0.08);
      break;
    case 'crate-landed':
      tone(784, 0, 0.3); tone(1046, 0.12, 0.45);
      break;
    case 'leg':
      tone(587, 0, 0.26, 'triangle'); tone(880, 0.14, 0.4, 'triangle');
      break;
    case 'stall':
      tone(196, 0, 0.22, 'square', 0.07); tone(196, 0.28, 0.22, 'square', 0.07);
      break;
    case 'scrape':
    case 'bounce':
      thump(0.3, 0.28);
      break;
    case 'touchdown':
      thump(0.22, 0.3); tone(440, 0.05, 0.3, 'triangle', 0.08);
      break;
    case 'crash':
    case 'splash':
      thump(0.55, 0.8);
      break;
    case 'complete':
      [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.16, 0.55, 'triangle', 0.15));
      break;
    default:
      break;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.8;
  return muted;
}

export function isMuted() {
  return muted;
}

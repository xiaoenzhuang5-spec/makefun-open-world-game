// All sound is synthesised with WebAudio: chimes, footsteps of the UI,
// a little buggy engine, and soft birdsong. Nothing is loaded.

let ctx = null, master = null, engine = null, engineGain = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
  } catch { ctx = null; }
}

function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

export const sfxCoin = () => { tone(1318, 0.16, 'sine', 0.12); tone(1760, 0.22, 'sine', 0.1, 0, 0.06); };
export const sfxPickup = () => tone(880, 0.18, 'triangle', 0.14, 440);
export const sfxQuest = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.34, 'triangle', 0.15, 0, i * 0.11));
export const sfxDiscover = () => { tone(392, 0.4, 'sine', 0.12); tone(587, 0.5, 'sine', 0.12, 0, 0.14); };
export const sfxDoor = () => tone(220, 0.14, 'square', 0.05, -80);
export const sfxHurt = () => tone(196, 0.22, 'sawtooth', 0.08, -90);
export const sfxBird = () => { const f = 2200 + Math.random() * 900; tone(f, 0.12, 'sine', 0.03, 600); tone(f * 1.2, 0.1, 'sine', 0.025, -400, 0.16); };

// A puttering engine whose pitch follows the buggy's speed.
export function setEngine(speedRatio) {
  if (!ctx) return;
  if (speedRatio === null) {
    if (engine) { engine.stop(); engine = null; }
    return;
  }
  if (!engine) {
    engine = ctx.createOscillator(); engine.type = 'sawtooth';
    engineGain = ctx.createGain(); engineGain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    engine.connect(filter); filter.connect(engineGain); engineGain.connect(master);
    engine.start();
  }
  engine.frequency.setTargetAtTime(52 + Math.abs(speedRatio) * 130, ctx.currentTime, 0.08);
  engineGain.gain.setTargetAtTime(0.028 + Math.abs(speedRatio) * 0.05, ctx.currentTime, 0.1);
}

import AudioSettings from '../engines/audio-settings.js';
// Procedural layered combat impact audio synthesizer:
// - Sub-bass thump (60-115Hz sine drop) for physical hit weight
// - Crisp filtered transient burst for multi-hit clarity
// - +-6% random pitch jitter + combo pitch ramp (+1.5%/hit up to +25%)
// - 6-voice polyphony cap + DynamicsCompressorNode (no clipping during 5-player ult bursts)

let audioCtx = null;
let masterComp = null;
let noiseBuf = null;
let activeVoices = 0;
let lastPlayAt = 0;
const MAX_VOICES = 6;
const MIN_GAP_MS = 45;

function ensureContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
      masterComp = audioCtx.createDynamicsCompressor();
      masterComp.threshold.setValueAtTime(-14, audioCtx.currentTime);
      masterComp.knee.setValueAtTime(12, audioCtx.currentTime);
      masterComp.ratio.setValueAtTime(6, audioCtx.currentTime);
      masterComp.attack.setValueAtTime(0.003, audioCtx.currentTime);
      masterComp.release.setValueAtTime(0.12, audioCtx.currentTime);
      masterComp.connect(audioCtx.destination);
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  if (!noiseBuf && audioCtx) {
    const len = Math.floor(audioCtx.sampleRate * 0.08);
    noiseBuf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
  }
  return audioCtx;
}

function effectiveVolume() {
  try {
    const settings = AudioSettings;
    if (settings?.muted?.() || settings?.isMuted?.()) return 0;
    const v = Number(settings?.effectsVolume?.() ?? settings?.volume?.() ?? 0.55);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0.55;
  } catch {
    return 0.45;
  }
}

export function playLayeredImpactSound({ tier = 0, blocked = false, combo = 1 } = {}) {
  const nowMs = performance.now();
  if (nowMs - lastPlayAt < MIN_GAP_MS || activeVoices >= MAX_VOICES) return;
  const vol = effectiveVolume();
  if (vol <= 0.01) return;
  const ctx = ensureContext();
  if (!ctx || !masterComp || ctx.state !== 'running') return;

  lastPlayAt = nowMs;
  activeVoices++;
  const t0 = ctx.currentTime;
  const jitter = 0.94 + Math.random() * 0.12; // +-6% pitch jitter
  const comboRamp = 1 + Math.min(0.25, Math.max(0, combo - 1) * 0.015);
  const pitch = jitter * comboRamp;

  const gainScale = vol * (blocked ? 0.24 : tier >= 2 ? 0.36 : tier === 1 ? 0.28 : 0.2);

  // Layer 1: Sub-Bass Thump (physical punch weight)
  const osc = ctx.createOscillator();
  const oscGain = ctx.createGain();
  osc.type = blocked ? 'triangle' : 'sine';
  const startFreq = blocked ? 320 * jitter : (tier >= 2 ? 138 : tier === 1 ? 120 : 104) * jitter;
  const endFreq = blocked ? 190 : tier >= 2 ? 32 : 42;
  const dur = blocked ? 0.075 : tier >= 2 ? 0.165 : tier === 1 ? 0.115 : 0.085;
  osc.frequency.setValueAtTime(startFreq, t0);
  osc.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  oscGain.gain.setValueAtTime(gainScale, t0);
  oscGain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(oscGain);
  oscGain.connect(masterComp);
  osc.start(t0);
  osc.stop(t0 + dur + 0.01);

  // Layer 2: Crisp Impact Transient (filtered short noise snap)
  if (noiseBuf) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime((blocked ? 2600 : tier >= 2 ? 1500 : 1950) * pitch, t0);
    filter.Q.setValueAtTime(blocked ? 3.2 : 1.4, t0);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(gainScale * (tier >= 1 ? 0.85 : 0.6), t0);
    nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.055);
    src.connect(filter);
    filter.connect(nGain);
    nGain.connect(masterComp);
    src.start(t0);
  }

  // Layer 3: Crit / Ult / Block Harmonic Ping (escalates with combo)
  if (tier >= 1 || blocked) {
    const ping = ctx.createOscillator();
    const pGain = ctx.createGain();
    ping.type = blocked ? 'sine' : 'triangle';
    const baseHz = blocked ? 740 : tier >= 2 ? 520 : 660;
    ping.frequency.setValueAtTime(baseHz * pitch, t0);
    ping.frequency.exponentialRampToValueAtTime(
      baseHz * pitch * (blocked ? 1.15 : 0.78),
      t0 + 0.09,
    );
    pGain.gain.setValueAtTime(gainScale * 0.45, t0);
    pGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.095);
    ping.connect(pGain);
    pGain.connect(masterComp);
    ping.start(t0);
    ping.stop(t0 + 0.1);
  }

  osc.onended = () => {
    activeVoices = Math.max(0, activeVoices - 1);
  };
}

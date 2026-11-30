// audio.js — all of Emberfall Vale's sound, made from WebAudio oscillators.
// No audio files, no network: every sound is synthesized when it is played.

export function createValeAudio() {
  const audio = {
    ctx: null,
    muted: false,
    wind: null,
  };

  function ensureContext() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') void audio.ctx.resume();
      return audio.ctx;
    }
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audio.ctx = new Ctor();
    return audio.ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (audio.muted) return;
    const ctx = ensureContext();
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + dur);
    gain.gain.setValueAtTime(vol, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  }

  function noiseBurst(dur, vol, lowFreq) {
    if (audio.muted) return;
    const ctx = ensureContext();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowFreq;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start();
  }

  return {
    unlock() { ensureContext(); },
    toggleMute() {
      audio.muted = !audio.muted;
      return audio.muted;
    },
    get muted() { return audio.muted; },
    pickup() { tone(660, 0.09, 'sine', 0.12); setTimeout(() => tone(990, 0.1, 'sine', 0.1), 60); },
    chop() { noiseBurst(0.08, 0.2, 900); tone(180, 0.07, 'triangle', 0.14, 90); },
    craft() { tone(220, 0.12, 'triangle', 0.16, 330); setTimeout(() => tone(440, 0.14, 'triangle', 0.12), 90); },
    fire() { noiseBurst(0.5, 0.16, 500); tone(90, 0.4, 'sine', 0.1, 60); },
    eat() { tone(520, 0.08, 'sine', 0.12, 700); setTimeout(() => tone(700, 0.09, 'sine', 0.1), 80); },
    hurt() { tone(140, 0.25, 'sawtooth', 0.18, 70); noiseBurst(0.12, 0.14, 600); },
    swing() { noiseBurst(0.12, 0.12, 2400); },
    kill() { tone(320, 0.18, 'square', 0.1, 60); noiseBurst(0.15, 0.12, 800); },
    wolf() { tone(110, 0.5, 'sawtooth', 0.1, 75); tone(165, 0.4, 'sawtooth', 0.06, 120); },
    bat() { tone(1400, 0.07, 'sine', 0.05, 1900); setTimeout(() => tone(1600, 0.06, 'sine', 0.04), 70); },
    dawn() { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'sine', 0.09), i * 110)); },
    dusk() { [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.08), i * 130)); },
    gameOver() { [330, 262, 196, 131].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'triangle', 0.12), i * 180)); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.4, 'sine', 0.1), i * 140)); },
    click() { tone(880, 0.05, 'sine', 0.08); },
  };
}

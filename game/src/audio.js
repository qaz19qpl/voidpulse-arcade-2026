// Synthesized WebAudio bleeps — oscillators and filtered noise, no audio
// files, no network. The context is built lazily on the first user gesture,
// the way browsers require, and every sound is a short envelope, so a
// missed note can never break the game.
export function makeSynth() {
  let ctx = null;
  let silent = false;
  const synth = {
    get silent() { return silent; },
    enable() {
      if (!ctx) {
        try {
          const AC = window.AudioContext || window.webkitAudioContext;
          ctx = new AC();
        } catch { ctx = null; }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    flipMute() {
      silent = !silent;
      return silent;
    },
    blip(freq, dur, type, vol, slideTo) {
      if (silent || !ctx) return;
      try {
        const t0 = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t0);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
        gain.gain.setValueAtTime(vol, t0);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.02);
      } catch { /* sound is decoration, never fatal */ }
    },
    hiss(dur, vol) {
      if (silent || !ctx) return;
      try {
        const t0 = ctx.currentTime;
        const len = Math.floor(ctx.sampleRate * dur);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(vol, t0);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(t0);
      } catch { /* sound is decoration, never fatal */ }
    },
    pew() { synth.blip(880, 0.07, 'square', 0.05, 440); },
    nick() { synth.blip(220, 0.06, 'triangle', 0.08, 160); },
    boom() { synth.hiss(0.28, 0.22); synth.blip(140, 0.3, 'sawtooth', 0.1, 40); },
    crash() { synth.hiss(0.4, 0.3); synth.blip(320, 0.5, 'sawtooth', 0.14, 50); },
    chime() { synth.blip(660, 0.09, 'sine', 0.12); setTimeout(() => synth.blip(990, 0.12, 'sine', 0.12), 70); },
    whoosh() { synth.blip(180, 0.35, 'sine', 0.2, 1200); synth.hiss(0.2, 0.1); },
    fanfare() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => synth.blip(f, 0.14, 'triangle', 0.12), i * 90)); },
    dirge() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => synth.blip(f, 0.25, 'triangle', 0.12), i * 160)); },
    launch() { [262, 392, 523].forEach((f, i) => setTimeout(() => synth.blip(f, 0.1, 'square', 0.07), i * 70)); },
  };
  return synth;
}

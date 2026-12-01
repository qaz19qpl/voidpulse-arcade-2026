// Synthesized WebAudio bleeps — oscillators and filtered noise, no audio
// files, no network. The context is built lazily on the first user gesture,
// the way browsers require. Every named sound is one call to `tone` or
// `hiss` with an options object, so a missed note can never break the game.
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
    tone({ f, d, type, v, slide }) {
      if (silent || !ctx) return;
      try {
        const t0 = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f, t0);
        if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t0 + d);
        gain.gain.setValueAtTime(v, t0);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        osc.connect(gain).connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + d + 0.02);
      } catch { /* sound is decoration, never fatal */ }
    },
    hiss({ d, v }) {
      if (silent || !ctx) return;
      try {
        const t0 = ctx.currentTime;
        const len = Math.floor(ctx.sampleRate * d);
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(v, t0);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 900;
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(t0);
      } catch { /* sound is decoration, never fatal */ }
    },
    pew() { synth.tone({ f: 920, d: 0.07, type: 'square', v: 0.05, slide: 460 }); },
    nick() { synth.tone({ f: 230, d: 0.06, type: 'triangle', v: 0.08, slide: 170 }); },
    boom() { synth.hiss({ d: 0.28, v: 0.22 }); synth.tone({ f: 150, d: 0.3, type: 'sawtooth', v: 0.1, slide: 42 }); },
    crash() { synth.hiss({ d: 0.4, v: 0.3 }); synth.tone({ f: 330, d: 0.5, type: 'sawtooth', v: 0.14, slide: 52 }); },
    chime() { synth.tone({ f: 680, d: 0.09, type: 'sine', v: 0.12 }); setTimeout(() => synth.tone({ f: 1020, d: 0.12, type: 'sine', v: 0.12 }), 70); },
    whoosh() { synth.tone({ f: 190, d: 0.35, type: 'sine', v: 0.2, slide: 1250 }); synth.hiss({ d: 0.2, v: 0.1 }); },
    fanfare() { [530, 665, 790, 1060].forEach((f, i) => setTimeout(() => synth.tone({ f, d: 0.14, type: 'triangle', v: 0.12 }), i * 90)); },
    dirge() { [400, 335, 265, 200].forEach((f, i) => setTimeout(() => synth.tone({ f, d: 0.25, type: 'triangle', v: 0.12 }), i * 160)); },
    launch() { [265, 400, 530].forEach((f, i) => setTimeout(() => synth.tone({ f, d: 0.1, type: 'square', v: 0.07 }), i * 70)); },
  };
  return synth;
}

/* Ses efektleri — WebAudio ile sentezlenir, dosya gerekmez */
const Sound = (() => {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { return null; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, vol, delay) {
    const c = ensureCtx();
    if (!c || !enabled) return;
    const t = c.currentTime + (delay || 0);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(vol || 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur);
  }

  function noise(dur, vol) {
    const c = ensureCtx();
    if (!c || !enabled) return;
    const len = c.sampleRate * dur;
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    const g = c.createGain();
    g.gain.value = vol || 0.15;
    src.buffer = buf;
    src.connect(g); g.connect(c.destination);
    src.start();
  }

  return {
    setEnabled(v) { enabled = v; },
    unlock() { ensureCtx(); },
    move()    { tone(520, 0.08, 'sine', 0.15); noise(0.05, 0.1); },
    capture() { tone(300, 0.12, 'square', 0.12); tone(180, 0.18, 'sine', 0.2, 0.03); noise(0.08, 0.18); },
    promote() { tone(523, 0.12, 'sine', 0.2); tone(659, 0.12, 'sine', 0.2, 0.1); tone(784, 0.25, 'sine', 0.25, 0.2); },
    select()  { tone(700, 0.05, 'sine', 0.08); },
    win()     { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'sine', 0.2, i * 0.15)); },
    lose()    { [400, 350, 300, 250].forEach((f, i) => tone(f, 0.3, 'sine', 0.15, i * 0.15)); },
    error()   { tone(200, 0.15, 'square', 0.1); }
  };
})();

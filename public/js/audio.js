// Motor de áudio do Faísca Live: sons prontos (sintetizados), sons enviados e texto-para-fala.
(function () {
  let ctx = null;
  const getCtx = () => {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };

  function tone(c, out, { type = 'sine', freq = 440, to = null, start = 0, dur = 0.2, vol = 0.5, attack = 0.005 }) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    const t0 = c.currentTime + start;
    o.frequency.setValueAtTime(freq, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(out);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(c, out, { start = 0, dur = 0.3, vol = 0.3, filter = 2000 }) {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filter; f.Q.value = 0.8;
    const g = c.createGain(); g.gain.value = vol;
    s.connect(f).connect(g).connect(out);
    s.start(c.currentTime + start);
  }

  // Sons prontos: [nome, rótulo, duração em s, função]
  const PRESETS = {
    ding:     ['Ding', 0.9, (c, o) => { tone(c, o, { freq: 1318, dur: 0.8, vol: 0.4 }); tone(c, o, { freq: 1976, dur: 0.6, vol: 0.15 }); }],
    moeda:    ['Moeda', 0.5, (c, o) => { tone(c, o, { type: 'square', freq: 988, dur: 0.08, vol: 0.18 }); tone(c, o, { type: 'square', freq: 1319, start: 0.08, dur: 0.4, vol: 0.18 }); }],
    fanfarra: ['Fanfarra', 1.6, (c, o) => { [[523, 0], [659, .14], [784, .28], [1047, .42]].forEach(([f, s]) => tone(c, o, { type: 'sawtooth', freq: f, start: s, dur: s === .42 ? 1.1 : 0.16, vol: 0.14 })); tone(c, o, { type: 'triangle', freq: 523, start: .42, dur: 1.1, vol: 0.2 }); }],
    pop:      ['Pop', 0.25, (c, o) => tone(c, o, { freq: 300, to: 900, dur: 0.12, vol: 0.5 })],
    sirene:   ['Sirene', 1.6, (c, o) => { for (let i = 0; i < 4; i++) tone(c, o, { type: 'sawtooth', freq: 600, to: 1100, start: i * 0.4, dur: 0.38, vol: 0.12 }); }],
    tambor:   ['Rufar de tambor', 1.4, (c, o) => { for (let i = 0; i < 18; i++) noise(c, o, { start: i * 0.06, dur: 0.08, vol: 0.25 + i * 0.02, filter: 900 }); tone(c, o, { freq: 120, to: 50, start: 1.1, dur: 0.3, vol: 0.7 }); noise(c, o, { start: 1.1, dur: 0.4, vol: 0.5, filter: 5000 }); }],
    laser:    ['Laser', 0.4, (c, o) => tone(c, o, { type: 'square', freq: 1800, to: 200, dur: 0.35, vol: 0.15 })],
    aplausos: ['Aplausos', 2.0, (c, o) => { for (let i = 0; i < 60; i++) noise(c, o, { start: Math.random() * 1.8, dur: 0.05, vol: 0.25, filter: 1500 + Math.random() * 2500 }); }],
    sino:     ['Sino', 1.5, (c, o) => { [880, 1760, 2640].forEach((f, i) => tone(c, o, { freq: f, dur: 1.4 - i * 0.3, vol: 0.25 / (i + 1) })); }],
    erro:     ['Buzina de erro', 0.8, (c, o) => { tone(c, o, { type: 'sawtooth', freq: 180, dur: 0.35, vol: 0.2 }); tone(c, o, { type: 'sawtooth', freq: 140, start: 0.35, dur: 0.4, vol: 0.2 }); }],
    subida:   ['Subida de nível', 1.0, (c, o) => { [523, 659, 784, 988, 1175, 1568].forEach((f, i) => tone(c, o, { type: 'triangle', freq: f, start: i * 0.08, dur: 0.2, vol: 0.25 })); }],
    coracao:  ['Batida de coração', 1.2, (c, o) => { [0, 0.18, 0.7, 0.88].forEach(s => tone(c, o, { freq: 90, to: 50, start: s, dur: 0.15, vol: 0.8 })); }]
  };

  let master = 0.8;
  let soundBase = ''; // pasta dos sons enviados (/sons/<chave>/)
  let videoBase = '';

  function playPreset(name, vol) {
    const p = PRESETS[name];
    if (!p) return Promise.resolve();
    const c = getCtx();
    const g = c.createGain(); g.gain.value = master * vol; g.connect(c.destination);
    p[2](c, g);
    return new Promise(r => setTimeout(r, p[1] * 1000 + 100));
  }

  function playUrl(url, vol) {
    return new Promise(resolve => {
      const a = new Audio(url);
      a.volume = Math.max(0, Math.min(1, master * vol));
      let done = false;
      const end = () => { if (!done) { done = true; resolve(); } };
      a.onended = end; a.onerror = end;
      setTimeout(end, 30000);
      a.play().catch(end);
    });
  }

  function playSound(src, vol = 1) {
    if (!src) return Promise.resolve();
    if (src.startsWith('preset:')) return playPreset(src.slice(7), vol);
    if (src.startsWith('file:')) return playUrl(soundBase + encodeURIComponent(src.slice(5)), vol);
    if (/^https?:\/\//.test(src)) return playUrl(src, vol);
    return Promise.resolve();
  }

  // Vídeos: os mesmos limites valem para reprodução visual e faixa de áudio.
  function playVideo(action, element = null, muted = false) {
    if (!action?.file || typeof action.file !== 'string' || !/\.(mp4|webm)$/i.test(action.file)) return Promise.resolve(false);
    return new Promise(resolve => {
      const v = element || document.createElement('video');
      if (!element) { v.hidden = true; v.setAttribute('aria-hidden', 'true'); document.body.append(v); }
      v.playsInline = true;
      v.preload = 'auto';
      v.muted = muted;
      const volume = Number(action.volume ?? 1);
      v.volume = Math.max(0, Math.min(1, Number.isFinite(volume) ? master * volume : master));
      const ms = Math.max(1, Math.min(60, Number(action.maxSeconds) || 60)) * 1000;
      let done = false, playbackTimer, startTimer;
      const end = ok => {
        if (done) return;
        done = true; clearTimeout(startTimer); clearTimeout(playbackTimer);
        v.onended = v.onerror = v.onplaying = null;
        v.pause();
        if (!element) { v.removeAttribute('src'); v.load(); v.remove(); }
        resolve(ok);
      };
      v.onended = () => end(true);
      v.onerror = () => end(false);
      // Limite de carregamento e limite total de reprodução, inclusive se travar.
      startTimer = setTimeout(() => end(false), 10000);
      v.onplaying = () => {
        clearTimeout(startTimer);
        if (!playbackTimer) playbackTimer = setTimeout(() => end(true), ms);
      };
      v.src = videoBase + encodeURIComponent(action.file);
      const failed = err => {
        // Se o navegador bloquear autoplay com áudio, preserve o vídeo visual.
        if (!done && element && !v.muted && err?.name === 'NotAllowedError') {
          v.muted = true;
          try { Promise.resolve(v.play()).catch(() => end(false)); } catch { end(false); }
        } else end(false);
      };
      try { Promise.resolve(v.play()).catch(failed); } catch (err) { failed(err); }
    });
  }

  // ---- Apenas vozes femininas naturais do Microsoft Edge, pt-BR ----
  let ttsCfg = { rate: 1, volume: 1 };
  const synth = window.speechSynthesis;
  function pickVoice() {
    if (!synth) return null;
    const available = synth.getVoices().filter(v => /^pt[-_]BR$/i.test(v.lang));
    // Lista fechada: nunca use a voz padrão, voz local ou um nome masculino.
    for (const female of ['francisca','thalita']) {
      const v = available.find(v => {
        const name = String(v.name || '').normalize('NFC').toLowerCase();
        const uri = String(v.voiceURI || '').toLowerCase();
        return name.startsWith('microsoft ' + female + ' online (natural)') ||
          uri === 'pt-br-' + female + 'neural' ||
          (female === 'thalita' && uri === 'pt-br-thalitamultilingualneural');
      });
      if (v) return v;
    }
    return null;
  }
  function voices() { const v = pickVoice(); return v ? [v] : []; }
  function waitForVoice() {
    const v = pickVoice();
    if (v || !synth) return Promise.resolve(v);
    return new Promise(resolve => {
      let timer;
      const finish = () => { clearTimeout(timer); synth.removeEventListener('voiceschanged', changed); resolve(pickVoice()); };
      const changed = () => { if (pickVoice()) finish(); };
      synth.addEventListener('voiceschanged', changed);
      timer = setTimeout(finish, 3000);
      changed();
    });
  }
  async function speak(text) {
    if (!synth || !text) return 'unavailable';
    const v = await waitForVoice();
    if (!v) return 'unavailable'; // Jamais usar uma voz alternativa.
    return new Promise(resolve => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = 'pt-BR';
      const setting = (key) => Number.isFinite(Number(ttsCfg[key])) ? Number(ttsCfg[key]) : 1;
      u.rate = Math.max(.8, Math.min(1.25, setting('rate'))); u.pitch = 1;
      u.volume = Math.max(0, Math.min(1, setting('volume') * master));
      let done = false, timer;
      const end = result => { if (!done) { done = true; clearTimeout(timer); resolve(result); } };
      u.onend = () => end('ok');
      u.onerror = () => end('error');
      timer = setTimeout(() => { end('timeout'); synth.cancel(); }, 4000 + text.length * 150);
      try { if (synth.paused) synth.resume(); synth.speak(u); } catch { end('error'); }
    });
  }
  function skip() { if (synth) synth.cancel(); }

  // ---- Fila: um som/fala de cada vez ----
  const queue = [];
  let busy = false;
  let maxQueue = 30;
  function enqueue(task) {
    if (queue.length >= maxQueue) queue.shift();
    queue.push(task);
    pump();
  }
  async function pump() {
    if (busy) return;
    busy = true;
    while (queue.length) {
      const t = queue.shift();
      try { await t(); } catch (e) { console.warn(e); }
    }
    busy = false;
  }
  function clear() { queue.length = 0; skip(); }

  window.FaiscaAudio = {
    PRESETS,
    unlock: () => { getCtx(); if (synth?.paused) synth.resume(); },
    get unlocked() { return !!ctx && ctx.state === 'running'; },
    setMaster: v => { master = Number(v); },
    setSoundBase: b => { soundBase = b; },
    setVideoBase: b => { videoBase = b; },
    setTts: cfg => {
      if (cfg) for (const key of ['rate', 'volume']) {
        if (cfg[key] != null) ttsCfg[key] = cfg[key];
      }
    },
    voices, playSound, playVideo, speak, enqueue, clear, skip,
    queueLength: () => queue.length + (busy ? 1 : 0),
    // Toca um alerta (som e depois fala)
    alert: (a, options = {}) => enqueue(async () => {
      const media = [];
      if (a.sound) media.push(playSound(a.sound.src, a.sound.volume ?? 1));
      if (a.video && !options.skipVideo && a.video.volume !== 0) media.push(playVideo(a.video));
      await Promise.allSettled(media);
      if (a.tts) await speak(a.tts);
    }),
    say: (text, report) => enqueue(async () => { const result = await speak(text); report?.(result); })
  };
})();

/* In the Studio — audio engine.
   Every sound is made here: synthesized artists, takes and instruments (no recordings,
   no microphone, no network), processed with real Web Audio nodes. The listening
   volume sits AFTER the mix bus and its meters, so it never changes the mix or scoring. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { clamp, rng, mtof, dbToLin, linToDb } = S.util;

  const A = S.audio = {
    ctx: null,
    listenVolume: 0.8,
    failed: '',
  };

  // ---------------------------------------------------------------------------
  // Synthesis (pure functions of sample rate, cached per key + rate)
  // ---------------------------------------------------------------------------
  // Both caches keep only the most recently used entries. They hold raw sample arrays, and every
  // AudioBuffer is a copy of them (copyToChannel), so dropping an old entry never touches a sound that
  // is playing or a take someone still holds; it is simply made again (synthesis is deterministic) if
  // it is needed later. Without a limit, Free Mix's tempo slider and the reverb controls kept adding
  // entries for the whole visit.
  const lru = (max) => {
    const m = new Map();
    return {
      max,
      get size() { return m.size; },
      has: (k) => m.has(k),
      get(k) { if (!m.has(k)) return undefined; const v = m.get(k); m.delete(k); m.set(k, v); return v; },
      set(k, v) { m.delete(k); m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); return v; },
    };
  };
  const dataCache = lru(24);
  A.data = (key, sr, fn) => {
    const k = key + '@' + sr;
    const hit = dataCache.get(k);
    return hit !== undefined ? hit : dataCache.set(k, fn(sr));
  };
  // Same material padded or trimmed to an exact length, so parts loop together.
  A.bufferLen = (ctx, key, fn, seconds) => {
    const d = A.data(key, ctx.sampleRate, fn);
    const chans = Array.isArray(d) ? d : [d];
    const n = Math.round(seconds * ctx.sampleRate);
    const buf = ctx.createBuffer(chans.length, n, ctx.sampleRate);
    chans.forEach((c, i) => buf.copyToChannel(c.length > n ? c.subarray(0, n) : c, i));
    return buf;
  };
  A.buffer = (ctx, key, fn) => {
    const d = A.data(key, ctx.sampleRate, fn);
    const chans = Array.isArray(d) ? d : [d];
    const buf = ctx.createBuffer(chans.length, chans[0].length, ctx.sampleRate);
    chans.forEach((c, i) => buf.copyToChannel(c, i));
    return buf;
  };

  // Vowel formants: [centre Hz, half-width Hz, weight]
  const VOWELS = {
    a: [[800, 80, 1], [1150, 90, 0.5], [2900, 120, 0.22]],
    e: [[420, 70, 1], [1750, 100, 0.45], [2600, 120, 0.28]],
    i: [[300, 60, 1], [2300, 100, 0.35], [3000, 120, 0.3]],
    o: [[480, 70, 1], [820, 80, 0.6], [2800, 100, 0.15]],
    u: [[330, 60, 1], [720, 60, 0.3], [2500, 170, 0.1]],
  };
  const formantGain = (f, fm) => fm.reduce((g, [F, B, W]) => g + W / (1 + Math.pow((f - F) / B, 2)), 0);

  // Melody spec: "64o1 67e0.5!0.4~60 -1" = midi, vowel, beats, optional !amp and ~cents; "-n" is a rest.
  A.phrase = (spec, bpm, t0, extra) => {
    const beat = 60 / bpm;
    let t = t0 || 0;
    const notes = [];
    spec.trim().split(/\s+/).forEach((tok) => {
      const rest = /^-([\d.]+)$/.exec(tok);
      if (rest) { t += Number(rest[1]) * beat; return; }
      const m = /^(\d+)([aeiou])([\d.]+)(?:!([\d.]+))?(?:~(-?\d+))?$/.exec(tok);
      if (!m) throw new Error('bad note ' + tok);
      const beats = Number(m[3]);
      notes.push(Object.assign({ t, d: beats * beat * 0.92, m: Number(m[1]), v: m[2], a: m[4] ? Number(m[4]) : 1, c: m[5] ? Number(m[5]) : 0 }, extra || {}));
      t += beats * beat;
    });
    return notes;
  };
  A.phraseEnd = (notes) => notes.reduce((e, n) => Math.max(e, n.t + n.d), 0);

  // Additive formant singer: harmonics of a vibrato'd pitch weighted by vowel formants.
  A.synthVocal = (sr, notes, opts) => {
    const o = Object.assign({ gain: 0.32, vib: 0.3, breath: 0.012, seed: 7, tail: 0.4 }, opts || {});
    const end = A.phraseEnd(notes) + o.tail;
    const out = new Float32Array(Math.ceil(end * sr));
    const r = rng(o.seed);
    notes.forEach((n) => {
      const f0 = mtof(n.m) * Math.pow(2, n.c / 1200);
      const H = Math.max(4, Math.floor(4800 / f0));
      const amps = [];
      let e2 = 0;
      for (let k = 1; k <= H; k++) { const a = formantGain(k * f0, VOWELS[n.v]) * Math.pow(k, -0.35); amps.push(a); e2 += a * a; }
      const norm = 1 / Math.sqrt(e2);
      const start = Math.floor(n.t * sr);
      const len = Math.floor(n.d * sr);
      let phi = 0;
      let lastNoise = 0;
      for (let i = 0; i < len && start + i < out.length; i++) {
        const tau = i / sr;
        const ramp = clamp((tau - 0.16) / 0.2, 0, 1);
        const f = f0 * Math.pow(2, (o.vib * ramp * Math.sin(2 * Math.PI * 5.4 * tau)) / 12);
        phi += (2 * Math.PI * f) / sr;
        // Sum of harmonics by recurrence (sin((k+1)x) = 2cos(x)sin(kx) - sin((k-1)x)): two trig calls
        // per sample instead of one per harmonic, so takes are ready quickly on phones.
        const c2 = 2 * Math.cos(phi);
        let sPrev = 0, sCur = Math.sin(phi), s = amps[0] * sCur;
        for (let k = 1; k < H; k++) { const sNext = c2 * sCur - sPrev; s += amps[k] * sNext; sPrev = sCur; sCur = sNext; }
        const att = Math.min(1, tau / 0.045);
        const rel = Math.min(1, (len - i) / (0.07 * sr));
        const env = att * rel;
        const nz = r() * 2 - 1;
        const hp = nz - lastNoise; lastNoise = nz;
        const consonant = tau < 0.03 ? 0.25 * (1 - tau / 0.03) * hp : 0;
        out[start + i] += o.gain * n.a * (env * s * norm + o.breath * env * hp + consonant);
      }
      if (n.cough) {
        const cs = Math.floor((n.t + n.d * 0.4) * sr);
        for (let i = 0; i < 0.18 * sr && cs + i < out.length; i++) {
          const tau = i / sr;
          out[cs + i] += 0.55 * Math.exp(-tau / 0.05) * (r() * 2 - 1) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 140 * tau));
        }
      }
    });
    return out;
  };

  // Karplus-Strong strummed guitar. strums: [{t, notes:[midi], a}]
  A.synthGuitar = (sr, strums, dur, opts) => {
    const o = Object.assign({ gain: 0.22, decay: 0.994, seed: 11 }, opts || {});
    const out = new Float32Array(Math.ceil(dur * sr));
    const r = rng(o.seed);
    strums.forEach((st) => {
      st.notes.forEach((m, si) => {
        const start = Math.floor((st.t + si * 0.013) * sr);
        const N = Math.max(2, Math.round(sr / mtof(m)));
        const ring = new Float32Array(N);
        for (let i = 0; i < N; i++) ring[i] = r() * 2 - 1;
        const len = Math.floor((st.len || 1.6) * sr);
        for (let i = 0; i < len && start + i < out.length; i++) {
          const j = i % N;
          const y = ring[j];
          ring[j] = o.decay * 0.5 * (ring[j] + ring[(j + 1) % N]);
          const rel = Math.min(1, (len - i) / (0.05 * sr));
          out[start + i] += o.gain * (st.a || 1) * y * rel;
        }
      });
    });
    return out;
  };

  // Simple electric-piano-ish keys. notes: [{t, d, m, a}]
  A.synthKeys = (sr, notes, dur, opts) => {
    const o = Object.assign({ gain: 0.2 }, opts || {});
    const out = new Float32Array(Math.ceil(dur * sr));
    notes.forEach((n) => {
      const f = mtof(n.m);
      const start = Math.floor(n.t * sr);
      const len = Math.floor((n.d + 0.5) * sr);
      for (let i = 0; i < len && start + i < out.length; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.004) * Math.exp(-t / 0.55) * (t > n.d ? Math.exp(-(t - n.d) / 0.12) : 1);
        const s = Math.sin(2 * Math.PI * f * t) + 0.45 * Math.sin(2 * Math.PI * 2 * f * t) * Math.exp(-t / 0.2) + 0.2 * Math.sin(2 * Math.PI * 3 * f * t) * Math.exp(-t / 0.08);
        out[start + i] += o.gain * (n.a || 1) * env * s;
      }
    });
    return out;
  };

  const BASS_W = [0, 1, 1 / Math.pow(2, 1.6), 1 / Math.pow(3, 1.6), 1 / Math.pow(4, 1.6), 1 / Math.pow(5, 1.6), 1 / Math.pow(6, 1.6)];
  A.synthBass = (sr, notes, dur) => {
    const out = new Float32Array(Math.ceil(dur * sr));
    notes.forEach((n) => {
      const f = mtof(n.m);
      const start = Math.floor(n.t * sr);
      const len = Math.floor(n.d * sr);
      for (let i = 0; i < len && start + i < out.length; i++) {
        const t = i / sr;
        const env = Math.min(1, t / 0.006) * Math.min(1, (len - i) / (0.03 * sr)) * Math.exp(-t / 0.9);
        const x = 2 * Math.PI * f * t, c2 = 2 * Math.cos(x);
        let sPrev = 0, sCur = Math.sin(x), s = sCur;
        for (let k = 2; k <= 6; k++) { const sNext = c2 * sCur - sPrev; s += sNext * BASS_W[k]; sPrev = sCur; sCur = sNext; }
        out[start + i] += 0.3 * (n.a || 1) * env * s;
      }
    });
    return out;
  };

  // Drums from a step pattern {kick:[...16], snare:[...], hat:[...]} at bpm, repeated `bars` times.
  A.synthDrums = (sr, pat, bpm, bars, opts) => {
    const o = Object.assign({ gain: 0.55, seed: 5 }, opts || {});
    const step = 60 / bpm / 4;
    const dur = bars * 16 * step + 0.6;
    const out = new Float32Array(Math.ceil(dur * sr));
    const r = rng(o.seed);
    const hit = (t0, kind, a) => {
      const start = Math.floor(t0 * sr);
      const len = Math.floor((kind === 'kick' ? 0.45 : kind === 'snare' ? 0.25 : 0.06) * sr);
      let ph = 0; let last = 0;
      for (let i = 0; i < len && start + i < out.length; i++) {
        const t = i / sr;
        let s = 0;
        if (kind === 'kick') { const f = 48 + 90 * Math.exp(-t / 0.04); ph += 2 * Math.PI * f / sr; s = Math.sin(ph) * Math.exp(-t / 0.18); }
        else if (kind === 'snare') { const nz = r() * 2 - 1; s = 0.65 * nz * Math.exp(-t / 0.07) + 0.4 * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.05); }
        else { const nz = r() * 2 - 1; s = (nz - last) * 0.6 * Math.exp(-t / 0.018); last = nz; }
        out[start + i] += o.gain * a * s;
      }
    };
    for (let b = 0; b < bars; b++) {
      for (let i = 0; i < 16; i++) {
        const t = (b * 16 + i) * step;
        if (pat.kick && pat.kick[i]) hit(t, 'kick', 1);
        if (pat.snare && pat.snare[i]) hit(t, 'snare', 0.8);
        if (pat.hat && pat.hat[i]) hit(t, 'hat', i % 2 ? 0.45 : 0.7);
      }
    }
    return out;
  };

  // Air-conditioner rumble: 60 Hz hum + harmonics + low broadband hiss.
  A.synthHvac = (sr, dur) => {
    const out = new Float32Array(Math.ceil(dur * sr));
    const r = rng(99);
    let lp = 0;
    for (let i = 0; i < out.length; i++) {
      const t = i / sr;
      lp = lp * 0.92 + (r() * 2 - 1) * 0.08;
      out[i] = 0.05 * Math.sin(2 * Math.PI * 60 * t) + 0.03 * Math.sin(2 * Math.PI * 120 * t) + 0.018 * Math.sin(2 * Math.PI * 180 * t) + 0.09 * lp;
    }
    return out;
  };

  A.synthClicks = (sr, n, bpm) => {
    const beat = 60 / bpm;
    const out = new Float32Array(Math.ceil((n * beat + 0.1) * sr));
    for (let k = 0; k < n; k++) {
      const start = Math.floor(k * beat * sr);
      const f = k === 0 ? 1760 : 1320;
      for (let i = 0; i < 0.05 * sr; i++) out[start + i] += 0.35 * Math.sin(2 * Math.PI * f * i / sr) * Math.exp(-i / sr / 0.012);
    }
    return out;
  };

  // Stereo impulse response: decaying noise that darkens over time, normalised to unit energy per channel.
  A.makeIR = (sr, decay, predelay, damp, seed) => {
    const tailLen = Math.min(decay * 1.25, 9) + 0.05;
    const len = Math.floor(sr * (predelay + tailLen));
    const L = new Float32Array(len); const R = new Float32Array(len);
    const r = rng(seed || 3);
    const pd = Math.floor(predelay * sr);
    let lpL = 0; let lpR = 0;
    for (let i = pd; i < len; i++) {
      const t = (i - pd) / sr;
      const env = Math.exp(-6.907755 * t / decay);
      const a = Math.min(0.96, 0.02 + damp * 0.94 * Math.min(1, t / Math.max(0.05, decay * 0.5)));
      const comp = 1 / Math.sqrt((1 - a) / (1 + a));
      lpL = lpL * a + (r() * 2 - 1) * (1 - a);
      lpR = lpR * a + (r() * 2 - 1) * (1 - a);
      L[i] = lpL * comp * env; R[i] = lpR * comp * env;
    }
    let eL = 0; let eR = 0;
    for (let i = 0; i < len; i++) { eL += L[i] * L[i]; eR += R[i] * R[i]; }
    const gL = 1 / Math.sqrt(eL || 1); const gR = 1 / Math.sqrt(eR || 1);
    for (let i = 0; i < len; i++) { L[i] *= gL; R[i] *= gR; }
    return [L, R];
  };

  // ---------------------------------------------------------------------------
  // The material library: every simulated artist, take and instrument part.
  // ---------------------------------------------------------------------------
  const CH = { C: [48, 52, 55, 60, 64, 67], Am: [45, 52, 57, 60, 64], F: [41, 48, 53, 57, 60, 65], G: [43, 47, 50, 55, 59, 67] };
  const strumBars = (bpm, chords, pattern) => {
    const beat = 60 / bpm;
    const out = [];
    chords.forEach((c, b) => (pattern || [0, 1, 1.5, 2, 3]).forEach((p, i) => out.push({ t: (b * 4 + p) * beat, notes: CH[c], a: i === 0 ? 1 : 0.7, len: 1.2 })));
    return out;
  };

  A.lib = {
    // The visiting singer, Juniper Hale.
    juniperNotes: () => A.phrase('64o1 67o1 69u1 67e1 64a3 -1 62e1 64o1 67a2.5', 92, 0.15),
    juniper: (sr) => A.synthVocal(sr, A.lib.juniperNotes()),
    // A short phrase that stops dead, so a reverb tail is easy to hear.
    shortNotes: () => A.phrase('67a1 69o1 72a1.6', 92, 0.1),
    // Two guitar strums that stop, so a reverb tail is easy to hear (Reverb Rooms, replay).
    strumEnd: 2.05,
    strums: (sr) => A.synthGuitar(sr, [{ t: 0.1, notes: [48, 52, 55, 60, 64, 67], a: 1, len: 1.0 }, { t: 0.95, notes: [45, 52, 57, 60, 64], a: 0.85, len: 1.1 }], 5),
    short: (sr) => A.synthVocal(sr, A.lib.shortNotes(), { tail: 3.5 }),
    // Echo Courier: a call, a gap, then the next phrase.
    callNotes: () => A.phrase('67a0.5 69e0.5 72o1 -3 72a0.5 69e0.5 67o1', 92, 0.1),
    call: (sr) => A.synthVocal(sr, A.lib.callNotes(), { tail: 2 }),
    // Compression Coach: one uneven performance (loud, soft, loud, very soft).
    unevenNotes: () => [].concat(
      A.phrase('62a1 64e1 65o1 67a1', 96, 0.1, { a: 1 }),
      A.phrase('67a1 65e1 64o1 62a1', 96, 0.1 + 4 * 0.625, { a: 0.3 }),
      A.phrase('64a1 65e1 67o1 69a1', 96, 0.1 + 8 * 0.625, { a: 0.85 }),
      A.phrase('69a1 67e1 65o1 64a1', 96, 0.1 + 12 * 0.625, { a: 0.22 })),
    unevenLines: () => [0, 1, 2, 3].map((i) => [0.1 + i * 4 * 0.625, 0.1 + i * 4 * 0.625 + 4 * 0.625 * 0.92]),
    uneven: (sr) => A.synthVocal(sr, A.lib.unevenNotes(), { vib: 0.2 }),
    // Take Two! — three lines; each simulated take has a different flaw.
    takeLines: ['60o1 62o1 64a2', '64e1 65e1 67a2', '67o1 65e1 64a1 60u1'],
    takeBpm: 110,
    takeNotes(which) {
      const beat = 60 / A.lib.takeBpm;
      const notes = [];
      A.lib.takeLines.forEach((spec, li) => {
        const t0 = 0.1 + li * 5 * beat;
        let ns = A.phrase(spec, A.lib.takeBpm, t0, { line: li });
        if (which === 1 && li === 1) ns = ns.map((n) => Object.assign(n, { c: 65 }));
        if (which === 2 && li === 2) ns = ns.map((n, i) => Object.assign(n, i === 1 ? { c: -90, cough: true } : {}));
        if (which === 2) ns = ns.map((n) => Object.assign(n, { t: n.t + 0.02 }));
        notes.push(...ns);
      });
      return notes;
    },
    takeLineSpan(li) { const beat = 60 / A.lib.takeBpm; const t0 = 0.1 + li * 5 * beat; return [t0, t0 + 4 * beat]; },
    take: (which) => (sr) => A.synthVocal(sr, A.lib.takeNotes(which), { seed: 20 + which, vib: which === 1 ? 0.45 : 0.3 }),
    guitar: (sr) => A.synthGuitar(sr, strumBars(92, ['C', 'Am', 'F', 'G']), 4 * 4 * 60 / 92 + 1.5),
    keysNotes: () => {
      const beat = 60 / 92;
      const mel = [72, 74, 76, 79, 76, 74, 72, 74, 76, 77, 76, 74, 72, 71, 72, 74];
      return mel.map((m, i) => ({ t: i * beat, d: beat * 0.8, m, a: 0.9 }));
    },
    keys: (sr) => A.synthKeys(sr, A.lib.keysNotes(), 16 * 60 / 92 + 1),
    drumPat: { kick: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0], snare: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1] },
    drums: (sr) => A.synthDrums(sr, A.lib.drumPat, 92, 4),
    bass: (sr) => {
      const beat = 60 / 92;
      const roots = [36, 33, 41, 43];
      const notes = [];
      roots.forEach((m, b) => [0, 1.5, 2, 3].forEach((p) => notes.push({ t: (b * 4 + p) * beat, d: beat * 0.45, m })));
      return A.synthBass(sr, notes, 16 * beat + 0.5);
    },
    hvac: (sr) => A.synthHvac(sr, 7),
    BAR4: 16 * 60 / 92,
    maraNotes: () => A.phrase('67o1 69o1 72a2 69e1 67o1 64a2 -1 65e1 67o1 69a1 67e1 64o3', 92, 0),
    mara: (sr) => A.synthVocal(sr, A.lib.maraNotes(), { seed: 31, tail: 0.3 }),
    click: (bpm) => (sr) => A.synthClicks(sr, 4, bpm),
  };

  // ---------------------------------------------------------------------------
  // Context, mix bus and listening volume
  // ---------------------------------------------------------------------------
  A.start = () => {
    // Any state but running (iOS Safari uses 'interrupted' after a call, Siri or backgrounding) gets a resume.
    if (A.ctx) { if (A.ctx.state !== 'running' && A.ctx.state !== 'closed') A.resume(); return A.ctx; }
    try {
      // iPhone: play through the ringer/silent switch like a music app (Safari 17+).
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older Safari */ }
      const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
      A.ctx = new Ctx();
    } catch (e) { A.failed = 'This browser could not start audio: ' + e.message; return null; }
    const ctx = A.ctx;
    A.mixIn = ctx.createGain();
    A.splitter = ctx.createChannelSplitter(2);
    A.anL = ctx.createAnalyser(); A.anR = ctx.createAnalyser();
    A.anL.fftSize = 1024; A.anR.fftSize = 1024;
    A.listen = ctx.createGain();
    A.listen.gain.value = A.listenVolume;
    A.mixIn.connect(A.splitter);
    A.splitter.connect(A.anL, 0); A.splitter.connect(A.anR, 1);
    A.mixIn.connect(A.listen);
    A.listen.connect(ctx.destination);
    A.sink = ctx.createGain(); A.sink.gain.value = 0; A.sink.connect(ctx.destination);
    A.anL.connect(A.sink); A.anR.connect(A.sink);
    if (ctx.state === 'suspended') A.resume();
    try { ctx.addEventListener('statechange', () => S.bus.emit('audio:state', { state: ctx.state })); } catch (e) { /* older Safari */ }
    S.bus.emit('audio:ready');
    setTimeout(A.warmUp, 600);
    return ctx;
  };
  // Resume quietly: older Safari returns no promise, and a refused resume just waits for the next tap.
  A.resume = () => {
    if (!A.ctx) return;
    try { const pr = A.ctx.resume(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) { /* waits for a tap */ }
  };
  A.running = () => Boolean(A.ctx && A.ctx.state === 'running');
  // Prepare every artist's take and instrument part in idle moments, one at a time, so the first
  // press of Play never waits for synthesis (most noticeable on phones).
  A.warmUp = () => {
    if (!A.ctx || A._warmQueue) return;
    const L = A.lib;
    A._warmQueue = [['juniper', L.juniper], ['guitar', L.guitar], ['drums', L.drums], ['bass', L.bass], ['short', L.short], ['call', L.call],
      ['uneven', L.uneven], ['keys', L.keys], ['hvac', L.hvac], ['mara', L.mara], ['take1', L.take(1)], ['take2', L.take(2)]];
    const idle = globalThis.requestIdleCallback || ((fn) => setTimeout(() => fn({ timeRemaining: () => 50 }), 120));
    let waitedSince = 0;
    const step = () => {
      if (!A._warmQueue.length) return;
      // While sound plays, hold back so the meters stay smooth, but after 3 seconds of waiting prepare one
      // part anyway (the sound already playing is not affected), so a player who keeps Play looping still
      // gets the rest of the library ready.
      if (A.anyPlaying()) {
        const now = Date.now();
        if (!waitedSince) waitedSince = now;
        if (now - waitedSince < 3000) { setTimeout(() => idle(step), 400); return; }
      }
      waitedSince = 0;
      const [key, fn] = A._warmQueue.shift();
      A.data(key, A.ctx.sampleRate, fn);
      idle(step, { timeout: 1500 });
    };
    idle(step, { timeout: 1500 });
  };

  // Interface sounds: patch clicks, checklist chimes, a wrap-up jingle. They go straight to the
  // listening volume, after the mix meters, so they never count in a mix or a score.
  A.sfxOn = true;
  A.sfx = (name) => {
    if (!A.sfxOn || !A.ctx || A.ctx.state !== 'running') return;
    const ctx = A.ctx, t = ctx.currentTime + 0.01, out = ctx.createGain();
    out.gain.value = 0.22; out.connect(A.listen);
    const tone = (type, f0, f1, t0, dur, peak) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
    };
    if (name === 'plug') { tone('square', 1800, 900, t, 0.03, 0.25); tone('sine', 140, 80, t, 0.09, 0.6); }
    else if (name === 'unplug') { tone('sine', 300, 900, t, 0.07, 0.4); }
    else if (name === 'reject') { tone('square', 160, 150, t, 0.12, 0.18); tone('square', 120, 110, t + 0.13, 0.14, 0.18); }
    else if (name === 'tick') { tone('sine', 1320, 0, t, 0.18, 0.35); tone('sine', 1760, 0, t + 0.07, 0.25, 0.3); }
    else if (name === 'wrap') { [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, 0, t + i * 0.09, 0.35, 0.4)); }
    else if (name === 'reward') { [1568, 2093, 2637].forEach((f, i) => tone('sine', f, 0, t + i * 0.06, 0.3, 0.2)); }
    setTimeout(() => { try { out.disconnect(); } catch (e) { /* gone */ } }, 1500);
  };

  // Listening volume: what reaches your speakers. It is never read by meters or scoring.
  A.setListenVolume = (v) => {
    A.listenVolume = clamp(v, 0, 1);
    if (A.listen) A.listen.gain.setTargetAtTime(A.listenVolume, A.ctx.currentTime, 0.02);
  };

  const readLevel = (an) => {
    if (!an) return -90;
    const d = (an._buf && an._buf.length === an.fftSize) ? an._buf : (an._buf = new Float32Array(an.fftSize));
    an.getFloatTimeDomainData(d);
    let s = 0;
    for (let i = 0; i < d.length; i++) s += d[i] * d[i];
    return Math.max(-90, linToDb(Math.sqrt(s / d.length)));
  };
  A.mixLevels = () => [readLevel(A.anL), readLevel(A.anR)];
  // Tap any node with an analyser (kept alive through a silent sink). Returns () => dBFS.
  A.tap = (node) => {
    const an = node.context.createAnalyser();
    an.fftSize = 1024;
    node.connect(an);
    if (A.sink && node.context === A.ctx) an.connect(A.sink);
    const fn = () => readLevel(an);
    fn.analyser = an;
    return fn;
  };
  A.levelOf = readLevel;

  // ---------------------------------------------------------------------------
  // Effect builders (work on live and offline contexts)
  // ---------------------------------------------------------------------------
  const irCache = lru(8);
  A.cacheSizes = () => ({ data: dataCache.size, ir: irCache.size });
  A.irBuffer = (ctx, decay, predelay, damp) => {
    const key = [decay.toFixed(2), predelay.toFixed(3), damp.toFixed(2), ctx.sampleRate].join('|');
    let d = irCache.get(key);
    if (!d) { d = A.makeIR(ctx.sampleRate, decay, predelay, damp, 3); irCache.set(key, d); }
    const buf = ctx.createBuffer(2, d[0].length, ctx.sampleRate);
    buf.copyToChannel(d[0], 0); buf.copyToChannel(d[1], 1);
    return buf;
  };

  A.fx = {
    // Convolution reverb with equal-power dry/wet. p: {decay, predelay, damp, mix}
    reverb(ctx, p) {
      const input = ctx.createGain(); const out = ctx.createGain();
      const dry = ctx.createGain(); const wet = ctx.createGain();
      let conv = null; let key = '';
      input.connect(dry); dry.connect(out); wet.connect(out);
      const set = (q) => {
        p = Object.assign({}, p, q);
        const k = [Number(p.decay).toFixed(2), Number(p.predelay).toFixed(3), Number(p.damp).toFixed(2)].join('|'); // pre-delay moves in 5 ms steps
        if (k !== key) {
          key = k;
          if (conv) { input.disconnect(conv); conv.disconnect(); }
          conv = ctx.createConvolver(); conv.normalize = false;
          conv.buffer = A.irBuffer(ctx, p.decay, p.predelay, p.damp);
          input.connect(conv); conv.connect(wet);
        }
        const mix = clamp(p.mix, 0, 1);
        const now = ctx.currentTime;
        dry.gain.setTargetAtTime(p.dryOff ? 0 : Math.cos(mix * Math.PI / 2), now, 0.01);
        wet.gain.setTargetAtTime(p.bypass ? 0 : Math.sin(mix * Math.PI / 2) * 0.9, now, 0.01);
      };
      set(p);
      return { input, out, set };
    },
    // Feedback echo with a gentle filter in the loop. p: {time, feedback, mix}
    delay(ctx, p) {
      const input = ctx.createGain(); const out = ctx.createGain();
      const dry = ctx.createGain(); const wet = ctx.createGain();
      const d = ctx.createDelay(2.5); const fb = ctx.createGain(); const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.value = 5000;
      input.connect(dry); dry.connect(out);
      input.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(out);
      const set = (q) => {
        p = Object.assign({}, p, q);
        const now = ctx.currentTime;
        d.delayTime.setTargetAtTime(clamp(p.time, 0.001, 2.4), now, 0.02);
        fb.gain.setTargetAtTime(clamp(p.feedback, 0, 0.95), now, 0.01);
        wet.gain.setTargetAtTime(p.bypass ? 0 : clamp(p.mix, 0, 1), now, 0.01);
        dry.gain.setTargetAtTime(p.dryOff ? 0 : 1, now, 0.01);
      };
      set(p);
      return { input, out, set };
    },
    // Flanger: a short delay swept by an LFO, mixed back with the dry signal. p: {depth, rate, feedback, mix}
    flanger(ctx, p, t0) {
      const input = ctx.createGain(); const out = ctx.createGain();
      const dry = ctx.createGain(); const wet = ctx.createGain();
      const d = ctx.createDelay(0.05); const fb = ctx.createGain();
      const lfo = ctx.createOscillator(); const depth = ctx.createGain();
      lfo.type = 'sine';
      d.delayTime.value = 0.0032;
      lfo.connect(depth); depth.connect(d.delayTime);
      input.connect(dry); dry.connect(out);
      input.connect(d); d.connect(fb); fb.connect(d); d.connect(wet); wet.connect(out);
      lfo.start(t0 || 0);
      const set = (q) => {
        p = Object.assign({}, p, q);
        const now = ctx.currentTime;
        lfo.frequency.setTargetAtTime(clamp(p.rate, 0.02, 5), now, 0.02);
        depth.gain.setTargetAtTime(clamp(p.depth, 0, 1) * 0.0029, now, 0.02);
        fb.gain.setTargetAtTime(clamp(p.feedback, 0, 0.9), now, 0.02);
        wet.gain.setTargetAtTime(p.bypass ? 0 : clamp(p.mix, 0, 1), now, 0.01);
        dry.gain.setTargetAtTime(1, now, 0.01);
      };
      set(p);
      return { input, out, set, sources: [lfo], lfo };
    },
    // Compressor with a separately gain-matched bypass path. p: {threshold, ratio, attack, release, bypass, matchGain}
    comp(ctx, p) {
      const input = ctx.createGain(); const out = ctx.createGain();
      const c = ctx.createDynamicsCompressor(); const on = ctx.createGain(); const off = ctx.createGain();
      c.knee.value = 6;
      input.connect(c); c.connect(on); on.connect(out);
      input.connect(off); off.connect(out);
      const set = (q) => {
        p = Object.assign({}, p, q);
        const now = ctx.currentTime;
        c.threshold.setValueAtTime(clamp(p.threshold, -60, 0), now);
        c.ratio.setValueAtTime(clamp(p.ratio, 1, 20), now);
        c.attack.setValueAtTime(clamp(p.attack, 0, 1), now);
        c.release.setValueAtTime(clamp(p.release, 0.01, 1), now);
        on.gain.setTargetAtTime(p.bypass ? 0 : 1, now, 0.005);
        off.gain.setTargetAtTime(p.bypass ? (p.matchGain || 1) : 0, now, 0.005);
      };
      set(p);
      return { input, out, set, node: c, reduction: () => (typeof c.reduction === 'number' ? c.reduction : (c.reduction && c.reduction.value) || 0) };
    },
    // One channel strip: trim → EQ band → pan → fader (+ mute). p: {gain(dB), pan, eqFreq, eqGain, mute}
    strip(ctx, p) {
      const input = ctx.createGain(); const eq = ctx.createBiquadFilter(); const pan = ctx.createStereoPanner(); const fader = ctx.createGain();
      eq.type = 'peaking'; eq.Q.value = 1.1;
      input.connect(eq); eq.connect(pan); pan.connect(fader);
      const set = (q) => {
        p = Object.assign({}, p, q);
        const now = ctx.currentTime;
        eq.frequency.setValueAtTime(p.eqFreq || 1000, now);
        eq.gain.setTargetAtTime(p.eqGain || 0, now, 0.01);
        pan.pan.setTargetAtTime(clamp(p.pan || 0, -1, 1), now, 0.01);
        fader.gain.setTargetAtTime(p.mute ? 0 : dbToLin(p.gain || 0), now, 0.01);
      };
      set(p);
      return { input, out: fader, set, eq, pan };
    },
    // Microphone placement model: distance (m) and angle off the front of the source (degrees).
    mic(ctx, p) {
      const input = ctx.createGain(); const out = ctx.createGain();
      const prox = ctx.createBiquadFilter(); prox.type = 'lowshelf'; prox.frequency.value = 220;
      const axis = ctx.createBiquadFilter(); axis.type = 'lowpass'; axis.Q.value = 0.5;
      const direct = ctx.createGain(); const roomSend = ctx.createGain();
      const room = ctx.createConvolver(); room.normalize = false; room.buffer = A.irBuffer(ctx, 1.1, 0.012, 0.35);
      input.connect(prox); prox.connect(axis); axis.connect(direct); direct.connect(out);
      input.connect(roomSend); roomSend.connect(room); room.connect(out);
      const set = (q) => {
        p = Object.assign({}, p, q);
        const m = A.micModel(p.dist, p.angle);
        const now = ctx.currentTime;
        prox.gain.setTargetAtTime(m.proximityDb, now, 0.02);
        axis.frequency.setTargetAtTime(m.cutoff, now, 0.02);
        direct.gain.setTargetAtTime(m.direct, now, 0.02);
        roomSend.gain.setTargetAtTime(m.room, now, 0.02);
      };
      set(p);
      return { input, out, set };
    },
  };

  // The numbers behind the mic placement model, shared by audio, meters and scoring.
  A.micModel = (dist, angle) => {
    const d = Math.max(0.05, dist);
    const a = Math.abs(angle) % 360;
    const off = a > 180 ? 360 - a : a;
    const direct = clamp(0.35 / d, 0.04, 2.2);
    const proximityDb = d < 0.4 ? 14 * (0.4 - d) / 0.35 : 0;
    const cutoff = off <= 30 ? 14000 : off <= 60 ? 7000 : off <= 90 ? 3800 : off <= 135 ? 2200 : 1300;
    const room = 0.28;
    return { direct, proximityDb, cutoff, room, directToRoomDb: linToDb(direct / room), off };
  };

  // ---------------------------------------------------------------------------
  // Players: one sound at a time per player, with a click-free stop.
  // build(ctx, t0) must return { out, sources:[], dur, set?, nodes? }
  // ---------------------------------------------------------------------------
  const allPlayers = new Set();
  A.player = (name) => {
    let cur = null, disposed = false;
    const p = {
      name,
      get playing() { return Boolean(cur); },
      get graph() { return cur && cur.g; },
      play(build, opts) {
        if (disposed) return null;
        const ctx = A.start();
        if (!ctx) return null;
        p.stop(true);
        const o = opts || {};
        const t0 = ctx.currentTime + 0.04;
        const g = build(ctx, t0);
        const fade = ctx.createGain();
        g.out.connect(fade); fade.connect(o.dest || A.mixIn);
        const me = { g, fade, started: t0 };
        cur = me;
        const total = (g.dur || 1) + (g.tail || 0);
        me.timer = setTimeout(() => { if (cur === me) { p.stop(); if (o.onEnd) o.onEnd(); } }, total * 1000 + 80);
        if (g.sourceEnd !== undefined && o.onSourceEnd) me.timer2 = setTimeout(() => { if (cur === me) o.onSourceEnd(); }, (g.sourceEnd) * 1000 + 40);
        S.bus.emit('audio:play', { player: name });
        return me;
      },
      stop(quiet) {
        if (!cur) return;
        const me = cur; cur = null;
        clearTimeout(me.timer); clearTimeout(me.timer2);
        const ctx = A.ctx;
        const now = ctx.currentTime;
        me.fade.gain.setTargetAtTime(0, now, 0.015);
        setTimeout(() => {
          (me.g.sources || []).forEach((s) => { try { s.stop(); } catch (e) { /* already stopped */ } });
          try { me.fade.disconnect(); } catch (e) { /* gone */ }
        }, 90);
        if (!quiet) S.bus.emit('audio:stop', { player: name });
      },
      elapsed() { return cur && A.ctx ? A.ctx.currentTime - cur.started : 0; },
      // Stop and forget this player (called when its screen is left, so players don't pile up).
      dispose() { disposed = true; p.stop(true); allPlayers.delete(p); },
    };
    allPlayers.add(p);
    return p;
  };
  A.stopAll = () => allPlayers.forEach((p) => p.stop());
  A.anyPlaying = () => Array.from(allPlayers).some((p) => p.playing);

  // A buffer source helper used by most builders.
  A.src = (ctx, key, fn, t0, opts) => {
    const s = ctx.createBufferSource();
    s.buffer = opts && opts.len ? A.bufferLen(ctx, key, fn, opts.len) : A.buffer(ctx, key, fn);
    if (opts && opts.loop) s.loop = true;
    s.start(t0 || 0, (opts && opts.offset) || 0);
    return s;
  };

  // ---------------------------------------------------------------------------
  // Offline rendering and measurement (used for fingerprints and scoring)
  // ---------------------------------------------------------------------------
  A.render = async (build, dur, sr) => {
    const rate = sr || 44100;
    const OC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    const oc = new OC(2, Math.ceil(dur * rate), rate);
    const g = build(oc, 0);
    g.out.connect(oc.destination);
    return oc.startRendering();
  };
  A.rmsDb = (buf, t0, t1) => {
    const sr = buf.sampleRate;
    const a = Math.max(0, Math.floor((t0 || 0) * sr));
    const b = Math.min(buf.length, Math.floor((t1 === undefined ? buf.duration : t1) * sr));
    let s = 0; let n = 0;
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const d = buf.getChannelData(c);
      for (let i = a; i < b; i++) { s += d[i] * d[i]; n++; }
    }
    return n ? linToDb(Math.sqrt(s / n)) : -180;
  };
  A.fingerprint = (buf) => {
    const parts = [];
    for (let c = 0; c < buf.numberOfChannels; c++) parts.push(S.util.hashFloats(buf.getChannelData(c), 7));
    return parts.join('');
  };

  // Waveform peaks for drawing: returns n values 0..1
  A.peaks = (data, n) => {
    const out = new Array(n).fill(0);
    const per = Math.max(1, Math.floor(data.length / n));
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = i * per; j < (i + 1) * per && j < data.length; j++) m = Math.max(m, Math.abs(data[j]));
      out[i] = m;
    }
    return out;
  };
})(globalThis.RC || (globalThis.RC = {}));

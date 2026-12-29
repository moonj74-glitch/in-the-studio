/* In the Studio — F2: the 8-TRACK CONSOLE.
   Eight channel strips (synthesized loop or imported audio file per track, gain/pan/EQ/
   reverb-send/mute) into one stereo bus with a master fader, a level meter and an
   effects rack. Sessions save through the studio save slice like every other screen.
   Plain-script IIFE under RC.studio, same style as the other studio modules.
   No microphone, no network, no AudioWorklet: native Web Audio nodes only, so the
   screen also works when index.html is opened from file://.
   REGISTERED BY THE PARENT: add <script src="studio/16-console8.js"></script> to
   index.html (after 20-studio-extras.js) and 'studio/16-console8.js' to sw.js FILES. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, clear } = S;
  const { clamp, clone, dbToLin, uid } = S.util;
  const A = S.audio;
  const ui = S.ui;
  const C8 = S.console8 = {};

  const N_TRACKS = 8;
  const trackKey = (i) => 'track' + (i + 1);
  const TRACK_LABEL = (i) => 'Track ' + (i + 1);
  const pct = (v) => Math.round(v * 100) + '%';
  const db = (v) => (v > 0 ? '+' : '') + v + ' dB';
  const num = (v, d) => (Number.isFinite(v) ? v : d);

  // Synthesized loop material from A.lib. len 'BAR4' trims/pads to one 4-bar loop so
  // band parts loop together (same as the mixer); null loops the whole buffer (vocals).
  const LOOPS = {
    mara: { label: 'Mara vocal', len: null },
    juniper: { label: 'Juniper vocal', len: null },
    guitar: { label: 'Guitar', len: 'BAR4' },
    bass: { label: 'Bass', len: 'BAR4' },
    drums: { label: 'Drums', len: 'BAR4' },
    keys: { label: 'Keys', len: 'BAR4' },
  };
  const LOOP_KEYS = Object.keys(LOOPS);
  const EQ_FREQS = [250, 500, 1000, 2000, 4000];
  const nearestEq = (f) => EQ_FREQS.reduce((a, b) => (Math.abs(b - f) < Math.abs(a - f) ? b : a));

  // ---------------------------------------------------------------------------
  // Effects rack plugin point.
  // S.console8.registerRackEffect(id, factory, opts) — factory(ctx) must return
  // { input, out, set(params) }. The rack wires input/out into the stereo-bus chain
  // and handles on/off itself with a dry/wet wrapper, so factories only implement
  // the effect. set(params) is called once right after factory(ctx) and on every
  // knob change; params always contains every key of opts.defaults (plus `on`).
  // The four native A.fx effects below are registered through this same path.
  // ---------------------------------------------------------------------------
  const RACK_DEFS = new Map();
  const RACK_ORDER = [];
  C8.registerRackEffect = (id, factory, opts) => {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(id)) throw new Error('console8.registerRackEffect: id must be lowercase letters/digits/dashes');
    if (typeof factory !== 'function') throw new Error('console8.registerRackEffect: factory must be a function (ctx) => {input, out, set}');
    const o = opts || {};
    if (!RACK_DEFS.has(id)) RACK_ORDER.push(id);
    RACK_DEFS.set(id, {
      id,
      factory,
      label: o.label || id,
      defaults: Object.assign({ on: false }, o.defaults || {}),
      controls: Array.isArray(o.controls) ? o.controls : [],
    });
    return C8;
  };
  C8.rackIds = () => RACK_ORDER.slice();

  C8.registerRackEffect('reverb', (ctx) => A.fx.reverb(ctx, { decay: 1.8, predelay: 0.02, damp: 0.4, mix: 0.35 }), {
    label: 'Reverb',
    defaults: { on: false, decay: 1.8, predelay: 0.02, damp: 0.4, mix: 0.35 },
    controls: [
      { key: 'decay', label: 'Decay', min: 0.2, max: 8, step: 0.1, fmt: (v) => v.toFixed(1) + ' s' },
      { key: 'mix', label: 'Mix', min: 0, max: 1, step: 0.05, fmt: pct },
    ],
  });
  C8.registerRackEffect('delay', (ctx) => A.fx.delay(ctx, { time: 0.33, feedback: 0.3, mix: 0.5 }), {
    label: 'Delay',
    defaults: { on: false, time: 0.33, feedback: 0.3, mix: 0.5 },
    controls: [
      { key: 'time', label: 'Time', min: 0.05, max: 1.2, step: 0.01, fmt: (v) => Math.round(v * 1000) + ' ms' },
      { key: 'feedback', label: 'Feedback', min: 0, max: 0.9, step: 0.05, fmt: pct },
    ],
  });
  C8.registerRackEffect('flanger', (ctx) => A.fx.flanger(ctx, { depth: 0.6, rate: 0.3, feedback: 0.5, mix: 0.5 }), {
    label: 'Flanger',
    defaults: { on: false, depth: 0.6, rate: 0.3, feedback: 0.5, mix: 0.5 },
    controls: [
      { key: 'depth', label: 'Depth', min: 0, max: 1, step: 0.05, fmt: pct },
      { key: 'rate', label: 'Rate', min: 0.05, max: 2, step: 0.05, fmt: (v) => v.toFixed(2) + ' Hz' },
    ],
  });
  C8.registerRackEffect('comp', (ctx) => A.fx.comp(ctx, { threshold: -24, ratio: 4, attack: 0.01, release: 0.2 }), {
    label: 'Compressor',
    defaults: { on: false, threshold: -24, ratio: 4, attack: 0.01, release: 0.2 },
    controls: [
      { key: 'threshold', label: 'Threshold', min: -50, max: 0, step: 1, fmt: (v) => v + ' dB' },
      { key: 'ratio', label: 'Ratio', min: 1, max: 20, step: 0.5, fmt: (v) => v + ':1' },
    ],
  });

  // ---------------------------------------------------------------------------
  // Pure state normalization, serialize / apply / validateSession.
  // A track source is {type:'none'} | {type:'loop', key} | {type:'import', name}.
  // Imported AudioBuffers live on state.tracks[i].buffer and are NEVER serialized.
  // ---------------------------------------------------------------------------
  function normSource(src) {
    if (!src || typeof src !== 'object') return { type: 'none' };
    if (src.type === 'loop' && LOOP_KEYS.includes(src.key)) return { type: 'loop', key: src.key };
    if (src.type === 'import' && typeof src.name === 'string' && src.name.length > 0 && src.name.length <= 200) return { type: 'import', name: src.name };
    return { type: 'none' };
  }
  function normTrack(t) {
    const x = t && typeof t === 'object' ? t : {};
    return {
      source: normSource(x.source),
      gain: clamp(num(x.gain, 0), -40, 12),
      pan: clamp(num(x.pan, 0), -1, 1),
      eqFreq: clamp(num(x.eqFreq, 1000), 60, 12000),
      eqGain: clamp(num(x.eqGain, 0), -12, 12),
      rev: clamp(num(x.rev, 0), 0, 1),
      mute: x.mute === true,
    };
  }
  function normRackParams(id, p) {
    const def = RACK_DEFS.get(id);
    const base = def ? def.defaults : { on: false };
    const src = p && typeof p === 'object' && !Array.isArray(p) ? p : {};
    const out = { on: src.on === true };
    Object.keys(base).forEach((k) => {
      if (k === 'on') return;
      const c = def ? def.controls.find((x) => x.key === k) : null;
      const v = num(src[k], base[k]);
      out[k] = c ? clamp(v, c.min, c.max) : v;
    });
    // carry extra plain params (custom effects may serialize more than their knobs)
    Object.entries(src).forEach(([k, v]) => {
      if (k === 'on' || k in out) return;
      if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
      else if (typeof v === 'string' || typeof v === 'boolean') out[k] = v;
    });
    return out;
  }

  // serialize(state) -> { mix: {channels:{track1..8}, master}, console: {tracks:[{source}], rack} }
  // Pure: reads only plain fields; AudioBuffers and DOM are ignored.
  C8.serialize = (state) => {
    const st = state || {};
    const tracks = [];
    for (let i = 0; i < N_TRACKS; i++) tracks.push(normTrack((st.tracks || [])[i]));
    const channels = {};
    tracks.forEach((t, i) => {
      channels[trackKey(i)] = { gain: t.gain, pan: t.pan, eqFreq: t.eqFreq, eqGain: t.eqGain, rev: t.rev, mute: t.mute };
    });
    const rack = {};
    RACK_ORDER.forEach((id) => { rack[id] = normRackParams(id, (st.rack || {})[id]); });
    return {
      mix: { channels, master: clamp(num(st.master, 0), -24, 6) },
      console: { tracks: tracks.map((t) => ({ source: t.source })), rack },
    };
  };

  // apply(session, ctx) -> fresh console state from a session's mix + console payload.
  // Pure-ish: ctx is accepted for the documented signature but not needed today.
  C8.apply = (session, ctx) => {
    const s = session || {};
    const mix = s.mix && typeof s.mix === 'object' ? s.mix : {};
    const con = s.console && typeof s.console === 'object' ? s.console : {};
    const channels = mix.channels && typeof mix.channels === 'object' ? mix.channels : {};
    const conTracks = Array.isArray(con.tracks) ? con.tracks : [];
    const tracks = [];
    for (let i = 0; i < N_TRACKS; i++) {
      const t = normTrack(channels[trackKey(i)]);
      t.source = normSource(conTracks[i] && conTracks[i].source);
      tracks.push(t);
    }
    const rack = {};
    RACK_ORDER.forEach((id) => { rack[id] = normRackParams(id, (con.rack || {})[id]); });
    return { tracks, master: clamp(num(mix.master, 0), -24, 6), rack };
  };

  // validateSession(raw) -> {ok, session} — the console8 branch the parent wires into
  // save.check (see report): kind/id/title/mix shape checked, everything else normalized.
  C8.validateSession = (s) => {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return { ok: false, error: 'not an object' };
    if (s.kind !== 'console8') return { ok: false, error: 'wrong kind' };
    if (typeof s.id !== 'string' || !s.id || s.id.length > 80) return { ok: false, error: 'bad id' };
    if (typeof s.title !== 'string' || s.title.length > 80) return { ok: false, error: 'bad title' };
    if (!s.mix || typeof s.mix !== 'object' || !s.mix.channels || typeof s.mix.channels !== 'object') return { ok: false, error: 'bad mix' };
    const payload = C8.serialize(C8.apply(s));
    const now = Date.now();
    return {
      ok: true,
      session: {
        id: s.id,
        kind: 'console8',
        title: s.title,
        createdAt: Number.isFinite(s.createdAt) && s.createdAt >= 0 ? s.createdAt : now,
        updatedAt: Number.isFinite(s.updatedAt) && s.updatedAt >= 0 ? s.updatedAt : now,
        source: null,
        song: null,
        take: null,
        mix: payload.mix,
        console: payload.console,
      },
    };
  };

  // ---------------------------------------------------------------------------
  // Live state and transport
  // ---------------------------------------------------------------------------
  let state = C8.apply({});
  let live = null;
  let editingId = null;
  let editingTitle = '';
  let saveStatus = '';
  let rerender = () => {};
  C8.resetDraft = () => {
    state = C8.apply({});
    editingId = null;
    editingTitle = saveStatus = '';
  };

  C8.getState = () => clone(state);
  C8.isPlaying = () => Boolean(live);
  C8.level = () => (live ? Math.max(live.readL(), live.readR()) : -90);
  C8.levels = () => (live ? [live.readL(), live.readR()] : [-90, -90]);

  function loopBuffer(ctx, key) {
    const def = LOOPS[key];
    if (!def || typeof A.lib[key] !== 'function') return null;
    return def.len === 'BAR4' ? A.bufferLen(ctx, key, A.lib[key], A.lib.BAR4) : A.buffer(ctx, key, A.lib[key]);
  }
  function bufferFor(ctx, t) {
    if (!t || !t.source) return null;
    if (t.source.type === 'loop') return loopBuffer(ctx, t.source.key);
    if (t.source.type === 'import') return t.buffer || null;
    return null;
  }
  function effectParams(p) {
    const q = Object.assign({}, p);
    delete q.on;
    return q;
  }
  // Rack params for an id, lazily defaulted (covers effects registered after the
  // current state was created, e.g. a parent plugging in a DSP core mid-session).
  function rackParams(id) {
    if (!state.rack[id]) state.rack[id] = normRackParams(id, null);
    return state.rack[id];
  }

  function buildGraph(ctx, t0) {
    const bus = ctx.createGain();
    const master = ctx.createGain();
    const fade = ctx.createGain();
    const rackLive = {};
    let cur = bus;
    RACK_ORDER.forEach((id) => {
      const def = RACK_DEFS.get(id);
      const params = rackParams(id);
      let inst = null;
      try { inst = def.factory(ctx); } catch (e) { console.error('[console8] rack factory failed for ' + id, e); return; }
      if (!inst || !inst.input || !inst.out) return;
      const inG = ctx.createGain(); const outG = ctx.createGain();
      const wet = ctx.createGain(); const dry = ctx.createGain();
      cur.connect(inG);
      inG.connect(inst.input);
      inst.out.connect(wet); wet.connect(outG);
      inG.connect(dry); dry.connect(outG);
      try { inst.set(effectParams(params)); } catch (e) { console.error('[console8] rack set failed for ' + id, e); }
      wet.gain.value = params.on ? 1 : 0;
      dry.gain.value = params.on ? 0 : 1;
      cur = outG;
      rackLive[id] = { inst, inG, outG, wet, dry };
    });
    cur.connect(master);
    master.gain.value = dbToLin(state.master);
    master.connect(fade);
    fade.connect(A.mixIn);
    // One shared send reverb for the per-track reverb sends (100% wet, like the mixer).
    const sendRev = A.fx.reverb(ctx, { mix: 1, dryOff: true, decay: 1.6, predelay: 0.02, damp: 0.4 });
    sendRev.out.connect(bus);
    const tracks = state.tracks.map((t) => {
      const buf = bufferFor(ctx, t);
      if (!buf) return null;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const strip = A.fx.strip(ctx, t);
      const gate = ctx.createGain();
      const rs = ctx.createGain();
      rs.gain.value = t.mute ? 0 : clamp(t.rev, 0, 1);
      src.connect(strip.input);
      strip.out.connect(gate);
      gate.connect(bus);
      gate.connect(rs);
      rs.connect(sendRev.input);
      src.start(t0); // every track starts at the same ctx time: in sync
      return { src, strip, gate, rs };
    });
    // Stereo taps after the master fader (kept alive through the silent sink).
    const split = ctx.createChannelSplitter(2);
    const anL = ctx.createAnalyser(); const anR = ctx.createAnalyser();
    anL.fftSize = 1024; anR.fftSize = 1024;
    fade.connect(split);
    split.connect(anL, 0); split.connect(anR, 1);
    if (A.sink) { anL.connect(A.sink); anR.connect(A.sink); }
    return {
      ctx, t0, bus, master, fade, sendRev, rack: rackLive, tracks, split, anL, anR, swaps: [],
      readL: () => A.levelOf(anL),
      readR: () => A.levelOf(anR),
    };
  }

  function play() {
    const ctx = A.start();
    if (!ctx) { ui.toast(A.failed || 'Audio could not start in this browser.', 'warn'); return; }
    stop();
    if (!state.tracks.some((t) => bufferFor(ctx, t))) {
      ui.toast('Nothing to play yet — choose a loop or import an audio file on a track.', 'warn');
      renderTransport();
      return;
    }
    live = buildGraph(ctx, ctx.currentTime + 0.06);
    renderTransport();
  }

  function stop() {
    if (!live) { renderTransport(); return; }
    const l = live;
    live = null;
    l.swaps.forEach(id => clearTimeout(id));
    l.fade.gain.setTargetAtTime(0, l.ctx.currentTime, 0.015);
    setTimeout(() => {
      l.tracks.forEach((t) => {
        if (!t) return;
        try { t.src.stop(); } catch (e) { /* already stopped */ }
        try { t.src.disconnect(); t.gate.disconnect(); t.rs.disconnect(); } catch (e) { /* gone */ }
      });
      try { l.fade.disconnect(); l.split.disconnect(); l.anL.disconnect(); l.anR.disconnect(); } catch (e) { /* gone */ }
      Object.values(l.rack).forEach(({ inst, inG, outG, wet, dry }) => {
        for (const src of inst.sources || []) {
          try { src.stop(); } catch (e) { /* already stopped */ }
          try { src.disconnect(); } catch (e) { /* gone */ }
        }
        try { if (inst.dispose) inst.dispose(); } catch (e) { console.error(e); }
        for (const node of new Set([inst.input, inst.out, inG, outG, wet, dry])) {
          try { node.disconnect(); } catch (e) { /* gone */ }
        }
      });
      try { l.master.disconnect(); l.bus.disconnect(); } catch (e) { /* gone */ }
    }, 140);
    renderTransport();
  }

  // Live parameter pushes (all smoothed with setTargetAtTime inside A.fx / here).
  function pushTrack(i) {
    const t = state.tracks[i];
    const lv = live && live.tracks[i];
    if (!lv) return;
    lv.strip.set(t);
    lv.rs.gain.setTargetAtTime(t.mute ? 0 : clamp(t.rev, 0, 1), live.ctx.currentTime, 0.02);
  }
  function pushMaster() {
    if (live) live.master.gain.setTargetAtTime(dbToLin(state.master), live.ctx.currentTime, 0.02);
  }
  function pushRack(id) {
    const lv = live && live.rack[id];
    if (!lv) return;
    const p = rackParams(id);
    try { lv.inst.set(effectParams(p)); } catch (e) { console.error('[console8] rack set failed for ' + id, e); }
    const now = live.ctx.currentTime;
    lv.wet.gain.setTargetAtTime(p.on ? 1 : 0, now, 0.02);
    lv.dry.gain.setTargetAtTime(p.on ? 0 : 1, now, 0.02);
  }

  // Hot-swap one track's source while playing (brief gate fade, no full restart).
  function swapSource(i) {
    if (!live) return;
    const l = live;
    const ctx = l.ctx;
    const t = state.tracks[i];
    const cur = l.tracks[i];
    if (cur) cur.gate.gain.setTargetAtTime(0, ctx.currentTime, 0.01);
    clearTimeout(l.swaps[i]);
    l.swaps[i] = setTimeout(() => {
      if (live !== l) return;
      const old = l.tracks[i];
      if (old) {
        try { old.src.stop(); } catch (e) { /* already stopped */ }
        try { old.src.disconnect(); old.gate.disconnect(); old.rs.disconnect(); } catch (e) { /* gone */ }
      }
      const buf = bufferFor(ctx, t);
      if (!buf) { l.tracks[i] = null; return; }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const strip = A.fx.strip(ctx, t);
      const gate = ctx.createGain();
      gate.gain.value = 0;
      const rs = ctx.createGain();
      rs.gain.value = t.mute ? 0 : clamp(t.rev, 0, 1);
      src.connect(strip.input);
      strip.out.connect(gate);
      gate.connect(l.bus);
      gate.connect(rs);
      rs.connect(l.sendRev.input);
      // join where the other tracks are, so everything stays in sync
      const now = ctx.currentTime;
      src.start(Math.max(now, l.t0), Math.max(0, now - l.t0) % buf.duration);
      gate.gain.setTargetAtTime(1, ctx.currentTime, 0.015);
      l.tracks[i] = { src, strip, gate, rs };
    }, 90);
  }

  // Everything is drawn again; the source menu in use keeps the keyboard.
  function redrawAt(i) {
    const on = document.activeElement;
    const here = Boolean(on && on.dataset && on.dataset.srcsel === `track${i + 1}`);
    rerender();
    if (!here) return;
    const again = document.querySelector(`[data-srcsel="track${i + 1}"]`);
    if (again) again.focus({ preventScroll: true });
  }

  function setSource(i, src) {
    state.tracks[i].source = src;
    if (live) swapSource(i);
    redrawAt(i);
  }

  const importing = new WeakMap();
  async function importFile(i, file) {
    const ctx = A.start();
    if (!ctx) { ui.toast(A.failed || 'Audio could not start in this browser.', 'warn'); return; }
    // Decoding takes a while. If another source, file or session is chosen for this track meanwhile, that choice stands.
    const track = state.tracks[i];
    const screen = S.current;
    const before = track.source;
    const mine = {};
    importing.set(track, mine);
    const overtaken = () => S.current !== screen || state.tracks[i] !== track || track.source !== before || importing.get(track) !== mine;
    try {
      const ab = await file.arrayBuffer();
      if (overtaken()) return;
      // Callback form for older Safari; modern browsers also return a promise from
      // decodeAudioData — consume it too so a decode failure is never an unhandled
      // rejection (it would surface as a page error).
      const buf = await new Promise((res, rej) => {
        let settled = false;
        const ok = (b) => { if (!settled) { settled = true; res(b); } };
        const bad = (e) => { if (!settled) { settled = true; rej(e); } };
        let ret;
        try { ret = ctx.decodeAudioData(ab, ok, bad); } catch (e) { bad(e); return; }
        if (ret && typeof ret.then === 'function') ret.then(ok, bad);
      });
      if (overtaken()) return;
      state.tracks[i].buffer = buf;
      state.tracks[i].source = { type: 'import', name: String(file.name || 'import').slice(0, 200) };
      ui.toast('Imported “' + file.name + '” on ' + TRACK_LABEL(i) + '.');
      if (live) swapSource(i);
      rerender();
    } catch (e) {
      if (overtaken()) return;
      ui.toast('Could not decode “' + file.name + '” as audio — pick a different file (WAV, MP3, Ogg…).', 'warn');
    }
  }

  // ---------------------------------------------------------------------------
  // Screen
  // ---------------------------------------------------------------------------
  let transportRefs = null;
  function renderTransport() {
    if (!transportRefs) return;
    const on = Boolean(live);
    transportRefs.play.textContent = on ? '↻ Restart all' : '▶ Play all';
    transportRefs.play.setAttribute('aria-pressed', String(on));
    transportRefs.stop.disabled = !on;
    transportRefs.status.textContent = on ? 'Playing — all tracks start in sync.' : 'Stopped.';
    transportRefs.status.dataset.on = String(on);
  }

  function injectStyle() {
    if (typeof document === 'undefined' || document.getElementById('its-c8-style')) return;
    const st = document.createElement('style');
    st.id = 'its-c8-style';
    st.textContent = [
      '.its-c8-strips { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 10px; margin: 10px 0; }',
      '.its-c8-src { display: flex; flex-direction: column; gap: 4px; margin: 6px 0; }',
      '.its-c8-src select { max-width: 100%; }',
      '.its-c8-src input[type="file"] { font-size: 0.78rem; max-width: 100%; }',
      '.its-c8-fname { font-size: 0.8rem; word-break: break-all; }',
      '.its-c8-fname.missing { color: var(--pink, #D42A7C); font-weight: 700; }',
      '.its-c8-transport { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin: 10px 0; }',
      '.its-c8-status { font-size: 0.85rem; }',
      '.its-c8-meterrow { display: flex; gap: 10px; align-items: center; margin: 6px 0 12px; max-width: 460px; }',
      '.its-c8-meterrow .its-meter { flex: 1; }',
      '.its-c8-rack { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 10px; margin: 8px 0 14px; }',
      '.its-c8-note { font-size: 0.85rem; max-width: 640px; }',
      '.its-c8-sess { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; border-top: 1px solid var(--line, #C3C8DE); padding: 6px 0; }',
      '.its-c8-savestatus { font-size: 0.85rem; min-height: 1.2em; }',
    ].join('\n');
    document.head.appendChild(st);
  }

  (S.screens = S.screens || {}).console8 = (el, arg) => {
    injectStyle();

    function applySession(s) {
      const st = C8.apply(s);
      st.tracks.forEach((t, i) => {
        const old = state.tracks[i];
        // keep an in-memory import buffer when the file name still matches
        if (t.source.type === 'import' && old && old.buffer && old.source && old.source.type === 'import' && old.source.name === t.source.name) t.buffer = old.buffer;
        t.eqFreq = nearestEq(t.eqFreq);
      });
      stop();
      state = st;
      editingId = s.id;
      editingTitle = s.title;
      saveStatus = 'Loaded “' + s.title + '”.' + (st.tracks.some((t) => t.source.type === 'import' && !t.buffer) ? ' Re-import the audio files to hear them.' : '');
    }

    if (arg && arg.session) {
      const s = S.slice.sessions.find((x) => x.id === arg.session && x.kind === 'console8');
      if (s) applySession(s);
    }

    const status = h('span.its-c8-status', { id: 'its-c8-transport-status', role: 'status' }, 'Stopped.');
    const playBtn = h('button.btn.primary', { type: 'button', id: 'its-c8-play', 'aria-pressed': 'false', onclick: () => { if (live) { stop(); play(); } else play(); } }, '▶ Play all');
    const stopBtn = h('button.btn', { type: 'button', id: 'its-c8-stop', disabled: true, onclick: () => stop() }, '■ Stop');
    transportRefs = { play: playBtn, stop: stopBtn, status };
    const meter = ui.meter('Stereo bus', () => C8.level());
    const body = h('div.its-c8-body');

    el.appendChild(h('section.its-c8',
      h('p.its-eyebrow', 'Control Room · ungraded'),
      h('h1', '8-Track Console'),
      h('p', 'Eight tracks into one stereo bus. Give each track a synthesized loop or import a real audio file, then mix: gain, pan, EQ, reverb send and mute per track, a master fader and an effects rack on the bus. No microphone, no uploads — everything is synthesized or imported in this browser.'),
      h('div.its-c8-transport', playBtn, stopBtn, status),
      h('p.its-c8-note.its-muted', 'Honest note: imported audio lives in this tab’s memory only. Saving keeps every setting and the imported file names — after a reload, re-import each file to hear it again.'),
      h('div.its-c8-meterrow', meter),
      body,
      ui.backNav()));

    function stripUI(i) {
      const t = state.tracks[i];
      const key = trackKey(i);
      const card = h('div.its-strip.its-c8-strip', { role: 'group', 'aria-label': TRACK_LABEL(i), dataset: { track: key } }, h('h4', TRACK_LABEL(i)));
      const sel = h('select.its-c8-srcsel', { 'aria-label': TRACK_LABEL(i) + ' source', dataset: { srcsel: key } });
      sel.appendChild(h('option', { value: '' }, '— silent —'));
      LOOP_KEYS.forEach((k) => sel.appendChild(h('option', { value: 'loop:' + k }, '♪ ' + LOOPS[k].label)));
      if (t.source.type === 'import') sel.appendChild(h('option', { value: 'import' }, '⬇ Import: ' + t.source.name));
      sel.value = t.source.type === 'loop' ? 'loop:' + t.source.key : t.source.type === 'import' ? 'import' : '';
      sel.addEventListener('change', () => {
        const v = sel.value;
        if (v === 'import') return;
        if (v.indexOf('loop:') === 0) setSource(i, { type: 'loop', key: v.slice(5) });
        else setSource(i, { type: 'none' });
      });
      const fileInput = h('input', { type: 'file', accept: 'audio/*', dataset: { import: key }, 'aria-label': 'Import an audio file on ' + TRACK_LABEL(i) });
      fileInput.addEventListener('change', () => {
        const f = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (f) importFile(i, f);
      });
      const fname = h('span.its-c8-fname' + (t.source.type === 'import' && !t.buffer ? '.missing' : ''), { dataset: { fname: key } },
        t.source.type === 'import' ? (t.buffer ? '⬇ ' + t.source.name : '⬇ ' + t.source.name + ' — re-import needed')
          : t.source.type === 'loop' ? '♪ ' + LOOPS[t.source.key].label : 'no source');
      card.appendChild(h('div.its-c8-src', sel, fileInput, fname));
      card.appendChild(ui.slider({ key: key + '.gain', label: 'Gain', min: -40, max: 12, step: 0.5, bigStep: 1, value: t.gain, fmt: db, onInput: (v) => { t.gain = v; pushTrack(i); } }).el);
      card.appendChild(ui.slider({ key: key + '.pan', label: 'Pan', min: -1, max: 1, step: 0.05, bigStep: 0.1, value: t.pan, fmt: (v) => (Math.abs(v) < 0.03 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100)), onInput: (v) => { t.pan = v; pushTrack(i); } }).el);
      card.appendChild(ui.seg('EQ band', EQ_FREQS.map((f) => ({ value: f, label: f >= 1000 ? f / 1000 + 'k' : String(f) })), t.eqFreq, (v) => { t.eqFreq = v; pushTrack(i); }, { small: true }));
      card.appendChild(ui.slider({ key: key + '.eqGain', label: 'EQ boost/cut', min: -12, max: 12, step: 1, value: t.eqGain, fmt: db, onInput: (v) => { t.eqGain = v; pushTrack(i); } }).el);
      card.appendChild(ui.slider({ key: key + '.rev', label: 'Reverb send', min: 0, max: 1, step: 0.05, bigStep: 0.1, value: t.rev, fmt: pct, onInput: (v) => { t.rev = v; pushTrack(i); } }).el);
      card.appendChild(ui.check('Mute', t.mute, (v) => { t.mute = v; pushTrack(i); }));
      return card;
    }

    function busSection() {
      return h('div.its-c8-bus', h('h3', 'Stereo bus'),
        ui.slider({ key: 'c8.master', label: 'Master gain', min: -24, max: 6, step: 0.5, bigStep: 1, value: state.master, fmt: db, onInput: (v) => { state.master = v; pushMaster(); } }).el);
    }

    function rackSection() {
      const grid = h('div.its-c8-rack');
      RACK_ORDER.forEach((id) => {
        const def = RACK_DEFS.get(id);
        const p = rackParams(id);
        const card = h('div.its-strip.its-c8-rackslot', { role: 'group', 'aria-label': def.label, dataset: { rack: id } }, h('h4', def.label));
        card.appendChild(ui.check('On', p.on, (v) => { p.on = v; pushRack(id); }));
        def.controls.forEach((c) => {
          card.appendChild(ui.slider({ key: 'rack.' + id + '.' + c.key, label: c.label, min: c.min, max: c.max, step: c.step, value: p[c.key], fmt: c.fmt, onInput: (v) => { p[c.key] = v; pushRack(id); } }).el);
        });
        grid.appendChild(card);
      });
      return h('div.its-c8-rackwrap', h('h3', 'Effects rack (stereo bus)'),
        h('p.small.its-muted', 'Insert effects on the stereo bus. Plug in more with RC.studio.console8.registerRackEffect(id, factory) — the native effects above use the same path.'),
        grid);
    }

    // asNew: always a separate session. Otherwise this saves over the session that is open, which the button names.
    const typedTitle = (input) => (input.value || '').trim().slice(0, 60) || 'Untitled console';
    const openOne = () => (editingId ? S.slice.sessions.find((x) => x.id === editingId) : null) || null;
    let saving = false; // a double tap saves once
    async function saveSession(titleInput, asNew) {
      if (saving) return;
      saving = true;
      try { await saveOnce(titleInput, asNew); } finally { saving = false; }
    }
    async function saveOnce(titleInput, asNew) {
      const screen = S.current, draft = state;
      const stale = () => S.current !== screen || state !== draft;
      const title = typedTitle(titleInput);
      const payload = C8.serialize(state);
      const now = Date.now();
      const existing = asNew ? null : openOne();
      const kept = asNew ? openOne() : null;
      const sess = {
        id: existing ? existing.id : uid('c8'), kind: 'console8', title,
        createdAt: existing ? existing.createdAt : now, updatedAt: now,
        source: null, song: null, take: null,
        mix: payload.mix, console: payload.console,
      };
      const admitted = await S.keepSession(sess);
      if (stale()) return;
      if (!admitted) { saveStatus = S.LIBRARY_FULL; renderBody(); return; }
      editingId = sess.id;
      if (typedTitle({ value: editingTitle }) === title) editingTitle = title;
      const r = await S.persist();
      if (stale()) return;
      if (r && r.ok && (typedTitle({ value: editingTitle }) !== title ||
          JSON.stringify(C8.serialize(state)) !== JSON.stringify(payload))) {
        saveStatus = '';
        renderBody();
        return;
      }
      saveStatus = r && r.ok ? '✓ Saved “' + title + '” (storage confirmed).' + (kept ? ' “' + kept.title + '” is still in your library.' : '') : 'Not saved: ' + ((r && r.reason) || 'unknown');
      renderBody();
    }

    function saveSection() {
      const titleInput = h('input', { type: 'text', id: 'its-c8-title', maxlength: 60, value: editingTitle, 'aria-label': 'Session title' });
      const statusEl = h('p.its-c8-savestatus', { id: 'its-c8-status', role: 'status' }, saveStatus);
      // With a session open, a new title means a new session: the main button keeps both. Replacing or renaming the open one has its own button.
      const isNew = () => { const o = openOne(); return !o || typedTitle(titleInput) !== o.title; };
      const saveBtn = h('button.btn.primary', { type: 'button', id: 'its-c8-save', onclick: () => saveSession(titleInput, isNew()) });
      const otherBtn = h('button.btn', { type: 'button', id: 'its-c8-save-other', onclick: () => saveSession(titleInput, !isNew()) });
      const label = () => {
        const o = openOne();
        saveBtn.textContent = !o ? '💾 Save console session' : isNew() ? '💾 Save as a new session' : '💾 Save changes to “' + o.title + '”';
        otherBtn.hidden = !o;
        otherBtn.textContent = !o ? '' : isNew() ? 'Rename “' + o.title + '” and save over it' : 'Save as a new session';
      };
      titleInput.addEventListener('input', () => {
        editingTitle = titleInput.value;
        saveStatus = statusEl.textContent = '';
        label();
      });
      label();
      const list = h('div.its-c8-sessions', { id: 'its-c8-sessions' });
      const mine = S.slice.sessions.filter((s) => s.kind === 'console8');
      if (!mine.length) list.appendChild(h('p.its-muted.small', 'No saved console sessions yet.'));
      mine.forEach((s) => {
        const conTracks = s.console && Array.isArray(s.console.tracks) ? s.console.tracks : [];
        const needsReimport = conTracks.some((t) => t && t.source && t.source.type === 'import');
        list.appendChild(h('div.its-c8-sess', { dataset: { sess: s.id } },
          h('span', h('b', s.title), h('small.its-muted', ' · saved ' + new Date(s.updatedAt).toLocaleString())),
          needsReimport ? h('small.its-c8-fname.missing', 'imported files need re-importing after a reload') : null,
          h('button.btn.small', { type: 'button', dataset: { c8Load: s.id }, onclick: () => {
            const fresh = S.slice.sessions.find((x) => x.id === s.id);
            if (fresh) { applySession(fresh); renderBody(); }
          } }, 'Load')));
      });
      return h('div.its-c8-save', h('h3', 'Session save / load'),
        h('div.row', h('label', 'Title ', titleInput), saveBtn, otherBtn), statusEl, list);
    }

    function renderBody() {
      const active = document.activeElement;
      const controls = 'button, input, select';
      const index = body.contains(active) ? Array.from(body.querySelectorAll(controls)).indexOf(active) : -1;
      clear(body);
      const grid = h('div.its-c8-strips');
      for (let i = 0; i < N_TRACKS; i++) grid.appendChild(stripUI(i));
      body.appendChild(grid);
      body.appendChild(busSection());
      body.appendChild(rackSection());
      body.appendChild(saveSection());
      if (index >= 0) {
        const next = active.dataset.c8Load
          ? Array.from(body.querySelectorAll('[data-c8-load]')).find(b => b.dataset.c8Load === active.dataset.c8Load)
          : body.querySelectorAll(controls)[index];
        if (next) next.focus({ preventScroll: true });
      }
    }
    rerender = renderBody;
    renderBody();
    renderTransport();
    ui.onLeave(() => { stop(); transportRefs = null; rerender = () => {}; });
  };
})(globalThis.RC || (globalThis.RC = {}));

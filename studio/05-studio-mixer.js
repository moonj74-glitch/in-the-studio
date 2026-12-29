/* In the Studio — the shared mixer: audio graph plus control-strip UI.
   Used by the Session Finale, Free Mix and the Lounge library, so a saved mix
   always plays back from its own saved settings. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h } = S;
  const { clamp, dbToLin } = S.util;
  const A = S.audio;
  const ui = S.ui;

  const mixer = S.mixer = {};
  mixer.NAMES = { vox: 'Vocal', gtr: 'Guitar', bass: 'Bass', drums: 'Drums', keys: 'Keys', melody: 'Melody', chords: 'Chords' };
  mixer.defaultChannel = (o) => Object.assign({ gain: 0, pan: 0, eqFreq: 1000, eqGain: 0, rev: 0, echo: 0, mute: false }, o || {});
  mixer.defaultMix = (names) => ({
    channels: Object.fromEntries(names.map((n) => [n, mixer.defaultChannel()])),
    reverb: { decay: 1.6, predelay: 0.02, damp: 0.4 },
    echo: { time: 0.33, feedback: 0.3 },
    comp: null,
    master: 0,
  });

  // stems: [{ name, key, fn, pre?: { mic:{dist,angle}, noise:boolean } }]
  mixer.graph = (stems, mixIn, opts) => (ctx, t0) => {
    const o = Object.assign({ loop: true, len: A.lib.BAR4 }, opts || {});
    let mix = S.util.clone(mixIn);
    const bus = ctx.createGain(); const master = ctx.createGain();
    const rev = A.fx.reverb(ctx, Object.assign({ mix: 1, dryOff: true }, mix.reverb));
    const echo = A.fx.delay(ctx, Object.assign({ mix: 1, dryOff: true }, mix.echo));
    rev.out.connect(bus); echo.out.connect(bus);
    bus.connect(master);
    const sources = []; const ch = {}; const taps = {};
    let comp = null;
    stems.forEach((st) => {
      const src = A.src(ctx, st.key, st.fn, t0, { loop: o.loop, len: o.len });
      sources.push(src);
      let node = src;
      if (st.pre && st.pre.mic) { const m = A.fx.mic(ctx, st.pre.mic); node.connect(m.input); node = m.out; }
      if (st.pre && st.pre.noise) { const n = A.src(ctx, 'hvac', A.lib.hvac, t0, { loop: true }); sources.push(n); const ng = ctx.createGain(); ng.gain.value = 0.9; n.connect(ng); ng.connect(bus); }
      if (st.name === 'vox') {
        comp = A.fx.comp(ctx, Object.assign({ threshold: -20, ratio: 1, attack: 0.01, release: 0.2, bypass: true, matchGain: 1 }, mix.comp || {}, { bypass: !mix.comp }));
        node.connect(comp.input); node = comp.out;
      }
      const strip = A.fx.strip(ctx, mix.channels[st.name] || mixer.defaultChannel());
      node.connect(strip.input);
      const rs = ctx.createGain(); const es = ctx.createGain();
      strip.out.connect(bus); strip.out.connect(rs); strip.out.connect(es);
      rs.connect(rev.input); es.connect(echo.input);
      ch[st.name] = { strip, rs, es };
      if (ctx === A.ctx) taps[st.name] = A.tap(strip.out);
    });
    const set = (m) => {
      mix = S.util.clone(m);
      const now = ctx.currentTime;
      Object.entries(ch).forEach(([name, c]) => {
        const cs = mix.channels[name] || mixer.defaultChannel();
        c.strip.set(cs);
        c.rs.gain.setTargetAtTime(cs.mute ? 0 : clamp(cs.rev, 0, 1), now, 0.02);
        c.es.gain.setTargetAtTime(cs.mute ? 0 : clamp(cs.echo, 0, 1), now, 0.02);
      });
      rev.set(Object.assign({ mix: 1, dryOff: true }, mix.reverb));
      echo.set(Object.assign({ mix: 1, dryOff: true }, mix.echo));
      if (comp) comp.set(Object.assign({}, mix.comp || {}, { bypass: !mix.comp, matchGain: 1 }));
      master.gain.setTargetAtTime(dbToLin(mix.master || 0), now, 0.02);
    };
    set(mix);
    return { out: master, sources, dur: o.loop ? 600 : o.len + 2.5, set, taps, reduction: () => (comp ? comp.reduction() : 0) };
  };

  // Control strips. opts: { names, labels, show: {pan, eq, rev, echo, mute}, onChange(mix), fx: true }
  mixer.ui = (mix, opts) => {
    const show = Object.assign({ pan: true, eq: true, rev: true, echo: true, mute: true }, opts.show || {});
    const changed = () => opts.onChange(mix);
    const strips = opts.names.map((name) => {
      const c = mix.channels[name];
      const lab = (opts.labels && opts.labels[name]) || mixer.NAMES[name] || name;
      const el = h('div.its-strip', { role: 'group', 'aria-label': lab, dataset: { ch: name } }, h('h4', lab));
      el.appendChild(ui.slider({ key: name + '.gain', label: 'Level', min: -24, max: 9, step: 0.5, bigStep: 1, value: c.gain, fmt: (v) => (v > 0 ? '+' : '') + v + ' dB', onInput: (v) => { c.gain = v; changed(); } }).el);
      if (show.pan) el.appendChild(ui.slider({ key: name + '.pan', label: 'Pan', min: -1, max: 1, step: 0.05, bigStep: 0.1, value: c.pan, fmt: (v) => (Math.abs(v) < 0.03 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100)), onInput: (v) => { c.pan = v; changed(); } }).el);
      if (show.eq) {
        el.appendChild(ui.seg('EQ band', [250, 500, 1000, 2000, 4000].map((f) => ({ value: f, label: f >= 1000 ? f / 1000 + 'k' : String(f) })), c.eqFreq, (v) => { c.eqFreq = v; changed(); }, { small: true }));
        el.appendChild(ui.slider({ key: name + '.eqGain', label: 'EQ boost/cut', min: -12, max: 9, step: 1, value: c.eqGain, fmt: (v) => (v > 0 ? '+' : '') + v + ' dB', onInput: (v) => { c.eqGain = v; changed(); } }).el);
      }
      if (show.rev) el.appendChild(ui.slider({ key: name + '.rev', label: 'Reverb send', min: 0, max: 1, step: 0.05, bigStep: 0.1, value: c.rev, fmt: (v) => Math.round(v * 100) + '%', onInput: (v) => { c.rev = v; changed(); } }).el);
      if (show.echo) el.appendChild(ui.slider({ key: name + '.echo', label: 'Echo send', min: 0, max: 1, step: 0.05, bigStep: 0.1, value: c.echo, fmt: (v) => Math.round(v * 100) + '%', onInput: (v) => { c.echo = v; changed(); } }).el);
      if (show.mute) el.appendChild(ui.check('Mute', c.mute, (v) => { c.mute = v; changed(); }));
      if (opts.meter) el.appendChild(ui.meter(lab + ' level', () => opts.meter(name)));
      return el;
    });
    let compCtrls = null;
    const fx = opts.fx ? h('div.its-fxrow',
      h('div.its-strip', h('h4', 'Reverb'),
        ui.slider({ key: 'rev.decay', label: 'Decay', min: 0.2, max: 6, step: 0.1, value: mix.reverb.decay, fmt: (v) => v.toFixed(1) + ' s', onInput: (v) => { mix.reverb.decay = v; changed(); } }).el,
        ui.slider({ key: 'rev.predelay', label: 'Pre-delay', min: 0, max: 0.15, step: 0.005, value: mix.reverb.predelay, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: (v) => { mix.reverb.predelay = v; changed(); } }).el),
      h('div.its-strip', h('h4', 'Echo'),
        ui.slider({ key: 'echo.time', label: 'Time', min: 0.05, max: 1, step: 0.01, value: mix.echo.time, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: (v) => { mix.echo.time = v; changed(); } }).el,
        ui.slider({ key: 'echo.fb', label: 'Feedback', min: 0, max: 0.85, step: 0.05, value: mix.echo.feedback, fmt: (v) => Math.round(v * 100) + '%', onInput: (v) => { mix.echo.feedback = v; changed(); } }).el),
      opts.names.includes('vox') ? h('div.its-strip', h('h4', 'Vocal compressor'),
        ui.check('Compressor on', Boolean(mix.comp), (v) => { mix.comp = v ? { threshold: Number(compCtrls.querySelector('input').value), ratio: Number(compCtrls.querySelectorAll('input')[1].value), attack: 0.015, release: 0.2 } : null; changed(); compCtrls.hidden = !v; }),
        (function () {
          const base = mix.comp || { threshold: -24, ratio: 3 };
          const box = h('div',
            ui.slider({ key: 'comp.threshold', label: 'Threshold', min: -50, max: 0, step: 1, value: base.threshold, fmt: (v) => v + ' dB', onInput: (v) => { if (mix.comp) { mix.comp.threshold = v; changed(); } } }).el,
            ui.slider({ key: 'comp.ratio', label: 'Ratio', min: 1, max: 12, step: 0.5, value: base.ratio, fmt: (v) => v + ':1', onInput: (v) => { if (mix.comp) { mix.comp.ratio = v; changed(); } } }).el);
          box.hidden = !mix.comp;
          compCtrls = box;
          return box;
        })()) : null) : null;
    return h('div.its-mixer', h('div.its-strips', strips), fx);
  };

  // Stems for the studio band (Mara's song) and for a city song copy.
  mixer.bandStems = (pre) => [
    { name: 'vox', key: 'mara', fn: A.lib.mara, pre },
    { name: 'gtr', key: 'guitar', fn: A.lib.guitar },
    { name: 'bass', key: 'bass', fn: A.lib.bass },
    { name: 'drums', key: 'drums', fn: A.lib.drums },
  ];
  // A session plays from its own saved data only.
  mixer.sessionGraph = (session) => {
    if (session.kind === 'city-copy') {
      const stems = S.host.songs.stems(session.song);
      return mixer.graph(stems.list, session.mix, { len: stems.len });
    }
    return mixer.graph(mixer.bandStems(session.take || null), session.mix);
  };
})(globalThis.RC || (globalThis.RC = {}));

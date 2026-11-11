/* In the Studio — Control Room jobs: Headphone Hotline, Compression Coach, Make Some Room. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h } = S;
  const { clamp, dbToLin } = S.util;
  const A = S.audio;
  const ui = S.ui;
  const LEN = () => A.lib.BAR4;

  // ===========================================================================
  // HEADPHONE HOTLINE — change the cue mix, keep the record mix
  // ===========================================================================
  const HOT = [
    { who: 'juniper', want: 'gtr', text: 'Can I get more guitar in my headphones? I keep losing the chords.' },
    { who: 'kit', want: 'bass', text: 'More bass in my cans, please — I can\'t lock in with it.' },
  ];
  const PARTS = [['vox', 'Vocal', 'juniper', A.lib.juniper], ['gtr', 'Guitar', 'guitar', A.lib.guitar], ['bass', 'Bass', 'bass', A.lib.bass], ['drums', 'Drums', 'drums', A.lib.drums]];
  S.defineJob({
    id: 'hotline', room: 'control', artist: 'juniper', title: 'Headphone Hotline', variants: 2,
    request: HOT[0].text,
    requestFor: (v) => HOT[v % 2].text,
    goals: (v) => [
      { id: 'more', text: 'Give the performer clearly more ' + (HOT[v % 2].want === 'gtr' ? 'guitar' : 'bass') + ' in the headphone (cue) mix' },
      { id: 'keep', text: 'Leave the record mix exactly as it was' },
      { id: 'switch', text: 'Switch between the two feeds to check both' },
    ],
    hints: [
      'There are two rows of controls. The top row is the **record mix**. The bottom row is the **cue mix** — only the performer hears it.',
      'Raise the cue send for the instrument they asked for by 6 dB or more. Leave the top row alone.',
      'Use **Listen to** to flip between the control room and their headphones.',
    ],
    reed: [
      'Each channel has a main fader for the record mix and separate **send** knobs for each headphone mix. Changing a send never changes the record.',
      'Performers often want more of whatever they\'re playing along with. It helps them stay in time and in tune.',
    ],
    learned: ['The **cue mix** (headphones) and the **record mix** are separate.', 'Performers can each get their own **send** levels.', 'Check both feeds by **switching** between them.'],
    thanks: 'Now I can hear exactly what I need. Thanks!',
    mount(api) {
      const brief = HOT[api.variant % 2];
      const rec = { vox: 0, gtr: -3, bass: -4, drums: -2 };
      const recStart = Object.assign({}, rec);
      const cue = { vox: 0, gtr: -12, bass: -14, drums: -6 };
      const cueStart = Object.assign({}, cue);
      let listen = 'rec';
      const heard = { rec: false, cue: false };
      const p = api.player('hot');
      const build = (ctx, t0) => {
        const out = ctx.createGain(); const recBus = ctx.createGain(); const cueBus = ctx.createGain();
        const sr = ctx.createGain(); const sc = ctx.createGain();
        recBus.connect(sr); cueBus.connect(sc); sr.connect(out); sc.connect(out);
        const g = {}; const sources = [];
        PARTS.forEach(([id, , key, fn]) => {
          const s = A.src(ctx, key, fn, t0, { loop: true, len: LEN() }); sources.push(s);
          const a = ctx.createGain(); const b = ctx.createGain(); s.connect(a); s.connect(b); a.connect(recBus); b.connect(cueBus);
          g[id] = { a, b };
        });
        const graph = {
          out, sources, dur: 600,
          set() {
            const now = ctx.currentTime;
            PARTS.forEach(([id]) => { g[id].a.gain.setTargetAtTime(dbToLin(rec[id]), now, 0.02); g[id].b.gain.setTargetAtTime(dbToLin(cue[id]), now, 0.02); });
            sr.gain.setTargetAtTime(listen === 'rec' ? 1 : 0, now, 0.01); sc.gain.setTargetAtTime(listen === 'cue' ? 1 : 0, now, 0.01);
          },
        };
        graph.set();
        return graph;
      };
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const resetBtn = h('button.btn.small', { type: 'button', hidden: true, onclick: () => { Object.assign(rec, recStart); recSliders.forEach((s, i) => s.set(recStart[PARTS[i][0]], true)); update(); } }, 'Reset the record mix');
      function update() {
        if (p.graph) p.graph.set();
        const kept = PARTS.every(([id]) => rec[id] === recStart[id]);
        const others = PARTS.filter(([id]) => id !== brief.want).map(([id]) => cue[id] - cueStart[id]);
        const more = cue[brief.want] - cueStart[brief.want] >= 6 && cue[brief.want] - cueStart[brief.want] - Math.max(...others) >= 4;
        api.goal('keep', kept);
        api.goal('more', more);
        resetBtn.hidden = kept;
        if (!kept) fb.textContent = 'Careful: that\'s the RECORD mix. Everyone who hears the song gets that change, not just the performer.';
        else if (more) fb.textContent = 'The cue mix has more ' + (brief.want === 'gtr' ? 'guitar' : 'bass') + ' and the record mix is untouched. Flip between the feeds to hear it.';
        else fb.textContent = '';
        if (api.met('more') && api.met('keep') && heard.rec && heard.cue) api.goal('switch');
      }
      const listenSeg = ui.seg('Listen to:', [{ value: 'rec', label: '🔊 Control room (record mix)' }, { value: 'cue', label: '🎧 ' + S.PEOPLE[brief.who].name + '\'s headphones (cue mix)' }], 'rec', (v) => { listen = v; if (p.playing) heard[v] = true; update(); });
      const mkRow = (store, title, cls) => PARTS.map(([id, label]) => ui.slider({ key: cls + '.' + id, label, min: -30, max: 6, step: 1, value: store[id], fmt: (v) => (v > 0 ? '+' : '') + v + ' dB', onInput: (v) => { store[id] = v; update(); } }));
      const recSliders = mkRow(rec, 'Record mix', 'rec');
      const cueSliders = mkRow(cue, 'Cue mix', 'cue');
      cueSliders.forEach((s, i) => { if (PARTS[i][0] === brief.want) s.zone([cueStart[brief.want] + 6, 6]); });
      api.el.appendChild(h('div.its-panel',
        h('div.row', ui.playBtn('Play the band (loops)', p, build, { onPlay: () => { heard[listen] = true; update(); } }), listenSeg),
        h('div.its-two-mixes',
          h('div.its-mixrow.rec', h('h3', '🔊 Record mix (main faders)'), recSliders.map((s) => s.el), resetBtn),
          h('div.its-mixrow.cue', h('h3', '🎧 Cue mix A → ' + S.PEOPLE[brief.who].name + '\'s headphones'), cueSliders.map((s) => s.el))),
        fb));
      update();
    },
  });

  // ===========================================================================
  // COMPRESSION COACH
  // ===========================================================================
  S.defineJob({
    id: 'comp', room: 'control', artist: 'lila', title: 'Compression Coach', variants: 2,
    artistFor: (v) => (v % 2 ? 'mara' : 'lila'),
    requestFor: (v) => (v % 2 ? 'My chorus lines are all over the place. Even them out — but keep it lively and punchy, quick to bounce back.' : 'Some of my lines jump out and some disappear. Can you even it out — without squashing the life out of it?'),
    thanksFor: (v) => (v % 2 ? 'Even, punchy, alive. It jumps out of the speakers now.' : 'Every line sits right there now, and it still sounds like me.'),
    request: 'Some of my lines jump out and some disappear. Can you even it out — without squashing the life out of it?',
    goals: (v) => [
      { id: 'listen', text: 'Hear the uneven take, with and without compression' },
      { id: 'even', text: 'Stage 1 — threshold and ratio: loudest-to-quietest line within 6 dB' },
      { id: 'shape', text: 'Stage 2 — attack and release: ' + (v % 2 ? 'punchy starts (attack 20 ms or more) and a quick bounce-back (release 60–200 ms)' : 'keep word starts crisp, no pumping') },
      { id: 'compare', text: 'Compare against the loudness-matched bypass' },
    ],
    hints: (v) => [
      'Lower the **threshold** until the gain-reduction meter moves on the loud lines. Then raise the **ratio** until the line levels get closer.',
      'Watch the **line levels** chart: you want the four bars within 6 dB of each other.',
            v % 2 ? 'For stage 2 (punchy): an **attack** of 20 ms or more lets each word hit before the compressor grabs it, and a **release** of 60 to 200 ms bounces back fast.' : 'For stage 2, an **attack** of 10 ms or more lets the start of each word through. A **release** between 60 and 400 ms recovers before the next word without pumping.',
    ],
    reed: [
      'A compressor turns sound down when it goes over the **threshold**. The **ratio** says how hard: at 4:1, 4 dB over the threshold comes out only 1 dB over.',
      '**Attack** is how fast it clamps down; **release** is how fast it lets go. Too-fast attack dulls the consonants. Too-fast release makes the level jump around.',
      'Louder almost always sounds "better" for a moment. The bypass here is **loudness-matched** so you compare the evening-out, not the volume.',
    ],
    learned: ['**Threshold** and **ratio** decide how much gets turned down.', '**Attack** and **release** shape how it moves.', 'Compare with a **loudness-matched bypass** so volume doesn\'t fool you.'],
    thanks: 'Every line sits right there now, and it still sounds like me.',
    mount(api) {
      const st = { threshold: 0, ratio: 1, attack: 0.003, release: 0.25, bypass: false, matchGain: 1 };
      const p = api.player('comp');
      const lines = A.lib.unevenLines();
      const DUR = A.data('uneven', 44100, A.lib.uneven).length / 44100;
      let stage = 1;
      const heard = { on: false, off: false };
      let measured = null;
      const build = (opts) => (ctx, t0) => {
        const s = A.src(ctx, 'uneven', A.lib.uneven, t0, { loop: !(opts && opts.once) });
        const c = A.fx.comp(ctx, Object.assign({}, st, opts && opts.force));
        s.connect(c.input);
        const g = { out: c.out, sources: [s], dur: opts && opts.once ? DUR : 600, set: (q) => c.set(q), reduction: c.reduction };
        if (ctx === A.ctx) { g.inTap = A.tap(s); g.outTap = A.tap(c.out); }
        return g;
      };
      const chart = h('div.its-lines');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const spreadOut = h('p.its-spread', { 'aria-live': 'polite' });
      let measureTimer = 0; let seq = 0;
      async function measure() {
        const my = ++seq;
        const dry = await A.render(build({ once: true, force: { bypass: true, matchGain: 1 } }), DUR);
        const wet = await A.render(build({ once: true, force: { bypass: false } }), DUR);
        if (my !== seq) return;
        const dl = lines.map(([a, b]) => A.rmsDb(dry, a, b));
        const wl = lines.map(([a, b]) => A.rmsDb(wet, a, b));
        const spreadD = Math.max(...dl) - Math.min(...dl);
        const spreadW = Math.max(...wl) - Math.min(...wl);
        st.matchGain = dbToLin(A.rmsDb(wet) - A.rmsDb(dry));
        if (p.graph && p.graph.set) p.graph.set({ matchGain: st.matchGain });
        measured = { dl, wl, spreadD, spreadW };
        drawChart();
        evaluate();
      }
      function drawChart() {
        if (!measured) return;
        const { dl, wl, spreadD, spreadW } = measured;
        const top = Math.max(...dl, ...wl);
        S.clear(chart).append(...dl.map((d, i) => h('div.its-linebar', { dataset: { line: i + 1 } },
          h('span', 'Line ' + (i + 1)),
          h('span.its-hbar-track', h('i.dry', { style: { width: clamp((d - top + 30) / 30, 0, 1) * 100 + '%' } }), h('i.wet', { style: { width: clamp((wl[i] - top + 30) / 30, 0, 1) * 100 + '%' } })),
          h('small', 'before ' + d.toFixed(1) + ' · after ' + wl[i].toFixed(1) + ' dB'))));
        spreadOut.textContent = 'Loudest to quietest line: ' + spreadD.toFixed(1) + ' dB before → ' + spreadW.toFixed(1) + ' dB with your settings.';
      }
      function evaluate() {
        if (!measured) return;
        const even = measured.spreadW <= 6 && st.ratio <= 10 && st.threshold >= -45;
        api.goal('even', even);
        if (even && stage === 1) { stage = 2; stage2.hidden = false; fb.textContent = 'Stage 1 done — the lines are even. Now shape it with attack and release.'; }
        if (stage === 2) {
          const punchy = api.variant % 2 === 1;
          const crisp = st.attack >= (punchy ? 0.02 : 0.01); const smooth = st.release >= 0.06 && st.release <= (punchy ? 0.2 : 0.4);
          api.goal('shape', even && crisp && smooth);
          if (!crisp) fb.textContent = punchy ? 'For punch, let the start of each word through: an attack of 20 ms or more.' : 'Listen to the starts of the words: with an attack under 10 ms the compressor grabs the consonants and they go dull.';
          else if (st.release < 0.06) fb.textContent = 'A release that short lets go mid-word — the level wobbles (that\'s "pumping").';
          else if (st.release > (punchy ? 0.2 : 0.4)) fb.textContent = punchy ? 'To bounce back quickly, the release needs to be 200 ms or less.' : 'With a long release, it\'s still holding the level down when the next quiet line starts.';
          else if (even) fb.textContent = 'Crisp starts and a smooth recovery. Now compare it with the bypass.';
        }
        checkCompare();
      }
      function checkCompare() { if (api.met('shape') && heard.on && heard.off) api.goal('compare'); }
      const remeasure = () => { clearTimeout(measureTimer); measureTimer = setTimeout(measure, 250); };
      const upd = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); remeasure(); };
      const thr = ui.slider({ key: 'threshold', label: 'Threshold', min: -50, max: 0, step: 1, value: st.threshold, fmt: (v) => v + ' dB', onInput: upd('threshold'), zone: [-38, -18] });
      const rat = ui.slider({ key: 'ratio', label: 'Ratio', min: 1, max: 20, step: 0.5, value: st.ratio, fmt: (v) => v + ':1', onInput: upd('ratio'), zone: [2.5, 8] });
      const att = ui.slider({ key: 'attack', label: 'Attack', min: 0.001, max: 0.08, step: 0.001, value: st.attack, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: upd('attack'), zone: [api.variant % 2 ? 0.02 : 0.01, 0.08] });
      const rel = ui.slider({ key: 'release', label: 'Release', min: 0.02, max: 1, step: 0.01, value: st.release, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: upd('release'), zone: [0.06, api.variant % 2 ? 0.2 : 0.4] });
      const stage2 = h('div.its-stage2', { hidden: true }, h('h3', 'Stage 2 · Attack and release'), att.el, rel.el);
      const bypassSeg = ui.seg('Hear:', [{ value: false, label: 'Compressed' }, { value: true, label: 'Bypass (loudness-matched)' }], false, (v) => {
        st.bypass = v; if (p.graph && p.graph.set) p.graph.set({ bypass: v, matchGain: st.matchGain });
        if (p.playing) { heard[v ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('listen'); checkCompare(); }
      });
      const reading = (fn) => () => (p.playing && p.graph && p.graph[fn] ? p.graph[fn]() : -90);
      api.el.appendChild(h('div.its-panel',
        h('div.row', ui.playBtn('Play the take (loops)', p, build(), { onPlay: () => { heard[st.bypass ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('listen'); } }), bypassSeg),
        h('div.its-meters', ui.meter('Input', reading('inTap')), ui.meter('Output', reading('outTap')), ui.meter('Gain reduction', () => (p.playing && p.graph && p.graph.reduction ? p.graph.reduction() : 0), { gr: true })),
        h('h3', 'Stage 1 · Threshold and ratio'), thr.el, rat.el, stage2,
        h('h3', 'Line levels (measured from a full render of the take)'), spreadOut, chart, fb));
      measure();
    },
  });

  // ===========================================================================
  // MAKE SOME ROOM — two competing parts, many workable mixes
  // ===========================================================================
  // Two versions: Lila's piano melody under her guitar (first play), and Mara's vocal under her
  // guitar (replays). Each has its own frequency pocket, so the EQ lesson changes too.
  const MR_V = [
    { who: 'lila', lead: 'keys', leadName: 'piano', leadLabel: 'Piano melody', key: 'keys', fn: (sr) => A.lib.keys(sr),
      request: 'I can\'t hear my piano melody over the guitar. But keep the guitar big — it\'s the heart of the song!',
      thanks: 'I can hear every note of the piano, and the guitar still fills the room. Love it.',
      cutBands: [500, 1000], liftBands: [1000, 2000], pocketTip: 'cut the guitar at 500 Hz or 1 kHz, or lift the piano at 1–2 kHz, by 3 dB or more.',
      hint: 'A small EQ **cut** on the guitar around 500 Hz–1 kHz makes a pocket where the piano melody lives.' },
    { who: 'mara', lead: 'vox', leadName: 'vocal', leadLabel: 'Vocal', key: 'juniper', fn: (sr) => A.lib.juniper(sr),
      request: 'My voice keeps disappearing behind the guitar. Bring the words forward — but don\'t shrink my guitar!',
      thanks: 'Every word is clear, and the guitar still sounds huge. That\'s my record.',
      cutBands: [1000, 2000], liftBands: [2000, 4000], pocketTip: 'cut the guitar at 1–2 kHz, or lift the vocal\'s "presence" at 2–4 kHz, by 3 dB or more.',
      hint: 'Words live around **2–4 kHz** (the "presence" range). Lift the vocal there, or cut the guitar a little at 1–2 kHz.' },
  ];
  const mrStart = (V) => ({ gtr: { gain: 2, pan: 0, eqFreq: 1000, eqGain: 0 }, [V.lead]: { gain: -3, pan: 0, eqFreq: 1000, eqGain: 0 } });
  const mrTools = (m, V) => {
    const g = m.gtr; const k = m[V.lead];
    const space = Math.abs(g.pan - k.pan) >= 0.6;
    const pocket = (g.eqGain <= -3 && V.cutBands.includes(g.eqFreq)) || (k.eqGain >= 3 && V.liftBands.includes(k.eqFreq));
    const balance = k.gain - g.gain >= 2;
    const guitarBig = g.gain >= -6 && g.eqGain >= -6;
    return { space, pocket, balance, guitarBig, count: [space, pocket, balance].filter(Boolean).length };
  };
  S.defineJob({
    id: 'makeroom', room: 'control', artist: 'lila', title: 'Make Some Room', variants: 2,
    request: MR_V[0].request,
    requestFor: (v) => MR_V[v % 2].request,
    artistFor: (v) => MR_V[v % 2].who,
    thanksFor: (v) => MR_V[v % 2].thanks,
    goals: (v) => [
      { id: 'ab', text: 'Compare the starting mix with your mix' },
      { id: 'clear', text: 'Make the ' + MR_V[v % 2].leadName + ' clear using at least two tools: level, pan or EQ' },
      { id: 'big', text: 'Keep the guitar big (no more than 6 dB quieter, no deep cuts)' },
    ],
    hints: (v) => [
      'Three tools: **level** (who is louder), **pan** (left-right space) and **EQ** (which frequencies each part gets).',
      'Try panning them apart — guitar one way, ' + MR_V[v % 2].leadName + ' the other — then add a second move.',
      MR_V[v % 2].hint,
    ],
    reed: [
      'When two parts share the same frequencies at the same time and place, the louder one hides the quieter one. That\'s called **masking**.',
      'Panning gives each part its own place in the stereo picture, so your ears can separate them.',
      'EQ can carve a little room in one part exactly where the other part needs to speak. Consonants that make words understandable sit around 2–4 kHz.',
    ],
    learned: ['Parts that share frequencies **mask** each other.', '**Level, pan and EQ** each make room in a different way.', 'There\'s more than one good mix.'],
    mount(api) {
      const V = MR_V[api.variant % 2];
      const st0 = mrStart(V);
      const mix = { channels: { gtr: S.mixer.defaultChannel(st0.gtr), [V.lead]: S.mixer.defaultChannel(st0[V.lead]) }, reverb: { decay: 1.2, predelay: 0.02, damp: 0.4 }, echo: { time: 0.3, feedback: 0.2 }, comp: null, master: 0 };
      const start = S.util.clone(mix);
      const stems = [{ name: 'gtr', key: 'guitar', fn: A.lib.guitar }, { name: V.lead, key: V.key, fn: V.fn }];
      const p = api.player('mr');
      const heard = { start: false, mine: false };
      const explain = h('ul.its-explain', { 'aria-live': 'polite' });
      const visual = h('div.its-assist-only.its-spacepic');
      const L = V.leadName;
      function evaluate() {
        if (p.graph && p.graph.mine) p.graph.set(mix);
        const t = mrTools(mix.channels, V);
        api.goal('clear', t.count >= 2);
        api.goal('big', t.guitarBig);
        S.clear(explain).append(
          h('li' + (t.space ? '.ok' : ''), (t.space ? '✓ ' : '· ') + 'Space: ' + (t.space ? 'guitar and ' + L + ' sit in different places left-to-right, so you can hear the ' + L + '.' : 'pan them at least 60 apart to give each its own place.')),
          h('li' + (t.pocket ? '.ok' : ''), (t.pocket ? '✓ ' : '· ') + 'Pocket: ' + (t.pocket ? 'your EQ makes room for the ' + L + '.' : V.pocketTip)),
          h('li' + (t.balance ? '.ok' : ''), (t.balance ? '✓ ' : '· ') + 'Balance: ' + (t.balance ? 'the ' + L + ' sits a little above the guitar.' : 'the ' + L + ' is at least 2 dB below where it needs to be.')),
          h('li' + (t.guitarBig ? '.ok' : '.bad'), (t.guitarBig ? '✓ ' : '✗ ') + '“Keep the guitar big”: ' + (t.guitarBig ? 'the guitar is still full and strong.' : 'the guitar has been pulled down or cut too far.')));
        const x = (pan) => 50 + pan * 40;
        const g = mix.channels.gtr, k = mix.channels[V.lead];
        visual.innerHTML = `<svg viewBox="0 0 100 40" role="img" aria-label="Stereo picture"><line x1="10" y1="35" x2="90" y2="35" stroke="currentColor"/><text x="10" y="39" font-size="3">L</text><text x="89" y="39" font-size="3">R</text><ellipse cx="${x(g.pan)}" cy="${22 - g.gain * 0.6}" rx="${14 + g.eqGain * 0.6}" ry="9" fill="#0C8F71" opacity="0.5"/><text x="${x(g.pan)}" y="${23 - g.gain * 0.6}" font-size="3.5" text-anchor="middle">guitar</text><ellipse cx="${x(k.pan)}" cy="${18 - k.gain * 0.6}" rx="${8 + k.eqGain * 0.4}" ry="5" fill="#D42A7C" opacity="0.6"/><text x="${x(k.pan)}" y="${19 - k.gain * 0.6}" font-size="3.5" text-anchor="middle">${L}</text></svg>`;
        api.data.mix = S.util.clone(mix.channels);
      }
      const playStart = () => { const gr = p.play(S.mixer.graph(stems, start)); if (gr) { heard.start = true; if (heard.mine) api.goal('ab'); } };
      const playMine = () => { const gr = p.play((ctx, t0) => Object.assign(S.mixer.graph(stems, mix)(ctx, t0), { mine: true })); if (gr) { heard.mine = true; if (heard.start) api.goal('ab'); } };
      api.el.appendChild(h('div.its-panel',
        h('div.row', h('button.btn.listen', { type: 'button', id: 'its-mr-start', onclick: playStart }, '▶ A: starting mix'), h('button.btn.listen', { type: 'button', id: 'its-mr-mine', onclick: playMine }, '▶ B: your mix (live)'), h('button.btn.small', { type: 'button', onclick: () => p.stop() }, '■ Stop')),
        S.mixer.ui(mix, { names: ['gtr', V.lead], labels: { gtr: 'Guitar', [V.lead]: V.leadLabel }, show: { rev: false, echo: false, mute: false }, onChange: evaluate }),
        h('h3', 'What your mix does for ' + S.PEOPLE[V.who].name.split(' ')[0] + '\'s request'), explain, visual));
      evaluate();
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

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
    id: 'hotline', room: 'control', artist: 'juniper', title: 'Headphone Hotline', variants: 2, scene: true,
    request: HOT[0].text,
    requestFor: (v) => HOT[v % 2].text,
    goals: (v) => [
      { id: 'more', text: 'Give the performer clearly more ' + (HOT[v % 2].want === 'gtr' ? 'guitar' : 'bass') + ' in the headphone (cue) mix' },
      { id: 'keep', text: 'Leave the record mix exactly as it was' },
      { id: 'switch', text: 'Switch between the two feeds to check both' },
    ],
    hints: [
      'The faders on the **desk** are the **record mix**. The knobs on the **cue box** are the **cue mix** — only the performer hears it.',
      'At the cue box, raise the send for the instrument they asked for by 6 dB or more. Leave the desk faders alone.',
      'While the band plays, listen at the **speakers** and in the **booth** (or use **Listen to**) to flip between the control room and their headphones.',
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
      const who = S.PEOPLE[brief.who];
      const first = who.name.split(' ')[0];
      const inst = brief.want === 'gtr' ? 'guitar' : 'bass';
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const resetBtn = h('button.btn.small', { type: 'button', hidden: true, onclick: () => { Object.assign(rec, recStart); recSliders.forEach((s, i) => s.set(recStart[PARTS[i][0]], true)); update(); } }, 'Reset the record mix');

      // ---------- the control room: speakers (record mix), desk faders, cue box, booth (cue mix) ----------
      const HL_ST = ['speakers', 'desk', 'cue', 'booth'];
      const HL_X = { speakers: 120, desk: 364, cue: 590, booth: 722 }; // where the engineer stands
      const HL_HIT = { speakers: [20, 215], desk: [215, 505], cue: [505, 680], booth: [680, 890] };
      const SHORT = { vox: 'VOX', gtr: 'GTR', bass: 'BASS', drums: 'DRM' };
      const lvl = (db) => clamp((db + 30) / 36, 0, 1);
      const meter = (x0, kind) => PARTS.map(([id], i) => `<rect class="hl-bar${id === brief.want ? ' want' : ''}" data-mix="${kind}" data-ch="${id}" x="${x0 + 14 + i * 40}" y="56" width="26" height="40"/><text x="${x0 + 27 + i * 40}" y="110" text-anchor="middle" class="hl-small">${SHORT[id]}</text>`).join('');
      const stage = S.svg(`<svg class="its-w-stage its-hl" viewBox="0 0 900 330" role="application" tabindex="0" aria-label="The control room. Left and right arrows walk between the speakers, the desk, the cue box and the booth window; Enter listens or picks up the controls there.">
        <rect width="900" height="330" fill="#2E2A55"/><rect y="300" width="900" height="30" fill="#4A3B5E"/>
        <text x="450" y="26" text-anchor="middle" class="its-w-sign">CONTROL ROOM</text>
        <rect x="22" y="36" width="180" height="82" rx="6" fill="#121129" stroke="#8E8BC4" stroke-width="2"/><text x="112" y="50" text-anchor="middle" class="hl-tag">RECORD MIX</text>${meter(22, 'rec')}
        <g class="hl-spk"><rect x="30" y="128" width="62" height="92" rx="6" fill="#1B1838" stroke="#8E8BC4" stroke-width="3"/><circle cx="61" cy="150" r="10" fill="#3A3764"/><circle cx="61" cy="190" r="20" fill="#3A3764" stroke="#121129" stroke-width="3"/>
          <rect x="128" y="128" width="62" height="92" rx="6" fill="#1B1838" stroke="#8E8BC4" stroke-width="3"/><circle cx="159" cy="150" r="10" fill="#3A3764"/><circle cx="159" cy="190" r="20" fill="#3A3764" stroke="#121129" stroke-width="3"/>
          <path d="M61 220 V300 M159 220 V300" stroke="#4F4C72" stroke-width="5"/></g>
        <path class="hl-waves" d="M196 168 q12 22 0 44 M208 158 q18 32 0 64 M100 168 q-12 22 0 44"/>
        <path class="hl-wire rec" d="M246 204 C 222 204 214 176 192 176"/>
        <path d="M226 300 L246 140 L482 140 L502 300 Z" fill="#3A3560" stroke="#1B1838" stroke-width="3"/>
        <text x="364" y="132" text-anchor="middle" class="hl-tag">DESK · RECORD FADERS</text><circle class="hl-warn" cx="470" cy="154" r="7"/>
        ${PARTS.map(([id], i) => `<rect x="${267 + i * 52}" y="150" width="6" height="120" rx="3" fill="#121129"/><rect class="hl-fader" data-ch="${id}" x="${256 + i * 52}" y="-7" width="28" height="14" rx="3" fill="#DADCEB" stroke="#1B1838" stroke-width="2"/><text x="${270 + i * 52}" y="290" text-anchor="middle" class="hl-small">${SHORT[id]}</text>`).join('')}
        <path class="hl-wire cue" d="M660 196 C 676 196 672 150 690 150"/>
        <text x="590" y="162" text-anchor="middle" class="hl-tag">CUE A → ${first.toUpperCase()}</text>
        <rect x="520" y="170" width="140" height="64" rx="8" fill="#1B1838" stroke="#3AD4A9" stroke-width="3"/><path d="M590 234 V300 M570 300 H610" stroke="#4F4C72" stroke-width="5"/>
        ${PARTS.map(([id], i) => `<circle cx="${539 + i * 34}" cy="198" r="12" fill="#3A3764" stroke="${id === brief.want ? '#FFD166' : '#B4B0DA'}" stroke-width="2.5"/><line class="hl-knob" data-ch="${id}" x1="0" y1="0" x2="0" y2="-10" stroke="#fff" stroke-width="3" stroke-linecap="round"/><text x="${539 + i * 34}" y="226" text-anchor="middle" class="hl-small">${SHORT[id]}</text>`).join('')}
        <rect x="698" y="36" width="186" height="82" rx="6" fill="#121129" stroke="#3AD4A9" stroke-width="2"/><text x="791" y="50" text-anchor="middle" class="hl-tag tight">${first.toUpperCase()}'S HEADPHONES</text>${meter(698, 'cue')}
        <rect class="hl-booth" x="690" y="126" width="194" height="138" rx="6" fill="#244A5A" stroke="#1B1838" stroke-width="4"/><path d="M706 140 L736 140 L712 176 Z" fill="#fff" opacity="0.25"/>
        <g transform="translate(${787 - 50 * 0.66} ${262 - 158 * 0.66}) scale(0.66)">${ui.figure(Object.assign({}, who.look, { accessory: 'headphones' }))}</g>
        <circle class="hl-glow" cx="787" cy="${262 - 158 * 0.66 + 30}" r="30"/>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
        <g class="its-w-eng">${'<g transform="scale(0.72)">' + ui.figure(S.host.character().look, S.host.wardrobe.wornStudio()) + '</g>'}</g>
        ${Object.entries(HL_HIT).map(([k, [x0, x1]]) => `<rect class="its-w-hit" data-station="${k}" x="${x0}" y="30" width="${x1 - x0}" height="280" fill="transparent"/>`).join('')}
      </svg>`);
      const eng = stage.querySelector('.its-w-eng');
      const pointer = stage.querySelector('.its-w-point');
      function drawRoom(kept, more) {
        PARTS.forEach(([id], i) => {
          stage.querySelector(`.hl-fader[data-ch="${id}"]`).setAttribute('transform', `translate(0 ${(270 - lvl(rec[id]) * 120).toFixed(1)})`);
          stage.querySelector(`.hl-knob[data-ch="${id}"]`).setAttribute('transform', `translate(${539 + i * 34} 198) rotate(${(lvl(cue[id]) * 270 - 135).toFixed(0)})`);
          [['rec', rec], ['cue', cue]].forEach(([k, store]) => { const b = stage.querySelector(`.hl-bar[data-mix="${k}"][data-ch="${id}"]`); const ht = 4 + lvl(store[id]) * 36; b.setAttribute('height', ht.toFixed(1)); b.setAttribute('y', (96 - ht).toFixed(1)); });
        });
        stage.classList.toggle('rec-changed', !kept);
        stage.classList.toggle('cue-ok', more);
        stage.classList.toggle('hear-rec', listen === 'rec');
        stage.classList.toggle('hear-cue', listen === 'cue');
      }

      // ---------- the performer talks back ----------
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', first + ' (talkback): '), h('span', '“' + brief.text + '”'));
      const say = (t) => { bubble.lastChild.textContent = '“' + t + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
      let was = { kept: true, more: false, crowded: false };

      function update() {
        if (p.graph) p.graph.set();
        const kept = PARTS.every(([id]) => rec[id] === recStart[id]);
        const up = cue[brief.want] - cueStart[brief.want];
        const others = PARTS.filter(([id]) => id !== brief.want).map(([id]) => cue[id] - cueStart[id]);
        const more = up >= 6 && up - Math.max(...others) >= 4;
        const crowded = up >= 6 && !more;
        api.goal('keep', kept);
        api.goal('more', more);
        resetBtn.hidden = kept;
        if (!kept) fb.textContent = 'Careful: that\'s the RECORD mix. Everyone who hears the song gets that change, not just the performer.';
        else if (more) fb.textContent = 'The cue mix has more ' + inst + ' and the record mix is untouched. Flip between the feeds to hear it.';
        else if (listen === 'rec' && p.playing && PARTS.some(([id]) => cue[id] !== cueStart[id])) fb.textContent = 'The speakers play the record mix, so cue knobs change nothing out here. Listen in the booth to hear them.';
        else fb.textContent = '';
        // The aha: a record fader never reaches the headphones; a cue send never reaches the record.
        if (!kept && was.kept) say('Did you change something? My headphones sound exactly the same.');
        else if (more && !was.more) say('There it is! Now I can hear the ' + inst + '.');
        else if (crowded && !was.crowded) say('Everything got louder, but the ' + inst + ' is still buried.');
        else if (!more && was.more) say('Aw, the ' + inst + ' faded out again.');
        was = { kept, more, crowded };
        if (api.met('more') && api.met('keep') && heard.rec && heard.cue) api.goal('switch');
        drawRoom(kept, more);
      }
      const listenSeg = ui.seg('Listen to:', [{ value: 'rec', label: '🔊 Control room (record mix)' }, { value: 'cue', label: '🎧 ' + who.name + '\'s headphones (cue mix)' }], 'rec', (v) => setListen(v));
      function setListen(v) {
        listen = v; listenSeg.set(v);
        if (p.playing) {
          heard[v] = true;
          if (v === 'cue') say(api.met('more') ? 'Yes! That\'s the mix I need.' : 'Hear that? The ' + inst + ' is barely there in here.');
        }
        update();
        if (!p.playing && !fb.textContent) fb.textContent = 'Press ▶ Play the band to hear this feed.'; // never hide the record-mix warning
      }
      const mkRow = (store, title, cls) => PARTS.map(([id, label]) => ui.slider({ key: cls + '.' + id, label, min: -30, max: 6, step: 1, value: store[id], fmt: (v) => (v > 0 ? '+' : '') + v + ' dB', onInput: (v) => { store[id] = v; update(); } }));
      const recSliders = mkRow(rec, 'Record mix', 'rec');
      const cueSliders = mkRow(cue, 'Cue mix', 'cue');
      cueSliders.forEach((s, i) => { if (PARTS[i][0] === brief.want) s.zone([cueStart[brief.want] + 6, 6]); });

      // ---------- stations ----------
      let at = 'speakers';
      const panel = h('div.its-w-panel');
      const stBtns = {};
      function showPanel(k) {
        S.clear(panel);
        if (k === 'speakers') panel.append(h('h3', '🔊 Control-room speakers'), h('p.small', 'These play the record mix: what goes on the recording, and what everyone hears later.'), h('button.btn.primary', { type: 'button', id: 'its-act-speakers', onclick: () => setListen('rec') }, '🔊 Listen to the record mix here'));
        else if (k === 'desk') panel.append(h('h3', '🎚️ The desk: record faders'), h('p.small', 'The big faders set the record mix. Move one and the recording itself changes, not just one person\'s headphones.'), h('div.its-mixrow.rec', recSliders.map((s) => s.el), resetBtn));
        else if (k === 'cue') panel.append(h('h3', '🎛️ Cue send A → ' + who.name + '\'s headphones'), h('p.small', 'Each channel has its own send knob for the headphone mix. Only the performer hears it; the recording never does.'), h('div.its-mixrow.cue', cueSliders.map((s) => s.el)));
        else panel.append(h('h3', '🎧 In ' + first + '\'s headphones'), h('p.small', 'Put on a spare pair and hear exactly what the performer hears.'), h('button.btn.primary', { type: 'button', id: 'its-act-phones', onclick: () => setListen('cue') }, '🎧 Listen to ' + first + '\'s headphones'));
      }
      function goTo(k) {
        at = k;
        eng.style.transform = `translate(${HL_X[k] - 36}px, ${302 - 113}px)`;
        eng.classList.remove('walk'); void eng.getBoundingClientRect(); eng.classList.add('walk');
        Object.entries(stBtns).forEach(([id, b]) => b.setAttribute('aria-pressed', String(id === k)));
        showPanel(k);
      }
      const LABEL = { speakers: '🔊 Speakers', desk: '🎚️ Desk', cue: '🎛️ Cue box', booth: '🎧 Booth' };
      const stationBar = h('nav.its-w-stations.four', { 'aria-label': 'Places in the control room' },
        HL_ST.map((k) => (stBtns[k] = h('button.btn', { type: 'button', id: 'its-st-' + k, dataset: { station: k }, onclick: () => goTo(k) }, LABEL[k]))));
      stage.querySelectorAll('.its-w-hit').forEach((r) => r.addEventListener('click', () => goTo(r.dataset.station)));
      stage.addEventListener('keydown', (e) => {
        const i = HL_ST.indexOf(at);
        if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); goTo(HL_ST[i - 1]); }
        else if (e.key === 'ArrowRight' && i < HL_ST.length - 1) { e.preventDefault(); goTo(HL_ST[i + 1]); }
        else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (at === 'speakers') setListen('rec'); else if (at === 'booth') setListen('cue'); else panel.querySelector('input').focus();
        }
      });

      // ---------- Benny points at the next useful thing ----------
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const tip = () => {
        if (!api.met('keep')) return { station: 'desk', text: 'A record fader moved. That changes the recording, not ' + first + '\'s headphones. Put it back with Reset the record mix.' };
        if (!heard.cue) return { station: 'booth', text: 'Start the band and listen in ' + first + '\'s headphones first. Can you hear the ' + inst + '?' };
        if (!api.met('more')) return { station: 'cue', text: 'The cue box feeds ' + first + '\'s headphones. Turn up the ' + inst + ' send there, and leave the others.' };
        if (!api.met('switch')) return { station: heard.rec ? 'booth' : 'speakers', text: 'Now check both feeds while the band plays: the speakers, then the headphones.' };
        return { station: null, text: 'Two mixes, both right. Wrap the session!' };
      };
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        Object.values(stBtns).forEach((b) => b.classList.remove('its-pulse'));
        if (t.station) {
          stBtns[t.station].classList.add('its-pulse');
          pointer.setAttribute('transform', `translate(${{ speakers: 110, desk: 364, cue: 590, booth: 787 }[t.station]} 170)`);
          pointer.setAttribute('opacity', '1');
          setTimeout(() => pointer.setAttribute('opacity', '0'), 3500);
        }
      } }, '💬 Benny, what should I look at?');
      ui.live(() => stage.classList.toggle('rolling', p.playing));

      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', stage),
        h('div.row.its-w-controls', ui.playBtn('Play the band (loops)', p, build, { onPlay: () => { heard[listen] = true; update(); } }), benny),
        listenSeg, stationBar, bennyBox, panel, fb));
      update();
      goTo('speakers');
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

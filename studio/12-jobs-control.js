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
      const hideHint = ui.deadline(() => pointer.setAttribute('opacity', '0'), 3500);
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
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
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
          hideHint();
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
    id: 'comp', room: 'control', artist: 'lila', title: 'Compression Coach', variants: 2, scene: true,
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
      'Drag the **ceiling** (threshold) down until it cuts through the tall bars. Then push the **squash lever** (ratio) up until the bars get closer.',
      'Watch the bracket next to the bars: you want the four lines within 6 dB of each other.',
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
      let compared = null; // what has been heard of the finished settings; starts again when they stop fitting
      let measured = null;
      const build = (opts) => (ctx, t0) => {
        const s = A.src(ctx, 'uneven', A.lib.uneven, t0, { loop: !(opts && opts.once) });
        const c = A.fx.comp(ctx, Object.assign({}, st, opts && opts.force));
        s.connect(c.input);
        const g = { out: c.out, sources: [s], dur: opts && opts.once ? DUR : 600, set: (q) => c.set(q), reduction: c.reduction, t0 };
        if (ctx === A.ctx) { g.inTap = A.tap(s); g.outTap = A.tap(c.out); }
        return g;
      };
      const chart = h('div.its-lines');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const spreadOut = h('p.its-spread', { 'aria-live': 'polite' });
      let measureTimer = 0; let seq = 0; let measuring = false;
      const measurementOwner = S.current;
      // The dry (bypassed) take never changes, so it is rendered once per visit; only the compressed take is
      // rendered again when a control moves. The compressor is held neutral in the dry render.
      let dryJob = null;
      const dryRender = () => dryJob || (dryJob = A.render(build({ once: true, force: { bypass: true, matchGain: 1, threshold: 0, ratio: 1, attack: 0.003, release: 0.25 } }), DUR)
        .catch((e) => { dryJob = null; throw e; }));
      async function measure() {
        if (measurementOwner !== S.current) return;
        const my = ++seq;
        setMeasuring(true);
        let dry, wet;
        try {
          dry = await dryRender();
          if (my !== seq || measurementOwner !== S.current) return;
          wet = await A.render(build({ once: true, force: { bypass: false } }), DUR);
        } catch (e) {
          if (my === seq) setMeasuring(false); // never leave the bypass locked; it keeps the last matched level
          return;
        }
        if (my !== seq) return;
        setMeasuring(false);
        const dl = lines.map(([a, b]) => A.rmsDb(dry, a, b));
        const wl = lines.map(([a, b]) => A.rmsDb(wet, a, b));
        const spreadD = Math.max(...dl) - Math.min(...dl);
        const spreadW = Math.max(...wl) - Math.min(...wl);
        st.matchGain = dbToLin(A.rmsDb(wet) - A.rmsDb(dry));
        if (p.graph && p.graph.set) p.graph.set({ matchGain: st.matchGain });
        measured = { dl, wl, spreadD, spreadW };
        drawChart();
        evaluate();
        drawPic(); react();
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
      function checkCompare() {
        if (!api.met('shape')) { compared = null; return; }
        if (!compared) compared = { on: false, off: false };
        if (p.playing) compared[st.bypass ? 'off' : 'on'] = true;
        if (compared.on && compared.off) api.goal('compare');
      }
      const remeasure = () => { seq++; setMeasuring(true); clearTimeout(measureTimer); measureTimer = setTimeout(measure, 250); };
      const upd = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); remeasure(); drawPic(); };
      const thr = ui.slider({ key: 'threshold', label: 'Threshold', min: -50, max: 0, step: 1, value: st.threshold, fmt: (v) => v + ' dB', onInput: upd('threshold'), zone: [-38, -18] });
      const rat = ui.slider({ key: 'ratio', label: 'Ratio', min: 1, max: 20, step: 0.5, value: st.ratio, fmt: (v) => v + ':1', onInput: upd('ratio'), zone: [2.5, 8] });
      const att = ui.slider({ key: 'attack', label: 'Attack', min: 0.001, max: 0.08, step: 0.001, value: st.attack, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: upd('attack'), zone: [api.variant % 2 ? 0.02 : 0.01, 0.08] });
      const rel = ui.slider({ key: 'release', label: 'Release', min: 0.02, max: 1, step: 0.01, value: st.release, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: upd('release'), zone: [0.06, api.variant % 2 ? 0.2 : 0.4] });
      const stage2 = h('div.its-stage2', { hidden: true }, h('h3', 'Stage 2 · Attack and release'), att.el, rel.el);
      const bypassSeg = ui.seg('Hear:', [{ value: false, label: 'Compressed' }, { value: true, label: 'Bypass (loudness-matched)' }], false, (v) => {
        if (v && measuring && !st.bypass) { bypassSeg.set(false); return; } // its level isn't matched to the new settings yet
        st.bypass = v; if (p.graph && p.graph.set) p.graph.set({ bypass: v, matchGain: st.matchGain });
        if (measuring) setMeasuring(true); // back on Compressed mid-measurement: the bypass waits again
        if (p.playing) { heard[v ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('listen'); checkCompare(); }
      });
      // Until the levels for the current settings are measured, the bypass can't be loudness-matched,
      // so it waits (otherwise it could sound louder or quieter, the very bias this job teaches against).
      const bypassBtn = bypassSeg.querySelector('[data-value="true"]');
      function setMeasuring(on) {
        measuring = on;
        if (!bypassBtn) return;
        const lock = on && !st.bypass; // already listening to the bypass: its level updates when the measurement lands
        bypassBtn.disabled = lock;
        bypassBtn.setAttribute('aria-disabled', String(lock));
        bypassBtn.textContent = on ? 'Measuring levels…' : 'Bypass (loudness-matched)';
      }
      // ---------- the line-up: four lines, the ceiling (threshold), the squash lever (ratio), one word up close ----------
      const who = S.PEOPLE[api.variant % 2 ? 'mara' : 'lila']; const first = who.name.split(' ')[0];
      const punchy = api.variant % 2 === 1;
      const BASE = 300; const Y = (db) => BASE - clamp((db + 50) / 50, 0, 1) * 240;   // -50..0 dB → 300..60
      const COLX = [70, 180, 290, 400]; const CW = 70;
      const LEV = { x: 535, y0: 80, y1: 280 };                                          // 1:1 at the bottom, 20:1 at the top
      const levY = () => LEV.y1 - (st.ratio - 1) / 19 * (LEV.y1 - LEV.y0);
      const CU = { x0: 600, x1: 880, y: 262, T: 0.7, w0: 0.02, w1: 0.22, w2: 0.34 };    // one word (w0..w1) and the start of the next (w2)
      const cx = (t) => CU.x0 + clamp(t / CU.T, 0, 1) * (CU.x1 - CU.x0);
      const pic = S.svg(`<svg class="its-w-stage its-cc" viewBox="0 0 900 340" role="application" tabindex="0" aria-label="${first}'s four lines as bars, with a ceiling for the threshold and a squash lever for the ratio. Up and down arrows move the ceiling; left and right move the lever. In stage 2, Page Up and Page Down change the attack and plus and minus change the release.">
        <rect width="900" height="340" fill="#1B1838"/>
        <text x="270" y="28" text-anchor="middle" class="its-w-sign">${first.toUpperCase()}'S FOUR LINES</text>
        <line x1="40" x2="500" y1="${BASE}" y2="${BASE}" stroke="#4F4C72" stroke-width="2"/>
        ${COLX.map((x, i) => `<rect class="cc-ghost" data-i="${i}" x="${x}" width="${CW}" rx="4"/><rect class="cc-bar" data-i="${i}" x="${x}" width="${CW}" rx="4"/><text class="cc-lab" x="${x + CW / 2}" y="${BASE + 20}" text-anchor="middle">Line ${i + 1}</text>`).join('')}
        <rect class="cc-press" x="40" width="460" y="0" height="8" rx="3"/>
        <line class="cc-thr" x1="40" x2="500"/><rect class="cc-thrhit" x="40" width="460" height="26"/>
        <text class="cc-thrtxt cc-small" x="44"></text>
        <g class="cc-spread"><path class="cc-brace"/><text class="cc-sptxt cc-small"></text></g>
        <line class="cc-track" x1="${LEV.x}" x2="${LEV.x}" y1="${LEV.y0}" y2="${LEV.y1}"/>
        <text x="${LEV.x}" y="${LEV.y0 - 12}" text-anchor="middle" class="cc-small">SQUASH</text><text x="${LEV.x}" y="${LEV.y1 + 22}" text-anchor="middle" class="cc-small">GENTLE</text>
        <g class="cc-knob"><circle r="17"/><text y="4" text-anchor="middle" class="cc-ktxt"></text></g>
        <g class="cc-close">
          <rect x="582" y="40" width="306" height="290" rx="8" class="cc-cubg"/>
          <text x="735" y="58" text-anchor="middle" class="cc-small">STAGE 2 · ONE WORD, UP CLOSE</text>
          <path class="cc-wdry"/><path class="cc-wwet"/>
          <text class="cc-note1 cc-small" x="${cx(CU.w0)}" y="${CU.y + 20}"></text><text class="cc-note2 cc-small" x="${cx(CU.w2) - 4}" y="${CU.y + 38}" text-anchor="middle"></text>
          <g class="cc-att"><line y1="0" y2="${CU.y - 98}" class="cc-hline"/><circle r="12"/><text y="-18" text-anchor="middle" class="cc-small">attack</text></g>
          <g class="cc-rel"><line y1="0" y2="${CU.y - 98}" class="cc-hline"/><circle r="12"/><text y="-18" text-anchor="middle" class="cc-small">release</text></g>
          <text class="cc-lock" x="735" y="180" text-anchor="middle">Opens when the lines are even</text>
        </g>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      </svg>`);
      const pointer = pic.querySelector('.its-w-point');
      const q = (s) => pic.querySelector(s);
      // The word close-up: a crisp start (the consonant), a vowel, then the next word. The compressor's grip grows over the
      // attack time while the word is loud and lets go over the release time after it stops.
      function wordCurves() {
        const R = 0.4 * clamp((st.ratio - 1) / 5, 0, 1) * clamp((-st.threshold) / 30, 0, 1);
        const dry = []; const wet = []; let g = 0; const dt = 0.002;
        for (let t = 0; t <= CU.T; t += dt) {
          const inA = t >= CU.w0 && t <= CU.w1; const inB = t >= CU.w2;
          const start = inA ? t - CU.w0 : inB ? t - CU.w2 : 1;
          const v = inA || inB ? (start < 0.018 ? 1 : 0.62) : 0.04;
          if (inA || inB) g += (R - g) * (1 - Math.exp(-dt / Math.max(0.001, st.attack)));
          else g *= Math.exp(-dt / Math.max(0.01, st.release));
          dry.push([t, v]); wet.push([t, v * (1 - g)]);
        }
        return { dry, wet };
      }
      const pathOf = (pts) => 'M' + pts.map(([t, v]) => cx(t).toFixed(1) + ' ' + (CU.y - v * 150).toFixed(1)).join(' L');
      function drawPic() {
        const ty = Y(st.threshold);
        q('.cc-thr').setAttribute('y1', ty); q('.cc-thr').setAttribute('y2', ty); q('.cc-thrhit').setAttribute('y', ty - 13);
        const tt = q('.cc-thrtxt'); tt.setAttribute('y', Math.max(48, ty - 8)); tt.textContent = 'ceiling (threshold) ' + st.threshold + ' dB';
        const ky = levY(); q('.cc-knob').setAttribute('transform', `translate(${LEV.x} ${ky.toFixed(1)})`); q('.cc-ktxt').textContent = (st.ratio % 1 ? st.ratio.toFixed(1) : st.ratio) + '';
        if (measured) {
          measured.dl.forEach((d, i) => {
            const g = q(`.cc-ghost[data-i="${i}"]`); g.setAttribute('y', Y(d)); g.setAttribute('height', BASE - Y(d));
            const b = q(`.cc-bar[data-i="${i}"]`); b.setAttribute('y', Y(measured.wl[i])); b.setAttribute('height', BASE - Y(measured.wl[i]));
          });
          const hi = Math.max(...measured.wl); const lo = Math.min(...measured.wl);
          const ok = measured.spreadW <= 6 && st.ratio <= 10 && st.threshold >= -45; // same test as the 'even' goal
          q('.cc-brace').setAttribute('d', `M478 ${Y(hi)} H490 V${Y(lo)} H478`);
          const sp = q('.cc-sptxt'); sp.setAttribute('x', 494); sp.setAttribute('y', ((Y(hi) + Y(lo)) / 2 + 4).toFixed(1));
          sp.textContent = measured.spreadW.toFixed(1) + ' dB';
          q('.cc-spread').setAttribute('class', 'cc-spread' + (ok ? ' ok' : ''));
        }
        const { dry, wet } = wordCurves();
        q('.cc-wdry').setAttribute('d', pathOf(dry)); q('.cc-wwet').setAttribute('d', pathOf(wet));
        q('.cc-att').setAttribute('transform', `translate(${cx(CU.w0 + st.attack).toFixed(1)} 98)`);
        q('.cc-rel').setAttribute('transform', `translate(${cx(CU.w1 + st.release).toFixed(1)} 98)`);
        const crisp = st.attack >= (punchy ? 0.02 : 0.01);
        q('.cc-note1').textContent = crisp ? 'word start gets through' : 'word start squashed';
        q('.cc-note1').setAttribute('class', 'cc-note1 cc-small ' + (crisp ? 'good' : 'bad'));
        const n2 = st.release < 0.06 ? 'lets go mid-word: pumping' : st.release > (punchy ? 0.2 : 0.4) ? 'still holding on' : 'let go in time';
        q('.cc-note2').textContent = n2; q('.cc-note2').setAttribute('class', 'cc-note2 cc-small ' + (n2 === 'let go in time' ? 'good' : 'bad'));
        pic.classList.toggle('stage2', stage === 2);
      }
      // While it plays: the line being sung lights up and the ceiling presses down by the live gain reduction.
      ui.live(() => {
        const gr = p.graph; const live = p.playing && gr && gr.t0 !== undefined && A.ctx;
        const t = live ? (A.ctx.currentTime - gr.t0) % DUR : -1;
        COLX.forEach((_, i) => q(`.cc-bar[data-i="${i}"]`).classList.toggle('on', Boolean(live && t >= lines[i][0] && t <= lines[i][1])));
        const red = live && !st.bypass && gr.reduction ? Math.min(0, gr.reduction()) : 0;
        q('.cc-press').setAttribute('y', (Y(st.threshold) - 8 + Math.min(36, -red * 2.5)).toFixed(1)); // the lid pushes down by the live gain reduction
        pic.classList.toggle('rolling', Boolean(live));
      });

      // ---------- the picture drives the sliders (one set of numbers) ----------
      const SL = { threshold: thr, ratio: rat, attack: att, release: rel };
      const setKey = (k, v) => { const s = SL[k]; const lo = Number(s.input.min); const hi = Number(s.input.max); const step = Number(s.input.step); const val = Math.round(clamp(v, lo, hi) / step) * step; if (Math.abs(s.get() - val) < step / 2) return; s.set(Number(val.toFixed(3))); };
      const toSvg = (e) => { const pt = pic.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(pic.getScreenCTM().inverse()); };
      let drag = null; let dragId = null; let held = null;
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', first + ' (talkback): '), h('span', '“' + (punchy ? 'My chorus lines are all over the place. Even them out, but keep it lively and punchy.' : 'Some of my lines jump out and some disappear. Can you even it out, without squashing the life out of it?') + '”'));
      const say = (s) => { if (drag) { held = s; return; } bubble.lastChild.textContent = '“' + s + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
      const GRAB = '.cc-thrhit, .cc-thr, .cc-knob, .cc-track, .cc-att, .cc-rel';
      pic.addEventListener('touchstart', (e) => { if (drag || (e.target.closest && e.target.closest(GRAB))) e.preventDefault(); }, { passive: false });
      pic.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return; // right-click or pen barrel never starts a drag
        const g = e.target.closest(GRAB);
        if (drag || !g) return;
        if ((g.closest('.cc-att') || g.closest('.cc-rel')) && stage !== 2) return;
        drag = g.closest('.cc-att') ? 'attack' : g.closest('.cc-rel') ? 'release' : g.closest('.cc-knob') || g.classList.contains('cc-track') ? 'ratio' : 'threshold';
        dragId = e.pointerId;
        pic.classList.add('dragging');
        try { pic.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        e.preventDefault();
        move(e);
      });
      const move = (e) => {
        const pt = toSvg(e); const t = (pt.x - CU.x0) / (CU.x1 - CU.x0) * CU.T;
        if (drag === 'threshold') setKey('threshold', (BASE - pt.y) / 240 * 50 - 50);
        else if (drag === 'ratio') setKey('ratio', 1 + (LEV.y1 - pt.y) / (LEV.y1 - LEV.y0) * 19);
        else if (drag === 'attack') setKey('attack', t - CU.w0);
        else if (drag === 'release') setKey('release', t - CU.w1);
      };
      pic.addEventListener('pointermove', (e) => { if (drag && e.pointerId === dragId) move(e); });
      const endDrag = (e) => { if (!drag || (e && e.pointerId !== dragId)) return; drag = null; pic.classList.remove('dragging'); if (held) { say(held); held = null; } };
      pic.addEventListener('pointercancel', endDrag);
      window.addEventListener('pointerup', endDrag);
      ui.onLeave(() => { window.removeEventListener('pointerup', endDrag); clearTimeout(measureTimer); seq++; clearTimeout(tipTimer); });
      pic.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
        const k = { ArrowUp: ['threshold', 1], ArrowDown: ['threshold', -1], ArrowRight: ['ratio', 0.5], ArrowLeft: ['ratio', -0.5], PageUp: ['attack', 0.002], PageDown: ['attack', -0.002], '+': ['release', 0.01], '=': ['release', 0.01], '-': ['release', -0.01] }[e.key];
        if (!k) return;
        e.preventDefault();
        if ((k[0] === 'attack' || k[0] === 'release') && stage !== 2) { fb.textContent = 'Attack and release open in stage 2, once the lines are even.'; return; }
        setKey(k[0], st[k[0]] + k[1]);
      });

      // ---------- the artist hears what you did ----------
      const verdict = () => {
        if (st.ratio > 10 || st.threshold < -45) return 'squashed';
        if (!measured) return 'wait';
        if (measured.spreadW > 6) return st.threshold > -12 || st.ratio < 1.5 ? 'raw' : 'uneven';
        if (stage < 2) return 'even';
        const crisp = st.attack >= (punchy ? 0.02 : 0.01);
        if (!crisp) return 'dull';
        if (st.release < 0.06) return 'pump';
        if (st.release > (punchy ? 0.2 : 0.4)) return 'hold';
        return 'good';
      };
      const quiet = () => (measured ? measured.wl.indexOf(Math.min(...measured.wl)) + 1 : 2);
      const LINES = {
        squashed: () => 'Whoa, that\'s squashed flat. I sound like a robot.',
        raw: () => 'Line ' + quiet() + ' still disappears.',
        uneven: () => 'Closer! Line ' + quiet() + ' is still a bit hidden.',
        even: () => 'Now every line sits right there!',
        dull: () => 'The starts of my words went soft.',
        pump: () => 'It\'s wobbling, like it\'s breathing.',
        hold: () => 'It\'s still holding me down when the next word comes.',
        good: () => 'Crisp, smooth, and it still sounds like me!',
      };
      let was = 'raw';
      const STAGE1 = ['raw', 'uneven', 'squashed', 'wait', 'even'];
      const react = () => { const v = verdict(); if (v !== was && LINES[v]) say((STAGE1.includes(was) && !STAGE1.includes(v) ? LINES.even() + ' ' : '') + LINES[v]()); was = v; };
      // ---------- Benny points at the next useful thing ----------
      const reading = (fn) => () => (p.playing && p.graph && p.graph[fn] ? p.graph[fn]() : -90);
      const playBtn = ui.playBtn('Play the take (loops)', p, build(), { onPlay: () => { heard[st.bypass ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('listen'); checkCompare(); } });
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const WHERE = { threshold: () => [270, Y(st.threshold)], ratio: () => [LEV.x, levY()], attack: () => [cx(CU.w0 + st.attack), 98], release: () => [cx(CU.w1 + st.release), 98] };
      const tip = () => {
        if (!api.met('listen')) return { btn: p.playing ? bypassSeg : playBtn, text: p.playing ? 'While it plays, flip Hear to Bypass and back.' : 'Press Play. Watch the bars light up as each line plays: some are much taller than others.' };
        if (!api.met('even')) {
          if (verdict() === 'squashed') return { at: WHERE.ratio(), text: 'That\'s too much. Ease the squash lever back down, or raise the ceiling a little.' };
          if (st.threshold > -18) return { at: WHERE.threshold(), text: 'Drag the ceiling down until it cuts through the tall bars. That\'s the threshold.' };
          if (st.ratio < 2.5) return { at: WHERE.ratio(), text: 'Now push the squash lever up, so anything over the ceiling gets pushed down harder. That\'s the ratio.' };
          return { at: [490, 170], text: 'Watch the bracket by the bars: you want 6 dB or less between the loudest and the quietest line.' };
        }
        if (!api.met('shape')) {
          const v = verdict();
          if (v === 'dull') return { at: WHERE.attack(), text: 'Drag the attack handle right, so the start of each word gets through before the compressor grabs it.' };
          if (v === 'pump') return { at: WHERE.release(), text: 'Drag the release handle right: it lets go too fast, so the level wobbles.' };
          if (v === 'hold') return { at: WHERE.release(), text: 'Drag the release handle left, so it lets go before the next word.' };
          return { text: 'Give it a moment to measure, then check the notes under the word.' };
        }
        if (!api.met('compare')) return { btn: p.playing ? bypassSeg : playBtn, text: 'Last step: play it and flip Hear between Compressed and Bypass. The bypass is just as loud, so you only hear the evening-out.' };
        return { text: 'Even, alive and checked. Wrap the session!' };
      };
      let tipTimer = 0;
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        api.el.querySelectorAll('.its-pulse').forEach((b) => b.classList.remove('its-pulse'));
        if (t.btn) t.btn.classList.add('its-pulse');
        if (t.at) {
          pointer.setAttribute('transform', `translate(${t.at[0].toFixed(0)} ${t.at[1].toFixed(0)})`);
          pointer.setAttribute('opacity', '1');
          clearTimeout(tipTimer); tipTimer = setTimeout(() => pointer.setAttribute('opacity', '0'), 3500);
        }
      } }, '💬 Benny, what should I look at?');

      drawPic();
      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', pic),
        h('div.row.its-w-controls', playBtn, bypassSeg, benny),
        bennyBox,
        h('div.its-w-panel',
          h('div.its-meters', ui.meter('Input', reading('inTap')), ui.meter('Output', reading('outTap')), ui.meter('Gain reduction', () => (p.playing && p.graph && p.graph.reduction ? p.graph.reduction() : 0), { gr: true })),
          h('h3', 'Stage 1 · Threshold and ratio'), thr.el, rat.el, stage2,
          spreadOut, fb,
          h('details.its-numbers', h('summary', 'Line levels in numbers'), chart))));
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
    id: 'makeroom', room: 'control', artist: 'lila', title: 'Make Some Room', variants: 2, scene: true,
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
      'Drag them apart in the picture (that\'s pan): guitar one way, ' + MR_V[v % 2].leadName + ' the other. Then add a second move.',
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
      const explain = h('ul.its-explain'); // not live: a drag rebuilds it many times a second; the bubble speaks instead
      const L = V.leadName;
      const who = S.PEOPLE[V.who];
      const first = who.name.split(' ')[0];
      const PARTS2 = ['gtr', V.lead];
      const NAME = { gtr: 'guitar', [V.lead]: L };
      const ICON = { gtr: '🎸', keys: '🎹', vox: '🎤' };

      // ---------- the mix as heard from the chair: left-right is pan, height is level ----------
      const BANDS = [250, 500, 1000, 2000, 4000];
      const BX = (i) => 150 + i * 150; // shelf column centres
      const px = (pan) => 450 + pan * 300;
      const py = (gain) => 200 - (gain + 24) / 33 * 140;
      const rad = (ch, gain) => (ch === 'gtr' ? 34 : 24) + (gain + 24) / 33 * 18;
      const ghost = (ch) => { const c = start.channels[ch]; return `<circle class="mr-ghost ${ch === 'gtr' ? 'g' : 'k'}" cx="${px(c.pan)}" cy="${py(c.gain)}" r="${rad(ch, c.gain)}"/>`; };
      const part = (ch) => `<g class="mr-part ${ch === 'gtr' ? 'g' : 'k'}" data-ch="${ch}"><circle class="mr-ring" r="10"/><circle class="mr-body" r="10"/><text class="mr-name" y="6" text-anchor="middle">${NAME[ch]}</text></g>`;
      const stage = S.svg(`<svg class="its-w-stage its-mr" viewBox="0 0 900 360" role="application" tabindex="0" aria-label="The mix as heard from the chair. Left-right is pan, higher is louder. Enter switches between the guitar and the ${L}; left and right arrows pan it; up and down arrows change its level. EQ is on the desk below.">
        <rect width="900" height="360" fill="#2E2A55"/><rect y="226" width="900" height="134" fill="#25214A"/>
        <text x="450" y="24" text-anchor="middle" class="its-w-sign">THE MIX · AS HEARD FROM THE CHAIR</text>
        ${[18, 822].map((x) => `<rect x="${x}" y="60" width="60" height="108" rx="6" fill="#1B1838" stroke="#8E8BC4" stroke-width="3"/><circle cx="${x + 30}" cy="84" r="9" fill="#3A3764"/><circle cx="${x + 30}" cy="128" r="20" fill="#3A3764" stroke="#121129" stroke-width="3"/>`).join('')}
        <text x="48" y="190" text-anchor="middle" class="mr-tag">LEFT</text><text x="852" y="190" text-anchor="middle" class="mr-tag">RIGHT</text>
        <line x1="150" y1="214" x2="750" y2="214" stroke="#4F4C72" stroke-width="3"/>${[-1, -0.6, 0, 0.6, 1].map((v) => `<line x1="${px(v)}" y1="208" x2="${px(v)}" y2="220" stroke="#4F4C72" stroke-width="3"/>`).join('')}
        <text x="96" y="58" class="mr-small">↑ louder</text>
        ${ghost(V.lead)}${ghost('gtr')}
        ${part(V.lead)}${part('gtr')}
        <text x="450" y="244" text-anchor="middle" class="mr-tag">WHO GETS WHICH FREQUENCIES</text>
        <text x="40" y="330" class="mr-small">LOW</text><text x="826" y="330" class="mr-small">HIGH</text>
        <line x1="90" y1="338" x2="810" y2="338" stroke="#4F4C72" stroke-width="2"/>
        <rect class="mr-selband" x="0" y="250" width="110" height="92" rx="8"/>
        <path class="mr-hill g"/><path class="mr-hill k"/>
        ${BANDS.map((f, i) => `<rect class="mr-mask" data-i="${i}" x="${BX(i) - 22}" width="44" y="338" height="0"/>`).join('')}
        ${BANDS.map((f, i) => `<text x="${BX(i)}" y="354" text-anchor="middle" class="mr-small">${f >= 1000 ? f / 1000 + 'k' : f}</text>`).join('')}
        ${BANDS.map((f, i) => `<rect class="mr-band" data-f="${f}" x="${BX(i) - 75}" y="250" width="150" height="104" fill="transparent"/>`).join('')}
        <g class="mr-handle"><circle r="13"/><path d="M0 -6 L-5 -1 H5Z M0 6 L-5 1 H5Z" fill="#1B1838"/></g>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      </svg>`);
      const pointer = stage.querySelector('.its-w-point');
      const hideHint = ui.deadline(() => pointer.setAttribute('opacity', '0'), 3500);
      const handle = stage.querySelector('.mr-handle');
      let sel = 'gtr';
      // Each part's natural energy across the five bands, before level and EQ.
      const SPEC = { gtr: [0.8, 1, 0.95, 0.6, 0.35], keys: [0.3, 0.7, 1, 0.8, 0.4], vox: [0.2, 0.55, 0.9, 1, 0.75] };
      const heights = (ch) => {
        const c = mix.channels[ch]; const bi = BANDS.indexOf(c.eqFreq);
        return SPEC[ch].map((s, i) => clamp(s * dbToLin(c.gain) * (i === bi ? dbToLin(c.eqGain) : Math.abs(i - bi) === 1 ? dbToLin(c.eqGain / 2) : 1) * 55, 2, 92));
      };
      const hill = (hs) => {
        const pts = [[90, 338]].concat(hs.map((v, i) => [BX(i), 338 - v]), [[810, 338]]);
        return 'M' + pts[0].join(' ') + pts.slice(1).map(([x, y], i) => { const [x0, y0] = pts[i]; const m = (x0 + x) / 2; return ` C${m} ${y0} ${m} ${y} ${x} ${y}`; }).join('') + 'Z';
      };
      function draw(t) {
        const hidden = clamp(0.9 - 0.3 * t.count, 0, 1); // how buried the lead is, from the same tools the goal counts
        PARTS2.forEach((ch) => {
          const c = mix.channels[ch]; const r = rad(ch, c.gain);
          const g = stage.querySelector(`.mr-part[data-ch="${ch}"]`);
          g.setAttribute('transform', `translate(${px(c.pan).toFixed(1)} ${py(c.gain).toFixed(1)})`);
          g.querySelector('.mr-body').setAttribute('r', r.toFixed(1));
          g.querySelector('.mr-ring').setAttribute('r', (r + 7).toFixed(1));
          g.classList.toggle('sel', ch === sel);
          if (ch !== 'gtr') { // the lead's name sits under its cloud, so it shows even while the guitar covers it
            g.style.opacity = (1 - hidden * 0.55).toFixed(2);
            const nm = g.querySelector('.mr-name'); nm.setAttribute('y', (r + 22).toFixed(1)); nm.textContent = NAME[ch] + (t.count === 0 ? ' (buried)' : t.count === 1 ? ' (half hidden)' : '');
          }
        });
        const hg = heights('gtr'); const hk = heights(V.lead);
        stage.querySelector('.mr-hill.g').setAttribute('d', hill(hg));
        stage.querySelector('.mr-hill.k').setAttribute('d', hill(hk));
        stage.querySelectorAll('.mr-mask').forEach((m, i) => { const o = Math.min(hg[i], hk[i]) * (t.space ? 0.35 : 1); m.setAttribute('y', (338 - o).toFixed(1)); m.setAttribute('height', o.toFixed(1)); });
        const c = mix.channels[sel]; const bi = BANDS.indexOf(c.eqFreq); const hs = sel === 'gtr' ? hg : hk;
        stage.querySelector('.mr-selband').setAttribute('x', BX(bi) - 55);
        handle.setAttribute('transform', `translate(${BX(bi)} ${(338 - hs[bi]).toFixed(1)})`);
        handle.classList.toggle('g', sel === 'gtr'); handle.classList.toggle('k', sel !== 'gtr');
        stage.classList.toggle('big-lost', !t.guitarBig);
      }

      // ---------- the artist talks back as the mix changes ----------
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', first + ' (talkback): '), h('span', '“' + (V.request) + '”'));
      let drag = null;
      let held = null; // while a finger or mouse drags, a new line would resize the bubble and move the picture under it
      const say = (s) => { if (drag) { held = s; return; } bubble.lastChild.textContent = '“' + s + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
      const SAY = V.lead === 'keys'
        ? { space: 'Ooh, the piano just stepped out from behind the guitar.', pocket: 'There\'s a little gap for the melody now.', balance: 'The piano sits on top now. I can follow every note.' }
        : { space: 'I can hear my voice now it isn\'t stuck behind the guitar.', pocket: 'The words cut through. That\'s the presence range!', balance: 'My voice is right up front now.' };
      let was = mrTools(mix.channels, V);
      function react(t) {
        if (!t.guitarBig && was.guitarBig) say('Whoa, my guitar shrank! Keep it big, it\'s the heart of the song.');
        else if (t.guitarBig && !was.guitarBig) say(t.count >= 2 ? 'That\'s my guitar back, and I can still hear both!' : 'That\'s my guitar back.');
        else if (t.count >= 2 && was.count < 2 && t.guitarBig) say('That\'s it, I can hear both! Play me A and B so we can compare.');
        else if (t.count < was.count) say('Hmm, the ' + L + ' slipped back behind the guitar.');
        else { const k = ['space', 'pocket', 'balance'].find((x) => t[x] && !was[x]); if (k) say(SAY[k]); }
        was = t;
      }

      let desk = null;
      function evaluate() {
        if (p.graph && p.graph.mine) p.graph.set(mix);
        const t = mrTools(mix.channels, V);
        api.goal('clear', t.count >= 2);
        api.goal('big', t.guitarBig);
        S.clear(explain).append(
          h('li' + (t.space ? '.ok' : ''), (t.space ? '✓ ' : '· ') + 'Space: ' + (t.space ? 'guitar and ' + L + ' sit in different places left-to-right, so you can hear the ' + L + '.' : 'pan them at least 60 apart to give each its own place.')),
          h('li' + (t.pocket ? '.ok' : ''), (t.pocket ? '✓ ' : '· ') + 'Pocket: ' + (t.pocket ? 'your EQ makes room for the ' + L + '.' : V.pocketTip)),
          h('li' + (t.balance ? '.ok' : ''), (t.balance ? '✓ ' : '· ') + 'Balance: ' + (t.balance ? 'the ' + L + ' sits a little above the guitar.' : 'raise the ' + L + ' until it sits at least 2 dB above the guitar.')),
          h('li' + (t.guitarBig ? '.ok' : '.bad'), (t.guitarBig ? '✓ ' : '✗ ') + '“Keep the guitar big”: ' + (t.guitarBig ? 'the guitar is still full and strong.' : 'the guitar has been pulled down or cut too far.')));
        api.data.mix = S.util.clone(mix.channels);
        draw(t);
        react(t);
      }

      // ---------- the picture drives the desk controls, so there is one set of numbers ----------
      const setKey = (key, v) => { const i = desk.querySelector(`.its-slider[data-key="${key}"] input`); if (Number(i.value) === v) return; i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); };
      const pickBand = (ch, f) => desk.querySelector(`.its-strip[data-ch="${ch}"] [data-value="${f}"]`).click();
      const select = (ch) => {
        sel = ch; selSeg.set(ch);
        const mine = stage.querySelector(`.mr-part[data-ch="${ch}"]`); const other = stage.querySelector(`.mr-part:not([data-ch="${ch}"])`);
        other.after(mine); // the part you are moving sits on top, so it can always be grabbed
        desk.querySelectorAll('.its-strip').forEach((s) => s.classList.toggle('sel', s.dataset.ch === ch));
        evaluate();
      };
      const toSvg = (e) => { const pt = stage.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(stage.getScreenCTM().inverse()); };
      // Phones: a touch on a part or the EQ handle drags it instead of scrolling (touch-action is ignored on SVG shapes).
      stage.addEventListener('touchstart', (e) => { if (e.target.closest && e.target.closest('.mr-part, .mr-handle')) e.preventDefault(); }, { passive: false });
      stage.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return; // right-click or pen barrel never starts a drag
        const prt = e.target.closest('.mr-part'); const hd = e.target.closest('.mr-handle');
        if (drag || (!prt && !hd)) return; // one drag at a time: a second finger can't take over
        if (prt && prt.dataset.ch !== sel) select(prt.dataset.ch);
        const q = toSvg(e);
        drag = hd ? { id: e.pointerId, kind: 'eq', y0: e.clientY, g0: mix.channels[sel].eqGain } : { id: e.pointerId, kind: 'part', dx: q.x - px(mix.channels[sel].pan), dy: q.y - py(mix.channels[sel].gain) };
        stage.classList.add('dragging');
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        e.preventDefault();
      });
      stage.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id) return;
        const q = toSvg(e);
        if (drag.kind === 'eq') { setKey(sel + '.eqGain', clamp(drag.g0 + Math.round((drag.y0 - e.clientY) / 6), -12, 9)); return; } // 6 screen px per dB on any screen size
        setKey(sel + '.pan', clamp(Math.round((q.x - drag.dx - 450) / 300 * 20) / 20, -1, 1));
        setKey(sel + '.gain', clamp(Math.round(((200 - (q.y - drag.dy)) / 140 * 33 - 24) * 2) / 2, -24, 9));
      });
      const endDrag = (e) => { if (!drag || (e && e.pointerId !== drag.id)) return; drag = null; stage.classList.remove('dragging'); if (held) { say(held); held = null; } };
      stage.addEventListener('pointercancel', endDrag);
      window.addEventListener('pointerup', endDrag); // also when the button is released outside the picture
      ui.onLeave(() => window.removeEventListener('pointerup', endDrag));
      stage.addEventListener('click', (e) => { const b = e.target.closest('.mr-band'); if (b) pickBand(sel, Number(b.dataset.f)); });
      stage.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
        const c = mix.channels[sel];
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(sel === 'gtr' ? V.lead : 'gtr'); }
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setKey(sel + '.pan', clamp(Math.round((c.pan + (e.key === 'ArrowLeft' ? -0.1 : 0.1)) * 20) / 20, -1, 1)); }
        else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); setKey(sel + '.gain', clamp(c.gain + (e.key === 'ArrowUp' ? 1 : -1), -24, 9)); }
      });
      const selSeg = ui.seg('Move in the picture:', PARTS2.map((ch) => ({ value: ch, label: (ICON[ch] || '♪') + ' ' + (ch === 'gtr' ? 'Guitar' : V.leadLabel) })), sel, (v) => select(v));

      // ---------- A/B and what you are hearing ----------
      const hearing = h('span.its-w-listening', { 'aria-live': 'polite' }, 'Not playing');
      const playStart = () => { const gr = p.play(S.mixer.graph(stems, start)); if (gr) { heard.start = true; if (heard.mine) api.goal('ab'); } };
      const playMine = () => { const gr = p.play((ctx, t0) => Object.assign(S.mixer.graph(stems, mix)(ctx, t0), { mine: true })); if (gr) { heard.mine = true; if (heard.start) api.goal('ab'); } };
      const aBtn = h('button.btn.listen', { type: 'button', id: 'its-mr-start', onclick: playStart }, '▶ A: starting mix');
      const bBtn = h('button.btn.listen', { type: 'button', id: 'its-mr-mine', onclick: playMine }, '▶ B: your mix (live)');
      ui.live(() => {
        const a = p.playing && p.graph && !p.graph.mine; const b = p.playing && p.graph && p.graph.mine;
        stage.classList.toggle('rolling', p.playing); stage.classList.toggle('hear-a', Boolean(a));
        const txt = a ? 'Hearing A: the starting mix (dashed rings)' : b ? 'Hearing B: your mix, live' : 'Not playing';
        if (hearing.textContent !== txt) hearing.textContent = txt;
      });

      // ---------- Benny points at the next useful thing ----------
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const tip = () => {
        const t = mrTools(mix.channels, V); const g = mix.channels.gtr; const k = mix.channels[V.lead];
        if (!t.guitarBig) return { at: [px(g.pan), py(g.gain)], text: 'The guitar got too small. Keep its level no more than 6 dB down, and don\'t cut its EQ deeper than 6 dB.' };
        if (t.count < 2 && !t.space) return { at: [px(k.pan), py(k.gain)], text: 'Drag the guitar to one side and the ' + L + ' to the other, at least 60 apart.' };
        if (t.count < 2 && !t.pocket) return { at: [BX(BANDS.indexOf(V.liftBands[1] || V.liftBands[0])), 300], text: 'See the red where both hills overlap? Make a pocket: ' + V.pocketTip + ' Tap a band in the picture, then drag its handle.' };
        if (t.count < 2) return { at: [px(k.pan), py(k.gain)], text: 'Raise the ' + L + ' until it sits at least 2 dB above the guitar.' };
        if (!api.met('ab')) return { btn: heard.start ? bBtn : aBtn, text: 'Now compare: play A, then B, and listen for the ' + L + '.' };
        return { text: 'Clear ' + L + ', big guitar. Wrap the session!' };
      };
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        [aBtn, bBtn].forEach((b) => b.classList.remove('its-pulse'));
        if (t.btn) t.btn.classList.add('its-pulse');
        if (t.at) {
          pointer.setAttribute('transform', `translate(${t.at[0].toFixed(0)} ${t.at[1].toFixed(0)})`);
          pointer.setAttribute('opacity', '1');
          hideHint();
        }
      } }, '💬 Benny, what should I look at?');

      desk = S.mixer.ui(mix, { names: PARTS2, labels: { gtr: 'Guitar', [V.lead]: V.leadLabel }, show: { rev: false, echo: false, mute: false }, onChange: evaluate });
      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', stage),
        h('div.row.its-w-controls', aBtn, bBtn, h('button.btn.small', { type: 'button', onclick: () => p.stop() }, '■ Stop'), hearing),
        h('div.row.its-w-controls', selSeg, benny),
        bennyBox,
        h('div.its-w-panel', h('h3', '🎚️ The desk: level, pan and EQ'), desk),
        h('div.its-w-panel', h('h3', 'What your mix does for ' + first + '\'s request'), explain)));
      select('gtr');
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

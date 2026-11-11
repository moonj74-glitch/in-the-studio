/* In the Studio — Sound Lab jobs: Reverb Rooms, Echo Courier, Flange Flight. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, svg } = S;
  const { clamp } = S.util;
  const A = S.audio;
  const ui = S.ui;

  // ===========================================================================
  // REVERB ROOMS
  // ===========================================================================
  // Two sets of contrasting briefs: the first play uses Juniper's voice; replays alternate with
  // Marcos's guitar, whose briefs also need the tone and pre-delay controls.
  const REV_SETS = [
    { who: 'juniper', src: { key: 'short', fn: (sr) => A.lib.short(sr), end: () => A.phraseEnd(A.lib.shortNotes()), noun: 'voice' },
      request: 'Two songs, two spaces: one intimate, one huge. Can you build both rooms for my voice?',
      thanks: 'Cosy for one, cathedral for the other. Exactly.',
      briefs: {
        intimate: { label: 'Brief 1 · “An intimate vocal”', goal: 'Match brief 1: an intimate vocal', text: 'Make it **intimate** — like I\'m right beside you. Just a little air around my voice.',
          ok: (p) => p.decay <= 0.9 && p.mix >= 0.05 && p.mix <= 0.3, zone: { decay: [0.2, 0.9], mix: [0.05, 0.3] },
          miss: (p) => (p.decay > 0.9 ? 'The room rings on too long for intimate. ' : '') + (p.mix > 0.3 ? 'There\'s too much reverb in the mix. ' : '') + (p.mix < 0.05 ? 'Give it just a little air. ' : '') },
        hall: { label: 'Brief 2 · “A voice in a huge hall”', goal: 'Match brief 2: a voice in a huge hall', text: 'Now put me in a **huge hall**. I want to hear the space keep going after I stop.',
          ok: (p) => p.decay >= 2.8 && p.mix >= 0.3, zone: { decay: [2.8, 6], mix: [0.3, 1] },
          miss: (p) => (p.decay < 2.8 ? 'That\'s a room, not a hall — it needs a longer decay. ' : '') + (p.mix < 0.3 ? 'Turn up the reverb so the space is obvious. ' : '') },
      },
      hints: ['Intimate = a **short** decay (under a second) and only a little reverb in the mix.', 'Huge hall = a **long** decay (around 3 seconds or more) and plenty of reverb in the mix. A bit of **pre-delay** makes the hall feel bigger.'] },
    { who: 'marcos', src: { key: 'strums', fn: (sr) => A.lib.strums(sr), end: () => A.lib.strumEnd, noun: 'guitar' },
      request: 'Same two chords, two places: a warm little wooden booth, then a bright stone cathedral.',
      thanks: 'The booth feels like my living room, and the cathedral gave me chills. Perfect.',
      briefs: {
        booth: { label: 'Brief 1 · “A warm wooden booth”', goal: 'Match brief 1: a warm, small wooden booth', text: 'A **warm little wooden booth** — a short ring, and soft, not sparkly.',
          ok: (p) => p.decay >= 0.3 && p.decay <= 1.2 && p.mix >= 0.1 && p.mix <= 0.4 && p.damp >= 0.5, zone: { decay: [0.3, 1.2], mix: [0.1, 0.4], damp: [0.5, 1] },
          miss: (p) => (p.decay > 1.2 ? 'That rings too long for a small booth. ' : p.decay < 0.3 ? 'A booth still rings a little — give it some decay. ' : '') + (p.mix > 0.4 ? 'Too much reverb for a booth. ' : p.mix < 0.1 ? 'Let a bit of the room in. ' : '') + (p.damp < 0.5 ? 'Wood is soft: turn the tone toward dark so it isn\'t sparkly. ' : '') },
        cathedral: { label: 'Brief 2 · “A bright stone cathedral”', goal: 'Match brief 2: a bright, huge stone cathedral', text: 'A **bright stone cathedral** — a huge, glittering space, with a moment before the walls answer.',
          ok: (p) => p.decay >= 4 && p.predelay >= 0.05 && p.damp <= 0.35 && p.mix >= 0.35, zone: { decay: [4, 6], mix: [0.35, 1], damp: [0, 0.35], predelay: [0.05, 0.15] },
          miss: (p) => (p.decay < 4 ? 'A cathedral rings for a long time — more decay. ' : '') + (p.predelay < 0.05 ? 'The walls are far away: add some pre-delay. ' : '') + (p.damp > 0.35 ? 'Stone is hard and bright: turn the tone toward bright. ' : '') + (p.mix < 0.35 ? 'Turn the reverb up so the space is obvious. ' : '') },
      },
      hints: ['A small wooden room has a **short** decay, and wood soaks up the highs: turn **Tone** toward dark.', 'A stone cathedral rings for **4 seconds or more**, stays **bright**, and its far walls need **pre-delay** (50 ms or more).'] },
  ];
  S.reverbRareOk = (p) => p.decay >= 5 && p.predelay >= 0.08;

  S.defineJob({
    id: 'reverb', room: 'lab', artist: 'juniper', title: 'Reverb Rooms', variants: 2,
    request: REV_SETS[0].request,
    requestFor: (v) => REV_SETS[v % 2].request,
    artistFor: (v) => REV_SETS[v % 2].who,
    thanksFor: (v) => REV_SETS[v % 2].thanks,
    goals: (v) => [
      { id: 'dry', text: 'Compare the dry ' + REV_SETS[v % 2].src.noun + ' with the reverb' },
      { id: 'tail', text: 'Hear a reverb tail ring on after the ' + REV_SETS[v % 2].src.noun + ' stops' },
    ].concat(Object.entries(REV_SETS[v % 2].briefs).map(([id, b]) => ({ id, text: b.goal }))),
    hints: (v) => ['Press **Play** and wait for the sound to stop. Whatever you still hear is the reverb **tail**.'].concat(REV_SETS[v % 2].hints),
    reed: [
      'Reverb is thousands of reflections arriving so close together they blur into one smooth wash. Its **decay** time is how long it takes to fade by 60 dB.',
      '**Pre-delay** is the gap before the reflections arrive. In a big hall, the walls are far away, so the gap is longer.',
      'The **tone** control darkens the tail. Real rooms absorb high frequencies first, so long tails usually get darker.',
    ],
    learned: ['**Decay** sets the size of the space you hear.', '**Mix** balances the dry voice and the reverb.', 'The **tail** keeps going after the source stops.'],
    mount(api) {
      const SET = REV_SETS[api.variant % 2];
      const BR = SET.briefs;
      const st = { decay: 1.2, predelay: 0.02, damp: 0.4, mix: 0.35, bypass: false };
      let brief = Object.keys(BR)[0];
      const p = api.player('rev');
      const heardDry = { dry: false, wet: false };
      const SRC_END = SET.src.end();
      const build = (ctx, t0) => {
        const s = A.src(ctx, SET.src.key, SET.src.fn, t0);
        const r = A.fx.reverb(ctx, Object.assign({}, st, { dryOff: false, bypass: st.bypass }));
        s.connect(r.input);
        const g = { out: r.out, sources: [s], dur: s.buffer.duration, tail: 0.2, sourceEnd: SRC_END, set: r.set };
        if (ctx === A.ctx) g.tap = A.tap(r.out);
        return g;
      };
      const tailNote = h('p.its-tailnote', { 'aria-live': 'polite' });
      const graph = h('div.its-tailgraph');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      function drawTail() {
        // Voice (orange) until it stops, then the reverb's 60 dB fade (blue) after the pre-delay.
        const W = 300; const H = 80; const max = 8;
        const x = (t) => (t / max * W).toFixed(1);
        const pts = [];
        for (let i = 0; i <= 60; i++) { const t = i / 60 * st.decay; pts.push(x(SRC_END + st.predelay + t) + ',' + (5 + (t / st.decay) * (H - 10)).toFixed(1)); }
        graph.innerHTML = '';
        graph.appendChild(svg(`<svg viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="The ${SET.src.noun} plays for ${SRC_END.toFixed(1)} seconds, then a ${st.decay.toFixed(1)} second reverb tail"><rect x="0" y="5" width="${x(SRC_END)}" height="${H - 10}" class="src"/><polyline points="${x(SRC_END)},5 ${pts.join(' ')}" class="tail" style="opacity:${(0.3 + st.mix * 0.7).toFixed(2)}"/><line x1="0" y1="${H - 5}" x2="${W}" y2="${H - 5}" class="axis"/><text x="${W - 2}" y="${H + 10}" text-anchor="end">${max} s</text><text x="2" y="${H + 10}">${SET.src.noun} stops at ${SRC_END.toFixed(1)} s · tail fades 60 dB by ${(SRC_END + st.predelay + st.decay).toFixed(1)} s</text></svg>`));
      }
      const set = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); drawTail(); };
      const sl = {
        decay: ui.slider({ key: 'decay', label: 'Decay (room size)', min: 0.2, max: 6, step: 0.1, value: st.decay, fmt: (v) => v.toFixed(1) + ' s', onInput: set('decay') }),
        predelay: ui.slider({ key: 'predelay', label: 'Pre-delay', min: 0, max: 0.15, step: 0.005, value: st.predelay, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: set('predelay') }),
        damp: ui.slider({ key: 'damp', label: 'Tone (bright → dark)', min: 0, max: 1, step: 0.05, value: st.damp, fmt: (v) => (v < 0.34 ? 'bright' : v < 0.67 ? 'natural' : 'dark'), onInput: set('damp') }),
        mix: ui.slider({ key: 'mix', label: 'Mix (dry → wet)', min: 0, max: 1, step: 0.05, value: st.mix, fmt: (v) => Math.round(v * 100) + '% reverb', onInput: set('mix') }),
      };
      const zones = () => { const z = BR[brief].zone; ['decay', 'mix', 'damp', 'predelay'].forEach((k) => sl[k].zone(z[k] || null)); };
      const briefText = h('p');
      const briefSeg = ui.seg('Working on:', Object.entries(BR).map(([k, v]) => ({ value: k, label: v.label })), brief, (v) => { brief = v; briefText.replaceChildren(S.rich(BR[v].text)); zones(); });
      briefText.appendChild(S.rich(BR[brief].text));
      const drySeg = ui.seg('Hear:', [{ value: false, label: 'With reverb' }, { value: true, label: 'Dry (no reverb)' }], false, (v) => {
        st.bypass = v; if (p.graph && p.graph.set) p.graph.set({ bypass: v });
        if (p.playing) { heardDry[v ? 'dry' : 'wet'] = true; if (heardDry.dry && heardDry.wet) api.goal('dry'); }
      });
      const playBtn = ui.playBtn('Play the phrase', p, build, {
        onPlay: () => { heardDry[st.bypass ? 'dry' : 'wet'] = true; if (heardDry.dry && heardDry.wet) api.goal('dry'); tailNote.textContent = 'Singing…'; },
        onSourceEnd: () => {
          tailNote.textContent = st.bypass ? 'The ' + SET.src.noun + ' stopped — and dry, the sound stops with it.' : 'The ' + SET.src.noun + ' has stopped. Everything you hear now is the reverb tail.';
          if (!st.bypass && st.mix >= 0.15 && st.decay >= 1) { api.goal('tail'); }
        },
        onEnd: () => { tailNote.textContent = ''; },
      });
      const send = () => {
        const b = BR[brief];
        const name = S.PEOPLE[SET.who].name.split(' ')[0];
        if (b.ok(st)) { api.goal(brief); api.data[brief] = Object.assign({}, st); fb.textContent = '✓ ' + name + ': “Yes — that\'s it.” (' + b.label.replace(/^Brief \d · /, '') + ': ' + st.decay.toFixed(1) + ' s, ' + Math.round(st.mix * 100) + '% reverb)'; }
        else fb.textContent = name + ': “Not quite.” ' + b.miss(st);
      };
      drawTail(); zones();
      api.el.appendChild(h('div.its-panel',
        briefSeg, briefText,
        h('div.row', playBtn, drySeg),
        h('div.its-meters', ui.meter('Output', () => (p.playing && p.graph && p.graph.tap ? p.graph.tap() : -90))), tailNote,
        sl.decay.el, sl.predelay.el, sl.damp.el, sl.mix.el, graph,
        h('button.btn.primary', { type: 'button', id: 'its-rev-send', onclick: send }, 'Send this room for the current brief'), fb,
        h('p.small.its-muted', 'Want a Reverb Egg? After both briefs, make a reverb experiment of your own in the Sound Lab free play.')));
    },
  });

  // ===========================================================================
  // ECHO COURIER
  // ===========================================================================
  const CALL = () => A.lib.callNotes();
  S.echoModel = (time, fb, mix) => {
    const notes = CALL();
    const p1 = notes.filter((n) => n.t < 1.5);
    const p0 = p1[0].t; const e = A.phraseEnd(p1);
    const s = Math.min(...notes.filter((n) => n.t >= 1.5).map((n) => n.t));
    const s2 = A.phraseEnd(notes);
    const copies = [];
    for (let n = 1; n < 40; n++) {
      const amp = mix * Math.pow(fb, n - 1);
      if (amp < 0.02) break;
      copies.push({ n, t0: p0 + n * time, t1: e + n * time, amp, audible: amp >= 0.1 });
    }
    const audible = copies.filter((c) => c.audible);
    const covers = audible.some((c) => c.t0 < s2 && c.t1 > s + 0.05);
    const answers = audible.some((c) => c.t1 >= e + 0.35);
    const discrete = time >= 0.09;
    return { p0, e, s, s2, copies, audible, covers, answers, discrete, ok: discrete && answers && !covers && audible.length >= 1 };
  };

  S.defineJob({
    id: 'echo', room: 'lab', artist: 'rocco', title: 'Echo Courier', variants: 2,
    request: 'I want my echo to answer my first line — but it can\'t step on the next one.',
    requestFor: (v) => (v % 2 ? 'Give me an old rockabilly slapback: one quick repeat that makes my voice sound fat. No long trail.' : 'I want my echo to answer my first line — but it can\'t step on the next one.'),
    thanksFor: (v) => (v % 2 ? 'That slap! Straight out of a 1950s radio. Love it.' : 'The echo answers me and gets out of the way. That\'s the hook!'),
    goals: (v) => [
      { id: 'try', text: 'Play the phrase with echoes' },
      { id: 'contrast', text: 'Hear the same phrase as a reverb tail, then as separate echoes' },
      { id: 'answer', text: v % 2 ? 'Set a slapback: one quick repeat (80–160 ms), almost no feedback' : 'Set echoes that answer line 1 and die away before line 2' },
    ],
    hints: [
      'The timeline shows line 1, the gap, and line 2. Each box after line 1 is one echo; red boxes are stepping on line 2.',
      '**Delay time** sets how far apart the repeats are. **Feedback** sets how many repeats you get.',
      'If the echoes run into line 2, use a shorter delay time or less feedback. Too short (under about 90 ms) and they blur instead of answering.',
    ],
    reed: [
      'An **echo** is a delayed copy you can hear as a separate event. A **reverb** is so many copies so close together that they blur into a wash.',
      'Each pass through the **feedback** loop makes another, quieter copy. 50% feedback halves the level every repeat.',
    ],
    learned: ['**Delay time** sets the gap between repeats.', '**Feedback** sets how many repeats.', 'Echoes are **separate copies**; reverb is a **blurred wash**.'],
    thanks: 'The echo answers me and gets out of the way. That\'s the hook!',
    mount(api) {
      const st = { time: 1.1, feedback: 0.6, mix: 0.6 };
      const p = api.player('echo');
      const played = { rev: false, echo: false };
      const build = (mode) => (ctx, t0) => {
        const s = A.src(ctx, 'call', A.lib.call, t0);
        let fx;
        if (mode === 'reverb') fx = A.fx.reverb(ctx, { decay: 2.2, predelay: 0.02, damp: 0.4, mix: 0.5 });
        else fx = A.fx.delay(ctx, st);
        s.connect(fx.input);
        return { out: fx.out, sources: [s], dur: s.buffer.duration + (mode === 'reverb' ? 2 : 0), set: fx.set };
      };
      const tl = h('div.its-timeline');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      function drawTimeline() {
        const m = S.echoModel(st.time, st.feedback, st.mix);
        const W = 600; const T = 6.5; const x = (t) => (t / T * W).toFixed(1);
        let g = `<rect x="${x(m.p0)}" y="10" width="${x(m.e - m.p0)}" height="26" class="line1"/><text x="${x(m.p0) * 1 + 4}" y="28">line 1</text>`;
        g += `<rect x="${x(m.s)}" y="10" width="${x(m.s2 - m.s)}" height="26" class="line2"/><text x="${x(m.s) * 1 + 4}" y="28">line 2</text>`;
        m.copies.slice(0, 18).forEach((c, i) => {
          const bad = c.audible && c.t0 < m.s2 && c.t1 > m.s + 0.05;
          g += `<rect x="${x(c.t0)}" y="${44 + (i % 3) * 14}" width="${Math.max(2, x(c.t1 - c.t0))}" height="10" class="copy${bad ? ' bad' : ''}${c.audible ? '' : ' faint'}" style="opacity:${clamp(c.amp * 1.4, 0.15, 1)}"/>`;
        });
        tl.replaceChildren(svg(`<svg viewBox="0 0 ${W} 92" role="img" aria-label="Echo timeline: ${m.audible.length} audible repeats${m.covers ? ', some covering line 2' : ''}">${g}</svg>`));
        return m;
      }
      const upd = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); drawTimeline(); };
      const sl = [
        ui.slider({ key: 'time', label: 'Delay time', min: 0.04, max: 1.2, step: 0.01, value: st.time, fmt: (v) => Math.round(v * 1000) + ' ms', onInput: upd('time') }),
        ui.slider({ key: 'feedback', label: 'Feedback (repeats)', min: 0, max: 0.9, step: 0.05, value: st.feedback, fmt: (v) => Math.round(v * 100) + '%', onInput: upd('feedback') }),
        ui.slider({ key: 'mix', label: 'Echo level', min: 0, max: 1, step: 0.05, value: st.mix, fmt: (v) => Math.round(v * 100) + '%', onInput: upd('mix') }),
      ];
      const slap = api.variant % 2 === 1;
      const send = () => {
        const m = drawTimeline();
        if (slap) {
          const ok = st.time >= 0.08 && st.time <= 0.16 && st.feedback <= 0.15 && st.mix >= 0.3;
          if (ok) { api.goal('answer'); api.data.echo = Object.assign({}, st); fb.textContent = '✓ Rocco: “That\'s the slap — ' + Math.round(st.time * 1000) + ' ms, one repeat, and my voice sounds twice as big.”'; }
          else fb.textContent = 'Rocco: “Not yet.” ' + (st.time > 0.16 ? 'That gap is long enough to hear as a separate answer — a slapback is quicker, 80 to 160 ms. ' : st.time < 0.08 ? 'That\'s so quick it just blurs into my voice — try 80 to 160 ms. ' : '') + (st.feedback > 0.15 ? 'It keeps repeating — a slapback is one repeat, so bring feedback almost to zero. ' : '') + (st.mix < 0.3 ? 'Turn the echo up so I can hear the slap. ' : '');
          return;
        }
        if (m.ok) { api.goal('answer'); api.data.echo = Object.assign({}, st); fb.textContent = '✓ Rocco: “That\'s it — ' + m.audible.length + ' repeat' + (m.audible.length > 1 ? 's' : '') + ' in the gap, and line 2 is clean.”'; }
        else fb.textContent = 'Rocco: “Not yet.” ' + (!m.discrete ? 'At that delay time the repeats blur together — it sounds like a doubled voice, not an answer. ' : '') + (m.covers ? 'The echoes are still going when line 2 starts. ' : '') + (!m.answers && m.discrete ? 'I can\'t hear the echo answer in the gap — it needs to come after line 1 ends. ' : '') + (!m.audible.length ? 'Turn the echo up so we can hear it. ' : '');
      };
      drawTimeline();
      api.el.appendChild(h('div.its-panel',
        h('div.row', ui.playBtn('Play with echo', p, build('echo'), { onPlay: () => { played.echo = true; api.goal('try'); if (played.rev) api.goal('contrast'); } }),
          h('button.btn.listen', { type: 'button', id: 'its-echo-vs-reverb', onclick: () => { p.play(build('reverb')); played.rev = true; if (played.echo) api.goal('contrast'); fb.textContent = 'That\'s a reverb tail: a smooth wash, no separate repeats. Now play it with echo again.'; } }, '▶ Same phrase as a reverb tail')),
        tl, h('p.small.its-muted', 'Orange: line 1 · blue: line 2 · small boxes: echoes (red = stepping on line 2, faded = too quiet to notice).'),
        sl.map((s) => s.el),
        h('button.btn.primary', { type: 'button', id: 'its-echo-send', onclick: send }, 'Send these echoes to Rocco'), fb));
    },
  });

  // ===========================================================================
  // FLANGE FLIGHT
  // ===========================================================================
  const FL_SETS = [];
  const FL_BRIEFS = {
    subtle: { label: 'Brief 1 · “A subtle shimmer” (guitar)', who: 'Nell', key: 'guitar', fn: (sr) => A.lib.guitar(sr), text: 'Just a **subtle shimmer** on the guitar — people should barely notice it moving.',
      ok: (p) => p.depth <= 0.4 && p.mix >= 0.15 && p.mix <= 0.5 && p.feedback <= 0.4 && p.rate <= 0.8,
      zone: { depth: [0, 0.4], mix: [0.15, 0.5], feedback: [0, 0.4], rate: [0.05, 0.8] } },
    dramatic: { label: 'Brief 2 · “Jet plane take-off” (drums)', who: 'Nell', key: 'drums', fn: (sr) => A.lib.drums(sr), text: 'Make the drums sound like a **jet plane taking off**! Big, obvious sweep.',
      ok: (p) => p.depth >= 0.6 && p.feedback >= 0.5 && p.mix >= 0.4,
      zone: { depth: [0.6, 1], mix: [0.4, 1], feedback: [0.5, 0.9], rate: [0.05, 2] } },
  };
  FL_SETS.push(FL_BRIEFS, {
    subtle: { label: 'Brief 1 · “Slow underwater swirl” (keys)', key: 'keys', fn: (sr) => A.lib.keys(sr), goal: 'Match brief 1: a slow, deep underwater swirl on the keys',
      text: 'Make the keys sound **underwater** — a slow, deep swirl that rolls like waves.',
      ok: (p) => p.rate <= 0.2 && p.depth >= 0.5 && p.feedback <= 0.5 && p.mix >= 0.3,
      zone: { depth: [0.5, 1], mix: [0.3, 1], feedback: [0, 0.5], rate: [0.05, 0.2] },
      yes: 'Glub glub — it rolls like waves.', miss: (p) => (p.rate > 0.2 ? 'Too quick for waves — slow the rate right down. ' : '') + (p.depth < 0.5 ? 'It needs a deeper sweep. ' : '') + (p.feedback > 0.5 ? 'That\'s getting metallic — less feedback. ' : '') + (p.mix < 0.3 ? 'Bring more of it into the mix. ' : '') },
    dramatic: { label: 'Brief 2 · “Robot voice” (vocal)', key: 'juniper', fn: (sr) => A.lib.juniper(sr), goal: 'Match brief 2: a fast, metallic robot voice',
      text: 'Turn my voice into a **buzzing robot** — fast and metallic.',
      ok: (p) => p.rate >= 1 && p.feedback >= 0.6 && p.mix >= 0.4,
      zone: { depth: [0.2, 1], mix: [0.4, 1], feedback: [0.6, 0.9], rate: [1, 2] },
      yes: 'BEEP BOOP. I am a robot now.', miss: (p) => (p.rate < 1 ? 'Robots buzz — speed the rate up past 1 Hz. ' : '') + (p.feedback < 0.6 ? 'More feedback makes it ring like metal. ' : '') + (p.mix < 0.4 ? 'Put more of it in the mix. ' : '') },
  });
  FL_BRIEFS.subtle.goal = 'Match brief 1: a subtle shimmer on the guitar';
  FL_BRIEFS.dramatic.goal = 'Match brief 2: a jet take-off on the drums';
  FL_BRIEFS.subtle.yes = 'Lovely — it just glimmers.';
  FL_BRIEFS.dramatic.yes = 'TAKE-OFF! That\'s the one.';
  FL_BRIEFS.subtle.miss = () => 'That\'s more than a shimmer — try less depth, feedback or mix (but keep a little).';
  FL_BRIEFS.dramatic.miss = () => 'It needs to be bigger: more depth, more feedback, and more of it in the mix.';
  S.flangeRareOk = (p) => p.feedback >= 0.8 && p.rate <= 0.1;

  S.defineJob({
    id: 'flange', room: 'lab', artist: 'nell', title: 'Flange Flight', variants: 2,
    request: 'We want that swooshing jet sound — subtle on one song, huge on the other.',
    requestFor: (v) => (v % 2 ? 'New songs, new swooshes: a slow underwater swirl on the keys, and a buzzing robot voice.' : 'We want that swooshing jet sound — subtle on one song, huge on the other.'),
    thanksFor: (v) => (v % 2 ? 'Underwater keys and a robot singer. Our weirdest record yet!' : 'Shimmer on one, take-off on the other. Cleared for landing!'),
    goals: (v) => [
      { id: 'sweep', text: 'Hear the sweep, then compare it with the flanger off' },
      { id: 'subtle', text: FL_SETS[v % 2].subtle.goal },
      { id: 'dramatic', text: FL_SETS[v % 2].dramatic.goal },
    ],
    hints: (v) => [
      'A flanger mixes the sound with a copy of itself delayed by a few thousandths of a second — and keeps changing that delay. That moving delay makes the sweep.',
      '**Depth** is how far the delay moves; **rate** is how fast. **Feedback** makes the sweep sharper and more "metallic".',
      v % 2 ? 'Underwater = a very **slow rate** and a deep sweep, without much feedback. Robot = a **fast rate** (over 1 Hz) and lots of feedback.' : 'Subtle = low depth, low feedback, not much mix. Jet = lots of depth, feedback and mix.',
    ],
    reed: [
      'When a sound is added to a slightly delayed copy, some frequencies cancel. That makes a row of notches, like the teeth of a comb (a **comb filter**).',
      'As the delay changes, the notches slide up and down the spectrum. Your ear hears that slide as the "whoosh".',
    ],
    learned: ['A **flanger** is a very short, moving delay mixed with the dry sound.', '**Depth** and **rate** control the sweep; **feedback** sharpens it.', 'The same tool can be **subtle** or **dramatic**.'],
    thanks: 'Shimmer on one, take-off on the other. Cleared for landing!',
    mount(api) {
      let brief = 'subtle';
      const FLB = FL_SETS[api.variant % 2];
      const st = { depth: 0.5, rate: 0.25, feedback: 0.3, mix: 0.5, bypass: false };
      const p = api.player('fl');
      const heard = { on: false, off: false };
      const build = (ctx, t0) => {
        const b = FLB[brief];
        const s = A.src(ctx, b.key, b.fn, t0, { loop: true, len: A.lib.BAR4 });
        const f = A.fx.flanger(ctx, st, t0);
        s.connect(f.input);
        return { out: f.out, sources: [s].concat(f.sources), dur: 600, set: f.set, t0, lfoStart: t0 };
      };
      const comb = h('canvas.its-comb', { width: 600, height: 110, role: 'img', 'aria-label': 'Comb filter display: moving notches show the sweep' });
      const cx = comb.getContext('2d');
      ui.live(() => {
        const W = 600; const H = 110;
        cx.clearRect(0, 0, W, H);
        const t = p.playing && A.ctx ? A.ctx.currentTime - (p.graph.lfoStart || 0) : 0;
        const tau = 0.0032 + (st.bypass ? 0 : st.depth * 0.0029 * Math.sin(2 * Math.PI * st.rate * t));
        cx.strokeStyle = getComputedStyle(comb).color || '#2A4FD6'; cx.lineWidth = 2; cx.beginPath();
        for (let x = 0; x <= W; x += 2) {
          const f = 40 * Math.pow(12000 / 40, x / W);
          const w = 2 * Math.PI * f * tau;
          const m = st.bypass ? 0 : st.mix;
          const re = 1 + m * Math.cos(w) / 1; const im = -m * Math.sin(w);
          const dre = 1 - st.feedback * Math.cos(w); const dim = st.feedback * Math.sin(w);
          const mag = Math.sqrt((re * re + im * im) / (dre * dre + dim * dim));
          const db = 20 * Math.log10(Math.max(1e-3, mag));
          const y = H / 2 - clamp(db, -30, 18) * 2.2;
          if (x === 0) cx.moveTo(x, y); else cx.lineTo(x, y);
        }
        cx.stroke();
      });
      const upd = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); };
      const sl = {
        depth: ui.slider({ key: 'depth', label: 'Depth', min: 0, max: 1, step: 0.05, value: st.depth, fmt: (v) => Math.round(v * 100) + '%', onInput: upd('depth') }),
        rate: ui.slider({ key: 'rate', label: 'Rate', min: 0.05, max: 2, step: 0.05, value: st.rate, fmt: (v) => v.toFixed(2) + ' Hz', onInput: upd('rate') }),
        feedback: ui.slider({ key: 'feedback', label: 'Feedback', min: 0, max: 0.9, step: 0.05, value: st.feedback, fmt: (v) => Math.round(v * 100) + '%', onInput: upd('feedback') }),
        mix: ui.slider({ key: 'mix', label: 'Mix', min: 0, max: 1, step: 0.05, value: st.mix, fmt: (v) => Math.round(v * 100) + '%', onInput: upd('mix') }),
      };
      const zones = () => { const z = FLB[brief].zone; Object.keys(sl).forEach((k) => sl[k].zone(z[k])); };
      const briefText = h('p', S.rich(FLB[brief].text));
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const briefSeg = ui.seg('Working on:', Object.entries(FLB).map(([k, v]) => ({ value: k, label: v.label })), brief, (v) => {
        brief = v; briefText.replaceChildren(S.rich(FLB[v].text)); zones(); if (p.playing) p.play(build);
      });
      const onOff = ui.seg('Flanger:', [{ value: false, label: 'On' }, { value: true, label: 'Off (dry)' }], false, (v) => {
        st.bypass = v; if (p.graph && p.graph.set) p.graph.set({ bypass: v });
        if (p.playing) { heard[v ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('sweep'); }
      });
      const send = () => {
        const b = FLB[brief];
        if (b.ok(st)) { api.goal(brief); api.data[brief] = Object.assign({}, st); fb.textContent = '✓ Nell: “' + b.yes + '”'; }
        else fb.textContent = 'Nell: “Not quite.” ' + b.miss(st);
      };
      zones();
      api.el.appendChild(h('div.its-panel',
        briefSeg, briefText,
        h('div.row', ui.playBtn('Play (loops)', p, build, { onPlay: () => { heard[st.bypass ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('sweep'); } }), onOff),
        comb, h('p.small.its-muted', 'The dips in the line are the comb notches. Watch them slide as the flanger sweeps.'),
        sl.depth.el, sl.rate.el, sl.feedback.el, sl.mix.el,
        h('button.btn.primary', { type: 'button', id: 'its-fl-send', onclick: send }, 'Send this flange for the current brief'), fb));
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

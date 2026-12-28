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
    id: 'reverb', room: 'lab', artist: 'juniper', title: 'Reverb Rooms', variants: 2, scene: true,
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
        const g = { out: r.out, sources: [s], dur: s.buffer.duration, tail: 0.2, sourceEnd: SRC_END, set: r.set, t0 };
        if (ctx === A.ctx) g.tap = A.tap(r.out);
        return g;
      };
      const tailNote = h('p.its-tailnote', { 'aria-live': 'polite' });
      const graph = h('div.its-tailgraph');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      function drawTail() {
        // Voice (orange) until it stops, then the reverb's 60 dB fade (blue) after the pre-delay.
        const W = 300; const H = 80; const max = 9;
        const x = (t) => (t / max * W).toFixed(1);
        const pts = [];
        for (let i = 0; i <= 60; i++) { const t = i / 60 * st.decay; pts.push(x(SRC_END + st.predelay + t) + ',' + (5 + (t / st.decay) * (H - 10)).toFixed(1)); }
        graph.innerHTML = '';
        graph.appendChild(svg(`<svg viewBox="0 0 ${W} ${H + 14}" role="img" aria-label="The ${SET.src.noun} plays for ${SRC_END.toFixed(1)} seconds, then a ${st.decay.toFixed(1)} second reverb tail"><rect x="0" y="5" width="${x(SRC_END)}" height="${H - 10}" class="src"/><polyline points="${x(SRC_END)},5 ${pts.join(' ')}" class="tail" style="opacity:${(0.3 + st.mix * 0.7).toFixed(2)}"/><line x1="0" y1="${H - 5}" x2="${W}" y2="${H - 5}" class="axis"/><text x="${W - 2}" y="${H + 10}" text-anchor="end">${max} s</text><text x="2" y="${H + 10}">${SET.src.noun} stops at ${SRC_END.toFixed(1)} s · tail fades 60 dB by ${(SRC_END + st.predelay + st.decay).toFixed(1)} s</text></svg>`));
      }
      const set = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); drawTail(); drawRoom(); react(); };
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
        st.bypass = v; if (p.graph && p.graph.set) p.graph.set({ bypass: v }); drawRoom();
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
        say(b.ok(st) ? "Yes, that's it. That's the room." : 'Not quite. ' + b.miss(st));
        if (b.ok(st)) { api.goal(brief); api.data[brief] = Object.assign({}, st); fb.textContent = '✓ ' + name + ': “Yes — that\'s it.” (' + b.label.replace(/^Brief \d · /, '') + ': ' + st.decay.toFixed(1) + ' s, ' + Math.round(st.mix * 100) + '% reverb)'; }
        else fb.textContent = name + ': “Not quite.” ' + b.miss(st);
      };
      drawTail(); zones();
      const sendBtn = h('button.btn.primary', { type: 'button', id: 'its-rev-send', onclick: send }, 'Send this room for the current brief');

      // ---------- the space you are building: wall = size (decay), singer = pre-delay, chair = mix, walls = tone ----------
      const who = S.PEOPLE[SET.who]; const first = who.name.split(' ')[0];
      const FLOOR = 300; const LW = 40;
      const rightX = () => 230 + (st.decay - 0.2) / 5.8 * 630;          // 230 .. 860
      const topY = () => 150 - (st.decay - 0.2) / 5.8 * 90;             // 150 .. 60 (the singer is 122 tall)
      const travel = () => Math.max(60, (rightX() - 90 - 150) * 0.5); // the singer always has room to walk, even in a tiny booth
      const singerX = () => 90 + st.predelay / 0.15 * travel();
      const chairX = () => { const s = singerX() + 46; return s + st.mix * Math.max(0, rightX() - 40 - s); };
      const kind = () => (st.decay >= 3.5 ? 'cathedral' : st.decay >= 1.5 ? 'hall' : 'booth');
      const wall = () => (st.damp >= 0.67 ? 'wood' : st.damp >= 0.34 ? 'plaster' : 'stone');
      const MAT = [['wood', 0.85, 'WOOD · dark'], ['plaster', 0.5, 'PLASTER'], ['stone', 0.15, 'STONE · bright']];
      const stage = S.svg(`<svg class="its-w-stage its-rv" viewBox="0 0 900 340" role="application" tabindex="0" aria-label="The space you are building. Left and right arrows change the room size (decay); up and down move the listener's chair (mix); Page Up and Page Down move the ${SET.src.noun} away from the wall (pre-delay); T changes the walls (tone).">
        <defs><clipPath id="rv-clip"><path class="rv-shape-clip"/></clipPath></defs>
        <rect width="900" height="340" fill="#1B1838"/>
        <text x="450" y="24" text-anchor="middle" class="its-w-sign">THE SPACE YOU'RE BUILDING</text>
        <path class="rv-shape"/>
        <g class="rv-cols"></g>
        <g clip-path="url(#rv-clip)"><g class="rv-rings"></g><path class="rv-first"/></g>
        <rect x="0" y="${FLOOR}" width="900" height="40" fill="#4A3B5E"/>
        <g class="rv-singer"><g transform="translate(-36 -122) scale(0.72)"><g class="rv-singer-motion">${ui.figure(who.look)}</g></g></g>
        <g class="rv-chair"><path d="M-16 0 V-30 M16 0 V-14 M-16 -14 H18" stroke="#FFD166" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="-4" cy="-44" r="11" fill="#FFD166"/><text y="-62" text-anchor="middle" class="rv-small">YOU</text></g>
        <g class="rv-wallgrip"><rect x="-9" y="-40" width="18" height="80" rx="6"/><path d="M-3 -10 L-3 10 M3 -10 L3 10" stroke="#1B1838" stroke-width="2"/></g>
        <text class="rv-kind" x="450" y="52" text-anchor="middle"></text>
        <text class="rv-gap rv-small" text-anchor="middle"></text>
        ${MAT.map(([k, , lab], i) => `<g class="rv-mat ${k}" data-mat="${k}" transform="translate(${20 + i * 128} 312)"><rect width="120" height="22" rx="6"/><text x="60" y="16" text-anchor="middle">${lab}</text></g>`).join('')}
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      </svg>`);
      const pointer = stage.querySelector('.its-w-point');
      const hideHint = ui.deadline(() => pointer.setAttribute('opacity', '0'), 3500);
      const shapePath = () => {
        const r = rightX(); const t = topY(); const k = kind();
        if (k === 'cathedral') { const mid = (LW + r) / 2; return `M${LW} ${FLOOR} V${t + 50} Q${LW} ${t + 10} ${mid} ${t - 20} Q${r} ${t + 10} ${r} ${t + 50} V${FLOOR} Z`; }
        return `M${LW} ${FLOOR} V${t} H${r} V${FLOOR} Z`;
      };
      function drawRoom() {
        const r = rightX(); const t = topY(); const sx = singerX(); const cx = chairX();
        const d = shapePath();
        stage.querySelector('.rv-shape').setAttribute('d', d); stage.querySelector('.rv-shape-clip').setAttribute('d', d);
        stage.querySelector('.rv-shape').setAttribute('class', 'rv-shape ' + wall());
        stage.querySelector('.rv-cols').innerHTML = kind() === 'booth' ? '' : Array.from({ length: Math.floor((r - LW) / 140) }, (_, i) => `<rect class="rv-col" x="${LW + 90 + i * 140}" y="${t + (kind() === 'cathedral' ? 50 : 0)}" width="14" height="${FLOOR - t - (kind() === 'cathedral' ? 50 : 0)}"/>`).join('');
        stage.querySelector('.rv-singer').setAttribute('transform', `translate(${sx.toFixed(1)} ${FLOOR})`);
        stage.querySelector('.rv-chair').setAttribute('transform', `translate(${cx.toFixed(1)} ${FLOOR})`);
        stage.querySelector('.rv-wallgrip').setAttribute('transform', `translate(${r.toFixed(1)} ${((t + FLOOR) / 2).toFixed(1)})`);
        stage.querySelector('.rv-kind').textContent = { booth: 'A small booth', hall: 'A hall', cathedral: 'A cathedral' }[kind()] + ' · ' + st.decay.toFixed(1) + ' s decay';
        // The first reflection: from the singer to the nearest wall and back to the listener; its delay is the pre-delay.
        const wy = FLOOR - 70;
        stage.querySelector('.rv-first').setAttribute('d', `M${sx} ${wy} L${LW} ${wy - 30} L${cx} ${wy}`);
        const gap = stage.querySelector('.rv-gap'); gap.setAttribute('x', sx.toFixed(1)); gap.setAttribute('y', FLOOR - 130); gap.textContent = Math.round(st.predelay * 1000) + ' ms gap';
        stage.querySelectorAll('.rv-mat').forEach((m) => m.classList.toggle('on', m.dataset.mat === wall()));
        stage.classList.toggle('dry', st.bypass);
      }
      // Rings leave the singer while they sing and fade over the decay time, so the tail stays visible after they stop.
      const rings = stage.querySelector('.rv-rings');
      let born = []; let lastBorn = 0;
      ui.live(() => {
        const now = A.ctx ? A.ctx.currentTime : 0;
        const singing = p.playing && p.graph && p.graph.t0 !== undefined && now - p.graph.t0 < SRC_END;
        if (singing && now - lastBorn > 0.22) { born.push(now); lastBorn = now; }
        born = born.filter((b) => now - b < (st.bypass ? 0.4 : st.predelay + st.decay));
        const sx = singerX(); const sy = FLOOR - 70;
        rings.innerHTML = born.map((b) => {
          const age = now - b; const rr = 20 + age * 260;
          const life = st.bypass ? Math.max(0, 1 - age / 0.4) : (age < st.predelay ? 0.35 : Math.exp(-6.9 * (age - st.predelay) / st.decay) * (0.3 + st.mix * 0.7));
          return `<circle cx="${sx.toFixed(0)}" cy="${sy}" r="${rr.toFixed(0)}" style="opacity:${life.toFixed(2)}"/>`;
        }).join('');
        stage.classList.toggle('rolling', p.playing);
      });

      // ---------- the picture drives the sliders (one set of numbers) ----------
      const setKey = (k, v) => { const s = sl[k]; const lo = Number(s.input.min); const hi = Number(s.input.max); const step = Number(s.input.step); const val = Math.round(clamp(v, lo, hi) / step) * step; if (Math.abs(s.get() - val) < step / 2) return; s.set(Number(val.toFixed(3))); };
      const toSvg = (e) => { const pt = stage.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(stage.getScreenCTM().inverse()); };
      let drag = null; let dragId = null; let held = null;
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', first + ' (talkback): '), h('span', '“' + SET.request + '”'));
      const say = (s) => { if (drag) { held = s; return; } bubble.lastChild.textContent = '“' + s + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
      stage.addEventListener('touchstart', (e) => { if (drag || (e.target.closest && e.target.closest('.rv-wallgrip, .rv-singer, .rv-chair'))) e.preventDefault(); }, { passive: false });
      stage.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return; // right-click or pen barrel never starts a drag
        const g = e.target.closest('.rv-wallgrip, .rv-singer, .rv-chair');
        if (drag || !g) return;
        drag = g.classList.contains('rv-wallgrip') ? 'decay' : g.classList.contains('rv-singer') ? 'predelay' : 'mix'; dragId = e.pointerId;
        stage.classList.add('dragging');
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        e.preventDefault();
      });
      stage.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== dragId) return;
        const x = toSvg(e).x;
        if (drag === 'decay') setKey('decay', 0.2 + (x - 230) / 630 * 5.8);
        else if (drag === 'predelay') setKey('predelay', (x - 90) / travel() * 0.15);
        else { const s = singerX() + 46; setKey('mix', (x - s) / Math.max(1, rightX() - 40 - s)); }
      });
      const endDrag = (e) => { if (!drag || (e && e.pointerId !== dragId)) return; drag = null; stage.classList.remove('dragging'); if (held) { say(held); held = null; } };
      stage.addEventListener('pointercancel', endDrag);
      window.addEventListener('pointerup', endDrag);
      ui.onLeave(() => window.removeEventListener('pointerup', endDrag));
      stage.addEventListener('click', (e) => { const m = e.target.closest('.rv-mat'); if (m) setKey('damp', MAT.find(([k]) => k === m.dataset.mat)[1]); });
      stage.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
        const k = { ArrowLeft: ['decay', -0.1], ArrowRight: ['decay', 0.1], ArrowUp: ['mix', 0.05], ArrowDown: ['mix', -0.05], PageUp: ['predelay', 0.005], PageDown: ['predelay', -0.005] }[e.key];
        if (k) { e.preventDefault(); setKey(k[0], st[k[0]] + k[1]); }
        else if (e.key === 't' || e.key === 'T') { e.preventDefault(); const i = MAT.findIndex(([m]) => m === wall()); setKey('damp', MAT[(i + 1) % 3][1]); }
      });
      let wasKind = kind(); let wasWall = wall();
      const react = () => {
        if (kind() !== wasKind) say({ booth: 'Cosy. It feels like a small room now.', hall: 'Ooh, now I\'m in a hall.', cathedral: 'Whoa, listen to that space. It\'s a cathedral!' }[kind()]);
        else if (wall() !== wasWall) say({ wood: 'Wooden walls: warm and soft.', plaster: 'Plain walls: a natural sound.', stone: 'Stone walls: bright and glittery.' }[wall()]);
        wasKind = kind(); wasWall = wall();
      };

      // ---------- Benny points at the next useful thing ----------
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const WHERE = { decay: () => [rightX(), (topY() + FLOOR) / 2], mix: () => [chairX(), FLOOR - 40], predelay: () => [singerX(), FLOOR - 60], damp: () => [MAT.findIndex(([k]) => k === (BR[brief].zone.damp[0] >= 0.5 ? 'wood' : 'stone')) * 128 + 80, 300] };
      const tip = () => {
        if (!api.met('tail')) {
          if (st.decay < 1) return { at: WHERE.decay(), text: 'First, hear a tail: drag the far wall out to make the room bigger, then press Play and listen after the ' + SET.src.noun + ' stops.' };
          if (st.mix < 0.15) return { at: WHERE.mix(), text: 'You\'re sitting too close to hear the room. Move your chair back, then press Play.' };
          return { btn: playBtn, text: 'Press Play and keep listening after the ' + SET.src.noun + ' stops. The rings that keep going are the reverb tail.' };
        }
        if (!api.met('dry')) return { btn: drySeg, text: 'While it plays, flip Hear to Dry and back. Dry means no room at all.' };
        const ids = Object.keys(BR);
        const todo = api.met(brief) ? ids.find((k) => !api.met(k)) : brief;
        if (!todo) return { text: 'Both rooms built. Wrap the session!' };
        if (todo !== brief) return { btn: briefSeg, text: 'That one\'s done. Switch to the other brief.' };
        const z = BR[brief].zone; const off = ['decay', 'mix', 'damp', 'predelay'].find((k) => z[k] && (st[k] < z[k][0] || st[k] > z[k][1]));
        if (off) return { at: WHERE[off](), text: BR[brief].miss(st) || 'Close. Adjust the ' + off + '.' };
        return { btn: sendBtn, text: 'That sounds right for this brief. Send it!' };
      };
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        api.el.querySelectorAll('.its-pulse').forEach((b) => b.classList.remove('its-pulse'));
        if (t.btn) t.btn.classList.add('its-pulse');
        if (t.at) {
          pointer.setAttribute('transform', `translate(${t.at[0].toFixed(0)} ${t.at[1].toFixed(0)})`);
          pointer.setAttribute('opacity', '1');
          hideHint();
        }
      } }, '💬 Benny, what should I look at?');

      drawRoom();
      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', stage),
        h('div.row.its-w-controls', playBtn, drySeg, benny),
        bennyBox, tailNote,
        h('div.its-w-panel',
          briefSeg, briefText,
          h('div.its-meters', ui.meter('Output', () => (p.playing && p.graph && p.graph.tap ? p.graph.tap() : -90))),
          sl.decay.el, sl.predelay.el, sl.damp.el, sl.mix.el, graph,
          sendBtn, fb,
          h('p.small.its-muted', 'Want a Reverb Egg? After both briefs, make a reverb experiment of your own in the Sound Lab free play.'))));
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
    id: 'echo', room: 'lab', artist: 'rocco', title: 'Echo Courier', variants: 2, scene: true,
    request: 'I want my echo to answer my first line — but it can\'t step on the next one.',
    requestFor: (v) => (v % 2 ? 'Give me an old rockabilly slapback: one quick repeat that makes my voice sound fat. No long trail.' : 'I want my echo to answer my first line — but it can\'t step on the next one.'),
    thanksFor: (v) => (v % 2 ? 'That slap! Straight out of a 1950s radio. Love it.' : 'The echo answers me and gets out of the way. That\'s the hook!'),
    goals: (v) => [
      { id: 'try', text: 'Play the phrase with echoes' },
      { id: 'contrast', text: 'Hear the same phrase as a reverb tail, then as separate echoes' },
      { id: 'answer', text: v % 2 ? 'Set a slapback: one quick repeat (80–160 ms), almost no feedback' : 'Set echoes that answer line 1 and die away before line 2' },
    ],
    hints: [
      'The song road at the bottom of the picture shows line 1, the gap, and line 2. Each small box is one echo; red boxes are stepping on line 2.',
      '**Delay time** sets how far apart the repeats are (drag the cliff farther away). **Feedback** sets how many repeats you get (drag the top of the cliff: taller sends more back).',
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
        return { out: fx.out, sources: [s], dur: s.buffer.duration + (mode === 'reverb' ? 2 : 0), set: fx.set, t0, mode };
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
      const upd = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); drawScene(); react(); };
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

      // ---------- the canyon: Rocco calls, the far cliff answers ----------
      // Cliff distance = delay time (a longer trip there and back), cliff height = feedback (a taller cliff sends more back).
      const who = S.PEOPLE.rocco;
      const GROUND = 220; const MOUTH = [100, 80];
      const cliffX = () => 200 + (st.time - 0.04) / 1.16 * 620;   // 200 .. 820
      const cliffH = () => 40 + st.feedback / 0.9 * 150;          // 40 .. 190
      const RD = { x0: 40, w: 820, T: 6.5 };
      const rx = (t) => RD.x0 + clamp(t / RD.T, 0, 1) * RD.w;
      const stage = S.svg(`<svg class="its-w-stage its-ec" viewBox="0 0 900 340" role="application" tabindex="0" aria-label="Rocco calls across a canyon and the cliff answers. Left and right arrows move the cliff (delay time); up and down change its height (feedback: how many repeats); plus and minus change the echo level.">
        <rect width="900" height="${GROUND}" fill="#2E2A55"/>
        <rect y="${GROUND}" width="900" height="${340 - GROUND}" fill="#1B1838"/>
        <path d="M0 ${GROUND} V150 Q60 138 150 150 V${GROUND} Z" fill="#6B4A35" stroke="#121129" stroke-width="3"/>
        <g class="ec-rocco" transform="translate(46 48) scale(0.6)">${ui.figure(who.look)}</g>
        <path class="ec-path"/>
        <g class="ec-dots"></g><g class="ec-heard"></g>
        <path class="ec-rock"/>
        <g class="ec-grip"><circle r="14"/><path d="M0 -7 L-5 -2 M0 -7 L5 -2 M0 7 L-5 2 M0 7 L5 2" stroke="#1B1838" stroke-width="3" stroke-linecap="round"/></g>
        <text class="ec-dist ec-small" text-anchor="middle"></text>
        <text class="ec-reps ec-small" text-anchor="middle"></text>
        <text x="40" y="242" class="ec-small">THE SONG, LEFT TO RIGHT</text>
        <g class="ec-road"></g>
        <line class="ec-head" y1="248" y2="334"/>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      </svg>`);
      const pointer = stage.querySelector('.its-w-point');
      const hideHint = ui.deadline(() => pointer.setAttribute('opacity', '0'), 3500);
      const q = (s) => stage.querySelector(s);
      let model = S.echoModel(st.time, st.feedback, st.mix);
      function drawScene() {
        model = S.echoModel(st.time, st.feedback, st.mix);
        const x = cliffX(); const ch = cliffH();
        q('.ec-rock').setAttribute('d', `M${x.toFixed(1)} ${GROUND} V${(GROUND - ch).toFixed(1)} Q${(x + 30).toFixed(1)} ${(GROUND - ch - 16).toFixed(1)} ${(x + 70).toFixed(1)} ${(GROUND - ch + 6).toFixed(1)} L${(x + 80).toFixed(1)} ${GROUND} Z`);
        q('.ec-grip').setAttribute('transform', `translate(${x.toFixed(1)} ${(GROUND - ch).toFixed(1)})`);
        q('.ec-path').setAttribute('d', `M${MOUTH[0]} ${MOUTH[1]} H${x.toFixed(1)}`);
        const d = q('.ec-dist'); d.setAttribute('x', ((MOUTH[0] + x) / 2).toFixed(1)); d.setAttribute('y', MOUTH[1] - 10); d.textContent = Math.round(st.time * 1000) + ' ms there and back';
        const r = q('.ec-reps'); r.setAttribute('x', (x + 40).toFixed(1)); r.setAttribute('y', Math.max(16, GROUND - ch - 22).toFixed(1));
        r.textContent = model.audible.length === 1 ? '1 repeat you can hear' : model.audible.length + ' repeats you can hear';
        let g = `<rect x="${rx(model.p0).toFixed(1)}" y="250" width="${(rx(model.e) - rx(model.p0)).toFixed(1)}" height="24" rx="4" class="ec-l1"/><text x="${(rx(model.p0) + 5).toFixed(1)}" y="267" class="ec-ltxt">line 1</text>`;
        g += `<rect x="${rx(model.s).toFixed(1)}" y="250" width="${(rx(model.s2) - rx(model.s)).toFixed(1)}" height="24" rx="4" class="ec-l2"/><text x="${(rx(model.s) + 5).toFixed(1)}" y="267" class="ec-ltxt">line 2</text>`;
        model.copies.slice(0, 18).forEach((c, i) => {
          const bad = c.audible && c.t0 < model.s2 && c.t1 > model.s + 0.05;
          g += `<rect class="ec-copy${bad ? ' bad' : ''}${c.audible ? '' : ' faint'}" data-n="${c.n}" x="${rx(c.t0).toFixed(1)}" y="${282 + (i % 3) * 16}" width="${Math.max(3, rx(c.t1) - rx(c.t0)).toFixed(1)}" height="12" rx="3" style="opacity:${clamp(c.amp * 1.4, 0.15, 1).toFixed(2)}"/>`;
        });
        q('.ec-road').innerHTML = g;
        stage.classList.toggle('covers', model.covers);
      }
      // While the echo plays: a dot flies to the cliff and back for each repeat; rings at Rocco's ear when it lands.
      ui.live(() => {
        const gr = p.graph; const now = A.ctx ? A.ctx.currentTime : 0;
        const live = p.playing && gr && gr.t0 !== undefined;
        const t = live ? now - gr.t0 : -1;
        const echo = live && gr.mode === 'echo';
        const x = cliffX(); let dots = ''; let heard = '';
        if (echo) {
          model.copies.forEach((c) => {
            const f = (t - (c.t0 - st.time)) / st.time;
            if (f >= 0 && f < 1) { const px = f < 0.5 ? MOUTH[0] + (x - MOUTH[0]) * f * 2 : x - (x - MOUTH[0]) * (f - 0.5) * 2; dots += `<circle cx="${px.toFixed(1)}" cy="${MOUTH[1]}" r="7" style="opacity:${clamp(c.amp * 1.5, 0.2, 1).toFixed(2)}"/>`; }
            if (t >= c.t0 && t <= c.t1) heard += `<circle cx="${MOUTH[0] - 20}" cy="${MOUTH[1]}" r="${(16 + (t - c.t0) * 30).toFixed(0)}" style="opacity:${clamp(c.amp * 1.5, 0.15, 1).toFixed(2)}"/>`;
          });
        }
        q('.ec-dots').innerHTML = dots; q('.ec-heard').innerHTML = heard;
        stage.classList.toggle('singing', Boolean(live && ((t >= model.p0 && t <= model.e) || (t >= model.s && t <= model.s2))));
        stage.classList.toggle('rolling', Boolean(live));
        stage.classList.toggle('washing', Boolean(live && gr.mode === 'reverb'));
        const hd = q('.ec-head');
        if (live && t >= 0 && t <= RD.T) { hd.setAttribute('x1', rx(t).toFixed(1)); hd.setAttribute('x2', rx(t).toFixed(1)); hd.style.opacity = '1'; } else hd.style.opacity = '0';
      });

      // ---------- the picture drives the sliders (one set of numbers) ----------
      const SL = { time: sl[0], feedback: sl[1], mix: sl[2] };
      const setKey = (k, v) => { const s = SL[k]; const lo = Number(s.input.min); const hi = Number(s.input.max); const step = Number(s.input.step); const val = Math.round(clamp(v, lo, hi) / step) * step; if (Math.abs(s.get() - val) < step / 2) return; s.set(Number(val.toFixed(3))); };
      const toSvg = (e) => { const pt = stage.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(stage.getScreenCTM().inverse()); };
      let drag = null; let dragId = null; let held = null;
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', 'Rocco (talkback): '), h('span', '“' + (slap ? 'Give me an old rockabilly slapback: one quick repeat that makes my voice sound fat. No long trail.' : 'I want my echo to answer my first line, but it can\'t step on the next one.') + '”'));
      const say = (s) => { if (drag) { held = s; return; } bubble.lastChild.textContent = '“' + s + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
      stage.addEventListener('touchstart', (e) => { if (drag || (e.target.closest && e.target.closest('.ec-grip, .ec-rock'))) e.preventDefault(); }, { passive: false });
      stage.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return; // right-click or pen barrel never starts a drag
        const g = e.target.closest('.ec-grip, .ec-rock');
        if (drag || !g) return;
        drag = g.classList.contains('ec-grip') ? 'grip' : 'rock'; dragId = e.pointerId;
        stage.classList.add('dragging');
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        e.preventDefault();
      });
      stage.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== dragId) return;
        const pt = toSvg(e);
        if (drag === 'rock') setKey('time', 0.04 + (pt.x - 200) / 620 * 1.16);
        else setKey('feedback', (GROUND - pt.y - 40) / 150 * 0.9);
      });
      const endDrag = (e) => { if (!drag || (e && e.pointerId !== dragId)) return; drag = null; stage.classList.remove('dragging'); if (held) { say(held); held = null; } };
      stage.addEventListener('pointercancel', endDrag);
      window.addEventListener('pointerup', endDrag);
      ui.onLeave(() => window.removeEventListener('pointerup', endDrag));
      stage.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
        const k = { ArrowLeft: ['time', -0.02], ArrowRight: ['time', 0.02], ArrowUp: ['feedback', 0.05], ArrowDown: ['feedback', -0.05], '+': ['mix', 0.05], '=': ['mix', 0.05], '-': ['mix', -0.05] }[e.key];
        if (k) { e.preventDefault(); setKey(k[0], st[k[0]] + k[1]); }
      });

      // ---------- Rocco hears what you did ----------
      const slapOk = () => st.time >= 0.08 && st.time <= 0.16 && st.feedback <= 0.15 && st.mix >= 0.3;
      const verdict = () => {
        if (slap) return slapOk() ? 'slap' : st.time < 0.08 ? 'blur' : st.time > 0.16 ? 'answer' : st.feedback > 0.15 ? 'trail' : 'quiet';
        return model.ok ? 'ok' : !model.audible.length ? 'quiet' : !model.discrete ? 'blur' : model.covers ? 'covers' : 'hidden';
      };
      const LINES = {
        slap: 'That\'s the slap! Straight off an old radio.', ok: 'Yes! It answers me, then gets out of the way.',
        blur: 'That just sounds like two of me singing at once.', answer: 'Now it\'s a separate answer, not a slap. Bring the cliff closer.',
        trail: 'It keeps on bouncing. A slap is just one repeat: lower the cliff.', quiet: 'I can barely hear an echo. Turn it up.',
        covers: 'Hey, the echo is stepping on my second line!', hidden: 'The echo hides inside my line. It needs to land in the gap.',
      };
      let was = verdict();
      const react = () => { const v = verdict(); if (v !== was) say(LINES[v]); was = v; };

      // ---------- Benny points at the next useful thing ----------
      const playBtn = ui.playBtn('Play with echo', p, build('echo'), { onPlay: () => { played.echo = true; api.goal('try'); if (played.rev) api.goal('contrast'); } });
      const revBtn = h('button.btn.listen', { type: 'button', id: 'its-echo-vs-reverb', onclick: () => { p.play(build('reverb')); played.rev = true; if (played.echo) api.goal('contrast'); fb.textContent = 'That\'s a reverb tail: a smooth wash, no separate repeats. Now play it with echo again.'; say('Hear that? One big smear. No repeats at all.'); } }, '▶ Same phrase as a reverb tail');
      const sendBtn = h('button.btn.primary', { type: 'button', id: 'its-echo-send', onclick: () => { send(); const v = verdict(); say(v === 'ok' || v === 'slap' ? LINES[v] : 'Not yet. ' + LINES[v]); } }, 'Send these echoes to Rocco');
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const tip = () => {
        if (!api.met('try')) return { btn: playBtn, text: 'Press Play with echo. Watch the dots fly to the cliff and back: each one is a repeat.' };
        if (!api.met('contrast')) return { btn: revBtn, text: 'Now hear the same phrase as a reverb tail. Echoes are separate repeats; reverb is a smooth wash.' };
        if (!api.met('answer')) {
          const v = verdict();
          if (v === 'ok' || v === 'slap') return { btn: sendBtn, text: 'That sounds right. Send it to Rocco!' };
          const at = [cliffX(), GROUND - cliffH()];
          const how = { blur: 'Move the cliff farther away so the repeats come later.', answer: 'Bring the cliff closer: a slapback is 80 to 160 ms.', trail: 'Drag the handle on top of the cliff down: a lower cliff sends back fewer repeats.', quiet: 'Turn up the Echo level so the repeats can be heard.', covers: 'Bring the cliff closer or lower it, so the repeats are done before line 2 (red boxes on the song road).', hidden: 'Move the cliff farther away so the repeat lands in the gap after line 1.' }[v];
          return { at: v === 'quiet' ? null : at, btn: v === 'quiet' ? SL.mix.el : null, text: how };
        }
        return { text: 'Rocco has his echo. Wrap the session!' };
      };
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        api.el.querySelectorAll('.its-pulse').forEach((b) => b.classList.remove('its-pulse'));
        if (t.btn) t.btn.classList.add('its-pulse');
        if (t.at) {
          pointer.setAttribute('transform', `translate(${t.at[0].toFixed(0)} ${t.at[1].toFixed(0)})`);
          pointer.setAttribute('opacity', '1');
          hideHint();
        }
      } }, '💬 Benny, what should I look at?');

      drawScene();
      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', stage),
        h('div.row.its-w-controls', playBtn, revBtn, benny),
        bennyBox,
        h('div.its-w-panel',
          h('p.small.its-muted', 'On the song road: orange is line 1, blue is line 2, small boxes are the echoes (red = stepping on line 2, faded = too quiet to notice).'),
          sl.map((s) => s.el), sendBtn, fb)));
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
    id: 'flange', room: 'lab', artist: 'nell', title: 'Flange Flight', variants: 2, scene: true,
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
      '**Depth** is how far the delay moves (the height of the wave the plane flies); **rate** is how fast (the throttle). **Feedback** (the afterburner) makes the sweep sharper and more "metallic".',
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
      const upd = (k) => (v) => { st[k] = v; if (p.graph && p.graph.set) p.graph.set({ [k]: v }); drawPic(); react(); };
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
        brief = v; briefText.replaceChildren(S.rich(FLB[v].text)); zones(); drawPic(); if (p.playing) p.play(build);
      });
      const onOff = ui.seg('Flanger:', [{ value: false, label: 'On' }, { value: true, label: 'Off (dry)' }], false, (v) => {
        st.bypass = v; if (p.graph && p.graph.set) p.graph.set({ bypass: v }); drawPic(); react();
        if (p.playing) { heard[v ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('sweep'); }
      });
      const send = () => {
        const b = FLB[brief];
        if (b.ok(st)) { api.goal(brief); api.data[brief] = Object.assign({}, st); fb.textContent = '✓ Nell: “' + b.yes + '”'; }
        else fb.textContent = 'Nell: “Not quite.” ' + b.miss(st);
      };
      // ---------- the flight: the plane rides the sweep; the mountains below are the comb notches ----------
      // Wave height = depth, throttle = rate, afterburner = feedback, the plane's glow = mix.
      const SKY = { x0: 30, x1: 660, mid: 136, amp: 72, pps: 120, px: 300 };          // the plane flies at x = px; 120 px per second of sweep
      const MT = { x0: 30, x1: 660, base: 318, top: 214 };                             // the comb filter as a mountain range
      const LEV = { y0: 90, y1: 290 };
      const THR = { x: 730 }; const AB = { x: 830 };
      const rateY = () => LEV.y1 - (st.rate - 0.05) / 1.95 * (LEV.y1 - LEV.y0);
      const fbY = () => LEV.y1 - st.feedback / 0.9 * (LEV.y1 - LEV.y0);
      const pic = S.svg(`<svg class="its-w-stage its-fl" viewBox="0 0 900 340" role="application" tabindex="0" aria-label="A plane flies along the flanger sweep. Up and down arrows change the depth (how high the wave goes); left and right change the rate (throttle); Page Up and Page Down change the feedback (afterburner); plus and minus change the mix.">
        <rect width="900" height="340" fill="#1B1838"/>
        <rect x="${SKY.x0}" y="20" width="${SKY.x1 - SKY.x0}" height="300" rx="8" fill="#244A7A"/>
        <text x="${(SKY.x0 + SKY.x1) / 2}" y="40" text-anchor="middle" class="its-w-sign fl-brief"></text>
        <path class="fl-mtn"/>
        <path class="fl-trail"/><path class="fl-path"/>
        <g class="fl-peak"><circle r="13"/><path d="M0 -6 L-5 -1 M0 -6 L5 -1 M0 6 L-5 1 M0 6 L5 1" stroke="#1B1838" stroke-width="2.5" stroke-linecap="round"/></g>
        <g class="fl-plane"><g class="fl-glow"><circle r="26"/></g><path d="M-24 0 L18 -5 L26 0 L18 5 Z M-2 -4 L-12 -20 L-4 -20 L8 -4 Z M-2 4 L-12 20 L-4 20 L8 4 Z M-22 -2 L-28 -11 L-22 -11 L-16 -2 Z" class="fl-body"/></g>
        <text class="fl-small" x="${SKY.x0 + 4}" y="334">THE MOUNTAINS ARE THE COMB NOTCHES: WATCH THEM SLIDE</text>
        <rect x="690" y="20" width="190" height="300" rx="8" class="fl-cockpit"/>
        <text x="785" y="44" text-anchor="middle" class="its-w-sign">COCKPIT</text>
        <line class="fl-track" x1="${THR.x}" x2="${THR.x}" y1="${LEV.y0}" y2="${LEV.y1}"/><line class="fl-track ab" x1="${AB.x}" x2="${AB.x}" y1="${LEV.y0}" y2="${LEV.y1}"/>
        <text x="${THR.x}" y="${LEV.y0 - 18}" text-anchor="middle" class="fl-small">THROTTLE</text><text x="${THR.x}" y="${LEV.y1 + 24}" text-anchor="middle" class="fl-small">rate</text>
        <text x="${AB.x}" y="${LEV.y0 - 18}" text-anchor="middle" class="fl-small">AFTERBURNER</text><text x="${AB.x}" y="${LEV.y1 + 24}" text-anchor="middle" class="fl-small">feedback</text>
        <g class="fl-thr"><rect x="-20" y="-11" width="40" height="22" rx="6"/><text y="5" text-anchor="middle" class="fl-ktxt"></text></g>
        <g class="fl-ab"><rect x="-20" y="-11" width="40" height="22" rx="6"/><text y="5" text-anchor="middle" class="fl-ktxt"></text></g>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      </svg>`);
      const pointer = pic.querySelector('.its-w-point');
      const q = (s) => pic.querySelector(s);
      const sweepT = () => (p.playing && A.ctx && p.graph ? A.ctx.currentTime - (p.graph.lfoStart || 0) : 0);
      const yAt = (t) => SKY.mid - (st.bypass ? 0 : st.depth) * SKY.amp * Math.sin(2 * Math.PI * st.rate * t);
      function flight() {
        const t = sweepT(); let d = ''; let tr = '';
        for (let x = SKY.x0; x <= SKY.x1; x += 6) {
          const y = yAt(t + (x - SKY.px) / SKY.pps).toFixed(1);
          d += (x === SKY.x0 ? 'M' : 'L') + x + ' ' + y;
          if (x <= SKY.px) tr += (tr ? 'L' : 'M') + x + ' ' + y;
        }
        q('.fl-path').setAttribute('d', d); q('.fl-trail').setAttribute('d', tr);
        const py = yAt(t); const slope = (yAt(t + 0.02) - py) / (0.02 * SKY.pps);
        q('.fl-plane').setAttribute('transform', `translate(${SKY.px} ${py.toFixed(1)}) rotate(${(Math.atan(slope) * 180 / Math.PI).toFixed(1)})`);
        // the comb filter (same maths as before) as a mountain range
        const tau = 0.0032 + (st.bypass ? 0 : st.depth * 0.0029 * Math.sin(2 * Math.PI * st.rate * t));
        const m = st.bypass ? 0 : st.mix; let mt = `M${MT.x0} ${MT.base}`;
        for (let x = MT.x0; x <= MT.x1; x += 4) {
          const f = 40 * Math.pow(12000 / 40, (x - MT.x0) / (MT.x1 - MT.x0)); const w = 2 * Math.PI * f * tau;
          const re = 1 + m * Math.cos(w); const im = -m * Math.sin(w); const fbv = st.bypass ? 0 : st.feedback; const dre = 1 - fbv * Math.cos(w); const dim = fbv * Math.sin(w);
          const db = 20 * Math.log10(Math.max(1e-3, Math.sqrt((re * re + im * im) / (dre * dre + dim * dim))));
          mt += ` L${x} ${(MT.base - 46 - clamp(db, -30, 18) * 2.2).toFixed(1)}`;
        }
        q('.fl-mtn').setAttribute('d', mt + ` L${MT.x1} ${MT.base} Z`);
      }
      function drawPic() {
        const k = Math.max(0, Math.ceil(100 * st.rate / SKY.pps - 0.25));
        const pk = SKY.px + SKY.pps * (k + 0.25) / st.rate; // a crest at least 100 px ahead of the plane
        q('.fl-peak').setAttribute('transform', `translate(${Math.min(SKY.x1 - 14, pk).toFixed(1)} ${(SKY.mid - st.depth * SKY.amp).toFixed(1)})`);
        q('.fl-thr').setAttribute('transform', `translate(${THR.x} ${rateY().toFixed(1)})`); q('.fl-thr .fl-ktxt').textContent = st.rate.toFixed(2);
        q('.fl-ab').setAttribute('transform', `translate(${AB.x} ${fbY().toFixed(1)})`); q('.fl-ab .fl-ktxt').textContent = Math.round(st.feedback * 100) + '%';
        q('.fl-glow').style.opacity = (st.bypass ? 0 : 0.15 + st.mix * 0.6).toFixed(2);
        pic.style.setProperty('--fl-burn', (st.feedback / 0.9).toFixed(2));
        pic.classList.toggle('metal', st.feedback >= 0.6); pic.classList.toggle('dry', st.bypass);
        q('.fl-brief').textContent = FLB[brief].label.replace(/^Brief \d · /, '').replace(/[“”]/g, '').toUpperCase();
        flight();
      }
      ui.live(() => { if (p.playing) flight(); pic.classList.toggle('rolling', p.playing); });

      // ---------- the picture drives the sliders (one set of numbers) ----------
      const setKey = (k, v) => { const s = sl[k]; const lo = Number(s.input.min); const hi = Number(s.input.max); const step = Number(s.input.step); const val = Math.round(clamp(v, lo, hi) / step) * step; if (Math.abs(s.get() - val) < step / 2) return; s.set(Number(val.toFixed(3))); };
      const toSvg = (e) => { const pt = pic.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(pic.getScreenCTM().inverse()); };
      let drag = null; let dragId = null; let held = null;
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', 'Nell (talkback): '), h('span', '“' + (api.variant % 2 ? 'New songs, new swooshes: a slow underwater swirl on the keys, and a buzzing robot voice.' : 'We want that swooshing jet sound: subtle on one song, huge on the other.') + '”'));
      const say = (s) => { if (drag) { held = s; return; } bubble.lastChild.textContent = '“' + s + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
      const GRAB = '.fl-peak, .fl-thr, .fl-ab, .fl-track';
      pic.addEventListener('touchstart', (e) => { if (drag || (e.target.closest && e.target.closest(GRAB))) e.preventDefault(); }, { passive: false });
      const move = (e) => {
        const pt = toSvg(e);
        if (drag === 'depth') setKey('depth', (SKY.mid - pt.y) / SKY.amp);
        else if (drag === 'rate') setKey('rate', 0.05 + (LEV.y1 - pt.y) / (LEV.y1 - LEV.y0) * 1.95);
        else if (drag === 'feedback') setKey('feedback', (LEV.y1 - pt.y) / (LEV.y1 - LEV.y0) * 0.9);
      };
      pic.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return; // right-click or pen barrel never starts a drag
        const g = e.target.closest(GRAB);
        if (drag || !g) return;
        drag = g.classList.contains('fl-peak') ? 'depth' : g.classList.contains('fl-thr') || (g.classList.contains('fl-track') && !g.classList.contains('ab')) ? 'rate' : 'feedback';
        dragId = e.pointerId;
        pic.classList.add('dragging');
        try { pic.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        e.preventDefault();
        if (drag !== 'depth') move(e);
      });
      pic.addEventListener('pointermove', (e) => { if (drag && e.pointerId === dragId) move(e); });
      const endDrag = (e) => { if (!drag || (e && e.pointerId !== dragId)) return; drag = null; pic.classList.remove('dragging'); if (held) { say(held); held = null; } };
      pic.addEventListener('pointercancel', endDrag);
      window.addEventListener('pointerup', endDrag);
      let tipTimer = 0;
      ui.onLeave(() => { window.removeEventListener('pointerup', endDrag); clearTimeout(tipTimer); });
      pic.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
        const k = { ArrowUp: ['depth', 0.05], ArrowDown: ['depth', -0.05], ArrowRight: ['rate', 0.05], ArrowLeft: ['rate', -0.05], PageUp: ['feedback', 0.05], PageDown: ['feedback', -0.05], '+': ['mix', 0.05], '=': ['mix', 0.05], '-': ['mix', -0.05] }[e.key];
        if (k) { e.preventDefault(); setKey(k[0], st[k[0]] + k[1]); }
      });

      // ---------- Nell hears what you did ----------
      const kind = () => {
        if (st.bypass || st.mix < 0.1) return 'none';
        if (st.rate >= 1 && st.feedback >= 0.6) return 'robot';
        if (st.depth >= 0.6 && st.feedback >= 0.5) return 'jet';
        if (st.rate <= 0.2 && st.depth >= 0.5) return 'waves';
        if (st.depth <= 0.4 && st.feedback <= 0.4) return 'shimmer';
        return 'swoosh';
      };
      const KIND = { none: 'I can\'t hear the flanger at all.', robot: 'Bzzzt! Fast and metallic, like a robot.', jet: 'Whoa, a jet taking off!', waves: 'Slow and deep, like rolling waves.', shimmer: 'Just a little shimmer.', swoosh: 'Swoosh! Somewhere in between.' };
      let wasKind = kind();
      const react = () => { const k = kind(); if (k !== wasKind) say(KIND[k]); wasKind = k; };

      // ---------- Benny points at the next useful thing ----------
      const playBtn = ui.playBtn('Play (loops)', p, build, { onPlay: () => { heard[st.bypass ? 'off' : 'on'] = true; if (heard.on && heard.off) api.goal('sweep'); } });
      const sendBtn = h('button.btn.primary', { type: 'button', id: 'its-fl-send', onclick: () => { send(); say(FLB[brief].ok(st) ? FLB[brief].yes : 'Not quite. ' + FLB[brief].miss(st)); } }, 'Send this flange for the current brief');
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const WHERE = { depth: () => [Number(q('.fl-peak').getAttribute('transform').match(/translate\(([\d.]+)/)[1]), SKY.mid - st.depth * SKY.amp], rate: () => [THR.x, rateY()], feedback: () => [AB.x, fbY()] };
      const tip = () => {
        if (!api.met('sweep')) return { btn: p.playing ? onOff : playBtn, text: p.playing ? 'While it plays, switch the Flanger off and on. Watch the plane fly flat when it\'s off.' : 'Press Play and watch the plane ride the sweep. The mountains below slide with it.' };
        const ids = Object.keys(FLB);
        const todo = api.met(brief) ? ids.find((k) => !api.met(k)) : brief;
        if (!todo) return { text: 'Both flights landed. Wrap the session!' };
        if (todo !== brief) return { btn: briefSeg, text: 'That one\'s done. Switch to the other brief.' };
        const z = FLB[brief].zone;
        const off = ['depth', 'rate', 'feedback', 'mix'].find((k) => z[k] && (st[k] < z[k][0] || st[k] > z[k][1]));
        if (off === 'mix') return { btn: sl.mix.el, text: (st.mix < z.mix[0] ? 'Bring more of the flanger into the mix.' : 'Less of it in the mix.') + ' Use the Mix slider (or plus and minus on the picture).' };
        if (off) return { at: WHERE[off](), text: { depth: st.depth < z.depth[0] ? 'Drag the top of the wave up: a deeper sweep.' : 'Drag the top of the wave down: a gentler sweep.', rate: st.rate < z.rate[0] ? 'Push the throttle up: a faster sweep.' : 'Pull the throttle down: a slower sweep.', feedback: st.feedback < z.feedback[0] ? 'Push the afterburner up: a sharper, more metallic sound.' : 'Pull the afterburner down: less metallic.' }[off] };
        return { btn: sendBtn, text: 'That sounds right for this brief. Send it!' };
      };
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

      zones(); drawPic();
      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', pic),
        h('div.row.its-w-controls', playBtn, onOff, benny),
        bennyBox,
        h('div.its-w-panel',
          briefSeg, briefText,
          sl.depth.el, sl.rate.el, sl.feedback.el, sl.mix.el,
          sendBtn, fb)));
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

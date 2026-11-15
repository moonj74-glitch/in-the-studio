/* In the Studio — Live Room jobs: Mic Detective, Room Rescue, Take Two! */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, svg } = S;
  const { clamp } = S.util;
  const A = S.audio;
  const ui = S.ui;
  const gainNode = (ctx, v) => { const g = ctx.createGain(); g.gain.value = v; return g; };

  // ===========================================================================
  // MIC DETECTIVE
  // ===========================================================================
  const DISTS = [0.1, 0.25, 0.5, 1, 2, 3];
  const ANGLES = [0, 45, 90, 135, 180, -135, -90, -45];
  const BRIEFS = [
    { text: 'Make me sound **clear and close** — like I\'m singing right to you.', who: 'juniper', key: 'juniper', fn: (sr) => A.lib.juniper(sr), src: 'Juniper\'s voice',
      ok: (d, off) => d >= 0.25 && d <= 0.5 && off <= 45, zone: (d, off) => d >= 0.25 && d <= 0.5 && off <= 45 },
    { text: 'I want my guitar to sound **roomy and natural**, like you\'re sitting in the room with me.', who: 'marcos', key: 'guitar', fn: (sr) => A.lib.guitar(sr), src: 'Marcos\'s guitar',
      ok: (d, off) => d >= 1 && off <= 45, zone: (d, off) => d >= 1 && off <= 45 },
    { text: 'Can my voice feel **warm and intimate**? Lots of low end, like a late-night radio host.', who: 'juniper', key: 'juniper', fn: (sr) => A.lib.juniper(sr), src: 'Juniper\'s voice',
      ok: (d, off) => d <= 0.25 && off <= 45, zone: (d, off) => d <= 0.25 && off <= 45 },
  ];
  const micWhy = (d, off) => {
    const m = A.micModel(d, off);
    const out = [];
    if (m.proximityDb > 4) out.push('so close that the low end swells (+' + m.proximityDb.toFixed(0) + ' dB of bass — the "proximity effect")');
    if (m.directToRoomDb < 0) out.push('far enough that the room is louder than the source (' + m.directToRoomDb.toFixed(0) + ' dB direct-to-room)');
    if (m.off > 45) out.push(m.off >= 135 ? 'pointed at the back of the source, so the highs are muffled' : 'off to the side, so the highs drop away');
    return out;
  };

  S.defineJob({
    id: 'mic', room: 'live', artist: 'juniper', title: 'Mic Detective', variants: 3,
    request: BRIEFS[0].text.replace(/\*\*/g, ''),
    requestFor: (v) => BRIEFS[v % 3].text.replace(/\*\*/g, ''),
    goals: [
      { id: 'move', text: 'Move the mic to at least three spots while listening' },
      { id: 'ab', text: 'Save two placements as A and B and compare them' },
      { id: 'brief', text: 'Send a placement that matches the brief' },
    ],
    hints: [
      'Press **Play** and leave it looping. Then drag the mic stand around the room, tap a dot, or use the buttons or arrow keys.',
      '**Closer** = more of the source and less room. Very close also adds bass. **Farther** = more room sound.',
      'Pointing at the **front** keeps the sound bright. Going round the side or back makes it duller.',
    ],
    reed: [
      'Sound spreads out as it travels, so it gets quieter with distance — but the room\'s reflections stay about the same. That changes the balance of **direct** and **room** sound.',
      'Directional mics boost low frequencies when they\'re very close: the **proximity effect**. Radio hosts use it on purpose.',
      'High frequencies beam forward from a voice or instrument. Move behind it and they\'re the first thing you lose.',
    ],
    learned: ['**Distance** sets how much room you hear.', 'Very close placement adds bass: the **proximity effect**.', '**Angle** controls brightness.', 'More than one placement can meet the same brief.'],
    thanks: 'That\'s the sound I had in my head!',
    mount(api) {
      const brief = BRIEFS[api.variant % 3];
      const p = api.player('mic');
      const pos = { di: 2, ai: 4 };
      const seen = new Set();
      const slots = { A: null, B: null };
      let abA = false; let abB = false;
      const d = () => DISTS[pos.di];
      const ang = () => ANGLES[pos.ai];
      const off = () => A.micModel(d(), ang()).off;
      const build = (dd, aa) => (ctx, t0) => {
        const src = A.src(ctx, brief.key, brief.fn, t0, { loop: true });
        const mic = A.fx.mic(ctx, { dist: dd, angle: aa });
        src.connect(mic.input);
        return { out: mic.out, sources: [src], dur: 600, set: (q) => mic.set(q) };
      };
      const R = (dist) => 26 + Math.log(dist / 0.1) / Math.log(30) * 112;
      const W = 300;
      const field = svg(`<svg class="its-micfield" viewBox="0 0 ${W} ${W}" tabindex="0" role="application" aria-label="Mic position. Up and down arrows move closer or farther, left and right rotate around the source."></svg>`);
      const readout = h('div.its-mic-read', { 'aria-live': 'polite' });
      const who = S.PEOPLE[brief.who];
      const whoFirst = who.name.split(' ')[0];
      // The artist, seen from above, facing the top of the room.
      const performerTop = (c) => {
        const look = who.look;
        const hair = ['#1F1A24', '#5B3A21', '#B5651D', '#E3B44A', '#E8338A'][(look.hairColor || 0) % 5]; // same palette as the figures
        const skin = ['#F6D3B3', '#E8B48A', '#C98B5E', '#9A6440', '#6B4329'][(look.skin || 0) % 5];
        const body = `<ellipse cx="${c}" cy="${c + 4}" rx="22" ry="13" fill="${look.topColor}" stroke="#1B1838" stroke-width="2"/>`;
        const head = `<circle cx="${c}" cy="${c}" r="11" fill="${hair}" stroke="#1B1838" stroke-width="2"/><ellipse cx="${c}" cy="${c - 8}" rx="6" ry="4" fill="${skin}" stroke="#1B1838" stroke-width="1.5"/>`;
        const extra = brief.key === 'guitar'
          ? `<g transform="translate(${c} ${c - 14})"><ellipse cx="-4" cy="0" rx="12" ry="8" fill="#C97A2E" stroke="#1B1838" stroke-width="2"/><circle cx="-4" cy="0" r="3" fill="#1B1838"/><rect x="6" y="-2" width="26" height="4" rx="1.5" fill="#5E3B28"/></g>`
          : `<rect x="${c - 15}" y="${c - 5}" width="5" height="10" rx="2" fill="#D42A7C" stroke="#1B1838" stroke-width="1.5"/><rect x="${c + 10}" y="${c - 5}" width="5" height="10" rx="2" fill="#D42A7C" stroke="#1B1838" stroke-width="1.5"/>`;
        return `<g class="src">${body}${head}${extra}</g>`;
      };
      // The room is drawn once; the mic stand stays the same element (so a finger dragging it keeps
      // hold of it) and only the sound paths, its position and the A/B labels are redrawn.
      (() => {
        const c = W / 2;
        let g = `<rect x="3" y="3" width="${W - 6}" height="${W - 6}" rx="6" class="floor"/><circle cx="${c}" cy="${c}" r="56" class="rug"/>`;
        const lr = (-22.5 - 90) * Math.PI / 180;
        DISTS.forEach((dist) => { g += `<circle cx="${c}" cy="${c}" r="${R(dist)}" class="ring"/><text x="${(c + Math.cos(lr) * R(dist)).toFixed(1)}" y="${(c + Math.sin(lr) * R(dist) + 3).toFixed(1)}" text-anchor="middle" class="ringlbl">${dist}</text>`; });
        g += '<g class="paths"></g>';
        DISTS.forEach((dist, di) => ANGLES.forEach((a, ai) => {
          const r2 = (a - 90) * Math.PI / 180;
          const x = c + Math.cos(r2) * R(dist); const y = c + Math.sin(r2) * R(dist);
          const z = brief.zone(dist, Math.abs(a));
          g += `<circle cx="${x}" cy="${y}" r="7" class="spot${z ? ' zone' : ''}" data-di="${di}" data-ai="${ai}"/>`;
        }));
        g += performerTop(c) + `<text x="10" y="18" class="lbl">▲ ${brief.who === 'marcos' ? 'Marcos plays' : whoFirst + ' sings'} toward the top · rings in metres</text>`;
        g += '<g class="mic"><circle cx="0" cy="-4" r="9" class="stand"/><rect x="-5" y="-6" width="10" height="16" rx="5"/><circle cx="0" cy="10" r="6"/><circle cx="0" cy="2" r="14" class="grab"/></g><g class="slots"></g>';
        field.innerHTML = g;
      })();
      const pathsG = field.querySelector('.paths');
      const micG = field.querySelector('.mic');
      const slotsG = field.querySelector('.slots');
      function draw() {
        const c = W / 2;
        const rad = (ang() - 90) * Math.PI / 180;
        const mx = c + Math.cos(rad) * R(d()); const my = c + Math.sin(rad) * R(d());
        // What reaches the mic: a direct line from the source, and reflections off the two nearest walls.
        const m = A.micModel(d(), ang());
        const roomShare = clamp(m.room / (m.direct + m.room), 0, 1);
        const live = p.playing ? ' live' : '';
        const wx = mx < c ? 3 : W - 3; const wy = my < c ? 3 : W - 3;
        pathsG.innerHTML = `<path class="refl${live}" style="opacity:${(0.15 + 0.85 * roomShare).toFixed(2)}" d="M${c} ${c} L${wx} ${(c + my) / 2} L${mx} ${my} M${c} ${c} L${(c + mx) / 2} ${wy} L${mx} ${my}"/>`
          + `<line class="direct${live}" x1="${c}" y1="${c}" x2="${mx}" y2="${my}" style="stroke-width:${(1.5 + 7 * clamp(m.direct / 1.2, 0, 1)).toFixed(1)}"/>`;
        micG.setAttribute('transform', `translate(${mx} ${my}) rotate(${ang()})`);
        slotsG.innerHTML = (slots.A ? markSlot('A', slots.A) : '') + (slots.B ? markSlot('B', slots.B) : '');
        S.clear(readout).append(
          h('span', h('b', 'Distance '), d() + ' m'), h('span', h('b', 'Angle '), Math.abs(ang()) + '° ' + (ang() === 0 ? '(front)' : ang() === 180 ? '(behind)' : ang() > 0 ? '(right side)' : '(left side)')),
          h('span', h('b', 'Direct vs room '), (m.directToRoomDb >= 0 ? '+' : '') + m.directToRoomDb.toFixed(1) + ' dB'),
          h('span', h('b', 'Bass boost '), '+' + m.proximityDb.toFixed(1) + ' dB'),
          h('span', h('b', 'Brightness '), m.cutoff >= 14000 ? 'full' : m.cutoff >= 7000 ? 'slightly soft' : m.cutoff >= 3800 ? 'dull' : 'muffled'));
      }
      // The artist says, in plain words, what this placement sounds like.
      const reaction = () => {
        const m = A.micModel(d(), ang());
        const parts = [];
        if (m.proximityDb > 8) parts.push('whoa, lots of bass, really up close');
        else if (m.proximityDb > 3) parts.push('close and warm, with a little extra bass');
        else if (m.directToRoomDb < 0) parts.push(brief.key === 'guitar' ? 'I can hear the whole room around the guitar' : 'I sound far away, like I\'m down a hallway');
        else if (m.directToRoomDb < 6) parts.push('a nice bit of room around ' + (brief.key === 'guitar' ? 'the guitar' : 'me'));
        else parts.push('close and present');
        if (m.off >= 135) parts.push('but it\'s muffled. Are you behind me?');
        else if (m.off > 60) parts.push('and the top end has gone soft');
        else if (m.off > 30) parts.push('and a touch less bright');
        else parts.push('and nice and bright');
        const t = parts.join(', ');
        return t.charAt(0).toUpperCase() + t.slice(1) + (/[?]$/.test(t) ? '' : '.');
      };
      const bubble = h('p.its-w-bubble.its-mic-bubble', { 'aria-live': 'polite' }, h('b', whoFirst + ': '), h('span', '“Put on your headphones and press Play. Then move the mic around me.”'));
      const react = () => { if (!p.playing) return; bubble.lastChild.textContent = '“' + reaction() + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
      function markSlot(k, s) {
        const c = W / 2; const rad = (ANGLES[s.ai] - 90) * Math.PI / 180;
        return `<text x="${c + Math.cos(rad) * R(DISTS[s.di]) + 9}" y="${c + Math.sin(rad) * R(DISTS[s.di]) - 8}" class="slot">${k}</text>`;
      }
      function move(di, ai) {
        pos.di = clamp(di, 0, DISTS.length - 1); pos.ai = ((ai % ANGLES.length) + ANGLES.length) % ANGLES.length;
        if (p.playing && p.graph && p.graph.set && !p.graph.ab) p.graph.set({ dist: d(), angle: ang() });
        if (p.playing) { seen.add(pos.di + ':' + pos.ai); if (seen.size >= 3) api.goal('move'); }
        draw();
        react();
      }
      // Drag the mic stand around the room; it settles on the nearest marked spot.
      const nearest = (e) => {
        const pt = field.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
        const q = pt.matrixTransform(field.getScreenCTM().inverse());
        let best = null; let bd = Infinity;
        DISTS.forEach((dist, di) => ANGLES.forEach((a, ai) => {
          const r2 = (a - 90) * Math.PI / 180;
          const dd = Math.hypot(W / 2 + Math.cos(r2) * R(dist) - q.x, W / 2 + Math.sin(r2) * R(dist) - q.y);
          if (dd < bd) { bd = dd; best = [di, ai]; }
        }));
        return bd < 40 ? best : null;
      };
      let dragging = false;
      // Phones: a touch that starts on the stand drags it instead of scrolling the page
      // (touch-action is ignored on SVG shapes, so this is done here). Elsewhere the page still scrolls.
      field.addEventListener('touchstart', (e) => { if (e.target.closest && e.target.closest('.mic')) e.preventDefault(); }, { passive: false });
      field.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('.mic')) return;
        dragging = true; field.classList.add('dragging');
        try { field.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        e.preventDefault();
      });
      let moved = false;
      field.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const n = nearest(e);
        if (n && (n[0] !== pos.di || n[1] !== pos.ai)) { moved = true; move(n[0], n[1]); }
      });
      const endDrag = () => { dragging = false; moved = false; field.classList.remove('dragging'); };
      field.addEventListener('pointerup', (e) => {
        // A tap on the stand (no drag) picks the spot under the finger, so spots next to the stand stay reachable.
        if (dragging && !moved) { const n = nearest(e); if (n && (n[0] !== pos.di || n[1] !== pos.ai)) move(n[0], n[1]); }
        endDrag();
      });
      field.addEventListener('pointercancel', endDrag);
      field.addEventListener('click', (e) => { const t = e.target.closest('.spot'); if (t) move(Number(t.dataset.di), Number(t.dataset.ai)); });
      field.addEventListener('keydown', (e) => {
        const k = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
        if (!k) return; e.preventDefault(); move(pos.di + k[0], pos.ai + k[1]);
      });
      const playBtn = ui.playBtn('Play through the mic (loops)', p, (ctx, t0) => build(d(), ang())(ctx, t0), { onPlay: () => { seen.add(pos.di + ':' + pos.ai); setTimeout(() => { draw(); react(); }, 0); } });
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const saveSlot = (k) => { slots[k] = { di: pos.di, ai: pos.ai }; draw(); abInfo.textContent = 'Saved ' + k + ': ' + DISTS[pos.di] + ' m at ' + Math.abs(ANGLES[pos.ai]) + '°.'; };
      const abInfo = h('p.small');
      const playSlot = (k) => {
        const s = slots[k];
        if (!s) { abInfo.textContent = 'Save a placement as ' + k + ' first.'; return; }
        const g = p.play((ctx, t0) => Object.assign(build(DISTS[s.di], ANGLES[s.ai])(ctx, t0), { ab: true }));
        if (g) { if (k === 'A') abA = true; else abB = true; }
        if (abA && abB && slots.A && slots.B && (slots.A.di !== slots.B.di || slots.A.ai !== slots.B.ai)) api.goal('ab');
        abInfo.textContent = 'Playing ' + k + ' (' + DISTS[s.di] + ' m, ' + Math.abs(ANGLES[s.ai]) + '°). Move the mic or press Play to go back to live.';
      };
      const send = () => {
        const ok = brief.ok(d(), off());
        if (ok) { api.goal('brief'); api.data.placement = { dist: d(), angle: ang() }; fb.textContent = '✓ ' + S.PEOPLE[brief.who].name + ': “Yes! That\'s it.” (' + d() + ' m, ' + Math.abs(ang()) + '°)'; }
        else {
          const why = micWhy(d(), ang());
          fb.textContent = S.PEOPLE[brief.who].name + ': “Not quite.” ' + (why.length ? 'Right now the mic is ' + why.join(', and ') + '.' : 'It\'s clean, but it isn\'t the character I asked for.') + ' Try another spot.';
        }
      };
      draw();
      api.el.appendChild(h('div.its-panel',
        h('p', 'Source: ', h('b', brief.src), '. Brief: ', S.rich(brief.text)),
        bubble,
        h('div.row', playBtn),
        h('div.its-mic-layout', field,
          h('div.its-mic-ctrls',
            h('div.row', h('button.btn.small', { type: 'button', onclick: () => move(pos.di - 1, pos.ai) }, '↑ Closer'), h('button.btn.small', { type: 'button', onclick: () => move(pos.di + 1, pos.ai) }, '↓ Farther')),
            h('div.row', h('button.btn.small', { type: 'button', onclick: () => move(pos.di, pos.ai - 1) }, '↺ Round left'), h('button.btn.small', { type: 'button', onclick: () => move(pos.di, pos.ai + 1) }, '↻ Round right')),
            readout,
            h('div.row', h('button.btn.small', { type: 'button', onclick: () => saveSlot('A') }, 'Save as A'), h('button.btn.small', { type: 'button', onclick: () => saveSlot('B') }, 'Save as B'),
              h('button.btn.small.listen', { type: 'button', onclick: () => playSlot('A') }, '▶ A'), h('button.btn.small.listen', { type: 'button', onclick: () => playSlot('B') }, '▶ B')),
            abInfo,
            h('button.btn.primary', { type: 'button', id: 'its-mic-send', onclick: send }, 'Send this placement to the artist'))),
        h('p.its-assist-only.small', 'Visual help: highlighted dots are placements that fit the brief.'),
        fb));
    },
  });

  // ===========================================================================
  // ROOM RESCUE
  // ===========================================================================
  const POS = { window: { label: 'By the glass window', refl: 0.7 }, middle: { label: 'Middle of the room', refl: 0.3 }, wall: { label: 'By the absorber wall', refl: 0.1 } };
  const SETUP = { bare: { label: 'Bare room', room: 0.6, decay: 1.7 }, treated: { label: 'Blankets up, rug down', room: 0.25, decay: 0.6 } };
  const roomScore = (st) => POS[st.pos].refl + SETUP[st.setup].room;
  const noiseDb = (st) => (st.ac ? -31 : -84);
  const roomOk = (st) => !st.ac && roomScore(st) <= 0.75;

  S.defineJob({
    id: 'room', room: 'live', artist: 'marcos', title: 'Room Rescue', variants: 2,
    request: 'My guitar sounds harsh and boomy in here, and there\'s a hum under everything.',
    goals: [
      { id: 'before', text: 'Record a test take of the room as it is' },
      { id: 'fix', text: 'Remove the hum and tame the reflections' },
      { id: 'after', text: 'Record a test take after your changes' },
      { id: 'compare', text: 'Compare a before take and an after take' },
    ],
    hints: [
      'Record a take first so you have something to compare against.',
      'Listen in the gaps between strums: that steady rumble is the **air conditioner**.',
      'Hard glass bounces sound straight back into the mic. Move Marcos away from the window, or soften the room — either can work.',
    ],
    reed: [
      'The hum is a steady 60-cycle tone plus its harmonics. Steady noise is easiest to hear in the **gaps**, so watch the noise meter between notes.',
      'A reflection that arrives a few milliseconds late adds to the direct sound and cancels some frequencies. That\'s the hard, hollow edge near the window. Soft materials absorb it.',
      'Blankets and a rug shorten how long the room rings (its **decay time**), so each strum stops cleanly.',
    ],
    learned: ['Steady **noise** shows up between notes.', 'Hard surfaces cause **reflections**; soft ones absorb them.', 'Record a **before** and **after** take so you can hear what changed.'],
    thanks: 'Clean and warm. Same guitar, different room!',
    mount(api) {
      const st = api.variant === 1 ? { ac: true, pos: 'middle', setup: 'bare' } : { ac: true, pos: 'window', setup: 'bare' };
      const takes = [];
      const p = api.player('room');
      const played = new Set();
      const build = (s) => (ctx, t0) => {
        const g = A.src(ctx, 'guitar', A.lib.guitar, t0);
        const n = A.src(ctx, 'hvac', A.lib.hvac, t0, { loop: true });
        const out = ctx.createGain();
        const direct = gainNode(ctx, 1); const refl = ctx.createDelay(0.05); refl.delayTime.value = 0.0045;
        const reflG = gainNode(ctx, POS[s.pos].refl); const roomSend = gainNode(ctx, SETUP[s.setup].room * 1.2);
        const conv = ctx.createConvolver(); conv.normalize = false; conv.buffer = A.irBuffer(ctx, SETUP[s.setup].decay, 0.01, s.setup === 'bare' ? 0.15 : 0.6);
        const noise = gainNode(ctx, s.ac ? 1 : 0);
        g.connect(direct); direct.connect(out);
        g.connect(refl); refl.connect(reflG); reflG.connect(out);
        g.connect(roomSend); roomSend.connect(conv); conv.connect(out);
        n.connect(noise); noise.connect(out);
        return { out, sources: [g, n], dur: g.buffer.duration };
      };
      const meters = h('div.its-room-meters');
      const ctrl = h('div.its-room-ctrls');
      const takeList = h('div.its-takes');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const desc = (s) => (s.ac ? 'AC on' : 'AC off') + ' · ' + POS[s.pos].label + ' · ' + SETUP[s.setup].label;
      function renderMeters() {
        const nd = noiseDb(st); const rs = roomScore(st);
        S.clear(meters).append(
          bar('Hum / noise between notes', (nd + 90) / 60, nd > -60 ? nd.toFixed(0) + ' dB — audible hum' : 'below hearing'),
          bar('Reflections and room ring', rs / 1.3, rs <= 0.75 ? 'under control' : 'harsh / boomy'),
          h('p.its-assist-only.small', 'Target: noise below −60 dB and the reflection bar under the line.'));
        api.goal('fix', roomOk(st));
      }
      function bar(label, pct, text) {
        return h('div.its-hbar', h('span', label), h('span.its-hbar-track', h('i', { style: { width: (clamp(pct, 0, 1) * 100).toFixed(0) + '%' } }), h('em', { style: { left: '58%' } })), h('small', text));
      }
      function renderCtrls() {
        S.clear(ctrl).append(
          ui.seg('Air conditioner', [{ value: true, label: 'On' }, { value: false, label: 'Off' }], st.ac, (v) => { st.ac = v; renderMeters(); }),
          ui.seg('Marcos sits', Object.entries(POS).map(([k, v]) => ({ value: k, label: v.label })), st.pos, (v) => { st.pos = v; renderMeters(); }),
          ui.seg('Room setup', Object.entries(SETUP).map(([k, v]) => ({ value: k, label: v.label })), st.setup, (v) => { st.setup = v; renderMeters(); }));
      }
      function recordTake() {
        const snap = Object.assign({}, st);
        const n = takes.length + 1;
        const isFixed = roomOk(snap);
        takes.push({ n, snap, fixed: isFixed });
        if (n === 1 || !isFixed) api.goal('before', api.met('before') || !isFixed);
        if (isFixed) api.goal('after');
        p.play(build(snap));
        renderTakes();
        fb.textContent = 'Take ' + n + ' recorded: ' + desc(snap) + '.';
      }
      function renderTakes() {
        S.clear(takeList);
        takes.forEach((t) => takeList.appendChild(h('div.its-take' + (t.fixed ? '.good' : ''), { dataset: { take: t.n } },
          h('b', 'Take ' + t.n), h('small', desc(t.snap)),
          h('small', 'Hum ' + (t.snap.ac ? noiseDb(t.snap) + ' dB' : 'gone') + ' · room ' + (roomScore(t.snap) <= 0.75 ? 'controlled' : 'harsh')),
          h('button.btn.small.listen', { type: 'button', onclick: () => { p.play(build(t.snap)); played.add(t.n); checkCompare(); } }, '▶ Play take ' + t.n))));
      }
      function checkCompare() {
        const before = takes.filter((t) => !t.fixed).some((t) => played.has(t.n));
        const after = takes.filter((t) => t.fixed).some((t) => played.has(t.n));
        if (before && after) { api.goal('compare'); fb.textContent = 'Hear it? The hum between strums is gone, and each strum stops cleanly instead of ringing and clanging off the glass.'; }
      }
      renderCtrls(); renderMeters();
      api.el.appendChild(h('div.its-panel',
        h('h2', 'Live Room setup'), ctrl, meters,
        h('div.row', h('button.btn.primary', { type: 'button', id: 'its-record-take', onclick: recordTake }, '⏺ Record a test take'), ui.playBtn('Listen live', p, (ctx, t0) => build(Object.assign({}, st))(ctx, t0))),
        h('h3', 'Test takes'), takeList, fb));
    },
  });

  // ===========================================================================
  // TAKE TWO!
  // ===========================================================================
  S.defineJob({
    id: 'taketwo', room: 'live', artist: 'juniper', title: 'Take Two!', variants: 2,
    request: 'Let\'s do two takes. Use the best bits of each — but don\'t throw anything away!',
    goals: [
      { id: 'count', text: 'Count Juniper in and capture take 1' },
      { id: 'two', text: 'Capture take 2' },
      { id: 'audition', text: 'Audition lines from both takes' },
      { id: 'comp', text: 'Build a comp from the best line of each and play it' },
      { id: 'kept', text: 'Check both original takes are still there, unchanged' },
    ],
    hints: [
      'Press **Count in and record**. You\'ll hear four clicks, then Juniper sings three lines.',
      'Play each line from each take. One take has a line that goes **sharp** (a bit too high); the other has a **cough**.',
      'For each line, pick the take where that line sounds right. If both are fine, either works.',
    ],
    reed: [
      'Building a performance from the best parts of several takes is called **comping** (from "composite").',
      'Notes that are **sharp** are slightly higher than they should be. You might hear it as a sour or tense sound against the melody.',
      'A comp is a set of choices that point at the original takes. The originals don\'t change, so you can always change your mind.',
    ],
    learned: ['A **count-in** helps the performer start in time.', 'Recording more than one **take** gives you choices.', 'A **comp** takes the best line from each take, and the **originals stay safe**.'],
    thanks: 'That sounds like my best day. And I can still hear both originals? Amazing.',
    mount(api) {
      const swap = api.variant === 1;
      const dataFor = (n) => (swap ? 3 - n : n);
      const takes = {};
      const heard = { 1: false, 2: false };
      const choice = [1, 1, 1];
      const p = api.player('takes');
      const fps = {};
      const key = (n) => 'take' + dataFor(n);
      const fnFor = (n) => A.lib.take(dataFor(n));
      const lane = h('div.its-takes');
      const compBox = h('div.its-comp');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const rec = document.getElementById('its-rec');
      const capture = (n) => {
        const ctx = A.start(); if (!ctx) return;
        const bpm = A.lib.takeBpm;
        const beat = 60 / bpm;
        if (rec) rec.classList.add('on');
        fb.textContent = 'Count-in… 1, 2, 3, 4 — recording take ' + n + '.';
        p.play((c, t0) => {
          const click = A.src(c, 'click' + bpm, A.lib.click(bpm), t0);
          const voice = A.src(c, key(n), fnFor(n), t0 + 4 * beat);
          const out = c.createGain(); click.connect(out); voice.connect(out);
          return { out, sources: [click, voice], dur: 4 * beat + voice.buffer.duration };
        }, { onEnd: () => {
          if (rec) rec.classList.remove('on');
          const data = A.data(key(n), A.ctx.sampleRate, fnFor(n));
          takes[n] = { data, sr: A.ctx.sampleRate };
          fps[n] = S.util.hashFloats(data, 5);
          fb.textContent = 'Take ' + n + ' captured.';
          api.goal(n === 1 ? 'count' : 'two');
          renderLane();
        } });
      };
      const playSpan = (n, t0, t1, li) => {
        p.play((ctx, start) => {
          const s = ctx.createBufferSource(); s.buffer = A.buffer(ctx, key(n), fnFor(n));
          s.start(start, t0, (t1 - t0) + 0.25);
          return { out: s, sources: [s], dur: (t1 - t0) + 0.3 };
        });
        heard[n] = true;
        if (heard[1] && heard[2]) api.goal('audition');
        if (li !== undefined) fb.textContent = 'Line ' + (li + 1) + ' from take ' + n + '.';
      };
      function pitchNote(n, li) {
        const notes = A.lib.takeNotes(dataFor(n)).filter((x) => x.line === li);
        const cents = Math.max(...notes.map((x) => Math.abs(x.c)));
        const cough = notes.some((x) => x.cough);
        return cough ? 'cough + flat note' : cents > 30 ? 'sharp (+' + cents + ' cents)' : 'in tune';
      }
      function renderLane() {
        S.clear(lane);
        [1, 2].forEach((n) => {
          const t = takes[n];
          lane.appendChild(h('div.its-take-lane', { dataset: { take: n } },
            h('div.row', h('b', 'Take ' + n), t ? null : h('button.btn.small.primary', { type: 'button', id: 'its-capture-' + n, disabled: n === 2 && !takes[1], onclick: () => capture(n) }, '⏺ Count in and record take ' + n)),
            t ? [
              ui.wave(t.data, t.sr, { w: 560, h: 56, label: 'Take ' + n + ' waveform', marks: [0, 1, 2].map((li) => { const [a, b] = A.lib.takeLineSpan(li); return { t0: a, t1: b, color: li % 2 ? 'rgba(42,79,214,0.12)' : 'rgba(242,162,12,0.18)' }; }) }),
              h('div.row', h('button.btn.small.listen', { type: 'button', onclick: () => playSpan(n, 0, t.data.length / t.sr, undefined) }, '▶ Whole take'),
                [0, 1, 2].map((li) => { const [a, b] = A.lib.takeLineSpan(li); return h('button.btn.small.listen', { type: 'button', dataset: { line: li, take: n }, onclick: () => playSpan(n, a, b, li) }, '▶ Line ' + (li + 1)); })),
              h('p.its-assist-only.small', 'Pitch guide: ' + [0, 1, 2].map((li) => 'line ' + (li + 1) + ' ' + pitchNote(n, li)).join(' · ')),
            ] : null));
        });
        renderComp();
      }
      function renderComp() {
        S.clear(compBox);
        if (!takes[1] || !takes[2]) { compBox.appendChild(h('p.its-muted', 'Capture both takes to build a comp.')); return; }
        compBox.append(
          h('h3', 'Comp lane'),
          h('div.its-comp-rows', [0, 1, 2].map((li) => ui.seg('Line ' + (li + 1), [{ value: 1, label: 'Take 1' }, { value: 2, label: 'Take 2' }], choice[li], (v) => { choice[li] = v; api.goal('comp', false); }))),
          h('div.row', h('button.btn.primary', { type: 'button', id: 'its-play-comp', onclick: playComp }, '▶ Play the comp'), h('button.btn.small', { type: 'button', id: 'its-check-originals', onclick: checkOriginals }, 'Check the originals')));
      }
      function good(li, n) {
        const notes = A.lib.takeNotes(dataFor(n)).filter((x) => x.line === li);
        return !notes.some((x) => x.cough || Math.abs(x.c) > 30);
      }
      function playComp() {
        p.play((ctx, t0) => {
          const out = ctx.createGain();
          const srcs = [1, 2].map((n) => {
            const s = ctx.createBufferSource(); s.buffer = A.buffer(ctx, key(n), fnFor(n));
            const g = ctx.createGain(); g.gain.setValueAtTime(0, t0);
            [0, 1, 2].forEach((li) => { const [a] = A.lib.takeLineSpan(li); g.gain.setTargetAtTime(choice[li] === n ? 1 : 0, t0 + Math.max(0, a - 0.12), 0.01); });
            s.connect(g); g.connect(out); s.start(t0);
            return s;
          });
          return { out, sources: srcs, dur: srcs[0].buffer.duration };
        });
        const ok = [0, 1, 2].every((li) => good(li, choice[li]));
        api.data.comp = choice.slice();
        if (ok) { api.goal('comp'); fb.textContent = 'Playing the comp: ' + choice.map((c, i) => 'line ' + (i + 1) + ' from take ' + c).join(', ') + '. Every line is a keeper.'; }
        else {
          const bad = [0, 1, 2].filter((li) => !good(li, choice[li])).map((li) => li + 1);
          fb.textContent = 'Playing the comp. Listen closely to line ' + bad.join(' and ') + ' — is that the better take for that line?';
        }
      }
      function checkOriginals() {
        const okAll = [1, 2].every((n) => takes[n] && S.util.hashFloats(A.data(key(n), takes[n].sr, fnFor(n)), 5) === fps[n]);
        fb.textContent = okAll ? '✓ Take 1 and take 2 are both still here, sample for sample (fingerprints ' + fps[1].slice(0, 6) + ' and ' + fps[2].slice(0, 6) + ' match).' : 'Something changed in an original take!';
        if (okAll && api.met('comp')) api.goal('kept');
      }
      renderLane();
      api.el.appendChild(h('div.its-panel', h('p', 'Tempo ' + A.lib.takeBpm + ' BPM · three lines · nothing is timed — record and listen as many times as you like.'), lane, compBox, fb));
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

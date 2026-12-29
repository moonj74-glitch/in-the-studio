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
        if (p.playing && p.graph && p.graph.set) {
          p.graph.set({ dist: d(), angle: ang() });
          if (p.graph.ab) {
            p.graph.ab = false;
            abInfo.textContent = 'Listening live.';
          }
        }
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
        if (e.button > 0) return; // right-click or pen barrel never starts a drag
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
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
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
  // ROOM RESCUE — a walkable live room. Walk to the air conditioner, the window, the
  // blanket rack, the rug and the absorber wall; seat Marcos; record test takes on the cart.
  // The hum lines, the reflection bounce and the ring of the room are drawn from the same
  // numbers that drive the sound.
  // ===========================================================================
  const SEATS = { window: { label: 'By the glass window', x: 120, refl: 0.7 }, middle: { label: 'Middle of the room', x: 420, refl: 0.3 }, wall: { label: 'By the absorber wall', x: 690, refl: 0.1 } };
  // Blankets over the glass halve its bounce; the rug stops the floor bounce in the middle.
  const reflOf = (st) => SEATS[st.pos].refl * (st.pos === 'window' && st.blankets ? 0.4 : 1) * (st.pos === 'middle' && st.rug ? 0.5 : 1);
  const ringOf = (st) => 0.6 - (st.blankets ? 0.2 : 0) - (st.rug ? 0.15 : 0);
  const treat = (st) => ((st.blankets ? 0.2 : 0) + (st.rug ? 0.15 : 0)) / 0.35;
  const roomScore = (st) => reflOf(st) + ringOf(st);
  const noiseDb = (st) => (st.ac ? -31 : -84);
  const roomOk = (st) => !st.ac && roomScore(st) <= 0.75;
  const RR_ST = ['window', 'ac', 'middle', 'blankets', 'wall', 'rec'];
  const RR_X = { window: 200, ac: 300, middle: 500, blankets: 590, wall: 770, rec: 850 }; // where the engineer stands
  const RR_HIT = { window: [20, 230], middle: [330, 545], blankets: [545, 628], wall: [628, 800], rec: [800, 900] };

  S.defineJob({
    id: 'room', room: 'live', artist: 'marcos', title: 'Room Rescue', variants: 2, scene: true,
    request: 'My guitar sounds harsh and boomy in here, and there\'s a hum under everything.',
    goals: [
      { id: 'before', text: 'Record a test take of the room as it is' },
      { id: 'fix', text: 'Remove the hum and tame the reflections' },
      { id: 'after', text: 'Record a test take after your changes' },
      { id: 'compare', text: 'Compare a before take and an after take' },
    ],
    hints: [
      'Walk to the **recorder cart** and record a take first, so you have something to compare against.',
      'Listen in the gaps between strums: that steady rumble is the **air conditioner**. Walk over and switch it off.',
      'Hard glass bounces sound straight back into the mic. Move Marcos away from the window, or hang the **blankets** — either can work.',
    ],
    reed: [
      'The hum is a steady 60-cycle tone plus its harmonics. Steady noise is easiest to hear in the **gaps**, so watch the noise meter between notes.',
      'A reflection that arrives a few milliseconds late adds to the direct sound and cancels some frequencies. That\'s the hard, hollow edge near the window. Soft materials absorb it.',
      'Blankets and a rug shorten how long the room rings (its **decay time**), so each strum stops cleanly.',
    ],
    learned: ['Steady **noise** shows up between notes.', 'Hard surfaces cause **reflections**; soft ones absorb them.', 'Record a **before** and **after** take so you can hear what changed.'],
    thanks: 'Clean and warm. Same guitar, different room!',
    mount(api) {
      const st = { ac: true, pos: api.variant === 1 ? 'middle' : 'window', blankets: false, rug: false };
      const takes = [];
      const p = api.player('room');
      const played = new Set();
      let at = 'rec';
      // ---------- sound: every part of the room is a gain you can hear change live ----------
      const build = (s, loop) => (ctx, t0) => {
        const g = A.src(ctx, 'guitar', A.lib.guitar, t0, loop ? { loop: true } : undefined);
        const n = A.src(ctx, 'hvac', A.lib.hvac, t0, { loop: true });
        const out = ctx.createGain();
        const direct = gainNode(ctx, 1); const refl = ctx.createDelay(0.05); refl.delayTime.value = 0.0045;
        const reflG = gainNode(ctx, 0); const roomSend = gainNode(ctx, 0);
        const bare = ctx.createConvolver(); bare.normalize = false; bare.buffer = A.irBuffer(ctx, 1.7, 0.01, 0.15);
        const soft = ctx.createConvolver(); soft.normalize = false; soft.buffer = A.irBuffer(ctx, 0.6, 0.01, 0.6);
        const bareG = gainNode(ctx, 0); const softG = gainNode(ctx, 0);
        const noise = gainNode(ctx, 0);
        g.connect(direct); direct.connect(out);
        g.connect(refl); refl.connect(reflG); reflG.connect(out);
        g.connect(roomSend); roomSend.connect(bare); bare.connect(bareG); bareG.connect(out); roomSend.connect(soft); soft.connect(softG); softG.connect(out);
        n.connect(noise); noise.connect(out);
        const set = (q, now) => {
          const t = treat(q); const at0 = now || ctx.currentTime;
          [[reflG, reflOf(q)], [roomSend, ringOf(q) * 1.2], [bareG, 1 - t], [softG, t], [noise, q.ac ? 1 : 0]].forEach(([node, v]) => node.gain.setTargetAtTime(v, at0, 0.04));
        };
        set(s, t0);
        return { out, sources: [g, n], dur: loop ? 600 : g.buffer.duration, set, live: Boolean(loop) };
      };
      const desc = (s) => (s.ac ? 'AC on' : 'AC off') + ' · ' + SEATS[s.pos].label + ' · ' + (s.blankets && s.rug ? 'Blankets up, rug down' : s.blankets ? 'Blankets up' : s.rug ? 'Rug down' : 'Bare room');

      // ---------- the room ----------
      const who = S.PEOPLE.marcos;
      const marcosArt = `<g transform="translate(${-50 * 0.95} ${300 - 158 * 0.95}) scale(0.95)">${ui.figure(Object.assign({}, who.look, { accessory: 'headphones' }))}</g>`
        + '<g transform="translate(0 220) rotate(-28)"><ellipse cx="0" cy="0" rx="24" ry="17" fill="#B5651D" stroke="#2B2547" stroke-width="2"/><ellipse cx="-14" cy="0" rx="15" ry="13" fill="#C97A2E" stroke="#2B2547" stroke-width="2"/><circle cx="-4" cy="0" r="5" fill="#2B2547"/><rect x="20" y="-3" width="58" height="6" rx="2" fill="#5E3B28"/><rect x="76" y="-6" width="14" height="12" rx="3" fill="#2B2547"/></g>'
        + '<g transform="translate(62 300)"><path d="M0 0 L0 -82 Q2 -96 -14 -102" stroke="#4F4C72" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-18 2 Q0 -6 18 2" stroke="#4F4C72" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="-24" y="-120" width="14" height="24" rx="7" fill="#C9CCEA" stroke="#2B2547" stroke-width="2"/></g>';
      const foam = Array.from({ length: 24 }, (_, i) => `<path d="M${636 + (i % 6) * 26} ${64 + Math.floor(i / 6) * 40} l13 -16 l13 16 z" fill="#3E5C73" stroke="#22344A" stroke-width="1.5"/>`).join('');
      const stage = svg(`<svg class="its-w-stage its-rr" viewBox="0 0 900 330" role="application" tabindex="0" aria-label="The live room. Left and right arrows walk between the window, the air conditioner, the middle of the room, the blanket rack, the absorber wall and the recorder cart; Enter uses what is there.">
        <defs><linearGradient id="rr-wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A4A90"/><stop offset="1" stop-color="#3A2F66"/></linearGradient>
        <linearGradient id="rr-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#BFE8FF"/><stop offset="1" stop-color="#6FA8D8"/></linearGradient></defs>
        <rect width="900" height="330" fill="url(#rr-wall)"/><rect y="300" width="900" height="30" fill="#8A5A3E"/>
        <text x="450" y="26" text-anchor="middle" class="its-w-sign">LIVE ROOM</text>
        <g class="rr-window"><rect x="16" y="54" width="86" height="170" rx="4" fill="url(#rr-glass)" stroke="#1B1838" stroke-width="4"/><path d="M30 70 L60 70 L36 110 Z M70 150 L92 150 L76 180 Z" fill="#fff" opacity="0.55"/><text x="59" y="242" text-anchor="middle" class="rr-tag">GLASS</text></g>
        <g class="rr-ac"><rect x="250" y="44" width="104" height="44" rx="8" fill="#DADCEB" stroke="#1B1838" stroke-width="3"/><path d="M262 76 H342 M262 82 H342" stroke="#8A8CA8" stroke-width="2"/><circle class="rr-led" cx="340" cy="56" r="5"/><text x="300" y="62" text-anchor="middle" font-size="10" fill="#1B1838" font-family="monospace">A/C</text></g>
        <path class="rr-hum" d="M300 92 q12 10 0 20 q-12 10 0 20 q12 10 0 20"/>
        <g class="rr-foam"><rect x="628" y="40" width="164" height="168" rx="6" fill="#2B3F55" stroke="#1B1838" stroke-width="3"/>${foam}<text x="710" y="226" text-anchor="middle" class="rr-tag">ABSORBER WALL</text></g>
        <g class="rr-rack"><path d="M566 300 V150 M614 300 V150 M560 150 H620" stroke="#4F4C72" stroke-width="5" stroke-linecap="round"/><g class="rr-pile"><rect x="568" y="244" width="44" height="14" rx="4" fill="#3B6EA5" stroke="#1B1838" stroke-width="2"/><rect x="566" y="258" width="48" height="14" rx="4" fill="#7A4E9C" stroke="#1B1838" stroke-width="2"/><rect x="568" y="272" width="44" height="14" rx="4" fill="#3B6EA5" stroke="#1B1838" stroke-width="2"/></g><text x="590" y="140" text-anchor="middle" class="rr-tag">BLANKETS</text></g>
        <g class="rr-hung"><path d="M10 48 H108 V236 Q84 226 59 236 Q34 226 10 236 Z" fill="#3B6EA5" stroke="#1B1838" stroke-width="3"/><path d="M24 60 V226 M44 60 V226 M64 60 V226 M84 60 V226" stroke="#2E5A8A" stroke-width="3"/><path d="M150 40 H236 V170 Q193 160 150 170 Z" fill="#7A4E9C" stroke="#1B1838" stroke-width="3"/><path d="M420 40 H520 V170 Q470 160 420 170 Z" fill="#3B6EA5" stroke="#1B1838" stroke-width="3"/></g>
        <g class="rr-rug"><rect x="330" y="296" width="200" height="12" rx="6" fill="#D4563F" stroke="#1B1838" stroke-width="2.5"/><path d="M350 302 H510" stroke="#FFD166" stroke-width="2" stroke-dasharray="8 6"/></g>
        <g class="rr-rugroll"><rect x="482" y="280" width="54" height="20" rx="10" fill="#D4563F" stroke="#1B1838" stroke-width="2.5"/><circle cx="530" cy="290" r="7" fill="#B03E2B" stroke="#1B1838" stroke-width="2"/></g>
        <g class="rr-cart"><rect x="812" y="200" width="76" height="52" rx="8" fill="#2E2650" stroke="#8E8BC4" stroke-width="3"/><circle cx="834" cy="222" r="11" fill="#121129" stroke="#B4B0DA" stroke-width="2.5"/><circle cx="866" cy="222" r="11" fill="#121129" stroke="#B4B0DA" stroke-width="2.5"/><circle class="rr-recled" cx="878" cy="208" r="4"/><path d="M818 252 V292 M882 252 V292" stroke="#4F4C72" stroke-width="4"/><circle cx="818" cy="296" r="5" fill="#1B1838"/><circle cx="882" cy="296" r="5" fill="#1B1838"/><text x="850" y="190" text-anchor="middle" class="rr-tag">RECORDER</text></g>
        <g class="rr-rings"></g><path class="rr-bounce"/>
        <g class="rr-marcos">${marcosArt}</g>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
        <g class="its-w-eng">${'<g transform="scale(0.72)">' + ui.figure(S.host.character().look, S.host.wardrobe.wornStudio()) + '</g>'}</g>
        ${Object.entries(RR_HIT).map(([k, [x0, x1]]) => `<rect class="its-w-hit" data-station="${k}" x="${x0}" y="34" width="${x1 - x0}" height="276" fill="transparent"/>`).join('')}
        <rect class="its-w-hit" data-station="ac" x="240" y="34" width="124" height="104" fill="transparent"/>
      </svg>`);
      const eng = stage.querySelector('.its-w-eng');
      const marcos = stage.querySelector('.rr-marcos');
      const rings = stage.querySelector('.rr-rings');
      const bounce = stage.querySelector('.rr-bounce');
      const pointer = stage.querySelector('.its-w-point');
      const hideHint = ui.deadline(() => pointer.setAttribute('opacity', '0'), 3500);
      function drawRoom() {
        const sx = SEATS[st.pos].x;
        marcos.style.transform = `translateX(${sx}px)`;
        stage.classList.toggle('ac-on', st.ac);
        stage.classList.toggle('blankets', st.blankets);
        stage.classList.toggle('rug', st.rug);
        stage.classList.toggle('fixed', roomOk(st));
        // The ring of the room: more, stronger circles while the room is bare.
        const ring = ringOf(st); const nR = Math.round(ring * 8);
        rings.innerHTML = Array.from({ length: nR }, (_, i) => `<circle cx="${sx}" cy="220" r="${30 + i * 22}" style="opacity:${(0.75 - i * 0.13).toFixed(2)};animation-duration:${(0.6 + ring * 2).toFixed(2)}s"/>`).join('');
        // The first reflection: guitar → the nearest hard surface → mic. Brighter = louder.
        const mx = sx + 48; const my = 186;
        const d = st.pos === 'window' ? `M${sx} 220 L102 150 L${mx} ${my}` : st.pos === 'middle' ? `M${sx} 222 L${sx + 26} 298 L${mx} ${my}` : `M${sx} 220 L${sx} 120 L${mx} ${my}`;
        bounce.setAttribute('d', d);
        bounce.style.opacity = (0.12 + reflOf(st) * 1.2).toFixed(2);
        bounce.style.strokeWidth = (2 + reflOf(st) * 8).toFixed(1);
      }

      // ---------- Marcos talks ----------
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', 'Marcos: '), h('span', '“Listen to this room… it\'s fighting me. Can you walk around and fix it?”'));
      const say = (t) => { bubble.lastChild.textContent = '“' + t + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };

      // ---------- meters, takes, feedback ----------
      const meters = h('div.its-room-meters');
      const takeList = h('div.its-takes');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      function bar(label, pct, text) {
        return h('div.its-hbar', h('span', label), h('span.its-hbar-track', h('i', { style: { width: (clamp(pct, 0, 1) * 100).toFixed(0) + '%' } }), h('em', { style: { left: '58%' } })), h('small', text));
      }
      function changed(line) {
        const nd = noiseDb(st); const rs = roomScore(st);
        S.clear(meters).append(
          bar('Hum / noise between notes', (nd + 90) / 60, nd > -60 ? nd.toFixed(0) + ' dB — audible hum' : '-60 dB or lower'),
          bar('Reflections and room ring', rs / 1.3, rs <= 0.75 ? 'under control' : 'harsh / boomy'),
          h('p.its-assist-only.small', 'Target: noise below −60 dB and the reflection bar under the line.'));
        api.goal('fix', roomOk(st));
        if (p.graph && p.graph.live) p.graph.set(st); // recorded takes keep the room they were recorded in
        drawRoom();
        if (line) say(line);
        if (at !== 'rec') showPanel(at);
      }
      const clearRecording = ui.deadline(() => stage.classList.remove('recording'), 2500);
      function recordTake() {
        const snap = Object.assign({}, st);
        const n = takes.length + 1;
        const isFixed = roomOk(snap);
        takes.push({ n, snap, fixed: isFixed });
        // Take 1 is always the baseline, even if the room was already fixed before it; an "after" take is a
        // fixed take recorded later. (Before, fixing the room first left the before goal with no way forward.)
        if (n === 1 || !isFixed) api.goal('before');
        if (isFixed && n > 1) api.goal('after');
        p.play(build(snap));
        stage.classList.add('recording'); clearRecording();
        renderTakes();
        fb.textContent = 'Take ' + n + ' recorded: ' + desc(snap) + '.';
        say(isFixed && n === 1 ? 'That one felt clean — you fixed the room before making a baseline. That take is your reference now. Record one more and play them side by side.'
          : isFixed ? 'That one felt clean. Play it next to the first take!' : n === 1 ? 'OK, that\'s how it sounds now. Hear the rumble and the clang?' : 'Still a bit rough in here. Keep going.');
      }
      function renderTakes() {
        S.clear(takeList);
        if (!takes.length) takeList.appendChild(h('p.its-muted.small', 'No test takes yet. Record one at the recorder cart.'));
        takes.forEach((t) => takeList.appendChild(h('div.its-take' + (t.fixed ? '.good' : ''), { dataset: { take: t.n } },
          h('b', 'Take ' + t.n), h('small', desc(t.snap)),
          h('small', 'Hum ' + (t.snap.ac ? noiseDb(t.snap) + ' dB' : 'gone') + ' · room ' + (roomScore(t.snap) <= 0.75 ? 'controlled' : 'harsh')),
          h('button.btn.small.listen', { type: 'button', onclick: () => { p.play(build(t.snap)); played.add(t.n); checkCompare(); } }, '▶ Play take ' + t.n))));
      }
      function checkCompare() {
        const roughBefore = takes.filter((t) => !t.fixed).some((t) => played.has(t.n));
        const before = roughBefore || played.has(1); // take 1 is the baseline, rough or not
        const after = takes.filter((t) => t.fixed && t.n > 1).some((t) => played.has(t.n));
        if (before && after) {
          api.goal('compare');
          fb.textContent = roughBefore ? 'Hear it? The hum between strums is gone, and each strum stops cleanly instead of ringing and clanging off the glass.'
            : 'Both takes sound clean, because the room was already fixed before take 1. Next time, record the room as it is first, so you can hear what your changes did.';
        }
      }

      // ---------- stations ----------
      const panel = h('div.its-w-panel', { 'aria-live': 'polite' });
      const stBtns = {};
      const sit = (k) => {
        if (st.pos === k) return;
        st.pos = k;
        changed(k === 'window' ? 'Right by the glass… it throws my guitar straight back at me. Hard and clangy.'
          : k === 'wall' ? 'These foam panels soak up a lot of the reflections. Much softer back here.'
            : st.rug ? 'Middle of the room, rug under my feet. Not bad!' : 'Middle of the room. The floor still bounces a bit of boom up at me.');
      };
      const useAt = (k) => {
        if (k === 'ac') { st.ac = !st.ac; changed(st.ac ? 'Ugh, the rumble\'s back.' : 'Ahh! The rumble\'s gone. I didn\'t even notice it until it stopped.'); }
        else if (k === 'blankets') { st.blankets = !st.blankets; changed(st.blankets ? 'Whoa, the room stopped ringing so long after each strum.' : 'And it\'s all bright and ringy again.'); }
        else if (k === 'rec') recordTake();
        else sit(k);
      };
      const act = (id, label, k) => h('button.btn.primary', { type: 'button', id, onclick: () => useAt(k) }, label);
      function showPanel(k) {
        S.clear(panel);
        if (k === 'window') panel.append(h('h3', '🪟 The glass window'), h('p.small', 'Glass is hard and flat, so sound bounces straight off it. Sit next to it and the bounce arrives at the mic a few milliseconds after the guitar — a hard, hollow edge.'), st.pos === 'window' ? h('p.small', h('b', 'Marcos is sitting here.')) : act('its-act-sit', '🪑 Ask Marcos to sit here', 'window'));
        else if (k === 'ac') panel.append(h('h3', '❄️ The air conditioner'), h('p.small', 'It keeps the room cool, but its motor hums a steady low note. Steady noise hides under the music and shows up in the gaps between strums.'), act('its-act-ac', st.ac ? '⏻ Switch the AC off' : '⏻ Switch the AC back on', 'ac'));
        else if (k === 'middle') panel.append(h('h3', '🟫 Middle of the room'), h('p.small', 'Away from the walls, but the bare wooden floor still bounces sound up. A rug soaks up that floor bounce and shortens the ring.'),
          h('div.row', st.pos === 'middle' ? h('b.small', 'Marcos is sitting here.') : act('its-act-sit', '🪑 Ask Marcos to sit here', 'middle'),
            h('button.btn', { type: 'button', id: 'its-act-rug', onclick: () => { st.rug = !st.rug; changed(st.rug ? 'The rug takes the edge off — my strums stop sooner.' : 'Back to the bare floor.'); } }, st.rug ? '🧺 Roll up the rug' : '🧺 Roll out the rug')));
        else if (k === 'blankets') panel.append(h('h3', '🛏️ Moving blankets'), h('p.small', 'Thick soft blankets soak up sound instead of bouncing it back. Hung over the glass and the bare walls, they cut the bounce and make the room ring for a shorter time.'), act('its-act-blankets', st.blankets ? '⬇ Take the blankets down' : '⬆ Hang the blankets', 'blankets'));
        else if (k === 'wall') panel.append(h('h3', '🟦 The absorber wall'), h('p.small', 'Foam wedges trap sound in their gaps. Very little bounces back, so a player sitting here hears mostly their own instrument.'), st.pos === 'wall' ? h('p.small', h('b', 'Marcos is sitting here.')) : act('its-act-sit', '🪑 Ask Marcos to sit here', 'wall'));
        else panel.append(h('h3', '⏺ The recorder cart'), h('p.small', 'Record a short test take of the room as it is now. Keep the before take: it\'s the only way to prove what you changed.'), act('its-record-take', '⏺ Record a test take', 'rec'));
      }
      function goTo(k) {
        at = k;
        eng.style.transform = `translate(${RR_X[k] - 36}px, ${302 - 113}px)`;
        eng.classList.remove('walk'); void eng.getBoundingClientRect(); eng.classList.add('walk');
        Object.entries(stBtns).forEach(([id, b]) => b.setAttribute('aria-pressed', String(id === k)));
        showPanel(k);
      }
      const LABEL = { window: '🪟 Window', ac: '❄️ Air con', middle: '🟫 Middle', blankets: '🛏️ Blankets', wall: '🟦 Absorber', rec: '⏺ Recorder' };
      const stationBar = h('nav.its-w-stations.six', { 'aria-label': 'Places in the live room' },
        RR_ST.map((k) => (stBtns[k] = h('button.btn', { type: 'button', id: 'its-st-' + k, dataset: { station: k }, onclick: () => goTo(k) }, LABEL[k]))));
      stage.querySelectorAll('.its-w-hit').forEach((r) => r.addEventListener('click', () => goTo(r.dataset.station)));
      stage.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
        const i = RR_ST.indexOf(at);
        if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); goTo(RR_ST[i - 1]); }
        else if (e.key === 'ArrowRight' && i < RR_ST.length - 1) { e.preventDefault(); goTo(RR_ST[i + 1]); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); useAt(at); }
      });

      // ---------- Benny points at the next useful thing ----------
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const tip = () => {
        if (!takes.length) return { station: 'rec', text: 'Before you touch anything, record a test take at the recorder cart. You\'ll want it for comparing later.' };
        if (st.ac) return { station: 'ac', text: 'Hear that low rumble between strums? Something on the wall is humming.' };
        if (!roomOk(st)) return st.pos === 'window' ? { station: 'blankets', text: 'That glass is bouncing the guitar back. Cover it with blankets, or move Marcos somewhere softer.' } : { station: 'wall', text: 'The room still rings. Soften it, or move Marcos to the absorber wall.' };
        if (!api.met('after')) return { station: 'rec', text: 'Sounds better from here. Prove it: record an after take.' };
        return { station: null, text: 'Now play a before take and an after take, one after the other.' };
      };
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        Object.values(stBtns).forEach((b) => b.classList.remove('its-pulse'));
        if (t.station) {
          stBtns[t.station].classList.add('its-pulse');
          pointer.setAttribute('transform', `translate(${{ window: 59, ac: 302, middle: 430, blankets: 590, wall: 710, rec: 850 }[t.station]} ${t.station === 'ac' ? 140 : 150})`);
          pointer.setAttribute('opacity', '1');
          hideHint();
        }
      } }, '💬 Benny, what should I look at?');
      ui.live(() => stage.classList.toggle('rolling', p.playing));

      const listenBtn = ui.playBtn('Listen live (loops)', p, (ctx, t0) => build(Object.assign({}, st), true)(ctx, t0));
      renderTakes(); changed();
      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', stage),
        h('div.row.its-w-controls', listenBtn, benny),
        stationBar, bennyBox, panel, meters,
        h('h3', 'Test takes'), takeList, fb));
      goTo('rec');
    },
  });

  // ===========================================================================
  // TAKE TWO!
  // ===========================================================================
  S.defineJob({
    id: 'taketwo', room: 'live', artist: 'juniper', title: 'Take Two!', variants: 2, scene: true,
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
      'Tap each line on the screen to hear it. One take has a line that goes **sharp** (a bit too high); the other has a **cough**, and the note under the cough sags **flat** (a bit too low).',
      'For each line, pick the take where that line sounds right: tap its slot in the comp lane to switch. If both are fine, either works.',
    ],
    reed: [
      'Building a performance from the best parts of several takes is called **comping** (from "composite").',
      'Notes that are **sharp** are slightly higher than they should be; **flat** notes are slightly lower. You might hear either as a sour or tense sound against the melody.',
      'A comp is a set of choices that point at the original takes. The originals don\'t change, so you can always change your mind.',
    ],
    learned: ['A **count-in** helps the performer start in time.', 'Recording more than one **take** gives you choices.', 'A **comp** takes the best line from each take, and the **originals stay safe**.'],
    thanks: 'That sounds like my best day. And I can still hear both originals? Amazing.',
    mount(api) {
      const swap = api.variant === 1;
      const dataFor = (n) => (swap ? 3 - n : n);
      const takes = {};
      const heard = { 1: false, 2: false };
      const heardLine = { 1: [false, false, false], 2: [false, false, false] };
      const choice = [1, 1, 1];
      const p = api.player('takes');
      const fps = {};
      const key = (n) => 'take' + dataFor(n);
      const fnFor = (n) => A.lib.take(dataFor(n));
      const lane = h('div.its-takes');
      const compBox = h('div.its-comp');
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const rec = document.getElementById('its-rec');
      const beat = 60 / A.lib.takeBpm;
      const who = S.PEOPLE.juniper;

      // ---------- the picture: Juniper in the booth, and the session on the big screen ----------
      const T = A.lib.takeLineSpan(2)[1] + 0.5; // seconds shown across a lane
      const WX0 = 372; const WW = 496;
      const xOf = (t) => WX0 + clamp(t / T, 0, 1) * WW;
      const LY = { 1: 98, 2: 172, comp: 264 };
      const SPAN = [0, 1, 2].map((li) => A.lib.takeLineSpan(li));
      const laneSvg = (n) => `<text x="296" y="${LY[n] - 4}" class="tt-lab t${n}">TAKE ${n}</text>
        <g class="tt-lock" data-t="${n}" transform="translate(316 ${LY[n] + 14})"><rect x="-8" y="-2" width="16" height="12" rx="2"/><path d="M-5 -2 V-6 A5 5 0 0 1 5 -6 V-2" fill="none"/></g>
        <rect x="${WX0}" y="${LY[n] - 26}" width="${WW}" height="52" rx="4" fill="#1B1838"/>
        <path class="tt-wave t${n}" data-t="${n}"/>
        <text class="tt-empty" data-t="${n}" x="${WX0 + WW / 2}" y="${LY[n] + 5}" text-anchor="middle">empty: record take ${n}</text>
        ${SPAN.map(([a, b], li) => `<rect class="tt-seg" data-t="${n}" data-l="${li}" x="${xOf(a).toFixed(1)}" y="${LY[n] - 26}" width="${(xOf(b) - xOf(a)).toFixed(1)}" height="52" rx="4"/><text class="tt-segtxt" x="${(xOf(a) + 5).toFixed(1)}" y="${LY[n] - 13}">Line ${li + 1}</text><text class="tt-badge" data-t="${n}" data-l="${li}" x="${((xOf(a) + xOf(b)) / 2).toFixed(1)}" y="${LY[n] + 21}" text-anchor="middle"></text>`).join('')}`;
      const stage = S.svg(`<svg class="its-w-stage its-tt" viewBox="0 0 900 340" role="img" aria-label="Juniper in the booth and the session screen: take 1, take 2 and your comp, line by line. Tap a line to hear it; tap a comp slot to switch takes.">
        <rect width="900" height="340" fill="#2E2A55"/><rect y="320" width="900" height="20" fill="#4A3B5E"/>
        <rect x="14" y="40" width="252" height="280" rx="8" fill="#244A5A" stroke="#1B1838" stroke-width="4"/><path d="M30 56 L62 56 L36 96 Z" fill="#fff" opacity="0.18"/>
        <text x="140" y="34" text-anchor="middle" class="its-w-sign">THE BOOTH</text>
        ${[0, 1, 2, 3].map((i) => `<circle class="tt-count" data-i="${i}" cx="${48 + i * 34}" cy="70" r="12"/><text x="${48 + i * 34}" y="75" text-anchor="middle" class="tt-cnum">${i + 1}</text>`).join('')}
        <circle class="tt-rec" cx="228" cy="70" r="12"/><text x="228" y="96" text-anchor="middle" class="tt-small">REC</text>
        <g class="tt-singer" transform="translate(70 128) scale(1.15)">${ui.figure(Object.assign({}, who.look, { accessory: 'headphones' }))}</g>
        <circle class="tt-micglow" cx="196" cy="186" r="20"/>
        <path d="M206 318 V196" stroke="#4F4C72" stroke-width="5"/><rect x="186" y="174" width="18" height="28" rx="9" fill="#B4B0DA" stroke="#121129" stroke-width="3"/>
        <rect x="282" y="26" width="604" height="300" rx="8" fill="#121129" stroke="#8E8BC4" stroke-width="3"/>
        <text x="584" y="50" text-anchor="middle" class="tt-tag">SESSION · ${A.lib.takeBpm} BPM · THREE LINES</text>
        ${laneSvg(1)}${laneSvg(2)}
        <text x="296" y="${LY.comp - 4}" class="tt-lab comp">COMP</text>
        <rect x="${WX0}" y="${LY.comp - 26}" width="${WW}" height="52" rx="4" fill="#1B1838"/>
        <text class="tt-compempty" x="${WX0 + WW / 2}" y="${LY.comp + 5}" text-anchor="middle">record both takes to build a comp</text>
        ${SPAN.map(([a, b], li) => `<path class="tt-link" data-l="${li}"/><rect class="tt-slot" data-l="${li}" x="${xOf(a).toFixed(1)}" y="${LY.comp - 26}" width="${(xOf(b) - xOf(a)).toFixed(1)}" height="52" rx="4"/><text class="tt-slottxt" data-l="${li}" x="${((xOf(a) + xOf(b)) / 2).toFixed(1)}" y="${LY.comp + 6}" text-anchor="middle"></text>`).join('')}
        <line class="tt-head" x1="0" x2="0" y1="64" y2="296"/>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      </svg>`);
      const pointer = stage.querySelector('.its-w-point');
      const hideHint = ui.deadline(() => pointer.setAttribute('opacity', '0'), 3500);
      const head = stage.querySelector('.tt-head');
      const peaks = {};
      const wavePath = (n, upTo) => {
        const pk = peaks[n]; if (!pk) return '';
        const max = Math.max(0.05, ...pk); const D = takes[n] ? takes[n].data.length / takes[n].sr : T;
        return pk.map((v, i) => { const t = i / pk.length * D; if (t > upTo || t > T) return ''; const x = xOf(t).toFixed(1); const hh = Math.max(1, v / max * 22).toFixed(1); return `M${x} ${LY[n] - hh}V${LY[n] + +hh}`; }).join('');
      };
      function draw() {
        [1, 2].forEach((n) => {
          stage.querySelector(`.tt-empty[data-t="${n}"]`).style.display = takes[n] || peaks[n] ? 'none' : '';
          if (takes[n]) stage.querySelector(`.tt-wave[data-t="${n}"]`).setAttribute('d', wavePath(n, Infinity));
          [0, 1, 2].forEach((li) => {
            const seg = stage.querySelector(`.tt-seg[data-t="${n}"][data-l="${li}"]`);
            seg.classList.toggle('ready', Boolean(takes[n])); seg.classList.toggle('heard', heardLine[n][li]);
            seg.classList.toggle('chosen', Boolean(takes[1] && takes[2]) && choice[li] === n);
            const bd = stage.querySelector(`.tt-badge[data-t="${n}"][data-l="${li}"]`);
            bd.textContent = heardLine[n][li] ? problem(n, li) : '';
            bd.classList.toggle('good', bd.textContent.includes('good'));
          });
        });
        const both = Boolean(takes[1] && takes[2]);
        stage.querySelector('.tt-compempty').style.display = both ? 'none' : '';
        [0, 1, 2].forEach((li) => {
          const n = choice[li]; const [a, b] = SPAN[li]; const x = ((xOf(a) + xOf(b)) / 2).toFixed(1);
          const slot = stage.querySelector(`.tt-slot[data-l="${li}"]`);
          slot.setAttribute('class', 'tt-slot' + (both ? ' t' + n : '')); slot.style.display = both ? '' : 'none';
          stage.querySelector(`.tt-slottxt[data-l="${li}"]`).textContent = both ? 'Take ' + n : '';
          const link = stage.querySelector(`.tt-link[data-l="${li}"]`);
          link.setAttribute('class', 'tt-link t' + n); link.setAttribute('d', both ? `M${x} ${LY[n] + 26} V${LY.comp - 26}` : '');
        });
      }
      // What a line has wrong with it (shown only after you have listened to it).
      function problem(n, li) {
        const notes = A.lib.takeNotes(dataFor(n)).filter((x) => x.line === li);
        if (notes.some((x) => x.cough)) return 'cough';
        if (notes.some((x) => Math.abs(x.c) > 30)) return 'sharp';
        return '✓ good';
      }
      let ph = null; // what is playing: { lane: 1|2|'comp', off: seconds into the take at ctx time 'at', capture?: n }
      ui.live(() => {
        const now = A.ctx ? A.ctx.currentTime : 0;
        const live = p.playing && ph;
        const t = live ? ph.off + (now - ph.at) : -1;
        stage.querySelectorAll('.tt-count').forEach((c, i) => c.classList.toggle('on', Boolean(live && ph.capture && t < 0 && t >= (i - 4) * beat)));
        const singing = Boolean(live && ph.capture && t >= 0);
        stage.classList.toggle('singing', singing); stage.classList.toggle('recording', Boolean(live && ph.capture));
        if (singing && peaks[ph.capture]) stage.querySelector(`.tt-wave[data-t="${ph.capture}"]`).setAttribute('d', wavePath(ph.capture, t));
        if (live && t >= 0 && t <= T) {
          const y = ph.lane === 'comp' ? [LY[1] - 30, LY.comp + 30] : [LY[ph.lane] - 30, LY[ph.lane] + 30];
          head.setAttribute('x1', xOf(t).toFixed(1)); head.setAttribute('x2', xOf(t).toFixed(1)); head.setAttribute('y1', y[0]); head.setAttribute('y2', y[1]);
          head.style.opacity = '1';
        } else head.style.opacity = '0';
      });

      // ---------- Juniper talks back ----------
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', 'Juniper (talkback): '), h('span', '“Let\'s do two takes. Use the best bits of each, but don\'t throw anything away!”'));
      const say = (s) => { bubble.lastChild.textContent = '“' + s + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };

      const recording = () => Boolean(p.playing && ph && ph.capture);
      const busy = () => { if (recording()) fb.textContent = 'Recording… wait for Juniper to finish the take.'; return recording(); };
      const capture = (n) => {
        if (busy()) return;
        const ctx = A.start(); if (!ctx) return;
        if (rec) rec.classList.add('on');
        fb.textContent = 'Count-in… 1, 2, 3, 4 — recording take ' + n + '.';
        say('One, two, three, four…');
        const data = A.data(key(n), ctx.sampleRate, fnFor(n));
        peaks[n] = A.peaks(data, 160);
        stage.querySelector(`.tt-wave[data-t="${n}"]`).setAttribute('d', '');
        draw();
        p.play((c, t0) => {
          const click = A.src(c, 'click' + A.lib.takeBpm, A.lib.click(A.lib.takeBpm), t0);
          const voice = A.src(c, key(n), fnFor(n), t0 + 4 * beat);
          const out = c.createGain(); click.connect(out); voice.connect(out);
          ph = { lane: n, off: 0, at: t0 + 4 * beat, capture: n };
          return { out, sources: [click, voice], dur: 4 * beat + voice.buffer.duration };
        }, { onEnd: () => {
          if (rec) rec.classList.remove('on');
          const d = A.data(key(n), A.ctx.sampleRate, fnFor(n));
          takes[n] = { data: d, sr: A.ctx.sampleRate };
          fps[n] = S.util.hashFloats(d, 5);
          fb.textContent = 'Take ' + n + ' captured.';
          say(n === 1 ? 'How was that? Let\'s do one more, just in case.' : 'That\'s two! Have a listen and pick the best bits.');
          api.goal(n === 1 ? 'count' : 'two');
          renderLane();
        } });
      };
      const playSpan = (n, t0, t1, li) => {
        if (!takes[n] || busy()) return;
        p.play((ctx, start) => {
          const s = ctx.createBufferSource(); s.buffer = A.buffer(ctx, key(n), fnFor(n));
          s.start(start, t0, (t1 - t0) + 0.25);
          ph = { lane: n, off: t0, at: start };
          return { out: s, sources: [s], dur: (t1 - t0) + 0.3 };
        });
        heard[n] = true;
        if (heard[1] && heard[2]) api.goal('audition');
        if (li !== undefined) {
          heardLine[n][li] = true;
          fb.textContent = 'Line ' + (li + 1) + ' from take ' + n + '.';
          const pr = problem(n, li);
          say(pr === 'cough' ? 'Ugh, sorry, I coughed in line ' + (li + 1) + ', and that note went flat!' : pr === 'sharp' ? 'Ooh, I went a bit sharp on line ' + (li + 1) + ' there.' : 'Line ' + (li + 1) + ' of take ' + n + ' felt good.');
        } else say('That\'s the whole of take ' + n + '.');
        draw();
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
              h('div.row', h('button.btn.small.listen', { type: 'button', onclick: () => playSpan(n, 0, t.data.length / t.sr, undefined) }, '▶ Whole take'),
                [0, 1, 2].map((li) => { const [a, b] = SPAN[li]; return h('button.btn.small.listen', { type: 'button', dataset: { line: li, take: n }, onclick: () => playSpan(n, a, b, li) }, '▶ Line ' + (li + 1)); })),
              h('p.its-assist-only.small', 'Pitch guide: ' + [0, 1, 2].map((li) => 'line ' + (li + 1) + ' ' + pitchNote(n, li)).join(' · ')),
            ] : null));
        });
        renderComp();
        draw();
      }
      const segs = [];
      const setChoice = (li, v) => { choice[li] = v; if (segs[li]) segs[li].set(v); api.goal('comp', false); draw(); if (p.playing && ph && ph.lane === 'comp') playComp(); };
      function renderComp() {
        S.clear(compBox);
        if (!takes[1] || !takes[2]) { compBox.appendChild(h('p.its-muted', 'Capture both takes to build a comp.')); return; }
        compBox.append(
          h('h3', 'Comp lane'),
          h('div.its-comp-rows', [0, 1, 2].map((li) => (segs[li] = ui.seg('Line ' + (li + 1), [{ value: 1, label: 'Take 1' }, { value: 2, label: 'Take 2' }], choice[li], (v) => setChoice(li, v))))),
          h('div.row', h('button.btn.primary', { type: 'button', id: 'its-play-comp', onclick: playComp }, '▶ Play the comp'), h('button.btn.small', { type: 'button', id: 'its-check-originals', onclick: checkOriginals }, 'Check the originals')));
      }
      function good(li, n) {
        const notes = A.lib.takeNotes(dataFor(n)).filter((x) => x.line === li);
        return !notes.some((x) => x.cough || Math.abs(x.c) > 30);
      }
      function playComp() {
        if (busy()) return;
        p.play((ctx, t0) => {
          const out = ctx.createGain();
          const srcs = [1, 2].map((n) => {
            const s = ctx.createBufferSource(); s.buffer = A.buffer(ctx, key(n), fnFor(n));
            const g = ctx.createGain(); g.gain.setValueAtTime(0, t0);
            [0, 1, 2].forEach((li) => { const [a] = A.lib.takeLineSpan(li); g.gain.setTargetAtTime(choice[li] === n ? 1 : 0, t0 + Math.max(0, a - 0.12), 0.01); });
            s.connect(g); g.connect(out); s.start(t0);
            return s;
          });
          ph = { lane: 'comp', off: 0, at: t0 };
          return { out, sources: srcs, dur: Math.max(srcs[0].buffer.duration, srcs[1].buffer.duration) };
        });
        const ok = [0, 1, 2].every((li) => good(li, choice[li]));
        api.data.comp = choice.slice();
        if (ok) { api.goal('comp'); fb.textContent = 'Playing the comp: ' + choice.map((c, i) => 'line ' + (i + 1) + ' from take ' + c).join(', ') + '. Every line is a keeper.'; say('Every line is a keeper. That\'s the one!'); }
        else {
          const bad = [0, 1, 2].filter((li) => !good(li, choice[li])).map((li) => li + 1);
          fb.textContent = 'Playing the comp. Listen closely to line ' + bad.join(' and ') + ' — is that the better take for that line?';
          say('Hmm, line ' + bad.join(' and ') + ' doesn\'t sound like my best.');
        }
      }
      function checkOriginals() {
        const okAll = [1, 2].every((n) => takes[n] && S.util.hashFloats(A.data(key(n), takes[n].sr, fnFor(n)), 5) === fps[n]);
        fb.textContent = okAll ? '✓ Take 1 and take 2 are both still here, unchanged (fingerprints ' + fps[1].slice(0, 6) + ' and ' + fps[2].slice(0, 6) + ' match).' : 'Something changed in an original take!';
        stage.classList.toggle('kept', okAll);
        if (okAll) say('Both takes are still there? Good, I might want them later.');
        if (okAll && api.met('comp')) api.goal('kept');
      }

      // ---------- the picture is playable too ----------
      stage.addEventListener('click', (e) => {
        const seg = e.target.closest('.tt-seg'); const slot = e.target.closest('.tt-slot');
        if (seg) { const n = Number(seg.dataset.t); const li = Number(seg.dataset.l); playSpan(n, SPAN[li][0], SPAN[li][1], li); }
        else if (slot && takes[1] && takes[2]) { const li = Number(slot.dataset.l); setChoice(li, choice[li] === 1 ? 2 : 1); }
      });

      // ---------- Benny points at the next useful thing ----------
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      const segAt = (n, li) => [(xOf(SPAN[li][0]) + xOf(SPAN[li][1])) / 2, LY[n]];
      const tip = () => {
        if (!takes[1]) return { btn: '#its-capture-1', text: 'Count Juniper in and record take 1. Watch the four lights in the booth.' };
        if (!takes[2]) return { btn: '#its-capture-2', text: 'Great. Now a second take, so you have choices.' };
        if (!(heard[1] && heard[2])) { const n = heard[1] ? 2 : 1; return { at: segAt(n, 1), text: 'Listen to a line from each take. Tap a line on the screen.' }; }
        const bad = [0, 1, 2].find((li) => !good(li, choice[li]));
        if (bad !== undefined) return { at: [segAt(1, bad)[0], LY.comp], text: 'Something in line ' + (bad + 1) + ' of your comp isn\'t right. Listen to that line in both takes, then tap the comp slot to switch.' };
        if (!api.met('comp')) return { btn: '#its-play-comp', text: 'Every line sounds right now. Play the comp to hear it.' };
        if (!api.met('kept')) return { btn: '#its-check-originals', text: 'Last thing: prove both original takes are untouched.' };
        return { text: 'Best of both takes, and nothing thrown away. Wrap the session!' };
      };
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        api.el.querySelectorAll('.its-pulse').forEach((b) => b.classList.remove('its-pulse'));
        const btn = t.btn && api.el.querySelector(t.btn); if (btn) btn.classList.add('its-pulse');
        if (t.at) {
          pointer.setAttribute('transform', `translate(${t.at[0].toFixed(0)} ${t.at[1].toFixed(0)})`);
          pointer.setAttribute('opacity', '1');
          hideHint();
        }
      } }, '💬 Benny, what should I look at?');

      renderLane();
      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', stage),
        h('div.row.its-w-controls', h('span.small', 'Tempo ' + A.lib.takeBpm + ' BPM · three lines · nothing is timed'), benny),
        bennyBox,
        h('div.its-w-panel', h('h3', '🎙️ Takes'), lane),
        h('div.its-w-panel', compBox), fb));
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

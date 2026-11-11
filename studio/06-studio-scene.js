/* In the Studio — the playable studio scene.
   A cartoon room you work in: the performer in the booth with headphones on, a headphone amp,
   the patch wall and the recorder. Your engineer walks between stations (tap, click, or the
   arrow keys), and each station is something you use: listen in the performer's headphones,
   listen to the recorder, or handle cables at the patch wall close-up. Wires, lights and the
   recorder's needle follow the real simulated audio graph. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, svg } = S;
  const { clamp } = S.util;
  const A = S.audio;
  const ui = S.ui;

  const STATIONS = ['booth', 'patch', 'rec'];
  const STATION_X = { booth: 262, patch: 584, rec: 852 }; // where the engineer stands

  // cfg: { performer, prop: 'mic'|'guitar', line, build, state (has .listen), bay (patchBay options),
  //        onListen(point), onRoll(), tip(), recorderExtra, boothLabel }
  S.world = (api, cfg) => {
    const who = S.PEOPLE[cfg.performer];
    const first = who.name.split(' ')[0];
    const p = api.player('world');
    const st = cfg.state;
    let at = 'patch';
    let graph = null;

    // ---------- the room ----------
    const look = Object.assign({}, who.look, { accessory: 'headphones' });
    const performerArt = `<g class="its-w-performer" transform="translate(${150 - 50 * 0.95} ${300 - 158 * 0.95}) scale(0.95)">${ui.figure(look)}</g>`;
    const prop = cfg.prop === 'guitar'
      ? `<g transform="translate(150 220) rotate(-28)"><ellipse cx="0" cy="0" rx="24" ry="17" fill="#B5651D" stroke="#2B2547" stroke-width="2"/><ellipse cx="-14" cy="0" rx="15" ry="13" fill="#C97A2E" stroke="#2B2547" stroke-width="2"/><circle cx="-4" cy="0" r="5" fill="#2B2547"/><rect x="20" y="-3" width="58" height="6" rx="2" fill="#5E3B28"/><rect x="76" y="-6" width="14" height="12" rx="3" fill="#2B2547"/></g><rect x="196" y="288" width="34" height="18" rx="4" fill="#0C8F71" stroke="#2B2547" stroke-width="2"/><text x="213" y="301" text-anchor="middle" font-size="9" fill="#fff" font-family="monospace">DI</text>`
      : `<g transform="translate(212 300)"><path d="M0 0 L0 -112 Q2 -126 -14 -132" stroke="#4F4C72" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-18 2 Q0 -6 18 2" stroke="#4F4C72" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="-24" y="-150" width="14" height="24" rx="7" fill="#C9CCEA" stroke="#2B2547" stroke-width="2"/><circle cx="-34" cy="-138" r="10" fill="#fff" opacity="0.15" stroke="#B4B0DA" stroke-width="1.5"/></g>`;
    const jacks = Array.from({ length: 24 }, (_, i) => `<circle cx="${418 + (i % 6) * 22}" cy="${92 + Math.floor(i / 6) * 30}" r="6" fill="#121129" stroke="#9A98C8" stroke-width="2"/>`).join('');
    const stageSvg = svg(`<svg class="its-w-stage" viewBox="0 0 900 330" role="img" aria-label="The studio: ${S.esc(first)} in the booth, the patch wall in the middle, the recorder on the right">
      <defs><linearGradient id="w-booth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A4A90"/><stop offset="1" stop-color="#3A2F66"/></linearGradient>
      <linearGradient id="w-ctrl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3D3678"/><stop offset="1" stop-color="#26214F"/></linearGradient>
      <radialGradient id="w-glow" cx="50%" cy="0%" r="80%"><stop offset="0" stop-color="#FFF4D6" stop-opacity="0.5"/><stop offset="1" stop-color="#FFF4D6" stop-opacity="0"/></radialGradient></defs>
      <rect width="330" height="330" fill="url(#w-booth)"/><rect x="330" width="570" height="330" fill="url(#w-ctrl)"/>
      <rect y="300" width="330" height="30" fill="#8A5A3E"/><rect x="330" y="300" width="570" height="30" fill="#3A3268"/>
      <ellipse cx="150" cy="0" rx="190" ry="300" fill="url(#w-glow)"/><ellipse cx="620" cy="0" rx="260" ry="300" fill="url(#w-glow)" opacity="0.6"/>
      <rect x="322" y="20" width="16" height="282" rx="4" fill="#1B1838" stroke="#8E8BC4" stroke-width="2"/><text x="165" y="30" text-anchor="middle" class="its-w-sign">LIVE ROOM</text><text x="615" y="30" text-anchor="middle" class="its-w-sign">CONTROL ROOM</text>
      <g class="its-w-amp"><rect x="44" y="96" width="62" height="40" rx="8" fill="#262347" stroke="#8E8BC4" stroke-width="2"/><text x="75" y="113" text-anchor="middle" font-size="9" fill="#F0EEFF" font-family="monospace">PHONES</text><circle class="its-w-led hp" cx="60" cy="125" r="5"/><circle cx="90" cy="125" r="6" fill="url(#w-glow)" stroke="#8E8BC4"/></g>
      <path class="its-w-wire hp" d="M106 116 Q130 90 128 78"/>
      <path class="its-w-wire mic" d="${cfg.prop === 'guitar' ? 'M230 297 Q330 316 410 230' : 'M212 300 Q330 318 410 230'}"/>
      <path class="its-w-wire cue" d="M410 96 Q300 40 106 106"/>
      <path class="its-w-wire rec" d="M545 170 Q590 160 616 180"/>
      <g class="its-w-patch"><rect x="398" y="62" width="150" height="180" rx="14" fill="#1B1838" stroke="#8E8BC4" stroke-width="3"/>${jacks}<text x="473" y="232" text-anchor="middle" class="its-w-sign" font-size="12">PATCH WALL</text></g>
      <g class="its-w-rec" transform="translate(-30 -20)"><rect x="640" y="150" width="200" height="110" rx="14" fill="#2E2650" stroke="#8E8BC4" stroke-width="3"/>
        <g class="its-w-reel" style="transform-origin:690px 190px"><circle cx="690" cy="190" r="26" fill="#121129" stroke="#B4B0DA" stroke-width="3"/><path d="M690 166 V178 M670 202 L680 196 M710 202 L700 196" stroke="#B4B0DA" stroke-width="3"/></g>
        <g class="its-w-reel" style="transform-origin:790px 190px"><circle cx="790" cy="190" r="26" fill="#121129" stroke="#B4B0DA" stroke-width="3"/><path d="M790 166 V178 M770 202 L780 196 M810 202 L800 196" stroke="#B4B0DA" stroke-width="3"/></g>
        <rect x="700" y="222" width="80" height="30" rx="6" fill="#FFF4D6" stroke="#2B2547" stroke-width="2"/><path d="M706 248 A 34 34 0 0 1 774 248" fill="none" stroke="#B4B0DA" stroke-width="1.5"/>
        <line class="its-w-needle" x1="740" y1="250" x2="740" y2="226" stroke="#D42A7C" stroke-width="2.5" stroke-linecap="round"/>
        <circle class="its-w-led rec" cx="824" cy="166" r="6"/><text x="740" y="146" text-anchor="middle" class="its-w-sign" font-size="12">RECORDER</text></g>
      ${performerArt}${prop}
      <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      <g class="its-w-eng" style="transform: translate(${STATION_X.patch - 36}px, ${302 - 113}px)">${'<g transform="scale(0.72)">' + ui.figure(S.host.character().look, S.host.wardrobe.wornStudio()) + '</g>'}</g>
      ${STATIONS.map((k) => `<rect class="its-w-hit" data-station="${k}" x="${{ booth: 20, patch: 380, rec: 620 }[k]}" y="40" width="${{ booth: 300, patch: 190, rec: 240 }[k]}" height="270" fill="transparent"/>`).join('')}
    </svg>`);
    stageSvg.setAttribute('tabindex', '0');
    stageSvg.setAttribute('role', 'application');
    stageSvg.setAttribute('aria-label', 'The studio. Left and right arrows walk between the booth, the patch wall and the recorder; Enter uses what is there.');
    const eng = stageSvg.querySelector('.its-w-eng');
    const pointer = stageSvg.querySelector('.its-w-point');

    // ---------- people talking ----------
    const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', first + ': '), h('span', '“' + cfg.line + '”'));
    const sayPerformer = (text) => { bubble.lastChild.textContent = '“' + text + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
    const listening = h('span.its-w-listening', { id: 'its-w-listening' }, '');
    const syncListening = () => { listening.textContent = !p.playing ? 'Not playing' : st.listen === 'hp' ? '🎧 You hear ' + first + '\'s headphones' : '🔊 You hear the recorder'; };

    // ---------- playing the take ----------
    const roll = () => {
      if (p.playing) return;
      graph = p.play((ctx, t0) => { const g = cfg.build(ctx, t0); return g; });
      graph = p.graph;
      stageSvg.classList.add('rolling');
      rollBtn.textContent = '■ Stop the take';
      if (cfg.onRoll) cfg.onRoll();
      syncListening();
    };
    const stopTake = () => { p.stop(); stageSvg.classList.remove('rolling'); rollBtn.textContent = '▶ Roll the take'; syncListening(); };
    const rollBtn = h('button.btn.primary', { type: 'button', id: 'its-roll', onclick: () => (p.playing ? stopTake() : roll()) }, '▶ Roll the take');
    const listen = (point) => {
      if (!p.playing) roll();
      st.listen = point;
      if (p.graph) p.graph.set();
      syncListening();
      if (cfg.onListen) cfg.onListen(point);
    };

    // ---------- stations ----------
    const panel = h('div.its-w-panel', { 'aria-live': 'polite' });
    const stBtns = {};
    const recMeter = ui.meter('Recorder', () => (p.playing && p.graph && p.graph.taps ? p.graph.taps.rec() : -90));
    const hpMeter = ui.meter(first + '\'s headphones', () => (p.playing && p.graph && p.graph.taps ? p.graph.taps.hp() : -90));
    const bayEl = cfg.bayEl;
    function goTo(k, viaKey) {
      at = k;
      eng.style.transform = `translate(${STATION_X[k] - 36}px, ${302 - 113}px)`;
      eng.classList.remove('walk'); void eng.getBoundingClientRect(); eng.classList.add('walk');
      Object.entries(stBtns).forEach(([id, b]) => b.setAttribute('aria-pressed', String(id === k)));
      S.clear(panel);
      if (k === 'booth') {
        panel.append(h('h3', '🎤 ' + (cfg.boothLabel || 'In the booth with ' + first)),
          h('p.small', first + ' wears headphones so they can hear themselves while they ' + (cfg.prop === 'guitar' ? 'play' : 'sing') + '. Put on the spare pair to hear exactly what ' + first + ' hears.'),
          h('div.row', h('button.btn.primary', { type: 'button', id: 'its-act-hp', onclick: () => listen('hp') }, '🎧 Listen in ' + first + '\'s headphones')), hpMeter);
      } else if (k === 'rec') {
        panel.append(h('h3', '⏺ The recorder'), h('p.small', 'Whatever reaches the recorder ends up on the record. The needle and the REC light show what is arriving.'),
          h('div.row', h('button.btn.primary', { type: 'button', id: 'its-act-rec', onclick: () => listen('rec') }, '🔊 Listen to the recorder')), recMeter, cfg.recorderExtra || null);
      } else {
        panel.append(h('h3', '🔌 Patch wall close-up'), h('p.small', 'Each socket has a light: lit means sound is arriving there. Drag a cable from an output to a matching input, or tap one then the other, or use Tab and Enter.'), bayEl);
      }
      if (viaKey && k === 'patch') { const j = panel.querySelector('.its-jack'); if (j) j.focus(); }
    }
    const stationBar = h('nav.its-w-stations', { 'aria-label': 'Stations' },
      STATIONS.map((k) => (stBtns[k] = h('button.btn', { type: 'button', id: 'its-st-' + k, dataset: { station: k }, onclick: () => goTo(k) }, { booth: '🎤 ' + first, patch: '🔌 Patch wall', rec: '⏺ Recorder' }[k]))));
    stageSvg.querySelectorAll('.its-w-hit').forEach((r) => r.addEventListener('click', () => goTo(r.dataset.station)));
    stageSvg.addEventListener('keydown', (e) => {
      const i = STATIONS.indexOf(at);
      if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); goTo(STATIONS[i - 1]); }
      else if (e.key === 'ArrowRight' && i < STATIONS.length - 1) { e.preventDefault(); goTo(STATIONS[i + 1]); }
      else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (at === 'booth') listen('hp'); else if (at === 'rec') listen('rec'); else goTo('patch', true);
      }
    });

    // ---------- Benny points at the next useful thing ----------
    const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
    const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
      const t = cfg.tip();
      S.clear(bennyBox).appendChild(ui.say('benny', t.text));
      Object.values(stBtns).forEach((b) => b.classList.remove('its-pulse'));
      if (t.station) {
        stBtns[t.station].classList.add('its-pulse');
        pointer.setAttribute('transform', `translate(${{ booth: 150, patch: 473, rec: 710 }[t.station]} ${{ booth: 120, patch: 150, rec: 180 }[t.station]})`);
        pointer.setAttribute('opacity', '1');
        setTimeout(() => pointer.setAttribute('opacity', '0'), 3500);
      }
    } }, '💬 Benny, what should I look at?');

    // ---------- the room follows the real audio ----------
    const held = {};
    const needle = stageSvg.querySelector('.its-w-needle');
    ui.live(() => {
      const now = performance.now();
      const taps = p.playing && p.graph && p.graph.taps;
      const lvl = { mic: taps ? taps.mic() : -90, rec: taps ? taps.rec() : -90, hp: taps ? taps.hp() : -90 };
      const on = (k, db) => { if (db > -50) held[k] = now + 400; return now < (held[k] || 0); };
      const micOn = on('mic', lvl.mic), recOn = on('rec', lvl.rec), hpOn = on('hp', lvl.hp);
      stageSvg.classList.toggle('sig-mic', micOn);
      stageSvg.classList.toggle('sig-rec', recOn);
      stageSvg.classList.toggle('sig-hp', hpOn);
      const a = clamp((lvl.rec + 50) / 50, 0, 1);
      needle.setAttribute('transform', `rotate(${(-55 + a * 110).toFixed(1)} 740 250)`); // inside the recorder group
    });
    ui.onLeave(() => stageSvg.classList.remove('rolling'));

    const el = h('div.its-world', { id: 'its-world' },
      bubble,
      h('div.its-w-stagewrap', stageSvg),
      h('div.row.its-w-controls', rollBtn, listening, benny),
      stationBar, bennyBox, panel);
    api.el.appendChild(el);
    goTo('patch');
    syncListening();
    return { player: p, say: sayPerformer, listen, roll, goTo, at: () => at, sync: syncListening };
  };
})(globalThis.RC || (globalThis.RC = {}));

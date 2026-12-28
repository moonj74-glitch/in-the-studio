/* In the Studio — the signal-path scene for "Where's the Sound?".
   One channel's whole journey in a picture: the source in the live room, the wall box where its
   cable plugs in, the channel strip on the desk, and the output switch that sends it to the
   recorder (or, by mistake, to a spare bus). A light above each stage and the wires between them
   follow the real simulated audio. Your engineer walks along the path with test headphones:
   listen at a stage, tag the one where the sound stops, and fix it on the equipment itself. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, svg } = S;
  const ui = S.ui;

  const STAGES = ['src', 'in', 'ch', 'out'];
  const NAMES = { src: 'the source', in: 'the input', ch: 'the channel', out: 'the output' };
  const SIGN = { src: 'SOURCE', in: 'INPUT', ch: 'CHANNEL', out: 'OUTPUT' };
  const OBJ_X = { src: 110, in: 310, ch: 480, out: 650 }; // centre of each stage's equipment
  const ENG_X = { src: 205, in: 375, ch: 568, out: 735 }; // where the engineer stands
  const HIT = { src: [0, 236], in: [236, 400], ch: [400, 586], out: [586, 900] };
  const POINT_Y = { src: 200, in: 172, ch: 110, out: 130 };

  const sourceArt = (key) => {
    if (key === 'drums') {
      return `<g class="its-t-src-art"><ellipse cx="100" cy="246" rx="46" ry="46" fill="#D42A7C" stroke="#2B2547" stroke-width="3"/><ellipse cx="100" cy="246" rx="32" ry="32" fill="#F7E8F0" stroke="#2B2547" stroke-width="2"/><text x="100" y="251" text-anchor="middle" font-size="12" font-family="monospace" fill="#2B2547">KIT</text>
        <rect x="26" y="190" width="56" height="22" rx="6" fill="#C9CCEA" stroke="#2B2547" stroke-width="2"/><ellipse cx="54" cy="190" rx="28" ry="6" fill="#F0EEFF" stroke="#2B2547" stroke-width="2"/><path d="M54 212 L42 300 M54 212 L66 300" stroke="#4F4C72" stroke-width="3"/>
        <path d="M160 300 L160 190 Q160 176 148 172" stroke="#4F4C72" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="132" y="164" width="22" height="12" rx="5" fill="#2B2547"/></g>`;
    }
    if (key === 'bass') {
      return `<g class="its-t-src-art"><g transform="translate(96 214) rotate(-62)"><ellipse cx="0" cy="0" rx="30" ry="22" fill="#2A4FD6" stroke="#2B2547" stroke-width="2.5"/><ellipse cx="-18" cy="0" rx="19" ry="17" fill="#3B62E6" stroke="#2B2547" stroke-width="2.5"/><rect x="24" y="-4" width="92" height="8" rx="3" fill="#5E3B28"/><rect x="112" y="-8" width="20" height="16" rx="3" fill="#2B2547"/></g>
        <path d="M118 236 Q140 290 166 286" stroke="#2B2547" stroke-width="4" fill="none"/><rect x="160" y="272" width="40" height="24" rx="5" fill="#0C8F71" stroke="#2B2547" stroke-width="2"/><text x="180" y="288" text-anchor="middle" font-size="10" fill="#fff" font-family="monospace">DI</text></g>`;
    }
    const look = Object.assign({}, S.PEOPLE.juniper.look, { accessory: 'headphones' });
    return `<g class="its-t-src-art"><g class="its-w-performer" transform="translate(${80 - 50 * 0.95} ${300 - 158 * 0.95}) scale(0.95)">${ui.figure(look)}</g>
      <g transform="translate(150 300)"><path d="M0 0 L0 -112 Q2 -126 -14 -132" stroke="#4F4C72" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-18 2 Q0 -6 18 2" stroke="#4F4C72" stroke-width="4" fill="none" stroke-linecap="round"/><rect x="-24" y="-150" width="14" height="24" rx="7" fill="#C9CCEA" stroke="#2B2547" stroke-width="2"/></g></g>`;
  };

  // cfg: { source: {key, name}, line, build(ctx, t0), state: {cable, mute, route, listen}, fix(kind), tag(stage), tip() }
  S.traceWorld = (api, cfg) => {
    const p = api.player('round');
    const st = cfg.state;
    let at = 'src';
    const kitName = S.PEOPLE.kit.name.split(' ')[0];

    const stageSvg = svg(`<svg class="its-w-stage its-t-stage" viewBox="0 0 900 330" role="img" aria-label="The signal path: ${S.esc(cfg.source.name)} in the live room, the input wall box, the channel strip, the output switch and the recorder">
      <defs><linearGradient id="t-booth" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5A4A90"/><stop offset="1" stop-color="#3A2F66"/></linearGradient>
      <linearGradient id="t-ctrl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3D3678"/><stop offset="1" stop-color="#26214F"/></linearGradient></defs>
      <rect width="236" height="330" fill="url(#t-booth)"/><rect x="236" width="664" height="330" fill="url(#t-ctrl)"/>
      <rect y="300" width="236" height="30" fill="#8A5A3E"/><rect x="236" y="300" width="664" height="30" fill="#3A3268"/>
      <rect x="228" y="56" width="14" height="246" rx="4" fill="#1B1838" stroke="#8E8BC4" stroke-width="2"/>
      <rect x="10" y="8" width="880" height="38" rx="10" fill="#1B1838" stroke="#8E8BC4" stroke-width="2"/>
      ${STAGES.map((k, i) => `<g data-stage="${k}"><circle class="its-t-led" cx="${OBJ_X[k] - 42}" cy="27" r="9"/><text x="${OBJ_X[k] - 26}" y="32" class="its-w-sign" font-size="13">${SIGN[k]}</text>${i < 3 ? `<path d="M${OBJ_X[k] - 14 + SIGN[k].length * 11} 27 H${OBJ_X[STAGES[i + 1]] - 58}" stroke="#8E8BC4" stroke-width="2" marker-end="url(#t-arrow)"/>` : ''}</g>`).join('')}
      <defs><marker id="t-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10z" fill="#8E8BC4"/></marker></defs>
      ${sourceArt(cfg.source.key)}
      <path class="its-w-wire its-t-w src" d="M${cfg.source.key === 'bass' ? '200 284' : cfg.source.key === 'drums' ? '142 170' : '128 154'} Q240 300 300 196"/>
      <g class="its-t-box"><rect x="276" y="140" width="68" height="64" rx="8" fill="#262347" stroke="#8E8BC4" stroke-width="2.5"/><text x="310" y="157" text-anchor="middle" font-size="10" fill="#F0EEFF" font-family="monospace">WALL BOX</text><circle cx="310" cy="184" r="9" fill="#121129" stroke="#B4B0DA" stroke-width="2"/></g>
      <path class="its-w-wire its-t-w in plugged" d="M318 184 Q380 150 430 120"/>
      <path class="its-w-wire its-t-w in loose" d="M330 262 Q380 230 430 120"/>
      <g class="its-t-fix" data-scenefix="cable" role="button" aria-label="The input cable plug"><g class="its-t-plug"><rect x="-8" y="-11" width="22" height="22" rx="5" fill="#C9CCEA" stroke="#2B2547" stroke-width="2"/><rect x="-16" y="-4" width="10" height="8" rx="2" fill="#FFD166" stroke="#2B2547" stroke-width="1.5"/></g><rect x="-30" y="-30" width="60" height="60" fill="transparent"/></g>
      <g class="its-t-desk"><rect x="430" y="54" width="100" height="160" rx="10" fill="#1B1838" stroke="#8E8BC4" stroke-width="2.5"/><text x="480" y="72" text-anchor="middle" font-size="10" fill="#F0EEFF" font-family="monospace">CH 1</text>
        <rect x="514" y="80" width="8" height="120" rx="3" fill="#121129"/><rect class="its-t-meter" x="514" y="80" width="8" height="120" rx="3" fill="#3AD4A9"/>
        <path d="M470 120 V200" stroke="#121129" stroke-width="6" stroke-linecap="round"/><rect x="456" y="136" width="28" height="14" rx="3" fill="#C9CCEA" stroke="#2B2547" stroke-width="2"/></g>
      <g class="its-t-fix" data-scenefix="mute" role="button" aria-label="The channel's MUTE button"><rect class="its-t-mute" x="446" y="84" width="56" height="26" rx="6" stroke="#2B2547" stroke-width="2"/><text x="474" y="102" text-anchor="middle" font-size="12" font-family="monospace" class="its-t-mute-t">MUTE</text></g>
      <path class="its-w-wire its-t-w ch" d="M530 150 Q570 150 612 140"/>
      <g class="its-t-sw"><rect x="610" y="96" width="84" height="84" rx="10" fill="#262347" stroke="#8E8BC4" stroke-width="2.5"/><text x="652" y="112" text-anchor="middle" font-size="10" fill="#F0EEFF" font-family="monospace">ROUTE</text>
        <text x="626" y="172" font-size="9" fill="#B4B0DA" font-family="monospace">BUS3</text><text x="660" y="172" font-size="9" fill="#B4B0DA" font-family="monospace">REC</text></g>
      <g class="its-t-fix" data-scenefix="route" role="button" aria-label="The output routing switch"><g class="its-t-lever"><rect x="-4" y="-34" width="8" height="34" rx="4" fill="#C9CCEA" stroke="#2B2547" stroke-width="2"/><circle cx="0" cy="-34" r="8" fill="#FFD166" stroke="#2B2547" stroke-width="2"/><circle cx="0" cy="0" r="7" fill="#121129"/></g><rect x="-40" y="-50" width="80" height="62" fill="transparent"/></g>
      <path class="its-w-wire its-t-w bus" d="M630 96 Q630 70 610 62"/>
      <g><rect x="560" y="50" width="54" height="22" rx="5" fill="#262347" stroke="#8E8BC4" stroke-width="1.5"/><text x="587" y="65" text-anchor="middle" font-size="9" fill="#B4B0DA" font-family="monospace">BUS 3</text></g>
      <path class="its-w-wire its-t-w out" d="M694 140 Q720 140 744 150"/>
      <g class="its-w-rec"><rect x="740" y="120" width="146" height="90" rx="12" fill="#2E2650" stroke="#8E8BC4" stroke-width="2.5"/>
        <g class="its-w-reel" style="transform-origin:780px 160px"><circle cx="780" cy="160" r="20" fill="#121129" stroke="#B4B0DA" stroke-width="3"/><path d="M780 142 V152 M764 170 L772 165 M796 170 L788 165" stroke="#B4B0DA" stroke-width="2.5"/></g>
        <g class="its-w-reel" style="transform-origin:846px 160px"><circle cx="846" cy="160" r="20" fill="#121129" stroke="#B4B0DA" stroke-width="3"/><path d="M846 142 V152 M830 170 L838 165 M862 170 L854 165" stroke="#B4B0DA" stroke-width="2.5"/></g>
        <circle class="its-w-led rec" cx="872" cy="132" r="5"/><text x="813" y="202" text-anchor="middle" class="its-w-sign" font-size="11">RECORDER</text></g>
      <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      <g class="its-t-tag" opacity="0"><path d="M0 0 L0 -30 L22 -22 L0 -14" fill="#E5383B" stroke="#2B2547" stroke-width="2"/><rect x="-2" y="-32" width="4" height="40" fill="#2B2547"/></g>
      <g class="its-w-eng" style="transform: translate(${ENG_X.src - 36}px, ${302 - 113}px)"><g transform="scale(0.72)">${ui.figure(S.host.character().look, S.host.wardrobe.wornStudio())}</g></g>
      ${STAGES.map((k) => `<rect class="its-w-hit" data-station="${k}" x="${HIT[k][0]}" y="48" width="${HIT[k][1] - HIT[k][0]}" height="262" fill="transparent"/>`).join('')}
    </svg>`);
    // The equipment you can operate sits above the walk-to areas so a tap on it uses it.
    stageSvg.querySelectorAll('.its-t-fix').forEach((g) => stageSvg.appendChild(g));
    stageSvg.setAttribute('tabindex', '0');
    stageSvg.setAttribute('role', 'application');
    stageSvg.setAttribute('aria-label', 'The signal path. Left and right arrows walk from the source to the output; Enter listens at the stage you are standing at.');
    const eng = stageSvg.querySelector('.its-w-eng');
    const pointer = stageSvg.querySelector('.its-w-point');
    const hideHint = ui.deadline(() => pointer.setAttribute('opacity', '0'), 3500);
    const tagFlag = stageSvg.querySelector('.its-t-tag');
    const plug = stageSvg.querySelector('[data-scenefix="cable"]');
    const lever = stageSvg.querySelector('.its-t-lever');
    stageSvg.querySelector('[data-scenefix="route"]').setAttribute('transform', 'translate(652 160)');

    const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', kitName + ': '), h('span', '“' + cfg.line + '”'));
    const say = (text) => { bubble.lastChild.textContent = '“' + text + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };
    const listening = h('span.its-w-listening', { id: 'its-w-listening' }, '');

    // ---------- play the channel ----------
    const roll = () => { if (p.playing) return; p.play(cfg.build); stageSvg.classList.add('rolling'); rollBtn.textContent = '■ Stop the channel'; };
    const stopIt = () => { p.stop(); stageSvg.classList.remove('rolling'); rollBtn.textContent = '▶ Play this channel (loops)'; };
    const rollBtn = h('button.btn.primary', { type: 'button', id: 'its-roll', onclick: () => (p.playing ? stopIt() : roll()) }, '▶ Play this channel (loops)');
    const listen = (k) => {
      st.listen = k;
      if (!p.playing) roll();
      if (p.graph) p.graph.set();
      if (cfg.onListen) cfg.onListen(k);
    };

    // ---------- reflect the equipment state in the picture ----------
    const drawState = () => {
      stageSvg.classList.toggle('unplugged', !st.cable);
      stageSvg.classList.toggle('muted', st.mute);
      stageSvg.classList.toggle('route-bus', st.route !== 'rec');
      plug.setAttribute('transform', st.cable ? 'translate(318 184)' : 'translate(330 262) rotate(-30)');
      lever.setAttribute('transform', st.route === 'rec' ? 'rotate(32)' : 'rotate(-32)');
      if (st.marked) {
        tagFlag.setAttribute('transform', `translate(${OBJ_X[st.marked] + 30} ${POINT_Y[st.marked] - 20})`);
        tagFlag.setAttribute('opacity', '1');
      } else tagFlag.setAttribute('opacity', '0');
    };
    const fix = (kind) => { cfg.fix(kind); drawState(); if (at !== { cable: 'in', mute: 'ch', route: 'out' }[kind]) goTo({ cable: 'in', mute: 'ch', route: 'out' }[kind]); else renderPanel(); };
    stageSvg.querySelectorAll('.its-t-fix').forEach((g) => g.addEventListener('click', (e) => { e.stopPropagation(); fix(g.dataset.scenefix); }));

    // ---------- stations ----------
    const panel = h('div.its-w-panel', { 'aria-live': 'polite' });
    const fb = h('p.its-feedback', { id: 'its-trace-fb', 'aria-live': 'polite' });
    const stBtns = {};
    const meterFor = (k) => ui.meter('Signal at ' + NAMES[k], () => (p.playing && p.graph && p.graph.taps ? p.graph.taps[k]() : -90));
    function renderPanel() {
      const k = at;
      const listenB = h('button.btn.primary', { type: 'button', id: 'its-listen-' + k, dataset: { listen: k }, onclick: () => listen(k) }, '🎧 Listen here');
      const tagB = h('button.btn.ghost', { type: 'button', dataset: { mark: k }, onclick: () => { cfg.tag(k); drawState(); } }, '⚑ Tag it: the sound stops here');
      const fixB = k === 'in' ? h('button.btn', { type: 'button', dataset: { fix: 'cable' }, onclick: () => fix('cable') }, st.cable ? '🔌 Unplug the input cable' : '🔌 Plug the input cable in')
        : k === 'ch' ? h('button.btn', { type: 'button', dataset: { fix: 'mute' }, 'aria-pressed': String(st.mute), onclick: () => fix('mute') }, st.mute ? '🔇 MUTE is on: press to turn it off' : '🔈 Mute is off: press to mute')
        : k === 'out' ? h('button.btn', { type: 'button', dataset: { fix: 'route' }, onclick: () => fix('route') }, st.route === 'rec' ? '🔀 Switch is on Recorder: flip to Bus 3' : '🔀 Switch is on Bus 3: flip to Recorder')
        : null;
      const what = {
        src: ['🎤 The source: ' + cfg.source.name, 'Where the sound starts. If you can hear it here, the instrument and its mic are fine.'],
        in: ['🔌 The input wall box', 'The cable from the live room plugs in here and goes up to the desk. Is the plug in its socket?'],
        ch: ['🎚 The channel strip', 'The desk channel: a preamp, a MUTE button and a fader. A muted channel still gets sound at its input.'],
        out: ['🔀 The output switch', 'Sends the channel to the recorder, or to Bus 3, a spare output nobody is recording.'],
      }[k];
      const onFix = panel.contains(document.activeElement) && document.activeElement.dataset.fix;
      S.clear(panel).append(h('h3', what[0]), h('p.small', what[1]), h('div.row', listenB, tagB, fixB), meterFor(k), fb);
      if (onFix && fixB) fixB.focus({ preventScroll: true }); // keep the keyboard on the switch just used
    }
    function goTo(k, focusPanel) {
      at = k;
      eng.style.transform = `translate(${ENG_X[k] - 36}px, ${302 - 113}px)`;
      eng.classList.remove('walk'); void eng.getBoundingClientRect(); eng.classList.add('walk');
      Object.entries(stBtns).forEach(([id, b]) => b.setAttribute('aria-pressed', String(id === k)));
      renderPanel();
      if (focusPanel) { const b = panel.querySelector('button'); if (b) b.focus(); }
    }
    const stationBar = h('nav.its-w-stations.four', { 'aria-label': 'Stages' },
      STAGES.map((k) => (stBtns[k] = h('button.btn', { type: 'button', id: 'its-st-' + k, dataset: { station: k }, onclick: () => goTo(k) }, { src: '🎤 Source', in: '🔌 Input', ch: '🎚 Channel', out: '🔀 Output' }[k]))));
    stageSvg.querySelectorAll('.its-w-hit').forEach((r) => r.addEventListener('click', () => goTo(r.dataset.station)));
    stageSvg.addEventListener('keydown', (e) => {
      const i = STAGES.indexOf(at);
      if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); goTo(STAGES[i - 1]); }
      else if (e.key === 'ArrowRight' && i < STAGES.length - 1) { e.preventDefault(); goTo(STAGES[i + 1]); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); listen(at); }
    });

    // ---------- Benny ----------
    const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
    const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
      const t = cfg.tip(p.playing);
      S.clear(bennyBox).appendChild(ui.say('benny', t.text));
      Object.values(stBtns).forEach((b) => b.classList.remove('its-pulse'));
      if (t.station) {
        stBtns[t.station].classList.add('its-pulse');
        pointer.setAttribute('transform', `translate(${OBJ_X[t.station]} ${POINT_Y[t.station]})`);
        pointer.setAttribute('opacity', '1');
        hideHint();
      }
    } }, '💬 Benny, what should I look at?');

    // ---------- the picture follows the real audio ----------
    const held = {};
    const lit = {};
    const ledGroups = {};
    STAGES.forEach((k) => { ledGroups[k] = stageSvg.querySelector(`[data-stage="${k}"] .its-t-led`); });
    const meterBar = stageSvg.querySelector('.its-t-meter');
    ui.live(() => {
      if (!stageSvg.isConnected) return;
      const now = performance.now();
      const taps = p.playing && p.graph && p.graph.taps;
      STAGES.forEach((k) => {
        const db = taps ? taps[k]() : -90;
        if (db > -50) held[k] = now + 750; // hold so sparse drum hits, and the drum loop's own gap (up to about 0.7 s), don't flicker the light
        lit[k] = now < (held[k] || 0);
        ledGroups[k].classList.toggle('on', lit[k]);
        stageSvg.classList.toggle('sig-' + k, lit[k]);
      });
      // Signal reaching the switch goes down whichever path the lever picks.
      stageSvg.classList.toggle('sig-bus', lit.ch && st.route !== 'rec');
      const chDb = taps ? taps.ch() : -90;
      const a = Math.max(0, Math.min(1, (chDb + 50) / 50));
      meterBar.setAttribute('y', String(80 + 120 * (1 - a)));
      meterBar.setAttribute('height', String(120 * a));
      if (taps || listening.dataset.was !== 'off') {
        listening.dataset.was = taps ? 'on' : 'off';
        listening.textContent = !p.playing ? 'Not playing' : '🎧 Listening at ' + NAMES[st.listen] + (lit[st.listen] ? ': sound' : ': silence');
      }
    });
    ui.onLeave(() => stageSvg.classList.remove('rolling'));

    const el = h('div.its-world.its-trace', { id: 'its-world' },
      bubble,
      h('div.its-w-stagewrap', stageSvg),
      h('div.row.its-w-controls', rollBtn, listening, benny),
      stationBar, bennyBox, panel);
    drawState();
    goTo('src');
    listening.textContent = 'Not playing';
    return { el, player: p, say, feedback: (t) => { fb.textContent = t; }, lit: (k) => Boolean(lit[k]), goTo, redraw: () => { drawState(); renderPanel(); } };
  };
})(globalThis.RC || (globalThis.RC = {}));

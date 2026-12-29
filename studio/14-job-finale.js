/* In the Studio — The Session Finale: one artist from room prep to a finished mix in the library. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h } = S;
  const A = S.audio;
  const ui = S.ui;
  const kit = S.kit;
  const mixer = () => S.mixer;

  const finaleMixCheck = (mix) => {
    const c = mix.channels;
    const v = c.vox; const g = c.gtr;
    const out = [];
    const heard = !v.mute && v.gain >= -15;
    const upFront = heard && (v.gain - g.gain >= 0 || Math.abs(v.pan - g.pan) >= 0.5 || (g.eqGain <= -3 && (g.eqFreq === 1000 || g.eqFreq === 2000)));
    out.push({ ok: upFront, text: upFront ? 'Voice up front: the vocal cuts through the guitar.' : !heard ? 'Voice up front: the vocal is muted or very quiet.' : 'Voice up front: the guitar is covering the vocal — use level, pan or EQ.' });
    const space = v.rev > 0.05 || v.echo > 0.05;
    const drowned = v.rev > 0.6 || (v.echo > 0.5 && mix.echo.feedback > 0.6);
    out.push({ ok: space && !drowned, text: !space ? 'A bit of space: send some reverb or echo to the vocal.' : drowned ? 'A bit of space: that\'s a lot — the vocal is getting washed out.' : 'A bit of space: there\'s air around the voice without drowning it.', drowned });
    const full = ['gtr', 'bass', 'drums'].every((n) => !c[n].mute && c[n].gain >= -15);
    out.push({ ok: full, text: full ? 'Band sounds full: guitar, bass and drums are all there.' : 'Band sounds full: one of the band parts is muted or very quiet.' });
    const squashed = mix.comp && mix.comp.ratio > 8;
    if (mix.comp) out.push({ ok: !squashed, text: squashed ? 'Compression: a ratio that high flattens Mara\'s phrasing.' : 'Compression: the vocal is evened out gently.' });
    return { ok: out.every((x) => x.ok), list: out };
  };
  S.finaleMixCheck = finaleMixCheck;

  // The Finale's kept in-progress record (jobs.finale.data.wip): read it back only if it is for this attempt
  // and every part is one this build can show. Anything else is ignored and the Finale starts fresh.
  const FIN_DIST = [0.1, 0.25, 0.5, 1, 2];
  const FIN_ANGLES = [0, 45, 90, 180];
  const FIN_FIT = { mic: ['pre1in'], pre1: ['rec1', 'spk'], cueA: ['hp'] };
  const isRec = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const snapOk = (o) => isRec(o) && FIN_DIST.includes(o.dist) && FIN_ANGLES.includes(o.angle) && typeof o.ac === 'boolean';
  const connsOk = (c) => isRec(c) && Object.entries(c).every(([o, i]) => Object.prototype.hasOwnProperty.call(FIN_FIT, o) && FIN_FIT[o].includes(i)) &&
    new Set(Object.values(c)).size === Object.keys(c).length;
  const readFinaleWip = (wip, attempt, sessions) => {
    if (!isRec(wip) || wip.plays !== attempt || !snapOk(wip.take) || !snapOk(wip.captured) || !connsOk(wip.conns) || !isRec(wip.mix) || !isRec(wip.mix.channels)) return null;
    return {
      take: { dist: wip.take.dist, angle: wip.take.angle, ac: wip.take.ac },
      captured: { dist: wip.captured.dist, angle: wip.captured.angle, ac: wip.captured.ac },
      conns: Object.assign({}, wip.conns),
      mix: S.save.checkMix(wip.mix),
      saved: typeof wip.saved === 'string' && (sessions || []).some((x) => x && x.id === wip.saved) ? wip.saved : null,
    };
  };
  S.finaleReadWip = readFinaleWip;

  S.defineJob({
    id: 'finale', room: 'control', artist: 'mara', title: 'The Session Finale', scene: true,
    request: 'This is my single. Set up the room, get me recorded, and make it sound finished — voice up front, a bit of space, band full.',
    goals: [
      { id: 'prep', text: 'Prepare the room: a clear, close mic and no hum' },
      { id: 'patch', text: 'Patch the mic to the recorder, with a cue feed to Mara\'s headphones' },
      { id: 'take', text: 'Count in and record Mara\'s take' },
      { id: 'mix', text: 'Mix the song to match Mara\'s request' },
      { id: 'save', text: 'Save the finished mix to your library' },
      { id: 'library', text: 'Play it back from your library' },
    ],
    hints: [
      'Step 1 is Mic Detective and Room Rescue together: about a quarter to half a metre, facing her, and switch the air conditioner off.',
      'Step 2 is Cable Crew: round mic → Preamp 1, square Preamp 1 → Recorder IN 1, triangle Cue send A → Headphone amp.',
      'In the mix, there are lots of right answers. Make sure the vocal isn\'t buried by the guitar, give it a little reverb or echo, and keep all the band parts in.',
    ],
    reed: [
      'Real sessions go in this order for a reason: problems in the room or the patch get recorded into the take, and no mix can fully remove them.',
      'Each step unlocks the next. You can always walk back to the live room or the desk and change something, then record or mix again.',
    ],
    learned: ['A session runs **room → patch → take → mix**.', 'Problems fixed early don\'t need fixing later.', 'A finished mix is saved with its **own settings**, so it plays back exactly the same.'],
    thanks: 'That\'s my single. I\'m going to play it all the way home.',
    // Wrapping the session ends the attempt, so its kept in-progress record goes.
    onFinish(api) { if (api._finaleDone) api._finaleDone(); },
    mount(api) {
      const take = { dist: 1, angle: 90, ac: true };
      let captured = null;
      let recording = false;
      let lastPatch = {};
      let libPlaying = null;
      const mix = mixer().defaultMix(['vox', 'gtr', 'bass', 'drums']);
      Object.assign(mix.channels.gtr, { gain: 2 });
      Object.assign(mix.channels.vox, { gain: -2 });
      const p = api.player('fin');
      const first = 'Mara';
      const step = (n, title, body) => h('section.its-fstep', { dataset: { step: n } }, h('h2', n + ' · ' + title), body);

      // ---------- the whole session in one picture: live room → patch bay → recorder → desk → library ----------
      const FN_ST = ['room', 'patch', 'take', 'mix', 'lib'];
      const FN_C = { room: 155, patch: 383, take: 538, mix: 698, lib: 832 }; // centre of each place
      const FN_ENG = { room: 255, patch: 300, take: 458, mix: 606, lib: 760 }; // where the engineer stands
      const FN_HIT = { room: [10, 300], patch: [300, 458], take: [458, 614], mix: [614, 770], lib: [770, 892] };
      const FN_GOAL = { room: 'prep', patch: 'patch', take: 'take', mix: 'mix', lib: 'save' };
      const FN_NAME = { room: 'the live room', patch: 'the patch', take: 'the take', mix: 'the mix', lib: 'the library' };
      const MX = 70; const MIC_Y = 214;
      const DIST = FIN_DIST;
      const DIST_X = { 0.1: 40, 0.25: 60, 0.5: 90, 1: 136, 2: 204 }; // stand distance from Mara, in picture px
      const ANGLES = FIN_ANGLES;
      const CORDS = [['mic', 'pre1in', 'MIC', 'PRE IN'], ['pre1', 'rec1', 'PRE OUT', 'REC IN'], ['cueA', 'hp', 'CUE A', 'PHONES']];
      const CH = [['vox', 'VOX'], ['gtr', 'GTR'], ['bass', 'BASS'], ['drums', 'DRM']];

      // ---------- a refresh keeps the take ----------
      // Once a take is recorded, the session so far (room, patch, take, mix and a saved mix) is kept in this
      // job's own save record (jobs.finale.data.wip, an extra field older versions simply carry along) and put
      // back the next time the Finale opens in the same attempt. Wrapping the session clears it.
      const sl = S.slice;
      const attempt = (api.rec && api.rec.plays) || 0;
      const back = readFinaleWip(sl.jobs.finale && isRec(sl.jobs.finale.data) ? sl.jobs.finale.data.wip : null, attempt, sl.sessions);
      const restored = Boolean(back);
      if (back) {
        Object.assign(take, back.take);
        captured = back.captured;
        lastPatch = back.conns;
        CH.forEach(([id]) => { if (back.mix.channels[id]) Object.assign(mix.channels[id], back.mix.channels[id]); });
        Object.assign(mix.reverb, back.mix.reverb); Object.assign(mix.echo, back.mix.echo);
        mix.comp = back.mix.comp; mix.master = back.mix.master;
        if (back.saved) api.data.saved = back.saved;
      }
      let finaleDone = false; let wipTimer = 0;
      const stashWip = () => {
        if (finaleDone || !captured) return false;
        const j = sl.jobs.finale || (sl.jobs.finale = { done: 0, plays: attempt, last: 0, data: {} });
        j.data = Object.assign({}, j.data, { wip: { plays: attempt, take: Object.assign({}, take), captured: Object.assign({}, captured), conns: Object.assign({}, lastPatch), mix: S.util.clone(mix), saved: api.data.saved || null, at: Date.now() } });
        return true;
      };
      const keepWip = () => { clearTimeout(wipTimer); wipTimer = 0; if (stashWip()) S.persist(); };
      // Debounce storage, not the in-memory snapshot read by the pagehide flush.
      const wipSoon = () => { if (!stashWip()) return; clearTimeout(wipTimer); wipTimer = setTimeout(keepWip, 1500); };
      api._finaleDone = () => {
        finaleDone = true; clearTimeout(wipTimer); wipTimer = 0;
        delete api.data.wip;
        if (sl.jobs.finale && isRec(sl.jobs.finale.data)) delete sl.jobs.finale.data.wip;
      };
      ui.onLeave(() => { if (wipTimer) keepWip(); });
      const look = Object.assign({}, S.PEOPLE.mara.look, { accessory: 'headphones' });
      const stage = S.svg(`<svg class="its-w-stage its-fn" viewBox="0 0 900 330" role="application" tabindex="0" aria-label="The whole session, from the live room to your library. Left and right arrows walk between the live room, the patch bay, the recorder, the desk and the library; Enter picks up the controls there. In the live room, drag the mic stand closer or farther, tap the mic to turn it, and tap the air conditioner to switch it.">
        <rect width="900" height="330" fill="#2E2A55"/><rect y="300" width="900" height="30" fill="#4A3B5E"/>
        ${Object.entries(FN_HIT).map(([k, [x0, x1]]) => `<rect class="its-w-hit" data-station="${k}" x="${x0}" y="38" width="${x1 - x0}" height="262" fill="transparent"/>`).join('')}
        ${FN_ST.map((k, i) => `<text class="fn-step" data-st="${k}" x="${FN_C[k]}" y="26" text-anchor="middle">${i + 1} ${['ROOM', 'PATCH', 'TAKE', 'MIX', 'LIBRARY'][i]}</text>`).join('')}
        ${FN_ST.slice(1).map((k, i) => `<text class="fn-arrow" x="${(FN_C[k] + FN_C[FN_ST[i]]) / 2 + (i === 0 ? 30 : 0)}" y="26" text-anchor="middle">→</text>`).join('')}
        <rect x="14" y="40" width="282" height="260" rx="6" fill="#244A5A" stroke="#1B1838" stroke-width="4" pointer-events="none"/>
        <text x="196" y="62" text-anchor="middle" class="fn-tag">LIVE ROOM</text>
        <g class="fn-ac" role="button"><rect x="24" y="52" width="76" height="30" rx="5" fill="#DADCEB" stroke="#1B1838" stroke-width="3"/><path d="M32 62 H92 M32 70 H92" stroke="#8E8BC4" stroke-width="2"/><text class="fn-actxt" x="62" y="98" text-anchor="middle">A/C ON</text></g>
        <path class="fn-hum" d="M40 106 q8 -6 16 0 t16 0 t16 0 M46 118 q8 -6 16 0 t16 0 t16 0" pointer-events="none"/>
        <g pointer-events="none" transform="translate(${MX - 40} ${300 - 126}) scale(0.8)">${ui.figure(look)}</g>
        <path class="fn-cable cue" d="M330 140 C 300 104, 150 104, ${MX + 22} 186" pointer-events="none"/>
        <path class="fn-cable mic" pointer-events="none"/>
        <g class="fn-stand"><rect x="-22" y="${MIC_Y - 22}" width="44" height="${300 - MIC_Y + 22}" fill="transparent"/><path d="M0 300 V${MIC_Y + 10} M-16 300 L0 286 L16 300" stroke="#B4B0DA" stroke-width="4" fill="none" stroke-linecap="round"/>
          <g class="fn-mic"><g class="fn-microt"><rect x="-22" y="-7" width="26" height="14" rx="7" fill="#DADCEB" stroke="#1B1838" stroke-width="2.5"/><rect x="2" y="-4" width="10" height="8" rx="2" fill="#4F4C72"/></g></g>
          <text class="fn-dist" y="320" text-anchor="middle"></text></g>
        <rect x="322" y="96" width="122" height="156" rx="8" fill="#1B1838" stroke="#8E8BC4" stroke-width="3"/>
        <text x="383" y="88" text-anchor="middle" class="fn-tag">PATCH BAY</text>
        ${CORDS.map(([o, , lo, li], r) => `<g class="fn-cord" data-r="${o}"><circle cx="346" cy="${128 + r * 44}" r="7" class="fn-jack"/><circle cx="420" cy="${128 + r * 44}" r="7" class="fn-jack"/><path d="M346 ${128 + r * 44} C 360 ${150 + r * 44}, 406 ${150 + r * 44}, 420 ${128 + r * 44}"/><text x="346" y="${148 + r * 44}" text-anchor="middle" class="fn-small">${lo}</text><text x="420" y="${148 + r * 44}" text-anchor="middle" class="fn-small">${li}</text></g>`).join('')}
        <path class="fn-cable pre" d="M444 172 C 456 172, 458 196, 470 196" pointer-events="none"/>
        <rect x="470" y="96" width="136" height="156" rx="8" fill="#1B1838" stroke="#FF8A5B" stroke-width="3"/>
        <text x="538" y="88" text-anchor="middle" class="fn-tag">RECORDER</text>
        <circle class="fn-rec" cx="488" cy="114" r="7"/><text x="500" y="118" class="fn-small">REC</text><text class="fn-cnt" x="594" y="118" text-anchor="end"></text>
        <rect x="480" y="130" width="116" height="72" rx="4" fill="#121129"/>
        <path class="fn-wave" pointer-events="none"/><path class="fn-humz" pointer-events="none"/>
        <text class="fn-takelab" x="538" y="226" text-anchor="middle">NO TAKE YET</text>
        <path d="M622 300 L638 104 L758 104 L774 300 Z" fill="#3A3560" stroke="#1B1838" stroke-width="3"/>
        <text x="698" y="88" text-anchor="middle" class="fn-tag">MIX DESK</text>
        ${CH.map(([id, lab], i) => `<rect x="${651 + i * 32}" y="134" width="6" height="112" rx="3" fill="#121129"/><rect class="fn-fader${id === 'vox' ? ' vox' : ''}" data-ch="${id}" x="${643 + i * 32}" y="-6" width="22" height="12" rx="3"/><text x="${654 + i * 32}" y="270" text-anchor="middle" class="fn-small">${lab}</text>`).join('')}
        <path class="fn-space" d="M640 124 q6 -10 14 -4 q6 -10 14 0 q8 -2 6 8 z" pointer-events="none"/>
        <rect x="780" y="96" width="104" height="168" rx="6" fill="#1B1838" stroke="#FFD166" stroke-width="3"/>
        <text x="832" y="88" text-anchor="middle" class="fn-tag">LIBRARY</text>
        <path d="M784 180 H880 M784 262 H880" stroke="#4F4C72" stroke-width="4"/>
        <g class="fn-discs"></g>
        <text class="fn-libtxt" x="832" y="286" text-anchor="middle"></text>
        <g class="its-w-eng" pointer-events="none">${'<g transform="scale(0.72)">' + ui.figure(S.host.character().look, S.host.wardrobe.wornStudio()) + '</g>'}</g>
        <g class="its-w-point" opacity="0"><circle r="34" fill="none" stroke="#FFD166" stroke-width="5" stroke-dasharray="8 6"/><path d="M0 -60 L-10 -44 L10 -44Z" fill="#FFD166"/></g>
      </svg>`);
      const eng = stage.querySelector('.its-w-eng');
      const pointer = stage.querySelector('.its-w-point');
      const standX = () => MX + DIST_X[take.dist];
      // A fake waveform for the take: bigger when the mic is close and facing her, smaller when far or turned away.
      const takeWave = (snap) => {
        const amp = ({ 0.1: 1.4, 0.25: 1, 0.5: 0.9, 1: 0.55, 2: 0.3 }[snap.dist]) * ({ 0: 1, 45: 0.85, 90: 0.55, 180: 0.35 }[snap.angle]);
        let d = '';
        for (let i = 0; i < 56; i++) { const a = Math.min(32, (0.25 + 0.75 * Math.abs(Math.sin(i * 0.37) * Math.sin(i * 0.11 + 1))) * 30 * amp); d += `M${484 + i * 2} ${(166 - a).toFixed(1)} V${(166 + a).toFixed(1)}`; }
        return d;
      };
      function drawPic() {
        const sx = standX();
        stage.querySelector('.fn-stand').setAttribute('transform', `translate(${sx} 0)`);
        stage.querySelector('.fn-mic').setAttribute('transform', `translate(0 ${MIC_Y})`);
        stage.querySelector('.fn-microt').setAttribute('transform', `rotate(${take.angle})`);
        stage.querySelector('.fn-dist').textContent = take.dist + ' m';
        stage.querySelector('.fn-cable.mic').setAttribute('d', `M${sx} 298 C ${sx + 30} 318, 300 318, 346 ${128}`);
        stage.querySelector('.fn-actxt').textContent = take.ac ? 'A/C ON' : 'A/C OFF';
        stage.classList.toggle('ac-on', take.ac);
        CORDS.forEach(([o, want]) => { const g = stage.querySelector(`.fn-cord[data-r="${o}"]`); g.classList.toggle('on', lastPatch[o] === want); g.classList.toggle('bad', Boolean(lastPatch[o]) && lastPatch[o] !== want); });
        stage.querySelector('.fn-cable.mic').classList.toggle('on', lastPatch.mic === 'pre1in');
        stage.querySelector('.fn-cable.pre').classList.toggle('on', lastPatch.pre1 === 'rec1');
        stage.querySelector('.fn-cable.cue').classList.toggle('on', lastPatch.cueA === 'hp');
        stage.querySelector('.fn-wave').setAttribute('d', captured ? takeWave(captured) : '');
        let z = ''; if (captured && captured.ac) { z = 'M484 166'; for (let i = 0; i < 28; i++) z += ` l2 ${i % 2 ? 6 : -6} l2 ${i % 2 ? -6 : 6}`; }
        stage.querySelector('.fn-humz').setAttribute('d', z);
        stage.querySelector('.fn-takelab').textContent = recording ? 'RECORDING…' : !captured ? 'NO TAKE YET' : captured.ac ? 'TAKE · HUM ON IT!' : 'TAKE · CLEAN';
        CH.forEach(([id]) => stage.querySelector(`.fn-fader[data-ch="${id}"]`).setAttribute('transform', `translate(0 ${(246 - Math.max(0, Math.min(1, (mix.channels[id].gain + 30) / 36)) * 112).toFixed(1)})`));
        stage.classList.toggle('space', mix.channels.vox.rev > 0.05 || mix.channels.vox.echo > 0.05);
        const mine = S.slice.sessions.filter((s) => s.kind === 'finale').slice(0, 4);
        stage.querySelector('.fn-discs').innerHTML = mine.map((s, i) => `<g class="fn-disc${s.id === api.data.saved ? ' gold' : ''}${s.id === libPlaying && p.playing ? ' spin' : ''}" transform="translate(${808 + (i % 2) * 48} ${152 + Math.floor(i / 2) * 82})"><g class="fn-vinyl"><circle r="22"/><circle r="15" class="fn-groove"/><circle r="7" class="fn-label"/></g></g>`).join('');
        stage.querySelector('.fn-libtxt').textContent = mine.length ? mine.length + (mine.length === 1 ? ' MIX' : ' MIXES') : 'EMPTY';
        FN_ST.forEach((k) => stage.querySelector(`.fn-step[data-st="${k}"]`).classList.toggle('done', api.met(FN_GOAL[k])));
      }

      // ---------- Mara talks back ----------
      const bubble = h('p.its-w-bubble', { 'aria-live': 'polite' }, h('b', first + ' (talkback): '), h('span', '“' + api.def.request + '”'));
      let drag = false; let dragId = null; let held = null; let dragged = false; let downMic = false; let downX = 0;
      const say = (t) => { if (drag) { held = t; return; } bubble.lastChild.textContent = '“' + t + '”'; bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop'); };

      // 1 — room prep
      const prepFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const prepOk = () => take.dist >= 0.25 && take.dist <= 0.5 && Math.abs(take.angle) <= 45 && !take.ac;
      let prepWas = '';
      const prepCheck = () => {
        api.goal('prep', prepOk());
        const why = [];
        if (take.dist > 0.5) why.push(['far', 'the mic is far enough that the room creeps in']);
        if (take.dist < 0.25) why.push(['close', 'the mic is so close her voice booms']);
        if (Math.abs(take.angle) > 45) why.push(['turned', 'the mic isn\'t facing her']);
        if (take.ac) why.push(['hum', 'the air conditioner is humming']);
        prepFb.textContent = prepOk() ? '✓ Clear, close and quiet.' : 'Right now ' + why.map((w) => w[1]).join(', ') + '.';
        const now = prepOk() ? 'ok' : why[0][0];
        if (now !== prepWas && prepWas) say({ ok: 'That\'s me: clear, close and quiet. Patch me in!', far: 'I sound far away, like I\'m singing down a hallway.', close: 'Whoa, my voice is all boomy that close.', turned: 'Is the mic even pointing at me? I sound dull.', hum: 'Can you hear that hum? I think it\'s the air conditioner.' }[now]);
        prepWas = now;
        if (p.graph && p.graph.prep) p.play(prepBuild);
        drawPic(); unlock(); wipSoon();
      };
      const prepBuild = (ctx, t0) => Object.assign(mixer().graph([{ name: 'vox', key: 'mara', fn: A.lib.mara, pre: { mic: { dist: take.dist, angle: take.angle }, noise: take.ac } }], { channels: { vox: mixer().defaultChannel() }, reverb: mix.reverb, echo: mix.echo, comp: null, master: 0 })(ctx, t0), { prep: true });
      const distSeg = ui.seg('Mic distance', DIST.map((d) => ({ value: d, label: d + ' m' })), take.dist, (v) => { take.dist = v; prepCheck(); });
      const angSeg = ui.seg('Mic faces', [{ value: 0, label: 'Her mouth (front)' }, { value: 45, label: 'Slightly off (45°)' }, { value: 90, label: 'Her side (90°)' }, { value: 180, label: 'Behind her' }], take.angle, (v) => { take.angle = v; prepCheck(); });
      const acSeg = ui.seg('Air conditioner', [{ value: true, label: 'On' }, { value: false, label: 'Off' }], take.ac, (v) => { take.ac = v; prepCheck(); });
      const s1 = step(1, 'Prepare the Live Room', [distSeg, angSeg, acSeg,
        h('div.row', ui.playBtn('Listen to the room (loops)', p, prepBuild, { onPlay: () => { libPlaying = null; } })), prepFb]);

      // 2 — patch
      const patchFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const bay = kit.patchBay({
        outs: [{ id: 'mic', label: 'Mara\'s mic OUT', type: 'mic' }, { id: 'pre1', label: 'Preamp 1 OUT', type: 'line' }, { id: 'cueA', label: 'Cue send A OUT', type: 'cue' }],
        ins: [{ id: 'pre1in', label: 'Preamp 1 IN', type: 'mic' }, { id: 'rec1', label: 'Recorder IN 1', type: 'line' }, { id: 'hp', label: 'Headphone amp IN', type: 'cue' }, { id: 'spk', label: 'Control-room speakers IN', type: 'line' }],
        conns: lastPatch,
        onChange: (c) => patchCheck(c),
      });
      function patchCheck(c, quiet) {
        const ok = c.mic === 'pre1in' && c.pre1 === 'rec1' && c.cueA === 'hp';
        if (!quiet && ok && !api.met('patch')) say('I can hear myself in the headphones. Ready when you are!');
        else if (!quiet && c.cueA !== 'hp' && lastPatch.cueA === 'hp') say('Hey, my headphones went quiet.');
        lastPatch = Object.assign({}, c);
        api.goal('patch', ok);
        patchFb.textContent = ok ? '✓ Mic → preamp → recorder, and Mara hears herself in her headphones.' : '';
        drawPic(); unlock(); wipSoon();
      }
      const s2 = step(2, 'Patch the session', [bay.el, patchFb]);

      // 3 — take
      const takeFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const capture = () => {
        if (recording) return;
        const bpm = 92; const beat = 60 / bpm;
        const snap = { dist: take.dist, angle: take.angle, ac: take.ac };
        const rec = document.getElementById('its-rec');
        if (rec) rec.classList.add('on');
        recording = true; libPlaying = null; stage.classList.add('recording'); drawPic();
        takeFb.textContent = 'One, two, three, four… recording.';
        say('Here we go…');
        let t0Rec = 0;
        p.play((ctx, t0) => {
          t0Rec = t0;
          const click = A.src(ctx, 'click' + bpm, A.lib.click(bpm), t0);
          const g = mixer().graph([{ name: 'vox', key: 'mara', fn: A.lib.mara, pre: { mic: { dist: snap.dist, angle: snap.angle }, noise: snap.ac } }], { channels: { vox: mixer().defaultChannel() }, reverb: mix.reverb, echo: mix.echo, comp: null, master: 0 }, { loop: false })(ctx, t0 + 4 * beat);
          const out = ctx.createGain(); click.connect(out); g.out.connect(out);
          return { out, sources: [click].concat(g.sources), dur: 4 * beat + A.lib.BAR4, countIn: () => (A.ctx ? Math.floor((A.ctx.currentTime - t0Rec) / beat) + 1 : 0) };
        }, { onEnd: () => {
          if (rec) rec.classList.remove('on');
          recording = false; stage.classList.remove('recording');
          captured = snap;
          api.goal('take');
          takeFb.textContent = 'Take recorded (' + snap.dist + ' m, ' + snap.angle + '°, ' + (snap.ac ? 'hum on the take!' : 'clean') + '). You can record it again before mixing.' + (snap.ac ? ' The hum is now part of this take.' : '');
          say(snap.ac ? 'Was that hum on my take? Let\'s fix the room and go again.' : 'How was that? It felt good. Let\'s mix it!');
          drawPic(); unlock();
          keepWip(); // the take is kept the moment it is recorded, so a refresh can't lose it
        } });
      };
      const s3 = step(3, 'Record the take', [h('div.row', h('button.btn.primary', { type: 'button', id: 'its-fin-capture', onclick: capture }, '⏺ Count in and record')), takeFb]);

      // 4 — mix
      const mixFb = h('ul.its-explain', { 'aria-live': 'polite' });
      const stems = () => mixer().bandStems({ mic: { dist: captured.dist, angle: captured.angle }, noise: captured.ac });
      let mixWas = '';
      const mixCheck = () => {
        const r = finaleMixCheck(mix);
        S.clear(mixFb).append(...r.list.map((x) => h('li' + (x.ok ? '.ok' : ''), (x.ok ? '✓ ' : '· ') + x.text)));
        api.goal('mix', r.ok && Boolean(captured));
        if (p.graph && p.graph.mixing) p.graph.set(mix);
        const bad = r.list.findIndex((x) => !x.ok);
        const now = r.ok ? 'ok' : bad === 1 && r.list[1].drowned ? 'wet' : String(bad);
        if (now !== mixWas && mixWas && captured) say({ ok: 'Yes! My voice is up front, there\'s a little space, and the band\'s all there. Save it!', 0: 'I can\'t hear myself over the guitar.', 1: 'My voice sounds a bit dry and bare.', wet: 'I sound like I\'m singing in a swimming pool.', 2: 'Where did the band go?', 3: 'That\'s so squashed it doesn\'t sound like me.' }[now]);
        mixWas = now;
        drawPic(); unlock(); wipSoon();
      };
      const s4 = step(4, 'Mix it', [
        h('div.row', h('button.btn.listen', { type: 'button', id: 'its-fin-playmix', onclick: () => { if (!captured) return; libPlaying = null; p.play((ctx, t0) => Object.assign(mixer().graph(stems(), mix)(ctx, t0), { mixing: true })); } }, '▶ Play the mix (loops)'), h('button.btn.small', { type: 'button', onclick: () => p.stop() }, '■ Stop')),
        mixer().ui(mix, { names: ['vox', 'gtr', 'bass', 'drums'], fx: true, onChange: mixCheck, meter: (n) => (p.playing && p.graph && p.graph.taps && p.graph.taps[n] ? p.graph.taps[n]() : -90) }),
        h('h3', 'Mara\'s request'), mixFb]);

      // 5 + 6 — save, then play from the library
      const title = h('input', { type: 'text', id: 'its-fin-title', value: 'Mara Vale — Single (my mix)', maxlength: 60, 'aria-label': 'Mix title' });
      const saveFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const lib = h('div.its-lib-mini');
      const renderLib = () => {
        S.clear(lib);
        const mine = S.slice.sessions.filter((s) => s.kind === 'finale');
        if (!mine.length) { lib.appendChild(h('p.its-muted', 'Nothing in your library from this session yet.')); return; }
        mine.forEach((s) => lib.appendChild(h('div.its-libitem', { dataset: { session: s.id } }, h('b', s.title), h('small', new Date(s.updatedAt).toLocaleString()),
          h('button.btn.small.listen', { type: 'button', onclick: () => {
            libPlaying = s.id; p.play(mixer().sessionGraph(s)); api.goal('library');
            saveFb.textContent = 'Playing “' + s.title + '” from your library — from its saved settings.';
            say(s.id === api.data.saved ? 'That\'s my single! It sounds just like when we mixed it.' : 'Oh, an older mix. It still sounds exactly how you saved it.');
            drawPic();
          } }, '▶ Play from library'))));
      };
      let saving = false;
      const save = async () => {
        if (saving) return; // a double tap must not store the mix twice
        if (!captured || !api.met('mix')) { saveFb.textContent = 'Finish the mix first.'; return; }
        saving = true;
        const now = Date.now();
        const sess = { id: S.util.uid('fin'), kind: 'finale', title: (title.value || 'My mix').slice(0, 60), createdAt: now, updatedAt: now, source: null, song: null, mix: S.save.checkMix(S.util.clone(mix)), take: { mic: { dist: captured.dist, angle: captured.angle }, noise: captured.ac } };
        const screen = S.current;
        const admitted = await S.keepSession(sess);
        if (screen !== S.current || sl !== S.slice) return;
        if (!admitted) { saving = false; saveFb.textContent = S.LIBRARY_FULL; return; }
        api.data.saved = sess.id;
        stashWip();
        const r = await S.persist();
        if (screen !== S.current || sl !== S.slice) return;
        saveFb.textContent = r && r.ok ? '✓ Saved to your library (storage confirmed the write).' : 'Saved in this tab, but storage did not confirm the write: ' + ((r && r.reason) || 'unknown') + '.';
        const libNote = S.save.libraryNote(S.slice);
        if (libNote) { saveFb.textContent += ' ' + libNote; ui.toast(libNote, 'warn'); }
        saving = false;
        api.goal('save');
        say('It\'s in the library? Play it for me!');
        renderLib(); drawPic();
      };
      const s5 = step(5, 'Save and play back', [h('label', 'Title ', title), h('div.row', h('button.btn.primary', { type: 'button', id: 'its-fin-save', onclick: save }, '💾 Save to my library')), saveFb, h('h3', 'Your library'), lib]);

      // ---------- stations: each step unlocks the next ----------
      const sections = { room: s1, patch: s2, take: s3, mix: s4, lib: s5 };
      const panel = h('div.its-w-panel.its-finale', Object.values(sections));
      const stBtns = {};
      let at = 'room';
      const isOpen = (k) => ({ room: true, patch: api.met('prep'), take: api.met('prep') && api.met('patch'), mix: api.met('prep') && api.met('patch') && Boolean(captured), lib: api.met('prep') && api.met('patch') && Boolean(captured) && api.met('mix') }[k]);
      function goTo(k) {
        if (!isOpen(k)) { S.clear(bennyBox).appendChild(ui.say('benny', 'One step at a time: finish ' + FN_NAME[FN_ST[FN_ST.indexOf(k) - 1]] + ' first.')); return; }
        at = k;
        eng.style.transform = `translate(${FN_ENG[k] - 36}px, ${302 - 113}px)`;
        eng.classList.remove('walk'); void eng.getBoundingClientRect(); eng.classList.add('walk');
        Object.entries(stBtns).forEach(([id, b]) => b.setAttribute('aria-pressed', String(id === k)));
        Object.entries(sections).forEach(([id, s]) => { s.hidden = id !== k; });
        stage.querySelectorAll('.fn-step').forEach((t) => t.classList.toggle('here', t.dataset.st === k));
      }
      // The first time a step is done, walk on to the next place (after a beat, so Mara's line can be read).
      // The mix never walks on by itself: a fader may still be under the player's finger.
      const NEXT = { room: ['prep', 'patch'], patch: ['patch', 'take'], take: ['take', 'mix'] };
      const walked = new Set();
      let walkTimer = 0;
      function unlock() {
        FN_ST.forEach((k) => { if (stBtns[k]) { stBtns[k].disabled = !isOpen(k); stBtns[k].classList.toggle('its-pulse', k === 'lib' && isOpen('lib') && !api.met('save')); } });
        if (!isOpen(at)) goTo(FN_ST.filter(isOpen).pop());
        const nx = NEXT[at];
        if (nx && api.met(nx[0]) && !walked.has(nx[0]) && isOpen(nx[1])) {
          walked.add(nx[0]); const from = at;
          clearTimeout(walkTimer);
          walkTimer = setTimeout(() => { if (at === from && !drag && isOpen(nx[1])) goTo(nx[1]); }, 900);
        }
      }
      const LABEL = { room: '🎤 Room', patch: '🔌 Patch', take: '⏺ Take', mix: '🎚️ Mix', lib: '📀 Library' };
      const stationBar = h('nav.its-w-stations.five', { 'aria-label': 'Places in the session' },
        FN_ST.map((k) => (stBtns[k] = h('button.btn', { type: 'button', id: 'its-st-' + k, dataset: { station: k }, onclick: () => goTo(k) }, LABEL[k]))));

      // ---------- in the live room: drag the stand, tap the mic, tap the air conditioner ----------
      const toSvg = (e) => { const pt = stage.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; return pt.matrixTransform(stage.getScreenCTM().inverse()); };
      const setDist = (d) => { if (d === take.dist) return; take.dist = d; distSeg.set(d); prepCheck(); };
      const nearestDist = (x) => DIST.reduce((best, d) => (Math.abs(MX + DIST_X[d] - x) < Math.abs(MX + DIST_X[best] - x) ? d : best), DIST[0]);
      let grab = 0; // where on the stand it was taken hold of
      stage.addEventListener('touchstart', (e) => { if (drag || (e.target.closest && e.target.closest('.fn-stand'))) e.preventDefault(); }, { passive: false });
      stage.addEventListener('pointerdown', (e) => {
        if (e.button > 0) return; // right-click or pen barrel never starts a drag
        if (drag || !e.target.closest('.fn-stand')) return;
        drag = true; dragId = e.pointerId; dragged = false; downMic = Boolean(e.target.closest('.fn-mic')); downX = e.clientX; grab = toSvg(e).x - (MX + DIST_X[take.dist]);
        if (at !== 'room') goTo('room'); // the stand's controls live in the room
        stage.classList.add('dragging');
        try { stage.setPointerCapture(e.pointerId); } catch (err) { /* capture is optional */ }
        e.preventDefault();
      });
      stage.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== dragId) return;
        if (Math.abs(e.clientX - downX) > 6) dragged = true; // a slide, even within one snap zone, is not a tap
        if (!dragged) return; // a tap turns the mic; it never moves the stand
        const d = nearestDist(toSvg(e).x - grab);
        if (d !== take.dist) setDist(d);
      });
      const endDrag = (e) => {
        if (!drag || (e && e.pointerId !== dragId)) return;
        drag = false; stage.classList.remove('dragging');
        // A tap (no slide) on the stand walks to the room; on the mic it also turns the mic. The stand has pointer
        // capture, so the browser's click lands on the picture, not the mic: handle the tap here instead.
        if (!dragged && e && e.type === 'pointerup') {
          if (downMic) { const a = ANGLES[(ANGLES.indexOf(take.angle) + 1) % ANGLES.length]; take.angle = a; angSeg.set(a); prepCheck(); }
        }
        if (held) { const t = held; held = null; say(t); }
        unlock();
      };
      stage.addEventListener('pointercancel', endDrag);
      window.addEventListener('pointerup', endDrag);
      stage.addEventListener('click', (e) => {
        if (e.target.closest('.fn-stand')) return; // handled on pointerup
        if (e.target.closest('.fn-ac')) { if (at !== 'room') goTo('room'); take.ac = !take.ac; acSeg.set(take.ac); prepCheck(); return; }
        const hit = e.target.closest('.its-w-hit'); if (hit) goTo(hit.dataset.station);
      });
      stage.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
        const i = FN_ST.indexOf(at);
        if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); goTo(FN_ST[i - 1]); }
        else if (e.key === 'ArrowRight' && i < FN_ST.length - 1) { e.preventDefault(); goTo(FN_ST[i + 1]); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const f = sections[at].querySelector('button:not([disabled]), input'); if (f) f.focus(); }
      });

      // ---------- Benny points at the next useful thing ----------
      const bennyBox = h('div.its-w-benny', { 'aria-live': 'polite' });
      let tipTimer = 0;
      const tip = () => {
        if (!api.met('prep')) return { st: 'room', text: 'Start in the live room. Drag the mic stand to about a quarter or half a metre, tap the mic until it faces her, and tap the air conditioner off.' };
        if (!api.met('patch')) return { st: 'patch', text: 'At the patch bay: Mara\'s mic → Preamp 1 IN, Preamp 1 OUT → Recorder IN 1, and Cue send A → Headphone amp so she can hear herself.' };
        if (!captured) return { st: 'take', text: 'At the recorder, press Count in and record. Mara starts singing after four clicks.' };
        if (!api.met('mix')) return { st: 'mix', text: 'At the desk, play the mix and read Mara\'s request: voice up front, a little reverb or echo, and the whole band in.' };
        if (!api.met('save')) return { st: 'lib', text: 'That mix is the one. Give it a title and save it to your library.' };
        if (!api.met('library')) return { st: 'lib', text: 'Now play it from your library. It plays from its own saved settings.' };
        return { st: null, text: 'Room, patch, take, mix, library: the whole session. Wrap it up!' };
      };
      const benny = h('button.btn', { type: 'button', id: 'its-benny', onclick: () => {
        const t = tip();
        S.clear(bennyBox).appendChild(ui.say('benny', t.text));
        Object.values(stBtns).forEach((b) => b.classList.remove('its-pulse'));
        clearTimeout(tipTimer);
        if (t.st) {
          stBtns[t.st].classList.add('its-pulse');
          pointer.setAttribute('transform', `translate(${t.st === 'room' ? standX() : FN_C[t.st]} 170)`);
          pointer.setAttribute('opacity', '1');
          tipTimer = setTimeout(() => pointer.setAttribute('opacity', '0'), 3500);
        }
      } }, '💬 Benny, what should I look at?');
      ui.onLeave(() => { window.removeEventListener('pointerup', endDrag); clearTimeout(tipTimer); clearTimeout(walkTimer); });
      const cnt = stage.querySelector('.fn-cnt');
      ui.live(() => {
        stage.classList.toggle('rolling', p.playing);
        // Another sound (Listen to the room, Play the mix) replaced the take before it ended: onEnd never comes.
        if (recording && !(p.playing && p.graph && p.graph.countIn)) {
          recording = false; stage.classList.remove('recording');
          const rl = document.getElementById('its-rec'); if (rl) rl.classList.remove('on');
          takeFb.textContent = 'The take stopped before the end, so it was not kept. Press Count in and record to go again.';
          drawPic();
        }
        const n = recording && p.graph && p.graph.countIn ? p.graph.countIn() : 0;
        cnt.textContent = n >= 1 && n <= 4 ? n + '…' : recording && n > 4 ? '● LIVE' : '';
        const spin = stage.querySelector('.fn-disc.spin');
        if (spin && !(p.playing && libPlaying)) drawPic();
        else if (!spin && p.playing && libPlaying) drawPic();
      });

      api.el.appendChild(h('div.its-world', { id: 'its-world' },
        bubble,
        h('div.its-w-stagewrap', stage),
        h('div.row.its-w-controls', benny),
        stationBar, bennyBox, panel));
      if (restored) {
        patchCheck(lastPatch, true);
        api.goal('take');
        takeFb.textContent = 'Your take from before is still here (' + captured.dist + ' m, ' + captured.angle + '°, ' + (captured.ac ? 'hum on the take' : 'clean') + '). You can record it again before mixing.';
        mixCheck();
        if (api.data.saved) api.goal('save');
      }
      prepCheck(); renderLib();
      if (restored) {
        ['prep', 'patch', 'take'].forEach((g) => { if (api.met(g)) walked.add(g); });
        goTo(FN_ST.filter(isOpen).pop());
        say('Welcome back! My take is still on the recorder, and your settings are where you left them.');
      } else goTo('room');
      unlock();
      api._mixCheck = mixCheck;
      const obs = new MutationObserver(() => { if (!s4.hidden && captured && !s4.dataset.init) { s4.dataset.init = '1'; mixCheck(); } });
      obs.observe(s4, { attributes: true });
      ui.onLeave(() => obs.disconnect());
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

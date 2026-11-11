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
    const upFront = v.gain - g.gain >= 0 || Math.abs(v.pan - g.pan) >= 0.5 || (g.eqGain <= -3 && (g.eqFreq === 1000 || g.eqFreq === 2000));
    out.push({ ok: upFront, text: upFront ? 'Voice up front: the vocal cuts through the guitar.' : 'Voice up front: the guitar is covering the vocal — use level, pan or EQ.' });
    const space = v.rev > 0.05 || v.echo > 0.05;
    const drowned = v.rev > 0.6 || (v.echo > 0.5 && mix.echo.feedback > 0.6);
    out.push({ ok: space && !drowned, text: !space ? 'A bit of space: send some reverb or echo to the vocal.' : drowned ? 'A bit of space: that\'s a lot — the vocal is getting washed out.' : 'A bit of space: there\'s air around the voice without drowning it.' });
    const full = ['gtr', 'bass', 'drums'].every((n) => !c[n].mute && c[n].gain >= -15);
    out.push({ ok: full, text: full ? 'Band sounds full: guitar, bass and drums are all there.' : 'Band sounds full: one of the band parts is muted or very quiet.' });
    const squashed = mix.comp && mix.comp.ratio > 8;
    if (mix.comp) out.push({ ok: !squashed, text: squashed ? 'Compression: a ratio that high flattens Mara\'s phrasing.' : 'Compression: the vocal is evened out gently.' });
    return { ok: out.every((x) => x.ok), list: out };
  };
  S.finaleMixCheck = finaleMixCheck;

  S.defineJob({
    id: 'finale', room: 'control', artist: 'mara', title: 'The Session Finale',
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
      'Try recording a take with the hum still on, then compare. You can re-record before you mix.',
    ],
    learned: ['A session runs **room → patch → take → mix**.', 'Problems fixed early don\'t need fixing later.', 'A finished mix is saved with its **own settings**, so it plays back exactly the same.'],
    thanks: 'That\'s my single. I\'m going to play it all the way home.',
    mount(api) {
      const take = { dist: 1, angle: 90, ac: true };
      let captured = null;
      const mix = mixer().defaultMix(['vox', 'gtr', 'bass', 'drums']);
      Object.assign(mix.channels.gtr, { gain: 2 });
      Object.assign(mix.channels.vox, { gain: -2 });
      const p = api.player('fin');
      const panel = h('div.its-panel.its-finale');
      api.el.appendChild(panel);
      const step = (n, title, body) => h('section.its-fstep', { dataset: { step: n } }, h('h2', n + ' · ' + title), body);

      // 1 — room prep
      const prepFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const prepOk = () => take.dist >= 0.25 && take.dist <= 0.5 && Math.abs(take.angle) <= 45 && !take.ac;
      const prepCheck = () => {
        api.goal('prep', prepOk());
        const why = [];
        if (take.dist > 0.5) why.push('the mic is far enough that the room creeps in');
        if (take.dist < 0.25) why.push('the mic is so close her voice booms');
        if (Math.abs(take.angle) > 45) why.push('the mic isn\'t facing her');
        if (take.ac) why.push('the air conditioner is humming');
        prepFb.textContent = prepOk() ? '✓ Clear, close and quiet.' : 'Right now ' + why.join(', ') + '.';
        if (p.graph && p.graph.prep) p.play(prepBuild);
        unlock();
      };
      const prepBuild = (ctx, t0) => Object.assign(mixer().graph([{ name: 'vox', key: 'mara', fn: A.lib.mara, pre: { mic: { dist: take.dist, angle: take.angle }, noise: take.ac } }], { channels: { vox: mixer().defaultChannel() }, reverb: mix.reverb, echo: mix.echo, comp: null, master: 0 })(ctx, t0), { prep: true });
      const s1 = step(1, 'Prepare the Live Room', [
        ui.seg('Mic distance', [0.1, 0.25, 0.5, 1, 2].map((d) => ({ value: d, label: d + ' m' })), take.dist, (v) => { take.dist = v; prepCheck(); }),
        ui.seg('Mic faces', [{ value: 0, label: 'Her mouth (front)' }, { value: 45, label: 'Slightly off (45°)' }, { value: 90, label: 'Her side (90°)' }, { value: 180, label: 'Behind her' }], take.angle, (v) => { take.angle = v; prepCheck(); }),
        ui.seg('Air conditioner', [{ value: true, label: 'On' }, { value: false, label: 'Off' }], take.ac, (v) => { take.ac = v; prepCheck(); }),
        h('div.row', ui.playBtn('Listen to the room (loops)', p, prepBuild)), prepFb]);

      // 2 — patch
      const patchFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const bay = kit.patchBay({
        outs: [{ id: 'mic', label: 'Mara\'s mic OUT', type: 'mic' }, { id: 'pre1', label: 'Preamp 1 OUT', type: 'line' }, { id: 'cueA', label: 'Cue send A OUT', type: 'cue' }],
        ins: [{ id: 'pre1in', label: 'Preamp 1 IN', type: 'mic' }, { id: 'rec1', label: 'Recorder IN 1', type: 'line' }, { id: 'hp', label: 'Headphone amp IN', type: 'cue' }, { id: 'spk', label: 'Control-room speakers IN', type: 'line' }],
        onChange(c) {
          const ok = c.mic === 'pre1in' && c.pre1 === 'rec1' && c.cueA === 'hp';
          api.goal('patch', ok);
          patchFb.textContent = ok ? '✓ Mic → preamp → recorder, and Mara hears herself in her headphones.' : '';
          unlock();
        },
      });
      const s2 = step(2, 'Patch the session', [bay.el, patchFb]);

      // 3 — take
      const takeFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const capture = () => {
        const bpm = 92; const beat = 60 / bpm;
        const snap = { dist: take.dist, angle: take.angle, ac: take.ac };
        const rec = document.getElementById('its-rec');
        if (rec) rec.classList.add('on');
        takeFb.textContent = 'One, two, three, four… recording.';
        p.play((ctx, t0) => {
          const click = A.src(ctx, 'click' + bpm, A.lib.click(bpm), t0);
          const g = mixer().graph([{ name: 'vox', key: 'mara', fn: A.lib.mara, pre: { mic: { dist: snap.dist, angle: snap.angle }, noise: snap.ac } }], { channels: { vox: mixer().defaultChannel() }, reverb: mix.reverb, echo: mix.echo, comp: null, master: 0 }, { loop: false })(ctx, t0 + 4 * beat);
          const out = ctx.createGain(); click.connect(out); g.out.connect(out);
          return { out, sources: [click].concat(g.sources), dur: 4 * beat + A.lib.BAR4 };
        }, { onEnd: () => {
          if (rec) rec.classList.remove('on');
          captured = snap;
          api.goal('take');
          takeFb.textContent = 'Take recorded (' + snap.dist + ' m, ' + snap.angle + '°, ' + (snap.ac ? 'hum on the take!' : 'clean') + '). You can record it again before mixing.' + (snap.ac ? ' The hum is now part of this take.' : '');
          unlock();
        } });
      };
      const s3 = step(3, 'Record the take', [h('div.row', h('button.btn.primary', { type: 'button', id: 'its-fin-capture', onclick: capture }, '⏺ Count in and record')), takeFb]);

      // 4 — mix
      const mixFb = h('ul.its-explain', { 'aria-live': 'polite' });
      const stems = () => mixer().bandStems({ mic: { dist: captured.dist, angle: captured.angle }, noise: captured.ac });
      const mixCheck = () => {
        const r = finaleMixCheck(mix);
        S.clear(mixFb).append(...r.list.map((x) => h('li' + (x.ok ? '.ok' : ''), (x.ok ? '✓ ' : '· ') + x.text)));
        api.goal('mix', r.ok && Boolean(captured));
        if (p.graph && p.graph.mixing) p.graph.set(mix);
        unlock();
      };
      const s4 = step(4, 'Mix it', [
        h('div.row', h('button.btn.listen', { type: 'button', id: 'its-fin-playmix', onclick: () => p.play((ctx, t0) => Object.assign(mixer().graph(stems(), mix)(ctx, t0), { mixing: true })) }, '▶ Play the mix (loops)'), h('button.btn.small', { type: 'button', onclick: () => p.stop() }, '■ Stop')),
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
          h('button.btn.small.listen', { type: 'button', onclick: () => { p.play(mixer().sessionGraph(s)); api.goal('library'); saveFb.textContent = 'Playing “' + s.title + '” from your library — from its saved settings.'; } }, '▶ Play from library'))));
      };
      const save = async () => {
        if (!captured || !api.met('mix')) { saveFb.textContent = 'Finish the mix first.'; return; }
        const now = Date.now();
        const sess = { id: S.util.uid('fin'), kind: 'finale', title: (title.value || 'My mix').slice(0, 60), createdAt: now, updatedAt: now, source: null, song: null, mix: S.save.checkMix(S.util.clone(mix)), take: { mic: { dist: captured.dist, angle: captured.angle }, noise: captured.ac } };
        S.slice.sessions.unshift(sess);
        S.slice.sessions = S.slice.sessions.slice(0, 40);
        api.data.saved = sess.id;
        const r = await S.persist();
        saveFb.textContent = r && r.ok ? '✓ Saved to your library (storage confirmed the write).' : 'Saved in this tab, but storage did not confirm the write: ' + ((r && r.reason) || 'unknown') + '.';
        api.goal('save');
        renderLib();
      };
      const s5 = step(5, 'Save and play back', [h('label', 'Title ', title), h('div.row', h('button.btn.primary', { type: 'button', id: 'its-fin-save', onclick: save }, '💾 Save to my library')), saveFb, h('h3', 'Your library'), lib]);

      const sections = [s1, s2, s3, s4, s5];
      function unlock() {
        s2.hidden = !api.met('prep');
        s3.hidden = s2.hidden || !api.met('patch');
        s4.hidden = s3.hidden || !captured;
        s5.hidden = s4.hidden || !api.met('mix');
      }
      panel.append(...sections);
      prepCheck(); renderLib(); unlock();
      api._mixCheck = mixCheck;
      const obs = new MutationObserver(() => { if (!s4.hidden && captured && !s4.dataset.init) { s4.dataset.init = '1'; mixCheck(); } });
      obs.observe(s4, { attributes: true });
      ui.onLeave(() => obs.disconnect());
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

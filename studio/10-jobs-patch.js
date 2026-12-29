/* In the Studio — Patch Wall jobs: the first session, Where's the Sound?, Cable Crew. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h } = S;
  const A = S.audio;
  const ui = S.ui;
  const kit = S.kit;

  const gainNode = (ctx, v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const tapIf = (ctx, node) => (ctx === A.ctx ? A.tap(node) : () => -90);

  // ===========================================================================
  // FIRST SESSION — "I can see the meter moving, but I can't hear myself"
  // ===========================================================================
  S.defineJob({
    id: 'first', room: 'patch', artist: 'juniper', title: 'First session: "I can\'t hear myself"', nextJob: 'cable', scene: true,
    request: 'I can see the meter moving, but I can\'t hear myself in my headphones.',
    goals: [
      { id: 'audition', text: 'Listen to Juniper\'s take at the recorder' },
      { id: 'phones', text: 'Put on Juniper\'s spare headphones to hear what she hears' },
      { id: 'trace', text: 'Find where her headphone feed stops at the patch wall' },
      { id: 'patch', text: 'Patch the missing monitor cable' },
      { id: 'same', text: 'Check at the recorder that the take didn\'t change' },
      { id: 'toggle', text: 'Unplug the cue cable and plug it back in to hear why the fix works' },
    ],
    hints: [
      'Roll the take, then walk to the **recorder** and listen. The needle moves: the take is recording fine.',
      'Walk to **Juniper** and put on her spare headphones. Silence.',
      'At the **patch wall**, every socket has a light. **Cue send A** is lit; the **Headphone amp IN** is dark. Nothing joins them.',
      'Drag the triangle ▲ **Cue send A OUT** cable to the triangle ▲ **Headphone amp IN** (or tap one, then the other).',
    ],
    reed: [
      'Two separate feeds leave the same channel. The **record feed** goes to the recorder. The **cue feed** (a "send") goes to the performer\'s headphones. You can change one without touching the other.',
      'The recorder fingerprint is a number worked out from thousands of points along the recorded take. If the recording changed, the fingerprint would almost surely change too.',
      'When you unplug the cue cable, the take still records perfectly. Only the singer loses her monitor. That\'s why "the meter is moving" didn\'t mean "she can hear it".',
    ],
    learned: ['A channel can feed **two places at once**: the recorder and a headphone (cue) mix.', 'Follow the **lights** stage by stage to find where sound stops.', 'Fixing the monitor feed doesn\'t change the **recorded take**.'],
    thanks: 'Oh, there I am! That\'s so much better. Thanks, engineer!',
    mount(api) {
      const state = { conns: { pre1: 'rec1' }, listen: 'rec' };
      let unpluggedAfterFix = false;
      let firstFix = false;
      let world = null;
      const cueOn = () => state.conns.cueA === 'hp';
      const recOn = () => state.conns.pre1 === 'rec1';
      const build = (forRecorderOnly) => (ctx, t0) => {
        const src = A.src(ctx, 'juniper', A.lib.juniper, t0, { loop: !forRecorderOnly });
        const pre = gainNode(ctx, 1.3); const ch = gainNode(ctx, 1); const rec = gainNode(ctx, recOn() ? 1 : 0);
        const cue = gainNode(ctx, 1); const patch = gainNode(ctx, cueOn() ? 1 : 0); const hp = gainNode(ctx, 1);
        src.connect(pre); pre.connect(ch); ch.connect(rec); ch.connect(cue); cue.connect(patch); patch.connect(hp);
        if (forRecorderOnly) return { out: rec, sources: [src], dur: src.buffer.duration };
        const out = ctx.createGain(); const sc = gainNode(ctx, 1); const sh = gainNode(ctx, 0);
        rec.connect(sc); hp.connect(sh); sc.connect(out); sh.connect(out);
        const g = {
          out, sources: [src], dur: 600,
          taps: { mic: tapIf(ctx, src), pre: tapIf(ctx, pre), ch: tapIf(ctx, ch), rec: tapIf(ctx, rec), cue: tapIf(ctx, cue), hp: tapIf(ctx, hp) },
          set() {
            const now = ctx.currentTime;
            rec.gain.setTargetAtTime(recOn() ? 1 : 0, now, 0.01);
            patch.gain.setTargetAtTime(cueOn() ? 1 : 0, now, 0.01);
            sc.gain.setTargetAtTime(state.listen === 'rec' ? 1 : 0, now, 0.01);
            sh.gain.setTargetAtTime(state.listen === 'hp' ? 1 : 0, now, 0.01);
          },
        };
        g.set();
        return g;
      };
      const taps = () => (world && world.player.playing && world.player.graph ? world.player.graph.taps : null);

      // Fingerprint of the recorded take (offline render of the recorder feed only), shown at the recorder.
      const fpOut = h('p.its-fingerprint', { id: 'its-fp', 'aria-live': 'polite' }, 'Take fingerprint: measuring…');
      let seq = 0;
      const screen = S.current;
      const failed = () => { fpOut.textContent = 'Could not measure the take. Try again.'; };
      async function fingerprint() { const buf = await A.render(build(true), A.data('juniper', 44100, A.lib.juniper).length / 44100, 44100); return A.fingerprint(buf); }
      const baseline = fingerprint().catch(() => null);
      baseline.then(fp => {
        if (screen !== S.current || seq) return;
        if (fp === null) failed();
        else fpOut.textContent = 'Take fingerprint before any repair: ' + fp.slice(0, 12);
      });
      async function checkSame() {
        const mine = ++seq;
        api.goal('same', false);
        fpOut.textContent = 'Take fingerprint: measuring…';
        const [baseFp, fp] = await Promise.all([baseline, fingerprint().catch(() => null)]);
        if (screen !== S.current || mine !== seq) return;
        if (baseFp === null || fp === null) { failed(); api.goal('same', false); return; }
        const same = fp === baseFp;
        fpOut.textContent = 'Take fingerprint now: ' + fp.slice(0, 12) + (same ? ' — identical ✓ The recording didn\'t change.' : ' — different! The recorder feed was changed.');
        fpOut.classList.toggle('bad', !same);
        api.goal('same', same && cueOn());
      }

      const bay = kit.patchBay({
        outs: [{ id: 'pre1', label: 'Preamp 1 OUT', type: 'line' }, { id: 'cueA', label: 'Cue send A OUT', type: 'cue' }],
        ins: [{ id: 'rec1', label: 'Recorder IN 1', type: 'line' }, { id: 'hp', label: 'Headphone amp IN', type: 'cue' }, { id: 'spk', label: 'Control-room speakers IN', type: 'line' }],
        conns: state.conns,
        level: (id) => { const t = taps(); return !t ? -90 : id === 'pre1' ? t.pre() : id === 'cueA' ? t.cue() : -90; },
        onInspect(id, dir, how) {
          if (api.met('trace') || !api.met('phones') || !(id === 'cueA' || id === 'hp')) return;
          if (!how && !(world && world.player.playing)) return;
          api.goal('trace');
          world.say('So the sound gets as far as the cue send… and stops?');
          api.say('benny', 'You found it. **Cue send A** is lit, the **Headphone amp IN** is dark: nothing joins them. Plug them together.');
        },
        onChange(conns, ev) {
          state.conns = conns;
          if (world && world.player.graph) world.player.graph.set();
          if (ev.kind === 'connect' && ev.out === 'cueA' && ev.in === 'hp') {
            api.goal('trace');
            world.say('Oh! There I am! I can hear myself now.');
            if (!firstFix) { firstFix = true; api.goal('patch'); }
            else if (unpluggedAfterFix) { api.goal('toggle'); api.say('benny', 'Out — she\'s gone. In — she\'s back. And the recorder never noticed. That\'s two separate feeds.'); }
          }
          if (ev.kind === 'unplug' && ev.out === 'cueA' && firstFix) { unpluggedAfterFix = true; world.say('Hey — I\'m gone again!'); }
          if (ev.kind === 'unplug' && ev.out === 'pre1') { world.say('The recorder light just went out!'); api.say('benny', 'Careful — that\'s the **record** feed. Without it, nothing reaches the recorder. Plug it back into Recorder IN 1.'); }
          if (firstFix) checkSame();
        },
      });
      world = S.world(api, {
        performer: 'juniper', prop: 'mic', line: 'Roll the take and I\'ll sing. The recorder\'s needle moves… but my headphones stay silent.',
        build: build(false), state, bayEl: bay.el, recorderExtra: fpOut,
        onListen(point) {
          if (point === 'rec') { api.goal('audition'); if (!api.met('patch')) world.say('That\'s my take on the recorder — see the needle?'); }
          if (point === 'hp') { api.goal('phones'); world.say(cueOn() ? 'Now you hear what I hear. Much better!' : 'See? Nothing in here at all.'); }
        },
        tip() {
          if (!world.player.playing) return { text: 'Roll the take first. Juniper sings, and the whole room comes alive.', station: null };
          if (!api.met('audition')) return { text: 'Walk to the **recorder** and listen. Watch the needle: is the take arriving?', station: 'rec' };
          if (!api.met('phones')) return { text: 'Now go to **Juniper** and put on her spare headphones. What does she hear?', station: 'booth' };
          if (!api.met('trace')) return { text: 'Head to the **patch wall**. Every socket has a light. Follow her feed: which light is lit, and which is dark?', station: 'patch' };
          if (!api.met('patch')) return { text: 'Pick up the triangle ▲ **Cue send A** cable and plug it into the triangle ▲ **Headphone amp IN**.', station: 'patch' };
          if (!api.met('same')) return { text: 'Check the **recorder**: did fixing her headphones change the take?', station: 'rec' };
          if (!api.met('toggle')) return { text: 'Try this: **unplug** the cue cable, listen, then plug it back in. Watch which lights change.', station: 'patch' };
          return { text: 'That\'s the whole repair. Wrap the session when you\'re ready.', station: null };
        },
      });
    },
  });

  // ===========================================================================
  // WHERE'S THE SOUND? — find the muted, disconnected or misrouted stage
  // ===========================================================================
  const FAULT_ORDERS = [['mute', 'cable', 'route'], ['route', 'mute', 'cable'], ['cable', 'route', 'mute']];
  const ROUND_SRC = [
    { key: 'drums', fn: (sr) => A.lib.drums(sr), name: 'Snare and kick mics' },
    { key: 'bass', fn: (sr) => A.lib.bass(sr), name: 'Bass DI' },
    { key: 'juniper', fn: (sr) => A.lib.juniper(sr), name: 'Vocal mic' },
  ];
  S.defineJob({
    id: 'where', room: 'patch', artist: 'kit', title: 'Where\'s the Sound?', variants: 3, scene: true,
    request: 'Three of our channels aren\'t making it to the recorder. Can you find where each one stops?',
    goals: [{ id: 'r1', text: 'Round 1: find and fix the broken stage' }, { id: 'r2', text: 'Round 2: find and fix the broken stage' }, { id: 'r3', text: 'Round 3: find and fix the broken stage' }],
    hints: [
      'Play the channel and watch the four lights along the top: **Source → Input → Channel → Output**. The first dark light is where the sound stops.',
      'Walk along the path and **Listen here** at each stage. If you hear it at one stage and not the next, the fault is in that next stage.',
      'The fixes are on the equipment: a **plug** hanging out of the wall box, a red **MUTE** button, or an **output switch** pointing at Bus 3.',
    ],
    reed: [
      'Engineers call this **signal flow**. Sound always travels in one order, so you can split the problem in half: check the middle, then the half that\'s broken.',
      'A **muted** channel still gets signal at its input, so the input meter moves. A **misrouted** channel looks fine until the output, then goes somewhere you\'re not listening.',
    ],
    learned: ['Sound flows **source → input → channel → output**.', 'Meters and **soloed listening points** show where a signal stops.', 'Three classic faults: **disconnected**, **muted**, **misrouted**.'],
    thanks: 'All three channels on the recorder. That\'s detective work!',
    mount(api) {
      const order = FAULT_ORDERS[api.variant % 3];
      let round = 0;
      const box = h('div.its-trace-round');
      api.el.appendChild(box);
      const LINES = [
        'Drums first. The kit is banging away out there, but the recorder\'s getting nothing. Can you walk the path and find where it stops?',
        'Now the bass. Same story: it\'s playing, but nothing reaches the recorder.',
        'Last one: Juniper\'s vocal mic. She\'s singing, and still nothing on the recorder.',
      ];
      function startRound() {
        const fault = order[round];
        const faultStage = { cable: 'in', mute: 'ch', route: 'out' }[fault];
        const st = { cable: fault !== 'cable', mute: fault === 'mute', route: fault === 'route' ? 'bus3' : 'rec', listen: 'src', marked: null, fault };
        let done = false;
        S.clear(box);
        const srcDef = ROUND_SRC[round];
        const build = (ctx, t0) => {
          const src = A.src(ctx, srcDef.key, srcDef.fn, t0, { loop: true });
          const cable = gainNode(ctx, 1); const pre = gainNode(ctx, 1.2); const mute = gainNode(ctx, 1); const fader = gainNode(ctx, 0.9); const toRec = gainNode(ctx, 1);
          src.connect(cable); cable.connect(pre); pre.connect(mute); mute.connect(fader); fader.connect(toRec);
          const out = ctx.createGain();
          const sel = { src: gainNode(ctx, 0), in: gainNode(ctx, 0), ch: gainNode(ctx, 0), out: gainNode(ctx, 0) };
          src.connect(sel.src); pre.connect(sel.in); fader.connect(sel.ch); toRec.connect(sel.out);
          Object.values(sel).forEach((g) => g.connect(out));
          const g = {
            out, sources: [src], dur: 600,
            taps: { src: tapIf(ctx, src), in: tapIf(ctx, pre), ch: tapIf(ctx, fader), out: tapIf(ctx, toRec) },
            set() {
              const now = ctx.currentTime;
              cable.gain.setTargetAtTime(st.cable ? 1 : 0, now, 0.01);
              mute.gain.setTargetAtTime(st.mute ? 0 : 1, now, 0.01);
              toRec.gain.setTargetAtTime(st.route === 'rec' ? 1 : 0, now, 0.01);
              Object.entries(sel).forEach(([k, gg]) => gg.gain.setTargetAtTime(st.listen === k ? 1 : 0, now, 0.01));
            },
          };
          g.set();
          return g;
        };
        const names = { src: 'the source', in: 'the input', ch: 'the channel', out: 'the output' };
        const flowing = () => st.cable && !st.mute && st.route === 'rec';
        let w = null;
        const sync = () => { if (w.player.graph) w.player.graph.set(); check(); };
        function check() {
          if (done) return;
          if (flowing() && st.marked) {
            done = true;
            api.goal('r' + (round + 1));
            w.feedback('✓ Fixed. The OUTPUT light is on and ' + srcDef.name.toLowerCase() + ' reaches the recorder.');
            w.say(['There it is on the recorder! Nice tracking.', 'Bass is on the recorder. You\'re quick at this.', 'All three channels on the recorder. That\'s detective work!'][round]);
            next.hidden = round >= 2;
          } else if (flowing() && !st.marked) w.feedback('It\'s flowing again! Now tag the stage that was broken (⚑) so the session notes are right.');
        }
        w = S.traceWorld(api, {
          source: { key: srcDef.key, name: srcDef.name },
          line: LINES[round],
          build, state: st,
          onListen(k) {
            if (w) w.feedback('Listening at ' + names[k] + '. Is the sound there? Watch the light above it too.');
          },
          fix(kind) {
            if (kind === 'cable') st.cable = !st.cable;
            else if (kind === 'mute') st.mute = !st.mute;
            else st.route = st.route === 'rec' ? 'bus3' : 'rec';
            const broke = (kind === 'cable' && !st.cable) || (kind === 'mute' && st.mute) || (kind === 'route' && st.route !== 'rec');
            if (broke) w.feedback({ cable: 'You pulled the input cable out. Everything after the wall box goes quiet.', mute: 'You muted the channel. Its input still gets sound, but nothing leaves the strip.', route: 'You sent the channel to Bus 3. It flows, but nobody is recording Bus 3.' }[kind]);
            sync();
          },
          tag(k) {
            if (k === faultStage) { st.marked = k; w.feedback('✓ Yes: the sound stops at ' + names[k] + '. ' + (flowing() ? '' : 'Now fix it right there on the equipment.')); }
            else if (k === 'src') w.feedback('The source has sound (its light comes on). Look further along the path.');
            else w.feedback('Listen at ' + names[k] + ' first. If you can hear it there, the problem is later in the path. If you can\'t, check the stage before.');
            check();
          },
          tip(playing) {
            if (done) return { text: round < 2 ? 'Fixed and tagged. On to the **next channel**.' : 'All three channels fixed. Wrap the session when you\'re ready.', station: null };
            if (!playing) return { text: 'Press **Play this channel** and watch the four lights along the top: **Source → Input → Channel → Output**.', station: 'src' };
            if (!st.marked) {
              const firstDark = ['in', 'ch', 'out'].find((k) => !w.lit(k));
              if (!firstDark) return { text: 'All four lights are on. The sound is flowing; tag the stage that was broken.', station: faultStage };
              const prev = { in: 'Source', ch: 'Input', out: 'Channel' }[firstDark];
              return { text: 'The **' + prev + '** light is on, but **' + names[firstDark].replace('the ', '') + '** is dark. Walk there, listen, and tag it.', station: firstDark };
            }
            return { text: { cable: 'The plug is hanging out of the **wall box**. Tap it to plug it back in.', mute: 'The red **MUTE** button on the channel strip is on. Tap it to unmute.', route: 'The **output switch** points at Bus 3. Flip it to REC.' }[fault], station: faultStage };
          },
        });
        const next = h('button.btn.primary', { type: 'button', hidden: true, id: 'its-next-round', onclick: () => { round++; w.player.stop(); startRound(); } }, 'Next channel →');
        box.append(h('h2', 'Round ' + (round + 1) + ' of 3 · ' + srcDef.name), w.el, next);
      }
      startRound();
    },
  });

  // ===========================================================================
  // CABLE CREW — record feed plus a separate headphone feed
  // ===========================================================================
  S.defineJob({
    id: 'cable', room: 'patch', artist: 'juniper', title: 'Cable Crew', variants: 2, scene: true,
    request: 'Can you get my mic onto the recorder, and give me my own feed in my headphones?',
    requestFor: (v) => (v === 1 ? 'Put my guitar DI on the recorder, and send me a headphone mix so I can play along.' : 'Can you get my mic onto the recorder, and give me my own feed in my headphones?'),
    goals: (v) => [
      { id: 'record', text: v === 1 ? 'Guitar DI → Preamp 2 → Recorder IN 2' : 'Vocal mic → Preamp 1 → Recorder IN 1' },
      { id: 'phones', text: 'A separate cue feed reaches the headphone amp' },
      { id: 'check', text: 'Listen at the recorder AND in the headphones to check both' },
    ],
    hints: [
      'Match the **shapes**: round ● plugs fit round inputs, square ■ fits square, triangle ▲ fits triangle. The words on each jack say the same thing.',
      'A mic is too quiet for the recorder on its own. It goes into a **preamp** first, then the preamp\'s square line output goes to the recorder.',
      'The headphone feed comes from a **cue send**. Cue sends carry whatever is on the preamps.',
    ],
    reed: [
      'Mic signals are tiny — about a thousand times quieter than "line level". A **preamp** brings them up to line level so the recorder can use them.',
      'In this studio the connector shapes stop you plugging the wrong level into the wrong place. On real gear the same plug can carry different levels, so read the label too.',
    ],
    learned: ['Mics go into **preamps**; preamps feed the **recorder** at line level.', 'A **cue send** gives the performer a separate headphone feed.', 'Match the **level** as well as the plug: here the shapes help you.'],
    thanks: 'I\'m on the recorder and in my cans. Perfect.',
    onFinish(api) { if (api.data.bonus) S.save.flag(S.slice, 'rare:patch'); },
    mount(api) {
      const v = api.variant;
      const state = { conns: {}, listen: 'rec', heardRec: false, heardHp: false };
      let world = null;
      const OUTS = [
        { id: 'mic1', label: 'Vocal mic OUT', type: 'mic' }, { id: 'di', label: 'Guitar DI box OUT', type: 'mic' },
        { id: 'pre1', label: 'Preamp 1 OUT', type: 'line' }, { id: 'pre2', label: 'Preamp 2 OUT', type: 'line' },
        { id: 'cueA', label: 'Cue send A OUT', type: 'cue' }, { id: 'gtr', label: 'Guitar cable', type: 'inst' },
      ];
      const INS = [
        { id: 'pre1in', label: 'Preamp 1 IN', type: 'mic' }, { id: 'pre2in', label: 'Preamp 2 IN', type: 'mic' },
        { id: 'rec1', label: 'Recorder IN 1', type: 'line' }, { id: 'rec2', label: 'Recorder IN 2', type: 'line' },
        { id: 'hp', label: 'Headphone amp IN', type: 'cue' }, { id: 'spk', label: 'Control-room speakers IN', type: 'line' },
        { id: 'diin', label: 'DI box IN', type: 'inst' },
      ];
      // Which sources reach each preamp and destination, given the patch.
      function flow() {
        const c = state.conns;
        const gtrOk = c.gtr === 'diin';
        const pre = { pre1: [], pre2: [] };
        const add = (out, srcName) => { if (c[out] === 'pre1in') pre.pre1.push(srcName); if (c[out] === 'pre2in') pre.pre2.push(srcName); };
        add('mic1', 'vox');
        if (gtrOk) add('di', 'gtr');
        const dest = { rec1: [], rec2: [], hp: [], spk: [] };
        ['pre1', 'pre2'].forEach((pp) => { if (c[pp] && dest[c[pp]]) dest[c[pp]].push(...pre[pp]); });
        if (c.cueA === 'hp') dest.hp.push(...pre.pre1, ...pre.pre2);
        return { dest, pre, gtrOk };
      }
      const want = v === 1 ? { src: 'gtr', rec: 'rec2', name: 'Marcos\'s guitar', who: 'marcos' } : { src: 'vox', rec: 'rec1', name: 'Juniper\'s vocal', who: 'juniper' };
      const build = (ctx, t0) => {
        const vox = A.src(ctx, 'juniper', A.lib.juniper, t0, { loop: true });
        const gtr = A.src(ctx, 'guitar', A.lib.guitar, t0, { loop: true });
        const bus = { rec: ctx.createGain(), hp: ctx.createGain() };
        const g = {};
        ['vox', 'gtr'].forEach((sname) => ['rec', 'hp'].forEach((bb) => { const gg = gainNode(ctx, 0); g[sname + bb] = gg; (sname === 'vox' ? vox : gtr).connect(gg); gg.connect(bus[bb]); }));
        const out = ctx.createGain(); const sr = gainNode(ctx, 1); const sh = gainNode(ctx, 0);
        bus.rec.connect(sr); bus.hp.connect(sh); sr.connect(out); sh.connect(out);
        const vt = tapIf(ctx, vox), gt = tapIf(ctx, gtr);
        const graph = {
          out, sources: [vox, gtr], dur: 600,
          taps: { mic: want.src === 'vox' ? vt : gt, vox: vt, gtr: gt, rec: tapIf(ctx, bus.rec), hp: tapIf(ctx, bus.hp) },
          set() {
            const d = flow().dest; const now = ctx.currentTime;
            const recSrcs = d.rec1.concat(d.rec2);
            ['vox', 'gtr'].forEach((sname) => {
              g[sname + 'rec'].gain.setTargetAtTime(recSrcs.includes(sname) ? 1 : 0, now, 0.01);
              g[sname + 'hp'].gain.setTargetAtTime(d.hp.includes(sname) ? 1 : 0, now, 0.01);
            });
            sr.gain.setTargetAtTime(state.listen === 'rec' ? 1 : 0, now, 0.01);
            sh.gain.setTargetAtTime(state.listen === 'hp' ? 1 : 0, now, 0.01);
          },
        };
        graph.set();
        return graph;
      };
      const taps = () => (world && world.player.playing && world.player.graph ? world.player.graph.taps : null);
      // Socket lights from the same routing the audio uses: an output is lit when a source reaches it.
      const level = (out) => {
        const t = taps(); if (!t) return -90;
        const f = flow(); const lv = (srcs) => Math.max(-90, ...srcs.map((x) => t[x]()));
        if (out === 'mic1') return t.vox();
        if (out === 'gtr') return t.gtr();
        if (out === 'di') return f.gtrOk ? t.gtr() : -90;
        if (out === 'pre1' || out === 'pre2') return lv(f.pre[out]);
        if (out === 'cueA') return lv(f.pre.pre1.concat(f.pre.pre2));
        return -90;
      };
      // What exactly is missing on each route (used by the artist, Benny and the feedback line).
      function missing() {
        const c = state.conns; const f = flow();
        const preOf = (src) => (f.pre.pre1.includes(src) ? 'pre1' : f.pre.pre2.includes(src) ? 'pre2' : null);
        let rec = null; let hp = null;
        const pp = preOf(want.src);
        if (want.src === 'gtr' && c.gtr !== 'diin') rec = 'The guitar cable isn\'t in the DI box yet (diamond ◆ to diamond ◆).';
        else if (!pp) rec = (want.src === 'gtr' ? 'The DI box OUT' : 'The vocal mic OUT') + ' isn\'t plugged into a preamp yet (round ● to round ●).';
        else if (c[pp] === want.rec) rec = null;
        else if (c[pp] === 'spk') rec = (pp === 'pre1' ? 'Preamp 1' : 'Preamp 2') + ' is going to the control-room speakers, not the recorder.';
        else if (c[pp] === 'rec1' || c[pp] === 'rec2') rec = 'It\'s reaching ' + (c[pp] === 'rec1' ? 'Recorder IN 1' : 'Recorder IN 2') + ', but ' + want.name + ' belongs on ' + (want.rec === 'rec1' ? 'Recorder IN 1' : 'Recorder IN 2') + '.';
        else rec = (pp === 'pre1' ? 'Preamp 1' : 'Preamp 2') + ' OUT isn\'t plugged into the recorder yet (square ■ to square ■).';
        if (c.cueA !== 'hp') hp = 'Cue send A isn\'t plugged into the headphone amp yet (triangle ▲ to triangle ▲).';
        else if (!pp) hp = 'The cue send only carries what is on the preamps — get ' + want.name + ' into a preamp first.';
        return { rec, hp };
      }
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const evaluate = () => {
        const d = flow().dest;
        const recOk = d[want.rec].includes(want.src);
        const hpOk = d.hp.includes(want.src);
        api.goal('record', recOk);
        api.goal('phones', hpOk);
        if (recOk && hpOk && state.heardRec && state.heardHp) api.goal('check');
        if (d.spk.length && !hpOk) fb.textContent = 'That\'s the control-room speakers — we can hear it in here, but the performer needs the headphone amp.';
        const other = v === 1 ? { src: 'vox', rec: 'rec1' } : { src: 'gtr', rec: 'rec2' };
        if (recOk && hpOk && d[other.rec].includes(other.src) && !api.data.bonus) {
          api.data.bonus = true;
          bonusNote.textContent = '★ Bonus patched! Both lines are on the recorder. (This counts toward a rare Sound Egg variant.)';
          if (S.slice.jobs.cable && S.slice.jobs.cable.done) api.flag('rare:patch');
        }
      };
      const bay = kit.patchBay({
        outs: OUTS, ins: INS, conns: {}, level,
        onChange(conns, ev) {
          state.conns = conns;
          if (ev.kind !== 'mismatch') fb.textContent = '';
          if (world && world.player.graph) world.player.graph.set();
          evaluate();
          const d = flow().dest;
          if (ev.kind === 'connect' && d.hp.includes(want.src) && ev.out === 'cueA') world.say(want.src === 'gtr' ? 'I can hear my guitar in my cans!' : 'I can hear myself — great!');
        },
      });
      const bonusNote = h('p.its-bonus', { 'aria-live': 'polite' }, v === 1 ? 'Optional bonus: Juniper is here too — put her vocal mic on Recorder IN 1 as well.' : 'Optional bonus: Marcos brought his guitar — guitar cable → DI box, DI → Preamp 2, Preamp 2 → Recorder IN 2.');
      world = S.world(api, {
        performer: want.who, prop: want.src === 'gtr' ? 'guitar' : 'mic',
        line: v === 1 ? 'Put my guitar on the recorder, and send me a headphone mix so I can play along.' : 'Get my mic onto the recorder, and give me my own feed in my headphones.',
        build, state, bayEl: h('div', bay.el, fb, bonusNote),
        onListen(point) {
          const d = flow().dest; const m = missing();
          if (point === 'rec') {
            if (d[want.rec].includes(want.src)) { state.heardRec = true; world.say('That\'s me on the recorder!'); }
            else world.say('The recorder can\'t hear me yet. ' + m.rec);
          } else if (d.hp.includes(want.src)) { state.heardHp = true; world.say('I can hear myself in here. Perfect.'); }
          else world.say('My headphones are silent. ' + m.hp);
          evaluate();
        },
        tip() {
          const m = missing();
          if (m.rec) return { text: m.rec, station: 'patch' };
          if (m.hp) return { text: m.hp, station: 'patch' };
          if (!world.player.playing) return { text: 'Both routes look patched. Roll the take and check them by ear.', station: null };
          if (!state.heardRec) return { text: 'Both routes are patched. Go to the **recorder** and listen.', station: 'rec' };
          if (!state.heardHp) return { text: 'Now put on the performer\'s headphones in the **booth**.', station: 'booth' };
          return { text: 'Both feeds work. Wrap the session — or try the bonus route first.', station: null };
        },
      });
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

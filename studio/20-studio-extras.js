/* In the Studio — Lounge, Sound Lab free play, Golden Ears, Free Mix and the Sound Egg creatures. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, svg } = S;
  const { clamp } = S.util;
  const A = S.audio;
  const ui = S.ui;
  const save = S.save;
  // A city-song copy keeps its own song data; an old or damaged entry may have lost it.
  const missingSong = (s) => s.kind === 'city-copy' && !(s.song && typeof s.song === 'object' && Number.isFinite(s.song.bpm));

  // ---------------------------------------------------------------------------
  // Creatures: each has a recognisable synthesized sound (rare variants differ).
  // ---------------------------------------------------------------------------
  const tone = (ctx, type, f, t, dur, peak) => {
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak || 0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); o.start(t); o.stop(t + dur + 0.05);
    return { o, g };
  };
  S.CREATURE_SOUND = {
    reverb: (rare) => (ctx, t0) => {
      const r = A.fx.reverb(ctx, rare ? { decay: 7, predelay: 0.1, damp: 0.5, mix: 0.7 } : { decay: 3.5, predelay: 0.02, damp: 0.3, mix: 0.6 });
      const { o, g } = tone(ctx, 'sine', rare ? 330 : 520, t0, 0.9, 0.35);
      o.frequency.exponentialRampToValueAtTime(rare ? 495 : 780, t0 + 0.6);
      g.connect(r.input);
      return { out: r.out, sources: [o], dur: rare ? 7 : 4 };
    },
    echo: (rare) => (ctx, t0) => {
      const d = A.fx.delay(ctx, rare ? { time: 0.36, feedback: 0.72, mix: 0.8 } : { time: 0.18, feedback: 0.5, mix: 0.7 });
      const srcs = [0, 0.09, 0.18].map((dt, i) => { const { o, g } = tone(ctx, 'square', 1200 + i * 300, t0 + dt, 0.07, 0.12); o.frequency.exponentialRampToValueAtTime(1800 + i * 300, t0 + dt + 0.06); g.connect(d.input); return o; });
      return { out: d.out, sources: srcs, dur: rare ? 4 : 2 };
    },
    flange: (rare) => (ctx, t0) => {
      const f = A.fx.flanger(ctx, rare ? { depth: 1, rate: 0.1, feedback: 0.85, mix: 0.9 } : { depth: 1, rate: 0.6, feedback: 0.7, mix: 0.8 }, t0);
      const n = A.src(ctx, 'hvac', A.lib.hvac, t0, { loop: true });
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 300;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(3, t0 + 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
      n.connect(hp); hp.connect(g); g.connect(f.input);
      return { out: f.out, sources: [n].concat(f.sources), dur: 2.4 };
    },
    squeeze: (rare) => (ctx, t0) => {
      const out = ctx.createGain(); const pad = ctx.createGain(); pad.connect(out);
      const srcs = [];
      [261.6, 329.6, 392].forEach((f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.frequency.value = 1200; o.connect(lp); lp.connect(pad); o.start(t0); o.stop(t0 + 2.6); srcs.push(o); });
      pad.gain.setValueAtTime(0.0001, t0);
      for (let i = 0; i < 4; i++) {
        const t = t0 + i * 0.6;
        const k = tone(ctx, 'sine', 70, t, 0.35, 0.8); k.o.frequency.exponentialRampToValueAtTime(45, t + 0.2); k.g.connect(out); srcs.push(k.o);
        pad.gain.setValueAtTime(0.02, t); pad.gain.linearRampToValueAtTime(0.09, t + (rare ? 0.5 : 0.25));
      }
      return { out, sources: srcs, dur: 2.7 };
    },
    patch: (rare) => (ctx, t0) => {
      const out = ctx.createGain(); const srcs = [];
      [523, 659, 784, 1047].forEach((f, i) => { const { o, g } = tone(ctx, 'square', f, t0 + i * 0.11, 0.1, 0.1); g.connect(out); srcs.push(o); });
      const { o, g } = tone(ctx, 'triangle', 600, t0 + 0.5, 0.35, 0.25); o.frequency.exponentialRampToValueAtTime(180, t0 + 0.8); g.connect(out); srcs.push(o);
      if (rare) [2093, 2637, 3136].forEach((f, i) => { const x = tone(ctx, 'sine', f, t0 + 0.9 + i * 0.08, 0.3, 0.06); x.g.connect(out); srcs.push(x.o); });
      return { out, sources: srcs, dur: 1.4 };
    },
  };
  const CREATURE_ART = {
    reverb: (rare) => `<g><path d="M20 70 Q20 25 50 25 Q80 25 80 70 L72 62 L64 72 L56 62 L50 72 L44 62 L36 72 L28 62Z" fill="${rare ? '#C8B6FF' : '#E8F0FF'}" stroke="#1B1838" stroke-width="3"/><circle cx="40" cy="45" r="4" fill="#1B1838"/><circle cx="60" cy="45" r="4" fill="#1B1838"/><ellipse cx="50" cy="56" rx="5" ry="6" fill="#1B1838"/>${rare ? '<path d="M35 22 L50 8 L65 22" fill="none" stroke="#F2A20C" stroke-width="3"/>' : ''}</g>`,
    echo: (rare) => `<g><path d="M50 40 L15 25 L25 55 L10 60 L40 62Z M50 40 L85 25 L75 55 L90 60 L60 62Z" fill="${rare ? '#B5651D' : '#6A44CF'}" stroke="#1B1838" stroke-width="3"/><circle cx="50" cy="52" r="16" fill="${rare ? '#D9A066' : '#AB8EFF'}" stroke="#1B1838" stroke-width="3"/><circle cx="44" cy="48" r="3" fill="#1B1838"/><circle cx="56" cy="48" r="3" fill="#1B1838"/><path d="M45 58 Q50 62 55 58" fill="none" stroke="#1B1838" stroke-width="2"/></g>`,
    flange: (rare) => `<g><ellipse cx="50" cy="52" rx="28" ry="18" fill="${rare ? '#3AD4A9' : '#5DA9E9'}" stroke="#1B1838" stroke-width="3"/><path d="M30 50 L8 40 L14 58Z" fill="#F2A20C" stroke="#1B1838" stroke-width="2"/><path d="M70 46 L92 42 L78 52Z" fill="#F2A20C" stroke="#1B1838" stroke-width="2"/><circle cx="62" cy="48" r="3.5" fill="#1B1838"/><path d="M25 70 Q 40 64 55 70 T 85 70" fill="none" stroke="#D42A7C" stroke-width="3"/>${rare ? '<path d="M5 30 H35 M5 36 H28" stroke="#FFFFFF" stroke-width="2"/>' : ''}</g>`,
    squeeze: (rare) => `<g><path d="M22 70 Q22 35 50 35 Q78 35 78 70 Q50 80 22 70Z" fill="${rare ? '#B5527F' : '#F2A20C'}" stroke="#1B1838" stroke-width="3"/><path d="M50 35 Q48 22 56 18" fill="none" stroke="#0C8F71" stroke-width="4"/><path d="M38 52 L44 55 M62 52 L56 55" stroke="#1B1838" stroke-width="3"/><path d="M40 63 Q50 70 60 63" fill="none" stroke="#1B1838" stroke-width="2.5"/></g>`,
    patch: (rare) => `<g><rect x="26" y="38" width="48" height="34" rx="12" fill="${rare ? '#FFD166' : '#8E8BC4'}" stroke="#1B1838" stroke-width="3"/><path d="M32 40 L24 22 L40 34Z M68 40 L76 22 L60 34Z" fill="${rare ? '#FFD166' : '#8E8BC4'}" stroke="#1B1838" stroke-width="3"/><circle cx="42" cy="52" r="3.5" fill="#1B1838"/><circle cx="58" cy="52" r="3.5" fill="#1B1838"/><rect x="46" y="58" width="8" height="5" rx="2" fill="#1B1838"/><path d="M74 62 Q90 62 88 80" fill="none" stroke="#D42A7C" stroke-width="3"/><rect x="84" y="78" width="8" height="10" rx="1" fill="#C3C8DE" stroke="#1B1838" stroke-width="1.5"/></g>`,
  };
  const eggArt = (id) => `<g><ellipse cx="50" cy="55" rx="24" ry="30" fill="#FFF6E0" stroke="#1B1838" stroke-width="3"/><path d="M28 50 Q38 42 50 50 T 72 50" fill="none" stroke="${{ reverb: '#2A4FD6', echo: '#6A44CF', flange: '#0C8F71', squeeze: '#F2A20C', patch: '#D42A7C' }[id]}" stroke-width="4"/></g>`;
  const DECOR_ICON = { 'decor.onair': '🔴', 'decor.lavalamp': '🫧', 'decor.talkback': '🎙️', 'decor.tapemachine': '📼', 'decor.diffuser': '🪵', 'decor.echoplex': '📟', 'decor.jetposter': '✈️', 'decor.cassettes': '📼', 'decor.panel': '🟪', 'decor.goldrecord': '🥇', 'decor.patchbay': '🔌', 'decor.platinum': '💿' };

  // ---------------------------------------------------------------------------
  // Lounge
  // ---------------------------------------------------------------------------
  // The studio notebook: one page per finished job (what you practised, and Dr. Reed's notes),
  // built from the jobs themselves, so it needs no extra save data.
  function notebook() {
    const sl = S.slice;
    const order = ['first', 'cable', 'where', 'mic', 'room', 'hotline', 'taketwo', 'reverb', 'echo', 'flange', 'comp', 'makeroom', 'finale'];
    const done = order.filter((id) => sl.jobs[id] && sl.jobs[id].done);
    return h('div.its-notebook', { id: 'its-notebook' },
      h('p.small', done.length ? done.length + ' of ' + order.length + ' pages written. Each finished job adds a page you can come back to.' : 'Finish a job to write the first page.'),
      order.map((id) => {
        const def = S.jobs[id];
        if (!done.includes(id)) return h('div.its-page.locked', { dataset: { page: id } }, h('b', def.title), h('small.its-muted', ' — finish this job to add its page'));
        return h('details.its-page', { dataset: { page: id } }, h('summary', h('b', def.title), h('small.its-muted', ' · ' + S.ROOMS[def.room].name)),
          h('h4', 'What you practised'), h('ul', def.learned.map((t) => h('li', S.rich(t)))),
          h('h4', 'Dr. Reed explains'), h('ul', def.reed(0).map((t) => h('li', S.rich(t)))));
      }));
  }

  S.screens.lounge = (el) => {
    const sl = S.slice;
    const p = A.player('lounge');
    ui.onLeave(() => p.dispose());
    const sec = (title, ...kids) => h('section.its-lounge-sec', h('h2', title), ...kids);
    const lookBox = h('div.its-look');
    const renderLook = () => {
      S.clear(lookBox);
      const owned = save.owned(sl, 'wearable');
      lookBox.append(ui.player(110), h('div',
        h('p.small', S.text('wardrobe')),
        owned.length ? h('ul.its-gear', owned.map((id) => {
          const on = S.host.wardrobe.isWorn(id);
          return h('li', { dataset: { item: id } }, h('b', S.REWARDS[id].name), ' ', h('small.its-muted', S.REWARDS[id].slot),
            h('button.btn.small' + (on ? '' : '.primary'), { type: 'button', dataset: { wear: id }, onclick: () => {
              if (on) S.host.wardrobe.unequip(id); else S.host.wardrobe.equip(id);
              S.persist(); renderLook();
              const next = Array.from(lookBox.querySelectorAll('[data-wear]')).find(b => b.dataset.wear === id);
              if (next) next.focus();
            } }, on ? 'Take off' : 'Wear'));
        })) : h('p.its-muted', 'No studio gear yet — finish your first job to earn engineer headphones.')));
    };
    const shelf = h('div.its-shelf');
    const renderShelf = () => {
      S.clear(shelf);
      S.EGG_IDS.forEach((id) => {
        const e = S.EGGS[id];
        const has = sl.awards['egg.' + id]; const hatched = sl.awards['hatch.' + id]; const rare = sl.awards['rare.' + id];
        const art = svg(`<svg viewBox="0 0 100 100" width="96" height="96" aria-hidden="true">${hatched ? CREATURE_ART[id](false) : has ? eggArt(id) : '<circle cx="50" cy="55" r="26" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="6 6"/><text x="50" y="62" text-anchor="middle" font-size="22">?</text>'}</svg>`);
        const card = h('div.its-egg' + (hatched ? '.hatched' : has ? '.egg' : '.none'), { dataset: { egg: id } }, art,
          h('h3', hatched ? e.creature : has ? e.name : '???'),
          h('p.small', hatched ? 'Sound: ' + e.sound + '.' : has ? 'Hatches when:' : 'Earn the ' + e.name + ' by finishing ' + S.jobs[e.from].title + '.'),
          has && !hatched ? h('ul.its-route', e.hatch.map((c) => h('li' + (save.cond(sl, c.id) ? '.ok' : ''), (save.cond(sl, c.id) ? '✓ ' : '○ ') + c.text))) : null,
          hatched ? h('button.btn.small.listen', { type: 'button', dataset: { hear: id }, onclick: () => p.play(S.CREATURE_SOUND[id](false)) }, '▶ Hear ' + e.creature) : null,
          hatched ? (rare
            ? h('div.its-rare', svg(`<svg viewBox="0 0 100 100" width="64" height="64" aria-hidden="true">${CREATURE_ART[id](true)}</svg>`), h('b', '★ ' + e.rareName), h('button.btn.small.listen', { type: 'button', dataset: { hearRare: id }, onclick: () => p.play(S.CREATURE_SOUND[id](true)) }, '▶ Hear'))
            : h('p.small.its-rareclue', '★ Rare variant (' + e.rareName + '): ' + e.rare.text + (save.cond(sl, e.rare.id) ? ' ✓ done!' : ''))) : null);
        shelf.appendChild(card);
      });
    };
    const decorBox = h('div.its-decor');
    const renderDecor = () => {
      S.clear(decorBox);
      const owned = save.owned(sl, 'decor');
      const spots = () => S.LOUNGE_SPOTS.map((spot) => h('div.its-spot', { dataset: { spot } }, sl.decor[spot] ? h('span', { title: S.REWARDS[sl.decor[spot]].name }, DECOR_ICON[sl.decor[spot]] || '★', h('small', S.REWARDS[sl.decor[spot]].name)) : h('small.its-muted', spot.replace('-', ' '))));
      const roomPic = h('div.its-lounge-room', spots());
      const menus = {};
      // On a closed menu the arrow keys choose every decoration they pass. While one menu is in use, each choice starts
      // again from the room as it was, so a decoration that was only passed by goes back to its place. The menus stay
      // on the page, so the keyboard keeps its place too.
      let before = null;
      const show = () => { S.clear(roomPic).append(...spots()); Object.keys(menus).forEach((k) => { menus[k].value = sl.decor[k] || ''; }); };
      decorBox.append(roomPic,
        owned.length ? h('div.its-spot-ctrls', S.LOUNGE_SPOTS.map((spot) => {
          const sel = h('select', { 'aria-label': 'Decoration for ' + spot.replace('-', ' '), dataset: { spot } }, h('option', { value: '' }, '— empty —'), owned.map((id) => h('option', { value: id }, S.REWARDS[id].name)));
          sel.value = sl.decor[spot] || '';
          menus[spot] = sel;
          sel.addEventListener('focus', () => { before = Object.assign({}, sl.decor); });
          sel.addEventListener('blur', () => { before = null; });
          sel.addEventListener('change', () => {
            const pick = sel.value; const room = Object.assign({}, before || sl.decor);
            Object.keys(room).forEach((k) => { if (room[k] === pick) delete room[k]; });
            if (pick) room[spot] = pick; else delete room[spot];
            Object.keys(sl.decor).forEach((k) => { delete sl.decor[k]; }); Object.assign(sl.decor, room);
            S.persist(); show();
          });
          return h('label', spot.replace('-', ' ') + ' ', sel);
        })) : h('p.its-muted', 'Finish jobs to earn decorations.'));
    };
    const libBox = h('div.its-lib', { role: 'group', 'aria-label': 'Library', tabindex: '-1' });
    const renderLib = () => {
      S.clear(libBox);
      if (!sl.sessions.length) { libBox.appendChild(h('p.its-muted', 'Your saved mixes and session versions will appear here.')); return; }
      sl.sessions.forEach((s) => { const broken = missingSong(s); libBox.appendChild(h('div.its-libitem', { role: 'group', 'aria-label': s.title, dataset: { session: s.id } },
        h('div', h('b', s.title), h('small', ' · ' + save.KIND_NAMES[s.kind]),
          s.source ? h('small.its-muted', ' — copied from “' + s.source.songTitle + '”; the original stays untouched') : null,
          broken ? h('small.its-muted', ' — this copy\'s song data is missing, so it can\'t play') : null),
        h('div.row',
          // A console session has its own tracks and rack, which only the console can play.
          s.kind === 'console8' ? h('button.btn.small', { type: 'button', dataset: { openConsole: s.id }, onclick: () => S.go('console8', { session: s.id }) }, 'Open in the console') : [
            h('button.btn.small.listen', { type: 'button', dataset: { play: s.id }, disabled: broken, onclick: () => p.play(S.mixer.sessionGraph(s)) }, '▶ Play'),
            h('button.btn.small', { type: 'button', onclick: () => p.stop() }, '■'),
            h('button.btn.small', { type: 'button', disabled: broken, onclick: () => S.go('freemix', { session: s.id }) }, 'Open in Free Mix')],
          h('button.btn.small.ghost', { type: 'button', onclick: () => removeSession(s) }, 'Remove')))); });
    };
    function removeSession(s) {
      ui.dialog({ title: 'Remove “' + s.title + '”?', body: h('p', 'This removes the studio session version only. ' + (s.source ? 'The original city song “' + s.source.songTitle + '” is not affected.' : '')),
        actions: [h('button.btn', { onclick: () => ui.closeDialog() }, 'Keep it'), h('button.btn.danger', { onclick: () => { p.stop(); sl.sessions = sl.sessions.filter((x) => x.id !== s.id); ui.closeDialog(); S.persist(); renderLib(); libBox.focus(); } }, 'Remove')] });
    }
    const coll = h('div.its-collection');
    const renderColl = () => {
      const sm = save.summary(sl);
      S.clear(coll).append(h('ul.its-route',
        h('li' + (sl.awards['decor.platinum'] ? '.ok' : ''), (sl.awards['decor.platinum'] ? '✓ ' : '○ ') + 'Hatch all five Sound Eggs (' + sm.hatched + '/5) → Platinum record'),
        h('li' + (sl.awards['wear.rainbow'] ? '.ok' : ''), (sl.awards['wear.rainbow'] ? '✓ ' : '○ ') + 'Find all five rare variants (' + sm.rare + '/5) → Rainbow-cable headphones'),
        h('li' + (sl.awards['wear.cap'] ? '.ok' : ''), (sl.awards['wear.cap'] ? '✓ ' : '○ ') + 'Finish all twelve studio activities (' + sm.activitiesDone + '/12) → Producer cap'),
        h('li' + (sl.awards['wear.goldpin'] ? '.ok' : ''), (sl.awards['wear.goldpin'] ? '✓ ' : '○ ') + 'Five right answers in Golden Ears (' + Math.min(5, sl.golden.correct) + '/5) → Golden Ears pin')));
    };
    renderLook(); renderShelf(); renderDecor(); renderLib(); renderColl();
    el.appendChild(h('section.its-lounge',
      h('div.its-scene-wrap', ui.scene('lounge')), h('h1', 'Lounge'),
      sec('Your look', lookBox), sec('The shelf: Sound Eggs', shelf), sec('Decorations', decorBox), sec('Library', libBox), sec('Collection rewards', coll), sec('Studio notebook', notebook()),
      ui.backNav()));
  };

  // ---------------------------------------------------------------------------
  // Studio Showcase — the ending, once all twelve activities are finished
  // ---------------------------------------------------------------------------
  S.screens.showcase = (el) => {
    const sl = S.slice;
    const r = save.rank(sl);
    const sm = save.summary(sl);
    const c = S.host.character();
    const p = A.player('showcase');
    ui.onLeave(() => p.dispose());
    if (!r.showcase) {
      el.appendChild(h('section', h('h1', 'Studio Showcase'), h('p', 'The showcase opens once all twelve activities are finished. You have ' + sm.activitiesDone + ' of 12.'), ui.backNav()));
      return;
    }
    // Who you worked with: each job's artist for every version you have played.
    const credits = new Map();
    S.JOB_IDS.forEach((id) => {
      const j = sl.jobs[id]; const def = S.jobs[id];
      if (!j || !j.done) return;
      const versions = Math.min(j.plays, def.variants || 1);
      for (let v = 0; v < versions; v++) {
        const who = def.artistFor ? def.artistFor(v) : def.artist;
        if (!credits.has(who)) credits.set(who, new Set());
        credits.get(who).add(def.title);
      }
    });
    const finishedAt = Math.max(...S.ACTIVITY_IDS.map((id) => sl.jobs[id].done));
    const plays = S.JOB_IDS.reduce((n, id) => n + ((sl.jobs[id] && sl.jobs[id].plays) || 0), 0);
    const fin = sl.sessions.find((x) => x.kind === 'finale');
    const playMix = () => {
      if (p.playing) { p.stop(); playBtn.textContent = '▶ Play your Finale mix'; return; }
      const graph = fin ? S.mixer.sessionGraph(fin) : S.mixer.graph(S.mixer.bandStems({ mic: { dist: 0.35, angle: 0 }, noise: false }), S.mixer.defaultMix(['vox', 'gtr', 'bass', 'drums']));
      const reset = () => { playBtn.textContent = '▶ Play your Finale mix'; };
      if (p.play(graph, { onEnd: reset })) playBtn.textContent = '■ Stop';
      else reset();
    };
    const playBtn = h('button.btn.primary.big', { type: 'button', id: 'its-showcase-play', onclick: playMix }, '▶ Play your Finale mix');
    A.sfx('wrap');
    el.appendChild(h('section.its-showcase',
      h('div.its-scene-wrap', ui.scene('control')),
      h('p.its-eyebrow', 'In the Studio · Studio Showcase'), h('h1', 'You ran the whole studio.'),
      ui.say('benny', ['Twelve sessions, ' + credits.size + ' artists, and not one of them left without their sound. **' + c.name + '**, you\'re the real thing.']),
      h('div.its-cert', { id: 'its-cert' },
        h('p.its-cert-top', 'Certificate of Completion'),
        ui.player(96),
        h('h2', c.name),
        h('p', 'has completed every recording session at In the Studio and is hereby recognised as a'),
        h('p.its-cert-rank', r.title),
        h('ul.its-cert-stats',
          h('li', h('b', '12'), ' activities'), h('li', h('b', String(plays)), ' sessions played'),
          h('li', h('b', sm.hatched + '/5'), ' creatures'), h('li', h('b', String(sm.wearables + sm.decor)), ' rewards'), h('li', h('b', String(sm.sessions)), ' saved mixes')),
        h('p.small', 'Finished ' + new Date(finishedAt).toLocaleDateString() + ' · signed, Benny (head engineer) and Dr. Reed (sound scientist)')),
      h('div.row', playBtn, h('button.btn', { type: 'button', onclick: () => globalThis.print() }, '🖨 Print the certificate')),
      fin ? h('p.small.its-muted', 'Playing “' + fin.title + '” from your library, with its saved settings.') : h('p.small.its-muted', 'No Finale mix saved yet, so this plays the studio band. Save one in The Session Finale to hear yours here.'),
      h('h2', 'Credits'),
      h('div.its-credits', h('div.its-credits-roll',
        Array.from(credits.entries()).map(([who, jobs]) => h('div.its-credit', h('b', S.PEOPLE[who].name), h('small', S.PEOPLE[who].role + ' · ' + Array.from(jobs).join(', ')))),
        h('div.its-credit', h('b', 'Benny'), h('small', 'Head engineer · every session')),
        h('div.its-credit', h('b', 'Dr. Reed'), h('small', 'Sound scientist · every explanation')),
        h('div.its-credit', h('b', c.name), h('small', 'Recording engineer · ' + r.title)))),
      r.next ? h('p', '★ One more title to earn: ', h('b', r.next), '. ' + r.need + '.') : h('p', '★ You hold the top title in the studio.'),
      h('p', 'Every job still has new requests on replay, and Golden Ears, the Sound Lab and Free Mix are always open.'),
      ui.backNav()));
  };

  // ---------------------------------------------------------------------------
  // Sound Lab free play — experiments count toward eggs and rare variants
  // ---------------------------------------------------------------------------
  const LAB_SRC = { voice: ['juniper', A.lib.juniper, 'Juniper\'s voice'], guitar: ['guitar', A.lib.guitar, 'Guitar'], drums: ['drums', A.lib.drums, 'Drums'], uneven: ['uneven', A.lib.uneven, 'Uneven vocal'] };
  S.screens.lab = (el) => {
    const st = { src: 'voice', fx: 'reverb', rev: { decay: 2, predelay: 0.03, damp: 0.4, mix: 0.4 }, echo: { time: 0.3, feedback: 0.4, mix: 0.5 }, flange: { depth: 0.6, rate: 0.3, feedback: 0.4, mix: 0.5 }, comp: { threshold: -24, ratio: 4, attack: 0.01, release: 0.2 } };
    const p = A.player('lab');
    ui.onLeave(() => p.dispose());
    let playedWith = null;
    const build = (ctx, t0) => {
      const [key, fn] = LAB_SRC[st.src];
      const s = A.src(ctx, key, fn, t0, { loop: true, len: key === 'juniper' || key === 'uneven' ? undefined : A.lib.BAR4 });
      let fx;
      if (st.fx === 'reverb') fx = A.fx.reverb(ctx, st.rev);
      else if (st.fx === 'echo') fx = A.fx.delay(ctx, st.echo);
      else if (st.fx === 'flange') fx = A.fx.flanger(ctx, st.flange, t0);
      else fx = A.fx.comp(ctx, st.comp);
      s.connect(fx.input);
      playedWith = st.fx;
      return { out: fx.out, sources: [s].concat(fx.sources || []), dur: 600, set: fx.set, reduction: fx.reduction, fx: st.fx };
    };
    const ctrls = h('div.its-lab-ctrls');
    let reductionMeter;
    const fb = h('p.its-feedback', { 'aria-live': 'polite' });
    const upd = (group, k) => (v) => { st[group][k] = v; if (p.graph && p.graph.fx === st.fx && p.graph.set) p.graph.set({ [k]: v }); };
    const renderCtrls = () => {
      S.clear(ctrls);
      const g = st.fx;
      const mk = (group, key, label, min, max, step, fmt) => ui.slider({ key: 'lab.' + key, label, min, max, step, value: st[group][key], fmt, onInput: upd(group, key) }).el;
      const pct = (v) => Math.round(v * 100) + '%'; const ms = (v) => Math.round(v * 1000) + ' ms';
      if (g === 'reverb') ctrls.append(mk('rev', 'decay', 'Decay', 0.2, 8, 0.1, (v) => v.toFixed(1) + ' s'), mk('rev', 'predelay', 'Pre-delay', 0, 0.15, 0.005, ms), mk('rev', 'damp', 'Tone (bright → dark)', 0, 1, 0.05, pct), mk('rev', 'mix', 'Mix', 0, 1, 0.05, pct));
      if (g === 'echo') ctrls.append(mk('echo', 'time', 'Delay time', 0.04, 1.2, 0.01, ms), mk('echo', 'feedback', 'Feedback', 0, 0.9, 0.05, pct), mk('echo', 'mix', 'Echo level', 0, 1, 0.05, pct));
      if (g === 'flange') ctrls.append(mk('flange', 'depth', 'Depth', 0, 1, 0.05, pct), mk('flange', 'rate', 'Rate', 0.05, 2, 0.05, (v) => v.toFixed(2) + ' Hz'), mk('flange', 'feedback', 'Feedback', 0, 0.9, 0.05, pct), mk('flange', 'mix', 'Mix', 0, 1, 0.05, pct));
      if (g === 'comp') ctrls.append(mk('comp', 'threshold', 'Threshold', -50, 0, 1, (v) => v + ' dB'), mk('comp', 'ratio', 'Ratio', 1, 20, 0.5, (v) => v + ':1'), mk('comp', 'attack', 'Attack', 0.001, 0.08, 0.001, ms), mk('comp', 'release', 'Release', 0.02, 1, 0.01, ms),
        reductionMeter || (reductionMeter = ui.meter('Gain reduction', () => (p.playing && p.graph && p.graph.reduction ? p.graph.reduction() : 0), { gr: true })));
    };
    let experiment = 0;
    const saveExp = async () => {
      const request = ++experiment;
      if (!p.playing || playedWith !== st.fx) { fb.textContent = 'Play your experiment with this effect first, then save it.'; return; }
      const sl = S.slice;
      const before = Object.keys(sl.flags).length;
      const g = st.fx;
      let msg = '';
      if (g === 'reverb' && st.rev.mix >= 0.1) { save.flag(sl, 'lab:reverb'); if (S.reverbRareOk(st.rev)) save.flag(sl, 'rare:reverb'); msg = 'Reverb experiment saved: ' + st.rev.decay.toFixed(1) + ' s decay.'; }
      else if (g === 'echo' && st.echo.mix >= 0.2) {
        const reps = (() => { let n = 0; for (let i = 1; i < 40; i++) { if (st.echo.mix * Math.pow(st.echo.feedback, i - 1) >= 0.1) n++; else break; } return n; })();
        save.flag(sl, 'lab:echo'); if (reps >= 6) save.flag(sl, 'rare:echo'); msg = 'Echo experiment saved: ' + reps + ' audible repeats.';
      } else if (g === 'flange' && st.flange.mix >= 0.2) { save.flag(sl, 'lab:flange'); if (S.flangeRareOk(st.flange)) save.flag(sl, 'rare:flange'); msg = 'Flanger experiment saved.'; }
      else if (g === 'comp' && st.comp.ratio >= 2 && st.comp.threshold <= -10) { save.flag(sl, 'lab:comp'); if (st.comp.ratio >= 10 && st.comp.attack >= 0.03) save.flag(sl, 'rare:squeeze'); msg = 'Compressor experiment saved.'; }
      else { fb.textContent = 'Turn the effect up a bit so it\'s clearly audible, then save.'; return; }
      const got = save.settle(sl);
      ui.announceRewards(got);
      const detail = msg + (Object.keys(sl.flags).length > before ? ' New discovery logged!' : '') + (got.length ? ' ' + got.map(ui.rewardName).join(', ') + '!' : '');
      fb.textContent = 'Saving…';
      const result = await S.persist();
      if (request === experiment && fb.isConnected) fb.textContent = result && result.ok ? detail : 'Not saved: ' + ((result && result.reason) || 'storage refused the write') + '.';
    };
    renderCtrls();
    el.appendChild(h('section.its-labscreen',
      h('div.its-scene-wrap', ui.scene('lab')), h('h1', 'Sound Lab free play'),
      h('p', 'No brief, no score. Try things. Saved experiments can hatch Sound Eggs — and odd settings sometimes turn up rare variants (the shelf in the Lounge lists the clues).'),
      ui.seg('Source', Object.entries(LAB_SRC).map(([k, v]) => ({ value: k, label: v[2] })), st.src, (v) => { st.src = v; if (p.playing) p.play(build); }),
      ui.seg('Effect', [{ value: 'reverb', label: 'Reverb' }, { value: 'echo', label: 'Echo' }, { value: 'flange', label: 'Flanger' }, { value: 'comp', label: 'Compressor' }], st.fx, (v) => { st.fx = v; renderCtrls(); if (p.playing) p.play(build); }),
      h('div.row', ui.playBtn('Play experiment (loops)', p, build), h('button.btn.primary', { type: 'button', id: 'its-lab-save', onclick: saveExp }, '🧪 Save this experiment')),
      ctrls, fb, ui.backNav()));
  };

  // ---------------------------------------------------------------------------
  // Golden Ears — optional A/B listening practice (untimed; "Show me" is allowed)
  // ---------------------------------------------------------------------------
  // The compression question is loudness-matched (as in Compression Coach), so it can't be answered by
  // volume alone: the uncompressed clip is set to the compressed clip's overall level, measured once.
  const COMP_ON = { threshold: -34, ratio: 6, attack: 0.01, release: 0.2 };
  let compMatch = 1; let compMatchJob = null;
  const matchCompLevel = () => compMatchJob || (compMatchJob = (async () => {
    try {
      const dur = A.data('uneven', 44100, A.lib.uneven).length / 44100;
      const take = (opts) => (ctx, t0) => { const s = A.src(ctx, 'uneven', A.lib.uneven, t0); const c = A.fx.comp(ctx, opts); s.connect(c.input); return { out: c.out, sources: [s] }; };
      const wet = await A.render(take(COMP_ON), dur);
      const dry = await A.render(take({ threshold: 0, ratio: 1, attack: 0.01, release: 0.2, bypass: true, matchGain: 1 }), dur);
      const g = S.util.dbToLin(A.rmsDb(wet) - A.rmsDb(dry));
      if (Number.isFinite(g) && g > 0) compMatch = g;
    } catch (e) { compMatchJob = null; }
  })());
  const one = (key, fn, fxFn) => (ctx, t0) => { const s = A.src(ctx, key, fn, t0); const f = fxFn(ctx, t0); s.connect(f.input); return { out: f.out, sources: [s].concat(f.sources || []), dur: s.buffer.duration + 1.2 }; };
  const QS = [
    { id: 'rev', q: 'Which one has MORE reverb?', yes: one('short', A.lib.short, (c) => A.fx.reverb(c, { decay: 3.2, predelay: 0.04, damp: 0.3, mix: 0.55 })), no: one('short', A.lib.short, (c) => A.fx.reverb(c, { decay: 0.4, predelay: 0, damp: 0.3, mix: 0.15 })), show: 'One rings on for about 3 seconds after the voice stops; the other stops almost at once.' },
    { id: 'comp', q: 'Which one is COMPRESSED? (Listen to the quiet lines.)', yes: one('uneven', A.lib.uneven, (c) => A.fx.comp(c, COMP_ON)), no: one('uneven', A.lib.uneven, (c) => A.fx.comp(c, { threshold: 0, ratio: 1, attack: 0.01, release: 0.2, bypass: true, matchGain: compMatch })), show: 'In the compressed one, lines 2 and 4 are almost as loud as lines 1 and 3.' },
    { id: 'mic', q: 'Which mic was CLOSER to the singer?', yes: one('juniper', A.lib.juniper, (c) => A.fx.mic(c, { dist: 0.25, angle: 0 })), no: one('juniper', A.lib.juniper, (c) => A.fx.mic(c, { dist: 3, angle: 0 })), show: 'The close one is dry and present; the far one has more room around it.' },
    { id: 'flange', q: 'Which one has the FLANGER?', yes: (ctx, t0) => { const s = A.src(ctx, 'drums', A.lib.drums, t0); const f = A.fx.flanger(ctx, { depth: 1, rate: 0.5, feedback: 0.7, mix: 0.8 }, t0); s.connect(f.input); return { out: f.out, sources: [s].concat(f.sources), dur: 6 }; }, no: (ctx, t0) => { const s = A.src(ctx, 'drums', A.lib.drums, t0); return { out: s, sources: [s], dur: 6 }; }, show: 'Listen to the hi-hats: in one they sweep up and down like a jet.' },
    { id: 'echo', q: 'Which one has ECHOES (separate repeats)?', yes: one('call', A.lib.call, (c) => A.fx.delay(c, { time: 0.4, feedback: 0.45, mix: 0.6 })), no: one('call', A.lib.call, (c) => A.fx.reverb(c, { decay: 2, predelay: 0.02, damp: 0.4, mix: 0.45 })), show: 'One repeats the last word as separate "answers"; the other just washes.' },
    { id: 'pan', q: 'Which one has the guitar panned LEFT?', yes: one('guitar', A.lib.guitar, (c) => A.fx.strip(c, { pan: -0.9 })), no: one('guitar', A.lib.guitar, (c) => A.fx.strip(c, { pan: 0.9 })), show: 'Headphones help: one leans to your left ear, the other to your right.' },
    { id: 'eq', q: 'Which one has the BASS boosted?', yes: one('guitar', A.lib.guitar, (c) => A.fx.strip(c, { eqFreq: 250, eqGain: 10 })), no: one('guitar', A.lib.guitar, (c) => A.fx.strip(c, { eqFreq: 250, eqGain: -6 })), show: 'One is thick and warm in the low end; the other is thin.' },
  ];
  // Each round of questions asks every one once, in an order shuffled from this save's own seed, so players
  // don't all hear the same sequence. The same save and count always give the same question.
  const goldenIndex = (seed, n, len) => {
    const rnd = S.util.rng(((Number(seed) || 0) % 2147483647) + Math.floor(n / len) * 7919 + 1);
    const order = Array.from({ length: len }, (_, i) => i);
    for (let i = len - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
    return order[n % len];
  };
  S.goldenIndex = goldenIndex;
  S.screens.golden = (el) => {
    const sl = S.slice;
    const p = A.player('golden');
    ui.onLeave(() => p.dispose());
    matchCompLevel();
    const box = h('div.its-golden');
    const score = h('p.its-score', { 'aria-live': 'polite' });
    const renderScore = () => { score.textContent = 'Right answers: ' + sl.golden.correct + ' of ' + sl.golden.asked + (sl.awards['wear.goldpin'] ? ' · Golden Ears pin earned ✓' : ' · ' + Math.max(0, 5 - sl.golden.correct) + ' more for the Golden Ears pin'); };
    function ask() {
      const n = sl.golden.asked;
      const q = QS[goldenIndex(sl.createdAt, n, QS.length)];
      const yesIsA = ((n * 7 + 3) % 5) < 3;
      const a = yesIsA ? q.yes : q.no; const b = yesIsA ? q.no : q.yes;
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const showBox = h('p.small.its-muted');
      let answered = false;
      const answer = (pick) => {
        if (answered) return;
        answered = true;
        const right = (pick === 'A') === yesIsA;
        sl.golden.asked += 1;
        if (right) { sl.golden.correct += 1; save.flag(sl, 'ears:' + q.id); }
        const got = [];
        if (sl.golden.correct >= 5 && save.grant(sl, 'wear.goldpin')) { got.push('wear.goldpin'); S.host.wardrobe.grant('wear.goldpin', S.REWARDS['wear.goldpin']); }
        got.push(...save.settle(sl));
        ui.announceRewards(got);
        fb.textContent = (right ? '✓ Yes — it was ' : 'Not this time — it was ') + (yesIsA ? 'A' : 'B') + '. ' + q.show;
        S.persist();
        renderScore();
        nextBtn.hidden = false;
      };
      const nextBtn = h('button.btn.primary', { type: 'button', hidden: true, id: 'its-golden-next', onclick: () => {
        p.stop(); S.clear(box); ask();
        const heading = box.querySelector('h2'); heading.tabIndex = -1; heading.focus();
      } }, 'Next question →');
      box.append(h('h2', q.q), h('div.row',
        h('button.btn.listen', { type: 'button', id: 'its-golden-a', onclick: () => p.play(a) }, '▶ Play A'),
        h('button.btn.listen', { type: 'button', id: 'its-golden-b', onclick: () => p.play(b) }, '▶ Play B')),
        h('div.row', h('button.btn', { type: 'button', dataset: { answer: 'A' }, onclick: () => answer('A') }, 'It\'s A'), h('button.btn', { type: 'button', dataset: { answer: 'B' }, onclick: () => answer('B') }, 'It\'s B'),
          h('button.btn.ghost', { type: 'button', id: 'its-golden-show', onclick: () => { showBox.textContent = 'Visual help: ' + (yesIsA ? 'A' : 'B') + ' is the one. ' + q.show; } }, '👁 Show me')),
        showBox, fb, nextBtn);
    }
    renderScore(); ask();
    el.appendChild(h('section',
      h('div.its-scene-wrap', ui.scene('lab')), h('h1', 'Golden Ears'),
      h('p', 'Optional listening practice. Untimed, as many tries as you like, and "Show me" counts the same as working it out by ear.'),
      score, box, ui.backNav()));
  };

  // ---------------------------------------------------------------------------
  // Free Mix — ungraded. Opening a city song makes a separate session version.
  // ---------------------------------------------------------------------------
  S.screens.freemix = (el, arg) => {
    const sl = S.slice;
    const p = A.player('free');
    // Tempo changes restart playback only once the slider settles, so each step doesn't make a new set of parts.
    let tempoTimer = 0;
    ui.onLeave(() => { clearTimeout(tempoTimer); p.dispose(); });
    const body = h('div.its-free');
    const songs = S.host.songs.list();
    function openSession(sess) {
      clearTimeout(tempoTimer);
      S.clear(body);
      const isCity = sess.kind === 'city-copy';
      const names = isCity ? Object.keys(sess.mix.channels) : ['vox', 'gtr', 'bass', 'drums'];
      const mix = sess.mix;
      const status = h('p.its-feedback', { 'aria-live': 'polite' });
      const origNote = h('p.its-orig', { 'aria-live': 'polite' });
      const checkOriginal = () => {
        if (!isCity) return;
        const orig = S.host.songs.get(sess.source.songId);
        const now = orig ? S.host.songs.hash(orig) : 'missing';
        origNote.textContent = 'Original city song “' + sess.source.songTitle + '”: fingerprint ' + now.slice(0, 8) + (now === sess.source.songHash ? ' — unchanged ✓' : ' — differs from when this copy was made (edited in the city since).');
        origNote.dataset.same = String(now === sess.source.songHash);
      };
      const tempo = isCity ? ui.slider({ key: 'copy.bpm', label: 'Tempo of this copy', min: 60, max: 140, step: 1, value: sess.song.bpm, fmt: (v) => v + ' BPM', onInput: (v) => {
        sess.song.bpm = v; checkOriginal();
        clearTimeout(tempoTimer); tempoTimer = setTimeout(() => { if (p.playing) play(); }, 350);
      } }) : null;
      const play = () => p.play((ctx, t0) => Object.assign(S.mixer.sessionGraph(Object.assign({}, sess, { mix }))(ctx, t0), { free: true }));
      const title = h('input', { type: 'text', value: sess.title, maxlength: 60, 'aria-label': 'Session title', id: 'its-free-title' });
      const saveIt = async () => {
        sess.title = title.value.slice(0, 60) || 'Untitled session';
        sess.updatedAt = Date.now();
        sess.mix = S.save.checkMix(mix);
        const screen = S.current;
        const admitted = await S.keepSession(sess);
        if (screen !== S.current || sl !== S.slice) return;
        if (!admitted) { status.textContent = S.LIBRARY_FULL; return; }
        const r = await S.persist();
        if (screen !== S.current || sl !== S.slice) return;
        status.textContent = r && r.ok ? '✓ Session version saved (storage confirmed).' : 'Not saved to storage: ' + ((r && r.reason) || 'unknown');
        const libNote = save.libraryNote(sl);
        if (libNote) { status.textContent += ' ' + libNote; ui.toast(libNote, 'warn'); }
        checkOriginal();
      };
      body.append(
        h('h2', isCity ? 'Session version of “' + sess.source.songTitle + '”' : 'Studio band: Mara\'s song'),
        isCity ? h('p.small', 'You\'re editing a separate studio copy. ' + S.text('songsOriginal')) : null,
        origNote, h('label', 'Title ', title),
        h('div.row', h('button.btn.listen', { type: 'button', id: 'its-free-play', onclick: play }, '▶ Play (loops)'), h('button.btn.small', { type: 'button', onclick: () => p.stop() }, '■ Stop'),
          h('button.btn.primary', { type: 'button', id: 'its-free-save', onclick: saveIt }, '💾 Save session version')),
        tempo ? tempo.el : null,
        S.mixer.ui(mix, { names, fx: true, onChange: () => { if (p.graph && p.graph.free) p.graph.set(mix); } }),
        status);
      checkOriginal();
      const heading = body.querySelector('h2');
      heading.tabIndex = -1; heading.focus();
    }
    async function newCityCopy(songId) {
      const song = S.host.songs.get(songId);
      const meta = songs.find((s) => s.id === songId);
      const now = Date.now();
      const stems = S.host.songs.stems(song);
      const sess = { id: S.util.uid('copy'), kind: 'city-copy', title: meta.title + ' (studio version)', createdAt: now, updatedAt: now,
        source: { songId, songTitle: meta.title, songHash: S.host.songs.hash(song) }, song, mix: S.mixer.defaultMix(stems.list.map((x) => x.name)) };
      // Kept only when "Save session version" is pressed, so trying songs never fills the library.
      ui.toast('Opened a separate session version of “' + meta.title + '”. Press Save session version to keep it.');
      openSession(sess);
    }
    function newBand() {
      const now = Date.now();
      openSession({ id: S.util.uid('free'), kind: 'freemix', title: 'Free mix ' + new Date(now).toLocaleDateString(), createdAt: now, updatedAt: now, source: null, song: null, mix: S.mixer.defaultMix(['vox', 'gtr', 'bass', 'drums']), take: { mic: { dist: 0.35, angle: 0 }, noise: false } });
    }
    const start = h('div.its-free-start',
      h('h2', 'What do you want to mix?'),
      h('div.row', h('button.btn', { type: 'button', id: 'its-free-band', onclick: newBand }, '🎸 The studio band (Mara\'s song)')),
      h('h3', S.text('songsHeading')),
      songs.length ? h('div.row', songs.map((s) => h('button.btn', { type: 'button', dataset: { song: s.id }, onclick: () => newCityCopy(s.id) }, '🎵 ' + s.title))) : h('p.its-muted', 'No city songs found.'));
    body.appendChild(start);
    el.appendChild(h('section',
      h('div.its-scene-wrap', ui.scene('control')), h('h1', 'Free mix'),
      h('p', 'Ungraded. Nothing to pass — just mix. Listening volume (top bar) never changes the mix.'),
      body, ui.backNav()));
    if (arg && arg.session) { const s = sl.sessions.find((x) => x.id === arg.session); if (s && !missingSong(s)) openSession(S.util.clone(s)); }
  };
})(globalThis.RC || (globalThis.RC = {}));

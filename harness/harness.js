/* In the Studio — LOCAL TEST HARNESS (not Riff City).
   A stand-in city so the venue can be played and save-tested on its own address with
   synthetic players. Everything city-side here is a STUB: the character, wardrobe,
   songs and city progress formats are placeholders until Riff City 1.4.1's real
   formats are available. Storage keys use the "itsh:" prefix so they can never
   collide with Riff City's own "riffcity.*" keys, even on the same origin. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, clear, svg } = S;
  const { clone, hashStr } = S.util;

  const H = RC.harness = {};
  H.FORMAT = 'ITS-HARNESS-SAVE';
  H.FV = 1;                     // harness envelope version
  H.BACKUP_PREFIX = 'ITSTEST1:';
  const params = new URLSearchParams(location.search);
  H.profile = (params.get('profile') || 'A').replace(/[^A-Za-z0-9-]/g, '').slice(0, 20) || 'A';
  const KEY = 'itsh:' + H.profile + ':save';
  const PREV = 'itsh:' + H.profile + ':prev';
  const DAMAGED = 'itsh:' + H.profile + ':damaged'; // the exact text of a save that could not be read (then -2, -3 ... never replaced)
  const PLACE = 'itsh:' + H.profile + ':place'; // where the player was, so a refresh or restart returns there
  H.TAB = Math.random().toString(36).slice(2, 10);
  // Test hooks: lets a tester (or the automated playthrough) simulate storage trouble.
  const test = globalThis.__itsTest = globalThis.__itsTest || { failWrites: 0, corruptNextWrite: false };

  let env = null;         // the envelope this tab loaded / last wrote
  let stale = false;
  let unreadable = null;  // the text of a stored save this build cannot read, found when the page opened
  let unreadableTaken = false; // the player downloaded that text
  // A stale tab never gets another chance to save, so its message must say how to keep the change instead.
  const STALE = { ok: false, stale: true, reason: 'this tab is out of date — newer progress was saved in another tab',
    help: 'Use “Download this tab’s version” at the top of the page to keep it.' };
  let generation = 1;          // goes up when the whole save is replaced (restore, recover), so older studio saves cannot land on it

  // ---------------------------------------------------------------------------
  // Storage with stale-tab protection and read-back confirmation
  // ---------------------------------------------------------------------------
  const ls = () => { try { return globalThis.localStorage; } catch (e) { return null; } };
  // null means absent; undefined means we could not look.
  const readRaw = (k) => { try { return ls().getItem(k); } catch (e) { return undefined; } };
  const blocked = 'browser storage is blocked';
  const parseEnv = (raw) => { if (!raw) return null; try { const e = JSON.parse(raw); return e && e.format === H.FORMAT && Number.isInteger(e.rev) && e.data && typeof e.data === 'object' && e.data.character ? e : null; } catch (e) { return null; } };
  function rawWrite(k, v) {
    if (test.failWrites > 0) { test.failWrites--; const e = new Error('The quota has been exceeded.'); e.name = 'QuotaExceededError'; throw e; }
    let val = v;
    if (test.corruptNextWrite && k === KEY) { test.corruptNextWrite = false; val = v.slice(0, Math.floor(v.length / 2)); }
    ls().setItem(k, val);
  }
  // Keep the exact text of a save that cannot be read before anything is written over it. Never replaces an earlier copy.
  function keepAside(raw) {
    for (let n = 1; n < 50; n++) {
      const k = n === 1 ? DAMAGED : DAMAGED + '-' + n;
      const there = readRaw(k);
      if (there === undefined) return undefined;
      if (there === raw) return true;
      if (there !== null) continue;
      try { rawWrite(k, raw); } catch (e) { return false; }
      return readRaw(k) === raw;
    }
    return false;
  }
  // Ask the browser to keep this site's storage (Safari and others may otherwise clear it after a while unused).
  let persistAsked = false;
  function askPersist() {
    if (persistAsked) return;
    persistAsked = true;
    try { const st = navigator.storage; if (st && st.persist) st.persist().catch(() => {}); } catch (e) { /* not offered here */ }
  }
  // Write a new envelope. Refuses when another tab has saved newer progress.
  H.write = (data, opts) => {
    const s = ls();
    if (!s) return { ok: false, reason: 'browser storage is blocked' };
    if (stale) return STALE;
    const storedRaw = readRaw(KEY);
    if (storedRaw === undefined) return { ok: false, reason: blocked };
    const stored = parseEnv(storedRaw);
    const myRev = env ? env.rev : 0;
    if (stored && stored.rev !== myRev) { markStale(); return STALE; }
    if (storedRaw && !stored && !(unreadableTaken && storedRaw === unreadable)) {
      const kept = keepAside(storedRaw);
      if (kept === undefined) return { ok: false, reason: blocked };
      if (!kept) return { ok: false, unreadable: true, reason: 'the save already here can’t be read, and there was no room to keep a copy of it, so it was not written over. Download it first' };
    }
    const next = { format: H.FORMAT, fv: H.FV, rev: (stored ? stored.rev : 0) + 1, savedAt: Date.now(), tab: H.TAB, kind: (opts && opts.kind) || 'save', data };
    const text = JSON.stringify(next);
    // If this write fails, the save kept for "Recover" goes back to the one it was.
    const oldPrev = readRaw(PREV);
    if (oldPrev === undefined) return { ok: false, reason: blocked };
    let changedPrev = false;
    const putPrevBack = () => {
      if (!changedPrev || readRaw(PREV) === oldPrev) return true;
      try { if (oldPrev !== null) s.setItem(PREV, oldPrev); else s.removeItem(PREV); } catch (e) { return false; }
      return readRaw(PREV) === oldPrev;
    };
    try {
      if (stored && opts && opts.keepPrev) {
        rawWrite(PREV, storedRaw);
        changedPrev = true;
        if (readRaw(PREV) !== storedRaw) throw new Error('storage did not confirm the write (read-back mismatch)');
      }
      rawWrite(KEY, text);
    } catch (e) {
      if (!putPrevBack()) return { ok: false, damaged: true, reason: 'storage did not confirm the write (read-back mismatch)' };
      return { ok: false, reason: e && e.name === 'QuotaExceededError' ? 'browser storage is full' : 'storage refused the write (' + (e && e.message) + ')' };
    }
    const back = readRaw(KEY);
    if (back !== text) {
      const theirs = parseEnv(back);
      if (theirs && theirs.tab !== H.TAB) { putPrevBack(); markStale(); return STALE; } // another tab saved in between: that save stays
      // Put back what was there (nothing, for a first save), then look again: the message says only what is true.
      let rollbackFailed = false;
      try { if (storedRaw !== null) s.setItem(KEY, storedRaw); else s.removeItem(KEY); } catch (e) { rollbackFailed = true; }
      const why = 'storage did not confirm the write (read-back mismatch)';
      const restored = readRaw(KEY);
      if (restored === undefined) {
        if (!rollbackFailed) putPrevBack();
        return { ok: false, damaged: true, reason: why };
      }
      if (restored !== storedRaw) return { ok: false, damaged: true, reason: why + ', and ' + (storedRaw !== null ? 'the previous save could not be put back' + (stored && opts && opts.keepPrev && readRaw(PREV) === storedRaw ? ', but a copy of it is kept: use "Recover the save from before the last restore"' : '') : 'the broken piece could not be removed') + '. Keep this page open and download a backup now' };
      if (!putPrevBack()) return { ok: false, damaged: true, reason: why };
      return { ok: false, reason: why + (storedRaw !== null ? '; the previous save was put back' : '; nothing was saved') };
    }
    env = next;
    askPersist();
    return { ok: true, rev: next.rev };
  };
  function markStale() {
    if (stale) return;
    stale = true;
    const bar = document.getElementById('h-stale');
    if (bar) bar.hidden = false;
    showUnsaved();
  }
  globalThis.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const st = parseEnv(e.newValue);
    if (st && env && st.rev !== env.rev && st.tab !== H.TAB) markStale();
  });

  // ---------------------------------------------------------------------------
  // Synthetic city data (stubs)
  // ---------------------------------------------------------------------------
  const p16 = (s) => s.split('').map((c) => (c === 'x' ? 1 : 0));
  H.starterSongs = () => [
    { id: 'song-blockparty', title: 'Block Party Beat', madeIn: 'Echo Studio', bpm: 96, bars: 2,
      drums: { kick: p16('x...x...x..x....'), snare: p16('....x.......x...'), hat: p16('x.x.x.x.x.x.x.x.') },
      bass: [[0, 2, 36], [6, 2, 36], [8, 2, 41], [14, 2, 43], [16, 2, 45], [22, 2, 45], [24, 2, 41], [30, 2, 43]],
      chords: ['C', 'C', 'Am', 'G'],
      melody: [[0, 2, 72], [4, 2, 74], [8, 4, 76], [16, 2, 79], [20, 2, 76], [24, 4, 74]] },
    { id: 'song-rooftop', title: 'Rooftop Groove', madeIn: 'Echo Studio', bpm: 88, bars: 2,
      drums: { kick: p16('x.....x...x.....'), snare: p16('....x.......x..x'), hat: p16('xxxxxxxxxxxxxxxx') },
      bass: [[0, 3, 33], [4, 2, 33], [8, 3, 38], [12, 2, 40], [16, 3, 33], [20, 2, 36], [24, 3, 38], [28, 2, 40]],
      chords: ['Am', 'F', 'C', 'G'],
      melody: [[2, 2, 69], [4, 4, 72], [10, 2, 71], [12, 4, 69], [18, 2, 76], [20, 4, 74], [26, 2, 72], [28, 4, 71]] },
  ];
  const CHORD_TONES = { C: [60, 64, 67], Am: [57, 60, 64], F: [53, 57, 60], G: [55, 59, 62], Dm: [50, 53, 57], Em: [52, 55, 59] };
  H.newData = (name, look) => ({
    character: { name, look },
    wardrobe: { owned: ['city.cap', 'city.shades'], worn: { head: null } },
    songs: H.starterSongs(),
    city: {
      missions: { block: Date.now() - 86400000, rooftop: Date.now() - 80000000, laundromat: 0, junction: 0, studio: 0, festival: 0 },
      crateLane: { crates: 3, favourites: ['crate-07'] },
      arcade: { highScores: { 'beat-catch': 1820 } },
      echoStudio: { lastOpened: 'song-blockparty', sessions: 4 },
    },
    venues: {},
  });

  // ---------------------------------------------------------------------------
  // Host adapter handed to RC.studio.mount()
  // ---------------------------------------------------------------------------
  const SKIN = ['#F6D3B3', '#E8B48A', '#C98B5E', '#9A6440', '#6B4329'];
  const HAIR_COLOR = ['#1F1A24', '#5B3A21', '#B5651D', '#E3B44A', '#E8338A'];
  const TOP = ['#2E56E8', '#E8338A', '#12A383', '#FFB81C', '#7A4DE0', '#1B1838'];
  // Figure drawing in the same 100 x 160 box and style as Riff City 1.0.0's characters.
  // Soft, rounded cartoon characters in a 100 x 160 box (feet at y = 156). Same layout as before, so
  // accessories and studio gear line up. Colours get a gentle top-light shade; eyes have highlights.
  const shade = (hex, f) => {
    const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    return '#' + c.map((v) => Math.round(f > 1 ? v + (255 - v) * (f - 1) : v * f).toString(16).padStart(2, '0')).join('');
  };
  const grad = (id, hex) => `<radialGradient id="${id}" cx="38%" cy="30%" r="75%"><stop offset="0" stop-color="${shade(hex, 1.18)}"/><stop offset="0.65" stop-color="${hex}"/><stop offset="1" stop-color="${shade(hex, 0.78)}"/></radialGradient>`;
  H.figure = (o, wear) => {
    const ink = '#2B2547';
    const skin = SKIN[(o.skin || 0) % 5]; const hairC = HAIR_COLOR[(o.hairColor || 0) % 5]; const top = o.topColor || TOP[(o.top || 0) % 6];
    const gs = 'fs' + skin.slice(1), gt = 'ft' + top.slice(1), gh = 'fh' + hairC.slice(1);
    const defs = `<defs>${grad(gs, skin)}${grad(gt, top)}${grad(gh, hairC)}</defs>`;
    const hairBack = { 1: `<circle cx="50" cy="37" r="28" fill="url(#${gh})"/>`, 3: `<path d="M25 40 Q25 26 50 26 Q75 26 75 40 L76 74 Q63 80 50 78 Q37 80 24 74Z" fill="url(#${gh})"/>` }[o.hair] || '';
    const hairFront = {
      0: `<path d="M28 40 Q27 15 50 14 Q73 15 72 40 Q66 24 52 25 Q38 25 28 40Z" fill="url(#${gh})"/>`,
      1: `<path d="M28 36 Q28 16 50 16 Q72 16 72 36 Q64 26 56 29 Q50 22 44 29 Q36 26 28 36Z" fill="url(#${gh})"/>`,
      2: `<circle cx="50" cy="11" r="10" fill="url(#${gh})"/><path d="M28 40 Q28 17 50 17 Q72 17 72 40 Q64 27 50 27 Q36 27 28 40Z" fill="url(#${gh})"/>`,
      3: `<path d="M27 44 Q26 15 50 15 Q74 15 73 44 Q68 25 50 26 Q32 25 27 44Z" fill="url(#${gh})"/>`,
      4: `<path d="M30 33 Q33 19 50 19 Q67 19 70 33 Q60 26 50 26 Q40 26 30 33Z" fill="${hairC}" opacity="0.45"/>`,
    }[o.hair] || '';
    const acc = {
      headphones: `<path d="M26 40 Q26 12 50 12 Q74 12 74 40" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/><rect x="19" y="33" width="11" height="17" rx="5" fill="#E8338A" stroke="${ink}" stroke-width="2"/><rect x="70" y="33" width="11" height="17" rx="5" fill="#E8338A" stroke="${ink}" stroke-width="2"/>`,
      shades: `<rect x="33" y="35" width="14" height="9" rx="4" fill="${ink}"/><rect x="53" y="35" width="14" height="9" rx="4" fill="${ink}"/><rect x="46" y="37" width="8" height="2" fill="${ink}"/><path d="M36 37 l4 0" stroke="#fff" stroke-width="1.5" opacity="0.7"/>`,
      beanie: `<path d="M27 34 Q28 9 50 9 Q72 9 73 34Z" fill="#12A383" stroke="${ink}" stroke-width="2"/><rect x="25" y="30" width="50" height="8" rx="4" fill="#0E8A6E" stroke="${ink}" stroke-width="2"/><circle cx="50" cy="8" r="4" fill="#0E8A6E"/>`,
      cap: `<path d="M28 32 Q29 12 50 12 Q71 12 72 32Z" fill="#FFB81C" stroke="${ink}" stroke-width="2"/><path d="M50 30 L84 30 Q85 36 72 35 L50 35Z" fill="#FFB81C" stroke="${ink}" stroke-width="2"/>`,
      star: `<path d="M64 84 l3 6 6 1 -4.5 4 1 6 -5.5 -3 -5.5 3 1 -6 -4.5 -4 6 -1Z" fill="#FFB81C" stroke="${ink}" stroke-width="1.5"/>`,
      crown: `<path d="M32 22 L36 6 L44 16 L50 4 L56 16 L64 6 L68 22Z" fill="#FFB81C" stroke="${ink}" stroke-width="2"/>`,
    }[o.accessory] || '';
    const w = wear || [];
    const headStudio = w.some((id) => S.REWARDS[id] && S.REWARDS[id].slot === 'head');
    const studioArt = S.WEAR_ORDER.filter((id) => w.includes(id)).map((id) => S.WEAR_ART[id]).join('');
    const eyes = o.accessory === 'shades' ? '' : `<g class="fig-eyes"><ellipse cx="42" cy="40" rx="3.6" ry="4.2" fill="#fff"/><ellipse cx="58" cy="40" rx="3.6" ry="4.2" fill="#fff"/><circle cx="42.6" cy="40.8" r="2.5" fill="${ink}"/><circle cx="58.6" cy="40.8" r="2.5" fill="${ink}"/><circle cx="43.4" cy="39.6" r="0.9" fill="#fff"/><circle cx="59.4" cy="39.6" r="0.9" fill="#fff"/></g>`;
    const brows = o.accessory === 'shades' ? '' : `<path d="M38 33.5 Q42 31.5 46 33.5 M54 33.5 Q58 31.5 62 33.5" fill="none" stroke="${shade(hairC, 0.8)}" stroke-width="1.8" stroke-linecap="round"/>`;
    return `${defs}<ellipse cx="50" cy="157" rx="25" ry="3.5" fill="#000" opacity="0.14"/><g class="fig-body">
      <rect x="36" y="110" width="12" height="40" rx="6" fill="#2F2B5C"/><rect x="52" y="110" width="12" height="40" rx="6" fill="#2F2B5C"/>
      <path d="M30 147 Q30 142 37 142 L48 142 Q51 142 51 147 L51 152 Q51 155 47 155 L33 155 Q30 155 30 152Z" fill="${ink}"/><path d="M49 147 Q49 142 52 142 L63 142 Q70 142 70 147 L70 152 Q70 155 67 155 L53 155 Q49 155 49 152Z" fill="${ink}"/>
      <path d="M34 77 Q24 88 21 103" stroke="url(#${gt})" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="21" cy="105" r="6.5" fill="url(#${gs})"/>
      <path d="M66 77 Q76 88 79 103" stroke="url(#${gt})" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="79" cy="105" r="6.5" fill="url(#${gs})"/>
      <path d="M31 80 Q31 67 44 67 L56 67 Q69 67 69 80 L69 110 Q69 119 60 119 L40 119 Q31 119 31 110Z" fill="url(#${gt})" stroke="${shade(top, 0.7)}" stroke-width="1.5"/>
      <path d="M44 67 Q50 73 56 67" fill="none" stroke="${shade(top, 0.7)}" stroke-width="1.5"/>
      <rect x="45" y="57" width="10" height="12" rx="3" fill="${shade(skin, 0.9)}"/>
      <g class="fig-head">${hairBack}<ellipse cx="28.5" cy="42" rx="3.5" ry="5" fill="${shade(skin, 0.92)}"/><ellipse cx="71.5" cy="42" rx="3.5" ry="5" fill="${shade(skin, 0.92)}"/>
      <ellipse cx="50" cy="40" rx="21.5" ry="22" fill="url(#${gs})" stroke="${shade(skin, 0.72)}" stroke-width="1.2"/>${hairFront}${brows}${eyes}
      <path d="M44 49 Q50 55 56 49" fill="none" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>
      <ellipse cx="36" cy="47.5" rx="3.6" ry="2.3" fill="#FF6FA5" opacity="0.32"/><ellipse cx="64" cy="47.5" rx="3.6" ry="2.3" fill="#FF6FA5" opacity="0.32"/>
      ${o.accessory === 'star' || (headStudio && ['headphones', 'cap', 'beanie', 'crown'].includes(o.accessory)) ? '' : acc}</g>
      ${o.accessory === 'star' ? acc : ''}${studioArt}</g>`;
  };

  function host() {
    const d = env.data;
    const madeAt = generation;
    return {
      generation: madeAt,
      id: H.profile, // lets the venue tell a remount on the same profile from a different one
      character: () => d.character,
      renderFigure: (look, wear) => H.figure(look, wear),
      wardrobe: {
        grant(id) { if (!d.wardrobe.owned.includes(id)) d.wardrobe.owned.push(id); },
        equip(id) { const slot = (S.REWARDS[id] || {}).slot || 'misc'; if (!d.wardrobe.owned.includes(id)) return; d.wardrobe.worn[slot] = id; },
        unequip(id) { Object.keys(d.wardrobe.worn).forEach((k) => { if (d.wardrobe.worn[k] === id) d.wardrobe.worn[k] = null; }); },
        isWorn: (id) => Object.values(d.wardrobe.worn).includes(id),
        wornStudio: () => wornIds(d),
      },
      songs: {
        list: () => d.songs.map((s) => ({ id: s.id, title: s.title })),
        get: (id) => { const s = d.songs.find((x) => x.id === id); return s ? clone(s) : null; },
        hash: (song) => hashStr(JSON.stringify(song)),
        stems: (song) => {
          const A = S.audio;
          const step = 60 / song.bpm / 4;
          const len = song.bars * 16 * step;
          const key = 'city:' + hashStr(JSON.stringify(song));
          const notes = (arr) => arr.map(([st, l, m]) => ({ t: st * step, d: l * step, m }));
          return {
            len,
            list: [
              { name: 'drums', key: key + ':drums', fn: (sr) => A.synthDrums(sr, song.drums, song.bpm, song.bars) },
              { name: 'bass', key: key + ':bass', fn: (sr) => A.synthBass(sr, notes(song.bass), len + 0.5) },
              { name: 'chords', key: key + ':chords', fn: (sr) => A.synthKeys(sr, song.chords.flatMap((c, i) => CHORD_TONES[c].map((m) => ({ t: i * 8 * step, d: 7 * step, m, a: 0.45 }))), len + 0.5) },
              { name: 'melody', key: key + ':melody', fn: (sr) => A.synthKeys(sr, notes(song.melody), len + 0.5, { gain: 0.24 }) },
            ],
          };
        },
      },
      venue: {
        load: (id) => (d.venues && d.venues[id] ? clone(d.venues[id]) : null),
        save: (id, slice) => {
          if (madeAt !== generation) return Promise.resolve({ ok: false, superseded: true, reason: 'a different save was restored after it was made' });
          // Merge into this tab's current data, not the copy this host object was made from:
          // a save bound to an earlier visit's host must not roll back later progress.
          const next = clone(env.data);
          next.venues = next.venues || {};
          next.venues[id] = slice;
          const r = H.write(next);
          if (r.ok) { env.data = next; rebind(); }
          return Promise.resolve(r);
        },
      },
      exitToMap: () => showMap(),
      text: {
        exit: '← Home', eyebrow: 'Studio Street · your studio',
        wardrobe: 'Studio gear is yours to keep. Whatever you wear here shows on your engineer on the home screen too.',
        songsHeading: 'Or open one of your songs as a separate session version',
        songsOriginal: 'The original song on your home screen stays exactly as it is.',
        outfit: 'in their studio outfit',
      },
    };
  }
  let liveHost = null;
  // After a successful write, the host must keep pointing at the stored data object.
  function rebind() { const fresh = host(); Object.assign(liveHost, fresh); Object.assign(liveHost.wardrobe, fresh.wardrobe); Object.assign(liveHost.songs, fresh.songs); Object.assign(liveHost.venue, fresh.venue); }

  // ---------------------------------------------------------------------------
  // Screens: create character, city map, studio
  // ---------------------------------------------------------------------------
  const app = () => document.getElementById('h-app');
  let booted = false;
  function boot() {
    if (window.studioIncomplete) return;
    // With no storage at all the studio still opens, and says that nothing is saved. A storage that is there but would not
    // be read must not be taken for "no save yet": look once more, then ask for a reload.
    const looked = readRaw(KEY), raw = !ls() ? null : looked === undefined ? readRaw(KEY) : looked;
    if (raw === undefined) {
      clear(app()).appendChild(h('section.h-card', { role: 'alert' }, h('p', 'Your saved progress could not be read just now, so the studio has not started. Nothing was changed.'),
        h('button.btn.primary', { type: 'button', id: 'h-reload', onclick: () => location.reload() }, 'Reload')));
      return;
    }
    env = parseEnv(raw);
    unreadable = raw && !env ? raw : null;
    const pl = document.getElementById('h-profile'); if (pl) pl.textContent = H.profile === 'A' ? '' : 'Profile ' + H.profile;
    if (!env) { showCreate(); booted = true; return; }
    applyPrefs();
    const place = recall();
    if (place && place.where === 'studio') enterStudio(place); else showMap();
    booted = true;
  }
  H.boot = boot;

  // ---------------------------------------------------------------------------
  // Character: create, or edit later. Every look option is a plain choice (no dragging).
  // ---------------------------------------------------------------------------
  const LOOK_OPTS = {
    skin: ['Lightest', 'Light', 'Medium', 'Deep', 'Deepest'],
    hair: ['Short', 'Curls', 'Bun', 'Long', 'Shaved'],
    hairColor: ['Black', 'Brown', 'Auburn', 'Blond', 'Pink'],
    top: ['Blue', 'Pink', 'Green', 'Gold', 'Purple', 'Navy'],
    accessory: [['none', 'None'], ['shades', 'Shades'], ['beanie', 'Beanie'], ['cap', 'Cap'], ['star', 'Star pin'], ['crown', 'Crown']],
  };
  function characterForm(start, onSave, saveLabel, extra) {
    const look = Object.assign({ skin: 2, hair: 1, hairColor: 2, top: 4, accessory: 'shades' }, start.look);
    const name = h('input', { type: 'text', id: 'h-name', value: start.name, maxlength: 30, 'aria-label': 'Name' });
    const prev = h('div.h-prev');
    const draw = () => { prev.replaceChildren(svg(`<svg viewBox="0 0 100 160" width="96" height="154" aria-hidden="true">${H.figure(look, start.wear || [])}</svg>`)); };
    const pick = (label, key) => {
      const opts = LOOK_OPTS[key].map((o, i) => (Array.isArray(o) ? o : [i, o]));
      const sel = h('select', { 'aria-label': label, dataset: { look: key } }, opts.map(([v, t]) => h('option', { value: v }, t)));
      sel.value = String(look[key]);
      sel.addEventListener('change', () => { look[key] = key === 'accessory' ? sel.value : Number(sel.value); draw(); });
      return h('label.h-field', h('span', label), sel);
    };
    draw();
    return h('div.h-row.h-charform', prev, h('div.h-fields', h('label.h-field', h('span', 'Name'), name),
      pick('Skin', 'skin'), pick('Hair', 'hair'), pick('Hair colour', 'hairColor'), pick('Top', 'top'), pick('Extra', 'accessory'),
      h('div.h-row', h('button.btn.primary', { id: 'h-create', onclick: () => onSave((name.value || '').trim() || 'Engineer', Object.assign({}, look)) }, saveLabel), extra || null)));
  }

  function showCreate() {
    if (RC.studio.unmount) RC.studio.unmount();
    const el = clear(app());
    const goodPrev = unreadable ? parseEnv(readRaw(PREV)) : null;
    el.appendChild(h('main.h-home.h-create',
      h('header.h-hero', h('p.h-logo', h('span', 'IN THE'), h('span', 'STUDIO')), h('p.h-tag', 'Become a recording engineer. Patch the cables, place the mics, shape the sound, and make the record.')),
      unreadable ? h('section.h-card.h-notsaved', { role: 'alert', id: 'h-unreadable' }, h('h2', 'There is a save here that can’t be read'),
        h('p', 'It is damaged, or it came from a different version. It has not been changed. If you have a backup file, restore it below. If you start again, a copy of the damaged save is kept first.'),
        h('div.h-row',
          goodPrev ? h('button.btn.primary', { id: 'h-recover', type: 'button', onclick: recoverPrev }, '↶ Recover ' + goodPrev.data.character.name + ', saved ' + new Date(goodPrev.savedAt).toLocaleString()) : null,
          h('button.btn', { id: 'h-take-unreadable', type: 'button', onclick: takeUnreadable }, '⬇ Download the damaged save'))) : null,
      h('section.h-card', h('h1', 'Make your engineer'),
        h('p', 'Pick a name and a look. You can change them any time from the home screen.'),
        characterForm({ name: '', look: {} }, (nm, look) => {
          const r = H.write(H.newData(nm, look));
          if (!r.ok) { alertBox('Could not save your engineer: ' + r.reason); return; }
          showMap();
        }, 'Start', h('button.btn', { id: 'h-restore-empty', onclick: () => pickRestore() }, 'Restore from a backup instead')))));
    // With a damaged save, start at that notice: focusing the name box would scroll past it on a phone.
    const n = unreadable ? el.querySelector('#h-unreadable button') : document.getElementById('h-name'); if (n) n.focus();
  }

  // The damaged text exactly as stored, for safekeeping. It is not a backup file and cannot be restored here.
  function takeUnreadable() {
    const a = h('a', { href: URL.createObjectURL(new Blob([unreadable], { type: 'text/plain' })), download: 'In the Studio - damaged save - ' + new Date().toISOString().slice(0, 10) + '.txt' });
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    unreadableTaken = true;
    toast('Downloaded the damaged save. Keep the file; nothing here was changed.');
  }

  function showEditCharacter() {
    const el = clear(app());
    const d = env.data;
    el.appendChild(h('main.h-home', h('section.h-card', h('h1', 'Edit your engineer'),
      characterForm({ name: d.character.name, look: d.character.look, wear: wornIds(d) }, (nm, look) => {
        const next = clone(d); next.character = { name: nm, look };
        const r = H.write(next);
        if (!r.ok) { alertBox('Not saved: ' + r.reason + (r.damaged ? '.' : '. Nothing was changed.')); return; }
        showMap(); toast('Saved.');
      }, 'Save changes', h('button.btn', { onclick: () => showMap() }, 'Cancel')))));
    if (booted) el.querySelector('#h-name').focus();
  }
  // Only studio gear this version knows (a newer backup or tab may name gear this build doesn't have).
  const wornIds = (d) => Object.values((d.wardrobe && d.wardrobe.worn) || {}).filter((x) => typeof x === 'string' && x.startsWith('wear.') && S.REWARDS[x]);

  // ---------------------------------------------------------------------------
  // Home screen
  // ---------------------------------------------------------------------------
  let songPlayer = null;
  let songTimer = 0;
  function playSong(song, btn) {
    const A = S.audio;
    clearTimeout(songTimer);
    if (!songPlayer) songPlayer = A.player('home-song');
    if (songPlayer.playing && btn.dataset.on === '1') { songPlayer.stop(); btn.dataset.on = '0'; btn.textContent = '▶ Play'; return; }
    document.querySelectorAll('.h-song button[data-on="1"]').forEach((b) => { b.dataset.on = '0'; b.textContent = '▶ Play'; });
    const stems = host().songs.stems(clone(song));
    songPlayer.play(S.mixer.graph(stems.list, S.mixer.defaultMix(stems.list.map((x) => x.name)), { len: stems.len }), { onEnd: () => { btn.dataset.on = '0'; btn.textContent = '▶ Play'; } });
    btn.dataset.on = '1'; btn.textContent = '■ Stop';
    songTimer = setTimeout(() => { if (songPlayer.playing && btn.dataset.on === '1') { songPlayer.stop(); btn.dataset.on = '0'; btn.textContent = '▶ Play'; } }, 12000);
  }

  // If the home screen can't be drawn, show a plain one that still offers backup, restore and recover.
  function showMap() {
    try { drawMap(); } catch (e) {
      console.error('[harness] home screen', e);
      const el = clear(app());
      el.appendChild(h('section.h-home', h('section.h-card', h('h1', 'The home screen couldn\'t be shown'),
        h('p', 'Your save hasn\'t been changed. You can download a backup, restore one, or try again.'),
        h('div.h-row',
          h('button.btn', { id: 'h-backup', onclick: downloadBackup }, '⬇ Download a backup'),
          h('button.btn', { id: 'h-restore', onclick: () => pickRestore() }, '⬆ Restore from a backup…'),
          readRaw(PREV) ? h('button.btn', { id: 'h-recover', onclick: recoverPrev }, '↶ Recover the save from before the last restore') : null,
          h('button.btn.primary', { onclick: () => location.reload() }, 'Try again')))));
    }
  }
  function drawMap() {
    if (RC.studio.unmount) RC.studio.unmount();
    if (env) remember({ where: 'map' });
    S.audio.stopAll && S.audio.stopAll();
    applyPrefs();
    const el = clear(app());
    const d = env.data;
    const worn = wornIds(d);
    const studio = d.venues && d.venues.studio;
    const chk = studio ? S.save.check(studio) : null;
    const sum = chk && chk.ok ? S.save.summary(chk.slice) : null;
    const place = recall();
    const prefs = d.prefs || {};
    const setPref = (k, v) => {
      const next = clone(env.data); next.prefs = Object.assign({}, next.prefs, { [k]: v });
      const r = H.write(next);
      if (!r.ok) { document.getElementById('h-pref-motion').checked = reduceMotionOn(prefs); toast('Not saved: ' + r.reason, 'warn'); return; }
      applyPrefs(); toast('Saved.');
    };
    el.appendChild(h('main.h-home',
      h('header.h-hero', h('p.h-logo', h('span', 'IN THE'), h('span', 'STUDIO')), h('p.h-tag', 'Become a recording engineer. Patch the cables, place the mics, shape the sound, and make the record.')),
      h('div.h-row.h-who', svg(`<svg viewBox="0 0 100 160" width="90" height="144" role="img" aria-label="${S.esc(d.character.name)}">${H.figure(d.character.look, worn)}</svg>`),
        h('div.h-whotext', h('p.h-eyebrow', chk && chk.ok ? S.save.rank(chk.slice).title : 'Trainee'), h('h1', d.character.name),
          h('p.small', 'Wearing: ' + (worn.length ? worn.map((w) => S.REWARDS[w].name).join(', ') : 'your own outfit') + '. Songs: ' + d.songs.length + '.'),
          sum ? h('ul.h-stats', h('li', h('b', sum.activitiesDone + '/12'), ' activities'), h('li', h('b', sum.hatched + '/5'), ' creatures'), h('li', h('b', String(sum.wearables + sum.decor)), ' rewards'), h('li', h('b', String(sum.sessions)), ' saved mixes')) : h('p.small', 'Your first session is waiting.'),
          h('button.btn.small', { id: 'h-edit-char', onclick: showEditCharacter }, '✎ Edit name and look'))),
      h('div', { id: 'h-unsaved' }),
      h('button.h-place.studio', { id: 'h-go-studio', onclick: () => enterStudio(place && place.where === 'studio' ? place : null) },
        h('b', '🎧 ' + (sum && sum.jobsDone ? 'Back to the studio' : 'Enter the studio')),
        h('small', sum ? (sum.jobsDone ? sum.activitiesDone + ' of 12 activities done · ' + sum.hatched + ' of 5 Sound Eggs hatched' : 'Benny has your first job ready at the Patch Wall') : 'Benny has your first job ready at the Patch Wall')),
      h('section.h-card', h('h2', 'Your songs'),
        h('p.small', 'In the studio, Free Mix can open any of these as a separate session version. The originals here never change.'),
        h('ul.h-songs', d.songs.map((sg) => {
          const b = h('button.btn.small', { type: 'button', dataset: { song: sg.id }, onclick: () => playSong(sg, b) }, '▶ Play');
          return h('li.h-song', { role: 'group', 'aria-label': sg.title }, h('span', h('b', sg.title), h('small', ' · ' + sg.bpm + ' BPM')), b);
        }))),
      h('section.h-card', h('h2', 'Settings'),
        h('label.h-check', h('input', { type: 'checkbox', id: 'h-pref-motion', checked: reduceMotionOn(prefs), onchange: (e) => setPref('reducedMotion', e.target.checked) }), h('span', 'Reduce motion (no spinning reels, blinking lights or animated scopes)')),
        h('p.small', 'Listening volume and visual help are inside the studio. Visual help earns the same rewards.')),
      h('section.h-card', h('h2', 'Saves and backups'),
        h('p.small', 'Saved automatically in this browser. Last saved ' + new Date(env.savedAt).toLocaleString() + ' (revision ' + env.rev + '). A backup file holds everything: your engineer, songs, studio progress, rewards and mixes.'),
        h('p.small', { id: 'h-last-backup' }, Number.isFinite(prefs.lastBackup) ? 'Last backup downloaded ' + new Date(prefs.lastBackup).toLocaleString() + '.' : 'No backup downloaded yet.'),
        h('p.small', 'On iPhone and iPad, the Home Screen app and Safari keep separate saves, and a browser can clear saves for a site you haven\'t opened in a while. Download a backup now and then to keep your studio safe.'),
        h('div.h-row',
          h('button.btn', { id: 'h-backup', onclick: downloadBackup }, '⬇ Download a backup'),
          h('button.btn', { id: 'h-restore', onclick: () => pickRestore() }, '⬆ Restore from a backup…'),
          readRaw(PREV) ? h('button.btn', { id: 'h-recover', onclick: recoverPrev }, '↶ Recover the save from before the last restore') : null)),
      h('details.h-tools', h('summary', 'Advanced: profiles and test tools'),
        h('p.small', 'Profile ' + H.profile + '. Each profile is a separate save slot in this browser.'),
        h('div.h-row',
          h('a.btn.small', { href: '?profile=' + (H.profile === 'A' ? 'B' : 'A') }, 'Switch to profile ' + (H.profile === 'A' ? 'B' : 'A')),
          h('button.btn.small', { id: 'h-sim-full', onclick: () => { test.failWrites = 3; toast('Next 3 writes will fail as if storage is full.'); } }, 'Simulate full storage'),
          h('button.btn.small', { id: 'h-sim-corrupt', onclick: () => { test.corruptNextWrite = true; toast('The next save write will be cut short.'); } }, 'Simulate a failed write')),
        studio ? h('div.h-row', h('button.btn.small', { id: 'h-reset-studio', onclick: confirmResetStudio }, 'Reset studio progress…')) : null),
      h('footer.h-foot', 'In the Studio ' + S.VERSION + ' · runs entirely in this browser · no microphone, uploads or accounts')));
    showUnsaved();
    const heading = el.querySelector('h1');
    // Not when the page has only just opened: focus starts at the top then.
    if (heading && booted) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }
  // Reduce motion: the player's own choice wins. Until they choose, follow the device setting.
  const deviceReducesMotion = () => { try { return Boolean(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } };
  const reduceMotionOn = (prefs) => (prefs && typeof prefs.reducedMotion === 'boolean' ? prefs.reducedMotion : deviceReducesMotion());
  // A studio change that storage refused after the player left: say so here, where they can act on it.
  function showUnsaved() {
    const box = document.getElementById('h-unsaved');
    if (!box) return;
    clear(box);
    const kept = env && S.unsavedFor(host());
    if (!kept) return;
    if (stale) {
      box.appendChild(h('div.h-card.h-notsaved', { role: 'alert' },
        h('p', h('b', 'Your last studio change can’t be saved from this tab. '), 'Newer progress was saved in another tab, and this change was not put on top of it.'),
        h('p', 'To keep the change, download this tab’s version. After loading the newer progress, “Restore from a backup” shows you what is in that file, and replaces nothing until you say so.'),
        h('div.h-row',
          h('button.btn.primary', { id: 'h-keep-tab', type: 'button', onclick: H.downloadThisTab }, '⬇ Download this tab’s version'),
          h('button.btn', { id: 'h-load-newer', type: 'button', onclick: () => location.reload() }, 'Load the newer progress'))));
      return;
    }
    box.appendChild(h('div.h-card.h-notsaved', { role: 'alert' },
      h('p', h('b', 'Your last studio change is not saved yet. '), 'Reason: ' + kept.reason + '. It is still safe in this tab. Do not close the tab until it is saved.'),
      h('button.btn.primary', { id: 'h-retry-save', type: 'button', onclick: () => {
        const owner = generation;
        S.retryUnsaved(host()).then((r) => {
          if (!box.isConnected || owner !== generation) return;
          if (r.ok) { showMap(); toast('Saved. Nothing was lost.', 'ok'); } else { showUnsaved(); toast('Still not saved: ' + r.reason, 'warn'); }
        });
      } }, 'Try saving again')));
  }
  S.bus.on('unsaved', showUnsaved);
  function applyPrefs() {
    document.documentElement.classList.toggle('reduce-motion', Boolean(env) && reduceMotionOn(env.data.prefs));
  }

  // Where the player is: kept in its own key (a convenience, not part of the save or backups).
  function remember(place) { try { ls().setItem(PLACE, JSON.stringify(place)); } catch (e) { /* only a convenience */ } }
  function recall() { try { const p = JSON.parse(readRaw(PLACE) || 'null'); return p && typeof p === 'object' ? p : null; } catch (e) { return null; } }
  const RESUMABLE = ['lobby', 'room', 'lounge', 'lab', 'golden', 'freemix', 'showcase'];
  S.bus.on('screen', ({ name, arg }) => {
    if (RESUMABLE.includes(name)) remember({ where: 'studio', screen: name, arg: typeof arg === 'string' ? arg : null });
    else if (name === 'job' && S.jobs[arg]) remember({ where: 'studio', screen: 'room', arg: S.jobs[arg].room, job: arg });
    else if (name === 'done') {
      remember({ where: 'studio', screen: 'lobby', arg: null });
      // Every third finished job, a one-line reminder to download a backup.
      const jobs = (S.slice && S.slice.jobs) || {};
      const plays = Object.keys(jobs).reduce((n, k) => n + ((jobs[k] && jobs[k].plays) || 0), 0);
      if (plays > 0 && plays % 3 === 0) S.ui.deadline(() => S.ui.toast('Download a backup to keep your studio safe (home screen, Saves and backups).'), 900)();
    }
  });

  function enterStudio(place) {
    const el = clear(app());
    const mountEl = h('div', { id: 'its-root' });
    el.appendChild(mountEl);
    liveHost = host();
    S.mount(mountEl, liveHost);
    if (place && RESUMABLE.includes(place.screen) && place.screen !== 'lobby' && (place.screen !== 'room' || S.ROOMS[place.arg])) S.go(place.screen, place.arg || undefined);
    if (place && place.job && S.jobs[place.job]) {
      const t = S.jobs[place.job].title;
      const j = S.slice && S.slice.jobs && S.slice.jobs[place.job];
      const kept = place.job === 'finale' && j && j.data && j.data.wip;
      S.ui.deadline(() => S.ui.toast(kept
        ? 'Welcome back. You were in the middle of ' + t + ': your take, patch and mix are kept. Open it again to carry on.'
        : 'Welcome back. You were in the middle of ' + t + ': its checklist starts fresh, and everything you finished or earned is saved.'), 60)();
    }
  }

  // ---------------------------------------------------------------------------
  // Backup and restore
  // ---------------------------------------------------------------------------
  const b64e = (str) => btoa(unescape(encodeURIComponent(str)));
  const b64d = (str) => decodeURIComponent(escape(atob(str)));
  H.makeBackup = (data) => {
    const body = { format: 'ITS-HARNESS-BACKUP', fv: H.FV, createdAt: Date.now(), profile: H.profile, data };
    body.check = hashStr(JSON.stringify(data));
    return H.BACKUP_PREFIX + b64e(JSON.stringify(body));
  };
  const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  const notesAreValid = (notes) => Array.isArray(notes) && notes.every((note) =>
    Array.isArray(note) && note.length === 3 && note.every(Number.isFinite));
  const songIsValid = (song) => record(song) && typeof song.id === 'string' && typeof song.title === 'string' &&
    Number.isFinite(song.bpm) && song.bpm > 0 && Number.isInteger(song.bars) && song.bars > 0 &&
    record(song.drums) && ['kick', 'snare', 'hat'].every((drum) => song.drums[drum] === undefined ||
      (Array.isArray(song.drums[drum]) && song.drums[drum].every((step) => typeof step === 'boolean' || Number.isFinite(step)))) &&
    notesAreValid(song.bass) && notesAreValid(song.melody) && Array.isArray(song.chords) &&
    song.chords.every((chord) => typeof chord === 'string' && Object.prototype.hasOwnProperty.call(CHORD_TONES, chord));
  // Parse and validate a backup. Never touches storage.
  H.readBackup = (text) => {
    const t = String(text || '').trim();
    // The ITSTEST1: prefix stays the file format (old backups keep working); only the wording changed.
    if (!t.startsWith(H.BACKUP_PREFIX)) return { ok: false, error: 'This file isn\'t an In the Studio backup. Choose the .txt file you saved with “Download a backup”.' };
    let body;
    try { body = JSON.parse(b64d(t.slice(H.BACKUP_PREFIX.length))); } catch (e) { return { ok: false, error: 'This backup is damaged: it can\'t be decoded.' }; }
    if (!record(body) || body.format !== 'ITS-HARNESS-BACKUP' || !record(body.data)) return { ok: false, error: 'This backup is damaged: required parts are missing.' };
    if (!Number.isInteger(body.fv) || body.fv > H.FV) return { ok: false, newer: true, error: 'This backup was made by a newer version (format ' + body.fv + '). This build reads format ' + H.FV + '. Nothing was changed.' };
    if (hashStr(JSON.stringify(body.data)) !== body.check) return { ok: false, error: 'This backup is damaged: its contents don\'t match its checksum.' };
    const d = body.data;
    const look = d.character && d.character.look;
    if (!record(d.character) || typeof d.character.name !== 'string' || !record(look) ||
        ['skin', 'hairColor', 'top'].some((key) => look[key] !== undefined && (!Number.isInteger(look[key]) || look[key] < 0)) ||
        (look.topColor && (typeof look.topColor !== 'string' || !/^#[\da-f]{6}$/i.test(look.topColor)))) {
      return { ok: false, error: 'This backup is damaged: the character is missing or invalid.' };
    }
    if (!record(d.wardrobe) || !Array.isArray(d.wardrobe.owned) || !record(d.wardrobe.worn) ||
        Object.values(d.wardrobe.worn).some((item) => item !== null && typeof item !== 'string') || !record(d.city)) {
      return { ok: false, error: 'This backup is damaged: the wardrobe or city progress is missing or invalid.' };
    }
    // Studio gear this version doesn't know (from a newer version) is taken off, not worn; it stays in the owned list.
    Object.keys(d.wardrobe.worn).forEach((slot) => { const id = d.wardrobe.worn[slot]; if (typeof id === 'string' && id.startsWith('wear.') && !S.REWARDS[id]) d.wardrobe.worn[slot] = null; });
    if (!Array.isArray(d.songs)) return { ok: false, error: 'This backup is damaged: the song list is missing.' };
    const invalidSong = d.songs.findIndex((song) => !songIsValid(song));
    if (invalidSong !== -1) return { ok: false, error: 'This backup is damaged: Song ' + (invalidSong + 1) + ' has missing or invalid music data.' };
    let studio = null;
    if (d.venues && d.venues.studio) {
      const r = S.save.check(d.venues.studio);
      if (!r.ok) return { ok: false, newer: r.newer, error: (r.newer ? '' : 'The studio part of this backup is damaged. ') + r.error + ' Nothing was changed.' };
      studio = r.slice;
    }
    return { ok: true, body, data: d, studio };
  };

  function downloadBackup() {
    const raw = readRaw(KEY);
    if (raw === undefined) { toast(blocked, 'warn'); return; }
    const fresh = parseEnv(raw);
    if (!fresh) { toast('Nothing saved yet.'); return; }
    // A studio change that storage refused is only in this tab. Put it in the file too, unless newer progress from another tab is stored.
    const kept = !stale && env && fresh.rev === env.rev ? S.unsavedFor(host()) : null;
    const data = clone(fresh.data);
    if (kept) data.venues = Object.assign({}, data.venues, { studio: clone(kept.snapshot) });
    saveFile(data, 'In the Studio backup');
    const missing = !kept && env && S.unsavedFor(host());
    toast(missing ? 'Backup downloaded, without this tab’s last studio change. Use “Download this tab’s version” to keep that.'
      : 'Backup downloaded. It includes your character, songs, city progress and all your studio work' + (kept ? ', and the change that is not saved yet.' : '.'));
    // Remember when (shown on the Saves card). Only if this tab is current; the backup itself is already made.
    if (!stale && env && env.rev === fresh.rev) {
      const next = clone(env.data); next.prefs = Object.assign({}, next.prefs, { lastBackup: Date.now() });
      const result = H.write(next);
      if (result.ok) { const lb = document.getElementById('h-last-backup'); if (lb) lb.textContent = 'Last backup downloaded ' + new Date(next.prefs.lastBackup).toLocaleString() + '.'; }
      else toast('Not saved: ' + result.reason, 'warn');
    }
  }
  // What this tab has, unsaved studio change included, as an ordinary backup file. Storage is not touched.
  H.downloadThisTab = () => {
    if (!env) return;
    const data = clone(env.data);
    const kept = S.unsavedFor(host());
    const slice = S.liveSlice() || (kept && clone(kept.snapshot));
    if (slice) data.venues = Object.assign({}, data.venues, { studio: slice });
    saveFile(data, 'In the Studio - this tab');
    toast('Downloaded this tab’s version. The newer progress from the other tab was not changed.');
  };
  function saveFile(data, title) {
    const text = H.makeBackup(data);
    const blob = new Blob([text], { type: 'text/plain' });
    const a = h('a', { href: URL.createObjectURL(blob), download: title + ' - ' + data.character.name.replace(/[^A-Za-z0-9 -]/g, '') + ' - ' + new Date().toISOString().slice(0, 10) + '.txt' });
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  let picker = null, request = 0;
  function pickRestore() {
    const mine = ++request, owner = app().firstElementChild, record = generation;
    const current = () => mine === request && owner && owner.isConnected && record === generation;
    if (picker) picker.remove();
    const input = h('input', { type: 'file', accept: '.txt,text/plain', id: 'h-file', style: { position: 'fixed', left: '-9999px' } });
    picker = input;
    const retire = () => { input.remove(); if (picker === input) picker = null; };
    input.addEventListener('cancel', retire, { once: true });
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      retire();
      if (!f || !current()) return;
      let text;
      try { text = await f.text(); }
      catch (e) { if (current()) toast('Could not read the backup. Nothing was changed.', 'warn'); return; }
      if (current()) previewRestore(text);
    });
    document.body.appendChild(input);
    input.click();
  }
  H.previewRestore = previewRestore;
  function previewRestore(text) {
    const r = H.readBackup(text);
    if (!r.ok) { dialog('Can\'t restore this backup', h('p', { id: 'h-restore-error' }, r.error), [h('button.btn.primary', { onclick: closeDialog }, 'OK')]); return; }
    const d = r.data; const sum = r.studio ? S.save.summary(r.studio) : null;
    const cur = env ? env.data : null;
    dialog('Restore this backup?', h('div', { id: 'h-preview' },
      h('div.h-row', svg(`<svg viewBox="0 0 100 160" width="70" height="112" aria-hidden="true">${H.figure(d.character.look, Object.values(d.wardrobe.worn || {}).filter((x) => x && x.startsWith('wear.')))}</svg>`),
        h('ul', h('li', 'Character: ', h('b', d.character.name)), h('li', 'Songs: ' + d.songs.length + ' (' + d.songs.map((s) => s.title).join(', ') + ')'),
          h('li', 'Settings and every other part of the save are included'),
          h('li', 'Studio: ' + (sum ? sum.activitiesDone + '/12 activities, ' + sum.wearables + ' wearables, ' + sum.decor + ' decorations, ' + sum.hatched + ' creatures, ' + sum.sessions + ' session versions' : 'not visited yet')),
          h('li', 'Backup made ' + new Date(r.body.createdAt).toLocaleString()))),
      h('p.small', cur ? 'This replaces profile ' + H.profile + ' (' + cur.character.name + '). The current save is kept as a recoverable copy first.' : 'Profile ' + H.profile + ' is empty.')),
      [h('button.btn', { id: 'h-restore-cancel', onclick: () => { closeDialog(); toast('Restore cancelled. Nothing was changed.'); } }, 'Cancel'),
        h('button.btn.primary', { id: 'h-restore-confirm', onclick: () => doRestore(r.data) }, 'Restore')]);
  }
  function doRestore(data) {
    closeDialog();
    const res = H.write(clone(data), { keepPrev: true, kind: 'restore' });
    if (!res.ok) { dialog('Restore did not complete', h('p', { id: 'h-restore-error' }, (res.damaged ? '' : 'Nothing was replaced: ') + res.reason + '.'), [h('button.btn.primary', { onclick: closeDialog }, 'OK')]); return; }
    generation++;
    showMap();
    toast('Restore complete — storage confirmed the write (revision ' + env.rev + ').', 'ok');
  }
  // Reset studio progress (for a shared device or a classroom): clears only the studio part of this
  // profile. The engineer, songs, wardrobe and settings stay. The current save is kept as the recoverable copy.
  function confirmResetStudio() {
    const cur = env && env.data;
    if (!cur || !cur.venues || !cur.venues.studio) { toast('There is no studio progress to reset.'); return; }
    dialog('Reset studio progress?', h('div', { id: 'h-reset-preview' },
      h('p', 'This clears ' + cur.character.name + '\'s studio jobs, studio rewards, Sound Eggs and saved mixes in profile ' + H.profile + ', so the studio starts again from the first job.'),
      h('p.small', 'Your engineer, your songs and anything already in your wardrobe stay. The current save is kept as a recoverable copy first, so "Recover the save from before the last restore" can undo this. Download a backup first if you want to keep this studio for good.')),
    [h('button.btn', { id: 'h-reset-cancel', onclick: () => { closeDialog(); toast('Nothing was changed.'); } }, 'Cancel'),
      h('button.btn.primary', { id: 'h-reset-confirm', onclick: doResetStudio }, 'Reset the studio')]);
  }
  function doResetStudio() {
    closeDialog();
    const next = clone(env.data);
    next.venues = Object.assign({}, next.venues);
    delete next.venues.studio;
    const res = H.write(next, { keepPrev: true, kind: 'reset-studio' });
    if (!res.ok) { dialog('Reset did not complete', h('p', { id: 'h-reset-error' }, (res.damaged ? '' : 'Nothing was changed: ') + res.reason + '.'), [h('button.btn.primary', { onclick: closeDialog }, 'OK')]); return; }
    generation++; // a studio change still waiting to be saved belongs to the studio that was just reset
    showMap();
    toast('Studio progress reset. Your engineer and songs are unchanged.', 'ok');
  }
  function recoverPrev() {
    const prior = readRaw(PREV);
    if (prior === undefined) { toast(blocked, 'warn'); return; }
    const prev = parseEnv(prior);
    if (!prev) { toast('No previous save to recover.'); return; }
    const curRaw = readRaw(KEY);
    if (curRaw === undefined) { toast(blocked, 'warn'); return; }
    const res = H.write(prev.data, { keepPrev: true, kind: 'recover' });
    if (res.ok) { generation++; const readable = Boolean(parseEnv(curRaw)); showMap(); toast(readable ? 'Recovered the save from before the restore. (The restored one is now the recoverable copy.)' : 'Recovered your earlier save. A copy of the damaged one was kept.'); }
    else toast('Could not recover: ' + res.reason, 'warn');
  }

  // ---------------------------------------------------------------------------
  // Small UI bits
  // ---------------------------------------------------------------------------
  function toast(msg, kind) {
    const box = document.getElementById('h-toasts');
    const t = h('div.h-toast' + (kind ? '.' + kind : ''), { role: 'status' }, msg);
    box.appendChild(t);
    setTimeout(() => t.remove(), 5000);
  }
  let dlg = null;
  // Home-screen dialogs follow the studio's dialog pattern: labelled by the title, described by the body,
  // Tab stays inside, and Escape presses the first (safe) button: Cancel, OK or Start fresh.
  let dlgKey = null; let dlgPrev = null; let dlgN = 0;
  function dialog(title, body, actions) {
    closeDialog();
    const prev = document.activeElement;
    const tid = 'h-dlg-title-' + (++dlgN);
    if (body && !body.id) body.id = 'h-dlg-body-' + dlgN;
    const panel = h('div.h-dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': tid }, h('h2', { id: tid }, title), body, h('div.h-row.h-actions', actions));
    if (body && body.id) panel.setAttribute('aria-describedby', body.id);
    dlg = h('div.h-shade', panel);
    dlgKey = (e) => {
      if (!dlg) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        const safe = dlg.querySelector('.h-actions button');
        if (safe) safe.click(); else closeDialog();
        return;
      }
      if (e.key !== 'Tab') return;
      const f = Array.from(panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
        .filter((x) => !x.disabled && !x.hidden && x.getClientRects().length);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (!panel.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', dlgKey, true);
    dlgPrev = prev;
    document.body.appendChild(dlg);
    const b = dlg.querySelector('.h-actions button'); if (b) b.focus();
  }
  function closeDialog() {
    if (dlgKey) { document.removeEventListener('keydown', dlgKey, true); dlgKey = null; }
    if (dlg) { dlg.remove(); dlg = null; }
    const prev = dlgPrev; dlgPrev = null;
    // Give focus back to where it was, if that is still on the page and nothing else took it.
    if (prev && prev.focus && document.contains(prev) && (!document.activeElement || document.activeElement === document.body || !document.contains(document.activeElement))) prev.focus();
  }
  function alertBox(msg) { dialog('Something went wrong', h('p', msg), [h('button.btn.primary', { onclick: closeDialog }, 'OK')]); }

  document.addEventListener('DOMContentLoaded', boot);
})(globalThis.RC || (globalThis.RC = {}));

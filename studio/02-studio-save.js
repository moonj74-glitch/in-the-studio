/* In the Studio — the venue's save slice, reward catalogue and one-time awards.
   The slice is designed to live at venues.studio inside the city save, with its own
   version number (v) so future venues can sit beside it under venues.<id>.
   Every one-time item is an entry in a map keyed by id, so replaying a job or
   restoring a backup can never hand out the same item twice. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { clone, clamp } = S.util;

  S.JOB_IDS = ['first', 'where', 'cable', 'mic', 'room', 'hotline', 'taketwo', 'reverb', 'echo', 'flange', 'comp', 'makeroom', 'finale', 'phase'];
  // The twelve listed activities (the first session is the opening job before them).
  // 'phase' (added 2026-12-18, section F) is a bonus job: playable and rewarded
  // like any job, but not counted toward the twelve-activity cap/rank design.
  S.ACTIVITY_IDS = S.JOB_IDS.filter((id) => id !== 'first' && id !== 'phase');

  S.REWARDS = {
    'wear.headphones': { kind: 'wearable', slot: 'head', name: 'Engineer headphones', from: 'First session: "I can\'t hear myself"' },
    'wear.lanyard': { kind: 'wearable', slot: 'neck', name: 'Session lanyard', from: 'Where\'s the Sound?' },
    'wear.cablenecklace': { kind: 'wearable', slot: 'neck', name: 'Patch-cable necklace', from: 'Cable Crew' },
    'wear.goldpin': { kind: 'wearable', slot: 'pin', name: 'Golden Ears pin', from: 'Five right answers in Golden Ears' },
    'wear.jacket': { kind: 'wearable', slot: 'top', name: 'Studio crew jacket', from: 'The Session Finale' },
    'wear.cap': { kind: 'wearable', slot: 'head', name: 'Producer cap', from: 'Finish all twelve studio activities' },
    'wear.rainbow': { kind: 'wearable', slot: 'head', name: 'Rainbow-cable headphones', from: 'Collect all five rare creature variants' },
    'decor.onair': { kind: 'decor', name: 'ON AIR light', from: 'Mic Detective' },
    'decor.lavalamp': { kind: 'decor', name: 'Lava lamp', from: 'Room Rescue' },
    'decor.talkback': { kind: 'decor', name: 'Talkback mic', from: 'Headphone Hotline' },
    'decor.tapemachine': { kind: 'decor', name: 'Reel-to-reel tape machine', from: 'Take Two!' },
    'decor.diffuser': { kind: 'decor', name: 'Wooden diffuser', from: 'Reverb Rooms' },
    'decor.echoplex': { kind: 'decor', name: 'Tape echo box', from: 'Echo Courier' },
    'decor.jetposter': { kind: 'decor', name: 'Jet poster', from: 'Flange Flight' },
    'decor.cassettes': { kind: 'decor', name: 'Cassette wall', from: 'Compression Coach' },
    'decor.panel': { kind: 'decor', name: 'Acoustic panel', from: 'Make Some Room' },
    'decor.goldrecord': { kind: 'decor', name: 'Gold record', from: 'The Session Finale' },
    'decor.patchbay': { kind: 'decor', name: 'Mini patch bay', from: 'Cable Crew' },
    'decor.platinum': { kind: 'decor', name: 'Platinum record', from: 'Hatch all five Sound Eggs' },
  };

  // Sound Eggs. Each one has a predictable route: the hatch list and the rare clue are shown on the shelf.
  S.EGGS = {
    reverb: {
      name: 'Reverb Egg', creature: 'Hallowisp', rareName: 'Cathedral Hallowisp', from: 'reverb',
      sound: 'a soft "ooo" that hangs in the air',
      hatch: [{ id: 'job:reverb', text: 'Finish both Reverb Rooms briefs' }, { id: 'lab:reverb', text: 'Make a reverb experiment of your own in the Sound Lab' }],
      rare: { id: 'rare:reverb', text: 'In the Sound Lab, try a reverb at least 5 seconds long with 80 ms or more of pre-delay.' },
    },
    echo: {
      name: 'Echo Egg', creature: 'Yodelbat', rareName: 'Canyon Yodelbat', from: 'echo',
      sound: 'a chirp that answers itself',
      hatch: [{ id: 'job:echo', text: 'Finish Echo Courier' }, { id: 'lab:echo', text: 'Make an echo experiment of your own in the Sound Lab' }],
      rare: { id: 'rare:echo', text: 'In the Sound Lab, set an echo that repeats at least six times you can hear.' },
    },
    flange: {
      name: 'Flange Egg', creature: 'Jetfinch', rareName: 'Jet-Stream Jetfinch', from: 'flange',
      sound: 'a whoosh that sweeps up and down',
      hatch: [{ id: 'job:flange', text: 'Finish Flange Flight' }, { id: 'lab:flange', text: 'Make a flanger experiment of your own in the Sound Lab' }],
      rare: { id: 'rare:flange', text: 'In the Sound Lab, run the flanger with feedback at 80% or more and a rate of 0.10 Hz or slower.' },
    },
    squeeze: {
      name: 'Squeeze Egg', creature: 'Thumpkin', rareName: 'Velvet Thumpkin', from: 'comp',
      sound: 'a thump that breathes in and out',
      hatch: [{ id: 'job:comp', text: 'Finish Compression Coach' }, { id: 'ears:comp', text: 'Spot the compressed sound in Golden Ears' }],
      rare: { id: 'rare:squeeze', text: 'In the Sound Lab, compress with a ratio of 10:1 or more and an attack of 30 ms or longer.' },
    },
    patch: {
      name: 'Patch Egg', creature: 'Plugpup', rareName: 'Golden Plugpup', from: 'cable',
      sound: 'a bright bleep-bloop',
      hatch: [{ id: 'job:cable', text: 'Finish Cable Crew' }, { id: 'job:where', text: 'Finish Where\'s the Sound?' }],
      rare: { id: 'rare:patch', text: 'Patch the bonus guitar line in Cable Crew (the second request after the main job).' },
    },
  };
  S.EGG_IDS = Object.keys(S.EGGS);

  // What each job hands out the first time it is finished.
  S.JOB_REWARDS = {
    first: ['wear.headphones'],
    where: ['wear.lanyard'],
    cable: ['wear.cablenecklace', 'decor.patchbay', 'egg.patch'],
    mic: ['decor.onair'],
    room: ['decor.lavalamp'],
    hotline: ['decor.talkback'],
    taketwo: ['decor.tapemachine'],
    reverb: ['decor.diffuser', 'egg.reverb'],
    echo: ['decor.echoplex', 'egg.echo'],
    flange: ['decor.jetposter', 'egg.flange'],
    comp: ['decor.cassettes', 'egg.squeeze'],
    makeroom: ['decor.panel'],
    finale: ['wear.jacket', 'decor.goldrecord'],
    phase: [], // bonus job (section F): completion is its own reward, no item
  };

  const LOUNGE_SPOTS = ['wall-left', 'wall-right', 'shelf-top', 'desk', 'floor', 'window'];
  S.LOUNGE_SPOTS = LOUNGE_SPOTS;
  const SESSION_KINDS = ['city-copy', 'finale', 'freemix', 'console8'];
  const MAX_SESSIONS = 40;

  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const isTs = (v) => Number.isFinite(v) && v >= 0;
  const isStr = (v, max) => typeof v === 'string' && v.length <= (max || 200);

  const save = {};
  save.empty = () => ({
    v: S.SAVE_V,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    jobs: {},          // jobId -> { done: ts of first finish (0 if never), plays, last, data }
    awards: {},        // awardId -> ts. Wearables, decorations, egg.*, hatch.*, rare.*
    flags: {},         // discovery flags: 'lab:reverb', 'ears:comp', 'rare:echo' ... -> ts
    decor: {},         // lounge spot -> decor award id
    sessions: [],      // studio session versions (copies of city songs, finale mixes, free mixes)
    golden: { asked: 0, correct: 0 },
    settings: { listenVolume: 0.8, assist: false, sfx: true },
  });

  // What this version cannot read (a job, an item or a mix made by another version, or a damaged entry) is never dropped:
  // it is kept in slice.unread, saved along with the rest, and offered again to every version that opens the save.
  const KNOWN = ['v', 'createdAt', 'updatedAt', 'jobs', 'awards', 'flags', 'decor', 'sessions', 'golden', 'settings', 'unread'];
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const put = (o, k, v) => Object.defineProperty(o, k, { value: clone(v), enumerable: true, configurable: true, writable: true });
  // Puts the kept entries back beside the readable ones, so that this version may try them. A readable one always wins.
  const withUnread = (raw) => {
    const kept = raw.unread;
    if (!isObj(kept)) return raw;
    const out = Object.assign({}, raw);
    for (const part of ['jobs', 'awards', 'flags', 'decor', 'settings']) {
      if (!isObj(kept[part]) || (raw[part] !== undefined && !isObj(raw[part]))) continue;
      out[part] = Object.assign({}, raw[part]);
      for (const [k, v] of Object.entries(kept[part])) if (!own(out[part], k)) put(out[part], k, v);
    }
    if (Array.isArray(kept.sessions)) out.sessions = (Array.isArray(raw.sessions) ? raw.sessions : []).concat(kept.sessions);
    if (isObj(kept.other)) for (const [k, v] of Object.entries(kept.other)) if (!own(out, k)) put(out, k, v);
    return out;
  };
  const countUnread = (u) => !isObj(u) ? 0 : ['jobs', 'awards', 'flags', 'decor', 'settings', 'other'].reduce((n, p) => n + (isObj(u[p]) ? Object.keys(u[p]).length : 0), Array.isArray(u.sessions) ? u.sessions.length : 0);

  // Validate and repair a slice. Never upgrades a slice from a newer venue version.
  save.check = (raw) => {
    if (!isObj(raw)) return { ok: false, error: 'The studio part of this save is missing or not readable.' };
    if (!Number.isInteger(raw.v) || raw.v < 1) return { ok: false, error: 'The studio save has no version number.' };
    if (raw.v > S.SAVE_V) return { ok: false, newer: true, error: 'This studio save comes from a newer version of In the Studio (save v' + raw.v + '). This build reads up to v' + S.SAVE_V + '.' };
    const before = countUnread(raw.unread);
    raw = withUnread(raw);
    const out = save.empty();
    const problems = [];
    const unread = {};
    const keep = (part, id, v) => { if (v !== undefined) put(unread[part] = unread[part] || {}, id, v); };
    const keepSession = (s) => {
      const text = JSON.stringify(s);
      if (![].concat(unread.sessions || [], out.sessions).some((x) => JSON.stringify(x) === text)) (unread.sessions = unread.sessions || []).push(clone(s));
    };
    for (const [k, v] of Object.entries(raw)) if (!KNOWN.includes(k)) keep('other', k, v);
    out.createdAt = isTs(raw.createdAt) ? raw.createdAt : out.createdAt;
    out.updatedAt = isTs(raw.updatedAt) ? raw.updatedAt : out.updatedAt;
    if (isObj(raw.jobs)) {
      for (const [id, j] of Object.entries(raw.jobs)) {
        if (!S.JOB_IDS.includes(id) || !isObj(j)) { problems.push('job ' + id); keep('jobs', id, j); continue; }
        out.jobs[id] = {
          done: isTs(j.done) ? j.done : 0,
          plays: Number.isInteger(j.plays) && j.plays >= 0 ? j.plays : 0,
          last: isTs(j.last) ? j.last : 0,
          data: isObj(j.data) ? clone(j.data) : {},
        };
      }
    } else if (raw.jobs !== undefined) problems.push('jobs');
    const validAward = (id) => Boolean(S.REWARDS[id]) || /^(egg|hatch|rare)\.(reverb|echo|flange|squeeze|patch)$/.test(id);
    if (isObj(raw.awards)) {
      for (const [id, ts] of Object.entries(raw.awards)) { if (validAward(id) && isTs(ts)) out.awards[id] = ts; else { problems.push('award ' + id); keep('awards', id, ts); } }
    }
    if (isObj(raw.flags)) {
      for (const [id, ts] of Object.entries(raw.flags)) { if (/^[a-z]+:[a-z0-9-]+$/.test(id) && isTs(ts)) out.flags[id] = ts; else { problems.push('flag ' + id); keep('flags', id, ts); } }
    }
    if (isObj(raw.decor)) {
      for (const [spot, id] of Object.entries(raw.decor)) {
        if (LOUNGE_SPOTS.includes(spot) && S.REWARDS[id] && S.REWARDS[id].kind === 'decor' && out.awards[id]) out.decor[spot] = id; else { problems.push('decor ' + spot); keep('decor', spot, id); }
      }
    }
    if (Array.isArray(raw.sessions)) {
      const seen = new Set();
      // Loading never trims: a save that holds more than the limit keeps every session. Only adding is limited (save.addSession).
      raw.sessions.forEach((s) => {
        // console8 sessions carry their own payload (track sources, rack); the
        // generic branch below would drop it, so delegate to the console module.
        // Fail closed when the module is not loaded (e.g. plain-Node test context).
        if (isObj(s) && s.kind === 'console8') {
          const v = (S.console8 && S.console8.validateSession) ? S.console8.validateSession(s) : { ok: false };
          if (!v.ok || seen.has(v.session.id)) { problems.push('session'); keepSession(s); return; }
          seen.add(v.session.id);
          out.sessions.push(v.session);
          return;
        }
        if (!isObj(s) || !isStr(s.id, 80) || seen.has(s.id) || !SESSION_KINDS.includes(s.kind) || !isStr(s.title, 80) || !isObj(s.mix)) { problems.push('session'); keepSession(s); return; }
        seen.add(s.id);
        out.sessions.push({
          id: s.id, kind: s.kind, title: s.title,
          createdAt: isTs(s.createdAt) ? s.createdAt : Date.now(),
          updatedAt: isTs(s.updatedAt) ? s.updatedAt : Date.now(),
          source: isObj(s.source) && isStr(s.source.songId, 80) ? { songId: s.source.songId, songTitle: isStr(s.source.songTitle, 80) ? s.source.songTitle : '', songHash: isStr(s.source.songHash, 40) ? s.source.songHash : '' } : null,
          song: isObj(s.song) ? clone(s.song) : null,
          mix: save.checkMix(s.mix),
          take: isObj(s.take) ? { mic: { dist: clamp(Number(s.take.mic && s.take.mic.dist) || 0.5, 0.05, 5), angle: clamp(Number(s.take.mic && s.take.mic.angle) || 0, -180, 180) }, noise: s.take.noise === true } : null,
        });
      });
    }
    if (isObj(raw.golden)) {
      out.golden.asked = Number.isInteger(raw.golden.asked) && raw.golden.asked >= 0 ? raw.golden.asked : 0;
      out.golden.correct = Number.isInteger(raw.golden.correct) && raw.golden.correct >= 0 ? Math.min(raw.golden.correct, out.golden.asked) : 0;
    }
    if (isObj(raw.settings)) {
      if (Number.isFinite(raw.settings.listenVolume)) out.settings.listenVolume = clamp(raw.settings.listenVolume, 0, 1);
      out.settings.assist = raw.settings.assist === true;
      out.settings.sfx = raw.settings.sfx !== false; // added in 0.7: older saves default to on
    }
    if (isObj(raw.settings)) for (const [k, v] of Object.entries(raw.settings)) if (!own(out.settings, k)) keep('settings', k, v);
    const now = countUnread(unread);
    if (now) out.unread = unread;
    // newlyKept: how many of them were not already kept when this save was opened (the player is told once).
    return { ok: true, slice: out, problems, newlyKept: Math.max(0, now - before) };
  };

  const CH_KEYS = ['gain', 'pan', 'eqFreq', 'eqGain', 'rev', 'echo'];
  save.checkMix = (m) => {
    const out = { channels: {}, reverb: { decay: 1.2, predelay: 0.02, damp: 0.4 }, echo: { time: 0.35, feedback: 0.3 }, comp: null, master: 0 };
    if (isObj(m.channels)) {
      for (const [name, c] of Object.entries(m.channels)) {
        if (!/^[a-z]+$/.test(name) || !isObj(c)) continue;
        const ch = {};
        CH_KEYS.forEach((k) => { if (Number.isFinite(c[k])) ch[k] = c[k]; });
        ch.gain = clamp(ch.gain || 0, -40, 12); ch.pan = clamp(ch.pan || 0, -1, 1);
        ch.eqFreq = clamp(ch.eqFreq || 1000, 60, 12000); ch.eqGain = clamp(ch.eqGain || 0, -12, 12);
        ch.rev = clamp(ch.rev || 0, 0, 1); ch.echo = clamp(ch.echo || 0, 0, 1);
        ch.mute = c.mute === true;
        out.channels[name] = ch;
      }
    }
    if (isObj(m.reverb)) out.reverb = { decay: clamp(+m.reverb.decay || 1.2, 0.2, 8), predelay: clamp(+m.reverb.predelay || 0, 0, 0.2), damp: clamp(+m.reverb.damp || 0, 0, 1) };
    if (isObj(m.echo)) out.echo = { time: clamp(+m.echo.time || 0.35, 0.03, 1.5), feedback: clamp(+m.echo.feedback || 0, 0, 0.9) };
    const set = (v, other) => (v !== null && v !== '' && Number.isFinite(+v) ? +v : other); // 0 is a setting, not a missing one
    if (isObj(m.comp)) out.comp = { threshold: clamp(set(m.comp.threshold, -20), -60, 0), ratio: clamp(+m.comp.ratio || 2, 1, 20), attack: clamp(set(m.comp.attack, 0.01), 0, 1), release: clamp(+m.comp.release || 0.2, 0.01, 1) };
    out.master = clamp(+m.master || 0, -24, 6);
    return out;
  };

  // The one way a new session enters the library. Refuses when it is full; never drops an older one to make room.
  save.MAX_SESSIONS = MAX_SESSIONS;
  save.addSession = (slice, sess) => {
    const i = slice.sessions.findIndex((x) => x.id === sess.id);
    if (i >= 0) { slice.sessions[i] = clone(sess); return { ok: true, updated: true }; } // a copy: what is changed on screen later is not in the library until it is saved again
    if (slice.sessions.length >= MAX_SESSIONS) return { ok: false, full: true };
    slice.sessions.unshift(clone(sess));
    return { ok: true, updated: false };
  };
  save.KIND_NAMES = { 'city-copy': 'session version of a city song', finale: 'Session Finale mix', freemix: 'free mix', console8: '8-track console session' };
  // A short note for the player when the library is nearly full ('' when there is room).
  save.NEARLY_FULL = MAX_SESSIONS - 5;
  save.libraryNote = (slice) => {
    const n = slice.sessions.length;
    return n >= save.NEARLY_FULL ? 'Library nearly full: ' + n + ' of ' + MAX_SESSIONS + ' mixes. Remove one in the Lounge to make room for new ones.' : '';
  };

  save.has = (slice, id) => Boolean(slice.awards[id]);
  // Grant a one-time item. Returns true only the first time.
  save.grant = (slice, id) => {
    if (slice.awards[id]) return false;
    slice.awards[id] = Date.now();
    return true;
  };
  save.flag = (slice, id) => {
    if (slice.flags[id]) return false;
    slice.flags[id] = Date.now();
    return true;
  };
  save.cond = (slice, id) => {
    if (id.startsWith('job:')) { const j = slice.jobs[id.slice(4)]; return Boolean(j && j.done); }
    return Boolean(slice.flags[id]);
  };
  save.owned = (slice, kind) => Object.keys(slice.awards).filter((id) => S.REWARDS[id] && S.REWARDS[id].kind === kind);

  // Re-check eggs and collection rewards. Returns the newly granted ids.
  save.settle = (slice) => {
    const got = [];
    const g = (id) => { if (save.grant(slice, id)) got.push(id); };
    S.EGG_IDS.forEach((id) => {
      const egg = S.EGGS[id];
      if (!slice.awards['egg.' + id]) return;
      if (egg.hatch.every((c) => save.cond(slice, c.id))) g('hatch.' + id);
      if (slice.awards['hatch.' + id] && save.cond(slice, egg.rare.id)) g('rare.' + id);
    });
    if (S.EGG_IDS.every((id) => slice.awards['hatch.' + id])) g('decor.platinum');
    if (S.EGG_IDS.every((id) => slice.awards['rare.' + id])) g('wear.rainbow');
    if (S.ACTIVITY_IDS.every((id) => slice.jobs[id] && slice.jobs[id].done)) g('wear.cap');
    return got;
  };

  // Record a finished job: first finish keeps its timestamp, plays always count up,
  // and one-time rewards only ever arrive once.
  save.finishJob = (slice, id, data) => {
    const now = Date.now();
    const j = slice.jobs[id] || { done: 0, plays: 0, last: 0, data: {} };
    const first = !j.done;
    if (first) j.done = now;
    j.plays += 1;
    j.last = now;
    if (data) j.data = Object.assign({}, j.data, data);
    slice.jobs[id] = j;
    const got = [];
    (S.JOB_REWARDS[id] || []).forEach((rid) => { if (save.grant(slice, rid)) got.push(rid); });
    got.push(...save.settle(slice));
    slice.updatedAt = now;
    return { first, got };
  };

  save.summary = (slice) => ({
    jobsDone: S.JOB_IDS.filter((id) => slice.jobs[id] && slice.jobs[id].done).length,
    activitiesDone: S.ACTIVITY_IDS.filter((id) => slice.jobs[id] && slice.jobs[id].done).length,
    wearables: save.owned(slice, 'wearable').length,
    decor: save.owned(slice, 'decor').length,
    hatched: S.EGG_IDS.filter((id) => slice.awards['hatch.' + id]).length,
    rare: S.EGG_IDS.filter((id) => slice.awards['rare.' + id]).length,
    sessions: slice.sessions.length,
  });

  // Engineer ranks, earned from finished activities (and, for Producer, creatures and Golden Ears).
  // Worked out from the save each time; nothing extra is stored.
  S.RANKS = [
    { title: 'Trainee', need: 'Finish your first job' },
    { title: 'Junior engineer', need: 'Finish 4 of the 12 activities' },
    { title: 'Assistant engineer', need: 'Finish 8 of the 12 activities' },
    { title: 'Recording engineer', need: 'Finish all 12 activities' },
    { title: 'Senior engineer', need: 'Hatch all five Sound Eggs and earn the Golden Ears pin' },
    { title: 'Producer', need: '' },
  ];
  save.rank = (slice) => {
    const sm = save.summary(slice);
    const firstDone = Boolean(slice.jobs.first && slice.jobs.first.done);
    let i = 0;
    if (firstDone) i = 1;
    if (sm.activitiesDone >= 4) i = 2;
    if (sm.activitiesDone >= 8) i = 3;
    if (sm.activitiesDone >= 12) i = 4;
    if (i === 4 && sm.hatched === 5 && slice.awards['wear.goldpin']) i = 5;
    return { index: i, title: S.RANKS[i].title, next: S.RANKS[i + 1] ? S.RANKS[i + 1].title : null, need: S.RANKS[i].need, showcase: sm.activitiesDone >= 12 };
  };

  S.save = save;
})(globalThis.RC || (globalThis.RC = {}));

/* In the Studio — venue shell: rooms, people, shared controls and the job runner. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, clear, svg } = S;
  const { clamp, fmtDb } = S.util;
  const A = S.audio;
  const ui = S.ui = {};

  // ---------------------------------------------------------------------------
  // People (invented; looks use the city's figure options)
  // ---------------------------------------------------------------------------
  S.PEOPLE = {
    benny: { name: 'Benny', role: 'Head engineer', look: { skin: 3, hair: 4, hairColor: 0, topColor: '#1B1838', accessory: 'headphones' } },
    reed: { name: 'Dr. Reed', role: 'Sound scientist', look: { skin: 1, hair: 2, hairColor: 4, topColor: '#6A44CF', accessory: 'none' } },
    juniper: { name: 'Juniper Hale', role: 'Visiting singer', look: { skin: 2, hair: 3, hairColor: 2, topColor: '#D42A7C', accessory: 'none' } },
    marcos: { name: 'Marcos Ortiz', role: 'Guitarist', look: { skin: 2, hair: 0, hairColor: 0, topColor: '#0C8F71', accessory: 'cap' } },
    kit: { name: 'Kit Okafor', role: 'Drummer', look: { skin: 4, hair: 1, hairColor: 0, topColor: '#F2A20C', accessory: 'none' } },
    lila: { name: 'Lila Brandt', role: 'Songwriter', look: { skin: 0, hair: 3, hairColor: 3, topColor: '#2A4FD6', accessory: 'none' } },
    rocco: { name: 'Rocco Vance', role: 'Rapper and producer', look: { skin: 3, hair: 4, hairColor: 0, topColor: '#D42A7C', accessory: 'shades' } },
    nell: { name: 'Nell & the Night Shift', role: 'Synth-pop band', look: { skin: 1, hair: 2, hairColor: 4, topColor: '#3B3A86', accessory: 'star' } },
    mara: { name: 'Mara Vale', role: 'Singer-songwriter', look: { skin: 4, hair: 3, hairColor: 1, topColor: '#F2A20C', accessory: 'none' } },
  };

  S.ROOMS = {
    live: { name: 'Live Room', blurb: 'Where the artists play. Mic stands, baffles, headphone mixes and a big window into the Control Room.' },
    control: { name: 'Control Room', blurb: 'The mixing desk, the big speakers and the talkback button.' },
    patch: { name: 'Patch Wall', blurb: 'Every jack in the building ends up here. Follow the cables, follow the sound.' },
    lab: { name: 'Sound Lab', blurb: 'Dr. Reed\'s racks of effects. Echoes, rooms and whooshes, all made from scratch.' },
    lounge: { name: 'Lounge', blurb: 'Couch, shelf, coffee. Wear your gear, display your finds, play back your sessions.' },
  };

  // ---------------------------------------------------------------------------
  // Wearable art for the studio items, in the city's 100 x 160 figure box.
  // The host draws the character and layers these on top.
  // ---------------------------------------------------------------------------
  const INK = '#1B1838';
  S.WEAR_ART = {
    'wear.headphones': `<path d="M24 42 Q24 10 50 10 Q76 10 76 42" fill="none" stroke="${INK}" stroke-width="5"/><path d="M24 42 Q24 10 50 10 Q76 10 76 42" fill="none" stroke="#3AD4A9" stroke-width="1.6"/><rect x="15" y="32" width="15" height="21" rx="6" fill="#262347" stroke="${INK}" stroke-width="2"/><rect x="70" y="32" width="15" height="21" rx="6" fill="#262347" stroke="${INK}" stroke-width="2"/><circle cx="22.5" cy="42.5" r="3.2" fill="#3AD4A9"/><circle cx="77.5" cy="42.5" r="3.2" fill="#3AD4A9"/><path d="M20 53 q-4 8 2 12 q6 4 0 10" fill="none" stroke="${INK}" stroke-width="2"/>`,
    'wear.rainbow': `<path d="M24 42 Q24 10 50 10 Q76 10 76 42" fill="none" stroke="#D42A7C" stroke-width="5"/><path d="M26 42 Q26 14 50 14 Q74 14 74 42" fill="none" stroke="#F2A20C" stroke-width="2"/><path d="M28 42 Q28 18 50 18 Q72 18 72 42" fill="none" stroke="#2A4FD6" stroke-width="2" opacity="0"/><rect x="15" y="32" width="15" height="21" rx="6" fill="#0C8F71" stroke="${INK}" stroke-width="2"/><rect x="70" y="32" width="15" height="21" rx="6" fill="#2A4FD6" stroke="${INK}" stroke-width="2"/><circle cx="22.5" cy="42.5" r="3.2" fill="#FFD166"/><circle cx="77.5" cy="42.5" r="3.2" fill="#FFD166"/>`,
    'wear.cap': `<path d="M28 32 Q29 12 50 12 Q71 12 72 32Z" fill="#262347" stroke="${INK}" stroke-width="2"/><path d="M50 30 L86 30 Q86 36 72 35 L50 35Z" fill="#262347" stroke="${INK}" stroke-width="2"/><circle cx="50" cy="22" r="5" fill="#D42A7C"/><text x="50" y="25" font-size="6" text-anchor="middle" fill="#fff" font-family="monospace">R</text>`,
    'wear.lanyard': `<path d="M40 66 L46 92 L54 92 L60 66" fill="none" stroke="#D42A7C" stroke-width="3"/><rect x="42" y="90" width="16" height="13" rx="2" fill="#FFFFFF" stroke="${INK}" stroke-width="1.5"/><text x="50" y="99" font-size="5" text-anchor="middle" fill="${INK}" font-family="monospace">CREW</text>`,
    'wear.cablenecklace': `<path d="M38 66 Q50 90 62 66" fill="none" stroke="#F2A20C" stroke-width="3"/><path d="M40 67 Q50 84 60 67" fill="none" stroke="#2A4FD6" stroke-width="2"/><rect x="47" y="80" width="6" height="10" rx="1" fill="#C3C8DE" stroke="${INK}" stroke-width="1.2"/>`,
    'wear.goldpin': `<g transform="translate(60 82)"><circle r="6" fill="#FFD166" stroke="${INK}" stroke-width="1.5"/><path d="M-2 -3 q4 -2 5 2 q1 3 -3 4 q-1 1 0 2" fill="none" stroke="${INK}" stroke-width="1.4"/></g>`,
    'wear.jacket': `<path d="M31 72 Q31 68 38 68 L46 68 L46 118 L36 118 Q31 118 31 112Z" fill="#262347" stroke="${INK}" stroke-width="2"/><path d="M69 72 Q69 68 62 68 L54 68 L54 118 L64 118 Q69 118 69 112Z" fill="#262347" stroke="${INK}" stroke-width="2"/><text x="40" y="96" font-size="4.5" fill="#3AD4A9" font-family="monospace" transform="rotate(-90 40 96)">STUDIO</text><rect x="57" y="76" width="7" height="5" fill="#D42A7C"/>`,
  };
  S.WEAR_ORDER = ['wear.jacket', 'wear.lanyard', 'wear.cablenecklace', 'wear.goldpin', 'wear.cap', 'wear.headphones', 'wear.rainbow'];

  // ---------------------------------------------------------------------------
  // Mounting and saving
  // ---------------------------------------------------------------------------
  let root = null;
  let main = null;
  let statusEl = null;
  const loopFns = new Set();
  let screenFns = new Set();
  let screenCleanup = [];
  let raf = 0;

  // Words that depend on where the venue lives (a city, or the standalone app). The host can override them.
  const TEXT = {
    exit: '← Riff City map', eyebrow: 'Riff City · new venue',
    wardrobe: 'Studio gear goes into your Riff City wardrobe. Whatever you wear here, you still have on when you go back to the city map.',
    songsHeading: 'Or open one of your Riff City songs as a separate session version',
    songsOriginal: 'The original in your Riff City music stays exactly as it is.',
    outfit: 'in their Riff City outfit',
  };
  S.text = (k) => (S.host && S.host.text && S.host.text[k]) || TEXT[k];

  let soundWatch = null, offAudioState = null, soundArmed = false;
  let disposeMount = null, volTimer = 0, consoleOwner = null;
  let lastConfirmedSave = null;
  let pendingSave = null;
  let mounted = false;
  function flushDirty() {
    if (!mounted || !S.slice || S.readOnly) return;
    const current = JSON.stringify(S.slice);
    if (current !== lastConfirmedSave && current !== pendingSave) return S.persist();
  }
  function onPageHide() { try { flushDirty(); } catch (e) {} }

  // Each mount is one visit. Saves belong to the visit and host that made them: a save still in flight
  // when the venue is remounted (on another host or profile) must not land in the new host, and its
  // result must not change the new visit's status or dedupe state.
  // Host contract: host.id names the profile, host.generation changes whenever that profile's whole record is
  // replaced (restore, recover). A host without an id is matched only by being the same object.
  let visit = 0;
  let saveSeq = 0;
  let latest = null;              // the newest save the current visit is waiting on
  let adopted = null;             // { entry, visit, signature }: an earlier visit's save this visit started from
  const inFlight = [];            // { host, hostId, generation, seq, visit, snapshot } not yet confirmed or refused
  S.unsavedFromEarlierVisit = []; // the newest refused save per profile from an earlier visit; offered again
  const orNull = (v) => (v == null ? null : v);
  const sameRecord = (p, host) => p.generation === orNull(host.generation)
    && (p.hostId != null && host.id != null ? p.hostId === host.id : p.hostId == null && host.id == null && p.host === host);
  const samePlace = (p, q) => sameRecord(p, { id: q.hostId, generation: q.generation }) || (p.hostId == null && q.hostId == null && p.generation === q.generation && p.host === q.host);
  const dropKept = (test) => { S.unsavedFromEarlierVisit = S.unsavedFromEarlierVisit.filter((k) => !test(k)); };
  const newestOf = (list) => list.reduce((a, b) => (!a || b.seq > a.seq ? b : a), null);

  // Progress from an earlier visit that storage refused, for a home screen that wants to show or retry it.
  S.unsavedFor = (host) => newestOf(S.unsavedFromEarlierVisit.filter((k) => sameRecord(k, host)));
  // The studio record on screen now, saved or not, or null when the studio is closed or read-only.
  S.liveSlice = () => (mounted && !S.readOnly && S.slice ? S.util.clone(S.slice) : null);
  S.retryUnsaved = (host) => {
    const kept = S.unsavedFor(host);
    if (!kept) return Promise.resolve({ ok: true, nothing: true });
    const venue = host.venue, write = venue.save;
    saving = saving.then(() => {
      if (host.venue !== venue || venue.save !== write || S.unsavedFor(host) !== kept ||
          inFlight.some(e => samePlace(e, kept) && e.seq > kept.seq))
        return { ok: false, reason: 'the record or pending change has changed' };
      return write.call(venue, 'studio', S.util.clone(kept.snapshot));
    }).then((r) => {
      if (r && r.ok) dropKept((k) => samePlace(k, kept) && k.seq <= kept.seq);
      return r || { ok: false, reason: 'storage refused the write' };
    }).catch((e) => ({ ok: false, reason: e.message }));
    return saving;
  };

  S.mount = (el, host) => {
    if (mounted) S.unmount(); // a second mount ends the first visit properly, saving it to its own host
    S.host = host;
    if (S.console8 && (!consoleOwner || !sameRecord(consoleOwner, host))) {
      S.console8.resetDraft();
      consoleOwner = { host, hostId: orNull(host.id), generation: orNull(host.generation) };
    }
    S.readOnly = null; // belongs to one mounted save; a later mount decides again
    visit++;
    latest = null; adopted = null;
    let loaded = host.venue.load('studio');
    // Remount sequencing: if this same profile has a newer change that is still being saved, or that storage
    // refused after the player left, start from it so the new visit does not overwrite it with older data.
    // A stored save this build cannot read is never replaced.
    const earlier = newestOf(inFlight.concat(S.unsavedFromEarlierVisit).filter((p) => sameRecord(p, host)));
    const storedIsNewer = loaded ? Boolean(S.save.check(loaded).newer) : false;
    const start = earlier && !storedIsNewer && (!loaded || (earlier.snapshot.updatedAt || 0) >= (loaded.updatedAt || 0)) ? earlier : null;
    if (start) loaded = S.util.clone(start.snapshot);
    let slice = null;
    let note = '';
    if (loaded) {
      const r = S.save.check(loaded);
      if (r.ok) { slice = r.slice; if (r.newlyKept) note = 'This version of the studio cannot show ' + (r.newlyKept === 1 ? 'one entry' : r.newlyKept + ' entries') + ' in your save. ' + (r.newlyKept === 1 ? 'It is' : 'They are') + ' kept safely in the save.'; }
      else if (r.newer) { S.readOnly = r.error; slice = S.save.empty(); note = r.error + ' The studio is open read-only so the newer save is not overwritten.'; }
      else { note = r.error + ' Starting a fresh studio record; the city save is untouched.'; slice = S.save.empty(); }
    }
    S.firstVisit = !slice;
    S.slice = slice || S.save.empty();
    lastConfirmedSave = slice && !start ? JSON.stringify(S.slice) : null;
    pendingSave = null;
    const waiting = start && inFlight.includes(start);
    if (waiting) {
      // Not saved yet: only this save's own result may mark it saved. If it is refused, the next flush writes it.
      latest = start;
      pendingSave = JSON.stringify(S.slice);
      adopted = { entry: start, visit, signature: pendingSave };
    }
    mounted = true;
    // Make sure the wardrobe holds every studio wearable this save owns (idempotent).
    S.save.owned(S.slice, 'wearable').forEach((id) => host.wardrobe.grant(id, S.REWARDS[id]));
    A.setListenVolume(S.slice.settings.listenVolume); // the sound engine may be running already, from the home screen
    A.sfxOn = S.slice.settings.sfx !== false;
    root = el;
    clear(root);
    root.classList.add('its');
    root.classList.toggle('assist', S.slice.settings.assist);
    const bar = root.appendChild(topBar());
    // The bar stays on screen, so whatever the keyboard reaches must stop below it, not under it. Its height changes with the window.
    const own = visit, active = () => mounted && visit === own;
    const style = document.documentElement.style, priorPadding = style.scrollPaddingTop;
    const keepBelow = () => { if (active() && bar.isConnected) style.scrollPaddingTop = (bar.offsetHeight + 10) + 'px'; };
    const ro = window.ResizeObserver ? new ResizeObserver(keepBelow) : null;
    if (ro) ro.observe(bar);
    keepBelow();
    root.appendChild(rack());
    main = h('main.its-main', { id: 'its-main' });
    root.appendChild(main);
    root.appendChild(h('div.its-toasts', { id: 'its-toasts', 'aria-live': 'polite' }));
    if (!raf) raf = requestAnimationFrame(tick);
    // The first tap anywhere starts the audio engine, so sounds can be prepared before Play is pressed.
    let recovery, notice, retry;
    const wake = () => { if (active()) A.start(); };
    const rearm = () => { if (active()) { soundArmed = false; wake(); } };
    el.addEventListener('pointerdown', wake, { once: true, capture: true });
    disposeMount = () => {
      [recovery, notice, retry, volTimer].forEach(id => clearTimeout(id));
      el.removeEventListener('pointerdown', wake, true);
      el.removeEventListener('touchend', wake, true);
      el.removeEventListener('pointerdown', rearm, true);
      if (ro) ro.disconnect();
      style.scrollPaddingTop = priorPadding;
    };
    // iPhone: a call, Siri or switching apps can pause the sound engine ('interrupted'). When the page is
    // back, try to resume; if the browser wants a tap first, ask for one and resume on the next tap.
    if (soundWatch) document.removeEventListener('visibilitychange', soundWatch);
    if (offAudioState) offAudioState();
    soundWatch = () => {
      if (!active() || document.hidden || !A.ctx || A.running()) return;
      A.resume();
      clearTimeout(recovery);
      recovery = setTimeout(() => {
        if (!active() || document.hidden || A.running() || soundArmed) return;
        soundArmed = true;
        ui.toast('Tap anywhere to turn the sound back on.');
        el.addEventListener('pointerdown', rearm, { once: true, capture: true });
      }, 300);
    };
    document.addEventListener('visibilitychange', soundWatch);
    offAudioState = S.bus.on('audio:state', soundWatch);
    if (playKey) document.removeEventListener('keydown', playKey);
    playKey = onPlayKey;
    document.addEventListener('keydown', playKey);
    // Older iOS Safari (<13) has no Pointer Events; touchend covers the first tap there.
    el.addEventListener('touchend', wake, { once: true, capture: true, passive: true });
    // Fast close: flush changed studio data only while the venue is mounted.
    window.addEventListener('pagehide', onPageHide);
    if (note) notice = setTimeout(() => { if (active()) ui.toast(note, 'warn'); }, 50);
    S.go('lobby');
    if (waiting) setStatus('saving');
    else if (start) {
      retry = setTimeout(() => { if (active()) ui.toast('Your last studio change had not been saved. It is back on screen and is being saved now.', 'warn'); }, 50);
      S.persist();
    } else if (S.firstVisit && !S.readOnly) S.persist();
  };
  S.unmount = () => {
    if (disposeMount) { disposeMount(); disposeMount = null; }
    if (playKey) { document.removeEventListener('keydown', playKey); playKey = null; }
    if (soundWatch) { document.removeEventListener('visibilitychange', soundWatch); soundWatch = null; }
    if (offAudioState) { offAudioState(); offAudioState = null; }
    soundArmed = false;
    flushDirty();
    mounted = false;
    window.removeEventListener('pagehide', onPageHide);
    leaveScreen();
    A.stopAll();
    cancelAnimationFrame(raf); raf = 0;
    loopFns.clear();
    if (root) { clear(root); root.classList.remove('its'); }
  };

  // Space or Enter, when nothing on the page has keyboard focus, presses the screen's main Play button:
  // "Roll the take" in a scene, or the only Play button on the screen. Anything focused keeps its own keys.
  let playKey = null;
  function onPlayKey(e) {
    if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || openDlg || !root || !main) return;
    const t = e.target;
    const idle = t === document.body || t === document.documentElement || t === root || t === main ||
      (t && t.closest && root.contains(t) && !t.closest('a, button, input, select, textarea, summary, label, details, [tabindex], [contenteditable], [role]'));
    if (!idle) return;
    const visible = (b) => b && !b.disabled && !b.hidden && b.getClientRects().length > 0;
    let btn = main.querySelector('#its-roll');
    if (!visible(btn)) {
      const plays = Array.from(main.querySelectorAll('button.listen')).filter(visible);
      btn = plays.find((b) => b.classList.contains('on')) || (plays.length === 1 ? plays[0] : null);
    }
    if (!visible(btn)) return;
    e.preventDefault();
    btn.click();
  }

  let saving = Promise.resolve();
  S.persist = () => {
    if (S.readOnly) { setStatus('error', 'Read-only: newer studio save'); return Promise.resolve({ ok: false }); }
    // Bind this save to the host, profile and visit it was made on. S.host may change, and the host object
    // may be re-pointed at a restored record, before the chain reaches it; so keep the save function too.
    const host = S.host;
    const venue = host.venue;
    const write = venue.save;
    const myVisit = visit;
    S.slice.updatedAt = Math.max(Date.now(), (S.slice.updatedAt || 0) + 1); // always newer, even if the clock steps back
    // Every studio wearable the save owns is in the city wardrobe (grant is idempotent).
    S.save.owned(S.slice, 'wearable').forEach((id) => host.wardrobe.grant(id, S.REWARDS[id]));
    const snapshot = S.util.clone(S.slice);
    const signature = JSON.stringify(snapshot);
    const entry = { host, hostId: orNull(host.id), generation: orNull(host.generation), seq: ++saveSeq, visit: myVisit, snapshot };
    inFlight.push(entry);
    latest = entry;
    pendingSave = signature;
    setStatus('saving');
    // The signature this result may confirm on screen, or null if it belongs to a visit that has ended.
    const mine = () => {
      if (!mounted) return null;
      if (myVisit === visit) return signature;
      return adopted && adopted.entry === entry && adopted.visit === visit ? adopted.signature : null;
    };
    const settle = () => { const i = inFlight.indexOf(entry); if (i >= 0) inFlight.splice(i, 1); };
    const confirmed = () => {
      dropKept((k) => samePlace(k, entry) && k.seq < entry.seq); // this save already contains them
      const sig = mine();
      if (sig === null) return;
      lastConfirmedSave = sig;
      if (pendingSave === sig) pendingSave = null;
      if (latest !== entry) return;
      if (JSON.stringify(S.slice) === sig) setStatus('saved');
      else flushDirty(); // changed again while saving: save that too before saying "Saved"
    };
    const failed = (r) => {
      const reason = (r && r.reason) || 'storage refused the write';
      const sig = mine();
      if (sig !== null) {
        if (pendingSave === sig) pendingSave = null;
        if (latest !== entry) return; // a newer save that contains this change is still on its way
        setStatus('error', reason);
        // r.help comes from a host that can no longer save at all, and says what to do instead of trying again.
        if (r && r.help) ui.toast('Not saved: ' + reason + '. ' + r.help, 'warn');
        else ui.toast(myVisit === visit ? 'Not saved: ' + reason + '. Your progress is still here in this tab.'
          : 'Your last studio change was not saved: ' + reason + '. It is still on this screen and will be tried again when you change something or leave.', 'warn');
        return;
      }
      if (r && r.superseded) {
        // The whole record was replaced after this change was made (a restored backup). Never write over it.
        if (mounted) ui.toast('An older studio change was not saved: ' + reason + '.', 'warn');
        return;
      }
      // An earlier visit's save was refused after the player left: keep the newest one and offer it again.
      if (S.unsavedFromEarlierVisit.some((k) => samePlace(k, entry) && k.seq > entry.seq)) return;
      dropKept((k) => samePlace(k, entry));
      S.unsavedFromEarlierVisit.push(Object.assign({}, entry, { reason, at: Date.now() }));
      if (mounted) ui.toast('A save from your earlier studio visit did not reach storage (' + reason + '). ' + ((r && r.help) || 'It is kept in this tab.'), 'warn');
      S.bus.emit('unsaved', { host, reason });
    };
    saving = saving.then(() => {
      // The host object was re-pointed at another profile but still offers the same save function: that function
      // may now write to the other profile, so do not use it. The change stays kept for its own profile.
      const moved = orNull(host.id) !== entry.hostId || orNull(host.generation) !== entry.generation;
      if (moved && host.venue === venue && venue.save === write) return { ok: false, reason: 'the studio was switched to another save first' };
      return write.call(venue, 'studio', S.util.clone(snapshot));
    }).then((r) => {
      settle();
      if (r && r.ok) confirmed(); else failed(r);
      return r;
    }).catch((e) => { settle(); failed({ reason: e.message }); return { ok: false, reason: e.message }; });
    return saving;
  };
  function setStatus(kind, msg) {
    if (!statusEl) return;
    statusEl.dataset.kind = kind;
    statusEl.textContent = kind === 'saving' ? 'Saving…' : kind === 'saved' ? 'Saved ✓' : 'Not saved — ' + msg;
  }

  let quiet = 0;
  function tick() {
    raf = requestAnimationFrame(tick);
    // Nothing playing: refresh meters and lights at about 10 frames a second to save battery.
    if (!A.anyPlaying() && (++quiet % 6)) return;
    loopFns.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    screenFns.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  }
  ui.live = (fn) => { screenFns.add(fn); return () => screenFns.delete(fn); };
  function leaveScreen() {
    S.current = null;
    A.stopAll();
    screenFns = new Set();
    screenCleanup.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
    screenCleanup = [];
    // A stopped capture never calls its normal end handler.
    const rec = root && root.querySelector('#its-rec');
    if (rec) rec.classList.remove('on');
    ui.closeDialog();
  }
  ui.onLeave = (fn) => screenCleanup.push(fn);
  // One replaceable deadline per indicator, owned by its screen.
  ui.deadline = (fn, ms) => {
    let timer;
    ui.onLeave(() => clearTimeout(timer));
    return () => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  };

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------
  S.screens = {};
  S.go = (name, arg) => {
    leaveScreen();
    clear(main);
    S.current = { name, arg };
    const fn = S.screens[name];
    if (!fn) { main.appendChild(h('p', 'Unknown screen ' + name)); return; }
    fn(main, arg);
    root.scrollIntoView ? window.scrollTo(0, 0) : null;
    const focus = main.querySelector('h1, h2');
    if (focus) { focus.setAttribute('tabindex', '-1'); focus.focus({ preventScroll: true }); }
    S.bus.emit('screen', { name, arg });
  };

  function topBar() {
    statusEl = h('span.its-status', { id: 'its-save-status', role: 'status' }, '');
    const vol = h('input', { type: 'range', min: 0, max: 100, step: 1, value: Math.round(A.listenVolume * 100), id: 'its-listen-vol', 'aria-describedby': 'its-listen-note' });
    const volOut = h('output', { for: 'its-listen-vol' }, Math.round(A.listenVolume * 100) + '%');
    vol.addEventListener('input', () => {
      A.setListenVolume(vol.value / 100);
      volOut.textContent = vol.value + '%';
      S.slice.settings.listenVolume = vol.value / 100;
      // This is stored a moment from now, so "Saved" must not stay up meanwhile. Moved back to the stored value, it is true again.
      const said = statusEl.dataset.kind, now = JSON.stringify(S.slice) === lastConfirmedSave ? 'saved' : 'saving';
      if (!pendingSave && said !== now && (said === 'saved' || said === 'saving')) setStatus(now);
      clearTimeout(volTimer); volTimer = setTimeout(flushDirty, 800);
    });
    return h('header.its-top',
      h('button.its-word', { onclick: () => S.go('lobby'), 'aria-label': 'In the Studio lobby' }, h('span', 'IN THE'), h('span', 'STUDIO')),
      statusEl,
      h('div.its-vol', h('label', { for: 'its-listen-vol' }, '🎧 Listening volume'), vol, volOut,
        h('span.sr', { id: 'its-listen-note' }, 'Only changes how loud you hear it. It never changes the mix or the score.')),
      h('button.btn.small.its-exit', { id: 'its-exit', onclick: () => { A.stopAll(); S.host.exitToMap(); } }, S.text('exit')));
  }

  // The rack strip: VU meters, tape reels and a REC light that react to whatever is playing.
  function rack() {
    const vuL = h('div.its-vu', h('i'), h('b', 'L'));
    const vuR = h('div.its-vu', h('i'), h('b', 'R'));
    const reels = svg(`<svg class="its-reels" viewBox="0 0 120 44" aria-hidden="true"><g class="reel" style="transform-origin:28px 22px"><circle cx="28" cy="22" r="18"/><circle cx="28" cy="22" r="4" class="hub"/><path d="M28 6 V14 M14 30 L21 26 M42 30 L35 26"/></g><g class="reel" style="transform-origin:92px 22px"><circle cx="92" cy="22" r="18"/><circle cx="92" cy="22" r="4" class="hub"/><path d="M92 6 V14 M78 30 L85 26 M106 30 L99 26"/></g><path d="M28 40 L92 40" class="tape"/></svg>`);
    const rec = h('span.its-rec', { id: 'its-rec' }, 'REC');
    const el = h('div.its-rack', { 'aria-hidden': 'true' }, vuL, reels, h('span.its-onair', 'ON AIR'), rec, vuR);
    const toPct = (db) => clamp((db + 54) / 54, 0, 1);
    loopFns.add(() => {
      const [l, r] = A.ctx ? A.mixLevels() : [-90, -90];
      vuL.firstChild.style.width = (toPct(l) * 100).toFixed(1) + '%';
      vuR.firstChild.style.width = (toPct(r) * 100).toFixed(1) + '%';
      const lvl = Math.max(toPct(l), toPct(r));
      root.style.setProperty('--its-lvl', lvl.toFixed(3));
      root.classList.toggle('sound-on', A.anyPlaying());
    });
    return el;
  }

  // ---------------------------------------------------------------------------
  // Shared controls
  // ---------------------------------------------------------------------------
  ui.toast = (msg, kind) => {
    const box = document.getElementById('its-toasts');
    if (!box) return;
    // At most three at once (the oldest goes), and a tap dismisses one, so a burst never covers the job.
    const t = h('div.its-toast' + (kind ? '.' + kind : ''), { role: 'status', onclick: () => t.remove() }, msg);
    box.appendChild(t);
    while (box.children.length > 3) box.firstElementChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, 4200);
  };

  let openDlg = null;
  ui.dialog = ({ title, body, actions, onClose }) => {
    ui.closeDialog();
    const prev = document.activeElement;
    const id = 'its-dlg-' + Date.now();
    const panel = h('div.its-dialog', { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id },
      h('div.its-dialog-head', h('h2', { id }, title), h('button.its-icon', { 'aria-label': 'Close', onclick: () => ui.closeDialog() }, '✕')),
      h('div.its-dialog-body', body),
      actions && actions.length ? h('div.its-dialog-actions', actions) : null);
    const shade = h('div.its-shade', { onclick: (e) => { if (e.target === shade) ui.closeDialog(); } }, panel);
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); ui.closeDialog(); return; }
      if (e.key !== 'Tab') return;
      // Keep keyboard focus inside the open dialog (it is modal).
      const f = Array.from(panel.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
        .filter((x) => !x.disabled && !x.hidden && x.getClientRects().length);
      if (!f.length) { e.preventDefault(); return; }
      const first = f[0], last = f[f.length - 1];
      if (!panel.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey, true);
    (root || document.body).appendChild(shade);
    openDlg = { shade, onKey, prev, onClose };
    const f = panel.querySelector('.its-dialog-actions button, .its-dialog-body button, .its-icon');
    if (f) f.focus();
    return panel;
  };
  ui.closeDialog = () => {
    if (!openDlg) return;
    const d = openDlg; openDlg = null;
    document.removeEventListener('keydown', d.onKey, true);
    d.shade.remove();
    if (d.onClose) d.onClose();
    if (d.prev && d.prev.focus && document.contains(d.prev)) d.prev.focus();
  };

  // Put a session in the library. When it is full, the player picks what to remove, or cancels; nothing goes by itself.
  // Resolves to true when the session is in the library. The caller still saves with S.persist().
  S.keepSession = (sess) => new Promise((resolve) => {
    const sl = S.slice;
    if (S.save.addSession(sl, sess).ok) { resolve(true); return; }
    let done = false;
    const finish = (ok) => { if (done) return; done = true; ui.closeDialog(); resolve(ok); };
    const rows = sl.sessions.map((s) => h('div.its-libitem', { dataset: { full: s.id } },
      h('div', h('b', s.title), h('small', ' · ' + S.save.KIND_NAMES[s.kind] + ' · saved ' + new Date(s.updatedAt).toLocaleDateString())),
      h('button.btn.small.danger', { type: 'button', 'aria-label': 'Remove “' + s.title + '” and save the new one', onclick: () => {
        sl.sessions = sl.sessions.filter((x) => x.id !== s.id);
        finish(S.save.addSession(sl, sess).ok);
      } }, 'Remove this one')));
    ui.dialog({ title: 'Your library is full',
      body: h('div', { id: 'its-lib-full' }, h('p', 'It holds ' + S.save.MAX_SESSIONS + ' saved mixes and sessions. To save “' + sess.title + '”, choose one to remove. Nothing is removed unless you pick it.'),
        h('div', { style: { maxHeight: '50vh', overflowY: 'auto' } }, rows)),
      actions: [h('button.btn.primary', { type: 'button', id: 'its-lib-full-cancel', onclick: () => finish(false) }, 'Cancel, keep them all')],
      onClose: () => finish(false) });
  });
  S.LIBRARY_FULL = 'Not saved: your library is full, and nothing was removed. Press save again to choose what to remove.';

  ui.figure = (look, wear) => S.host.renderFigure(look, wear || []);
  ui.portrait = (who, size) => {
    const p = S.PEOPLE[who];
    const s = size || 56;
    return svg(`<svg class="its-portrait" viewBox="14 0 72 80" width="${s}" height="${Math.round(s * 80 / 72)}" aria-hidden="true">${ui.figure(p.look)}</svg>`);
  };
  ui.player = (size) => {
    const c = S.host.character();
    const s = size || 90;
    return svg(`<svg class="its-player-fig" viewBox="0 0 100 160" width="${s}" height="${Math.round(s * 1.6)}" role="img" aria-label="${S.esc(c.name)} ${S.esc(S.text('outfit'))}">${ui.figure(c.look, S.host.wardrobe.wornStudio())}</svg>`);
  };
  ui.say = (who, text, opts) => {
    const p = S.PEOPLE[who];
    return h('div.its-say' + (opts && opts.talkback ? '.talkback' : ''), ui.portrait(who, 52),
      h('div.its-bubble',
        h('div.its-who', opts && opts.talkback ? [h('span.its-tb', 'TALKBACK'), ' ', p.name] : p.name + ' · ' + p.role),
        (Array.isArray(text) ? text : [text]).map((t) => h('p', S.rich(t)))));
  };

  let sliderN = 0;
  // Range slider with − / + buttons, keyboard support, readout and an optional target zone (visual help).
  ui.slider = (o) => {
    const id = 'its-sl-' + (++sliderN);
    const input = h('input', { type: 'range', id, min: o.min, max: o.max, step: o.step, value: o.value, 'aria-valuetext': o.fmt ? o.fmt(o.value) : String(o.value) });
    const out = h('output', { for: id }, o.fmt ? o.fmt(o.value) : String(o.value));
    const zone = h('span.its-zone');
    const wrap = h('div.its-slider', { dataset: { key: o.key || '' } },
      h('label', { for: id }, o.label),
      h('button.its-step', { type: 'button', 'aria-label': 'Lower ' + o.label, onclick: () => nudge(-1) }, '−'),
      h('span.its-track', zone, input),
      h('button.its-step', { type: 'button', 'aria-label': 'Raise ' + o.label, onclick: () => nudge(1) }, '+'),
      out);
    const api = {
      el: wrap, input,
      get: () => Number(input.value),
      set(v, quiet) {
        input.value = v;
        const val = Number(input.value);
        out.textContent = o.fmt ? o.fmt(val) : String(val);
        input.setAttribute('aria-valuetext', out.textContent);
        if (!quiet && o.onInput) o.onInput(val);
      },
      zone(z) {
        if (!z) { zone.style.display = 'none'; return; }
        const lo = (z[0] - o.min) / (o.max - o.min) * 100; const hi = (z[1] - o.min) / (o.max - o.min) * 100;
        zone.style.display = ''; zone.style.left = clamp(lo, 0, 100) + '%'; zone.style.width = clamp(hi - lo, 0, 100) + '%';
      },
    };
    function nudge(dir) { api.set(clamp(Number(input.value) + dir * Number(o.bigStep || o.step), o.min, o.max)); }
    input.addEventListener('input', () => api.set(input.value));
    api.zone(o.zone || null);
    return api;
  };

  // Radio-style segmented choice. options: [{value, label}]
  ui.seg = (label, options, value, onChange, opts) => {
    const btns = [];
    const group = h('div.its-seg', { role: 'radiogroup', 'aria-label': label },
      h('span.its-seg-label', label),
      options.map((op) => {
        const b = h('button.its-seg-btn', { type: 'button', role: 'radio', 'aria-checked': String(op.value === value), dataset: { value: String(op.value) }, onclick: () => pick(op.value, true) }, op.label);
        btns.push([op.value, b]);
        return b;
      }));
    group.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
      e.preventDefault();
      const i = btns.findIndex(([v]) => v === value);
      const n = (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + btns.length) % btns.length;
      pick(btns[n][0], true); btns[n][1].focus();
    });
    function pick(v, user) {
      value = v;
      btns.forEach(([bv, b]) => { b.setAttribute('aria-checked', String(bv === v)); b.tabIndex = bv === v ? 0 : -1; });
      if (user && onChange) onChange(v);
    }
    pick(value, false);
    group.set = (v) => pick(v, false);
    group.get = () => value;
    if (opts && opts.small) group.classList.add('small');
    return group;
  };

  // A labelled level meter. read() returns dBFS; it is polled every frame while on screen.
  ui.meter = (label, read, opts) => {
    const fill = h('i');
    const val = h('span.its-meter-val', '−∞');
    const el = h('div.its-meter' + (opts && opts.gr ? '.gr' : ''), { role: 'meter', 'aria-label': label, 'aria-valuemin': -60, 'aria-valuemax': 0 },
      h('span.its-meter-label', label), h('span.its-meter-bar', fill), val);
    let last = 0; let shown = -90;
    ui.live(() => {
      const raw = read();
      const now = performance.now();
      // Meter ballistics: instant rise, gentle fall (about 70 dB per second at 60 fps).
      shown = opts && opts.gr ? raw : (raw > shown ? raw : Math.max(raw, shown - 1.2));
      const db = shown;
      if (opts && opts.gr) {
        const pct = clamp(-db / 20, 0, 1);
        fill.style.width = (pct * 100).toFixed(1) + '%';
        if (now - last > 120) { val.textContent = db < -0.05 ? '−' + Math.abs(db).toFixed(1) + ' dB' : '0 dB'; last = now; }
      } else {
        const pct = clamp((db + 60) / 60, 0, 1);
        fill.style.width = (pct * 100).toFixed(1) + '%';
        el.classList.toggle('hot', db > -6);
        el.classList.toggle('live', db > -50);
        if (now - last > 120) { val.textContent = db <= -59 ? '−∞' : fmtDb(db); el.setAttribute('aria-valuenow', Math.round(db)); last = now; }
      }
    });
    return el;
  };

  // Play / stop button bound to a player.
  ui.playBtn = (label, player, build, opts) => {
    const b = h('button.btn.listen', { type: 'button', 'aria-pressed': 'false' }, '▶ ' + label);
    const sync = () => { const on = player.playing && b.dataset.active === '1'; b.setAttribute('aria-pressed', String(on)); b.textContent = (on ? '■ Stop' : '▶ ' + label); b.classList.toggle('on', on); };
    b.addEventListener('click', () => {
      if (player.playing && b.dataset.active === '1') { player.stop(); return; }
      document.querySelectorAll('.its button.listen[data-active="1"]').forEach((x) => { if (x !== b) x.dataset.active = '0'; });
      b.dataset.active = '1';
      player.play(build, Object.assign({}, opts, { onEnd: () => { if (opts && opts.onEnd) opts.onEnd(); } }));
      if (opts && opts.onPlay) opts.onPlay();
    });
    ui.live(sync);
    return b;
  };

  // Draw a waveform into a canvas. marks: [{t0, t1, cls}] shaded spans.
  ui.wave = (data, sr, opts) => {
    const o = Object.assign({ w: 600, h: 70, color: '#2A4FD6' }, opts || {});
    const c = h('canvas.its-wave', { width: o.w, height: o.h, role: 'img', 'aria-label': o.label || 'Waveform' });
    const ctx = c.getContext('2d');
    const pk = A.peaks(data, o.w);
    const max = Math.max(0.05, ...pk);
    ctx.clearRect(0, 0, o.w, o.h);
    (o.marks || []).forEach((m) => {
      ctx.fillStyle = m.color || 'rgba(242,162,12,0.28)';
      const x0 = m.t0 * sr / data.length * o.w; const x1 = m.t1 * sr / data.length * o.w;
      ctx.fillRect(x0, 0, x1 - x0, o.h);
    });
    ctx.fillStyle = o.color;
    pk.forEach((p, i) => { const hh = (p / max) * (o.h / 2 - 2); ctx.fillRect(i, o.h / 2 - hh, 1, Math.max(1, hh * 2)); });
    return c;
  };

  ui.check = (label, checked, onChange) => {
    const input = h('input', { type: 'checkbox', checked: Boolean(checked) });
    input.addEventListener('change', () => onChange(input.checked));
    return h('label.its-check', input, h('span', label));
  };

  ui.rewardName = (id) => {
    if (S.REWARDS[id]) return S.REWARDS[id].name;
    const m = /^(egg|hatch|rare)\.(\w+)$/.exec(id);
    if (!m) return id;
    const e = S.EGGS[m[2]];
    return m[1] === 'egg' ? e.name : m[1] === 'hatch' ? e.creature + ' hatched from the ' + e.name : e.rareName + ' (rare variant)';
  };
  ui.announceRewards = (ids) => {
    ids.forEach((id) => ui.toast('New: ' + ui.rewardName(id) + '!'));
  };

  // ---------------------------------------------------------------------------
  // Scene art for each room; parts react to the mix level through --its-lvl.
  // ---------------------------------------------------------------------------
  // Soft-lit cartoon rooms: rounded shapes, gentle gradients and light pools, people at work.
  const INKS = '#2B2547';
  const micStand = (x, y, s) => `<g class="its-mic" transform="translate(${x} ${y}) scale(${s || 1})"><ellipse cx="0" cy="6" rx="22" ry="4" fill="#000" opacity="0.18"/><path d="M0 0 L0 -70 Q2 -84 22 -92" stroke="#4F4C72" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M-18 2 Q0 -6 18 2 M0 0 L-12 8 M0 0 L12 8" stroke="#4F4C72" stroke-width="4" stroke-linecap="round" fill="none"/><rect x="16" y="-110" width="14" height="24" rx="7" fill="url(#sc-metal)" stroke="${INKS}" stroke-width="2"/><circle cx="42" cy="-98" r="10" fill="#fff" opacity="0.15" stroke="#B4B0DA" stroke-width="1.5"/></g>`;
  const cans = (x, y) => `<g transform="translate(${x} ${y})"><path d="M-12 0 Q-12 -17 0 -17 Q12 -17 12 0" fill="none" stroke="${INKS}" stroke-width="3.5" stroke-linecap="round"/><rect x="-17" y="-4" width="9" height="12" rx="4" fill="#D42A7C"/><rect x="8" y="-4" width="9" height="12" rx="4" fill="#D42A7C"/></g>`;
  const speaker = (x, y) => `<g transform="translate(${x} ${y})"><rect x="-24" y="-36" width="48" height="72" rx="10" fill="url(#sc-wood)" stroke="${INKS}" stroke-width="2"/><circle class="its-cone" cx="0" cy="10" r="15" fill="#2B2547" stroke="#8E8BC4" stroke-width="2"/><circle cx="0" cy="10" r="5" fill="#4F4C72"/><circle cx="0" cy="-18" r="6" fill="#2B2547" stroke="#8E8BC4" stroke-width="1.5"/></g>`;
  const cable = (x1, y1, x2, y2, col, sag) => `<path class="its-cable" d="M${x1} ${y1} C ${x1} ${y1 + (sag || 60)}, ${x2} ${y2 + (sag || 60)}, ${x2} ${y2}" stroke="${col}" stroke-width="5" fill="none" stroke-linecap="round"/>`;
  const person = (who, x, y, s) => { const p = S.PEOPLE[who]; return p ? `<g transform="translate(${x - 50 * (s || 0.8)} ${y - 158 * (s || 0.8)}) scale(${s || 0.8})">${ui.figure(p.look)}</g>` : ''; };
  const playerFig = (x, y, s) => { const c = S.host.character(); return `<g transform="translate(${x - 50 * s} ${y - 158 * s}) scale(${s})">${ui.figure(c.look, S.host.wardrobe.wornStudio())}</g>`; };
  const DEFS = `<defs>
    <radialGradient id="sc-light" cx="50%" cy="0%" r="70%"><stop offset="0" stop-color="#FFF4D6" stop-opacity="0.55"/><stop offset="1" stop-color="#FFF4D6" stop-opacity="0"/></radialGradient>
    <linearGradient id="sc-metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#D9DCF2"/><stop offset="1" stop-color="#7C79B0"/></linearGradient>
    <linearGradient id="sc-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A3A6E"/><stop offset="1" stop-color="#2E2450"/></linearGradient>
    <linearGradient id="sc-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9FD0FA" stop-opacity="0.55"/><stop offset="1" stop-color="#3B3A86" stop-opacity="0.35"/></linearGradient>
  </defs>`;
  let roomN = 0;
  const room = (a, b, f1, f2, floorY) => {
    const id = 'sc' + (++roomN);
    return `<defs><linearGradient id="${id}w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${f1}"/><stop offset="1" stop-color="${f2}"/></linearGradient></defs><rect width="800" height="220" fill="url(#${id}w)"/><rect y="${floorY}" width="800" height="${220 - floorY}" fill="url(#${id}f)"/><path d="M0 ${floorY} H800" stroke="#000" stroke-opacity="0.18" stroke-width="3"/>`;
  };
  const pool = (x, w) => `<ellipse cx="${x}" cy="0" rx="${w}" ry="230" fill="url(#sc-light)"/>`;

  // Things to tap in each room: [x, y, label, where]. where is a job id, or a screen name after "go:".
  ui.HOTSPOTS = {
    live: [[222, 92, 'Mic Detective', 'mic'], [585, 64, 'Room Rescue', 'room'], [712, 140, 'Take Two!', 'taketwo']],
    control: [[130, 70, 'Make Some Room', 'makeroom'], [400, 160, 'The Session Finale', 'finale'], [620, 150, 'Headphone Hotline', 'hotline'], [728, 92, 'Compression Coach', 'comp'], [300, 175, 'Free mix', 'go:freemix']],
    patch: [[170, 70, 'First session', 'first'], [400, 110, 'Cable Crew', 'cable'], [640, 70, 'Where’s the Sound?', 'where']],
    lab: [[372, 34, 'Reverb Rooms', 'reverb', 'right'], [372, 68, 'Echo Courier', 'echo', 'right'], [372, 102, 'Flange Flight', 'flange', 'right'], [372, 136, 'Sound Lab free play', 'go:lab', 'right'], [700, 150, 'Golden Ears', 'go:golden']],
    lounge: [[590, 75, 'Open the Lounge', 'go:lounge']],
  };

  ui.scene = (room_, opts) => {
    const o = opts || {};
    let inner = '';
    if (room_ === 'live') {
      inner = room('#4B3B78', '#33295A', '#A8714A', '#7A4F35', 172) + pool(220, 170) + pool(600, 140)
        + `<path d="M0 182 H800 M0 198 H800" stroke="#5E3B28" stroke-opacity="0.35" stroke-width="2"/>`
        + `<rect x="470" y="28" width="232" height="94" rx="14" fill="#1B1838" stroke="#8E8BC4" stroke-width="4"/><rect x="480" y="38" width="212" height="74" rx="8" fill="url(#sc-glass)"/>${person('benny', 590, 128, 0.42)}<path d="M492 44 L530 44 L500 106 Z" fill="#fff" opacity="0.12"/><text x="586" y="52" text-anchor="middle" class="its-scene-small">CONTROL ROOM</text>`
        + `<rect x="52" y="78" width="80" height="96" rx="12" fill="#5A4E9A"/><rect x="60" y="86" width="64" height="80" rx="8" fill="#463C82"/><path d="M68 94 Q92 104 116 94 M68 112 Q92 122 116 112 M68 130 Q92 140 116 130" stroke="#6C61B0" stroke-width="3" fill="none"/>`
        + person('juniper', 168, 196, 0.78) + micStand(222, 176) + cans(250, 104) + micStand(360, 176, 0.85)
        + cable(222, 178, 470, 176, '#F2A20C', 18) + cable(360, 178, 470, 166, '#D42A7C', 14)
        + `<g transform="translate(712 176)"><ellipse cx="0" cy="4" rx="54" ry="7" fill="#000" opacity="0.2"/><rect x="-46" y="-34" width="92" height="34" rx="10" fill="#D42A7C"/><ellipse cx="0" cy="-34" rx="46" ry="11" fill="#F4A4C8"/><circle cx="-52" cy="-62" r="16" fill="#F2A20C" opacity="0.9"/><circle cx="-52" cy="-62" r="10" fill="#FFD166" opacity="0.9"/></g>`;
    } else if (room_ === 'control') {
      inner = room('#3D3678', '#2A2558', '#5A4E8A', '#3A3268', 150) + pool(400, 260)
        + `<rect x="200" y="18" width="400" height="84" rx="14" fill="#1B1838" stroke="#8E8BC4" stroke-width="4"/><rect x="210" y="28" width="380" height="64" rx="8" fill="url(#sc-glass)"/>${micStand(400, 92, 0.55)}${person('juniper', 360, 98, 0.38)}`
        + speaker(130, 90) + speaker(670, 90)
        + person('benny', 470, 186, 0.62)
        + `<path d="M84 220 L164 146 Q170 140 180 140 H620 Q630 140 636 146 L716 220Z" fill="url(#sc-wood)" stroke="${INKS}" stroke-width="3"/>`
        + Array.from({ length: 16 }, (_, i) => `<rect x="${212 + i * 24}" y="152" width="5" height="48" rx="2.5" fill="#121129"/><rect class="its-fader-cap" x="${206 + i * 24}" y="${166 + (i * 7) % 20}" width="17" height="9" rx="4" fill="${i % 4 === 0 ? '#FF5FAB' : '#FFC444'}"/>`).join('')
        + `<circle class="its-tb-light" cx="620" cy="160" r="8" fill="#5A1F3A" stroke="#fff" stroke-opacity="0.4"/><text x="620" y="184" text-anchor="middle" class="its-scene-small">TB</text>`
        + `<g transform="translate(700 60)"><rect width="56" height="66" rx="8" fill="#1B1838" stroke="#8E8BC4" stroke-width="2"/>${[0, 1, 2].map((i) => `<rect x="6" y="${8 + i * 19}" width="44" height="14" rx="4" fill="${['#6A44CF', '#2A4FD6', '#0C8F71'][i]}"/><circle class="its-led" cx="14" cy="${15 + i * 19}" r="3" fill="#3AD4A9"/>`).join('')}</g>`;
    } else if (room_ === 'patch') {
      const cols = ['#F2A20C', '#D42A7C', '#2A4FD6', '#0C8F71', '#6A44CF'];
      let jacks = '';
      for (let r = 0; r < 4; r++) for (let c = 0; c < 18; c++) jacks += `<circle cx="${80 + c * 36}" cy="${40 + r * 40}" r="8" fill="#121129" stroke="url(#sc-metal)" stroke-width="3"/>`;
      let cables = '';
      [[0, 0, 5, 2], [2, 1, 9, 3], [4, 0, 14, 1], [7, 2, 12, 0], [10, 3, 16, 1], [1, 3, 6, 1]].forEach(([c1, r1, c2, r2], i) => { cables += cable(80 + c1 * 36, 40 + r1 * 40, 80 + c2 * 36, 40 + r2 * 40, cols[i % 5], 70); });
      inner = room('#2E2A5C', '#211D45', '#3A3468', '#2A2550', 196) + pool(400, 300)
        + `<rect x="50" y="15" width="700" height="172" rx="16" fill="#1B1838" stroke="#4F4C72" stroke-width="3"/>${jacks}${cables}`
        + playerFig(745, 214, 0.62) + `<text x="400" y="212" text-anchor="middle" class="its-scene-sign">PATCH WALL</text>`;
    } else if (room_ === 'lab') {
      let units = '';
      for (let i = 0; i < 5; i++) units += `<rect x="90" y="${20 + i * 34}" width="260" height="28" rx="8" fill="${['#8E3F6E', '#3A5FC4', '#1F7E6A', '#6A44CF', '#4E4C9E'][i]}" stroke="${INKS}" stroke-width="2"/><circle class="its-led" cx="110" cy="${34 + i * 34}" r="4.5" fill="#3AD4A9"/><text x="130" y="${39 + i * 34}" class="its-scene-small">${['REVERB', 'ECHO', 'FLANGER', 'COMPRESSOR', 'EQ'][i]}</text><circle cx="${300}" cy="${34 + i * 34}" r="7" fill="url(#sc-metal)"/><circle cx="${325}" cy="${34 + i * 34}" r="7" fill="url(#sc-metal)"/>`;
      inner = room('#35306E', '#25204F', '#4A4486', '#2F2A5E', 196) + pool(560, 220)
        + `<rect x="78" y="10" width="284" height="186" rx="14" fill="#1B1838" opacity="0.6"/>${units}`
        + `<rect x="420" y="30" width="300" height="140" rx="16" fill="#121129" stroke="#8E8BC4" stroke-width="4"/><path class="its-scope" d="M430 100 Q 460 60 490 100 T 550 100 T 610 100 T 670 100 T 710 100" stroke="#3AD4A9" stroke-width="3" fill="none"/>`
        + person('reed', 760, 214, 0.72) + `<text x="570" y="208" text-anchor="middle" class="its-scene-sign">SOUND LAB</text>`;
    } else {
      inner = room('#4A3460', '#33244A', '#7A4E60', '#5E3B4E', 175) + pool(420, 260)
        + `<rect x="440" y="40" width="300" height="10" rx="5" fill="#8E5A3A"/><rect x="440" y="100" width="300" height="10" rx="5" fill="#8E5A3A"/><circle class="its-led" cx="770" cy="60" r="9" fill="#FFD166"/>`
        + `<g><rect x="78" y="112" width="264" height="70" rx="26" fill="#D42A7C" stroke="${INKS}" stroke-width="3"/><rect x="96" y="90" width="228" height="44" rx="18" fill="#E85A98"/><rect x="70" y="128" width="30" height="50" rx="12" fill="#B5246A"/><rect x="320" y="128" width="30" height="50" rx="12" fill="#B5246A"/></g>`
        + playerFig(230, 176, 0.62) + `<text x="590" y="150" text-anchor="middle" class="its-scene-sign">LOUNGE</text>`;
    }
    let hot = '';
    if (o.hotspots) {
      const firstDone = Boolean(S.slice.jobs.first && S.slice.jobs.first.done);
      (ui.HOTSPOTS[room_] || []).forEach(([x, y, label, where, side]) => {
        const locked = !firstDone && where !== 'first' && where !== 'go:lounge';
        const done = S.jobs[where] && S.slice.jobs[where] && S.slice.jobs[where].done;
        const w = label.length * 7.4 + 18;
        hot += `<g class="its-hot${locked ? ' locked' : ''}${done ? ' done' : ''}" data-go="${where}" tabindex="0" role="button" aria-label="${S.esc(label)}${locked ? ' (finish the first job first)' : done ? ' (done, replay)' : ''}"><circle cx="${x}" cy="${y}" r="34" fill="transparent"/><circle class="ring" cx="${x}" cy="${y}" r="16"/><g class="tag">${side === 'right' ? `<rect x="${x + 20}" y="${y - 11}" width="${w}" height="22" rx="11"/><text x="${x + 20 + w / 2}" y="${y + 4.5}" text-anchor="middle">` : `<rect x="${x - w / 2}" y="${y - 44}" width="${w}" height="22" rx="11"/><text x="${x}" y="${y - 28.5}" text-anchor="middle">`}${done ? '✓ ' : ''}${S.esc(label)}</text></g></g>`;
      });
    }
    const svgEl = svg(`<svg class="its-scene" viewBox="0 0 800 220" role="img" aria-label="${S.ROOMS[room_].name}">${DEFS}${inner}${hot}</svg>`);
    if (o.hotspots) svgEl.setAttribute('role', 'group');
    svgEl.querySelectorAll('.its-hot').forEach((g) => {
      const go = () => {
        const where = g.dataset.go;
        if (g.classList.contains('locked')) { ui.toast('Finish your first job at the Patch Wall first.'); return; }
        if (where.startsWith('go:')) S.go(where.slice(3)); else S.go('job', where);
      };
      g.addEventListener('click', go);
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    });
    return svgEl;
  };

  // ---------------------------------------------------------------------------
  // Lobby
  // ---------------------------------------------------------------------------
  const ROOM_ORDER = ['live', 'control', 'patch', 'lab', 'lounge'];
  S.screens.lobby = (el) => {
    const c = S.host.character();
    const sl = S.slice;
    const firstDone = Boolean(sl.jobs.first && sl.jobs.first.done);
    const greet = firstDone
      ? ['Welcome back, **' + c.name + '**. Pick a session off the board, or head to the Lounge to see what you\'ve earned.']
      : ['Hey, **' + c.name + '**, love the outfit. I\'m Benny, I run the sessions here. You\'re my new junior engineer.', 'First job is at the **Patch Wall**: our visiting singer can\'t hear herself. Let\'s go fix it.'];
    el.appendChild(h('section.its-lobby',
      h('div.its-hero', ui.player(110),
        h('div.its-hero-text', h('p.its-eyebrow', S.text('eyebrow')), h('h1', 'In the Studio'), rankBadge(), ui.say('benny', greet),
          !firstDone ? h('button.btn.primary.big', { id: 'its-start-first', onclick: () => S.go('job', 'first') }, '🎧 Start your first job: "I can\'t hear myself"') : null)),
      floorPlan(),
      S.save.rank(S.slice).showcase ? h('div.its-showcase-card', { id: 'its-showcase-card' }, h('p.its-eyebrow', 'Every activity finished'), h('h3', '🏆 Your Studio Showcase is ready'), h('p.small', 'Your certificate, the credits for every artist you worked with, and your Finale mix.'), h('button.btn.primary', { onclick: () => S.go('showcase') }, 'Open the Studio Showcase')) : null,
      firstDone ? upNext() : null,
      sessionBoard(firstDone),
      h('div.its-extras',
        h('button.btn', { onclick: () => S.go('lounge') }, '🛋️ Lounge: gear, shelf, library'),
        h('button.btn', { onclick: () => S.go('golden'), disabled: !firstDone }, '👂 Golden Ears practice'),
        h('button.btn', { onclick: () => S.go('lab'), disabled: !firstDone }, '🧪 Sound Lab free play'),
        h('button.btn', { onclick: () => S.go('freemix'), disabled: !firstDone }, '🎚️ Free mix (ungraded)'),
        h('button.btn', { id: 'its-console8', onclick: () => S.go('console8'), disabled: !firstDone }, '🎛️ 8-track console (import + mix)')),
      ui.check('Interface sounds (cable clicks, checklist chimes)', S.slice.settings.sfx !== false, (on) => { S.slice.settings.sfx = on; A.sfxOn = on; S.persist(); })));
  };

  // A suggested learning order: patching first, then the room, then effects, then mixing.
  const SUGGESTED = ['first', 'cable', 'where', 'mic', 'phase', 'room', 'hotline', 'taketwo', 'reverb', 'echo', 'flange', 'comp', 'makeroom', 'finale'];
  // The full job board. On phones it folds away (the room tiles and Up next cover getting around);
  // on wider screens it is always open.
  function sessionBoard(firstDone) {
    const n = S.JOB_IDS.filter((id) => S.slice.jobs[id] && S.slice.jobs[id].done).length;
    const box = h('details.its-boardwrap', { open: true, id: 'its-board' },
      h('summary.its-board-sum', h('span', 'All ' + S.JOB_IDS.length + ' jobs · ' + n + ' done')),
      h('h2', 'Session board'),
      h('p.its-muted', 'Every job can be replayed, often with a new request. Hints and visual help earn the same rewards. Nothing is timed.'),
      h('div.its-board', S.JOB_IDS.map((id) => jobCard(id, firstDone))));
    const narrow = globalThis.matchMedia ? globalThis.matchMedia('(max-width: 640px)') : null;
    if (narrow && narrow.matches && firstDone) box.open = false;
    box.addEventListener('toggle', () => { if (narrow && !narrow.matches && !box.open) box.open = true; });
    return box;
  }
  function rankBadge() {
    const r = S.save.rank(S.slice);
    return h('p.its-rank', { id: 'its-rank' }, h('span.its-rank-badge', '★ ' + r.title), r.next ? h('small', ' · next: ' + r.next + ' (' + r.need + ')') : h('small', ' · the top of the studio'));
  }
  function upNext() {
    const done = (id) => Boolean(S.slice.jobs[id] && S.slice.jobs[id].done);
    const n = S.ACTIVITY_IDS.filter(done).length;
    const next = SUGGESTED.find((id) => !done(id));
    const bar = h('div.its-progress', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 12, 'aria-valuenow': n, 'aria-label': 'Activities finished' }, h('i', { style: { width: (n / 12 * 100).toFixed(1) + '%' } }));
    if (!next) return h('div.its-upnext', { id: 'its-upnext' }, h('p.its-eyebrow', 'All twelve activities finished'), bar,
      h('p', 'Every job can be replayed with a new request. Try Golden Ears, the Sound Lab or Free Mix, and check the Lounge shelf for rare variants.'));
    const def = S.jobs[next];
    return h('div.its-upnext', { id: 'its-upnext' },
      h('p.its-eyebrow', n + ' of 12 activities finished · up next'), bar,
      h('div.row', h('div', h('h3', def.title), h('p.small.its-muted', S.ROOMS[def.room].name + ' · ' + S.PEOPLE[def.artist].name + ': “' + def.request + '”')),
        h('button.btn.primary', { onclick: () => S.go('job', next), dataset: { next } }, 'Start ' + def.title)));
  }

  // The studio map: one big tile per room, readable and easy to tap on a phone.
  const ROOM_ICON = { live: '🎤', control: '🎚️', patch: '🔌', lab: '🧪', lounge: '🛋️' };
  function floorPlan() {
    const firstDone = Boolean(S.slice.jobs.first && S.slice.jobs.first.done);
    const tiles = ROOM_ORDER.map((id) => {
      const jobs = S.JOB_IDS.filter((j) => S.jobs[j] && S.jobs[j].room === id);
      const done = jobs.filter((j) => S.slice.jobs[j] && S.slice.jobs[j].done).length;
      const status = id === 'lounge' ? (S.save.summary(S.slice).hatched + ' of 5 creatures · gear and mixes')
        : !firstDone && id !== 'patch' ? 'Opens after your first job'
          : done === jobs.length ? 'All ' + jobs.length + ' jobs done ✓' : done + ' of ' + jobs.length + ' jobs done';
      return h('button.its-tile.r-' + id, { type: 'button', dataset: { room: id }, onclick: () => S.go('room', id), 'aria-label': S.ROOMS[id].name + ': ' + status },
        h('span.its-tile-icon', { 'aria-hidden': 'true' }, ROOM_ICON[id]),
        h('span.its-tile-name', S.ROOMS[id].name),
        h('span.its-tile-status', status),
        jobs.length ? h('span.its-tile-dots', { 'aria-hidden': 'true' }, jobs.map((j) => h('i' + (S.slice.jobs[j] && S.slice.jobs[j].done ? '.on' : '')))) : null);
    });
    return h('nav.its-map', { 'aria-label': 'Studio rooms' }, tiles);
  }

  function jobCard(id, firstDone) {
    const def = S.jobs[id];
    if (!def) return null;
    const rec = S.slice.jobs[id];
    const done = rec && rec.done;
    const locked = id !== 'first' && !firstDone;
    return h('div.its-card' + (done ? '.done' : ''), { role: 'group', 'aria-label': def.title, dataset: { job: id } },
      h('div.its-card-top', h('span.its-chip', S.ROOMS[def.room].name), done ? h('span.its-done', '✓ ×' + rec.plays) : h('span.its-new', 'NEW')),
      h('h3', def.title),
      h('p.its-card-req', '“' + def.request + '”'),
      h('p.its-muted.small', S.PEOPLE[def.artist].name),
      h('button.btn.small' + (done ? '' : '.primary'), { onclick: () => S.go('job', id), disabled: locked, 'data-start': id }, locked ? 'Finish the first job' : done ? 'Replay' : 'Start'));
  }

  S.screens.room = (el, id) => {
    const room = S.ROOMS[id];
    const firstDone = Boolean(S.slice.jobs.first && S.slice.jobs.first.done);
    const jobs = S.JOB_IDS.filter((j) => S.jobs[j] && S.jobs[j].room === id);
    el.appendChild(h('section.its-room',
      h('div.its-scene-wrap', ui.scene(id, { hotspots: true })),
      h('h1', room.name), h('p', room.blurb + ' Tap anything glowing in the picture to start that job.'),
      jobs.length ? h('div.its-board', jobs.map((j) => jobCard(j, firstDone))) : null,
      id === 'lab' ? h('div.its-extras', h('button.btn.primary', { onclick: () => S.go('lab'), disabled: !firstDone }, '🧪 Sound Lab free play'), h('button.btn', { onclick: () => S.go('golden'), disabled: !firstDone }, '👂 Golden Ears practice')) : null,
      id === 'control' ? h('div.its-extras', h('button.btn.primary', { onclick: () => S.go('freemix'), disabled: !firstDone }, '🎚️ Free mix (ungraded)')) : null,
      id === 'lounge' ? h('div.its-extras', h('button.btn.primary', { onclick: () => S.go('lounge') }, 'Open the Lounge')) : null,
      backNav()));
  };

  function backNav(extra) {
    return h('nav.its-back', { 'aria-label': 'Back' }, extra || null,
      h('button.btn', { onclick: () => S.go('lobby') }, '← Studio lobby'),
      h('button.btn', { onclick: () => { A.stopAll(); S.host.exitToMap(); } }, S.text('exit')));
  }
  ui.backNav = backNav;

  // ---------------------------------------------------------------------------
  // Job runner
  // ---------------------------------------------------------------------------
  S.jobs = {};
  S.defineJob = (def) => {
    ['goals', 'hints', 'reed'].forEach((k) => { if (typeof def[k] !== 'function') { const v = def[k] || []; def[k] = () => v; } });
    S.jobs[def.id] = def;
  };

  S.screens.job = (el, id) => {
    const def = S.jobs[id];
    const sl = S.slice;
    const rec = sl.jobs[id] || { plays: 0, data: {} };
    const variant = rec.plays % (def.variants || 1);
    const goals = new Map(def.goals(variant).map((g) => [g.id, { text: g.text, met: false }]));
    const stage = h('div.its-stage');
    const goalList = h('ul.its-goals');
    const hintBox = h('div.its-hints', { 'aria-live': 'polite' });
    const reedBox = h('div.its-reed', { 'aria-live': 'polite' });
    const wrapBtn = h('button.btn.primary.big', { id: 'its-wrap', disabled: true, onclick: () => finish() }, '✓ Wrap the session');
    let hintN = 0; let reedN = 0;
    const hints = def.hints(variant);
    const reeds = def.reed(variant);
    const hintBtn = h('button.btn', { id: 'its-hint', onclick: () => { if (hintN < hints.length) { hintBox.appendChild(ui.say('benny', hints[hintN])); hintN++; } if (hintN >= hints.length) { hintBtn.disabled = true; hintBtn.textContent = 'That\'s every hint'; } } }, '💡 Ask Benny for a hint');
    const reedBtn = h('button.btn', { id: 'its-reed', onclick: () => { if (reedN < reeds.length) { reedBox.appendChild(ui.say('reed', reeds[reedN])); reedN++; } if (reedN >= reeds.length) reedBtn.disabled = true; } }, '🔬 Ask Dr. Reed what you\'re hearing');
    const assistFns = new Set();
    const assist = ui.check('Visual help (shows target zones and extra meters — same rewards)', sl.settings.assist, (on) => {
      sl.settings.assist = on; root.classList.toggle('assist', on); assistFns.forEach((fn) => fn(on));
      S.persist();
    });
    // On phones the checklist folds into a one-line bar (open on the very first job), and a floating
    // Wrap button appears when everything is met. On wider screens it is always open beside the job.
    const sumText = h('span');
    const side = h('details.its-side', { open: true },
      h('summary.its-side-sum', sumText),
      h('h3', 'Session checklist'), goalList, wrapBtn,
      h('div.its-help', hintBtn, hintBox, reedBtn, reedBox, assist));
    const narrow = globalThis.matchMedia ? globalThis.matchMedia('(max-width: 900px)') : null;
    // Scene jobs guide the player in the picture (Benny points), so their checklist folds on phones too.
    const firstEver = id === 'first' && !rec.plays && !def.scene;
    // On a narrow screen the checklist stands above the job, in the page as well, so the keyboard goes down the screen (0.11.7).
    const fitSide = () => {
      if (!narrow || !narrow.matches) side.open = true;
      if (!side.isConnected) return;
      const held = [stage, side].map((x) => (x.contains(document.activeElement) ? document.activeElement : null)).find(Boolean);
      if (narrow && narrow.matches) stage.before(side); else stage.after(side);
      if (held && document.activeElement !== held) held.focus();
    };
    if (narrow && narrow.matches && !firstEver) side.open = false;
    if (narrow) { narrow.addEventListener('change', fitSide); ui.onLeave(() => narrow.removeEventListener('change', fitSide)); }
    side.addEventListener('toggle', () => { if (narrow && !narrow.matches && !side.open) side.open = true; });
    const floatWrap = h('div.its-wrapbar', { hidden: true }, h('button.btn.primary.big', { id: 'its-wrap-float', type: 'button', onclick: () => finish() }, '✓ Wrap the session'));
    const renderGoals = () => {
      clear(goalList);
      goals.forEach((g, gid) => goalList.appendChild(h('li' + (g.met ? '.met' : ''), { dataset: { goal: gid } }, h('span.its-tick', g.met ? '✓' : ''), h('span', g.text))));
      const all = Array.from(goals.values()).every((g) => g.met);
      const n = Array.from(goals.values()).filter((g) => g.met).length;
      wrapBtn.disabled = !all;
      sumText.textContent = all ? '✓ Checklist done — wrap the session' : 'Checklist · ' + n + ' of ' + goals.size + ' done · hints';
      floatWrap.hidden = !all;
    };
    renderGoals();
    const artistId = def.artistFor ? def.artistFor(variant) : def.artist;
    const artist = S.PEOPLE[artistId];
    el.appendChild(h('section.its-job', { dataset: { job: id } },
      h('div.its-job-head',
        h('p.its-eyebrow', S.ROOMS[def.room].name + (rec.plays ? ' · replay ' + rec.plays : '')),
        h('h1', def.title),
        ui.say(artistId, '“' + (def.requestFor ? def.requestFor(variant) : def.request) + '”', { talkback: true })),
      h('div.its-job-grid', stage, side), floatWrap,
      backNav(h('button.btn', { onclick: () => S.go('room', def.room) }, '← ' + S.ROOMS[def.room].name))));
    fitSide();

    const api = {
      el: stage, variant, def, artist, rec,
      data: S.util.clone(rec.data || {}),
      goal(gid, met) {
        const g = goals.get(gid);
        if (!g) return;
        const v = met === undefined ? true : Boolean(met);
        if (g.met !== v) { g.met = v; renderGoals(); if (v) { A.sfx('tick'); const li = goalList.querySelector(`[data-goal="${gid}"]`); if (li) li.classList.add('pop'); S.bus.emit('goal', { job: id, goal: gid }); } }
        if (Array.from(goals.values()).every((x) => x.met) && !api._announced) { api._announced = true; ui.toast('Checklist done — wrap the session when you\'re ready.'); }
      },
      met: (gid) => Boolean(goals.get(gid) && goals.get(gid).met),
      say: (who, text) => { const n = ui.say(who, text); stage.appendChild(n); return n; },
      player: (name) => { const pl = A.player(id + ':' + (name || 'main')); ui.onLeave(() => pl.dispose()); return pl; },
      get assist() { return sl.settings.assist; },
      onAssist(fn) { assistFns.add(fn); fn(sl.settings.assist); },
      flag(fid) { if (S.save.flag(sl, fid)) { const got = S.save.settle(sl); ui.announceRewards(got); S.persist(); } },
      finish,
    };
    const screen = S.current;
    let finishing = false;
    function finish(extra) {
      if (finishing || S.current !== screen) return;
      finishing = true;
      wrapBtn.disabled = true;
      floatWrap.hidden = true;
      A.stopAll();
      if (def.onFinish) def.onFinish(api);
      const before = S.save.rank(sl).index;
      const res = S.save.finishJob(sl, id, Object.assign({}, api.data, extra || {}));
      const after = S.save.rank(sl);
      if (after.index > before) res.promoted = after.title;
      res.showcaseNow = after.showcase && res.first && S.ACTIVITY_IDS.filter((j) => sl.jobs[j] && sl.jobs[j].done).length === 12;
      S.persist().then(() => { if (S.current === screen) S.go('done', { id, res, variant }); });
    }
    def.mount(api);
  };

  // Completion screen
  S.screens.done = (el, { id, res, variant }) => {
    const def = S.jobs[id];
    const wear = res.got.filter((r) => S.REWARDS[r] && S.REWARDS[r].kind === 'wearable');
    A.sfx('wrap');
    if (res.got.length) ui.deadline(() => A.sfx('reward'), 450)();
    const burst = svg(`<svg class="its-burst" viewBox="0 0 200 120" aria-hidden="true">${Array.from({ length: 18 }, (_, k) => { const a = (k / 18) * Math.PI * 2, r = 40 + (k % 3) * 14; return `<circle cx="${(100 + Math.cos(a) * r).toFixed(1)}" cy="${(60 + Math.sin(a) * r * 0.55).toFixed(1)}" r="${3 + (k % 3)}" fill="${['#FFD166', '#FF5FAB', '#3AD4A9', '#8099FF'][k % 4]}" style="animation-delay:${(k % 6) * 60}ms"/>`; }).join('')}</svg>`);
    el.appendChild(burst);
    el.appendChild(h('section.its-done-screen',
      h('h1', res.first ? 'Session wrapped!' : 'Wrapped again!'),
      res.promoted ? h('div.its-promo', { id: 'its-promo', role: 'status' }, h('p.its-eyebrow', 'Promotion'), h('h2', '★ You\'re now a ' + res.promoted + '!'), h('p.small', 'Benny: “You\'ve earned it. ' + (S.save.rank(S.slice).next ? 'Next up: ' + S.save.rank(S.slice).next + '.' : 'There\'s nothing left to teach you.') + '”')) : null,
      res.showcaseNow ? h('div.its-promo', h('h2', '🏆 Every activity finished!'), h('button.btn.primary.big', { id: 'its-go-showcase', onclick: () => S.go('showcase') }, 'See your Studio Showcase')) : null,
      ui.say(def.artistFor ? def.artistFor(variant || 0) : def.artist, (def.thanksFor ? def.thanksFor(variant || 0) : def.thanks) || 'That\'s it. Thank you!'),
      h('h2', 'What you practised'),
      h('ul.its-learned', def.learned.map((t) => h('li', S.rich(t)))),
      res.got.length ? h('div.its-rewards', h('h2', 'New for your collection'),
        h('ul', res.got.map((r) => h('li', { dataset: { reward: r } }, '★ ' + ui.rewardName(r)))),
        wear.length ? h('div.row', wear.map((w) => h('button.btn.primary', { dataset: { wear: w }, onclick: (e) => { S.host.wardrobe.equip(w); S.persist(); e.target.textContent = '✓ Wearing ' + S.REWARDS[w].name; e.target.disabled = true; } }, 'Wear the ' + S.REWARDS[w].name + ' now'))) : null)
        : h('p.its-muted', res.first ? '' : 'Replays don\'t repeat one-time rewards, but they always count toward your play total.'),
      h('div.row',
        def.nextJob && S.jobs[def.nextJob] ? h('button.btn.primary.big', { id: 'its-next-job', onclick: () => S.go('job', def.nextJob) }, 'Next: ' + S.jobs[def.nextJob].title + ', in the same studio →') : null,
        h('button.btn' + (def.nextJob ? '' : '.primary'), { onclick: () => S.go('job', id) }, '↻ Replay'),
        h('button.btn', { onclick: () => S.go('lounge') }, '🛋️ Lounge'),
        h('button.btn', { onclick: () => S.go('lobby') }, 'Session board')),
      backNav()));
  };
})(globalThis.RC || (globalThis.RC = {}));

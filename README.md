# In the Studio 0.10.0-draft

**In the Studio** is a recording-engineer game. It is a complete standalone app with no Riff City dependency. You make an engineer, then work through thirteen studio jobs — plus a bonus phase job — across five rooms, collect gear and Sound Eggs, and save your own mixes. It runs entirely in the browser, works offline once opened from a local address, and can be installed as an app.

Nothing here reads or writes Riff City, Drop the Beat or any other game's data. Every save key starts with `itsh:`, and `tests/safety.js` checks that other games' saves on the same address stay byte-for-byte untouched. The venue lives in `studio/`; if it is ever placed inside Riff City, everything it needs from the city goes through one adapter (see the last section).

## Launch

**Windows:** double-click `Start In the Studio.bat`. It serves the folder at **http://localhost:8714/index.html** and opens your browser. Leave the black window open while you play.

**Mac:** double-click `start-in-the-studio.command`. If macOS blocks it, right-click it, choose **Open**, then confirm. It opens the same address.

**No Python?** Double-click `index.html`. Everything works from the file as well.

**Any computer with Python 3:** open a terminal in this folder, then run:

```
python3 -m http.server 8714 --bind 127.0.0.1
```

Then visit http://localhost:8714/index.html.

Refreshing the page or restarting the browser brings you back to the room you were in. If you were in the middle of a job, you land in that job's room: its checklist starts fresh, and everything you finished or earned stays saved.

Use headphones or decent speakers. Every sound is synthesized locally. Nothing uses the microphone, uploads files, or calls an outside service. The 8-track console (0.10.0-draft) can additionally **import audio files from your own computer** — decoded locally in the browser, never uploaded anywhere.

## First job

1. On **Make your engineer**, pick a name and a look, then click **Start**.
2. On the home screen, click the big blue **🎧 Enter the studio**.
3. In the studio lobby, click **🎧 Start your first job: "I can't hear myself"**.
4. Press **▶ Roll the take**, then walk to the recorder, the booth and the patch wall.

Benny's hint button is on the right. All other jobs unlock once you finish the first one, and the lobby's **Up next** card suggests a good order.

## New in 0.10.0-draft (section F, 2026-12-18)

- **Phase and Polarity: "The vanishing vocal"** — a bonus job (room: Live, artist: Juniper). Two mics on the same performer, a polarity flip on mic B, and a cancellation goal that only completes when a **measured** level drop (≥ 6 dB, offline render + live analyser) confirms you actually heard it, plus a short quiz. It is a bonus job: it does not count toward the twelve-activity cap/rank design (judgment call by Vibe Computer Code, flagged for Jason to override).
- **8-track console** (lobby button "🎛️ 8-track console"): eight strips with synthesized loops or **real audio file import** (decodeAudioData, looped, file name shown, graceful failure on undecodable files), per-track gain/pan/EQ/reverb-send/mute, synced Play/Stop, stereo bus with master gain and meter, session save/load (settings + file names only — imported audio is never persisted; the UI says re-import is needed), and a stereo-bus effects rack: native reverb/delay/flanger/compressor **plus eight section-E DSP cores** (sonic/loudness/harmonic maximizer, bass enhancer, chorus, tremolo, drive, 3-band EQ) from the `studio-effects` repo, wrapped by `tools/build-browser-bundle.js` into `studio/17-effects-bundle.js` and adapted through a ScriptProcessorNode in `studio/18-effects-rack.js` (works over http and file://; one-buffer latency, ~93 ms at 44.1 kHz). Microphone recording is deliberately NOT included (not authorized).

## New in 0.9.0: a playable Patch Wall

The first session ("I can't hear myself") and Cable Crew are now played in a studio scene instead
of menus:

- **Walk the studio.** Tap or click Juniper's booth, the patch wall or the recorder (or use the
  station buttons, or the left/right arrow keys and Enter on the picture) and your engineer walks there.
- **Use the equipment.** At the recorder, listen to what's being recorded and watch the needle.
  In the booth, put on the performer's spare headphones. At the patch wall close-up, drag a cable
  from an output to a matching input, or tap one then the other, or use Tab and Enter.
- **See the sound.** Wires, socket lights, the headphone amp light and the recorder needle follow
  the real simulated audio. Juniper reacts the moment her feed works or goes away.
- **Optional help.** "Benny, what should I look at?" points at the next useful thing to check;
  Dr. Reed and the notebook keep the deeper explanations.
- **Then Cable Crew, in the same studio.** Build the record path and a separate headphone feed
  yourself. The vocal and guitar versions are both kept, and an unfinished route gets a specific
  answer (for example, "The vocal mic OUT isn't plugged into a preamp yet").

## New in 0.8.0

- **Replays bring new requests:** Reverb Rooms (a wooden booth and a stone cathedral for Marcos's
  guitar), Echo Courier (a rockabilly slapback), Flange Flight (an underwater swirl and a robot voice),
  Compression Coach (punchy instead of smooth) and Make Some Room (Mara's vocal under her guitar).
  Eleven of the thirteen jobs now change on replay; the first session and The Session Finale stay the same.
- **Engineer ranks:** Trainee, Junior, Assistant, Recording and Senior engineer, then Producer.
  Shown in the lobby and on the home screen, with a promotion banner when you move up.
- **Studio Showcase:** finish all twelve activities for a printable certificate, a credits roll of
  every artist you worked with, and your Finale mix played from your library.
- **Phones:** the lobby's full job board folds into one line (the room tiles and Up next cover
  getting around).

## New in 0.7.0

- Smoother cartoon characters that breathe and blink; soft-lit rooms with people at work.
- Tap the glowing equipment in any room picture to start that job (or press Enter on it).
- Lobby map of large room tiles showing what you've finished in each room.
- Cable clicks, checklist chimes and a wrap-up jingle (switch in the lobby). They never count in a mix.
- Studio notebook in the Lounge: a page of notes for every finished job.
- Phones: the job checklist folds into one line, and a floating Wrap button appears when you're done.
- Faster: sounds are prepared ahead of time, so pressing Play no longer stalls on slower devices;
  on iPhone, sound plays even with the ringer switch on silent (Safari 17 and later).

## The home screen

- **Your engineer:** your progress at a glance, and **Edit name and look** at any time.
- **Your songs:** two starter songs you can play. In the studio, Free Mix opens them as separate session versions; the originals never change.
- **Settings:** **Reduce motion** turns off spinning reels, blinking lights and animated scopes.
- **Saves and backups:** saving is automatic. Download a backup, restore one (with a preview first), or recover the save from before the last restore. If a second tab saves newer progress, the first tab can no longer save. It says so and offers its own version as a backup file; nothing is merged.
- **Install:** when served from a local address (the launch files do this), the browser can install it as an app, and it opens offline after the first visit.

## Profiles and test tools

Under **Advanced: profiles and test tools** on the home screen:

- `?profile=A` and `?profile=B` (or any short name) are separate save slots; there is a **Switch to profile** link.
- **Simulate full storage** makes the next three writes fail; **Simulate a failed write** cuts the next save short. Both are for checking that the game never claims a save it didn't make.
- Save keys start with `itsh:`, so they can't collide with any other game's keys.

## What's in the venue

- **Rooms:** Live Room, Control Room, Patch Wall, Sound Lab, Lounge.
- **People:** Benny (hints), Dr. Reed (explanations), and simulated artists.
- **Jobs** (14: the first session, the twelve activities, and the bonus Phase and Polarity job):
  - Patch Wall: First session, Where's the Sound?, Cable Crew
  - Live Room: Mic Detective, Room Rescue, Take Two!, Phase and Polarity (bonus — not counted toward the twelve-activity cap)
  - Control Room: Headphone Hotline, Compression Coach, Make Some Room, The Session Finale
  - Sound Lab: Reverb Rooms, Echo Courier, Flange Flight
- **Extras:**
  - Golden Ears (optional A/B listening practice)
  - Sound Lab free play (experiments that count toward eggs and rare variants)
  - Free Mix (ungraded; can open a separate session version of a city song)
  - 8-track console (import your own audio files or use synthesized loops, mix eight tracks into a stereo bus with an effects rack; sessions save settings and file names only)
- **Lounge:** wear studio gear, display decorations, Sound Egg shelf with hatch routes and rare-variant clues, a library of saved mixes, and collection rewards.
- **Volume:** the listening volume in the top bar is separate from every mix and every score. Meters read the mix before the volume control.

## Tests

Unit suites need only Node. Browser suites need the server running (`phase.js`, `console8.js` and `effects-rack.js` start their own):

```
node tests/unit-save.js
node tests/unit-phase.js
node tests/unit-console8.js
node tests/playthrough.js
node tests/layout.js OUTPUT_FOLDER
node tests/safety.js
node tests/app.js OUTPUT_FOLDER
node tests/replays.js
node tests/scene.js OUTPUT_FOLDER
node tests/smoke.js
node tests/phase.js
node tests/console8.js
node tests/effects-rack.js
```

`identity.js` needs no browser: it checks that the version shown and the offline cache name agree, and that every file the page loads is kept offline. `stale-tab.js` and `remount-recovery.js` start their own servers. `phase.js`, `console8.js` and `effects-rack.js` start theirs on ports 8715/8716/8717; the others use `ITS_URL` or `http://127.0.0.1:8714/index.html`. `effects-rack.js` verifies the section-E cores register in the rack and audibly process a looped imported sine (drive: −12.0 → −0.6 dB, bypass restores −12.0 dB exactly).

Known pre-existing failures on branch `vibe/20261216-touchend-pagehide` (verified present on the stashed base before section F, so NOT caused by 0.10.0-draft): `scene.js` "Browser restart: save byte-identical" and `playthrough.js` "Close and reopen the browser: save identical". The pagehide save flush (commit `3adf269`) bumps `rev`/`savedAt`/`updatedAt` when the browser closes; save content is intact, only revision/timestamps change. Parked for a separate fix (dirty-check before persist, or test tolerance).

These need Node and Playwright. `playthrough.js` plays every job through the interface with a fresh synthetic player. It also covers close and reopen, backup, restore into a second empty profile, and cancelled, damaged, edited, newer-version, full-storage, failed-write and stale-tab restores. `scene.js` plays the playable Patch Wall (the first session and both versions of Cable Crew) with the mouse including cable drags, the keyboard only, and touch on an emulated phone. `replays.js` plays the second version of every job that changes on replay. `app.js` checks the home screen, ranks, promotions, the Studio Showcase, character editing, song preview, reduce motion, Up next, offline start and phone layout. `safety.js` seeds Riff City and Drop the Beat style saves, plays, backs up, restores and recovers, then checks those saves are unchanged; it also checks that refresh and browser restart return to the right place.

## Optional: plugging it into Riff City later (not required, not done)

Load the `studio/` scripts after Riff City's own scripts. Add `studio/studio.css`. Then call `RC.studio.mount(element, host)`. The `host` object is the only contact with the city:

| host member | What 1.4.1 must supply |
|---|---|
| `character()` | `{ name, look }` for the current player |
| `renderFigure(look, wearIds)` | SVG markup of the character in the city's 100 × 160 figure box. Studio gear art is in `RC.studio.WEAR_ART` |
| `wardrobe.grant / equip / unequip / isWorn / wornStudio` | Add and wear studio items in the real wardrobe format (ids `wear.*`) |
| `songs.list / get / hash / stems` | Read city songs, deep-copy one, fingerprint it, render its parts as stems |
| `venue.load('studio') / venue.save('studio', slice)` | Read and write `venues.studio` inside the city save; resolve `{ ok, reason }` only after storage confirms |
| `exitToMap()` | Return to the city map |

The venue's own data is a versioned slice (`v: 1`) meant to sit at `venues.studio`, so later venues can sit beside it. Still to do once the 1.4.1 source is available:

- wire these members to the real formats;
- add the map entrance;
- fold `venues` into the `RIFFCITY2:` backup format;
- test against real `RIFFCITY1:` and `RIFFCITY2:` fixtures.

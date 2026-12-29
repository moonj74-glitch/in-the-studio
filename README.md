# In the Studio 0.11.9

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

## New in 0.11.9 (2026-12-29)

One teaching line corrected by Claude, Opus 5.6 (claude-opus-5-6): a changed recording almost surely changes its fingerprint, not always.

## New in 0.11.8 (2026-12-28)

Twenty repairs by Perplexity (job 08, second round), read and put into this version by Claude, Opus 5.6 (claude-opus-5-6). A game
file that does not arrive, or a save that cannot be read for a moment, is never taken for "no save yet"; the page says so and
offers Reload. The last mix edits of the Finale are kept when the page closes. A finish counts once. The Lab says "saved" only
when it is. Keyboard focus stays where the work is. Changed on the way in: with storage blocked altogether the studio still opens
(it would not have), and a returning player's page leaves the focus at the top. Six teaching lines corrected. Test: `tests/start08.js`.

## New in 0.11.7 (2026-12-28)

Fourteen repairs by Perplexity (job 08), read and put into this version by Claude, Opus 5.6 (claude-opus-5-6): what a job has
started ends with it. A save, a measurement or an imported file that finishes late no longer changes the screen that came after it,
the console's effects stop with the console, a cable drag that the phone interrupts is dropped, and a draft on the console stays
with the player it belongs to. On a narrow screen the checklist stands above the job in the page as well as on the screen, so the
keyboard goes down the page. Tests: `tests/lifecycle14.js`, `tests/first-page.js`.

## New in 0.11.6 (2026-12-28)

The first page keeps **Start** in view on a phone held sideways (it was 488 pixels down) and on a phone upright (it was cut off at the bottom). Layout of that page only; the save format is unchanged. Claude, Opus 5.6 (claude-opus-5-6). Test: `tests/first-page.js`.

## New in 0.11.5-draft (2026-12-26)

The repairs from the code check of December 26 (Claude, Opus 5.6, claude-opus-5-6). The save format is unchanged; to go back, use 0.10.1 as before.

- Saves: a restore or reset that fails keeps the save you could still recover. A studio reset is no longer undone by a change that was waiting to be saved. In Free Mix, what is changed after a save stays out of the library until it is saved again, and Play uses it. A compressor threshold or attack of 0 stays 0. Visual help is saved when it is switched.
- Sound: the saved listening volume is used even when sound was started on the home screen. Every 5 ms step of the reverb pre-delay is heard. On the 8-track console a source changed while playing joins in time, and a slow import never lands on a track that was given something else.
- Jobs: the Finale no longer accepts a mix with the vocal muted, and a tap on its mic never moves the stand. The Compression Coach's last comparison is of the finished settings, and an old measurement is not used for newer ones. Rocco and Nell no longer praise a sound they just refused. In Phase and Polarity, flipping first and then pressing Play counts. In Make Some Room a second finger neither moves nor ends a drag.
- Smaller: menus and switches keep the keyboard after use (console, Lounge, Where's the Sound?); arrowing past a decoration leaves it in place; removing the mix that is playing stops it; a double tap saves one copy; the home song button says Play again after Stop; on a Windows PC without Python the starter opens the game directly (not tried on such a PC).

Test: `node tests/paid-check.js` (23 checks; all fail on 0.11.4-draft). Nothing was listened to.

## New in 0.11.4-draft (2026-12-26)

Entries this version cannot read (from a newer version, or damaged) stay in the save under `unread` and come back when a version can read them. Before, the message said "set aside", and the next save dropped them. To go back from this version use 0.10.1, never 0.10.0.

## New in 0.11.3-draft (2026-12-26)

- The word "Saved" goes away as soon as the volume slider moves, and comes back when the new value is stored. Before, it stayed up for the 0.8 seconds until the save began. Test: `node tests/saved-word.js` (6 checks; the first fails on 0.11.2-draft).

## New in 0.11.2-draft (2026-12-24)

- When storage does not keep a save, the game looks again after putting the earlier save back and says what is true: put back, could not be put back (then: keep the page open and download a backup), or nothing was saved. A broken first save is removed. Newer progress another tab saved in between is left alone. Test: `node tests/save-put-back.js`. (Codex, Round 6 rerun; repair by Claude, claude-opus-5-6. Not merged or published.)

## New in 0.11.1-draft (2026-12-24)
What the keyboard reaches no longer stops under the top bar. Test: `node tests/top-bar.js` (3 checks; fails on 0.11.0-draft).

## New in 0.11.0-draft (2026-12-23): one version again

The walkable rooms (0.10.0, branch `scene-0.11`), the 19 repairs made on the public copy on December 14 (its 0.10.1 to 0.10.3), and the newer save repairs, Phase and Polarity, the 8-track console and the effects rack are now together. Where they differed, the version that never removes or overwrites a player's work was kept.

## New in 0.10.0-draft (section F, 2026-12-18)

- **Phase and Polarity: "The vanishing vocal"** — a bonus job (room: Live, artist: Juniper). Two mics on the same performer, a polarity flip on mic B, and a cancellation goal that only completes when a **measured** level drop (≥ 6 dB, offline render + live analyser) confirms you actually heard it, plus a short quiz. It is a bonus job: it does not count toward the twelve-activity cap/rank design (judgment call by Vibe Computer Code, flagged for Jason to override).
- **8-track console** (lobby button "🎛️ 8-track console"): eight strips with synthesized loops or **real audio file import** (decodeAudioData, looped, file name shown, graceful failure on undecodable files), per-track gain/pan/EQ/reverb-send/mute, synced Play/Stop, stereo bus with master gain and meter, session save/load (settings + file names only — imported audio is never persisted; the UI says re-import is needed), and a stereo-bus effects rack: native reverb/delay/flanger/compressor **plus eight section-E DSP cores** (sonic/loudness/harmonic maximizer, bass enhancer, chorus, tremolo, drive, 3-band EQ) from the `studio-effects` repo, wrapped by `tools/build-browser-bundle.js` into `studio/17-effects-bundle.js` and adapted through a ScriptProcessorNode in `studio/18-effects-rack.js` (works over http and file://; one-buffer latency, ~93 ms at 44.1 kHz). Microphone recording is deliberately NOT included (not authorized).
## New in 0.10.0: Where's the Sound? is playable

The whole Patch Wall room is now played in scenes. In **Where's the Sound?** you see one channel's
whole journey: the instrument in the live room, the input wall box, the channel strip on the desk,
the output switch and the recorder.

- **Watch the lights.** A light over each stage (Source → Input → Channel → Output) and the wires
  between them follow the real simulated sound. The first dark light is where it stops.
- **Walk and listen.** Tap a stage (or use the stage buttons, or left/right arrows and Enter on the
  picture) and **Listen here** with your test headphones. The label says whether you hear sound or silence.
- **Fix it on the equipment.** Tap the plug hanging out of the wall box, the red MUTE button, or the
  output switch pointing at Bus 3. You can break things on purpose too, and the game explains what you did.
- **Tag it** (⚑) where the sound stopped, so the session notes are right. Kit reacts when each channel
  reaches the recorder; Benny points at the next thing to check if you ask.
- All three fault orders (the replay versions) are kept, and so are the job's goals and rewards.

**Mic Detective is now a live room seen from above.** Drag the mic stand around the singer or
guitarist (mouse or finger), or tap a spot, or use the buttons or arrow keys as before. A yellow line
shows the direct sound and dashed blue lines show the room's reflections; they change as you move.
While it plays, the artist tells you in plain words what they hear ("whoa, lots of bass", "I sound far
away", "it's muffled, are you behind me?"). The readout, A/B compare and all three briefs are kept.

**Room Rescue is now a walkable live room.** Walk to the air conditioner, the glass window, the
blanket rack, the rug, the absorber wall and the recorder cart (tap the picture, the place buttons,
or left/right arrows and Enter). Switch the humming AC off, hang blankets over the glass, roll out the
rug or move Marcos to another seat, and he says what changed. Hum lines, the bounce off the nearest
hard surface and the rings of the room are drawn from the same numbers as the sound, and **Listen live**
now loops so you hear each change while it plays. Blankets over the glass are now enough to fix the
room, as Benny's hint always said. Before/after takes, goals and rewards are kept.

**Headphone Hotline is now a walkable control room.** Walk between the speakers, the desk, the cue
box and the booth window (tap the picture, the place buttons, or left/right arrows and Enter). The
desk faders are the record mix and the cue-box knobs are the performer's headphone mix; both move in
the picture, and two meters show what each mix holds. Listen at the speakers or in the booth while the
band plays. Move a record fader and the performer says their headphones sound exactly the same, and
a lamp on the desk warns you; turn up their send at the cue box and they hear it. Goals and rewards are kept.

**Make Some Room is now the mix as heard from the chair.** The guitar and the piano (or Mara's vocal on
replays) float between the two speakers: drag one left or right to pan it, up or down to change its
level (or pick it and use the arrow keys; Enter switches). Below, a frequency shelf shows which
frequencies each part takes, with red where they fight; tap a band and drag its handle to boost or cut.
The desk controls move with the picture. The artist says when their part steps out, when the words cut
through, and when the guitar shrinks too far; A plays the starting mix as dashed rings. Goals and rewards are kept.

**Take Two! is now a real session in the booth.** Four count-in lights, the REC lamp and Juniper
singing into the mic; the waveform draws in on the session screen as each take records. Tap any line
on the screen to hear it: Juniper owns up to the sharp line and the cough, and the line is tagged.
Below, the comp lane shows which take each line comes from; tap a slot to switch, and dashed links
show where each line comes from. Checking the originals puts a lock on both takes. The desk buttons,
keyboard and screen reader route all still work. Goals and rewards are kept.

**Reverb Rooms is now the space you build.** Drag the far wall out and the room grows from a small
booth to a hall to a cathedral (that's decay). Walk the singer away from the wall for pre-delay, move
your chair back for more of the room in the mix, and tap wood, plaster or stone walls for the tone.
Press Play and rings leave the singer; after the voice stops they keep fading, so you can see the tail.
Dry turns them short and orange. The sliders move with the picture, the keyboard works on the picture
(arrows, Page Up/Down, T), and goals and rewards are kept.

**Echo Courier is now a canyon.** Rocco calls across it and the far cliff answers: drag the cliff
farther for a longer delay, and drag its top up or down for more or fewer repeats. While it plays, a
dot flies to the cliff and back for every repeat. Below, the song road shows line 1, line 2 and every
echo, red where one steps on line 2. Rocco says when it blurs, trails or lands in the gap; the slapback
replay works the same way. The sliders follow the picture, the keyboard works on it (arrows, + and −),
and goals and rewards are kept.

**Compression Coach now shows the four lines as bars.** Drag the red ceiling down (threshold) and push
the squash lever up (ratio) and the bars even out, with a bracket that turns green at 6 dB or less.
While it plays, each bar lights up as its line is sung and a lid presses on the ceiling. Then stage 2
opens one word up close: drag the attack handle to let the start of the word through and the release
handle to let go before the next word. Lila (or Mara on replays) says when it's squashed, soft, pumping
or right. Sliders, meters, keyboard and the numbers are all still there; goals and rewards are kept.

**Flange Flight is now a plane riding the sweep.** Drag the yellow crest to make the wave taller
(depth), push the throttle for a faster sweep (rate) and the afterburner for a sharper, more metallic
sound (feedback). The mountains below are the comb notches, and you can watch them slide while it
plays. With the flanger off, the plane flies flat. Nell (on replays: underwater keys, then a robot
voice) says when it sounds like waves, a jet or a robot. The sliders follow the picture, the keyboard
works on it (arrows, Page Up/Down, + and −), and goals and rewards are kept.

**The Session Finale is now the whole session in one picture:** live room, patch bay, recorder, mix
desk and library, with five stations that unlock in order. In the live room, drag the mic stand closer,
tap the mic to turn it toward Mara and tap the air conditioner off. Patch cords light up in the bay,
the recorder blinks REC through the count-in and shows the take's waveform (with a hum line if the A/C
was on), the desk faders follow your mix, and a saved mix becomes a record on the library shelf that
spins when you play it. The engineer walks on to the next station the first time each step is done,
but stays at the desk while you mix. Mara reacts the whole way, and Benny points at the next station.

All scene pictures now ignore right-clicks and leave Ctrl, Alt and ⌘ shortcuts to the browser.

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
node tests/one-version.js
node tests/trace.js OUTPUT_FOLDER
node tests/live.js OUTPUT_FOLDER
node tests/restore-guard.js
ITS_URL=http://127.0.0.1:8714/index.html node tests/mic-comparison.js
ITS_URL=http://127.0.0.1:8714/index.html node tests/reverb-drag.js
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

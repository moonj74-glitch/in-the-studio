/* In the Studio — Live Room job: Phase and Polarity ("The vanishing vocal").
   Two mics on the SAME synthesized performer (A.lib material through A.src), each
   shaped by A.fx.mic at a different distance/angle so they are similar but not
   identical, summed into the monitor path. A visible POLARITY FLIP control on
   mic B is a GainNode at -1 vs +1, smoothed with setTargetAtTime (no clicks).
   The cancel goal only completes when a MEASURED level drop (offline render of
   the same graph + A.rmsDb) of 6 dB or more is confirmed — never on the click
   alone. No microphone, no network, no recordings; plain-script IIFE style. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h } = S;
  const { fmtDb } = S.util;
  const A = S.audio;
  const ui = S.ui;

  // The two mic placements on Juniper: same material, different dist/angle.
  // Both distances stay >= 0.4 m so the proximity low-shelf is identical (0 dB)
  // on both mics; the angle difference gives mic B a duller top end (7 kHz vs
  // 14 kHz cutoff), so the two signals are similar but not identical.
  const MIC_A = { dist: 0.4, angle: 0 };
  const MIC_B = { dist: 0.55, angle: 45 };
  // Offline measurement window (seconds) inside the rendered loop.
  const MEAS = { dur: 3.2, t0: 0.4, t1: 3.0, sr: 44100 };
  const MIN_DROP_DB = 6;

  // ---------------------------------------------------------------------------
  // Pure helpers (unit-tested in tests/unit-phase.js without a browser)
  // ---------------------------------------------------------------------------
  // Predicted direct-path levels of the pair from the shared mic model. The room
  // (convolver) paths are identical for both mics, so they cancel exactly when
  // the polarity flips; only the direct paths leave a residual.
  S.phasePairModel = (a, b) => {
    const ma = A.micModel(a.dist, a.angle);
    const mb = A.micModel(b.dist, b.angle);
    const inPhase = ma.direct + mb.direct;
    const flipped = Math.abs(ma.direct - mb.direct);
    return {
      inPhase, flipped,
      dropDb: flipped > 0 ? 20 * Math.log10(inPhase / flipped) : Infinity,
      sameCutoff: ma.cutoff === mb.cutoff,
    };
  };
  // The cancel goal needs a flip that was HEARD (while playing), the flipped
  // state, and a measured drop of at least MIN_DROP_DB.
  S.phaseCancelMet = (heardFlip, polarity, dropDb) =>
    Boolean(heardFlip) && polarity === -1 && Number.isFinite(dropDb) && dropDb >= MIN_DROP_DB;

  // The multiple-choice check (answer buttons + feedback, retries allowed —
  // same pattern as Golden Ears in 20-studio-extras.js).
  S.phaseQuiz = {
    q: 'When you flipped mic B\'s polarity, why did the vocal get quiet?',
    options: [
      { id: 'cancel', label: 'The two mic signals went out of phase — their waves cancelled each other', correct: true },
      { id: 'off', label: 'The flip switched mic B off', correct: false },
      { id: 'room', label: 'Flipping the polarity makes the room absorb more sound', correct: false },
    ],
  };

  // ---------------------------------------------------------------------------
  // The two-mic graph, shared by the live monitor and the offline measurement.
  // pol is the polarity mic B is built with (+1 normal, -1 flipped). Both buffer
  // sources start at the same t0 on the same material, so the two mic signals
  // are sample-aligned and cancel cleanly when one is inverted.
  // ---------------------------------------------------------------------------
  function buildGraph(ctx, t0, pol, live, state) {
    const srcA = A.src(ctx, 'juniper', A.lib.juniper, t0, { loop: true });
    const srcB = A.src(ctx, 'juniper', A.lib.juniper, t0, { loop: true });
    const micA = A.fx.mic(ctx, MIC_A);
    const micB = A.fx.mic(ctx, MIC_B);
    const polB = ctx.createGain();
    polB.gain.value = pol;
    const sum = ctx.createGain();
    srcA.connect(micA.input); srcB.connect(micB.input);
    micA.out.connect(sum);
    micB.out.connect(polB); polB.connect(sum);
    const g = {
      out: sum, sources: [srcA, srcB], dur: 600, polB,
      set(q) {
        const target = q && typeof q.polarity === 'number' ? q.polarity : (state ? state.polarity : pol);
        polB.gain.setTargetAtTime(target, ctx.currentTime, 0.02); // smoothed: no clicks
      },
    };
    if (live && ctx === A.ctx) g.taps = { a: A.tap(micA.out), b: A.tap(polB), sum: A.tap(sum) };
    return g;
  }

  // Offline measurement of the summed two-mic signal at one polarity (dBFS RMS).
  async function measureAt(pol) {
    const buf = await A.render((ctx, t0) => buildGraph(ctx, t0, pol, false, null), MEAS.dur, MEAS.sr);
    return A.rmsDb(buf, MEAS.t0, MEAS.t1);
  }
  // The job's measurement path (also used by tests/phase.js): render the same
  // graph in both polarities and return the measured levels and the drop in dB.
  S.phaseDrop = async (current = () => true) => {
    const inPhaseDb = await measureAt(1);
    if (!current()) return null;
    const flippedDb = await measureAt(-1);
    return { inPhaseDb, flippedDb, dropDb: inPhaseDb - flippedDb };
  };

  // ---------------------------------------------------------------------------
  // THE JOB
  // ---------------------------------------------------------------------------
  S.defineJob({
    id: 'phase', room: 'live', artist: 'juniper',
    title: 'Phase and Polarity: "The vanishing vocal"',
    request: 'Two mics are on me and I sound huge — but Benny says one little switch could make me vanish. Can you show me what phase cancellation sounds like?',
    goals: [
      { id: 'listen', text: 'Listen to the two-mic sum on the control-room monitor' },
      { id: 'cancel', text: 'Flip mic B\'s polarity while listening and hear the vocal cancel (a measured drop of 6 dB or more)' },
      { id: 'quiz', text: 'Explain why the vocal got quiet when the polarity flipped' },
    ],
    hints: [
      'Press **Play** and leave the two-mic sum looping. Watch the three meters: **mic A**, **mic B**, and the **sum**.',
      'Flip **mic B\'s polarity** while it plays. Mic B\'s own meter barely moves — but the **sum** meter falls. That fall is the cancellation, and the job measures it for you.',
      'One mic alone can\'t reveal its polarity — only **two copies of the same sound** together can. Then answer the question at the bottom of the panel.',
    ],
    reed: [
      '**Polarity** is which way a wave points: up-first or down-first. A polarity flip turns the wave upside down (180°). On its own it does not make a mic quieter.',
      'Two copies of the same wave **in phase** add — two equal mics sum about **6 dB louder**. **Out of phase** they cancel, and the sum can nearly vanish. Mara learned this the hard way in a two-mic setup.',
      'This job measures the sum with an **offline render** of the very same graph: it compares the in-phase and flipped levels and only ticks the goal when the drop is **6 dB or more** — clearly audible.',
    ],
    learned: [
      'A **polarity flip** inverts a wave (180°) without changing its level.',
      'Two mics on one source **add in phase** (+6 dB) and **cancel out of phase**.',
      'If a two-mic sound goes **thin or hollow**, check polarity before anything else.',
    ],
    thanks: 'There I am — full and warm again! Never flip that switch without asking a singer first.',
    mount(api) {
      const st = { polarity: 1, heardFlip: false, heardSum: false, drop: null, measuring: false };
      const p = api.player('mon');
      const build = (ctx, t0) => buildGraph(ctx, t0, st.polarity, true, st);
      const fb = h('p.its-feedback', { 'aria-live': 'polite' });
      const dropOut = h('p.its-feedback', { id: 'its-phase-drop', 'aria-live': 'polite' },
        'Flip mic B\'s polarity while the monitor plays — the meter will measure the drop.');

      const flipBtn = h('button.btn.primary', { type: 'button', id: 'its-phase-flip', 'aria-pressed': 'false', dataset: { polarity: '1' } },
        '⚡ Mic B polarity: NORMAL (+)');
      let measureTimer = 0;
      const screen = S.current;
      ui.onLeave(() => clearTimeout(measureTimer));
      async function runMeasure() {
        if (st.measuring || screen !== S.current) return;
        st.measuring = true;
        dropOut.textContent = 'Measuring the monitor sum (offline render)…';
        try {
          const r = await S.phaseDrop(() => screen === S.current);
          if (screen !== S.current) return;
          st.drop = r;
          api.data.measuredDropDb = Math.round(r.dropDb * 10) / 10;
          dropOut.textContent = 'Measured at the monitor sum: in-phase ' + fmtDb(r.inPhaseDb) + ' → flipped ' + fmtDb(r.flippedDb) +
            ' = a drop of ' + r.dropDb.toFixed(1) + ' dB' + (r.dropDb >= MIN_DROP_DB ? ' ✓ clearly audible' : ' (too small to hear clearly)');
          if (S.phaseCancelMet(st.heardFlip, st.polarity, r.dropDb)) {
            api.goal('cancel');
            fb.textContent = '✓ The measurement confirms it: the two mics cancelled. That is phase cancellation.';
          }
        } catch (e) {
          if (screen === S.current) dropOut.textContent = 'The measurement could not run in this browser: ' + e.message;
        } finally {
          st.measuring = false;
        }
      }
      function flip() {
        st.polarity = -st.polarity;
        const flipped = st.polarity === -1;
        flipBtn.setAttribute('aria-pressed', String(flipped));
        flipBtn.dataset.polarity = String(st.polarity);
        flipBtn.textContent = flipped ? '⚡ Mic B polarity: FLIPPED (−)' : '⚡ Mic B polarity: NORMAL (+)';
        if (p.graph && p.graph.set) p.graph.set();
        if (p.playing && flipped) st.heardFlip = true;
        fb.textContent = flipped
          ? (p.playing
            ? 'Listen — the vocal thins out. Mic B is still playing (its meter proves it); the two copies are cancelling in the sum.'
            : 'Flipped. Press Play to hear what that does to the sum.')
          : 'Back in phase — the vocal is full again.';
        clearTimeout(measureTimer);
        measureTimer = setTimeout(runMeasure, 250); // hear it first, then measure
      }
      flipBtn.addEventListener('click', flip);

      const playBtn = ui.playBtn('Play the two-mic sum (loops)', p, build, {
        onPlay: () => {
          if (st.polarity === 1) { fb.textContent = 'Two mics on Juniper, summed to the monitor. Listen to the full vocal.'; return; }
          // flipped before Play was pressed, as the page suggests: this is the moment it is heard
          st.heardFlip = true;
          fb.textContent = 'Listen — the vocal is thin. Mic B is still playing (its meter proves it); the two copies are cancelling in the sum.';
          clearTimeout(measureTimer);
          measureTimer = setTimeout(runMeasure, 250);
        },
      });

      // Goal 1 completes on a measured live level at the sum, not on the click.
      ui.live(() => {
        if (st.heardSum || !p.playing || !p.graph || !p.graph.taps) return;
        if (p.graph.taps.sum() > -50) { st.heardSum = true; api.goal('listen'); }
      });

      // The multiple-choice check (Golden Ears pattern: buttons + feedback).
      const quizFb = h('p.its-feedback', { 'aria-live': 'polite' });
      const quizBox = h('div.its-panel',
        h('h2', 'One question before you wrap up'),
        h('p', S.phaseQuiz.q),
        h('div.row', S.phaseQuiz.options.map((o) => h('button.btn', {
          type: 'button', dataset: { quiz: o.id },
          onclick: () => {
            if (o.correct) {
              quizFb.textContent = '✓ Exactly. Out of phase, the two copies cancel — and the measurement proved it.';
              api.goal('quiz');
            } else {
              quizFb.textContent = 'Not quite. Mic B is still playing (watch its meter), so it is not "off". Think about what two copies of the same wave do when one is upside down.';
            }
          },
        }, o.label))),
        quizFb);

      const meter = (label, k) => ui.meter(label, () => (p.playing && p.graph && p.graph.taps ? p.graph.taps[k]() : -90));

      api.el.appendChild(h('div.its-panel',
        ui.say('benny', 'Two mics, one singer, summed to the monitor. Flip mic B\'s **polarity** while you listen — and watch what the **sum** meter does.'),
        h('div.row', h('span#its-phase-play', playBtn), flipBtn),
        h('div.its-meters', meter('Mic A', 'a'), meter('Mic B (after polarity)', 'b'), meter('Monitor sum', 'sum')),
        dropOut, fb));
      api.el.appendChild(quizBox);
    },
  });
})(globalThis.RC || (globalThis.RC = {}));

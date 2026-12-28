/* In the Studio — section E DSP cores in the console8 effects rack.
   studio/17-effects-bundle.js (generated from the studio-effects repo by
   tools/build-browser-bundle.js) exposes the wrapper-independent cores as
   globalThis.StudioEffects. This adapter runs them through the console8 rack
   plugin point (S.console8.registerRackEffect) inside a ScriptProcessorNode,
   so the same cores work over http and file:// with no worklet/fetch needs.
   ScriptProcessor is deprecated but universally supported here; latency is one
   buffer (4096 frames, ~93 ms at 44.1 kHz) — acceptable for a teaching console,
   and documented honestly in the rack UI. — Vibe Computer Code */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const SE = globalThis.StudioEffects;
  if (!SE || !S.console8 || !S.console8.registerRackEffect) return;

  const BUFFER = 4096;
  const PROBE_SR = 44100; // parameter ranges are sample-rate independent

  SE.ids.forEach((id) => {
    const def = SE.getEffect(id);
    const probe = def.create(PROBE_SR);
    const params = probe.parameters || [];
    const defaults = { on: false };
    const controls = params.map((p) => {
      defaults[p.name] = p.default;
      const span = p.max - p.min;
      return {
        key: p.name,
        label: p.name,
        min: p.min,
        max: p.max,
        step: span <= 2 ? span / 100 : span <= 20 ? span / 200 : 1,
        fmt: (v) => (span <= 2 ? Number(v).toFixed(2) : String(Math.round(v * 100) / 100)),
      };
    });

    S.console8.registerRackEffect('e-' + id, (ctx) => {
      const fx = def.create(ctx.sampleRate);
      const node = ctx.createScriptProcessor(BUFFER, 2, 2);
      node.onaudioprocess = (e) => {
        const inL = e.inputBuffer.getChannelData(0);
        const inR = e.inputBuffer.numberOfChannels > 1 ? e.inputBuffer.getChannelData(1) : inL;
        const outL = e.outputBuffer.getChannelData(0);
        const outR = e.outputBuffer.getChannelData(1);
        outL.set(inL);
        outR.set(inR);
        fx.process(outL, outR); // in-place, wrapper-independent core
      };
      return {
        input: node,
        out: node,
        dispose() { node.onaudioprocess = null; },
        set(paramsIn) {
          params.forEach((p) => {
            if (Number.isFinite(paramsIn[p.name])) fx.setParameter(p.name, paramsIn[p.name]);
          });
        },
      };
    }, {
      label: 'E: ' + def.displayName,
      defaults,
      controls,
    });
  });
})(globalThis.RC || (globalThis.RC = {}));

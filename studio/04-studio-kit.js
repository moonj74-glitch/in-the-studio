/* In the Studio — shared kit: patch bay and signal-chain strip.
   Jacks carry a shape AND a word AND a colour, so no route depends on colour alone.
   Patching works by clicking (or Enter on) an output then an input, or with the
   drop-down "Connect" row — no dragging needed. */
(function (RC) {
  'use strict';
  const S = RC.studio;
  const { h, clear } = S;
  const kit = S.kit = {};

  kit.TYPES = {
    mic: { shape: '●', word: 'MIC · round XLR', color: '#F2A20C' },
    line: { shape: '■', word: 'LINE · square ¼″', color: '#2A4FD6' },
    cue: { shape: '▲', word: 'CUE · triangle', color: '#D42A7C' },
    inst: { shape: '◆', word: 'INSTRUMENT · diamond', color: '#0C8F71' },
  };
  const CABLE_COLORS = ['#F2A20C', '#D42A7C', '#2A4FD6', '#0C8F71', '#6A44CF', '#B5651D'];

  // o: { outs:[{id,label,type}], ins:[{id,label,type}], conns:{outId:inId}, onChange(conns, evt), explain(out,in) }
  kit.patchBay = (o) => {
    const conns = Object.assign({}, o.conns || {});
    let selected = null;
    const status = h('p.its-patch-status', { 'aria-live': 'polite' }, 'Pick an output jack, then the input it should plug into.');
    const svgNS = 'http://www.w3.org/2000/svg';
    const overlay = document.createElementNS(svgNS, 'svg');
    overlay.setAttribute('class', 'its-patch-cables');
    overlay.setAttribute('aria-hidden', 'true');
    const jackEls = {};
    const jack = (j, dir) => {
      const t = kit.TYPES[j.type];
      const b = h('button.its-jack', { type: 'button', dataset: { jack: j.id, dir, type: j.type }, 'aria-pressed': 'false', style: { '--jc': t.color } },
        h('span.its-jack-shape', { 'aria-hidden': 'true' }, t.shape),
        h('span.its-jack-text', h('b', j.label), h('small', t.word)),
        h('span.its-jack-conn'),
        o.level ? h('span.its-jack-led', { 'aria-hidden': 'true' }) : null);
      b.addEventListener('click', (e) => {
        if (suppressClick) { suppressClick = false; e.preventDefault(); return; }
        if (dir === 'out') pickOut(j.id); else pickIn(j.id);
      });
      if (dir === 'out') b.addEventListener('pointerdown', (e) => startDrag(e, j.id, b));
      if (o.onInspect) b.addEventListener('focus', () => o.onInspect(j.id, dir));
      jackEls[j.id] = b;
      return b;
    };
    // Dragging a cable: press on an output, drag, release over an input. A short press is a tap.
    let suppressClick = false;
    let drag = null;
    function startDrag(e, id, b) {
      if (drag) return;
      if (e.button !== undefined && e.button !== 0) return;
      drag = { id, x0: e.clientX, y0: e.clientY, moving: false, pid: e.pointerId };
      try { b.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
      const move = (ev) => {
        if (!drag || ev.pointerId !== drag.pid) return;
        if (!drag.moving && Math.hypot(ev.clientX - drag.x0, ev.clientY - drag.y0) < 8) return;
        if (!drag.moving) { drag.moving = true; selected = id; refresh(); status.textContent = 'Carrying the ' + byId(id).label + ' cable — drop it on a matching ' + kit.TYPES[byId(id).type].shape + ' input.'; }
        ev.preventDefault();
        drawDrag(ev.clientX, ev.clientY);
        const over = document.elementFromPoint(ev.clientX, ev.clientY);
        Object.values(jackEls).forEach((x) => x.classList.remove('over'));
        const t = over && over.closest && over.closest('.its-jack[data-dir="in"]');
        if (t) t.classList.add('over');
      };
      const up = (ev) => {
        if (!drag || ev.pointerId !== drag.pid) return;
        b.removeEventListener('lostpointercapture', up);
        b.removeEventListener('pointermove', move); b.removeEventListener('pointerup', up); b.removeEventListener('pointercancel', up);
        const d = drag; drag = null;
        Object.values(jackEls).forEach((x) => x.classList.remove('over'));
        if (ev.type !== 'pointerup') {
          selected = null; refresh(); status.textContent = 'Drag cancelled.'; return;
        }
        if (!d || !d.moving) return;
        suppressClick = true;
        setTimeout(() => { suppressClick = false; }, 400);
        const over = document.elementFromPoint(ev.clientX, ev.clientY);
        const t = over && over.closest && over.closest('.its-jack[data-dir="in"]');
        if (t) pickIn(t.dataset.jack);
        else if (conns[id]) unplug(id);
        else { selected = null; refresh(); status.textContent = 'Dropped. Pick up a cable and let go over a matching input.'; }
      };
      b.addEventListener('pointermove', move); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('lostpointercapture', up);
    }
    function drawDrag(cx, cy) {
      requestAnimationFrame(() => {
        drawCables();
        if (!drag || !drag.moving) return;
        const box = overlay.parentNode.getBoundingClientRect();
        const a = jackEls[drag.id].getBoundingClientRect();
        const x1 = a.right - box.left, y1 = a.top + a.height / 2 - box.top, x2 = cx - box.left, y2 = cy - box.top;
        const p = document.createElementNS(svgNS, 'path');
        p.setAttribute('d', `M${x1} ${y1} C ${x1 + 40} ${y1 + 50}, ${x2 - 40} ${y2 + 50}, ${x2} ${y2}`);
        p.setAttribute('stroke', kit.TYPES[byId(drag.id).type].color);
        p.setAttribute('class', 'its-cable-live dragging');
        const plug = document.createElementNS(svgNS, 'circle');
        plug.setAttribute('cx', x2); plug.setAttribute('cy', y2); plug.setAttribute('r', 9); plug.setAttribute('fill', kit.TYPES[byId(drag.id).type].color);
        overlay.appendChild(p); overlay.appendChild(plug);
      });
    }
    // Signal lights: an output's light follows its level; an input's light follows the output plugged into it.
    if (o.level) {
      const held = {};
      S.ui.live(() => {
        const now = performance.now();
        Object.entries(jackEls).forEach(([id, b]) => {
          const dir = b.dataset.dir;
          const src = dir === 'out' ? id : Object.keys(conns).find((k) => conns[k] === id);
          const db = src ? o.level(src) : -90;
          if (db > -50) held[id] = now + 400;
          b.classList.toggle('lit', now < (held[id] || 0));
        });
      });
    }
    const outCol = h('div.its-jacks.outs', h('h4', 'Outputs (sound comes out)'), o.outs.map((j) => jack(j, 'out')));
    const inCol = h('div.its-jacks.ins', h('h4', 'Inputs (sound goes in)'), o.ins.map((j) => jack(j, 'in')));
    const grid = h('div.its-patch-grid', outCol, inCol);
    const unplugBtn = h('button.btn.small', { type: 'button', id: 'its-unplug', hidden: true, onclick: () => { if (selected && conns[selected]) unplug(selected); } }, 'Unplug');
    const selOut = h('select', { 'aria-label': 'Output to connect' }, o.outs.map((j) => h('option', { value: j.id }, kit.TYPES[j.type].shape + ' ' + j.label)));
    const selIn = h('select', { 'aria-label': 'Input to connect to' }, o.ins.map((j) => h('option', { value: j.id }, kit.TYPES[j.type].shape + ' ' + j.label)));
    // Connect always connects the two listed jacks, even if that output was already picked by a tap
    // (picking it again would otherwise put it down, and the input would then be unplugged instead).
    const listRow = h('div.its-patch-list', h('span.small', 'Or connect from a list:'), selOut, h('span', '→'), selIn,
      h('button.btn.small', { type: 'button', 'data-connect': '1', onclick: () => { selected = null; pickOut(selOut.value); pickIn(selIn.value); } }, 'Connect'));
    const wrap = h('div.its-patch', h('div.its-patch-area', overlay, grid), h('div.row', unplugBtn), status, listRow);

    const byId = (id) => o.outs.find((j) => j.id === id) || o.ins.find((j) => j.id === id);
    function pickOut(id) {
      if (o.onInspect) o.onInspect(id, 'out', 'pick');
      selected = selected === id ? null : id;
      refresh();
      if (selected) status.textContent = conns[selected] ? byId(selected).label + ' is plugged into ' + byId(conns[selected]).label + '. Pick a new input, or Unplug.' : byId(selected).label + ' selected. Now pick an input.';
    }
    function pickIn(id) {
      const inJ = byId(id);
      if (o.onInspect) o.onInspect(id, 'in', 'pick');
      if (!selected) {
        const from = Object.keys(conns).find((k) => conns[k] === id);
        if (from) { unplug(from); return; }
        status.textContent = 'Pick an output first, then ' + inJ.label + '.';
        return;
      }
      const outJ = byId(selected);
      if (outJ.type !== inJ.type) {
        status.textContent = ((o.explain && o.explain(outJ, inJ)) || ('That won\'t fit: ' + outJ.label + ' is a ' + kit.TYPES[outJ.type].word + ' plug, and ' + inJ.label + ' takes a ' + kit.TYPES[inJ.type].word + ' plug.')) + ' You\'re still holding ' + outJ.label + ' — pick a ' + kit.TYPES[outJ.type].shape + ' input.';
        status.classList.add('warn');
        S.audio.sfx('reject');
        if (o.onChange) o.onChange(Object.assign({}, conns), { kind: 'mismatch', out: outJ.id, in: inJ.id });
        return;
      }
      status.classList.remove('warn');
      const taken = Object.keys(conns).find((k) => conns[k] === id);
      if (taken && taken !== selected) delete conns[taken];
      conns[selected] = id;
      const from = selected;
      selected = null;
      status.textContent = 'Patched: ' + outJ.label + ' → ' + inJ.label + '.';
      refresh();
      S.audio.sfx('plug');
      if (o.onChange) o.onChange(Object.assign({}, conns), { kind: 'connect', out: from, in: id });
    }
    function unplug(outId) {
      const was = conns[outId];
      delete conns[outId];
      selected = null;
      status.textContent = 'Unplugged ' + byId(outId).label + ' from ' + byId(was).label + '.';
      refresh();
      S.audio.sfx('unplug');
      if (o.onChange) o.onChange(Object.assign({}, conns), { kind: 'unplug', out: outId, in: was });
    }
    function refresh() {
      Object.values(jackEls).forEach((b) => { b.setAttribute('aria-pressed', 'false'); b.classList.remove('sel', 'plugged'); b.querySelector('.its-jack-conn').textContent = ''; });
      Object.entries(conns).forEach(([out, inn], i) => {
        const col = CABLE_COLORS[i % CABLE_COLORS.length];
        [out, inn].forEach((id) => { jackEls[id].classList.add('plugged'); jackEls[id].style.setProperty('--cable', col); });
        jackEls[out].querySelector('.its-jack-conn').textContent = '→ ' + byId(inn).label;
        jackEls[inn].querySelector('.its-jack-conn').textContent = '← ' + byId(out).label;
      });
      if (selected) { jackEls[selected].setAttribute('aria-pressed', 'true'); jackEls[selected].classList.add('sel'); }
      unplugBtn.hidden = !(selected && conns[selected]);
      if (selected && conns[selected]) unplugBtn.textContent = 'Unplug ' + byId(selected).label;
      requestAnimationFrame(drawCables);
    }
    function drawCables() {
      while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
      const box = overlay.parentNode && overlay.parentNode.getBoundingClientRect();
      if (!box || !box.width) return;
      overlay.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
      Object.entries(conns).forEach(([out, inn], i) => {
        const a = jackEls[out].getBoundingClientRect();
        const b = jackEls[inn].getBoundingClientRect();
        let d;
        if (b.left > a.right - 4) {
          // Side by side: an S-curve through the gap between the columns.
          const x1 = a.right - box.left; const y1 = a.top + a.height / 2 - box.top;
          const x2 = b.left - box.left; const y2 = b.top + b.height / 2 - box.top;
          const mid = (x2 - x1) / 2;
          d = `M${x1} ${y1} C ${x1 + mid} ${y1}, ${x2 - mid} ${y2}, ${x2} ${y2}`;
        } else {
          // Stacked (phones): loop out along the left margin.
          const x = a.left - box.left; const y1 = a.top + a.height / 2 - box.top; const y2 = b.top + b.height / 2 - box.top;
          const reach = 10 + (i % 3) * 3;
          d = `M${x} ${y1} C ${x - reach} ${y1}, ${x - reach} ${y2}, ${x} ${y2}`;
        }
        const p = document.createElementNS(svgNS, 'path');
        p.setAttribute('d', d);
        p.setAttribute('stroke', CABLE_COLORS[i % CABLE_COLORS.length]);
        p.setAttribute('class', 'its-cable-live');
        overlay.appendChild(p);
      });
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => drawCables()) : null;
    if (ro) { ro.observe(grid); S.ui.onLeave(() => ro.disconnect()); }
    refresh();
    return {
      el: wrap,
      conns: () => Object.assign({}, conns),
      connect(out, inn) { selected = out; pickIn(inn); },
      unplug(out) { if (conns[out]) unplug(out); },
      say(msg) { status.textContent = msg; },
    };
  };

  // A horizontal signal-flow strip: stages with a live meter light and buttons.
  // stages: [{id, label, sub, read: () => dB, actions:[el]}]
  kit.chain = (stages) => {
    const el = h('ol.its-chain');
    stages.forEach((st, i) => {
      const light = h('span.its-light');
      const val = h('span.its-chain-val', '');
      const li = h('li.its-stage-node', { dataset: { stage: st.id } },
        h('div.its-node-top', light, h('b', st.label)),
        st.sub ? h('small', st.sub) : null, val,
        h('div.its-node-actions', st.actions || []));
      el.appendChild(li);
      if (i < stages.length - 1) el.appendChild(h('li.its-arrow', { 'aria-hidden': 'true' }, '→'));
      let heldUntil = 0; let shown = -90;
      S.ui.live(() => {
        const raw = st.read ? st.read() : -90;
        const now = performance.now();
        // Hold the light for 450 ms so sparse sounds (drum hits) don't flicker it off between notes.
        if (raw > -50) heldUntil = now + 450;
        shown = raw > shown ? raw : Math.max(raw, shown - 1.2);
        const db = shown;
        const on = now < heldUntil;
        light.classList.toggle('on', on);
        li.classList.toggle('flowing', on);
        val.textContent = on ? 'signal ' + Math.round(db) + ' dB' : 'no signal';
      });
    });
    return el;
  };
})(globalThis.RC || (globalThis.RC = {}));

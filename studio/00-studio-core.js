/* In the Studio — core namespace, DOM helpers and small utilities.
   Written in the same plain-script / IIFE style as Riff City, under RC.studio,
   so the venue can be dropped into the city once its 1.4.1 source is available.
   Nothing here touches city data directly: everything city-side goes through
   the host adapter passed to RC.studio.mount(). */
(function (RC) {
  'use strict';
  const S = RC.studio = RC.studio || {};

  S.VERSION = '0.10.0-draft-r5b'; // sw.js names its cache after this; tests/identity.js holds them together
  S.BUILD = '0.10.0-draft-standalone';
  S.SAVE_V = 1; // version of the venue's own save slice (venues.studio)

  const util = {
    clamp: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
    clone: (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v))),
    same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
    dbToLin: (db) => Math.pow(10, db / 20),
    linToDb: (g) => (g <= 1e-9 ? -180 : 20 * Math.log10(g)),
    mtof: (m) => 440 * Math.pow(2, (m - 69) / 12),
    rng(seed) {
      let s = (seed >>> 0) || 1;
      return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
    },
    // FNV-1a over a string; used for fingerprints of songs and rendered takes.
    hashStr(str) {
      let h = 0x811c9dc5;
      for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
      return (h >>> 0).toString(16).padStart(8, '0');
    },
    hashFloats(arr, step) {
      let h = 0x811c9dc5;
      const st = step || 1;
      for (let i = 0; i < arr.length; i += st) {
        const q = Math.round(arr[i] * 32767) & 0xffff;
        h ^= q & 0xff; h = Math.imul(h, 0x01000193);
        h ^= q >>> 8; h = Math.imul(h, 0x01000193);
      }
      return (h >>> 0).toString(16).padStart(8, '0');
    },
    fmtDb: (db) => (db <= -90 ? '−∞ dB' : (db > 0 ? '+' : db < 0 ? '−' : '') + Math.abs(db).toFixed(1) + ' dB'),
    fmtMs: (s) => Math.round(s * 1000) + ' ms',
    uid: (p) => (p || 'id') + '-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36),
  };
  S.util = util;

  // ---------- DOM ----------
  // h('button.btn.primary', {onclick}, 'text', child, [children]) — same shape as Riff City's helper.
  const h = function h(sel, attrs, ...kids) {
    const m = /^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(sel || 'div');
    const el = document.createElement((m && m[1]) || 'div');
    if (m && m[2]) m[2].replace(/([.#])([\w-]+)/g, (_, t, n) => { if (t === '.') el.classList.add(n); else el.id = n; });
    if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'class') String(v).split(/\s+/).filter(Boolean).forEach((c) => el.classList.add(c));
        else if (k === 'html') el.innerHTML = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style' && typeof v === 'object') {
          for (const [p, val] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; }
        } else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k in el && typeof v !== 'string' && k !== 'list') el[k] = v;
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    const add = (k) => {
      if (k === null || k === undefined || k === false) return;
      if (Array.isArray(k)) k.forEach(add);
      else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
    };
    kids.forEach(add);
    return el;
  };
  S.h = h;
  S.clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
  S.svg = (markup) => { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstElementChild; };
  S.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  S.rich = (text) => {
    const span = h('span');
    String(text).split(/(\*\*[^*]+\*\*)/).forEach((part) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) span.appendChild(h('strong', part.slice(2, -2)));
      else if (part) span.appendChild(document.createTextNode(part));
    });
    return span;
  };

  const handlers = new Map();
  S.bus = {
    on(evt, fn) { if (!handlers.has(evt)) handlers.set(evt, new Set()); handlers.get(evt).add(fn); return () => handlers.get(evt).delete(fn); },
    emit(evt, data) { const set = handlers.get(evt); if (set) for (const fn of Array.from(set)) { try { fn(data); } catch (e) { console.error('[studio] ' + evt, e); } } },
  };
})(globalThis.RC || (globalThis.RC = {}));

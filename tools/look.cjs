// What she sees: the second half of the side-by-side check (tools/side-by-side.cjs, CLAUDE.md rule 3).
// The first half compares what's behind a screen (its words and markup). That isn't enough: Add's
// "What kind of thing?" tiles had the same markup on both and were two across in the prototype and
// one long column on her phone, because a style lived only in the prototype. So every step is also
// looked at, the way she sees it:
//   - a pixel comparison of the two screenshots (full page or the part the step is about), with a
//     small tolerance only for font antialiasing, and an image of the two side by side with the
//     differences in red;
//   - a layout and style comparison of every visible element, matched in order: its box, display,
//     grid and flex columns, font, colors, border, corners, padding, visibility, opacity, its words
//     and which icon it shows, reported in words ("Save button: background #1f6f6b / #2a2a2a");
//   - in light and dark (her Samsung is in dark mode), at 360 px (her phone), 412 px and 300 px, and
//     printed too for the pages she prints.
// Both pages have the same day and clock, the same fonts (the prototype's Google font is served
// from the app's own copy), no animations, and time stands still while they're looked at, so a
// message or the Undo bar can't run out halfway.
const fs = require('node:fs');
const path = require('node:path');

const THEMES = (process.env.THEMES || 'light,dark').split(',').map((x) => x.trim()).filter(Boolean);
const WIDTHS = (process.env.WIDTHS || '360,412,300').split(',').map(Number).filter(Boolean);
const HEIGHT = 860;
const STRAY = 10;
const LOOKS = THEMES.flatMap((theme) => WIDTHS.map((width) => ({ theme, width })));
const lookName = (l) => `${l.theme} ${l.width}${l.print ? ' printed' : ''}`;
const slug = (s) => s.normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 70).toLowerCase();

// The same fonts on both: the prototype asks Google for Atkinson Hyperlegible; it gets the app's copy.
const FONTS = path.join(__dirname, '../public/vendor/fonts');
async function sameFonts(page) {
  await page.route(/fonts\.googleapis\.com/, (r) => r.fulfill({ contentType: 'text/css', body: [400, 700].map((w) => `@font-face { font-family: 'Atkinson Hyperlegible'; font-style: normal; font-weight: ${w}; font-display: swap; src: url(https://fonts.gstatic.com/local/${w}.woff2) format('woff2'); }`).join('\n') }));
  await page.route(/fonts\.gstatic\.com/, (r) => { const w = /700/.test(r.request().url()) ? 700 : 400; r.fulfill({ contentType: 'font/woff2', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(path.join(FONTS, `atkinson-hyperlegible-latin-${w}-normal.woff2`)) }); });
}
// No animations or blinking cursor on either; the prototype's own yellow "Prototype with sample
// data" line (its frame, never in the app) is left out.
async function stillPage(page, who) {
  const css = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}' + (who === 'proto' ? '.demo{display:none!important}' : '');
  await page.addInitScript((css) => { const add = () => { if (document.getElementById('sbs-still')) return; const s = document.createElement('style'); s.id = 'sbs-still'; s.textContent = css; (document.head || document.documentElement).append(s); }; if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add(); }, css);
}
async function prepare(page, who) { if (who === 'proto') await sameFonts(page); await stillPage(page, who); }

// ---- in the page: the elements she sees, in order ----
// scope: nothing (the whole page), a CSS selector, or { js: '(arg) => element', arg }.
function measure({ spec, masks, icons }) {
  const root = (() => { if (!spec) return document.documentElement; if (typeof spec === 'string') return document.querySelector(spec); return new Function('arg', `return (${spec.js})(arg)`)(spec.arg); })();
  if (!root) return null;
  const base = root === document.documentElement ? { left: 0, top: 0 } : root.getBoundingClientRect();
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'TITLE', 'HEAD', 'NOSCRIPT', 'TEMPLATE', 'OPTION', 'OPTGROUP', 'BR', 'WBR']);
  const norm = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const hex = (c) => { const m = /rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/.exec(c); if (!m) return c; const h = [m[1], m[2], m[3]].map((n) => Math.round(+n).toString(16).padStart(2, '0')).join(''); return m[4] !== undefined && +m[4] < 1 ? (+m[4] === 0 ? 'none' : `#${h} at ${Math.round(+m[4] * 100)}%`) : `#${h}`; };
  const side = (cs, s) => { const w = cs[`border${s}Width`]; return w === '0px' || cs[`border${s}Style`] === 'none' ? 'none' : `${w} ${cs[`border${s}Style`]} ${hex(cs[`border${s}Color`])}`; };
  const out = [];
  const iconOf = (svg) => { const k = svg.innerHTML.replace(/\s+/g, ' ').trim(); return icons[k] || 'an icon'; };
  const masked = (el) => masks.some((m) => el.matches(m));
  const isProtoFrame = (el) => el.classList?.contains('demo') || (el.classList?.contains('toast') && /^(In the app|Prototype)/.test(el.textContent || ''));
  const visit = (el, parent) => {
    if (SKIP.has(el.tagName) || isProtoFrame(el) || el.id === 'sbs-still') return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none') return;
    const r = el.getBoundingClientRect();
    const box = r.width > 0 || r.height > 0;
    const inSvg = el instanceof SVGElement && el.tagName.toLowerCase() !== 'svg';
    let me = parent;
    if (box && cs.display !== 'contents') {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ');
      const tag = el.tagName.toLowerCase();
      const value = /^(INPUT|TEXTAREA)$/.test(el.tagName) ? (el.type === 'checkbox' || el.type === 'radio' ? (el.checked ? 'ticked' : 'not ticked') : el.value || el.placeholder || '') : el.tagName === 'SELECT' ? el.selectedOptions[0]?.textContent || '' : '';
      const item = {
        i: out.length, parent, tag, cls: (el.getAttribute('class') || '').trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.'),
        label: el === document.documentElement ? 'the whole page' : el === document.body ? 'the page body' : norm(el.getAttribute('aria-label') || (el.textContent || '').slice(0, 200) || el.getAttribute('placeholder') || '').slice(0, 40),
        text: masked(el) ? '[masked]' : norm(own + (value ? ' ' + value : '')),
        icon: tag === 'svg' && el.classList.contains('ic') ? iconOf(el) : '',
        x: Math.round(r.left - base.left), y: Math.round(r.top - base.top), w: Math.round(r.width), h: Math.round(r.height),
        s: inSvg ? { fill: hex(cs.fill), stroke: hex(cs.stroke), opacity: cs.opacity, visibility: cs.visibility } : {
          display: cs.display, 'grid columns': cs.display.includes('grid') ? cs.gridTemplateColumns : '', 'flex direction': cs.display.includes('flex') ? `${cs.flexDirection} ${cs.flexWrap}` : '',
          'font-size': cs.fontSize, 'font-weight': cs.fontWeight, 'line-height': cs.lineHeight, 'font-family': cs.fontFamily.split(',')[0], 'text-align': cs.textAlign,
          color: hex(cs.color), background: hex(cs.backgroundColor) + (cs.backgroundImage !== 'none' ? ' ' + cs.backgroundImage.slice(0, 80) : ''),
          border: ['Top', 'Right', 'Bottom', 'Left'].map((s) => side(cs, s)).join(' / ').replace(/^(.+) \/ \1 \/ \1 \/ \1$/, '$1'),
          'border-radius': cs.borderRadius, padding: cs.padding, 'box-shadow': cs.boxShadow, outline: cs.outlineStyle === 'none' ? 'none' : `${cs.outlineWidth} ${cs.outlineStyle} ${hex(cs.outlineColor)}`,
          visibility: cs.visibility, opacity: cs.opacity,
        },
      };
      out.push(item); me = item.i;
      if (masked(el) || item.icon) return; // a masked part (a photo, a QR code) or an icon: its box, not what's inside
    }
    for (const c of el.children) visit(c, me);
  };
  visit(root, -1);
  return { items: out, wide: document.documentElement.scrollWidth > innerWidth ? document.documentElement.scrollWidth : 0 };
}

// ---- in the diff page: pixels ----
async function pixels({ a, q, image, skip, radius = 0, rim = false }) {
  const load = async (b64) => createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
  const A = await load(a), Q = await load(q);
  const W = Math.max(A.width, Q.width), H = Math.max(A.height, Q.height);
  const data = (img) => { const c = new OffscreenCanvas(W, H), x = c.getContext('2d'); x.fillStyle = '#ff00ff'; x.fillRect(0, 0, W, H); x.drawImage(img, 0, 0); return x.getImageData(0, 0, W, H).data; };
  const da = data(A), dq = data(Q);
  const T = 24; // per color channel, out of 255
  const near = (d1, i, d2, j) => Math.abs(d1[i] - d2[j]) <= T && Math.abs(d1[i + 1] - d2[j + 1]) <= T && Math.abs(d1[i + 2] - d2[j + 2]) <= T;
  const mark = new Uint8Array(W * H); let real = 0, soft = 0, top = H, bottom = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, i = p * 4;
    if (near(da, i, dq, i)) continue;
    if (rim && (x === 0 || y === 0 || x >= W - 1 || y >= H - 1)) continue;
    if (radius > 1) { // a corner pixel outside the rounding (with a pixel to spare for its antialiased edge)
      const cx = x < radius ? radius : x >= W - radius ? W - radius : null, cy = y < radius ? radius : y >= H - radius ? H - radius : null;
      if (cx !== null && cy !== null && Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > radius - 1.5) continue;
    }
    // Font antialiasing: the same color is within one pixel on the other side, both ways.
    let fa = false, fq = false;
    for (let dy = -1; dy <= 1 && !(fa && fq); dy++) for (let dx = -1; dx <= 1; dx++) {
      const yy = y + dy, xx = x + dx; if (yy < 0 || xx < 0 || yy >= H || xx >= W) continue;
      const j = (yy * W + xx) * 4; if (!fa && near(da, i, dq, j)) fa = true; if (!fq && near(dq, i, da, j)) fq = true;
    }
    if (fa && fq) { mark[p] = 1; soft++; } else { mark[p] = 2; real++; if (y < top) top = y; bottom = y; }
  }
  let png = '';
  if (image || (real && !skip)) {
    const GAP = 12, HEAD = 34, c = new OffscreenCanvas(W * 3 + GAP * 2, H + HEAD), x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = '#1f2a2e'; x.font = 'bold 15px "Atkinson Hyperlegible", sans-serif';
    x.fillText('Her phone (the app)', 4, 22); x.fillText('The prototype', W + GAP + 4, 22); x.fillText(real ? `Differences: ${real} px` : 'Differences: none', 2 * (W + GAP) + 4, 22);
    x.drawImage(A, 0, HEAD); x.drawImage(Q, W + GAP, HEAD);
    const d = x.createImageData(W, H);
    for (let p = 0; p < W * H; p++) {
      const i = p * 4, g = 255 - (255 - (da[i] * 0.3 + da[i + 1] * 0.59 + da[i + 2] * 0.11)) * 0.25;
      if (mark[p] === 2) { d.data[i] = 230; d.data[i + 1] = 0; d.data[i + 2] = 0; } else if (mark[p] === 1) { d.data[i] = 245; d.data[i + 1] = 190; d.data[i + 2] = 0; } else { d.data[i] = d.data[i + 1] = d.data[i + 2] = g; }
      d.data[i + 3] = 255;
    }
    x.putImageData(d, 2 * (W + GAP), HEAD);
    const blob = await c.convertToBlob({ type: 'image/png' });
    const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let k = 0; k < buf.length; k += 0x8000) s += String.fromCharCode(...buf.subarray(k, k + 0x8000));
    png = btoa(s);
  }
  return { real, soft, top, bottom, sizeA: [A.width, A.height], sizeQ: [Q.width, Q.height], png };
}

// ---- comparing the two lists of elements ----
const nameOf = (it) => it.icon ? `${it.icon} (${it.tag}${it.cls ? '.' + it.cls : ''})` : `${it.label ? `"${it.label}"` : 'unnamed'} ${it.tag}${it.cls ? '.' + it.cls : ''}`;
const sig = (it) => `${it.tag}|${it.text}|${it.icon}`;
function align(A, Q) {
  // Matched in order: the longest run of the same elements (by kind, words and icon) on both sides.
  let s = 0; while (s < A.length && s < Q.length && sig(A[s]) === sig(Q[s])) s++;
  let e = 0; while (e < A.length - s && e < Q.length - s && sig(A[A.length - 1 - e]) === sig(Q[Q.length - 1 - e])) e++;
  const a = A.slice(s, A.length - e), q = Q.slice(s, Q.length - e);
  const pairs = []; for (let k = 0; k < s; k++) pairs.push([A[k], Q[k]]);
  const onlyA = [], onlyQ = [];
  if (a.length * q.length > 9e6) { a.forEach((x) => onlyA.push(x)); q.forEach((x) => onlyQ.push(x)); } else {
    const n = a.length, m = q.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = sig(a[i]) === sig(q[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) { if (sig(a[i]) === sig(q[j])) { pairs.push([a[i], q[j]]); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) onlyA.push(a[i++]); else onlyQ.push(q[j++]); }
    while (i < n) onlyA.push(a[i++]); while (j < m) onlyQ.push(q[j++]);
  }
  for (let k = e; k > 0; k--) pairs.push([A[A.length - k], Q[Q.length - k]]);
  return { pairs, onlyA, onlyQ };
}
function compareLayout(ma, mq) {
  const out = [];
  const { pairs, onlyA, onlyQ } = align(ma.items, mq.items);
  for (const it of onlyA.slice(0, 6)) out.push(`only on her phone: ${nameOf(it)}`);
  if (onlyA.length > 6) out.push(`… and ${onlyA.length - 6} more only on her phone`);
  for (const it of onlyQ.slice(0, 6)) out.push(`only in the prototype: ${nameOf(it)}`);
  if (onlyQ.length > 6) out.push(`… and ${onlyQ.length - 6} more only in the prototype`);
  // A box that moved because something above it grew is told once, where it starts: each element's
  // place is measured from its parent, and a move the same as its sibling's before it isn't repeated.
  const byI = (list) => new Map(list.map((x) => [x.i, x]));
  const ia = byI(ma.items), iq = byI(mq.items);
  const last = new Map();
  for (const [a, q] of pairs) {
    const pa = ia.get(a.parent), pq = iq.get(q.parent);
    const rx = (it, p) => it.x - (p ? p.x : 0), ry = (it, p) => it.y - (p ? p.y : 0);
    const dx = rx(a, pa) - rx(q, pq), dy = ry(a, pa) - ry(q, pq);
    const prev = last.get(a.parent) || { dx: 0, dy: 0 }; last.set(a.parent, { dx, dy });
    const d = [];
    if (dx !== prev.dx) d.push(`x ${a.x} / ${q.x}`);
    if (dy !== prev.dy) d.push(`y ${a.y} / ${q.y}`);
    if (a.w !== q.w) d.push(`width ${a.w} / ${q.w}`);
    if (a.h !== q.h) d.push(`height ${a.h} / ${q.h}`);
    for (const k of Object.keys(a.s)) if (a.s[k] !== q.s[k]) d.push(`${k} ${a.s[k] || '(none)'} / ${q.s[k] || '(none)'}`);
    if (d.length) out.push(`${nameOf(a)}: ${d.join(', ')}`);
  }
  return out;
}

// ---- the looker ----
function makeLooker(browser, { shots, save }) {
  let dp, icons;
  const dir = path.join(shots, 'look'); fs.mkdirSync(dir, { recursive: true });
  const saveLook = (save || '').trim().toLowerCase(); // e.g. "dark 360": every step's side by side at that look
  async function init() {
    if (dp) return;
    dp = await browser.newPage(); await sameFonts(dp);
    await dp.setContent('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700"><p style="font-family:\'Atkinson Hyperlegible\'">x <b>x</b></p>');
    await dp.evaluate(() => document.fonts.ready);
    // Which icon is which: the app's own list, read the way the page reads it back.
    const src = fs.readFileSync(path.join(__dirname, '../public/js/icons.js'), 'utf8');
    const P = Object.fromEntries([...src.matchAll(/^\s+(\w+):\s*'((?:[^'\\]|\\.)*)'/gm)].map((m) => [m[1], m[2]]));
    icons = await dp.evaluate((P) => { const out = {}; for (const [k, v] of Object.entries(P)) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.innerHTML = v; out[s.innerHTML.replace(/\s+/g, ' ').trim()] = `the ${k} icon`; } return out; }, P);
  }
  async function hold(p) { await p.clock.pauseAt(await p.evaluate(() => Date.now())).catch(() => {}); }
  async function letGo(p) { await p.clock.resume().catch(() => {}); }
  async function settle(p) {
    await p.evaluate(async () => {
      await document.fonts.ready; await Promise.all([...document.fonts].map((f) => f.status === 'loaded' ? 0 : f.load().catch(() => 0)));
      for (const t of document.querySelectorAll('.toast')) if (/^(In the app|Prototype)/.test(t.textContent)) t.style.display = 'none';
      window.scrollTo(0, 0);
      document.documentElement.getBoundingClientRect(); // lay it out now (time stands still, so no frames are waited for)
    });
    await p.waitForTimeout(30);
  }
  async function shot(p, spec, masks) {
    const clip = spec ? await p.evaluate(({ spec }) => { const el = (() => { if (typeof spec === 'string') return document.querySelector(spec); return new Function('arg', `return (${spec.js})(arg)`)(spec.arg); })(); if (!el) return null; const r = el.getBoundingClientRect();
      // Rounded to whole pixels. The outer rim of one pixel can show half of whatever lies below or
      // behind the part, which is not this step's business: the pixel comparison leaves it out (its
      // border is still compared as a style).
      const x0 = Math.round(Math.max(0, r.left + scrollX)), y0 = Math.round(Math.max(0, r.top + scrollY));
      const x1 = Math.round(r.right + scrollX), y1 = Math.round(r.bottom + scrollY);
      // What floats over the page and isn't part of it (the bottom menu, a toast, the top bar) stays
      // where the screen is, so in a picture of one part it lands somewhere different on each:
      // hidden for the picture. Pictures of the whole page keep them.
      for (const f of document.querySelectorAll('body *')) {
        if (f.contains(el) || el.contains(f)) continue;
        const pos = getComputedStyle(f).position;
        if (pos === 'fixed' || pos === 'sticky') { f.dataset.lookHid = f.style.visibility; f.style.visibility = 'hidden'; }
      }
      return { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0), radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 }; }, { spec }) : undefined;
    if (spec && !clip) return null;
    const { radius = 0, ...box } = clip || {};
    const png = (await p.screenshot({ fullPage: true, clip: clip ? box : undefined, animations: 'disabled', caret: 'hide', mask: masks.map((m) => p.locator(m)), maskColor: '#888888' })).toString('base64');
    if (clip) await p.evaluate(() => { for (const f of document.querySelectorAll('[data-look-hid]')) { f.style.visibility = f.dataset.lookHid; delete f.dataset.lookHid; } });
    return { png, radius };
  }
  // A and Q: her phone (the app) and the prototype, on the same step. Returns one result per look.
  async function look(A, Q, name, opts = {}) {
    await init();
    let pictured = false;
    const spec = opts.scope || null, masks = opts.mask || [];
    const looks = [...LOOKS, ...(opts.print ? LOOKS.map((l) => ({ ...l, print: true })) : [])];
    const scrolls = await Promise.all([A, Q].map((p) => p.evaluate(() => scrollY)));
    await hold(A); await hold(Q);
    const results = [];
    try {
      for (const l of looks) {
        const problems = [];
        for (const p of [A, Q]) { await p.setViewportSize({ width: l.width, height: HEIGHT }); await p.emulateMedia({ colorScheme: l.theme, media: l.print ? 'print' : 'screen' }); }
        await settle(A); await settle(Q);
        const [ma, mq] = await Promise.all([A.evaluate(measure, { spec, masks, icons }), Q.evaluate(measure, { spec, masks, icons })]);
        if (!ma || !mq) { results.push({ look: lookName(l), ok: false, problems: [`${!ma ? 'not on her phone' : 'not in the prototype'}: ${typeof spec === 'string' ? spec : 'the part this step is about'}`] }); continue; }
        if (ma.wide) problems.push(`her phone's page is wider than the phone (${ma.wide} px)`);
        if (mq.wide) problems.push(`the prototype's page is wider than the phone (${mq.wide} px)`);
        problems.push(...compareLayout(ma, mq));
        const [sa, sq] = [await shot(A, spec, masks), await shot(Q, spec, masks)];
        const want = saveLook && saveLook === lookName(l);
        // Outside a rounded part's corners is the page behind it (under the Undo bar, say): not compared.
        const px = await dp.evaluate(pixels, { a: sa.png, q: sq.png, image: want, skip: pictured && !want, radius: Math.min(sa.radius, sq.radius), rim: !!spec });
        if (Math.abs(px.sizeA[0] - px.sizeQ[0]) > 1 || Math.abs(px.sizeA[1] - px.sizeQ[1]) > 1) // a part a fraction of a pixel off rounds one pixel bigger or smaller: its box is compared above problems.push(`picture size ${px.sizeA.join('×')} / ${px.sizeQ.join('×')}`);
        // A few stray pixels (STRAY or fewer) where every box, color, font and word is the same are the
        // edges of letters and icons drawn a fraction of a pixel apart: antialiasing, not a difference.
        if (px.real > (problems.length ? 0 : STRAY)) problems.unshift(`${px.real} pixels differ (from y ${px.top} to ${px.bottom})`);
        let image = '';
        if (px.png) pictured = true;
        if (px.png) { image = path.join(dir, `${slug(name)}--${slug(lookName(l))}.png`); fs.writeFileSync(image, Buffer.from(px.png, 'base64')); }
        results.push({ look: lookName(l), ok: problems.length === 0, problems, image });
      }
    } finally {
      for (const p of [A, Q]) { await p.setViewportSize({ width: 360, height: HEIGHT }); await p.emulateMedia({ colorScheme: 'light', media: 'screen' }); }
      await Promise.all([A, Q].map((p, i) => p.evaluate((y) => { window.scrollTo(0, y); }, scrolls[i])));
      // A message has had its look: it goes now on both, so it can't linger into the next step on one side only.
      await Promise.all([A, Q].map((p) => p.evaluate(() => { for (const t of document.querySelectorAll('.toast')) Element.prototype.remove.call(t); })));
      await letGo(A); await letGo(Q);
    }
    return results;
  }
  return { look };
}

module.exports = { prepare, makeLooker, LOOKS, lookName, slug, compareLayout, align };

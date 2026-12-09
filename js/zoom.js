// The jump between worlds. The tapped word flies at the camera through one of its own letters
// until that letter's colour fills the screen: we're inside the type. The next page opens in the
// same colour and pulls back out of its own title. About half a second out, under a second in.
const KEY = 'aihi-enter';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STRETCH = [[56, 'ultra-condensed'], [69, 'extra-condensed'], [81, 'condensed'], [94, 'semi-condensed'], [106, 'normal'], [119, 'semi-expanded'], [137, 'expanded'], [175, 'extra-expanded']];

// thickest point of one rendered character: draw it on a small canvas, run a distance transform
function deepest(ch, rect, cs) {
  const k = 0.5;
  const w = Math.max(6, Math.ceil(rect.width * k));
  const h = Math.max(6, Math.ceil(rect.height * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  if ('fontStretch' in x) {
    const pct = parseFloat(cs.fontStretch) || 100;
    x.fontStretch = (STRETCH.find(([lim]) => pct <= lim) || STRETCH[STRETCH.length - 1])[1];
  }
  const m = x.measureText(ch);
  const asc = m.fontBoundingBoxAscent ?? m.actualBoundingBoxAscent;
  const desc = m.fontBoundingBoxDescent ?? m.actualBoundingBoxDescent;
  if (!m.width || !(asc + desc)) return null;
  x.setTransform(w / m.width, 0, 0, h / (asc + desc), 0, 0);
  x.fillText(ch, 0, asc);
  const a = x.getImageData(0, 0, w, h).data;
  const D = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) D[i] = a[i * 4 + 3] > 140 ? 1e9 : 0;
  const at = (xx, yy) => (xx < 0 || yy < 0 || xx >= w || yy >= h ? 0 : D[yy * w + xx]);
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const i = yy * w + xx;
    if (D[i]) D[i] = Math.min(D[i], at(xx - 1, yy) + 1, at(xx, yy - 1) + 1, at(xx - 1, yy - 1) + 1.414, at(xx + 1, yy - 1) + 1.414);
  }
  let best = 0;
  let bi = -1;
  for (let yy = h - 1; yy >= 0; yy--) for (let xx = w - 1; xx >= 0; xx--) {
    const i = yy * w + xx;
    if (D[i]) D[i] = Math.min(D[i], at(xx + 1, yy) + 1, at(xx, yy + 1) + 1, at(xx + 1, yy + 1) + 1.414, at(xx - 1, yy + 1) + 1.414);
    if (D[i] > best) { best = D[i]; bi = i; }
  }
  if (bi < 0) return null;
  const sx = rect.width / w;
  const sy = rect.height / h;
  return { x: rect.left + ((bi % w) + 0.5) * sx, y: rect.top + (Math.floor(bi / w) + 0.5) * sy, r: best * Math.min(sx, sy) };
}

// a point deep inside one of el's letters, in client px, with the stroke's half-thickness there
export function glyphPoint(el) {
  const cs = getComputedStyle(el);
  const er = el.getBoundingClientRect();
  const mid = { x: er.left + er.width / 2, y: er.top + er.height / 2 };
  const upper = cs.textTransform === 'uppercase';
  const chars = [];
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    for (let i = 0; i < n.data.length; i++) {
      if (!/[A-Za-z]/.test(n.data[i])) continue;
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      const r = range.getBoundingClientRect();
      if (r.width < 2) continue;
      chars.push({ ch: upper ? n.data[i].toUpperCase() : n.data[i], r, d: Math.hypot(r.left + r.width / 2 - mid.x, r.top + r.height / 2 - mid.y) });
    }
  }
  chars.sort((a, b) => a.d - b.d);
  let best = null;
  for (const c of chars.slice(0, 4)) {
    const p = deepest(c.ch, c.r, cs);
    if (p && (!best || p.r > best.r * 1.15)) best = p;
  }
  return best || { x: mid.x, y: mid.y, r: er.height * 0.06 };
}

// how far to scale so the stroke at p covers the screen once p sits in the centre
function reach(p) {
  const far = Math.hypot(innerWidth / 2, innerHeight / 2);
  return Math.min(360, far / Math.max(2, p.r * 0.8));
}

export function zoomInto(el, { href, accent, duration = 0.55 }) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ accent })); } catch (e) { /* private mode */ }
  if (reduced) { location.assign(href); return null; }
  const er = el.getBoundingClientRect();
  const p = glyphPoint(el);
  const cover = document.createElement('div');
  cover.className = 'zoom-cover';
  cover.style.background = accent;
  document.body.appendChild(cover);
  el.classList.add('is-zooming');
  const tl = gsap.timeline({ onComplete: () => location.assign(href) });
  tl.to(el, {
    x: innerWidth / 2 - p.x, y: innerHeight / 2 - p.y, scale: reach(p),
    transformOrigin: `${p.x - er.left}px ${p.y - er.top}px`, duration, ease: 'power4.in', force3D: true,
  }, 0).to(cover, { opacity: 1, duration: 0.09, ease: 'none' }, duration - 0.09);
  return tl;
}

// undo a zoomInto when the browser brings the old page back from its cache
export function resetZoom(el) {
  document.querySelectorAll('.zoom-cover').forEach((c) => c.remove());
  if (el) { el.classList.remove('is-zooming'); gsap.set(el, { clearProps: 'transform,transformOrigin' }); }
}

// the page we arrive on: was there a jump, and in which colour?
export function takeEntry() {
  try {
    const e = JSON.parse(sessionStorage.getItem(KEY));
    sessionStorage.removeItem(KEY);
    return e;
  } catch (e) { return null; }
}

// start inside a letter of el, then pull back out to where it sits on the page
export function zoomOutOf(el, { duration = 0.95 } = {}) {
  const er = el.getBoundingClientRect();
  const p = glyphPoint(el);
  el.classList.add('is-zooming');
  gsap.set(el, {
    x: innerWidth / 2 - p.x, y: innerHeight / 2 - p.y, scale: reach(p),
    transformOrigin: `${p.x - er.left}px ${p.y - er.top}px`, force3D: true,
  });
  requestAnimationFrame(() => document.documentElement.classList.remove('is-entering'));
  return gsap.to(el, {
    x: 0, y: 0, scale: 1, duration, ease: 'expo.out',
    onComplete: () => { el.classList.remove('is-zooming'); gsap.set(el, { clearProps: 'transform,transformOrigin' }); },
  });
}

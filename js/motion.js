// v3 motion set (Rawan role team, llm-council/data/claude-council/aihi-site-v3-roles/final.md §4).
// Everything here moves by transform and opacity only. Pointer effects run only with a fine pointer,
// no reduced-motion preference and the high quality tier. Typing (text.js) stays the main text effect;
// nothing here types or scrambles letters.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const html = document.documentElement;
const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
export const pointerFx = () => fine && !reduced && html.classList.contains('tier-high');
const lowTier = () => html.classList.contains('tier-low') || !fine;

// M2: secondary copy rises line by line out of its own mask, once (Devanagari only fades: never split it)
export function riseLines(root, selector) {
  root.querySelectorAll(selector).forEach((el) => {
    const st = { trigger: el, start: 'top 85%', once: true };
    if (reduced) { gsap.from(el, { opacity: 0, duration: 0.2, scrollTrigger: st }); return; }
    if (el.closest('[lang="hi"]')) { gsap.from(el, { opacity: 0, duration: 0.6, scrollTrigger: st }); return; }
    const split = SplitText.create(el, { type: 'lines', mask: 'lines' });
    gsap.from(split.lines, { yPercent: 100, duration: 0.7, ease: 'expo.out', stagger: 0.07, scrollTrigger: st, onComplete: () => split.revert() });
  });
}

// M3: the slug's hairline draws in from the left, then "SC 0x" arrives, like a clapperboard
export function slugClapper(root, { skip = '' } = {}) {
  const els = [...root.querySelectorAll('.slug')].filter((el) => !(skip && el.closest(skip)));
  els.forEach((el) => {
    if (el.querySelector('.slug__t')) return;
    const t = document.createElement('span');
    t.className = 'slug__t';
    while (el.firstChild) t.appendChild(el.firstChild);
    el.appendChild(t);
    if (!reduced) el.classList.add('is-pre');
  });
  if (!reduced) ScrollTrigger.batch(els, { start: 'top 88%', once: true, onEnter: (b) => b.forEach((el) => el.classList.remove('is-pre')) });
}

// M5: the label that follows the mouse ("film name ▶", "Enter", "Drag"); the native cursor always stays
export function hoverTag(el) {
  if (!el || !fine) return { show() {}, hide() {}, move() {} };
  const d = reduced ? 0 : 0.25;
  const xTo = gsap.quickTo(el, 'x', { duration: d, ease: 'power3.out' });
  const yTo = gsap.quickTo(el, 'y', { duration: d, ease: 'power3.out' });
  let on = false;
  return {
    move(x, y) {
      if (!on) { gsap.set(el, { x: x + 16, y: y + 16 }); xTo(x + 16, x + 16); yTo(y + 16, y + 16); }
      xTo(x + 16); yTo(y + 16);
    },
    show(text, { film = false } = {}) {
      if (el.textContent !== text) el.textContent = text;
      el.classList.toggle('is-film', film);
      el.classList.add('is-in');
      on = true;
    },
    hide() { el.classList.remove('is-in'); on = false; },
  };
}
// hover a set of elements → the tag says one word
export function tagOn(tag, els, word) {
  if (!fine) return;
  els.forEach((el) => {
    el.addEventListener('pointerenter', (e) => { tag.show(word); tag.move(e.clientX, e.clientY); });
    el.addEventListener('pointermove', (e) => tag.move(e.clientX, e.clientY));
    el.addEventListener('pointerleave', () => tag.hide());
  });
}

// M6: the marigold buttons lean toward the mouse a little (0.3 of the offset, 8 px at most), and settle back
export function magnetic(root = document) {
  if (!pointerFx()) return;
  root.querySelectorAll('[data-magnetic]').forEach((btn) => {
    const xTo = gsap.quickTo(btn, 'x', { duration: 0.4, ease: 'power3.out' });
    const yTo = gsap.quickTo(btn, 'y', { duration: 0.4, ease: 'power3.out' });
    const cap = (v) => Math.max(-8, Math.min(8, v));
    btn.addEventListener('pointermove', (e) => {
      const r = btn.getBoundingClientRect();
      xTo(cap((e.clientX - (r.left + r.width / 2)) * 0.3));
      yTo(cap((e.clientY - (r.top + r.height / 2)) * 0.3));
    });
    btn.addEventListener('pointerleave', () => gsap.to(btn, { x: 0, y: 0, duration: 0.5, ease: 'power3.out', overwrite: true }));
  });
}

// M8: a number rolls up to the next one, inside a 1em window
export function roll(el, text) {
  if (el.dataset.v === text) return;
  const first = el.dataset.v === undefined;
  el.dataset.v = text;
  if (first || reduced) { el.textContent = text; return; }
  el.classList.add('roll');
  [...el.children].slice(0, -1).forEach((c) => c.remove());
  const old = el.lastElementChild || Object.assign(document.createElement('span'), { textContent: el.textContent });
  if (!old.parentNode) { el.textContent = ''; el.appendChild(old); }
  const nu = document.createElement('span');
  nu.textContent = text;
  el.appendChild(nu);
  gsap.fromTo(old, { yPercent: 0 }, { yPercent: -100, duration: 0.22, ease: 'expo.out', onComplete: () => old.remove() });
  gsap.fromTo(nu, { yPercent: 100 }, { yPercent: 0, duration: 0.22, ease: 'expo.out' });
}

// M9: parallax, scrubbed on desktop with a fine pointer; on phones a one-shot "lens settle" instead
export function parallax(items) {
  if (reduced) return;
  items.forEach(({ el, trigger, from, to, start = 'top bottom', end = 'bottom top', settle }) => {
    const node = typeof el === 'string' ? document.querySelector(el) : el;
    if (!node) return;
    if (pointerFx()) {
      gsap.fromTo(node, from, { ...to, ease: 'none', scrollTrigger: { trigger: trigger || node, start, end, scrub: true } });
    } else if (settle) {
      gsap.from(node, { scale: 1.06, duration: 0.9, ease: 'expo.out', scrollTrigger: { trigger: trigger || node, start: 'top 85%', once: true } });
    }
  });
}

// M10: the client marquee pauses when it's off screen or would run under the dock
export function marqueeWatch(rows) {
  const dock = parseFloat(getComputedStyle(html).getPropertyValue('--dock-h')) || 60;
  const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: `0px 0px -${dock + 36}px 0px` });
  rows.forEach((r) => io.observe(r));
}

// M11: a still from the client's film follows the cursor over its name
export function clientStill(still, names, findCell) {
  if (!still || !pointerFx()) return;
  const xTo = gsap.quickTo(still, 'x', { duration: 0.35, ease: 'power3.out' });
  const yTo = gsap.quickTo(still, 'y', { duration: 0.35, ease: 'power3.out' });
  names.forEach((li) => {
    const i = findCell(li.dataset.client || li.textContent);
    if (i < 0) return;
    li.addEventListener('pointerenter', (e) => {
      still.style.backgroundPosition = `${((i % 4) / 3) * 100}% ${(Math.floor(i / 4) / 3) * 100}%`;
      gsap.set(still, { x: e.clientX, y: e.clientY }); xTo(e.clientX, e.clientX); yTo(e.clientY, e.clientY);
      still.classList.add('is-in');
    });
    li.addEventListener('pointermove', (e) => { xTo(e.clientX); yTo(e.clientY); });
    li.addEventListener('pointerleave', () => still.classList.remove('is-in'));
  });
}

// M12: a soft marigold light under the cursor on cards and the form (moved by transform, never repainted)
export function spotlight(els) {
  if (!pointerFx()) return;
  els.forEach((el) => {
    el.classList.add('spot');
    const clip = document.createElement('span');
    clip.className = 'spot__clip';
    clip.setAttribute('aria-hidden', 'true');
    const light = document.createElement('span');
    light.className = 'spot__light';
    clip.appendChild(light);
    el.prepend(clip);
    const xTo = gsap.quickTo(light, 'x', { duration: 0.3, ease: 'power3.out' });
    const yTo = gsap.quickTo(light, 'y', { duration: 0.3, ease: 'power3.out' });
    el.addEventListener('pointerenter', (e) => { const r = el.getBoundingClientRect(); gsap.set(light, { x: e.clientX - r.left, y: e.clientY - r.top }); el.classList.add('is-lit'); });
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); xTo(e.clientX - r.left); yTo(e.clientY - r.top); });
    el.addEventListener('pointerleave', () => el.classList.remove('is-lit'));
  });
}

// ?perf: p95 frame time over the last 120 frames, sphere draws per second, tier and pixel ratio
export function perfOverlay(getStage) {
  if (!new URLSearchParams(location.search).has('perf')) return;
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:8px;bottom:96px;z-index:999;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.8);color:#9f9;font:12px/1.4 ui-monospace,monospace;white-space:pre;pointer-events:none';
  document.body.appendChild(box);
  const dts = [];
  let draws0 = 0;
  let t0 = performance.now();
  gsap.ticker.add((t, dt) => { dts.push(dt); if (dts.length > 120) dts.shift(); });
  setInterval(() => {
    const s = [...dts].sort((a, b) => a - b);
    const p95 = s[Math.floor(s.length * 0.95)] || 0;
    const st = getStage();
    const now = performance.now();
    const dps = st ? ((st.draws || 0) - draws0) / ((now - t0) / 1000) : 0;
    draws0 = st?.draws || 0; t0 = now;
    box.textContent = `p95 ${p95.toFixed(1)} ms\ndraws/s ${dps.toFixed(0)}\ntier ${html.classList.contains('tier-low') ? 'low' : 'high'}${html.classList.contains('no-live-blur') ? ' (blur off)' : ''}\nDPR ${st ? st.dpr : '-'}`;
  }, 500);
}

export { reduced, lowTier };

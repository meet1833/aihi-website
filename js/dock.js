// The playhead dock: the page is a film, the scroll is its timeline.
// v2 (Rawan council, site-scroll-cue/final.md point 5):
// - the bar is split evenly by scene, so the first scroll visibly moves the fill
// - the right side says where you are and what's next ("1/4 · Next: Pick a world"), not a running timecode
// - each tick carries its scene's name (on hover and focus, and flashed once when the dock arrives)
// - PageDown / PageUp jump between scenes; every jump is reported (the landing cue listens)
import { roll } from './motion.js';
const pad = (n) => String(n).padStart(2, '0');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

export function initDock({ lenis, label, onJump } = {}) {
  const dock = document.getElementById('dock');
  if (!dock) return null;
  const bar = document.getElementById('dock-bar');
  const fill = document.getElementById('dock-fill');
  const sc = document.getElementById('dock-sc');
  const name = document.getElementById('dock-name');
  const next = document.getElementById('dock-next');
  const scenes = [...document.querySelectorAll('[data-scene]')];
  const n = scenes.length;
  const title = (el) => el.dataset.cue || el.dataset.scene;
  let tops = [];
  let max = 1;
  let current = -1;
  let flashed = false;

  const ticks = scenes.map((el, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dock__tick';
    b.style.left = `${(i / n) * 100}%`;
    b.setAttribute('aria-label', `Scene ${i + 1} of ${n}: ${el.dataset.scene}`);
    b.innerHTML = `<span class="dock__label" aria-hidden="true">${el.dataset.scene}</span>`;
    b.addEventListener('click', () => go(el, 'tick'));
    bar.appendChild(b);
    return b;
  });

  function go(target, why = 'link') {
    const el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) return;
    onJump?.(why, el);
    if (lenis) lenis.scrollTo(el, { duration: reduced ? 0 : 1.8, immediate: reduced, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-to]');
    if (!a) return;
    e.preventDefault();
    go(a.dataset.to, 'link');
  });

  // keyboard: PageDown / PageUp move a whole scene (not while typing, not with the player open)
  addEventListener('keydown', (e) => {
    if (e.key !== 'PageDown' && e.key !== 'PageUp') return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]') || document.querySelector('dialog[open]')) return;
    const to = Math.max(0, Math.min(n - 1, current + (e.key === 'PageDown' ? 1 : -1)));
    e.preventDefault();
    go(scenes[to], 'key');
  });

  function measure() {
    max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    tops = scenes.map((el) => Math.min(max, el.getBoundingClientRect().top + scrollY));
    current = -1;
    update(lenis ? lenis.scroll : scrollY);
  }

  // each scene owns an equal share of the bar, filled by how far through that scene you are
  function progress(y) {
    let i = 0;
    while (i < n - 1 && y >= tops[i + 1]) i++;
    const a = tops[i];
    const b = i < n - 1 ? tops[i + 1] : max;
    const local = b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 1;
    return Math.min(1, (i + local) / n);
  }

  function update(y) {
    fill.style.transform = `scaleX(${progress(y)})`;
    let idx = 0;
    const probe = y + innerHeight * 0.45;
    tops.forEach((t, i) => { if (probe >= t) idx = i; });
    if (y >= max - 2) idx = n - 1;
    if (idx === current) return;
    current = idx;
    if (label) sc.textContent = label(idx);
    else {
      if (!sc.querySelector('.roll-n')) sc.innerHTML = 'SC <span class="roll-n"></span>';
      roll(sc.querySelector('.roll-n'), pad(idx + 1));
    }
    name.textContent = scenes[idx]?.dataset.scene || '';
    if (next) next.textContent = `${idx + 1}/${n}${idx < n - 1 ? ` · Next: ${title(scenes[idx + 1])}` : ''}`;
    ticks.forEach((t, i) => { t.classList.toggle('is-on', i === idx); t.classList.toggle('is-past', i < idx); });
    // the new scene's tick pulses once
    const on = ticks[idx];
    if (on && !reduced) { on.classList.remove('is-pulse'); void on.offsetWidth; on.classList.add('is-pulse'); }
  }

  // when the dock first arrives, each scene's name lights up in turn (Work → Worlds → Craft → Your story)
  function flashLabels() {
    if (flashed) return;
    flashed = true;
    if (reduced) {
      ticks.forEach((t) => t.classList.add('is-label'));
      setTimeout(() => ticks.forEach((t) => t.classList.remove('is-label')), 3000);
      return;
    }
    ticks.forEach((t, i) => {
      setTimeout(() => t.classList.add('is-label'), 250 * i);
      setTimeout(() => t.classList.remove('is-label'), 250 * (i + 1) + 80);
    });
  }

  if (lenis) lenis.on('scroll', ({ scroll }) => update(scroll));
  else addEventListener('scroll', () => update(scrollY), { passive: true });
  addEventListener('resize', measure);
  if (window.ScrollTrigger) ScrollTrigger.addEventListener('refresh', measure);
  measure();

  return {
    el: dock,
    show() {
      if (dock.classList.contains('is-in')) return;
      dock.classList.add('is-in');
      setTimeout(flashLabels, 900);
    },
    go,
    measure,
    get current() { return current; },
  };
}

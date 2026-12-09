// The "Next scene" cue on the landing, inside the sphere. Rules from the Rawan council
// (llm-council/data/claude-council/site-scroll-cue/final.md, point 2):
// - appears 1.5 s after the landing settles, then stays still; it never hides on a timer
// - bobs (2 cycles) only after 4 s idle, 800 ms after a drag ends, or when the film player closes;
//   at most 3 times a visit, never mid-drag, with the player open, in a hidden tab or with reduced motion
// - goes for good (this visit) at 5% scroll into SC 01, on a click, or on any jump from the dock
// - visitors who have already been past the sphere (any earlier visit) never see it
// Desktop: a pill above the dock. Phones: it takes the dock's scene label instead.
import { track } from './track.js';

const DONE = 'aihi-cue-done';
const REACHED = 'aihi-reached-sc02';
const get = (store, k) => { try { return store.getItem(k); } catch (e) { return null; } };
const set = (store, k, v) => { try { store.setItem(k, v); } catch (e) { /* private mode */ } };

export function initCue({ el, dock, mobile, reduced, label, onGo, dragging = () => false }) {
  if (!el) return null;
  let shown = false;
  let gone = false;
  let nudges = 0;
  let showTimer = 0;
  let idleTimer = 0;
  let nudgeTimer = 0;
  const last = { x: 0, y: 0 };

  el.setAttribute('aria-label', `Next scene: ${label}`);
  el.innerHTML = mobile
    ? `<span class="cue__next">Next: <b>${label}</b></span><span class="cue__arrow" aria-hidden="true">↓</span>`
    : `<span class="cue__arrow" aria-hidden="true">↓</span><span>Scroll</span><span class="cue__sep" aria-hidden="true">·</span><span class="cue__next">Next: <b>${label}</b></span>`;
  const inDock = !!(mobile && dock);
  if (inDock) { dock.querySelector('.dock__track')?.prepend(el); el.classList.add('cue--dock'); }

  const playerOpen = () => !!document.querySelector('dialog[open]');

  function nudge(reason) {
    if (!shown || gone || nudges >= 3 || reduced || document.hidden || playerOpen() || dragging()) return;
    nudges++;
    el.classList.remove('is-nudge');
    void el.offsetWidth; // restart the animation
    el.classList.add('is-nudge');
    clearTimeout(nudgeTimer);
    nudgeTimer = setTimeout(() => el.classList.remove('is-nudge'), 1300);
    track('cue_nudge', { reason, n: nudges });
  }

  // idle = no pointer move over 8 px, no wheel, touch or key for 4 s
  function idleReset() {
    clearTimeout(idleTimer);
    if (!shown || gone || nudges >= 3) return;
    idleTimer = setTimeout(() => { nudge('idle'); idleReset(); }, 4000);
  }
  const onMove = (e) => { if (Math.hypot(e.clientX - last.x, e.clientY - last.y) > 8) { last.x = e.clientX; last.y = e.clientY; idleReset(); } };
  const activity = ['wheel', 'touchstart', 'keydown', 'pointerdown'];

  function show() {
    if (gone || shown) return;
    shown = true;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('is-in'));
    if (inDock) dock.classList.add('has-cue');
    addEventListener('pointermove', onMove, { passive: true });
    activity.forEach((t) => addEventListener(t, idleReset, { passive: true }));
    idleReset();
    track('cue_shown');
  }

  function dismiss(reason) {
    if (gone) return;
    gone = true;
    set(sessionStorage, DONE, '1');
    clearTimeout(showTimer); clearTimeout(idleTimer); clearTimeout(nudgeTimer);
    removeEventListener('pointermove', onMove);
    activity.forEach((t) => removeEventListener(t, idleReset));
    if (!shown) return;
    track('cue_dismiss', { reason });
    el.classList.remove('is-in', 'is-nudge');
    // in the dock the scene name comes straight back; above it, the pill fades first
    if (inDock) { dock.classList.remove('has-cue'); el.hidden = true; } else setTimeout(() => { el.hidden = true; }, 500);
  }

  el.addEventListener('click', () => {
    track('cue_click');
    dismiss('click');
    onGo?.();
  });

  return {
    // the landing has settled (intro over or skipped)
    arm() {
      if (gone || get(sessionStorage, DONE) || get(localStorage, REACHED)) { gone = true; return; }
      showTimer = setTimeout(show, 1500);
    },
    // show at once (the visitor tried to scroll during the intro)
    now() { if (!gone && !get(sessionStorage, DONE) && !get(localStorage, REACHED)) { clearTimeout(showTimer); show(); } },
    dismiss,
    afterDrag() { setTimeout(() => nudge('drag'), 800); },
    afterPlayer() { setTimeout(() => nudge('player'), 300); },
    // remember for later visits that this visitor knows there's more below
    reached() { set(localStorage, REACHED, '1'); },
    get on() { return shown && !gone; },
  };
}

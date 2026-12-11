// The home film: the eye (intro) → SC 01 The work, inside the sphere → SC 02 Worlds → SC 03 The craft → SC 04 Your story.
// v2 follows the Rawan council (llm-council/data/claude-council/site-scroll-cue/final.md):
// scrolling in SC 01 pushes forward through the films, a "Next scene" cue, filter chips and look buttons on the
// sphere, brief / WhatsApp buttons in the player, lite mode, "Pause motion", and analytics events (MEASURE.md).
import { Stage } from './stage.js';
import { ClimbIntro } from './climb.js';
import { Drum } from './drum.js';
import { zoomInto, resetZoom } from './zoom.js';
import { Collaborators, typeOnScroll, fadeOnScroll, retype, whenReady } from './text.js';
import { initDock } from './dock.js';
import { initCue } from './cue.js';
import { initSlider } from './slider.js';
import { track, trackOnce } from './track.js';
import { $, reduced, mobile, initScroll, initReel, initForm, initMotion, autoHideHeader, loadImage } from './ui.js';
import { CELLS, SERVICES, CLIENTS, FILTERS, CONFIG } from './data.js';
import { riseLines, slugClapper, hoverTag, tagOn, magnetic, roll, parallax, marqueeWatch, clientStill, spotlight, perfOverlay } from './motion.js';
import { url } from './base.js';

history.scrollRestoration = 'manual';
const html = document.documentElement;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lenis = initScroll();
let stage = null;
let motion = null;
let landedAt = 0;
const since = () => (landedAt ? Math.round(performance.now() - landedAt) : null);

// ---------- the "Next scene" cue and the dock ----------
const cue = initCue({
  el: $('#cue'), dock: $('#dock'), mobile, reduced, label: $('#worlds').dataset.cue,
  onGo: () => lenis.scrollTo('#worlds', { duration: reduced ? 0 : 1.4, immediate: reduced }),
  dragging: () => !!stage?.dragging?.(),
});
// v3.1: the bottom dock is gone (the owner's call); initDock finds no #dock and returns null
const dock = initDock({ lenis, onJump: (why) => { cue?.dismiss('dock'); track('dock_jump', { why }); } });
// the logo steps aside while reading down the page (never while we're still in the sphere)
autoHideHeader(lenis, { after: () => $('#work').offsetHeight });
const tag = hoverTag($('#hover-tag'));

$('#who').textContent = CONFIG.whoWeAre;
// clients: two rows sliding opposite ways (each list rendered twice for a seamless loop; the copy is hidden from readers)
const row = (names) => `<div class="marquee${names === CLIENTS ? '' : ' marquee--rev'}"><ul class="marquee__track">${[0, 1].map((k) => names.map((c) => `<li data-client="${c}"${k ? ' aria-hidden="true"' : ''}>${c}</li>`).join('')).join('')}</ul></div>`;
$('#clients-list').innerHTML = row(CLIENTS) + row([...CLIENTS].reverse());
const films = [...new Set(CELLS.map((c) => c.film))];
$('#work-list').innerHTML = films.map((f) => `<li><button type="button" data-film="${f}">${f}</button></li>`).join('');
$('#work-list').addEventListener('click', (e) => { const b = e.target.closest('[data-film]'); if (b) openFilm(b.dataset.film, 'list'); });
// say how to move on in the visitor's own gestures
$('#globe-how').textContent = html.classList.contains('lite')
  ? 'Every one written, built and finished by our team. Tap a film · Scroll for the rest ↓'
  : mobile
  ? 'Every one written, built and finished by our team. Swipe sideways to look · Tap a film · Swipe up for more ↓'
  : 'Every one written, built and finished by our team. Drag to look · Tap a film · Scroll for the rest ↓';
initForm();

// ---------- the stage (the sphere), or the still grid in lite mode ----------
function buildGrid() {
  const grid = $('#work-grid');
  if (!grid.childElementCount) {
    grid.innerHTML = CELLS.map((c, i) => `<button type="button" class="grid-tile" data-cell="${i}" style="--x:${((i % 4) / 3) * 100}%;--y:${(Math.floor(i / 4) / 3) * 100}%" aria-label="Play the reel: ${c.film}"><span>${c.film}</span></button>`).join('');
    grid.addEventListener('click', (e) => { const b = e.target.closest('[data-cell]'); if (b) openFilm(CELLS[+b.dataset.cell].film, 'grid'); });
  }
  grid.hidden = false;
}
function goLite(reason) {
  html.classList.add('lite');
  if (stage) { stage.stop(); stage.video.pause(); }
  $('#stage')?.remove();
  stage = null;
  buildGrid();
  track('lite_mode', { reason });
}

if (html.classList.contains('lite')) goLite(new URLSearchParams(location.search).has('lite') ? 'param' : 'save-data');
else {
  try {
    stage = new Stage($('#stage'), {
      mobile,
      low: html.classList.contains('tier-low'),
      onTileClick: (cell) => openFilm(CELLS[cell].film, 'sphere'),
      onTileHover: (cell, e) => {
        if (cell == null || !e) { tag.hide(); return; }
        tag.show(CELLS[cell].film, { film: true });
        tag.move(e.clientX, e.clientY);
      },
    });
    stage.onLost = () => goLite('context-lost');
    // the governor is at its lowest pixel ratio and frames still run late: drop the dock's live blur
    stage.onFloor = () => { html.classList.add('no-live-blur'); track('quality_floor'); };
    lenis.on('scroll', () => { if (stage) stage.lastScroll = performance.now(); });
    stage.onDragStart = () => trackOnce('first_drag', { ms: since() });
    stage.onDragEnd = () => cue?.afterDrag();
    stage.onVideoFail = () => trackOnce('video_fail', { what: 'atlas' });
    // if autoplay was refused, the first tap starts the films
    stage.onPointer = () => { if (stage?.visible && stage.video.paused) playStage(); };
  } catch (err) {
    console.warn('WebGL unavailable', err);
    goLite('no-webgl');
  }
}
const playStage = () => { if (stage && !mobile && !motion?.paused) stage.playVideo(); };
function openFilm(film, from) {
  track('tile_open', { film, from });
  reel.open(film);
}
const reel = initReel({
  lenis,
  onOpen: () => { if (stage) { stage.video.pause(); stage.held = true; } },
  onClose: () => { if (stage) stage.held = false; if (stage?.visible) playStage(); cue?.afterPlayer(); },
});

// ---------- the eye: climb, curl, dot, CCTV, then straight into the sphere ----------
const caption = $('#globe-caption');
// the caption's line and note are typed in by the three writers each time it shows
const captionFx = whenReady(() => [...caption.querySelectorAll('[data-type]')].map((el) => new Collaborators(el)));
let captionOn = false;
// phones: the caption folds to a one-line chip 3 s after it has typed, or at the first touch elsewhere
if (mobile) {
  const chip = document.createElement('p');
  chip.className = 'globe__chip';
  chip.textContent = 'Tap to read · Swipe to look';
  caption.appendChild(chip);
  caption.addEventListener('click', () => caption.classList.toggle('is-folded'));
  const foldOnTouch = (e) => {
    if (!captionOn || e.target.closest('#globe-caption')) return;
    caption.classList.add('is-folded');
    removeEventListener('touchstart', foldOnTouch);
  };
  addEventListener('touchstart', foldOnTouch, { passive: true });
}
function setCaption(on) {
  caption.classList.toggle('is-in', on);
  if (on === captionOn) return;
  captionOn = on;
  if (on) {
    captionFx.then(([title, note]) => {
      title?.play({ delay: 0.15 });
      const typed = note?.play({ delay: 0.9 });
      if (mobile) Promise.resolve(typed).then(() => setTimeout(() => caption.classList.add('is-folded'), 3000));
    });
  }
}
let workP = 0;
function worldIn() {
  if (!html.classList.contains('is-intro') && $('.brand').classList.contains('is-in')) return;
  html.classList.remove('is-intro');
  html.classList.toggle('in-work', workP < 0.1);
  $('.brand').classList.add('is-in');
  dock?.show();
  setCaption(workP < 0.1);
}
// the landing has settled: start the cue's clock (or show it at once if they already tried to scroll)
function landed(now = false) {
  landedAt = performance.now();
  track('landing', { lite: html.classList.contains('lite'), mobile });
  if (now) cue?.now(); else cue?.arm();
}

async function intro() {
  const skip = !html.classList.contains('is-intro') || !stage;
  if (stage) stage.state.morph = 1;
  if (skip) {
    if (stage) {
      stage.state.inside = 1;
      stage.start();
      playStage();
      gsap.to(stage.state, { reveal: 1, duration: reduced ? 0 : 1.2, ease: 'power2.out' });
    }
    html.classList.remove('is-intro');
    worldIn();
    landed();
    return;
  }
  lenis.stop();
  scrollTo(0, 0);
  const canvas = $('#climb');
  const poster = await loadImage(url('media/atlas-poster.jpg')).catch(() => null);
  await document.fonts.load('500 12px "Host Grotesk"').catch(() => {});
  const climb = new ClimbIntro(canvas, { media: stage.video, poster });
  canvas.classList.add('is-on');
  // we never see the sphere from outside: it waits, already inside, under the intro
  Object.assign(stage.state, { reveal: 0, inside: 1 });
  stage.locked = true;
  stage.start();
  playStage();
  // get the sphere's first frame ready while the figure climbs, not when the dot hands over
  setTimeout(() => stage?.prewarm(), 400);
  track('intro_start');
  const skipBtn = $('#skip-intro');
  const tw = climb.play({
    // the screens fill the frame and dissolve into the sphere around us: the lens starts wide and
    // narrows, so the straight track in carries on into the 3D
    onHandoff: (p) => {
      if (!stage) return;
      stage.state.reveal = 1;
      stage.state.fovBoost = 34 * Math.pow(1 - p, 3);
      if (p > 0.6) worldIn();
    },
  });
  // any scroll, swipe, key or tap skips the intro (as well as the button)
  let skippedBy = '';
  const skipNow = (why) => {
    if (skippedBy || tw.progress() >= 1) return;
    skippedBy = why;
    track('intro_skip', { why, at: +tw.time().toFixed(1) });
    tw.progress(1);
  };
  const onWheel = () => skipNow('scroll');
  const onKey = (e) => { if (!['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'CapsLock'].includes(e.key)) skipNow('key'); };
  const onDown = (e) => skipNow(e.target.closest?.('#skip-intro') ? 'button' : 'tap');
  const onHide = () => { if (document.visibilityState === 'hidden' && tw.progress() < 1) track('intro_exit', { at: +tw.time().toFixed(1) }); };
  addEventListener('wheel', onWheel, { passive: true });
  addEventListener('touchmove', onWheel, { passive: true });
  addEventListener('keydown', onKey);
  addEventListener('pointerdown', onDown);
  document.addEventListener('visibilitychange', onHide);
  const t = setTimeout(() => { skipBtn.hidden = false; }, 900);
  skipBtn.onclick = () => skipNow('button');
  await tw.then();
  removeEventListener('wheel', onWheel);
  removeEventListener('touchmove', onWheel);
  removeEventListener('keydown', onKey);
  removeEventListener('pointerdown', onDown);
  document.removeEventListener('visibilitychange', onHide);
  clearTimeout(t);
  skipBtn.hidden = true;
  worldIn();
  climb.dispose();
  canvas.remove();
  if (stage) { Object.assign(stage.state, { reveal: 1, inside: 1, fovBoost: 0 }); setTimeout(() => { if (stage) stage.locked = false; }, 300); }
  try { localStorage.setItem('aihi-intro-seen', '1'); } catch (e) { /* private mode */ }
  if (!skippedBy) track('intro_complete');
  // a wheel that skipped the intro mustn't fling straight through the sphere: hold for 600 ms, show the cue now
  if (skippedBy === 'scroll') { setTimeout(() => lenis.start(), 600); landed(true); } else { lenis.start(); landed(); }
}

// ---------- SC 01: the work. Scrolling turns the room slowly while the films dissolve, then hands over to the worlds ----------
ScrollTrigger.create({
  trigger: '#work', start: 'top top', end: 'bottom bottom',
  onUpdate: (s) => {
    const p = s.progress;
    // scrolling turns the room a little further and eases forward while the films dissolve to black
    if (stage && !reduced) {
      stage.state.dive = Math.min(1, Math.max(0, (p - 0.02) / 0.78)); // linear: the dissolve spreads evenly over the scroll
      stage.state.targetSpin += (p - workP) * 0.7;
    }
    workP = p;
    if (p > 0.01 && landedAt) trackOnce('first_scroll', { ms: since() });
    if (p >= 0.05) cue?.dismiss('scroll');
    if (!html.classList.contains('is-intro')) {
      setCaption(p < 0.1);
      html.classList.toggle('in-work', p < 0.1);
    }
    const fade = String(1 - smooth(0.82, 1, p));
    if (stage) stage.canvas.style.opacity = fade;
    else $('#work-grid').style.opacity = fade;
  },
  onLeave: () => stage?.setVisible(false),
  onEnterBack: () => stage?.setVisible(true),
});

// ---------- SC 02: worlds ----------
const n = SERVICES.length;
const worldsEl = $('#worlds');
// v3.1: the worlds sit on plain black, no film playing behind them (the owner's call)
let worldsOn = false;
let focused = 0;
$('#drum-count').innerHTML = `World <span class="roll-n"></span> / ${String(n).padStart(2, '0')}`;
const drumNum = $('#drum-count .roll-n');
const drum = new Drum($('#drum'), SERVICES, {
  onFocus: (i) => {
    focused = i;
    const s = SERVICES[i];
    retype($('#drum-tag'), s.tagline, { animate: worldsOn });
    roll(drumNum, String(i + 1).padStart(2, '0'));
    worldsEl.style.setProperty('--accent', s.accent);
  },
  onPick: (i, el) => pickWorld(i, el),
});

ScrollTrigger.create({
  trigger: '#worlds', start: 'top 85%', end: 'top top', scrub: true,
  onUpdate: (s) => drum.setAssemble(s.progress),
});
const worldsST = ScrollTrigger.create({
  trigger: '#worlds', start: 'top top', end: 'bottom bottom',
  onUpdate: (s) => drum.setCenter(s.progress * (n - 1)),
  // arriving holds the page here: one scroll gesture turns one word (see the stepper below)
  onEnter: () => holdWorlds(0),
  onEnterBack: () => holdWorlds(n - 1),
  // anything that carries the page out (a jump to the form) ends the hold
  onLeave: () => { if (held) { held = false; lenis.unlock(); } },
  onLeaveBack: () => { if (held) { held = false; lenis.unlock(); } },
  onToggle: (s) => {
    worldsOn = s.isActive;
    if (worldsOn) {
      retype($('#drum-tag'), SERVICES[focused].tagline);
      cue?.reached();
      trackOnce('sc02_reached', { ms: since() });
      nudgeDrum();
    }
  },
});
// the first time the drum arrives it turns a fraction and back, so it reads as something that turns
let nudged = false;
function nudgeDrum() {
  if (nudged || reduced) return;
  nudged = true;
  try { if (sessionStorage.getItem('aihi-nudged')) return; sessionStorage.setItem('aihi-nudged', '1'); } catch (e) { /* private mode */ }
  gsap.timeline({ delay: 0.5, onUpdate: () => drum.render() })
    .to(drum, { nudge: 0.18, duration: 0.35, ease: 'power2.inOut' })
    .to(drum, { nudge: 0, duration: 0.35, ease: 'power2.inOut' });
}
// ---------- the worlds stepper: the page holds still while each scroll gesture turns one word ----------
// Free scrolling let one trackpad swipe fly past all five words. Now, once the worlds arrive, the page is held:
// a wheel or trackpad gesture, a swipe on a phone, or ↓ / ↑ / Space / Page keys turn exactly one word.
// Past the last word (or before the first) the hold lets go and the page carries on.
let picking = false;
let pickedEl = null;
let held = false;
let wIndex = 0;
let busyUntil = 0;   // no new step until the last one has landed
let armed = false;   // a step needs a fresh gesture, not the tail of the one that made the last step
let wAcc = 0;
let lastWheelT = 0;
let lastWheelAbs = 0;
// (kept 1px inside the section: its exact top edge already counts as having left it)
const wordY = (i) => Math.min(worldsST.end - 1, Math.max(worldsST.start + 1, worldsST.start + (i / (n - 1)) * (worldsST.end - worldsST.start)));
let stepping = false;

function holdWorlds(i) {
  // a jump that is only passing through (to the form, say: scrollTo with lock) is left alone
  if (held || picking || lenis._isLocked) return;
  held = true;
  wIndex = i;
  armed = false;
  wAcc = 0;
  busyUntil = performance.now() + 450; // swallow what's left of the gesture that brought us here
  // lock, not stop: wheel and touch no longer move the page, but our own scrollTo still glides
  lenis.start(); // (after a trip into a world and back, Lenis may still be stopped)
  lenis.lock();
  lenis.scrollTo(wordY(i), { immediate: true, force: true });
}
function releaseWorlds(dir) {
  held = false;
  lenis.unlock();
  // step just outside the section, so turning back re-holds it on the right word
  lenis.scrollTo(dir > 0 ? worldsST.end + 2 : worldsST.start - 2, { immediate: true, force: true });
}
function stepWorld(dir) {
  const now = performance.now();
  if (now < busyUntil) return;
  const next = wIndex + dir;
  if (next < 0 || next > n - 1) { releaseWorlds(dir); return; }
  wIndex = next;
  busyUntil = now + (reduced ? 200 : 620);
  stepping = true;
  const done = () => { stepping = false; };
  lenis.scrollTo(wordY(next), reduced ? { immediate: true, force: true, onComplete: done } : { duration: 0.6, force: true, easing: (t) => 1 - Math.pow(1 - t, 3), onComplete: done });
}
// anything else that moves the page while it is held: a phone's fling carrying on after the finger lifts is
// pulled back to the word; on a desktop (the scrollbar, find-in-page) the drum simply follows
const coarse = matchMedia('(pointer: coarse)').matches;
lenis.on('scroll', () => {
  if (!held || stepping || picking) return;
  if (Math.abs(lenis.scroll - wordY(wIndex)) <= 2) return;
  if (coarse) lenis.scrollTo(wordY(wIndex), { immediate: true, force: true });
  else wIndex = Math.round(worldsST.progress * (n - 1));
});
addEventListener('wheel', (e) => {
  if (!held || e.ctrlKey) return;
  e.preventDefault();
  const now = performance.now();
  const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? innerHeight : 1);
  const abs = Math.abs(d);
  const gap = now - lastWheelT;
  // a new gesture: a pause in the wheel, or a trackpad swipe speeding up again over its own momentum
  if (now >= busyUntil && (gap > 160 || abs > lastWheelAbs * 1.6 + 4)) { armed = true; wAcc = 0; }
  lastWheelT = now;
  lastWheelAbs = abs;
  if (!armed || picking) return;
  wAcc += d;
  if (Math.abs(wAcc) >= 24) { armed = false; stepWorld(Math.sign(wAcc)); wAcc = 0; }
}, { passive: false });
let touchY = null;
addEventListener('touchstart', (e) => { touchY = held && e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
addEventListener('touchmove', (e) => {
  if (!held) return;
  e.preventDefault();
  if (touchY === null || picking) return;
  const dy = touchY - e.touches[0].clientY;
  if (Math.abs(dy) > 34) { touchY = null; stepWorld(Math.sign(dy)); }
}, { passive: false });
addEventListener('keydown', (e) => {
  if (!held || picking || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
  const down = e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey);
  const up = e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey);
  if (!down && !up) return;
  e.preventDefault();
  stepWorld(down ? 1 : -1);
});

function pickWorld(i, el) {
  if (picking) return;
  // a word off the centre: turn the drum to it, then go straight in (one click, not two)
  wIndex = i;
  if (!reduced && Math.abs(i - drum.center) > 0.5) {
    picking = true;
    lenis.scrollTo(worldsST.start + (i / (n - 1)) * (worldsST.end - worldsST.start), {
      duration: 0.55, force: true,
      onComplete: () => { picking = false; pickWorld(i, el); },
    });
    return;
  }
  picking = true;
  lenis.stop();
  const s = SERVICES[i];
  pickedEl = el;
  try { sessionStorage.setItem('aihi-world', s.slug); } catch (e) { /* private mode */ }
  track('world_tap', { world: s.slug });
  drum.exitIndex = i;
  gsap.to('.drum__meta, .wwd__head', { opacity: 0, duration: 0.2 });
  gsap.to(drum, { exit: 1, duration: 0.35, ease: 'power2.in', onUpdate: () => drum.render() });
  zoomInto(el, { href: url(`services/${s.slug}/`), accent: s.accent });
}

addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  resetZoom(pickedEl);
  picking = false;
  drum.exitIndex = -1;
  drum.exit = 0;
  gsap.set('.drum__word', { clearProps: 'transform,scale' });
  gsap.set('.drum__meta, .wwd__head', { opacity: 1 });
  drum.render();
  // the hold was still on when we left (and Lenis stopped for the zoom): start it afresh on the word we left from
  held = false;
  stepping = false;
  lenis.unlock();
  if (worldsST.isActive) holdWorlds(Math.round(worldsST.progress * (n - 1))); else lenis.start();
});

// ---------- the sphere's tools: filter by sector, look left / right without dragging ----------
const chipsEl = $('#work-filter');
chipsEl.innerHTML = `<span class="chip-pill" aria-hidden="true"></span>` + FILTERS.map((f, i) => `<button type="button" class="filter-chip${i ? '' : ' is-on'}" data-filter="${f.key}" aria-pressed="${i ? 'false' : 'true'}">${f.label}</button>`).join('');
// M7: one paper pill slides under the chosen chip (x and width, so its round ends never stretch)
const pill = chipsEl.querySelector('.chip-pill');
const placePill = (b, animate) => {
  const v = { x: b.offsetLeft, width: b.offsetWidth };
  if (animate && !reduced) gsap.to(pill, { ...v, duration: 0.26, ease: 'power3.inOut', overwrite: true }); else gsap.set(pill, v);
};
const pillNow = () => placePill(chipsEl.querySelector('.is-on'), false);
document.fonts.ready.then(pillNow);
addEventListener('resize', pillNow);
chipsEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  const key = b.dataset.filter;
  chipsEl.querySelectorAll('[data-filter]').forEach((c) => { const on = c === b; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
  placePill(b, true);
  const keep = key === 'all' ? null : (cell) => CELLS[cell].sector === key;
  stage?.setFilter(keep);
  $('#work-grid').querySelectorAll('[data-cell]').forEach((t) => t.classList.toggle('is-dim', !!keep && !keep(+t.dataset.cell)));
  track('filter', { sector: key });
});
$('#work-tools').addEventListener('click', (e) => {
  const b = e.target.closest('[data-look]');
  if (!b || !stage) return;
  stage.look(Number(b.dataset.look));
  track('look_button');
});
// ← → turn the sphere too, while it's on screen
addEventListener('keydown', (e) => {
  if (!stage?.visible || !html.classList.contains('in-work') || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  if (e.target.closest?.('input, textarea, select, [contenteditable], .ba') || document.querySelector('dialog[open]')) return;
  stage.look(e.key === 'ArrowLeft' ? -1 : 1);
});

// ---------- "Pause motion" ----------
motion = initMotion({
  onChange: (paused) => {
    if (stage) { stage.state.paused = paused; if (paused) stage.video.pause(); else if (stage.visible && stage.running) playStage(); }
  },
});

// ---------- SC 03 / 04 ----------
typeOnScroll($('#craft'));
typeOnScroll($('#contact'));
fadeOnScroll($('#craft'));
fadeOnScroll($('#contact'));
const ba = $('#craft .ba');
if (ba) initSlider(ba, ba.dataset.src);
if (!reduced) {
  gsap.from('.step', { y: 32, opacity: 0, duration: 0.9, ease: 'expo.out', stagger: 0.1, scrollTrigger: { trigger: '.steps', start: 'top 86%', once: true } });
  gsap.from('.clients .marquee', { opacity: 0, duration: 0.8, stagger: 0.12, scrollTrigger: { trigger: '.clients', start: 'top 85%', once: true } });
  gsap.from('.form', { y: 32, opacity: 0, duration: 1, ease: 'expo.out', scrollTrigger: { trigger: '.form', start: 'top 88%', once: true } });
}
// v3 motion (final.md §4)
slugClapper(document, { skip: '.globe__caption' });
whenReady(() => riseLines(document, '.step p, .note, .contact__lede, .contact__reply, .sign small'));
magnetic();
tagOn(tag, [...document.querySelectorAll('.drum__word')], 'Enter');
if (ba) tagOn(tag, [ba], 'Drag');
parallax([
  { el: '#craft .h2', trigger: '#craft', from: { yPercent: 0 }, to: { yPercent: -8 }, start: 'top bottom', end: 'center top' },
  { el: '.steps', trigger: '#craft', from: { yPercent: 0 }, to: { yPercent: 3 }, start: 'top bottom', end: 'center top' },
  { el: '#craft .ba canvas', trigger: '#craft .ba', from: { scale: 1.08 }, to: { scale: 1 }, start: 'top 90%', end: 'top 40%', settle: true },
]);
marqueeWatch([...document.querySelectorAll('.marquee')]);
clientStill($('#client-still'), [...document.querySelectorAll('.marquee__track li:not([aria-hidden])')], (name) => CELLS.findIndex((c) => c.film.toLowerCase().startsWith(name.toLowerCase())));
spotlight([...document.querySelectorAll('.step'), $('#brief')]);
// at the form, the form's own button is the one marigold button in view
perfOverlay(() => stage);

// ---------- go ----------
document.fonts.ready.then(() => {
  ScrollTrigger.refresh();
  dock?.measure();
  if (location.hash) {
    const el = document.querySelector(location.hash);
    if (el) lenis.scrollTo(el, { immediate: true });
    ScrollTrigger.update();
    if (worldsST.isActive && !held) holdWorlds(Math.round(worldsST.progress * (n - 1)));
  }
});
intro();

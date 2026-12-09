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
const dock = initDock({ lenis, onJump: (why) => { cue?.dismiss('dock'); track('dock_jump', { why }); } });
// the logo steps aside while reading down the page (never while we're still in the sphere)
autoHideHeader(lenis, { after: () => $('#work').offsetHeight });
const hoverTag = $('#hover-tag');

$('#who').textContent = CONFIG.whoWeAre;
$('#clients-list').innerHTML = CLIENTS.map((c) => `<li>${c}</li>`).join('');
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
      onTileClick: (cell) => openFilm(CELLS[cell].film, 'sphere'),
      onTileHover: (cell, e) => {
        if (cell == null || !e) { hoverTag.classList.remove('is-in'); return; }
        hoverTag.textContent = CELLS[cell].film;
        hoverTag.style.transform = `translate(${e.clientX + 16}px, ${e.clientY + 16}px)`;
        hoverTag.classList.add('is-in');
      },
    });
    stage.onLost = () => goLite('context-lost');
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
  onOpen: () => stage?.video.pause(),
  onClose: () => { if (stage?.visible) playStage(); cue?.afterPlayer(); },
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
  chip.textContent = 'Swipe sideways to look · Tap a film · Swipe up ↓';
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
  html.classList.toggle('in-work', workP < 0.6);
  $('.brand').classList.add('is-in');
  dock.show();
  setCaption(workP < 0.25);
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

// ---------- SC 01: the work. Scrolling pushes forward through the films, then hands over to the worlds ----------
ScrollTrigger.create({
  trigger: '#work', start: 'top top', end: 'bottom bottom',
  onUpdate: (s) => {
    const p = s.progress;
    if (stage && !reduced) {
      stage.state.dolly = smooth(0, 0.85, p);
      stage.state.targetSpin -= (p - workP) * 0.5; // a little turn as well, but forward is the point
    }
    workP = p;
    if (p > 0.01 && landedAt) trackOnce('first_scroll', { ms: since() });
    if (p >= 0.05) cue?.dismiss('scroll');
    if (!html.classList.contains('is-intro')) {
      setCaption(p < 0.25);
      html.classList.toggle('in-work', p < 0.6);
    }
    const fade = String(1 - smooth(0.72, 1, p));
    if (stage) stage.canvas.style.opacity = fade;
    else $('#work-grid').style.opacity = fade;
  },
  onLeave: () => stage?.setVisible(false),
  onEnterBack: () => stage?.setVisible(true),
});

// ---------- SC 02: worlds ----------
const n = SERVICES.length;
const worldsEl = $('#worlds');
const bg = $('#wwd-bg');
const vids = SERVICES.map((s) => {
  const v = document.createElement('video');
  Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'none' });
  v.poster = url(`media/loop-${s.loop}.jpg`);
  v.dataset.src = url(`media/loop-${s.loop}.mp4`);
  bg.appendChild(v);
  return v;
});
let worldsOn = false;
let focused = 0;
function playWorld(i) {
  vids.forEach((v, k) => {
    if (k === i && worldsOn && !mobile && !reduced && !motion?.paused) {
      if (!v.getAttribute('src')) v.src = v.dataset.src;
      v.play().catch(() => {});
    } else v.pause();
  });
}
const drum = new Drum($('#drum'), SERVICES, {
  onFocus: (i) => {
    focused = i;
    const s = SERVICES[i];
    retype($('#drum-tag'), s.tagline, { animate: worldsOn });
    $('#drum-count').textContent = `World ${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}`;
    worldsEl.style.setProperty('--accent', s.accent);
    vids.forEach((v, k) => v.classList.toggle('is-on', k === i));
    playWorld(i);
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
  onToggle: (s) => {
    worldsOn = s.isActive;
    playWorld(focused);
    if (worldsOn) {
      retype($('#drum-tag'), SERVICES[focused].tagline);
      cue?.reached();
      trackOnce('sc02_reached', { ms: since() });
    }
  },
});
// settle on the nearest word when the wheel stops
let snapTimer;
let picking = false;
let pickedEl = null;
lenis.on('scroll', () => {
  clearTimeout(snapTimer);
  snapTimer = setTimeout(() => {
    if (!worldsST.isActive || picking || reduced) return;
    const target = Math.round(worldsST.progress * (n - 1)) / (n - 1);
    const y = worldsST.start + target * (worldsST.end - worldsST.start);
    if (Math.abs(y - lenis.scroll) > 2) lenis.scrollTo(y, { duration: 0.8 });
  }, 170);
});

function pickWorld(i, el) {
  if (picking) return;
  if (!reduced && Math.abs(i - drum.center) > 0.5) {
    lenis.scrollTo(worldsST.start + (i / (n - 1)) * (worldsST.end - worldsST.start), { duration: 1 });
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
  gsap.set('.drum__word', { clearProps: 'transform' });
  gsap.set('.drum__meta, .wwd__head', { opacity: 1 });
  drum.render();
  lenis.start();
});

// ---------- the sphere's tools: filter by sector, look left / right without dragging ----------
const chipsEl = $('#work-filter');
chipsEl.innerHTML = FILTERS.map((f, i) => `<button type="button" class="filter-chip${i ? '' : ' is-on'}" data-filter="${f.key}" aria-pressed="${i ? 'false' : 'true'}">${f.label}</button>`).join('');
chipsEl.addEventListener('click', (e) => {
  const b = e.target.closest('[data-filter]');
  if (!b) return;
  const key = b.dataset.filter;
  chipsEl.querySelectorAll('[data-filter]').forEach((c) => { const on = c === b; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', String(on)); });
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
    playWorld(focused);
  },
});

// ---------- SC 03 / 04 ----------
typeOnScroll($('#craft'));
typeOnScroll($('#contact'));
fadeOnScroll($('#craft'));
fadeOnScroll($('#contact'));
const ba = $('#craft .ba');
if (ba) initSlider(ba, ba.dataset.src);
gsap.from('.step', { y: 40, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.12, scrollTrigger: { trigger: '.steps', start: 'top 86%', once: true } });
gsap.from('.clients li', { y: 24, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.06, scrollTrigger: { trigger: '.clients', start: 'top 85%', once: true } });
gsap.from('.form', { y: 40, opacity: 0, duration: 1.2, ease: 'power3.out', scrollTrigger: { trigger: '.form', start: 'top 88%', once: true } });

// ---------- go ----------
document.fonts.ready.then(() => {
  ScrollTrigger.refresh();
  dock.measure();
  if (location.hash) {
    const el = document.querySelector(location.hash);
    if (el) lenis.scrollTo(el, { immediate: true });
  }
});
intro();

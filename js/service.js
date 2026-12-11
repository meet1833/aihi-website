// A service world: arrive by pulling back out of its title, read the world, see the proof, move to the next.
import { zoomInto, zoomOutOf, resetZoom, takeEntry } from './zoom.js';
import { Collaborators, typeOnScroll, fadeOnScroll, whenReady } from './text.js';
import { initDock } from './dock.js';
import { $, reduced, mobile, initScroll, initReel, initMotion, autoHideHeader } from './ui.js';
import { track } from './track.js';
import { SERVICES } from './data.js';
import { initSlider } from './slider.js';
import { riseLines, slugClapper, magnetic, parallax } from './motion.js';

const html = document.documentElement;
const s = SERVICES.find((x) => x.slug === document.body.dataset.slug) || SERVICES[0];
const lenis = initScroll();
// the dock names this page's own scenes: "SC 01 Ad films · 1/4 · Next: What it is"
const dock = initDock({ lenis, onJump: (why) => track('dock_jump', { why, world: s.slug }) });
initReel({ lenis, service: s.slug });
// the logo steps out of the way while reading down (it used to sit on top of the headings)
autoHideHeader(lenis);
try { sessionStorage.setItem('aihi-world', s.slug); } catch (e) { /* private mode */ }
track('world_view', { world: s.slug });

const enter = takeEntry();

const video = $('#svc-video');
const canPlay = () => video && !reduced && !(mobile && !s.vertical) && !motion?.paused;
let motion = null;
motion = initMotion({ onChange: (paused) => { if (!video) return; if (paused) video.pause(); else if (canPlay()) video.play().catch(() => {}); } });
if (canPlay()) video.play().catch(() => {});
$('.dock__cta')?.addEventListener('click', () => track('brief_click', { from: 'dock', world: s.slug }));

// the world's name and its line are typed in by the three writers
function heroIn() {
  gsap.set('.svc-title, .svc-tag', { visibility: 'visible', animation: 'none' });
  // phones: the title is typed in under 600 ms, then the line under it
  const fx = new Collaborators($('.svc-title'));
  const title = fx.play();
  const t = title ? Math.min(title.duration(), 0.6) : 0;
  if (title && title.duration() > 0.6) title.timeScale(title.duration() / 0.6);
  // a slow phone that still shows only a caret after a second gets the title set plainly
  if (title) setTimeout(() => { if (title.progress() < 0.2) fx.show(); }, 1000);
  new Collaborators($('.svc-tag')).play({ delay: t + 0.1 });
}

async function arrive() {
  await whenReady(() => {});
  ScrollTrigger.refresh();
  dock?.measure();
  if (enter && html.classList.contains('is-entering') && !reduced) {
    // we arrive inside the title's colour and pull back out of its letters
    gsap.set('.svc-title, .svc-tag', { visibility: 'visible', animation: 'none' });
    zoomOutOf($('.svc-title'));
    setTimeout(() => $('.svc-title').classList.add('is-typed'), 700);
    new Collaborators($('.svc-tag')).play({ delay: 0.45 });
  } else {
    html.classList.remove('is-entering');
    heroIn();
  }
  dock?.show();
}

typeOnScroll($('main'));
fadeOnScroll($('main'));
// v3 motion (final.md §4): the slug clapper (not on the hero, which is there at first paint), line rises,
// the brief button's pull, and the hero film drifting as it scrolls away
slugClapper($('main'), { skip: '.svc-hero' });
whenReady(() => riseLines($('main'), '.svc-points li > span:last-child'));
magnetic();
parallax([
  { el: '.svc-hero__media', trigger: '.svc-hero', from: { yPercent: 0 }, to: { yPercent: 12 }, start: 'top top', end: 'bottom top', settle: true },
  { el: '.ba canvas', trigger: '.ba', from: { scale: 1.08 }, to: { scale: 1 }, start: 'top 90%', end: 'top 40%', settle: true },
]);

const ba = $('.ba');
if (ba) initSlider(ba, ba.dataset.src);

const next = $('#next-world');
next?.addEventListener('click', (e) => {
  e.preventDefault();
  lenis.stop();
  zoomInto(next, { href: next.href, accent: next.dataset.accent });
});

addEventListener('pageshow', (e) => {
  if (!e.persisted) return;
  resetZoom(next);
  lenis.start();
});

arrive();

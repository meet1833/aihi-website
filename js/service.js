// A service world: arrive by pulling back out of its title, read the world, see the proof, move to the next.
import { zoomInto, zoomOutOf, resetZoom, takeEntry } from './zoom.js';
import { Collaborators, typeOnScroll, fadeOnScroll, whenReady } from './text.js';
import { initDock } from './dock.js';
import { $, reduced, mobile, initScroll, initReel, initMotion, autoHideHeader } from './ui.js';
import { track } from './track.js';
import { SERVICES } from './data.js';
import { initSlider } from './slider.js';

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
  gsap.set('.svc-hero__copy', { visibility: 'visible', animation: 'none' });
  new Collaborators($('.svc-title')).play();
  new Collaborators($('.svc-tag')).play({ delay: 0.7 });
  gsap.from('.svc-hero [data-fade]', { opacity: 0, y: 18, duration: 1.2, ease: 'power3.out', stagger: 0.12, delay: 0.2 });
}

async function arrive() {
  await whenReady(() => {});
  ScrollTrigger.refresh();
  dock.measure();
  if (enter && html.classList.contains('is-entering') && !reduced) {
    // we arrive inside the title's colour and pull back out of its letters
    gsap.set('.svc-hero__copy', { visibility: 'visible', animation: 'none' });
    zoomOutOf($('.svc-title'));
    new Collaborators($('.svc-tag')).play({ delay: 0.45 });
    gsap.from('.svc-hero [data-fade]', { opacity: 0, y: 18, duration: 1, ease: 'power3.out', stagger: 0.1, delay: 0.35 });
  } else {
    html.classList.remove('is-entering');
    heroIn();
  }
  dock.show();
}

typeOnScroll($('main'));
fadeOnScroll($('main'));
gsap.utils.toArray('.svc-points li').forEach((li, i) => {
  gsap.from(li, { x: 30, opacity: 0, duration: 1, ease: 'power3.out', delay: i * 0.08, scrollTrigger: { trigger: li, start: 'top 90%', once: true } });
});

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

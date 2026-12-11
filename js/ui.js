// Shared pieces for every page: smooth scroll, the reel, the brief form, "Pause motion", the header.
import Lenis from 'lenis';
import { CONFIG, SERVICES } from './data.js';
import { track, trackOnce } from './track.js';
import { url } from './base.js';

export const $ = (s, r = document) => r.querySelector(s);
export const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const mobile = matchMedia('(max-width: 760px), (pointer: coarse)').matches;
const store = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v); } catch (e) { return null; } };

export function initScroll() {
  gsap.registerPlugin(ScrollTrigger, SplitText);
  // v3: a tighter glide (lerp .085 took ~590 ms to settle and read as lag; .12 settles in ~415 ms)
  const lenis = new Lenis({ lerp: 0.12, wheelMultiplier: 1, anchors: false });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

// The logo steps out of the way while you read down the page and comes back as soon as you scroll up,
// so it never sits on top of a heading (Rawan council: the service-page collision).
export function autoHideHeader(lenis, { after = 140 } = {}) {
  const html = document.documentElement;
  const limit = typeof after === 'function' ? after : () => after;
  let lastY = 0;
  lenis.on('scroll', ({ scroll }) => {
    const dy = scroll - lastY;
    if (Math.abs(dy) < 4) return;
    html.classList.toggle('head-away', dy > 0 && scroll > limit());
    lastY = scroll;
  });
}

// "Pause motion" (WCAG 2.2.2): stops the sphere turning, and the looping films.
// Remembered for the visit. onChange(paused) lets each page stop its own moving parts.
export function initMotion({ onChange } = {}) {
  const btn = $('#dock-pause');
  const html = document.documentElement;
  // with no pause button on the page, nothing may stay paused from an earlier visit
  let paused = btn ? store('aihi-paused') === '1' : false;
  function apply() {
    html.classList.toggle('is-paused', paused);
    if (btn) {
      btn.setAttribute('aria-pressed', String(paused));
      btn.setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion');
      btn.title = paused ? 'Play motion' : 'Pause motion';
    }
    onChange?.(paused);
  }
  btn?.addEventListener('click', () => {
    paused = !paused;
    store('aihi-paused', paused ? '1' : '0');
    track('motion_toggle', { paused });
    apply();
  });
  apply();
  return { get paused() { return paused; } };
}

const waText = (film) => film
  ? `Hi AIHI — I saw ${film} on your site. We'd like something like it.`
  : 'Hi AIHI — I have a brief.';
export const waLink = (film) => `https://wa.me/${CONFIG.whatsapp}?text=${encodeURIComponent(waText(film))}`;

// The film player. On its way out it offers the two things a buyer does next:
// brief us on something like this film, or WhatsApp us about it (both pre-filled with the film).
export function initReel({ lenis, onOpen, onClose, service } = {}) {
  const dlg = $('#reel');
  const v = $('#reel-video');
  const title = $('#reel-title');
  if (!dlg) return { open() {} };
  const brief = $('#reel-brief');
  const wa = $('#reel-wa');
  const src = url(mobile ? 'media/reel-720.mp4' : 'media/reel-1080.mp4');
  let film = '';
  function open(label) {
    film = label || '';
    title.textContent = label ? `Showreel · includes ${label}` : 'Showreel · 60s';
    if (wa) wa.href = waLink(film);
    if (brief) {
      brief.textContent = film ? 'Brief us on something like this' : 'Send us a brief';
      const q = new URLSearchParams();
      if (service) q.set('service', service);
      if (film) q.set('like', film);
      brief.href = `${url('')}${q.toString() ? `?${q}` : ''}#contact`;
    }
    if (!v.getAttribute('src')) v.src = src;
    dlg.showModal();
    lenis?.stop();
    onOpen?.();
    v.currentTime = 0;
    v.play().catch(() => track('video_fail', { what: 'reel' }));
  }
  dlg.addEventListener('close', () => { v.pause(); lenis?.start(); onClose?.(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  v.addEventListener('ended', () => dlg.classList.add('is-ended'));
  v.addEventListener('play', () => dlg.classList.remove('is-ended'));
  brief?.addEventListener('click', (e) => {
    track('like_this_click', { film: film || 'showreel' });
    // on the home page the form is right here: fill it in and glide down to it
    if ($('#brief')) {
      e.preventDefault();
      dlg.close();
      prefillBrief({ film, service });
      // the player's close event comes a moment later, so start the scroll again ourselves
      if (lenis) { lenis.start(); lenis.scrollTo('#contact', { duration: reduced ? 0 : 1.6, immediate: reduced, force: true, lock: true }); }
      else $('#contact').scrollIntoView();
    }
  });
  wa?.addEventListener('click', () => track('whatsapp_click', { where: 'player', film: film || 'showreel' }));
  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-reel]')) { e.preventDefault(); open(); track('reel_open', { from: 'button' }); }
    if (e.target.closest('[data-reel-close]')) dlg.close();
  });
  return { open };
}

// Fill in what we already know: the film they asked about, the world they came from.
export function prefillBrief({ film, service } = {}) {
  const form = $('#brief');
  if (!form) return;
  if (service) {
    const word = SERVICES.find((s) => s.slug === service)?.word;
    const box = word && form.querySelector(`input[name=services][value="${CSS.escape(word)}"]`);
    if (box) box.checked = true;
  }
  if (film && !form.message.value.includes(film)) {
    form.message.value = `Something like ${film}. ${form.message.value}`.trim();
  }
}

export function initForm() {
  const form = $('#brief');
  if (!form) return;
  const chips = $('#f-services');
  const q = new URLSearchParams(location.search);
  SERVICES.map((s) => s.word).concat('Not sure yet').forEach((word) => {
    const l = document.createElement('label');
    l.className = 'chip';
    l.innerHTML = `<input type="checkbox" name="services" value="${word}"><span>${word}</span>`;
    chips.appendChild(l);
  });
  // ?service= from a world page's "Send a brief", else the last world they opened this visit
  prefillBrief({ service: q.get('service') || store('aihi-world'), film: q.get('like') });
  $('#reply-promise').textContent = CONFIG.replyPromise;
  $('#wa-link').href = waLink();
  $('#wa-link').addEventListener('click', () => track('whatsapp_click', { where: 'contact' }));
  $('#mail-link').href = `mailto:${CONFIG.email}?subject=${encodeURIComponent('A brief for AIHI')}`;
  form.addEventListener('focusin', () => trackOnce('brief_start'));

  const status = $('#form-status');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (form.website.value) return; // bot
    let ok = true;
    ['name', 'company', 'contact'].forEach((n) => {
      const f = form[n];
      const bad = !f.value.trim();
      f.setAttribute('aria-invalid', bad ? 'true' : 'false');
      if (bad && ok) { f.focus(); ok = false; }
    });
    if (!ok) { status.textContent = 'We need your name, brand and a way to reach you.'; return; }
    const services = [...form.querySelectorAll('input[name=services]:checked')].map((i) => i.value).join(', ') || 'Not sure yet';
    track('brief_submit', { services });
    const body = [
      `Name: ${form.name.value}`, `Brand: ${form.company.value}`, `Contact: ${form.contact.value}`,
      `Making: ${services}`, `Budget: ${form.budget.value || 'Not sure yet'}`, `Needed by: ${form.date.value || '—'}`,
      '', form.message.value,
    ].join('\n');
    // TODO(owner): swap for a real form endpoint (Cloudflare Pages Function or Formspree) before launch.
    location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(`Brief: ${form.company.value}`)}&body=${encodeURIComponent(body)}`;
    status.textContent = 'Opening your email app — or WhatsApp us if that’s easier.';
  });
}

export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}

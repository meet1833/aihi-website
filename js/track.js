// One place for analytics events (see MEASURE.md for what each one is for and the targets).
// Sends to whichever tool the live site loads — Plausible, Umami or GA4 — and nothing personal.
// On localhost the events are also printed to the console, so they can be checked while building.
const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const once = new Set();

export function track(name, props = {}) {
  try {
    if (window.plausible) window.plausible(name, { props });
    else if (window.umami?.track) window.umami.track(name, props);
    else if (window.gtag) window.gtag('event', name, props);
    (window.dataLayer ||= []).push({ event: name, ...props });
    if (local) console.debug('[track]', name, props);
  } catch (e) { /* analytics must never break the page */ }
}

// for "first time this visit" events: first drag, first scroll, brief started…
export function trackOnce(name, props) {
  if (once.has(name)) return;
  once.add(name);
  track(name, props);
}

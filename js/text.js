// Text motion: "Collaborators", no. 11 of Codrops' Text Character Animations
// (github.com/codrops/TextCharacterAnimations, MIT licence), adapted for this site.
// The old rise-from-a-mask and word swap are archived in _old/text-rise.js.
//
// Three people write the text together, at once, as in a shared document. Each has a caret in
// their own colour with a small flag on top, and takes different lines: the first, fourth and so
// on for the first person, the second and fifth for the next. A single line is split between them
// at its words. Each types at their own uneven pace, with the odd pause between words; their fresh
// letters show in their colour and fade to the text's. When someone finishes a line, their caret
// glides over to the next one they're writing. Once they're done, their caret blinks and goes.
//
// Here the three writers wear the studio's sindoor, neel and marigold.
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

const settings = {
  // the people writing: when each starts, how fast they type (as a share of the pace), their colour
  people: [
    { start: 0, speed: 1, color: '#ff4a2b' },
    { start: 0.12, speed: 1.15, color: '#4d8dff' },
    { start: 0.24, speed: 0.9, color: '#ffad1f' },
  ],
  // seconds per letter, quicker on small text and slower on big text; in between for sizes in between (px)
  small: { size: 20, letter: 0.026 },
  big: { size: 80, letter: 0.075 },
  // how much a key can come early or late, as a share of a letter's time
  jitter: 0.35,
  // the longest pause between two words, in letters
  pause: 2,
  // seconds a caret takes to glide to its next line
  move: 0.4,
  // seconds a fresh letter keeps its writer's colour before fading
  fresh: 0.12,
  // seconds a caret is off, then on, as it blinks once done, and takes to go
  blink: 0.16,
  fade: 0.25,
};

// Where a caret sits: before or after a character, by its index among all the characters
const before = (index) => index * 2;
const after = (index) => index * 2 + 1;
const sum = (list) => list.reduce((a, n) => a + n, 0);

// every effect alive on the page, measured again whenever the layout changes
const live = new Set();
let listening = false;

export class Collaborators {
  chars = [];
  runs = [];
  people = [];
  spots = [];
  timeline = null;

  constructor(el) {
    // marks the element, so the effect's styles apply to it and nothing else
    el.dataset.effect = 'collaborators';
    this.el = el;
    this.fitCarets();
    this.split = SplitText.create(el, { type: 'words,chars', wordsClass: 'ty-w', charsClass: 'ty-ch' });

    // The text's lines as it wraps now: its words, grouped by the row they sit on
    const lines = [];
    let top = -Infinity;
    this.split.words.forEach((word) => {
      const rect = word.getBoundingClientRect();
      const chars = this.split.chars.filter((ch) => word.contains(ch));
      if (!chars.length) return;
      if (!lines.length || rect.top > top + rect.height * 0.5) {
        lines.push({ start: this.chars.length, words: [] });
        top = rect.top;
      }
      lines[lines.length - 1].words.push(chars.length);
      this.chars.push(...chars);
    });

    // One run per line; with fewer lines than people, the lines are split at their words
    const count = settings.people.length;
    lines.forEach((line) => {
      const parts = lines.length >= count ? 1 : Math.min(line.words.length, Math.ceil(count / lines.length));
      const total = sum(line.words);
      let start = line.start;
      let words = [];
      line.words.forEach((length, index) => {
        words.push(length);
        const written = start - line.start + sum(words);
        const isLast = index === line.words.length - 1;
        if (isLast || written >= (total * (this.runs.filter((run) => run.line === line).length + 1)) / parts) {
          this.runs.push({ line, start, words });
          start += sum(words);
          words = [];
        }
      });
    });

    // The people, each with a caret, taking the runs in turn
    this.layer = document.createElement('div');
    this.layer.className = 'ty-carets';
    this.layer.setAttribute('aria-hidden', 'true');
    this.people = settings.people
      .map((person, index) => {
        const caret = document.createElement('span');
        caret.className = 'ty-caret';
        caret.style.setProperty('--person', person.color);
        caret.innerHTML = '<span class="ty-caret__bar"><span class="ty-caret__flag"></span></span>';
        this.layer.append(caret);
        return { ...person, index, caret, runs: this.runs.filter((run, i) => i % count === index), spot: 0 };
      })
      .filter((person) => person.runs.length);
    el.append(this.layer);

    live.add(this);
    if (!listening) {
      listening = true;
      ScrollTrigger.addEventListener('refresh', () => live.forEach((fx) => fx.refresh()));
    }
    this.reset();
  }

  // The carets reach as high and as low as the text's own letters do in its font
  fitCarets() {
    const style = getComputedStyle(this.el);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${style.fontStyle} ${style.fontWeight} 100px ${style.fontFamily}`;
    const m = ctx.measureText(this.el.textContent.replace(/\s+/g, ' ').trim());
    const ascent = m.actualBoundingBoxAscent / 100;
    const descent = m.actualBoundingBoxDescent / 100;
    if (ascent > 0) this.el.style.setProperty('--caret-ascent', `${ascent}em`);
    this.el.style.setProperty('--caret-descent', `${Math.max(0, descent)}em`);
  }

  // Measures where a caret can sit, before and after each character
  measure() {
    const box = this.el.getBoundingClientRect();
    this.spots = this.chars.flatMap((ch) => {
      const r = ch.getBoundingClientRect();
      const y = r.top - box.top;
      return [{ x: r.left - box.left, y }, { x: r.right - box.left, y }];
    });
  }

  place(person, spot) {
    const { x, y } = this.spots[spot] ?? { x: 0, y: 0 };
    person.spot = spot;
    gsap.set(person.caret, { x, y });
  }

  refresh() {
    this.measure();
    this.people.forEach((person) => this.place(person, person.spot));
  }

  play({ delay = 0 } = {}) {
    if (reduced) { this.show(); return null; }
    this.reset();
    this.measure();
    const em = parseFloat(getComputedStyle(this.el).fontSize);
    const { small, big } = settings;
    const letter = gsap.utils.mapRange(small.size, big.size, small.letter, big.letter, gsap.utils.clamp(small.size, big.size, em));
    const vary = gsap.utils.random(1 - settings.jitter, 1 + settings.jitter, true);
    this.el.classList.remove('is-typed');
    this.timeline = gsap.timeline({ delay, onComplete: () => this.el.classList.add('is-typed') });

    this.people.forEach((person) => {
      const key = letter / person.speed;
      let time = person.start;
      this.place(person, before(person.runs[0].start));
      this.timeline.set(person.caret, { autoAlpha: 1 }, time);

      person.runs.forEach((run, runIndex) => {
        // the caret glides to the start of its next run
        if (runIndex > 0) {
          const spot = before(run.start);
          this.timeline.to(person.caret, {
            x: () => this.spots[spot].x,
            y: () => this.spots[spot].y,
            duration: settings.move,
            ease: 'power3.inOut',
            onStart: () => { person.spot = spot; },
          }, time);
          time += settings.move;
        }
        // and types it, word by word, with the odd pause between words
        let index = run.start;
        run.words.forEach((length, wordIndex) => {
          if (wordIndex > 0) time += key * (1 + Math.random() * settings.pause);
          for (let i = 0; i < length; i++, index++) {
            const ch = this.chars[index];
            const spot = after(index);
            time += key * vary();
            this.timeline
              .call(() => {
                ch.style.setProperty('--person', person.color);
                ch.style.opacity = 1;
                ch.classList.add('is-fresh');
                this.place(person, spot);
              }, null, time)
              .call(() => ch.classList.remove('is-fresh'), null, time + settings.fresh);
          }
        });
      });

      // done: the caret blinks once and goes
      this.timeline
        .set(person.caret, { opacity: 0 }, time + settings.blink)
        .set(person.caret, { opacity: 1 }, time + settings.blink * 2)
        .to(person.caret, { autoAlpha: 0, duration: settings.fade, ease: 'power1.inOut' }, time + settings.blink * 3);
    });
    return this.timeline;
  }

  reset() {
    this.timeline?.kill();
    this.el.classList.remove('is-typed');
    this.chars.forEach((ch) => { ch.classList.remove('is-fresh'); ch.style.opacity = ''; });
    this.people.forEach((person) => gsap.set(person.caret, { autoAlpha: 0 }));
  }

  // The whole text at once, for reduced motion
  show() {
    this.timeline?.kill();
    this.el.classList.add('is-typed');
    this.chars.forEach((ch) => { ch.classList.remove('is-fresh'); ch.style.opacity = 1; });
    this.people.forEach((person) => gsap.set(person.caret, { autoAlpha: 0 }));
  }

  destroy() {
    this.timeline?.kill();
    live.delete(this);
    this.layer.remove();
    this.split.revert();
    delete this.el.dataset.effect;
  }
}

// Layout is only right once the fonts are in
const ready = document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(r)));
export const whenReady = (fn) => ready.then(fn);

// Every [data-type] block in root plays as it comes up the screen (its top a fifth of the way up),
// and again only once it has left the screen and come back; a click plays it any time.
// Blocks marked data-type-manual are played by the page itself.
export function typeOnScroll(root = document) {
  const els = [...root.querySelectorAll('[data-type]:not([data-type-manual])')];
  return ready.then(() => els.map((el) => {
    const fx = new Collaborators(el);
    if (reduced) { fx.show(); return fx; }
    let armed = true;
    fx.replay = () => { armed = false; fx.play(); };
    const playIfArmed = () => { if (armed) fx.replay(); };
    const rearm = () => { armed = true; fx.reset(); };
    const zone = ScrollTrigger.create({ trigger: el, start: 'top 80%', end: 'bottom 35%', onEnter: playIfArmed, onEnterBack: playIfArmed });
    if (zone.isActive) playIfArmed();
    ScrollTrigger.create({ trigger: el, start: 'top bottom', end: 'bottom top', onLeave: rearm, onLeaveBack: rearm });
    el.addEventListener('click', fx.replay);
    return fx;
  }));
}

// Swaps an element's text, typed in when animate is on, set plainly when it's off
const typed = new WeakMap();
export function retype(el, text, { animate = true } = {}) {
  typed.get(el)?.destroy();
  typed.delete(el);
  el.textContent = text;
  if (!animate || reduced) return null;
  const fx = new Collaborators(el);
  typed.set(el, fx);
  fx.play();
  return fx;
}

// Plain fade-up for blocks that aren't typed
export function fadeOnScroll(root = document) {
  root.querySelectorAll('[data-fade-scroll]').forEach((el) => {
    gsap.from(el, { opacity: 0, y: 18, duration: 1.1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 85%', once: true } });
  });
}

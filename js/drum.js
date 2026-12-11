// "Pick a world": the service words sit on a turning drum, scrolled like the text in
// Codrops' Cloth Carousel — sharp in the centre, blurring, fading and splitting
// into colour fringes as they roll away. They fly together from scattered when the scene opens.
// v3 (Rawan role team, final.md §2.6): each word is drawn twice, once sharp in its world's colour and
// once already blurred (with its fringes), stacked in one cell. Turning the drum only moves each row and
// crossfades the two, so the blur is painted once and cached instead of re-blurred on every scroll frame.
import { url } from './base.js';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const STEP = 0.44; // radians between words

export class Drum {
  constructor(list, services, { onFocus, onPick } = {}) {
    this.list = list;
    this.services = services;
    this.onFocus = onFocus;
    this.onPick = onPick;
    this.center = 0;
    this.nudge = 0; // a small extra turn, for the one-time "this turns" hint
    this.assemble = reduced ? 1 : 0;
    this.exit = 0;
    this.exitIndex = -1;
    this.focused = -1;

    this.items = services.map((s, i) => {
      const li = document.createElement('li');
      li.className = 'drum__item';
      li.style.setProperty('--wc', s.accent);
      const cell = document.createElement('div');
      cell.className = 'drum__cell';
      const a = document.createElement('a');
      a.className = `drum__word f-${s.font}`;
      a.href = url(`services/${s.slug}/`);
      a.textContent = s.word;
      a.dataset.i = i;
      a.addEventListener('click', (e) => { e.preventDefault(); this.onPick?.(i, a); });
      a.addEventListener('pointerenter', () => { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = a.href; document.head.appendChild(l); }, { once: true });
      // the soft twin: the wrapper fades (and is the promoted layer), the span inside holds the fixed blur
      const soft = document.createElement('span');
      soft.className = 'drum__soft';
      soft.setAttribute('aria-hidden', 'true');
      const blur = document.createElement('span');
      blur.className = `drum__blur f-${s.font}`;
      blur.textContent = s.word;
      soft.appendChild(blur);
      cell.append(a, soft);
      li.appendChild(cell);
      list.appendChild(li);
      const rnd = (k) => (Math.sin((i + 1) * 99.13 * k) * 43758.5453) % 1;
      return {
        li, a, soft,
        scatter: { x: rnd(1) * 70, y: rnd(2) * 60, z: -600 - Math.abs(rnd(3)) * 900, rz: rnd(4) * 40, ry: rnd(5) * 70 },
        last: { t: '', a: '', s: '', v: '' },
      };
    });
    this.resize();
    addEventListener('resize', () => { this.resize(); this.render(); });
    this.render();
  }

  resize() {
    const fs = Math.min(innerWidth * 0.115, 212);
    this.radius = (fs * 1.12) / (2 * Math.sin(STEP / 2));
  }

  setCenter(c) { this.center = c; this.render(); }
  setAssemble(v) { this.assemble = v; this.render(); }

  render() {
    const R = this.radius;
    const asm = this.assemble;
    const k = 1 - asm;
    const c = this.center + this.nudge;
    this.items.forEach((it, i) => {
      const d = i - c;
      const ang = d * STEP;
      const ad = Math.abs(d);
      let y = Math.sin(ang) * R;
      let z = (Math.cos(ang) - 1) * R;
      const rx = -ang;
      const sc = it.scatter;
      const x = sc.x * k * innerWidth / 100;
      y += sc.y * k * innerHeight / 100;
      z += sc.z * k;
      const ry = sc.ry * k;
      const rz = sc.rz * k;
      // leaving: every word but the picked one falls away
      const leaving = this.exitIndex >= 0 && i !== this.exitIndex;
      if (leaving) {
        z -= this.exit * 700;
        y += Math.sign(d || 1) * this.exit * innerHeight * 0.35;
      }
      // phones show the centre word and one either side; desktops see further round the drum
      const visible = coarse ? ad <= 1.6 : Math.abs(ang) < 1.45;
      // per frame: one transform and two opacities, nothing that repaints
      const t = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) rotateX(${rx.toFixed(4)}rad) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg)`;
      const near = Math.max(0, 1 - ad * 1.6) * asm;
      const op = Math.max(0, 1 - ad * 0.55) * Math.min(1, asm * 1.4) * (leaving ? 1 - this.exit : 1);
      const aOp = (reduced ? op : op * near).toFixed(3);
      const sOp = (reduced ? 0 : op * (1 - near) * 0.85).toFixed(3);
      const v = visible ? '' : 'hidden';
      const L = it.last;
      if (L.t !== t) { it.li.style.transform = t; L.t = t; }
      if (L.a !== aOp) { it.a.style.opacity = aOp; L.a = aOp; }
      if (L.s !== sOp) { it.soft.style.opacity = sOp; L.s = sOp; }
      if (L.v !== v) { it.li.style.visibility = v; L.v = v; }
      it.a.tabIndex = ad < 0.5 ? 0 : -1;
      // only words you can actually see take a click (a faded one must not sit over a visible one)
      // (the list itself takes no clicks: words turned away sit behind its plane in 3D and it would swallow them)
      const pe = visible && !leaving && asm > 0.6 && ad < 1.25 ? 'auto' : 'none';
      if (L.p !== pe) { it.li.style.pointerEvents = pe; L.p = pe; }
    });
    const f = Math.max(0, Math.min(this.items.length - 1, Math.round(this.center)));
    if (f !== this.focused) { this.focused = f; this.onFocus?.(f); }
  }
}

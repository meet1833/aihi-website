// "Pick a world": the service words sit on a turning drum, scrolled like the text in
// Codrops' Cloth Carousel — sharp in the centre, blurring, fading and splitting
// into colour fringes as they roll away. They fly together from scattered when the scene opens.
import { url } from './base.js';
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STEP = 0.44; // radians between words
const INK = [243, 237, 226];

export class Drum {
  constructor(list, services, { onFocus, onPick } = {}) {
    this.list = list;
    this.services = services;
    this.onFocus = onFocus;
    this.onPick = onPick;
    this.center = 0;
    this.assemble = reduced ? 1 : 0;
    this.exit = 0;
    this.exitIndex = -1;
    this.focused = -1;

    this.items = services.map((s, i) => {
      const li = document.createElement('li');
      li.className = 'drum__item';
      const a = document.createElement('a');
      a.className = `drum__word f-${s.font}`;
      a.href = url(`services/${s.slug}/`);
      a.textContent = s.word;
      a.dataset.i = i;
      a.addEventListener('click', (e) => { e.preventDefault(); this.onPick?.(i, a); });
      a.addEventListener('pointerenter', () => { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = a.href; document.head.appendChild(l); }, { once: true });
      li.appendChild(a);
      list.appendChild(li);
      const rnd = (k) => (Math.sin((i + 1) * 99.13 * k) * 43758.5453) % 1;
      const hex = s.accent.replace('#', '');
      return {
        li, a, rgb: [0, 2, 4].map((o) => parseInt(hex.slice(o, o + 2), 16)),
        scatter: { x: rnd(1) * 70, y: rnd(2) * 60, z: -600 - Math.abs(rnd(3)) * 900, rz: rnd(4) * 40, ry: rnd(5) * 70 },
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
    this.items.forEach((it, i) => {
      const d = i - this.center;
      const ang = d * STEP;
      const ad = Math.abs(d);
      // on the drum
      let y = Math.sin(ang) * R;
      let z = (Math.cos(ang) - 1) * R;
      let rx = -ang;
      let ry = 0;
      let rz = 0;
      let x = 0;
      // scattered → assembled
      const k = 1 - asm;
      const sc = it.scatter;
      x += sc.x * k * innerWidth / 100;
      y += sc.y * k * innerHeight / 100;
      z += sc.z * k;
      ry += sc.ry * k;
      rz += sc.rz * k;
      // leaving: every word but the picked one falls away
      if (this.exitIndex >= 0 && i !== this.exitIndex) {
        z -= this.exit * 700;
        y += Math.sign(d || 1) * this.exit * innerHeight * 0.35;
      }
      const visible = Math.abs(ang) < 1.45;
      it.li.style.transform = `translate3d(${x}px, ${y}px, ${z}px) rotateX(${rx}rad) rotateY(${ry}deg) rotateZ(${rz}deg)`;
      it.li.style.visibility = visible ? '' : 'hidden';
      let op = Math.max(0, 1 - ad * 0.42) * Math.min(1, asm * 1.4);
      if (this.exitIndex >= 0 && i !== this.exitIndex) op *= 1 - this.exit;
      it.a.style.opacity = op.toFixed(3);
      const blur = reduced ? 0 : Math.min(ad * 6 + k * 14, 18);
      it.a.style.filter = blur > 0.2 ? `blur(${blur.toFixed(1)}px)` : 'none';
      // colour: the word in the centre wears its world's colour, the rest stay paper
      const [r, g, b] = it.rgb;
      const f = (0.3 + 0.7 * Math.max(0, 1 - ad * 1.4)) * Math.min(1, asm * 1.6);
      const mixc = (c, i) => Math.round(INK[i] + (c - INK[i]) * f);
      it.a.style.color = `rgb(${mixc(r, 0)}, ${mixc(g, 1)}, ${mixc(b, 2)})`;
      const fr = reduced ? 0 : Math.min(ad * 6 + k * 10, 14);
      const glow = f > 0.32 ? `0 0 ${(70 * f).toFixed(0)}px rgba(${r}, ${g}, ${b}, ${(0.45 * f).toFixed(2)})` : '';
      const fringe = fr > 0.3 ? `${fr.toFixed(1)}px 0 rgba(${r}, ${g}, ${b}, 0.5), ${(-fr).toFixed(1)}px 0 rgba(255, 255, 255, 0.22)` : '';
      it.a.style.textShadow = [glow, fringe].filter(Boolean).join(', ') || 'none';
      it.a.tabIndex = ad < 0.5 ? 0 : -1;
    });
    const f = Math.max(0, Math.min(this.items.length - 1, Math.round(this.center)));
    if (f !== this.focused) { this.focused = f; this.onFocus?.(f); }
  }
}

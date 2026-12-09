// Before / after: one stacked video (original on top, hybrid below) drawn to a canvas,
// so both sides come from a single decode and can never drift apart.
// Handle to the left shows the hybrid film; drag right to reveal what was really shot.
export function initSlider(root, src) {
  const canvas = root.querySelector('canvas');
  const range = root.querySelector('input[type=range]');
  const line = root.querySelector('.ba__line');
  const knob = root.querySelector('.ba__knob');
  const ctx = canvas.getContext('2d');
  const state = { pos: 0.5 };
  let visible = false;
  let raf = 0;

  const v = document.createElement('video');
  Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
  v.setAttribute('playsinline', '');
  v.src = src;

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
  }

  function place() {
    const pct = `${state.pos * 100}%`;
    line.style.left = pct;
    knob.style.left = pct;
    range.value = String(Math.round(state.pos * 1000));
    range.setAttribute('aria-valuetext', `${Math.round(state.pos * 100)}% original footage`);
  }

  function draw() {
    if (v.readyState < 2) return;
    const cw = canvas.width;
    const ch = canvas.height;
    const w = v.videoWidth;
    const h = v.videoHeight / 2;
    const cut = Math.round(state.pos * cw);
    // right of the line: hybrid (bottom half of the stack)
    ctx.drawImage(v, 0, h, w, h, 0, 0, cw, ch);
    // left of the line: what was shot (top half)
    if (cut > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, cut, ch);
      ctx.clip();
      ctx.drawImage(v, 0, 0, w, h, 0, 0, cw, ch);
      ctx.restore();
    }
  }

  function loop() {
    draw();
    raf = visible ? requestAnimationFrame(loop) : 0;
  }

  range.addEventListener('input', () => { state.pos = Number(range.value) / 1000; place(); draw(); });

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) {
      v.play().catch(() => {});
      if (!raf) loop();
    } else {
      v.pause();
    }
  }, { threshold: 0.05 }).observe(root);

  // a gentle hint the first time it comes into view
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.timeline({ scrollTrigger: { trigger: root, start: 'top 70%', once: true }, onUpdate: () => { place(); draw(); } })
      .to(state, { pos: 0.22, duration: 0.9, ease: 'power3.inOut' })
      .to(state, { pos: 0.78, duration: 1.2, ease: 'power3.inOut' })
      .to(state, { pos: 0.5, duration: 0.9, ease: 'power3.inOut' });
  }

  addEventListener('resize', () => { size(); draw(); });
  size();
  place();
}

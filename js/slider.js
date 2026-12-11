// Before / after: one stacked video (original on top, hybrid below) drawn to a canvas,
// so both sides come from a single decode and can never drift apart.
// Handle to the left shows the hybrid film; drag right to reveal what was really shot.
// v3: it draws only when the film has a new frame or the line moves (not on every display refresh),
// at a pixel ratio of 1.5 at most; the line and knob move by transform.
export function initSlider(root, src) {
  const canvas = root.querySelector('canvas');
  const range = root.querySelector('input[type=range]');
  const line = root.querySelector('.ba__line');
  const knob = root.querySelector('.ba__knob');
  const ctx = canvas.getContext('2d');
  const state = { pos: 0.5 };
  let visible = false;
  let raf = 0;
  let queued = false;
  let width = 0;

  const v = document.createElement('video');
  Object.assign(v, { muted: true, loop: true, playsInline: true, preload: 'auto' });
  v.setAttribute('playsinline', '');
  v.src = src;

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio, 1.5);
    width = r.width;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
  }

  function place() {
    const x = `${state.pos * width}px`;
    line.style.transform = `translate3d(${x}, 0, 0)`;
    knob.style.transform = `translate3d(${x}, 0, 0) translate(-50%, -50%)`;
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
    if (cut < cw) ctx.drawImage(v, Math.round((cut / cw) * w), h, w - Math.round((cut / cw) * w), h, cut, 0, cw - cut, ch);
    // left of the line: what was shot (top half)
    if (cut > 0) ctx.drawImage(v, 0, 0, Math.round((cut / cw) * w), h, 0, 0, cut, ch);
  }

  // one draw per display frame at most, whatever asked for it
  function request() {
    if (queued) return;
    queued = true;
    raf = requestAnimationFrame(() => { queued = false; draw(); });
  }

  // a new film frame → draw (requestVideoFrameCallback where there is one, else a rAF loop while visible)
  if (v.requestVideoFrameCallback) {
    const onFrame = () => { if (visible) request(); v.requestVideoFrameCallback(onFrame); };
    v.requestVideoFrameCallback(onFrame);
  }
  function loop() {
    draw();
    raf = visible ? requestAnimationFrame(loop) : 0;
  }

  range.addEventListener('input', () => { state.pos = Number(range.value) / 1000; place(); request(); });
  range.addEventListener('pointerdown', () => root.classList.add('is-grab'));
  addEventListener('pointerup', () => root.classList.remove('is-grab'));

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) {
      v.play().catch(() => {});
      if (!v.requestVideoFrameCallback && !raf) loop();
      request();
    } else {
      v.pause();
    }
  }, { threshold: 0.05 }).observe(root);

  // a gentle hint the first time it comes into view
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    gsap.timeline({ scrollTrigger: { trigger: root, start: 'top 70%', once: true }, onUpdate: () => { place(); request(); } })
      .to(state, { pos: 0.22, duration: 0.9, ease: 'power3.inOut' })
      .to(state, { pos: 0.78, duration: 1.2, ease: 'power3.inOut' })
      .to(state, { pos: 0.5, duration: 0.9, ease: 'power3.inOut' });
  }

  addEventListener('resize', () => { size(); place(); request(); });
  size();
  place();
}

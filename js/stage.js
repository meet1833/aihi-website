// The stage: one WebGL canvas, one video (a 4x4 atlas of 16 loops, one decode).
// Phase 1: tiles slide left to right in three rows (the reel).
// Phase 2 (scroll): every tile flies onto a sphere (the globe).
// Phase 3 (scroll): the camera moves inside the sphere; drag to look around.
// v2: inside, scrolling dollies the camera forward through the films (state.dolly), tiles can be
// dimmed by a filter (setFilter), and motion can be paused (state.paused).
// Sphere layout and tile maths adapted from Atelier UI's SphereGallery (MIT, whatisjery).
import * as THREE from 'three';
import { url } from './base.js';

const TAU = Math.PI * 2;
const ATLAS = 4;              // 4 x 4 cells
const CELL_ASPECT = 16 / 9;
const ROWS = 9;
const COLUMNS = 12;
const LAT_RANGE = THREE.MathUtils.degToRad(80);
const CAM_OUT = 4.3;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const vertexShader = /* glsl */ `
  uniform float uCurve, uLat, uRadius;
  uniform vec2 uSpan, uFlat;
  varying vec2 vUv;
  varying float vFacing;
  void main() {
    vUv = uv;
    float lonOff = (uv.x - 0.5) * uSpan.x;
    float lat = uLat + (uv.y - 0.5) * uSpan.y;
    vec3 sp = vec3(
      cos(lat) * sin(lonOff),
      sin(lat) * cos(uLat) - cos(lat) * sin(uLat) * cos(lonOff),
      cos(lat) * cos(uLat) * cos(lonOff) + sin(lat) * sin(uLat) - 1.0
    ) * uRadius;
    vec3 fl = vec3(position.xy * uFlat, 0.0);
    vec3 p = mix(fl, sp, uCurve);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec4 uCell;          // atlas offset xy, size zw
  uniform float uAspect, uOpacity, uHover, uBack, uRound, uDim;
  varying vec2 vUv;

  float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    vec2 uv = vUv;
    if (!gl_FrontFacing) uv.x = 1.0 - uv.x;

    // rounded tile mask with a small gap
    vec2 pt = (vUv - 0.5) * vec2(uAspect, 1.0);
    float d = sdRoundBox(pt, vec2(uAspect, 1.0) * 0.5 - 0.035, uRound);
    float aa = fwidth(d);
    float a = smoothstep(aa, -aa, d);
    if (a < 0.01) discard;

    // cover-crop the 16:9 cell into the tile's shape
    vec2 c = uv - 0.5;
    if (uAspect < ${CELL_ASPECT.toFixed(4)}) c.x *= uAspect / ${CELL_ASPECT.toFixed(4)};
    else c.y *= ${CELL_ASPECT.toFixed(4)} / uAspect;
    vec2 cuv = clamp(c + 0.5, 0.004, 0.996);
    vec3 col = texture2D(uMap, uCell.xy + cuv * uCell.zw).rgb;

    col *= 1.0 + uHover * 0.18;
    // filtered out: sink into the dark, drained of most of its colour
    col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uDim * 0.7) * mix(1.0, 0.2, uDim);
    if (!gl_FrontFacing) col *= mix(1.0, 0.22, uBack);
    // pixels pass straight through: no colour-space conversion, so the films keep their own grade
    gl_FragColor = vec4(col, a * uOpacity);
  }
`;

export class Stage {
  constructor(canvas, { mobile = false, onTileClick, onTileHover } = {}) {
    this.canvas = canvas;
    this.mobile = mobile;
    this.onTileClick = onTileClick;
    this.onTileHover = onTileHover;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor('#0c0b09', 1);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.25 : 1.6));
    this.renderer.autoClear = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.stop(); this.lost = true; this.onLost?.(); });

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 50);
    this.camera.position.set(0, 0, CAM_OUT);

    this.state = {
      morph: 0,       // 0 reel, 1 globe
      inside: 0,      // 0 outside, 1 inside
      reveal: 0,      // tiles fade in after the logo dissolves
      spin: 0, tilt: 0, targetSpin: 0, targetTilt: 0,
      time: 0,
      fovBoost: 0,    // extra lens width while the intro flies us in; eases to 0
      dolly: 0,       // 0 centre of the sphere, 1 pushed forward through the films (scroll in SC 01)
      paused: false,  // "Pause motion": no auto-rotation
    };

    this.loadAtlas();
    this.buildTiles();
    this.bindPointer();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.running = false;
    this.visible = true;
  }

  // ---------- atlas: poster first, the video once it really plays ----------
  loadAtlas() {
    const poster = new THREE.TextureLoader().load(url('media/atlas-poster.jpg'));
    poster.colorSpace = THREE.NoColorSpace;
    poster.minFilter = THREE.LinearFilter;
    poster.generateMipmaps = false;
    this.map = { value: poster };

    const v = document.createElement('video');
    v.src = url(this.mobile ? 'media/atlas-720.mp4' : 'media/atlas-1080.mp4');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.preload = 'auto';
    v.crossOrigin = 'anonymous';
    this.video = v;
    v.addEventListener('playing', () => {
      if (this.videoTex) return;
      const t = new THREE.VideoTexture(v);
      t.colorSpace = THREE.NoColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      this.videoTex = t;
      this.map.value = t;
      this.warm = Math.max(this.warm || 0, 2); // upload the films now, not at the first real frame
    }, { once: true });
  }

  // phones keep the still poster on the tiles (battery, data); "Pause motion" stops the films too
  playVideo() {
    if (!this.visible || this.mobile || this.state.paused) return;
    const p = this.video.play();
    // Low Power Mode or autoplay blocked: the poster stays, and the next tap tries again
    if (p) p.catch(() => this.onVideoFail?.());
  }

  // ---------- tiles ----------
  buildTiles() {
    const latSpan = (LAT_RANGE * 2) / ROWS;
    const tiles = [];
    for (let r = 0; r < ROWS; r++) {
      const lat = -LAT_RANGE + (r + 0.5) * latSpan;
      const cosLat = Math.cos(lat);
      const n = Math.max(1, Math.round(COLUMNS * cosLat));
      const lonSpan = TAU / n;
      for (let k = 0; k < n; k++) {
        const lon = (k + (r % 2) / 2) * lonSpan;
        const normal = new THREE.Vector3(cosLat * Math.cos(lon), Math.sin(lat), cosLat * Math.sin(lon));
        // basis: x = screen-right seen from outside, y = north, z = outward
        const north = new THREE.Vector3(-Math.sin(lat) * Math.cos(lon), Math.cos(lat), -Math.sin(lat) * Math.sin(lon));
        const xAxis = new THREE.Vector3().crossVectors(north, normal);
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, north, normal));
        tiles.push({ lat, lon, normal, q, span: new THREE.Vector2(lonSpan, latSpan), size: new THREE.Vector2(lonSpan * cosLat, latSpan) });
      }
    }

    const geometry = new THREE.PlaneGeometry(1, 1, 18, 12);
    this.meshes = tiles.map((t, i) => {
      const cell = i % (ATLAS * ATLAS);
      const cx = cell % ATLAS;
      const cy = Math.floor(cell / ATLAS);
      const material = new THREE.ShaderMaterial({
        vertexShader,
        fragmentShader,
        transparent: true,
        side: THREE.DoubleSide,
        depthWrite: true,
        uniforms: {
          uMap: this.map,
          uCell: { value: new THREE.Vector4(cx / ATLAS, 1 - (cy + 1) / ATLAS, 1 / ATLAS, 1 / ATLAS) },
          uCurve: { value: 0 },
          uLat: { value: t.lat },
          uSpan: { value: t.span },
          uRadius: { value: 1 },
          uFlat: { value: new THREE.Vector2(1, 1) },
          uAspect: { value: CELL_ASPECT },
          uOpacity: { value: 0 },
          uHover: { value: 0 },
          uBack: { value: 1 },
          uRound: { value: 0.06 },
          uDim: { value: 0 },
        },
      });
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      mesh.userData = { ...t, index: i, cell, delay: Math.random() * 0.45, row: i % 3, slot: Math.floor(i / 3), hover: 0, dim: 0, dimT: 0 };
      this.scene.add(mesh);
      return mesh;
    });
    this.perRow = Math.ceil(this.meshes.length / 3);
  }

  // ---------- pointer: drag to spin, tap to open ----------
  bindPointer() {
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const drag = { on: false, x: 0, y: 0, spin: 0, tilt: 0, moved: false, touch: false, t: 0 };
    this.hovered = null;

    const pick = (e) => {
      ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      const hit = ray.intersectObjects(this.meshes, false)[0];
      return hit ? hit.object : null;
    };
    // locked while the intro plays, so the tap that skips it doesn't also open a film
    const interactive = () => this.visible && !this.locked && this.state.morph > 0.98;

    addEventListener('pointerdown', (e) => {
      if (!interactive() || e.target.closest('a,button,input,select,textarea,dialog,.ticket,[data-ui],.dock,.film-list')) return;
      Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, spin: this.state.targetSpin, tilt: this.state.targetTilt, moved: false, touch: e.pointerType === 'touch', t: performance.now() });
      this.onPointer?.(e);
    });
    addEventListener('pointermove', (e) => {
      if (drag.on) {
        const dx = e.clientX - drag.x;
        const dy = e.clientY - drag.y;
        if (!drag.moved && Math.hypot(dx, dy) > (drag.touch ? 10 : 6)) { drag.moved = true; this.onDragStart?.(); }
        const dir = this.state.inside > 0.5 ? -1 : 1;
        this.state.targetSpin = drag.spin + dir * (dx / innerWidth) * Math.PI * 1.4;
        // on phones vertical swipes scroll the page, so only sideways drags look around
        if (!drag.touch) this.state.targetTilt = THREE.MathUtils.clamp(drag.tilt + dir * (dy / innerHeight) * 1.2, -0.6, 0.6);
      }
      if (!interactive() || e.pointerType === 'touch') { this.setHover(null); return; }
      this.setHover(pick(e), e);
    });
    addEventListener('pointercancel', () => { if (drag.on && drag.moved) this.onDragEnd?.(); drag.on = false; });
    addEventListener('pointerup', (e) => {
      const was = drag.on;
      drag.on = false;
      if (was && drag.moved) this.onDragEnd?.();
      if (!was || drag.moved || !interactive()) return;
      // a tap on a phone is short and still: under 10 px and 250 ms
      if (drag.touch && performance.now() - drag.t > 250) return;
      const m = pick(e);
      if (m) this.onTileClick?.(m.userData.cell);
    });
    this.dragging = () => drag.on && drag.moved;
  }

  setHover(mesh, e) {
    if (this.hovered !== mesh) {
      this.hovered = mesh;
      this.canvas.style.cursor = mesh ? 'pointer' : '';
      document.body.style.cursor = mesh ? 'pointer' : '';
    }
    this.onTileHover?.(mesh ? mesh.userData.cell : null, e);
  }

  // ---------- layout ----------
  resize() {
    const w = innerWidth;
    const h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.intro?.resize(w, h);
    const visH = 2 * CAM_OUT * Math.tan(THREE.MathUtils.degToRad(17.5));
    const visW = visH * this.camera.aspect;
    this.reelH = Math.min(visH * 0.24, (visW * 0.62) / CELL_ASPECT);
    this.reelGap = this.reelH * 0.12;
    this.globeR = Math.min(visH * 0.36, visW * 0.4);
    this.render();
  }

  setProgress({ morph, inside }) {
    this.state.morph = clamp01(morph);
    this.state.inside = clamp01(inside);
  }

  layout(dt) {
    const s = this.state;
    const tileH = this.reelH;
    const tileW = tileH * CELL_ASPECT;
    const pitch = tileW + this.reelGap;
    const rowLen = this.perRow * pitch;
    const speed = this.reduced ? 0 : tileW * 0.07; // slow, left to right
    s.time += dt;

    // spin: gentle auto-rotation on the globe, damped toward drag target
    if (!this.reduced && !s.paused && s.morph > 0.5) s.targetSpin += dt * 0.05 * (1 - s.inside * 0.6);
    s.spin = THREE.MathUtils.damp(s.spin, s.targetSpin, 6, dt);
    s.tilt = THREE.MathUtils.damp(s.tilt, s.targetTilt + 0.18 * (1 - s.inside), 6, dt);
    const qSpin = new THREE.Quaternion().setFromEuler(new THREE.Euler(s.tilt, s.spin, 0, 'XYZ'));

    // camera: outside -> centre of the sphere
    const e = easeInOut(s.inside);
    const R = this.globeR;
    // scroll in SC 01 pushes the camera forward through the films ahead, lens narrowing a little
    const dolly = s.dolly * e;
    this.camera.position.z = THREE.MathUtils.lerp(CAM_OUT, 0.0001, e) - dolly * R * 0.62;
    this.camera.fov = THREE.MathUtils.lerp(35, 78, e) + s.fovBoost - dolly * 12;
    this.camera.updateProjectionMatrix();

    const pos = new THREE.Vector3();
    const q = new THREE.Quaternion();
    for (const m of this.meshes) {
      const d = m.userData;
      // reel pose
      const rowY = (1 - d.row) * (tileH + this.reelGap);
      const offset = d.row * pitch * 0.37;
      let x = (d.slot * pitch + offset + s.time * speed * (1 + d.row * 0.18)) % rowLen;
      x = x - rowLen / 2;
      // globe pose
      const sphereQ = qSpin.clone().multiply(d.q);
      const spherePos = d.normal.clone().applyQuaternion(qSpin).multiplyScalar(R);

      const t = smooth(clamp01((s.morph * 1.45 - d.delay) / 1.0));
      pos.set(x, rowY, 0).lerp(spherePos, t);
      // arc toward the camera while flying so tiles don't cut through each other
      pos.z += Math.sin(t * Math.PI) * R * 0.9;
      q.identity().slerp(sphereQ, t);
      m.position.copy(pos);
      m.quaternion.copy(q);

      const u = m.material.uniforms;
      u.uCurve.value = t;
      u.uRadius.value = R;
      u.uFlat.value.set(THREE.MathUtils.lerp(tileW, d.size.x * R, t), THREE.MathUtils.lerp(tileH, d.size.y * R, t));
      u.uAspect.value = THREE.MathUtils.lerp(CELL_ASPECT, d.size.x / d.size.y, t);
      u.uBack.value = 1 - e;
      u.uRound.value = THREE.MathUtils.lerp(0.06, 0.035, t);
      d.hover = THREE.MathUtils.damp(d.hover, this.hovered === m ? 1 : 0, 10, dt);
      u.uHover.value = d.hover * (1 - d.dim);
      d.dim = THREE.MathUtils.damp(d.dim, d.dimT, 7, dt);
      u.uDim.value = d.dim;
      u.uOpacity.value = s.reveal;
    }
  }

  // ---------- filter and look buttons ----------
  // keep(cell) → true for films that stay lit; null lights them all
  setFilter(keep) {
    this.meshes.forEach((m) => { m.userData.dimT = keep && !keep(m.userData.cell) ? 1 : 0; });
  }

  // turn the films by one column (the ◀ ▶ buttons: a way to look around without dragging)
  look(dir) {
    this.state.targetSpin += dir * (TAU / COLUMNS) * 1.5;
  }

  // ---------- intro hook ----------
  setIntro(intro) {
    this.intro = intro;
    intro?.resize(innerWidth, innerHeight);
  }

  // While the intro covers the sphere it isn't drawn at all. To keep its first real frame from
  // stalling (shader compile, geometry and a 1080p texture upload), all of that is done early:
  // the shader compiles off the main thread, then two invisible frames (tile opacity 0) upload the rest.
  async prewarm() {
    try { await this.renderer.compileAsync?.(this.scene, this.camera); } catch (e) { /* compiles on first draw instead */ }
    this.warm = Math.max(this.warm || 0, 2);
  }

  get hidden() { return this.state.reveal <= 0.001 && !this.warm && !this.intro; }

  render() {
    if (this.hidden) {
      if (!this.blank) { this.renderer.clear(); this.blank = true; }
      return;
    }
    this.blank = false;
    this.renderer.clear();
    if (this.state.reveal > 0.001 || this.warm) {
      this.renderer.render(this.scene, this.camera);
      if (this.warm) this.warm--;
    }
    if (this.intro) {
      this.renderer.clearDepth();
      this.renderer.render(this.intro.scene, this.intro.camera);
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    const tick = () => {
      if (!this.running) return;
      const now = performance.now();
      const dt = Math.min((now - this.last) / 1000, 0.05);
      this.last = now;
      if (this.hidden) this.state.time += dt; // nothing to lay out while it can't be seen
      else this.layout(dt);
      this.render();
      this.raf = requestAnimationFrame(tick);
    };
    this.last = performance.now();
    tick();
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  setVisible(v) {
    if (v === this.visible) return;
    this.visible = v;
    this.canvas.classList.toggle('is-hidden', !v);
    if (v) { this.start(); this.playVideo(); }
    else { this.stop(); this.video.pause(); this.setHover(null); }
  }
}

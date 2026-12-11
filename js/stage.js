// The stage: one WebGL canvas, one video (a 4x4 atlas of 16 loops, one decode).
// Phase 1: tiles slide left to right in three rows (the reel).
// Phase 2 (scroll): every tile flies onto a sphere (the globe).
// Phase 3 (scroll): the camera moves inside the sphere; drag to look around.
// v2: inside, scrolling dollies the camera forward through the films (state.dolly), tiles can be
// dimmed by a filter (setFilter), and motion can be paused (state.paused).
// v3 (Rawan role team, llm-council/data/claude-council/aihi-site-v3-roles/final.md):
//  - no MSAA and a lower pixel ratio (the films are 480×270 cells, so more pixels only upsample);
//  - each tile is drawn in one pass, not two (forceSinglePass: from inside every visible tile is a back face);
//  - it draws on demand: every frame while something moves, otherwise at 30 fps for the slow spin;
//  - it runs on GSAP's ticker, after Lenis and ScrollTrigger, so scroll and dolly land in the same frame;
//  - a frame-time governor steps the pixel ratio down (and back up) if frames run late;
//  - the room leans a little toward the mouse, and a drag keeps gliding when you let go.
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
const IDLE_MS = 1000 / 30;    // the slow auto-spin needs no more than 30 frames a second

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => x * x * (3 - 2 * x);
const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

const vertexShader = /* glsl */ `
  uniform float uCurve, uLat, uRadius;
  uniform vec2 uSpan, uFlat;
  varying vec2 vUv;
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
    // hover: the film inside the frame eases in a touch, like a lens pushing in
    c *= 1.0 - uHover * 0.06;
    vec2 cuv = clamp(c + 0.5, 0.004, 0.996);
    vec3 col = texture2D(uMap, uCell.xy + cuv * uCell.zw).rgb;

    col *= 1.0 + uHover * 0.14;
    // filtered out: sink into the dark, drained of most of its colour
    col = mix(col, vec3(dot(col, vec3(0.299, 0.587, 0.114))), uDim * 0.7) * mix(1.0, 0.2, uDim);
    if (!gl_FrontFacing) col *= mix(1.0, 0.22, uBack);
    // a thin paper rim lights up on the hovered film
    float rim = smoothstep(-0.018, -0.004, d) * uHover;
    col = mix(col, vec3(0.953, 0.929, 0.886), rim * 0.85);
    // pixels pass straight through: no colour-space conversion, so the films keep their own grade
    gl_FragColor = vec4(col, a * uOpacity);
  }
`;

export class Stage {
  constructor(canvas, { mobile = false, low = false, onTileClick, onTileHover } = {}) {
    this.canvas = canvas;
    this.mobile = mobile;
    this.onTileClick = onTileClick;
    this.onTileHover = onTileHover;
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setClearColor('#0c0b09', 1);
    this.dprMax = Math.min(devicePixelRatio, mobile || low ? 1 : 1.25);
    this.dpr = this.dprMax;
    this.renderer.setPixelRatio(this.dpr);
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
      dolly: 0,       // (v2, unused)
      dive: 0,        // 0 centre of the sphere, 1 flown into the film nearest the middle of the view (scroll in SC 01)
      paused: false,  // "Pause motion": no auto-rotation
      lookX: 0, lookY: 0, lookTX: 0, lookTY: 0, // the room leans a little toward the mouse (desktop)
    };
    // scratch objects: the frame loop allocates nothing
    this._q = new THREE.Quaternion();
    this._qs = new THREE.Quaternion();
    this._qt = new THREE.Quaternion();
    this._v = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._e = new THREE.Euler(0, 0, 0, 'XYZ');
    this._qc = new THREE.Quaternion();
    this._m4 = new THREE.Matrix4();
    this._up = new THREE.Vector3();
    this._o = new THREE.Vector3();
    this.diveTarget = null;
    this.lastDraw = 0;
    this.prev = { dive: -1, reveal: -1, fov: -1 };

    this.loadAtlas();
    this.buildTiles();
    this.bindPointer();
    this.resize();
    addEventListener('resize', () => this.resize());
    this.last = performance.now();
    this.running = false;
    this.visible = true;
    this.gov = { n: 0, slow: 0, good: 0, ref: 0, warm: [] };
  }

  // ---------- atlas: poster first, the video once it really plays ----------
  loadAtlas() {
    const poster = new THREE.TextureLoader().load(url('media/atlas-poster.jpg'), () => { this.newFrame = true; });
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
      // draw when the film has a new frame (25 fps), not on every display refresh
      if (v.requestVideoFrameCallback) {
        const onFrame = () => { this.newFrame = true; v.requestVideoFrameCallback(onFrame); };
        v.requestVideoFrameCallback(onFrame);
      }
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
        // double-sided but in one pass, not three.js's default two (from inside, every visible tile is a back face)
        side: THREE.DoubleSide,
        forceSinglePass: true,
        depthWrite: false,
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

  // ---------- pointer: drag to spin (it glides on when let go), tap to open, the room leans to the mouse ----------
  bindPointer() {
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const drag = { on: false, x: 0, y: 0, spin: 0, tilt: 0, moved: false, touch: false, t: 0, vx: 0, lx: 0, lt: 0 };
    this.hovered = null;

    const pick = (e) => {
      ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      const hit = ray.intersectObjects(this.meshes, false)[0];
      return hit ? hit.object : null;
    };
    // locked while the intro plays, so the tap that skips it doesn't also open a film
    const interactive = () => this.visible && !this.locked && this.state.morph > 0.98 && this.state.dive < 0.02;

    addEventListener('pointerdown', (e) => {
      if (!interactive() || e.target.closest('a,button,input,select,textarea,dialog,.ticket,[data-ui],.dock,.film-list')) return;
      const now = performance.now();
      Object.assign(drag, { on: true, x: e.clientX, y: e.clientY, spin: this.state.targetSpin, tilt: this.state.targetTilt, moved: false, touch: e.pointerType === 'touch', t: now, vx: 0, lx: e.clientX, lt: now });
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
        // release speed, for the glide (px per ms, smoothed)
        const now = performance.now();
        const dt = Math.max(1, now - drag.lt);
        drag.vx = drag.vx * 0.6 + ((e.clientX - drag.lx) / dt) * 0.4;
        drag.lx = e.clientX;
        drag.lt = now;
      } else if (this.fine && !this.reduced && e.pointerType !== 'touch') {
        this.state.lookTX = (e.clientX / innerWidth - 0.5);
        this.state.lookTY = (e.clientY / innerHeight - 0.5);
      }
      if (!interactive() || e.pointerType === 'touch') { this.setHover(null); return; }
      if (!drag.moved) this.setHover(pick(e), e);
    });
    const release = () => {
      const was = drag.on && drag.moved;
      drag.on = false;
      if (!was) return;
      // keep gliding in the direction of the throw, then settle (the spin damps toward the new target)
      if (!this.reduced && performance.now() - drag.lt < 80) {
        const dir = this.state.inside > 0.5 ? -1 : 1;
        const glidePx = THREE.MathUtils.clamp(drag.vx * 170, -520, 520); // where the throw would carry on to
        this.state.targetSpin += dir * (glidePx / innerWidth) * Math.PI * 1.4;
      }
      this.onDragEnd?.();
    };
    addEventListener('pointercancel', release);
    addEventListener('pointerup', (e) => {
      const was = drag.on;
      const moved = drag.moved;
      release();
      if (!was || moved || !interactive()) return;
      // a tap on a phone is short and still: under 10 px and 250 ms
      if (drag.touch && performance.now() - drag.t > 250) return;
      const m = pick(e);
      if (m) this.onTileClick?.(m.userData.cell);
    });
    document.addEventListener('pointerleave', () => { this.state.lookTX = 0; this.state.lookTY = 0; });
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
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.intro?.resize(w, h);
    const visH = 2 * CAM_OUT * Math.tan(THREE.MathUtils.degToRad(17.5));
    const visW = visH * this.camera.aspect;
    this.reelH = Math.min(visH * 0.24, (visW * 0.62) / CELL_ASPECT);
    this.reelGap = this.reelH * 0.12;
    this.globeR = Math.min(visH * 0.36, visW * 0.4);
    this.busyUntil = performance.now() + 200;
    this.render();
  }

  setProgress({ morph, inside }) {
    this.state.morph = clamp01(morph);
    this.state.inside = clamp01(inside);
  }

  // returns true while anything is still on its way somewhere (so the next frame must be drawn)
  layout(dt) {
    const s = this.state;
    const tileH = this.reelH;
    const tileW = tileH * CELL_ASPECT;
    const pitch = tileW + this.reelGap;
    const rowLen = this.perRow * pitch;
    const speed = this.reduced ? 0 : tileW * 0.07; // slow, left to right
    const D = THREE.MathUtils.damp;
    s.time += dt;
    let busy = false;

    // spin: gentle auto-rotation on the globe, damped toward drag target
    const diving = s.dive > 0.0005 && !this.reduced;
    if (!this.reduced && !s.paused && s.morph > 0.5 && !diving) s.targetSpin += dt * 0.05 * (1 - s.inside * 0.6);
    s.spin = D(s.spin, s.targetSpin, 6, dt);
    const tiltT = s.targetTilt + 0.18 * (1 - s.inside);
    s.tilt = D(s.tilt, tiltT, 6, dt);
    // the room leans toward the mouse: about ±1.7° across, ±1.1° up and down
    const ltx = diving ? 0 : s.lookTX * 0.06;
    const lty = diving ? 0 : s.lookTY * 0.04;
    s.lookX = D(s.lookX, ltx, 4, dt);
    s.lookY = D(s.lookY, lty, 4, dt);
    if (Math.abs(s.targetSpin - s.spin) > 0.006 || Math.abs(tiltT - s.tilt) > 0.001
      || Math.abs(ltx - s.lookX) > 0.0005 || Math.abs(lty - s.lookY) > 0.0005) busy = true;
    const qSpin = this._q.setFromEuler(this._e.set(s.tilt + s.lookY, s.spin + s.lookX, 0, 'XYZ'));

    // camera: outside -> centre of the sphere
    const e = easeInOut(s.inside);
    const R = this.globeR;
    // scroll in SC 01: the camera turns to the film nearest the middle of the view and flies into it,
    // the lens narrowing as it goes, until that film fills the screen
    const dv = diving ? s.dive * e : 0;
    const fov = THREE.MathUtils.lerp(35, 78, e) + s.fovBoost - smooth(clamp01(dv)) * 30;
    if (fov !== this.prev.fov) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); this.prev.fov = fov; busy = true; }
    if (s.dive !== this.prev.dive || s.reveal !== this.prev.reveal) { this.prev.dive = s.dive; this.prev.reveal = s.reveal; busy = true; }
    if (dv > 0) { if (!this.diveTarget) { this.diveTarget = this.nearestAhead(); this.setHover(null); } } else this.diveTarget = null;
    const target = this.diveTarget;
    const others = target ? smooth(clamp01(dv * 1.6)) * 0.85 : 0; // the rest of the room dims as we go in

    const pos = this._p;
    const q = this._qt;
    for (const m of this.meshes) {
      const d = m.userData;
      const t = smooth(clamp01((s.morph * 1.45 - d.delay) / 1.0));
      const u = m.material.uniforms;
      if (t >= 1) {
        // on the sphere (always, after the intro): one rotation for the whole room
        m.position.copy(d.normal).applyQuaternion(qSpin).multiplyScalar(R);
        m.quaternion.copy(qSpin).multiply(d.q);
        u.uFlat.value.set(d.size.x * R, d.size.y * R);
        u.uAspect.value = d.size.x / d.size.y;
        u.uRound.value = 0.035;
      } else {
        // reel pose → globe pose (kept for the reel phase, which the current intro skips)
        const rowY = (1 - d.row) * (tileH + this.reelGap);
        const offset = d.row * pitch * 0.37;
        let x = (d.slot * pitch + offset + s.time * speed * (1 + d.row * 0.18)) % rowLen;
        x = x - rowLen / 2;
        const sphereQ = this._qs.copy(qSpin).multiply(d.q);
        const spherePos = this._v.copy(d.normal).applyQuaternion(qSpin).multiplyScalar(R);
        pos.set(x, rowY, 0).lerp(spherePos, t);
        pos.z += Math.sin(t * Math.PI) * R * 0.9;
        q.identity().slerp(sphereQ, t);
        m.position.copy(pos);
        m.quaternion.copy(q);
        u.uFlat.value.set(THREE.MathUtils.lerp(tileW, d.size.x * R, t), THREE.MathUtils.lerp(tileH, d.size.y * R, t));
        u.uAspect.value = THREE.MathUtils.lerp(CELL_ASPECT, d.size.x / d.size.y, t);
        u.uRound.value = THREE.MathUtils.lerp(0.06, 0.035, t);
        busy = true;
      }
      u.uCurve.value = t;
      u.uRadius.value = R;
      u.uBack.value = 1 - e;
      const hT = this.hovered === m ? 1 : 0;
      d.hover = D(d.hover, hT, 10, dt);
      if (Math.abs(d.hover - hT) > 0.002) busy = true;
      u.uHover.value = d.hover * (1 - d.dim);
      d.dim = D(d.dim, d.dimT, 7, dt);
      if (Math.abs(d.dim - d.dimT) > 0.002) busy = true;
      u.uDim.value = m === target ? d.dim : Math.max(d.dim, others);
      u.uOpacity.value = s.reveal;
    }

    const cam = this.camera;
    if (target) {
      const dir = this._v.copy(target.position).normalize();
      // look straight at the film with its own "up" as up, so it lands level, never rolled
      this._up.set(0, 1, 0).applyQuaternion(target.quaternion);
      this._qc.setFromRotationMatrix(this._m4.lookAt(this._o.set(0, 0, 0), dir, this._up));
      cam.quaternion.identity().slerp(this._qc, smooth(clamp01(dv / 0.4)));
      // stand where the film covers the whole screen (a little closer, so its edges leave the frame)
      const tanV = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const f = target.material.uniforms.uFlat.value;
      // landscape screens: the film covers the frame; portrait (phones): it spans the width, so it isn't cropped to mush
      const byH = f.y / 2 / tanV;
      const byW = f.x / 2 / (tanV * cam.aspect);
      const fill = cam.aspect < 1 ? Math.max(byH, byW) * 0.96 : Math.min(byH, byW) * 0.82;
      cam.position.copy(dir).multiplyScalar(Math.max(0, R - fill) * easeInOut(clamp01(dv)));
    } else {
      cam.quaternion.identity();
      cam.position.set(0, 0, THREE.MathUtils.lerp(CAM_OUT, 0.0001, e));
    }
    return busy;
  }

  // the lit film closest to straight ahead
  nearestAhead() {
    let best = null;
    let bd = -2;
    for (const m of this.meshes) {
      if (m.userData.dimT) continue;
      const l = m.position.length() || 1;
      const dot = -m.position.z / l;
      if (dot > bd) { bd = dot; best = m; }
    }
    return best;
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
    this.draws = (this.draws || 0) + 1;
    if (this.state.reveal > 0.001 || this.warm) {
      this.renderer.render(this.scene, this.camera);
      if (this.warm) this.warm--;
    }
    if (this.intro) {
      this.renderer.clearDepth();
      this.renderer.render(this.intro.scene, this.intro.camera);
    }
    this.lastDraw = performance.now();
  }

  // ---------- frame-time governor: fewer pixels if frames run late, more again once it's easy ----------
  govern(dtMs, now) {
    const g = this.gov;
    if (document.hidden || dtMs > 250 || now - this.startedAt < 2000) return;
    if (!g.ref) {
      g.warm.push(dtMs);
      if (g.warm.length >= 40) { const s = g.warm.sort((a, b) => a - b); g.ref = Math.min(s[s.length >> 1], 16.7); }
      return;
    }
    g.n++;
    if (dtMs > g.ref * 1.5) g.slow++;
    if (g.n < 120) return;
    const bad = g.slow / g.n;
    g.n = 0; g.slow = 0;
    const steps = [...new Set([this.dprMax, Math.min(this.dprMax, 1), Math.min(this.dprMax, 0.85)])];
    let i = steps.findIndex((x) => x <= this.dpr + 1e-3);
    if (i < 0) i = steps.length - 1;
    // a step reallocates the canvas, so never in the middle of a drag or a scroll
    const still = !this.dragging() && now - (this.lastScroll || 0) > 400;
    if (bad > 0.1) {
      g.good = 0;
      if (!still) return;
      if (i < steps.length - 1) this.setDpr(steps[i + 1]);
      else if (!g.floor) { g.floor = true; this.onFloor?.(); } // lowest pixel ratio and still slow: the page sheds its blur
    } else if (bad < 0.01 && i > 0 && ++g.good >= 3 && still) { g.good = 0; this.setDpr(steps[i - 1]); }
  }

  setDpr(d) {
    if (Math.abs(d - this.dpr) < 1e-3) return;
    this.dpr = d;
    this.resize();
  }

  // GSAP's ticker calls this after Lenis and ScrollTrigger, so the dolly and the scroll share a frame
  tick = (time, deltaMs) => {
    if (!this.running || this.held) return; // held: the showreel is open on top
    const now = performance.now();
    const dtMs = deltaMs ?? now - this.last;
    this.last = now;
    const dt = Math.min(dtMs / 1000, 0.05);
    if (this.hidden) { this.state.time += dt; return; } // nothing to lay out while it can't be seen
    const busy = this.layout(dt) || this.dragging() || !!this.warm || !!this.intro || now < (this.busyUntil || 0);
    if (busy) {
      this.render();
      this.newFrame = false;
      this.govern(dtMs, now);
    } else {
      // resting: the slow spin and the films' own frames, at up to 30 fps; nothing at all when paused and still
      const drifting = !this.reduced && !this.state.paused;
      const since = now - this.lastDraw;
      if ((drifting && since >= IDLE_MS - 2) || (this.newFrame && since >= IDLE_MS / 2)) {
        this.render();
        this.newFrame = false;
      }
    }
  };

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.startedAt ??= this.last;
    if (window.gsap) gsap.ticker.add(this.tick);
    else {
      const loop = () => { if (!this.running) return; this.tick(); this.raf = requestAnimationFrame(loop); };
      loop();
    }
  }

  stop() {
    this.running = false;
    if (window.gsap) gsap.ticker.remove(this.tick);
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

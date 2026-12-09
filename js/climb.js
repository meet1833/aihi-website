// SC 01 opening. A figure drawn in the wordmark's own chunky stroke climbs the stem of the
// "i" in "ai". We're so close we can't tell where he is: just a slope. At the top he curls
// into a ball, the camera pulls back and rights itself, and the ball becomes the missing dot.
// The dot blinks awake and turns into a wall of CCTV screens. The camera crash-zooms into the
// wall until its screens fill the frame, and we're already inside the sphere of films.
import { LOGO, LOGO_REST, LOGO_STEM } from './logo-paths.js';

const CREAM = '#f3ede2';
const CREAM_FAR = '#bdb6aa';
const BG = '#0c0b09';
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const inOut3 = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const out3 = (t) => 1 - Math.pow(1 - t, 3);
const in3 = (t) => t * t * t;
const V = (x, y) => ({ x, y });
const add = (a, b) => V(a.x + b.x, a.y + b.y);
const sub = (a, b) => V(a.x - b.x, a.y - b.y);
const mul = (a, k) => V(a.x * k, a.y * k);
const mix = (a, b, t) => V(lerp(a.x, b.x, t), lerp(a.y, b.y, t));
const len = (a) => Math.hypot(a.x, a.y);
const rot = (a, r) => V(a.x * Math.cos(r) - a.y * Math.sin(r), a.x * Math.sin(r) + a.y * Math.cos(r));

// The wordmark's outlines one by one, with their bounds, so a frame fills only the ones in view
// (deep in the push only the dot is on screen, and filling 1,600-point outlines at 30x for nothing
// was half the cost). Dropping an outline that's out of view can't change even-odd fill inside it.
function pieces(d) {
  return d.split(/(?=M)/).filter(Boolean).map((part) => {
    const n = part.match(/-?\d+(?:\.\d+)?/g).map(Number);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i + 1 < n.length; i += 2) {
      x0 = Math.min(x0, n[i]); x1 = Math.max(x1, n[i]);
      y0 = Math.min(y0, n[i + 1]); y1 = Math.max(y1, n[i + 1]);
    }
    return { path: new Path2D(part), x0, y0, x1, y1 };
  });
}

// ---------- the mountain: the stem of the first i (world = logo units, y down) ----------
const EDGE_X = 337.5;                              // its left edge, measured from the master
const RC = LOGO.stem.r;                            // top-left corner radius
const CORNER = V(EDGE_X + RC, LOGO.stem.y + RC);
const TILT = (50 * Math.PI) / 180;                 // camera roll: the vertical edge reads as a 40° slope
const PHI_TOP = Math.PI + (40 * Math.PI) / 180;    // the point of the corner that is level on screen
const Y_START = 292;
const LA = Y_START - CORNER.y;
const S_TOP = LA + RC * (PHI_TOP - Math.PI);
const UP = V(-Math.sin(TILT), -Math.cos(TILT));    // screen-up, in world, while tilted
const FWD = V(Math.cos(TILT), -Math.sin(TILT));    // screen-right, in world, while tilted
const DOT = { cx: LOGO.dot.x + LOGO.dot.w / 2, cy: LOGO.dot.y + LOGO.dot.h / 2, w: LOGO.dot.w, h: LOGO.dot.h, r: LOGO.dot.r };
// the CCTV wall inside the dot: 4 x 4 screens; the camera dives into one of them
const SCR = { inset: 6, gut: 1.4 };

function ground(s) {
  if (s <= LA) return { p: V(EDGE_X, Y_START - s), n: V(-1, 0) };
  const phi = Math.PI + Math.min((s - LA) / RC, Math.PI / 2);
  const n = V(Math.cos(phi), Math.sin(phi));
  return { p: add(CORNER, mul(n, RC)), n };
}

// ---------- the figure, in the same stroke as the letters ----------
const F = { head: 12, headR: 4.4, torso: 15, neck: 8.5, thigh: 11, shin: 11, upper: 8.5, fore: 8, limb: 5, body: 6.2, hip: 18.5, cycle: 32, ball: 12 };

function ik(hip, foot, l1, l2, bend) {
  const d = sub(foot, hip);
  const dist = Math.min(len(d), l1 + l2 - 0.01);
  const ang = Math.atan2(d.y, d.x);
  const A = Math.acos(clamp01((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist) * 0.5 + 0.5) * 2 - 1);
  const k1 = add(hip, V(l1 * Math.cos(ang + A), l1 * Math.sin(ang + A)));
  const k2 = add(hip, V(l1 * Math.cos(ang - A), l1 * Math.sin(ang - A)));
  const knee = (k1.x - hip.x) * bend.x + (k1.y - hip.y) * bend.y > (k2.x - hip.x) * bend.x + (k2.y - hip.y) * bend.y ? k1 : k2;
  const end = add(hip, mul(V(Math.cos(ang), Math.sin(ang)), Math.min(len(d), l1 + l2 - 0.01)));
  const kd = sub(end, knee);
  return { knee, foot: add(knee, mul(kd, l2 / (len(kd) || 1))) };
}

function footAt(sh, i) {
  const C = F.cycle;
  const ph = (((sh / C + i * 0.5 + 0.25) % 1) + 1) % 1;
  let s;
  let lift = 0;
  if (ph < 0.6) s = sh + 0.3 * C - ph * C;
  else {
    const w = (ph - 0.6) / 0.4;
    const a = sh - (ph - 0.6) * C - 0.3 * C;
    const b = sh + (1 - ph) * C + 0.3 * C;
    s = lerp(a, b, w * w * (3 - 2 * w));
    lift = Math.sin(Math.PI * w) * 6;
  }
  return { s, lift, ph };
}

// seconds. The logo half is unhurried: a long pull back, a beat on "aihi STUDIOS", then the eye wakes.
const TL = {
  climb0: 0.15, climb1: 3.0, stand1: 3.55, curl1: 4.15,
  pull0: 4.05, pull1: 6.75, ball0: 4.2, ball1: 6.35, morph0: 5.7, morph1: 6.45,
  blink: 7.3, screens0: 7.65,
  // crash zoom: the wall of screens fills the frame at crash, then dissolves into the sphere's inside
  push0: 8.45, crash: 9.4, fade: 9.85, end: 10.4,
};

export class ClimbIntro {
  constructor(canvas, { media, poster } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.media = media;
    this.poster = poster;
    this.rest = new Path2D(LOGO_REST);
    this.stem = new Path2D(LOGO_STEM);
    this.restPieces = pieces(LOGO_REST);
    this.stemPieces = pieces(LOGO_STEM);
    this.pathCache = new Map();
    // the CCTV wall reads the films once per new video frame into a canvas of its own
    this.wall = document.createElement('canvas');
    this.wctx = this.wall.getContext('2d', { alpha: false });
    this.wallKey = '';
    this.frameNo = 0;
    if (media?.requestVideoFrameCallback) {
      const onFrame = () => { this.frameNo++; if (!this.disposed) media.requestVideoFrameCallback(onFrame); };
      media.requestVideoFrameCallback(onFrame);
    }
    // scanlines: one row in three, filled in a single pass
    const scan = document.createElement('canvas');
    scan.width = 1;
    scan.height = 3;
    const sg = scan.getContext('2d');
    sg.fillStyle = '#000';
    sg.fillRect(0, 0, 1, 1);
    this.scan = this.ctx.createPattern(scan, 'repeat');
    this.duration = TL.end;
    this.t = 0;
    this.cells = Array.from({ length: 16 }, (_, i) => ({ on: TL.screens0 + ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1 * 0.45, cam: String(i + 1).padStart(2, '0') }));
    this.motes = Array.from({ length: 26 }, (_, i) => ({ x: 250 + ((i * 37.7) % 160), y: 120 + ((i * 53.3) % 230), r: 0.6 + (i % 3) * 0.45, v: 2 + (i % 5) }));
    this.onResize = () => { this.resize(); this.render(this.t); };
    this.resize();
    addEventListener('resize', this.onResize);
    this.render(0);
  }

  dispose() {
    this.disposed = true;
    removeEventListener('resize', this.onResize);
    this.canvas.width = this.canvas.height = 1;
    this.wall.width = this.wall.height = 1;
  }

  resize() {
    const dpr = Math.min(devicePixelRatio, 2);
    this.dpr = dpr;
    this.W = innerWidth;
    this.H = innerHeight;
    this.canvas.width = Math.round(this.W * dpr);
    this.canvas.height = Math.round(this.H * dpr);
    this.z1 = Math.min((0.56 * this.W) / LOGO.w, (0.5 * this.H) / LOGO.h);
    this.z0 = Math.max(0.38 * this.H, 0.21 * this.W) / 50; // the figure fills a third of the frame
  }

  // ---------- where everything is at time t ----------
  climbS(t) {
    const p = clamp01((t - TL.climb0) / (TL.climb1 - TL.climb0));
    return S_TOP * (1 - Math.pow(1 - p, 1.7));
  }

  figure(t) {
    const sh = this.climbS(t);
    const top = ground(S_TOP);
    const g = ground(sh);
    const settle = smooth(TL.climb1 - 0.05, TL.climb1 + 0.3, t);
    const look = smooth(3.05, 3.4, t) * (1 - smooth(3.55, 3.75, t));
    const c = smooth(TL.stand1, TL.curl1, t);
    const bob = Math.cos((sh / F.cycle) * Math.PI * 4) * 1.1 * (1 - settle);
    const lean = lerp(0.34, 0.05, settle) + c * 1.15;
    const hipH = lerp(F.hip + bob, F.hip + 1.5, settle) - smooth(0, 0.7, c) * 8;
    const hip = add(add(g.p, mul(UP, hipH)), mul(FWD, 1.5 * (1 - settle)));
    const tdir = add(mul(UP, Math.cos(lean)), mul(FWD, Math.sin(lean)));
    const tfwd = add(mul(FWD, Math.cos(lean)), mul(UP, -Math.sin(lean)));
    const neck = add(hip, mul(tdir, F.torso));
    const headTilt = -look * 0.55 + c * 0.7;
    const hdir = rot(tdir, headTilt);
    const head = add(neck, mul(hdir, F.neck));
    const legs = [0, 1].map((i) => {
      const fa = footAt(sh, i);
      let gp = ground(fa.s);
      let fp = add(gp.p, mul(gp.n, 2.5 + fa.lift));
      const stand = ground(S_TOP + (i ? 5 : -7));
      fp = mix(fp, add(stand.p, mul(stand.n, 2.5)), settle);
      return ik(hip, fp, F.thigh, F.shin, FWD);
    });
    const arms = [0, 1].map((i) => {
      const ph = ((sh / F.cycle + (1 - i) * 0.5) % 1) * Math.PI * 2;
      const a = lerp(0.55 + 0.75 * Math.sin(ph), 0.12 + (i ? 0.1 : -0.1), settle) + c * 1.3;
      const e = lerp(0.9 + 0.35 * Math.cos(ph), 0.25, settle) + c * 1.6;
      const down = mul(tdir, -1);
      const d1 = add(mul(down, Math.cos(a)), mul(tfwd, Math.sin(a)));
      const d2 = add(mul(down, Math.cos(a + e)), mul(tfwd, Math.sin(a + e)));
      const elbow = add(neck, mul(d1, F.upper));
      return { elbow, hand: add(elbow, mul(d2, F.fore)) };
    });
    const ballC = add(top.p, mul(top.n, F.ball));
    const k = smooth(0.42, 1, c);
    const pull = (p) => mix(p, ballC, k);
    return {
      hip: pull(hip), neck: pull(neck), head: pull(head), hdir,
      legs: legs.map((l) => ({ knee: pull(l.knee), foot: pull(l.foot) })),
      arms: arms.map((a) => ({ elbow: pull(a.elbow), hand: pull(a.hand) })),
      ballR: F.ball * smooth(0.3, 0.92, c), ballC, gone: c >= 1, look,
    };
  }

  camera(t) {
    const W = this.W;
    const H = this.H;
    const center = V(W / 2, H / 2);
    const logoC = V(LOGO.w / 2, LOGO.h / 2);
    const sh = this.climbS(Math.min(t, TL.climb1));
    const climbFocus = add(ground(sh).p, add(mul(UP, 22), mul(FWD, 6)));
    const climbScreen = V(W * 0.43, H * 0.57);
    const intro = out3(smooth(0, 1.8, t));
    let zoom = this.z0 * lerp(1.65, 1, intro);
    let roll = TILT + (1 - intro) * 0.06;
    let focus = climbFocus;
    let screen = climbScreen;
    const q = inOut3(clamp01((t - TL.pull0) / (TL.pull1 - TL.pull0)));
    if (t > TL.pull0) {
      zoom = Math.exp(lerp(Math.log(this.z0), Math.log(this.z1), q));
      roll = TILT * (1 - q);
      const qf = smooth(0, 1, q);
      focus = mix(climbFocus, logoC, qf);
      screen = mix(climbScreen, center, qf);
    }
    // the track in: one straight dolly at the dot, gathering speed until the wall's screens overfill
    // the frame, then carrying on and settling while the sphere's inside takes over underneath.
    // It's a pure zoom about one fixed point on screen (no pan, no tilt), and that point is chosen
    // so the dot is dead centre exactly when its screens fill the frame.
    const pz = clamp01((t - TL.push0) / (TL.crash - TL.push0));
    const hz = clamp01((t - TL.crash) / (TL.end - TL.crash));
    if (t > TL.push0) {
      const D = V(DOT.cx, DOT.cy);
      const start = add(center, mul(sub(D, logoC), this.z1));
      const zWall = Math.max(W / (DOT.w - SCR.inset * 2), H / (DOT.h - SCR.inset * 2)) * 1.12;
      const r = zWall / this.z1;
      const anchor = mul(sub(mul(start, r), center), 1 / (r - 1));
      // log-zoom: eases in, and after the crash eases out at the same speed it arrived with
      const L1 = Math.log(r);
      const L2 = Math.log(3);
      const a = 1.8;
      const b = Math.max(3, (a * L1 * (TL.end - TL.crash)) / ((TL.crash - TL.push0) * L2));
      const s = t < TL.crash ? L1 * Math.pow(pz, a) : L1 + L2 * (1 - Math.pow(1 - hz, b));
      zoom = this.z1 * Math.exp(s);
      focus = D;
      screen = add(anchor, mul(sub(start, anchor), zoom / this.z1));
      roll = 0;
    }
    // handheld drift while we're close
    const drift = 1 - q;
    roll += Math.sin(t * 0.9) * 0.012 * drift;
    return { zoom, roll, focus, screen, q, pz };
  }

  dotShape(t) {
    const b = out3(clamp01((t - TL.ball0) / (TL.ball1 - TL.ball0)));
    const top = ground(S_TOP);
    const P0 = add(top.p, mul(top.n, F.ball));
    const P2 = V(DOT.cx, DOT.cy);
    const P1 = V(lerp(P0.x, P2.x, 0.35), P2.y - 46);
    const u = 1 - b;
    const c = V(u * u * P0.x + 2 * u * b * P1.x + b * b * P2.x, u * u * P0.y + 2 * u * b * P1.y + b * b * P2.y);
    const cam = this.camera(t);
    // grows in the world as the camera pulls back, so it holds its size on screen
    const grow = clamp01((this.z0 / Math.max(cam.zoom, this.z1) - 1) / (this.z0 / this.z1 - 1));
    const d = lerp(F.ball * 2, DOT.h, Math.max(grow, smooth(TL.morph0, TL.morph1, t)));
    const m = smooth(TL.morph0, TL.morph1, t);
    let w = lerp(d, DOT.w, m);
    let h = d;
    let r = lerp(d / 2, DOT.r, m);
    // landing squash
    const land = clamp01((t - TL.ball1) / 0.32);
    if (land > 0 && land < 1) { const s = Math.sin(land * Math.PI) * Math.exp(-land * 2) * 0.22; w *= 1 + s; h *= 1 - s; }
    // blink: the dot is an eye now
    const bk = t - TL.blink;
    if (bk > 0 && bk < 0.34) h *= 1 - 0.9 * (bk < 0.1 ? bk / 0.1 : 1 - (bk - 0.1) / 0.24);
    return { c, w, h, r: Math.min(r, h / 2, w / 2), screens: t >= TL.blink + 0.2 };
  }

  // ---------- drawing ----------
  render(t) {
    this.t = t;
    const ctx = this.ctx;
    const { W, H, dpr } = this;
    const cam = this.camera(t);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, W, H);
    ctx.translate(cam.screen.x, cam.screen.y);
    ctx.rotate(cam.roll);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.focus.x, -cam.focus.y);

    // dust in the air while we're close
    const dust = (1 - cam.q) * 0.35;
    if (dust > 0.01) {
      ctx.fillStyle = CREAM;
      this.motes.forEach((m) => {
        ctx.globalAlpha = dust * (0.4 + 0.6 * Math.abs(Math.sin(t * 0.7 + m.x)));
        ctx.beginPath();
        ctx.arc(m.x + Math.sin(t * 0.3 + m.y) * 6, m.y - t * m.v, m.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // the part of the world on screen, padded a little
    const view = this.viewRect(cam);
    ctx.fillStyle = CREAM;
    ctx.globalAlpha = smooth(0.18, 0.72, cam.q);
    if (ctx.globalAlpha > 0.003) this.fillInView('r', this.restPieces, this.rest, view);
    ctx.globalAlpha = 1;
    this.fillInView('s', this.stemPieces, this.stem, view);

    if (t < TL.curl1 + 0.01) this.drawFigure(this.figure(t));
    else this.drawDot(t, cam);
  }

  viewRect(cam) {
    const { W, H } = this;
    const c = Math.cos(-cam.roll);
    const s = Math.sin(-cam.roll);
    const pad = 4 / cam.zoom;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [px, py] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      const dx = (px - cam.screen.x) / cam.zoom;
      const dy = (py - cam.screen.y) / cam.zoom;
      const x = cam.focus.x + dx * c - dy * s;
      const y = cam.focus.y + dx * s + dy * c;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    return { x0: x0 - pad, y0: y0 - pad, x1: x1 + pad, y1: y1 + pad };
  }

  fillInView(key, list, whole, v) {
    const keep = [];
    list.forEach((p, i) => { if (p.x1 >= v.x0 && p.x0 <= v.x1 && p.y1 >= v.y0 && p.y0 <= v.y1) keep.push(i); });
    if (!keep.length) return;
    if (keep.length === list.length) { this.ctx.fill(whole, 'evenodd'); return; }
    const k = key + keep.join(',');
    let path = this.pathCache.get(k);
    if (!path) {
      path = new Path2D();
      keep.forEach((i) => path.addPath(list[i].path));
      this.pathCache.set(k, path);
    }
    this.ctx.fill(path, 'evenodd');
  }

  // The films for the CCTV wall, drained of colour by desat. Redrawn only when the video shows a
  // new frame or the grade moves, so the wall costs one video read per video frame, not sixteen
  // per screen frame, and the colour drain runs on the film-sized canvas instead of the whole screen.
  wallSource(desat) {
    const src = this.media && this.media.readyState >= 2 ? this.media : this.poster;
    const w = src ? (src.videoWidth || src.naturalWidth || 0) : 0;
    const h = src ? (src.videoHeight || src.naturalHeight || 0) : 0;
    if (!w || !h) return null;
    const wall = this.wall;
    if (wall.width !== w || wall.height !== h) { wall.width = w; wall.height = h; this.wallKey = ''; }
    const frame = src === this.media ? (this.media.requestVideoFrameCallback ? this.frameNo : this.media.currentTime) : 'poster';
    const key = `${frame}|${desat.toFixed(3)}`;
    if (key !== this.wallKey) {
      this.wallKey = key;
      const g = this.wctx;
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.drawImage(src, 0, 0, w, h);
      if (desat > 0.01) {
        g.globalCompositeOperation = 'saturation';
        g.globalAlpha = 0.92 * desat;
        g.fillStyle = '#808080';
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = 1;
      }
    }
    return { img: wall, k: w / 1920 };
  }

  drawFigure(f) {
    const ctx = this.ctx;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const seg = (pts, w, col) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    };
    seg([f.neck, f.arms[0].elbow, f.arms[0].hand], F.limb, CREAM_FAR);
    seg([f.hip, f.legs[0].knee, f.legs[0].foot], F.limb, CREAM_FAR);
    seg([f.hip, f.neck], F.body, CREAM);
    seg([f.hip, f.legs[1].knee, f.legs[1].foot], F.limb, CREAM);
    seg([f.neck, f.arms[1].elbow, f.arms[1].hand], F.limb, CREAM);
    // head: a rounded square, like the dots of the wordmark
    const ang = Math.atan2(f.hdir.y, f.hdir.x) + Math.PI / 2;
    const s = F.head * (1 - smooth(0.6, 1, f.ballR / F.ball) * 0.4);
    ctx.save();
    ctx.translate(f.head.x, f.head.y);
    ctx.rotate(ang);
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.roundRect(-s / 2, -s / 2, s, s, F.headR);
    ctx.fill();
    ctx.restore();
    if (f.ballR > 0.05) {
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.arc(f.ballC.x, f.ballC.y, f.ballR, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawDot(t, cam) {
    const ctx = this.ctx;
    const d = this.dotShape(t);
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.roundRect(d.c.x - d.w / 2, d.c.y - d.h / 2, d.w, d.h, d.r);
    ctx.fill();
    if (!d.screens || d.h < 20) return;

    // the dot wakes up as a wall of CCTV screens
    const inset = SCR.inset;
    const sx = d.c.x - d.w / 2 + inset;
    const sy = d.c.y - d.h / 2 + inset;
    const sw = d.w - inset * 2;
    const shh = d.h - inset * 2;
    const open = smooth(TL.blink + 0.2, TL.screens0 + 0.05, t);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(sx, sy + (shh * (1 - open)) / 2, sw, shh * open, Math.max(2, d.r - inset));
    ctx.clip();
    ctx.fillStyle = '#050504';
    ctx.fillRect(sx, sy, sw, shh);

    // CCTV grade: drained of colour until we dive in, with scanlines
    const desat = 1 - smooth(0.25, 0.75, cam.pz);
    const films = this.wallSource(desat);
    // the REC light drains with the films, as it did when the grade sat over the whole wall
    const g = 0.92 * desat;
    const rec = `rgb(${Math.round(lerp(255, 117, g))}, ${Math.round(lerp(59, 117, g))}, ${Math.round(lerp(48, 117, g))})`;
    const gut = SCR.gut;
    const cw = (sw - gut * 3) / 4;
    const ch = (shh - gut * 3) / 4;
    const cellPx = cw * cam.zoom;
    const now = new Date();
    const stamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
    const fs = Math.min(ch * 0.1, 12 / cam.zoom * Math.min(2.2, cellPx / 180));
    if (cellPx > 70) ctx.font = `500 ${fs}px "Host Grotesk", system-ui, sans-serif`;
    this.cells.forEach((cell, i) => {
      const lit = t - cell.on;
      if (lit < 0 || (lit < 0.14 && Math.floor(lit * 30) % 2)) return;
      const cx = i % 4;
      const cy = Math.floor(i / 4);
      const x = sx + cx * (cw + gut);
      const y = sy + cy * (ch + gut);
      if (films) {
        const k = films.k;
        const a = cw / ch;
        let w0 = 480 * k;
        let h0 = 270 * k;
        if (a < 480 / 270) w0 = h0 * a; else h0 = w0 / a;
        ctx.drawImage(films.img, (cx * 480 + 240) * k - w0 / 2, (cy * 270 + 135) * k - h0 / 2, w0, h0, x, y, cw, ch);
      }
      if (cellPx > 70) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.fillText(`CAM ${cell.cam}`, x + fs * 0.7, y + ch - fs * 0.7);
        ctx.textAlign = 'right';
        ctx.fillText(stamp, x + cw - fs * 0.7, y + fs * 1.4);
        ctx.textAlign = 'left';
        if (Math.floor(t * 2) % 2 === 0) {
          ctx.fillStyle = rec;
          ctx.beginPath();
          ctx.arc(x + fs * 1.1, y + fs * 1.0, fs * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    });
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.16 * (0.4 + desat * 0.6);
    ctx.fillStyle = this.scan;
    ctx.fillRect(0, 0, this.W, this.H);
    ctx.restore();
  }

  // plays the whole thing; onHandoff(p) runs from the moment the screens fill the frame (p 0 → 1)
  play({ onHandoff, onDone } = {}) {
    const state = { t: 0 };
    return gsap.to(state, {
      t: this.duration, duration: this.duration, ease: 'none',
      onUpdate: () => {
        // once it has faded out there is nothing left to draw: the sphere has the screen
        const fade = smooth(TL.crash, TL.fade, state.t);
        if (fade < 1) {
          this.render(state.t);
          this.canvas.style.opacity = String(1 - fade);
          this.canvas.style.visibility = '';
        } else this.canvas.style.visibility = 'hidden';
        if (state.t >= TL.crash) onHandoff?.(clamp01((state.t - TL.crash) / (TL.end - TL.crash)));
      },
      onComplete: () => onDone?.(),
    });
  }
}

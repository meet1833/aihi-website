// Generates services/<slug>/index.html for every world in js/data.js.
// Run from the project root: node tools/build-pages.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SERVICES } from '../js/data.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pad = (n) => String(n).padStart(2, '0');

const head = (s) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="robots" content="noindex, nofollow">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${esc(s.word)} — AIHI Studios</title>
  <meta name="description" content="${esc(s.tagline)} ${esc(s.intro.split('.')[0])}.">
  <meta name="theme-color" content="#0c0b09">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,700..900&family=Baloo+2:wght@600;700&family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,500..800&family=Unbounded:wght@700;800&display=swap">
  <link rel="stylesheet" href="../../css/site.css">
  <script>try{var d=document.documentElement;d.classList.add('js');var e=JSON.parse(sessionStorage.getItem('aihi-enter'));if(e&&/^#[0-9a-f]{6}$/i.test(e.accent)&&!matchMedia('(prefers-reduced-motion: reduce)').matches){d.classList.add('is-entering');d.style.setProperty('--cover',e.accent)}}catch(x){}</script>
  <script type="importmap">{ "imports": { "three": "../../vendor/three.module.min.js", "lenis": "../../vendor/lenis.mjs" } }</script>
  <script src="../../vendor/gsap.min.js"></script>
  <script src="../../vendor/ScrollTrigger.min.js"></script>
  <script src="../../vendor/SplitText.min.js"></script>
  <script type="module" src="../../js/service.js"></script>
</head>`;

const knob = `<svg viewBox="0 0 26 26" aria-hidden="true"><path d="M10 7l-6 6 6 6M16 7l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function page(s, i) {
  const next = SERVICES[(i + 1) % SERVICES.length];
  const num = `${pad(i + 1)} / ${pad(SERVICES.length)}`;
  const media = `<div class="svc-hero__media${s.vertical ? ' svc-hero__media--vertical' : ''}" aria-hidden="true">
        <video id="svc-video" src="../../media/loop-${s.loop}.mp4" poster="../../media/loop-${s.loop}.jpg" muted loop playsinline preload="auto"></video>
      </div>`;
  const slider = s.slider ? `
    <section class="section" id="real" data-scene="Real or imagined">
      <p class="slug mono"><b>Proof</b> Real or imagined</p>
      <h2 class="h2" data-type>Drag the line.<br>See what was <em>real.</em></h2>
      <div class="ba-wrap">
        <div class="ba" data-src="../../media/hybrid-pair-placeholder.mp4">
          <canvas aria-hidden="true"></canvas>
          <span class="ba__tag ba__tag--l glass mono">Shot on the day</span>
          <span class="ba__tag ba__tag--r glass mono">Hybrid · with AI</span>
          <div class="ba__line"></div>
          <div class="ba__knob glass">${knob}</div>
          <input type="range" min="0" max="1000" value="500" aria-label="Before and after: drag right to reveal the original footage">
        </div>
        <!-- TODO(owner): replace the placeholder with a real original + hybrid pair, stacked (original on top). -->
        <p class="ba__note"><b>Placeholder pair.</b> The real before / after from one of our hybrid films goes here.</p>
      </div>
    </section>` : '';

  return `${head(s)}
<body class="svc" data-slug="${s.slug}" style="--accent: ${s.accent}">
  <div class="grain" aria-hidden="true"></div>

  <header class="site-head">
    <a class="brand" href="../../" aria-label="AIHI Studios, home"><img src="../../media/logo-cream.png" alt="AIHI Studios" width="937" height="749"></a>
    <a class="back-link glass" href="../../#worlds">← All worlds</a>
  </header>

  <main>
    <section class="svc-hero" id="world" data-scene="${esc(s.word)}">
      ${media}
      <div class="svc-hero__copy">
        <p class="slug mono" data-fade><b>World ${num}</b> ${esc(s.colourName)}</p>
        <h1 class="svc-title f-${s.font}">${esc(s.word)}</h1>
        <p class="svc-tag" data-type data-type-manual>${esc(s.tagline)}</p>
      </div>
    </section>

    <section class="section" id="what" data-scene="What it is">
      <div class="svc-body">
        <p class="svc-intro" data-type>${esc(s.intro)}</p>
        <div>
          <p class="slug mono">What you get</p>
          <ul class="svc-points">
            ${s.points.map((p, k) => `<li class="glass"><span class="mono">${pad(k + 1)}</span><span>${esc(p)}</span></li>`).join('\n            ')}
          </ul>
        </div>
      </div>
    </section>
${slider}
    <section class="section" id="next" data-scene="Next world">
      <div class="svc-next">
        <p class="slug mono">Next world</p>
        <a class="next-word f-${next.font}" id="next-world" href="../${next.slug}/" data-accent="${next.accent}" style="color: ${next.accent}">${esc(next.word)} →</a>
        <div class="contact__alt">
          <a class="btn btn--solid" href="../../?service=${s.slug}#contact">Send a brief for ${esc(s.word)}</a>
          <button class="btn glass" type="button" data-reel>Watch the reel</button>
        </div>
      </div>
    </section>
  </main>

  <footer class="foot"><span>© 2026 AIHI Studios · Stories made in India</span><a href="../../">Back to the start</a></footer>

  <nav class="dock glass" id="dock" aria-label="Scenes">
    <button class="dock__play" type="button" data-reel aria-label="Play the showreel, 60 seconds"><svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2 1l11 6-11 6z" fill="currentColor"/></svg><span class="dock__play-label">Showreel</span><small class="dock__play-len">60s</small></button>
    <div class="dock__track">
      <div class="dock__meta"><span class="dock__sc mono" id="dock-sc">SC 01</span><span class="dock__name" id="dock-name">${esc(s.word)}</span><span class="dock__next" id="dock-next"></span></div>
      <div class="dock__bar" id="dock-bar"><div class="dock__fill" id="dock-fill"></div></div>
    </div>
    <button class="dock__pause" type="button" id="dock-pause" aria-pressed="false" aria-label="Pause motion" title="Pause motion"><svg viewBox="0 0 14 14" aria-hidden="true"><path class="i-pause" d="M3.5 2h2.4v10H3.5zM8.1 2h2.4v10H8.1z" fill="currentColor"/><path class="i-play" d="M3.5 1.6l8.5 5.4-8.5 5.4z" fill="currentColor"/></svg></button>
    <a class="dock__cta" href="../../?service=${s.slug}#contact"><span class="dock__cta-long">Send a brief</span><span class="dock__cta-short">Brief</span></a>
  </nav>

  <dialog class="reel" id="reel" aria-label="Showreel">
    <div class="reel__bar"><span class="reel__title" id="reel-title">Showreel · 60s</span><button class="btn glass" type="button" data-reel-close>Close</button></div>
    <video id="reel-video" controls playsinline preload="none" poster="../../media/reel-poster.jpg"></video>
    <div class="reel__actions">
      <a class="btn btn--solid" id="reel-brief" href="../../?service=${s.slug}#contact">Send us a brief</a>
      <a class="btn glass" id="reel-wa" href="#" target="_blank" rel="noopener">WhatsApp us</a>
    </div>
  </dialog>
</body>
</html>
`;
}

SERVICES.forEach((s, i) => {
  const dir = join(root, 'services', s.slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), page(s, i));
  console.log('wrote', `services/${s.slug}/index.html`);
});

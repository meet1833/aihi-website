// Everything a non-coder may want to change lives here. See STORY.md for the voice rules.
export const CONFIG = {
  // TODO(owner): real contact details before going live
  email: 'hello@example.com',
  whatsapp: '910000000000', // country code + number, digits only
  replyPromise: 'A producer reads every brief and replies within one working day.',
  // the "who we are" line on the landing. TODO(owner): add your city, e.g. "· Mumbai"
  whoWeAre: 'AI & hybrid film studio · Made in India',
};

// The 16 atlas cells, in the order tools/build-media.sh packs them.
// sector drives the filter chips on the sphere. TODO(owner): check these groupings (HINT is a guess).
export const CELLS = [
  { film: 'Maruti Suzuki Victoris', src: 'MV', sector: 'auto' },
  { film: 'ZEE5 · Teen Tigada', src: 'TT', sector: 'ott' },
  { film: 'HINT · Spacer', src: 'HNS', sector: 'brands' },
  { film: 'ZEE5 · Oshompurno', src: 'OSH', sector: 'ott' },
  { film: 'ZEE5 · Jungle Power', src: 'JP', sector: 'ott' },
  { film: 'Kia Seltos', src: 'KIA', sector: 'auto' },
  { film: 'HINT · Savdhaan Vishraam', src: 'HNT', sector: 'brands' },
  { film: 'MyFitness Creatine', src: 'MFC', sector: 'brands' },
  { film: 'ZEE5 · Coffee King', src: 'CK', sector: 'ott' },
  { film: 'HINT · Spacer', src: 'HNS', sector: 'brands' },
  { film: 'Ather Rizta', src: 'ATH', sector: 'auto' },
  { film: 'ZEE5 · Jungle Power', src: 'JP', sector: 'ott' },
  { film: 'ZEE5 · Oshompurno', src: 'OSH', sector: 'ott' },
  { film: 'Nambiar', src: 'NAM', sector: 'brands' },
  { film: 'ZEE5 · Teen Tigada', src: 'TT', sector: 'ott' },
  { film: 'HINT · Savdhaan Vishraam', src: 'HNT', sector: 'brands' },
];

// The filter chips on the sphere (SC 01): films outside the chosen sector dim.
export const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'auto', label: 'Auto' },
  { key: 'ott', label: 'OTT & TV' },
  { key: 'brands', label: 'Brands' },
];

// The worlds. font: display | wide | round. accent: the world's colour (its word, its page, the jump between them).
export const SERVICES = [
  {
    slug: 'hybrid-films', word: 'Hybrid Films', font: 'wide', accent: '#ffad1f', colourName: 'Marigold',
    tagline: 'Shoot what’s true. Imagine the rest.',
    intro: 'Your product, your people, your place — we film them for real. Then we build the world around them with AI: the crowd you couldn’t hire, the weather that didn’t show up, the city that doesn’t exist yet. The truth stays photographed. Everything else becomes possible.',
    points: ['A live-action shoot, extended into worlds built with AI', 'Crowds, skies, seasons and set extensions without a second unit', 'Product and faces stay photographed — never invented'],
    loop: 'hybrid-films', slider: true,
  },
  {
    slug: 'ai-ad-films', word: 'AI Ad Films', font: 'display', accent: '#ff4a2b', colourName: 'Sindoor',
    tagline: 'The whole film. No shoot.',
    intro: 'Cast, locations, camera, light, sound and grade — built with AI, directed by filmmakers. For the TVC the budget couldn’t shoot, and every cut-down the media plan asks for after it.',
    points: ['TVCs and digital films, concept to master', 'Faces that stay the same from shot to shot', 'Cut-downs, languages and formats from one master'],
    loop: 'ai-ad-films',
  },
  {
    slug: 'micro-dramas', word: 'Micro-Dramas', font: 'round', accent: '#a46bff', colourName: 'Jamun',
    tagline: 'Ninety seconds. One more episode.',
    intro: 'Vertical drama written for the thumb: a hook in the first second, a twist in the middle, a cliffhanger at the end of every episode. With an AI cast that never ages, never drops out and never changes face between seasons.',
    points: ['9:16 series and single episodes', 'A recurring cast that stays consistent', 'Hook-first writing, edit and sound'],
    loop: 'micro-dramas', vertical: true,
  },
  {
    slug: 'animation', word: 'Animation', font: 'wide', accent: '#4d8dff', colourName: 'Neel',
    tagline: 'Mascots, myths and everything between.',
    intro: 'Stylised, 3D-look and illustrated worlds for brand films, explainers, title sequences and characters people remember — from a mascot that sells biscuits to a myth retold for a new generation.',
    points: ['Brand characters and mascots', 'Explainers and product stories', 'Title sequences and motion design'],
    loop: 'animation',
  },
  {
    slug: 'vfx-post', word: 'VFX & Post', font: 'display', accent: '#a8e35c', colourName: 'Mehendi',
    tagline: 'The best fixes are invisible.',
    intro: 'Screens replaced, logos swapped, skies changed, crew erased, the grade finished — on live action and on AI footage. Nobody should ever notice we were there.',
    points: ['Screen, logo and packshot replacement', 'Clean-up, sky replacement and set fixes', 'Colour grading and finishing'],
    loop: 'vfx-post',
  },
];

// TODO(owner): get written permission before naming clients publicly.
export const CLIENTS = ['Maruti Suzuki', 'Kia', 'Ather', 'ZEE5', 'HINT', 'Nambiar', 'MyFitness', 'Arata'];


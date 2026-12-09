/* ===========================================================================
   CAMP OBH original artwork.

   Everything here is drawn as inline SVG so it caches with the app shell,
   stays sharp at any size and costs almost nothing to download. All of it is
   original: bold silhouettes, solid colour blocks, limited palette per piece.
   There are no reproductions of existing artwork and no Maya glyphs.

   Decorative pieces are marked aria-hidden. Anything carrying meaning takes
   a title through the `label` argument.
   ========================================================================= */

/* Camp palette. These are the same nine names the avatar tone values in the
   database refer to, restored to their camp hues. BLUE has no camp
   equivalent, so it resolves to LAGOON rather than being removed, which
   would break any artwork still asking for it. */
const GREEN = '#244C3B', MARIGOLD = '#D68B32', TERRACOTTA = '#C85B40',
      MUSTARD = '#E5C45E', LAGOON = '#388E8A', CANVAS = '#F2E8D3',
      BURGUNDY = '#763D49', CHARCOAL = '#282D28', BLUE = '#388E8A';

let uid = 0;
const nid = (p) => `${p}-${++uid}`;

const wrap = (body, { size = 120, viewBox = '0 0 120 120', label = '', cls = '' } = {}) => {
  const titleId = label ? nid('t') : '';
  return `<svg viewBox="${viewBox}" width="${size}" height="${size}" class="${cls}"
    ${label ? `role="img" aria-labelledby="${titleId}"` : 'aria-hidden="true" focusable="false"'}
    xmlns="http://www.w3.org/2000/svg">
    ${label ? `<title id="${titleId}">${label}</title>` : ''}${body}</svg>`;
};

/* The print grain. One reusable filter, applied at low opacity so edges read
   slightly rough rather than vector-crisp. */
export function grainDefs() {
  return `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
    <filter id="camp-grain">
      <feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="3" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="1.1" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="camp-grain-soft">
      <feTurbulence type="fractalNoise" baseFrequency="0.6" numOctaves="2" seed="3" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="0.6" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
  </svg>`;
}

/* --------------------------------------------------------------- sunbursts */
function rays(cx, cy, r, count, colour, opacity = 1) {
  let out = '';
  const step = 360 / count;
  for (let i = 0; i < count; i++) {
    const a1 = (i * step - 90) * Math.PI / 180;
    const a2 = ((i + 0.46) * step - 90) * Math.PI / 180;
    out += `<path d="M${cx} ${cy} L${cx + r * Math.cos(a1)} ${cy + r * Math.sin(a1)}
      L${cx + r * Math.cos(a2)} ${cy + r * Math.sin(a2)} Z" fill="${colour}" opacity="${opacity}"/>`;
  }
  return out;
}

/* ============================================================ THE LOGO
   The CAMP OBH badge is artwork Candace supplied, not drawn by this file.
   It is served as a lossless WebP (23 KB at 512px, quantised to 32 flat
   colours, which suits a screen-print design and costs almost nothing).

   Two forms:
     logoBadge  the full badge, for places with room to read the lettering
     logoMark   a circular crop of the tent-and-sunburst scene, because the
                full badge turns to mud below about 48px and the app needs a
                mark that survives a 20px favicon

   logoCrest and logoPennant are kept as names so older call sites keep
   working; there is one logo now and they all point at it. */

const LOGO_ALT = 'CAMP OBH';

export function logoBadge({ size = 160, label = LOGO_ALT } = {}) {
  return `<img src="/icons/badge.webp" width="${size}" height="${size}"
    alt="${label}" decoding="async"
    style="width:${size}px;height:auto;max-width:100%;display:inline-block">`;
}

export function logoMark({ size = 32, label = '' } = {}) {
  return `<img src="/icons/mark.webp" width="${size}" height="${size}"
    alt="${label}" ${label ? '' : 'aria-hidden="true"'} decoding="async"
    style="width:${size}px;height:${size}px;display:block">`;
}

export const logoCrest = (opts = {}) => logoBadge(opts);
export const logoPennant = ({ size = 200, label = LOGO_ALT } = {}) =>
  logoBadge({ size: Math.min(size, 200), label });

/* ====================================================== ILLUSTRATION SET */
export function marigoldFlower({ size = 86 } = {}) {
  let petals = '';
  for (let ring = 0; ring < 3; ring++) {
    const r = 30 - ring * 7, n = 12 - ring * 2, rot = ring * 14;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 360 + rot;
      petals += `<ellipse cx="50" cy="${50 - r}" rx="7.4" ry="${11 - ring}"
        fill="${ring === 0 ? MARIGOLD : ring === 1 ? TERRACOTTA : MUSTARD}"
        transform="rotate(${a} 50 50)"/>`;
    }
  }
  return wrap(`<g filter="url(#camp-grain-soft)">${petals}
    <circle cx="50" cy="50" r="8" fill="${BURGUNDY}"/>
    <circle cx="50" cy="50" r="3.4" fill="${MUSTARD}"/></g>`,
    { size, viewBox: '0 0 100 100' });
}

export function agave({ size = 90 } = {}) {
  const blades = [
    [50, 92, 18, 30], [50, 92, 30, 42], [50, 92, 42, 20], [50, 92, 58, 18],
    [50, 92, 70, 40], [50, 92, 82, 30], [50, 92, 50, 8],
  ];
  const body = blades.map(([x, y, tx, ty]) =>
    `<path d="M${x} ${y} Q${(x + tx) / 2 - 4} ${(y + ty) / 2} ${tx} ${ty}
      Q${(x + tx) / 2 + 5} ${(y + ty) / 2 + 8} ${x} ${y} Z"
      fill="${GREEN}" stroke="${LAGOON}" stroke-width="1.4"/>`).join('');
  return wrap(`<g filter="url(#camp-grain-soft)">${body}</g>`, { size, viewBox: '0 0 100 100' });
}

export function palms({ size = 120 } = {}) {
  const frond = (x, y, dx, dy) =>
    `<path d="M${x} ${y} Q${x + dx / 2} ${y + dy - 10} ${x + dx} ${y + dy}
      Q${x + dx / 2} ${y + dy + 6} ${x} ${y} Z" fill="${GREEN}"/>`;
  return wrap(`<g filter="url(#camp-grain-soft)">
    <path d="M30 96 Q26 64 20 44" stroke="${BURGUNDY}" stroke-width="4" fill="none" stroke-linecap="round"/>
    ${frond(20, 44, -17, -9)}${frond(20, 44, 18, -11)}${frond(20, 43, -8, -20)}${frond(20, 43, 11, -18)}
    <path d="M74 96 Q78 70 84 54" stroke="${BURGUNDY}" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    ${frond(84, 54, -15, -8)}${frond(84, 54, 14, -10)}${frond(84, 53, -6, -17)}${frond(84, 53, 9, -15)}
  </g>`, { size, viewBox: '0 0 110 100' });
}

export function sunburst({ size = 120, count = 18 } = {}) {
  return wrap(`${rays(60, 60, 60, count, MUSTARD, 0.5)}
    ${rays(60, 60, 42, count, MARIGOLD, 0.7)}
    <circle cx="60" cy="60" r="20" fill="${TERRACOTTA}"/>
    <circle cx="60" cy="60" r="20" fill="none" stroke="${BURGUNDY}" stroke-width="2.4"/>`,
    { size });
}

export function moonStars({ size = 110 } = {}) {
  const star = (x, y, r, fill) => {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.42 : r;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      d += `${i ? 'L' : 'M'}${(x + rr * Math.cos(a)).toFixed(2)} ${(y + rr * Math.sin(a)).toFixed(2)}`;
    }
    return `<path d="${d}Z" fill="${fill}"/>`;
  };
  return wrap(`<g filter="url(#camp-grain-soft)">
    <path d="M62 14 a34 34 0 1 0 22 62 A30 30 0 1 1 62 14 Z" fill="${MUSTARD}"/>
    ${star(20, 24, 8, MARIGOLD)}${star(90, 34, 6, TERRACOTTA)}
    ${star(28, 76, 5.4, LAGOON)}${star(78, 92, 7, MARIGOLD)}${star(52, 100, 4.2, MUSTARD)}
  </g>`, { size, viewBox: '0 0 110 110' });
}

export function mountains({ size = 150 } = {}) {
  return wrap(`<g filter="url(#camp-grain-soft)">
    ${rays(75, 52, 58, 14, MUSTARD, 0.34)}
    <circle cx="75" cy="52" r="15" fill="${MARIGOLD}"/>
    <path d="M0 74 L26 42 L44 62 L66 30 L90 60 L112 40 L150 74 Z" fill="${BURGUNDY}"/>
    <path d="M0 80 L30 60 L58 76 L88 56 L120 78 L150 64 V100 H0 Z" fill="${GREEN}"/>
    <path d="M0 90 Q38 80 75 90 Q112 100 150 90 V100 H0 Z" fill="#013830"/>
  </g>`, { size, viewBox: '0 0 150 100' });
}

export function guitarAmp({ size = 110 } = {}) {
  return wrap(`<g filter="url(#camp-grain-soft)">
    <rect x="12" y="30" width="54" height="56" rx="5" fill="${BURGUNDY}"/>
    <rect x="18" y="36" width="42" height="34" rx="3" fill="${CHARCOAL}"/>
    <rect x="18" y="36" width="42" height="34" rx="3" fill="none" stroke="${MUSTARD}" stroke-width="1.4"/>
    <g fill="${MUSTARD}" opacity="0.5">
      ${Array.from({ length: 5 }, (_, r) => Array.from({ length: 6 }, (_, c) =>
        `<circle cx="${22 + c * 7}" cy="${40 + r * 6.4}" r="1.5"/>`).join('')).join('')}
    </g>
    <circle cx="26" cy="78" r="3.2" fill="${MUSTARD}"/><circle cx="36" cy="78" r="3.2" fill="${MARIGOLD}"/>
    <circle cx="46" cy="78" r="3.2" fill="${MUSTARD}"/>
    <path d="M86 20 L86 58" stroke="${CHARCOAL}" stroke-width="4" stroke-linecap="round"/>
    <rect x="81" y="12" width="10" height="9" rx="2" fill="${CHARCOAL}"/>
    <ellipse cx="86" cy="68" rx="16" ry="14" fill="${TERRACOTTA}"/>
    <ellipse cx="86" cy="72" rx="10" ry="9" fill="${MARIGOLD}"/>
    <circle cx="86" cy="68" r="4" fill="${CHARCOAL}"/>
  </g>`, { size, viewBox: '0 0 110 100' });
}

export function vinyl({ size = 100 } = {}) {
  return wrap(`<g filter="url(#camp-grain-soft)">
    <circle cx="50" cy="50" r="44" fill="${CHARCOAL}"/>
    ${[38, 32, 26].map((r) => `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${CANVAS}" stroke-width="0.9" opacity="0.28"/>`).join('')}
    <circle cx="50" cy="50" r="17" fill="${MARIGOLD}"/>
    ${rays(50, 50, 17, 8, TERRACOTTA, 0.8)}
    <circle cx="50" cy="50" r="3.4" fill="${CANVAS}"/>
  </g>`, { size, viewBox: '0 0 100 100' });
}

export function campfire({ size = 100 } = {}) {
  return wrap(`<g filter="url(#camp-grain-soft)">
    <path d="M18 84 L82 70" stroke="${BURGUNDY}" stroke-width="7" stroke-linecap="round"/>
    <path d="M22 70 L78 84" stroke="${BURGUNDY}" stroke-width="7" stroke-linecap="round"/>
    <path d="M50 16 Q64 36 60 50 Q74 44 70 58 Q66 74 50 74 Q34 74 30 58 Q26 44 40 50 Q36 36 50 16 Z" fill="${TERRACOTTA}"/>
    <path d="M50 30 Q60 44 56 54 Q52 66 50 66 Q44 66 42 54 Q40 44 50 30 Z" fill="${MARIGOLD}"/>
    <path d="M50 44 Q55 53 52 60 Q50 64 48 60 Q46 53 50 44 Z" fill="${MUSTARD}"/>
  </g>`, { size, viewBox: '0 0 100 100' });
}

export function suitcase({ size = 110 } = {}) {
  return wrap(`<g filter="url(#camp-grain-soft)">
    <rect x="14" y="30" width="82" height="56" rx="7" fill="${BURGUNDY}"/>
    <rect x="20" y="36" width="70" height="44" rx="4" fill="${CANVAS}"/>
    <path d="M42 30 V22 a13 13 0 0 1 26 0 v8" fill="none" stroke="${CHARCOAL}" stroke-width="4"/>
    <rect x="20" y="48" width="70" height="7" fill="${TERRACOTTA}"/>
    <rect x="20" y="60" width="70" height="7" fill="${LAGOON}"/>
    <circle cx="34" cy="42" r="4.4" fill="${MARIGOLD}"/>
    <circle cx="76" cy="72" r="5" fill="${MUSTARD}"/>
  </g>`, { size, viewBox: '0 0 110 100' });
}

export function wave({ size = 160 } = {}) {
  return wrap(`<g>
    <path d="M0 40 Q20 24 40 40 Q60 56 80 40 Q100 24 120 40 Q140 56 160 40 V60 H0 Z" fill="${LAGOON}"/>
    <path d="M0 50 Q20 36 40 50 Q60 64 80 50 Q100 36 120 50 Q140 64 160 50 V60 H0 Z" fill="${GREEN}"/>
  </g>`, { size, viewBox: '0 0 160 60' });
}

/* An ornamental border strip for section heads. */
export function ornamentRow({ size = 180 } = {}) {
  let out = '';
  for (let i = 0; i < 7; i++) {
    const x = 14 + i * 26;
    out += i % 2
      ? `<circle cx="${x}" cy="12" r="5.5" fill="${MARIGOLD}"/><circle cx="${x}" cy="12" r="2.2" fill="${BURGUNDY}"/>`
      : `<path d="M${x} 4 l4 7 -4 7 -4 -7z" fill="${LAGOON}"/>`;
  }
  return wrap(`<path d="M0 12 H180" stroke="${GREEN}" stroke-width="2"/>${out}`,
    { size, viewBox: '0 0 180 24' });
}

/* ------------------------------------------------------------- nav icons
   Line icons at 24px, stroked in currentColor so they inherit the nav's
   Canvas-on-green pairing. Decorative: the nav link's text is the label. */
const icon = (body) => `<svg viewBox="0 0 24 24" width="24" height="24" fill="none"
  stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"
  aria-hidden="true" focusable="false">${body}</svg>`;

export const icons = {
  home:     () => icon('<path d="M3 11.2 12 4l9 7.2"/><path d="M5.6 9.8V20h12.8V9.8"/><path d="M9.8 20v-5.3h4.4V20"/>'),
  schedule: () => icon('<rect x="3.2" y="5" width="17.6" height="15.5" rx="2.2"/><path d="M3.2 10h17.6M8 3.2v3.4M16 3.2v3.4"/><path d="M7.4 14h3M13.6 14h3M7.4 17.3h3"/>'),
  crew:     () => icon('<circle cx="9" cy="8.4" r="3.4"/><path d="M3 20c0-3.3 2.7-5.4 6-5.4s6 2.1 6 5.4"/><path d="M16.2 5.6a3.2 3.2 0 0 1 0 6.3"/><path d="M17.6 14.9c2 .7 3.4 2.4 3.4 5.1"/>'),
  trip:     () => icon('<rect x="3" y="7.6" width="18" height="12.4" rx="2.2"/><path d="M8.6 7.6V5.8a2 2 0 0 1 2-2h2.8a2 2 0 0 1 2 2v1.8"/><path d="M3 13.2h18"/>'),
  more:     () => icon('<circle cx="5.2" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="18.8" cy="12" r="1.5" fill="currentColor" stroke="none"/>'),
  back:     () => icon('<path d="M15 5l-7 7 7 7"/>'),
  plus:     () => icon('<path d="M12 5v14M5 12h14"/>'),
  check:    () => icon('<path d="M4.5 12.8l4.7 4.6L19.5 7"/>'),
  warn:     () => icon('<path d="M12 4.5 21 19.5H3z"/><path d="M12 10v4"/><circle cx="12" cy="16.8" r=".9" fill="currentColor" stroke="none"/>'),
  pin:      () => icon('<path d="M12 21s7-6.3 7-11a7 7 0 1 0-14 0c0 4.7 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>'),
  plane:    () => icon('<path d="M3 13.2l18-6.4-5 12.6-3.2-5z"/><path d="M12.8 14.4 9.6 19v-5.8"/>'),
  money:    () => icon('<rect x="2.6" y="6.4" width="18.8" height="11.2" rx="2"/><circle cx="12" cy="12" r="2.8"/><path d="M6 12h.01M18 12h.01"/>'),
  badgeIcon:() => icon('<circle cx="12" cy="10" r="6"/><path d="M8.6 15.2 7.4 21l4.6-2.3L16.6 21l-1.2-5.8"/>'),
  book:     () => icon('<path d="M4 4.6h6a2.6 2.6 0 0 1 2 1.2 2.6 2.6 0 0 1 2-1.2h6v13.2h-6a2.6 2.6 0 0 0-2 1.2 2.6 2.6 0 0 0-2-1.2H4z"/>'),
  music:    () => icon('<circle cx="7" cy="17.4" r="2.8"/><circle cx="18" cy="15.4" r="2.8"/><path d="M9.8 17.4V7l11-2v10.4"/>'),
  camera:   () => icon('<rect x="2.8" y="7" width="18.4" height="13" rx="2.4"/><circle cx="12" cy="13.6" r="3.6"/><path d="M8.6 7l1.4-2.6h4l1.4 2.6"/>'),
  map:      () => icon('<path d="M9.2 4.4 3 6.6v13l6.2-2.2 5.6 2.2L21 17.4v-13l-6.2 2.2z"/><path d="M9.2 4.4v13M14.8 6.6v13"/>'),
  gear:     () => icon('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M4.5 7.8l2.3 1.3M17.2 14.9l2.3 1.3M4.5 16.2l2.3-1.3M17.2 9.1l2.3-1.3"/>'),
};


/* ===========================================================================
   MERIT BADGES  (appended; nothing above this line is changed)
   ---------------------------------------------------------------------------
   Eight medallions, drawn flat with a stitched edge rather than shaded, which
   is what an original vector can honestly do. They sit inside .merit-badge,
   which supplies the outer ring and the Marigold thread line, so each of
   these draws only the cloth field and the device on it.

   Colour is restricted on purpose. Graphic shapes use Camp Green, Burgundy,
   Terracotta, Lagoon, and Canvas only. Marigold and Mustard appear nowhere
   except as stitching, which is why the single dashed ring below is the one
   place either is allowed. Night Owl is Burgundy rather than the navy of the
   reference sheet, because navy is not in this palette.
   =========================================================================== */

const medallion = (fill, device, { size = 64, label = '' } = {}) => wrap(`
  <circle cx="50" cy="50" r="46" fill="${fill}"/>
  <circle cx="50" cy="50" r="41" fill="none" stroke="${MUSTARD}" stroke-width="2"
          stroke-dasharray="5 4" stroke-linecap="round" opacity="0.85"/>
  <g filter="url(#camp-grain-soft)">${device}</g>`,
  { size, viewBox: '0 0 100 100', label });

export const badgeCampfire = (o = {}) => medallion(GREEN, `
  <path d="M50 24 C57 34 62 39 62 48 a12 12 0 0 1-24 0 c0-7 6-12 12-24 Z" fill="${TERRACOTTA}"/>
  <path d="M50 36 C54 42 56 45 56 50 a6 6 0 0 1-12 0 c0-4 3-8 6-14 Z" fill="${CANVAS}"/>
  <path d="M28 70 L72 62 M28 62 L72 70" stroke="${CANVAS}" stroke-width="6" stroke-linecap="round"/>
  <path d="M28 70 L72 62 M28 62 L72 70" stroke="${BURGUNDY}" stroke-width="2" stroke-linecap="round"/>`, o);

export const badgeCenote = (o = {}) => medallion(LAGOON, `
  <path d="M22 44 Q50 14 78 44 L78 50 Q50 28 22 50 Z" fill="${GREEN}"/>
  <path d="M34 26 L34 44 M46 20 L46 40 M58 21 L58 41 M70 28 L70 46"
        stroke="${GREEN}" stroke-width="3" stroke-linecap="round"/>
  <path d="M24 60 Q36 54 48 60 T74 60" stroke="${CANVAS}" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M24 72 Q36 66 48 72 T74 72" stroke="${CANVAS}" stroke-width="4" fill="none" stroke-linecap="round"/>`, o);

export const badgeNightOwl = (o = {}) => medallion(BURGUNDY, `
  <path d="M62 24 a26 26 0 1 0 14 44 a22 22 0 1 1-14-44 Z" fill="${CANVAS}"/>
  <path d="M34 34 l3 7 7 3 -7 3 -3 7 -3-7 -7-3 7-3 Z" fill="${CANVAS}"/>
  <path d="M68 74 l2 5 5 2 -5 2 -2 5 -2-5 -5-2 5-2 Z" fill="${CANVAS}"/>
  <circle cx="30" cy="62" r="2.6" fill="${CANVAS}"/>
  <circle cx="54" cy="80" r="2.2" fill="${CANVAS}"/>`, o);

export const badgeSetlist = (o = {}) => medallion(TERRACOTTA, `
  <circle cx="38" cy="52" r="23" fill="${GREEN}"/>
  <circle cx="38" cy="52" r="15" fill="none" stroke="${CANVAS}" stroke-width="1.6" opacity="0.85"/>
  <circle cx="38" cy="52" r="6" fill="${CANVAS}"/>
  <circle cx="38" cy="52" r="2" fill="${GREEN}"/>
  <path d="M66 70 a11 11 0 1 1 6-19 a9 9 0 1 1-6 19 Z" fill="${CANVAS}"/>
  <circle cx="67" cy="62" r="4" fill="${GREEN}"/>
  <path d="M72 50 L80 28" stroke="${CANVAS}" stroke-width="4" stroke-linecap="round"/>
  <path d="M78 30 l6 2" stroke="${CANVAS}" stroke-width="3" stroke-linecap="round"/>`, o);

export const badgeAgave = (o = {}) => medallion(LAGOON, `
  <g fill="${GREEN}" stroke="${CANVAS}" stroke-width="1.4">
    <path d="M50 78 Q44 54 24 36 Q40 44 50 70 Z"/>
    <path d="M50 78 Q56 54 76 36 Q60 44 50 70 Z"/>
    <path d="M50 78 Q42 52 34 24 Q50 42 50 70 Z"/>
    <path d="M50 78 Q58 52 66 24 Q50 42 50 70 Z"/>
    <path d="M50 80 Q48 50 50 18 Q52 50 50 80 Z"/>
  </g>
  <path d="M26 80 Q50 74 74 80" stroke="${CANVAS}" stroke-width="4" fill="none" stroke-linecap="round"/>`, o);

export const badgePalms = (o = {}) => medallion(GREEN, `
  <circle cx="68" cy="40" r="13" fill="${TERRACOTTA}"/>
  <path d="M36 78 Q33 56 39 38" stroke="${CANVAS}" stroke-width="5" fill="none" stroke-linecap="round"/>
  <g stroke="${CANVAS}" stroke-width="5" fill="none" stroke-linecap="round">
    <path d="M39 38 Q25 30 15 38"/><path d="M39 38 Q53 30 63 38"/>
    <path d="M39 38 Q30 24 33 14"/><path d="M39 38 Q51 26 59 22"/>
  </g>
  <path d="M14 78 Q50 70 86 78" stroke="${CANVAS}" stroke-width="6" fill="none" stroke-linecap="round"/>`, o);

export const badgeTraveler = (o = {}) => medallion(BURGUNDY, `
  <rect x="24" y="38" width="52" height="38" rx="5" fill="${CANVAS}"/>
  <rect x="24" y="38" width="52" height="38" rx="5" fill="none" stroke="${GREEN}" stroke-width="2"/>
  <path d="M40 38 L40 30 a4 4 0 0 1 4-4 h12 a4 4 0 0 1 4 4 L60 38" fill="none"
        stroke="${CANVAS}" stroke-width="4" stroke-linecap="round"/>
  <path d="M24 54 L76 54" stroke="${GREEN}" stroke-width="3"/>
  <circle cx="50" cy="65" r="6" fill="${LAGOON}"/>
  <path d="M50 61 L52 65 L50 69 L48 65 Z" fill="${CANVAS}"/>`, o);

export const badgeSunburst = (o = {}) => medallion(TERRACOTTA, `
  <g stroke="${CANVAS}" stroke-width="4" stroke-linecap="round">
    <path d="M50 44 L50 16"/><path d="M50 44 L30 24"/><path d="M50 44 L70 24"/>
    <path d="M50 44 L20 36"/><path d="M50 44 L80 36"/>
  </g>
  <path d="M26 58 a24 24 0 0 1 48 0 Z" fill="${CANVAS}"/>
  <path d="M20 66 Q32 60 44 66 T68 66 T84 66" stroke="${LAGOON}" stroke-width="4" fill="none" stroke-linecap="round"/>
  <path d="M20 76 Q32 70 44 76 T68 76 T84 76" stroke="${LAGOON}" stroke-width="4" fill="none" stroke-linecap="round"/>`, o);

/* art_key from the database -> the function that draws it */
export const meritBadgeArt = {
  badgeCampfire, badgeCenote, badgeNightOwl, badgeSetlist,
  badgeAgave, badgePalms, badgeTraveler, badgeSunburst,
};

export const art = {
  logoBadge, logoCrest, logoPennant, logoMark, marigoldFlower, agave, palms,
  sunburst, moonStars, mountains, guitarAmp, vinyl, campfire, suitcase, wave,
  ornamentRow, grainDefs, icons,
  badgeCampfire, badgeCenote, badgeNightOwl, badgeSetlist,
  badgeAgave, badgePalms, badgeTraveler, badgeSunburst, meritBadgeArt,
};

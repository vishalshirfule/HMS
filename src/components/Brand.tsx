// Hospital brand pieces for the sign-in page: a logo mark and a line drawing of the hospital building.
// Colours come from theme tokens, so both follow light and dark mode.

const ink = 'var(--color-icon-teal)';
const face = 'var(--color-background-surface)';
const glass = 'var(--color-data-teal-1)';
const leaf = 'var(--color-data-teal-2)';

export function HospitalMark({size = 44}: {size?: number}) {
  return (
    <svg width={size} height={size} viewBox="0 0 44 44" role="img" aria-label="Hospital logo">
      <rect x="0" y="0" width="44" height="44" rx="12" fill={ink} />
      <path d="M18 9h8v9h9v8h-9v9h-8v-9H9v-8h9z" fill={face} />
    </svg>
  );
}

const windows = (x0: number, y0: number, cols: number, rows: number, dx: number, dy: number, w: number, h: number) =>
  Array.from({length: cols * rows}, (_, i) => (
    <rect key={`${x0}-${i}`} x={x0 + (i % cols) * dx} y={y0 + Math.floor(i / cols) * dy} width={w} height={h} rx="2" fill={glass} stroke={ink} strokeWidth="1.5" />
  ));

export function HospitalIllustration() {
  return (
    <svg viewBox="0 0 480 290" width="100%" role="img" aria-label="Drawing of the hospital building">
      {/* clouds */}
      <path d="M58 52c0-9 8-16 17-15 3-8 11-13 20-11 7 2 11 7 12 13 8 0 14 6 14 13H58z" fill={face} opacity="0.7" />
      <path d="M356 36c0-7 6-12 13-11 3-6 9-9 16-8 5 1 9 5 10 10 6 0 11 5 11 9h-50z" fill={face} opacity="0.7" />

      {/* trees */}
      <line x1="30" y1="270" x2="30" y2="236" stroke={ink} strokeWidth="2" />
      <circle cx="30" cy="222" r="18" fill={leaf} stroke={ink} strokeWidth="2" />
      <line x1="452" y1="270" x2="452" y2="232" stroke={ink} strokeWidth="2" />
      <circle cx="452" cy="216" r="20" fill={leaf} stroke={ink} strokeWidth="2" />

      {/* wings */}
      <rect x="60" y="138" width="124" height="132" rx="4" fill={face} stroke={ink} strokeWidth="2" />
      <rect x="296" y="138" width="124" height="132" rx="4" fill={face} stroke={ink} strokeWidth="2" />
      {windows(76, 156, 3, 3, 36, 36, 22, 20)}
      {windows(312, 156, 3, 3, 36, 36, 22, 20)}

      {/* central block */}
      <rect x="178" y="64" width="124" height="206" rx="4" fill={face} stroke={ink} strokeWidth="2" />
      <circle cx="240" cy="102" r="24" fill={face} stroke={ink} strokeWidth="2" />
      <path d="M234 86h12v10h10v12h-10v10h-12v-10h-10v-12h10z" fill={ink} />
      {windows(194, 142, 3, 2, 34, 34, 22, 20)}

      {/* entrance */}
      <path d="M200 222h80l-8-12h-64z" fill={glass} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <rect x="214" y="222" width="52" height="48" fill={glass} stroke={ink} strokeWidth="2" />
      <line x1="240" y1="222" x2="240" y2="270" stroke={ink} strokeWidth="2" />

      {/* ground */}
      <line x1="8" y1="270" x2="472" y2="270" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <path d="M200 270l-18 18M280 270l18 18" stroke={ink} strokeWidth="1.5" opacity="0.5" />
    </svg>
  );
}

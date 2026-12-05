// Flat drawings of every Floater, on the site's own colours (CSS variables,
// so light and dark follow the theme). On desktop the solid ones (laptop,
// RAM, GPU, CPU) are replaced by three.js models once those are ready.
import type { JSX } from 'react';
import type { Kind } from './layout';

const ink = 'var(--floater-ink)';
const face = 'var(--floater-face)';
const accent = 'var(--accent)';
const wash = 'var(--floater-wash)';

function gearPath(cx: number, cy: number, r: number, teeth: number): string {
  const pts: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a0 = (i / (teeth * 2)) * Math.PI * 2;
    const a1 = ((i + 1) / (teeth * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r : r * 0.78;
    pts.push(`${(cx + rr * Math.cos(a0)).toFixed(1)},${(cy + rr * Math.sin(a0)).toFixed(1)}`);
    pts.push(`${(cx + rr * Math.cos(a1)).toFixed(1)},${(cy + rr * Math.sin(a1)).toFixed(1)}`);
  }
  return 'M' + pts.join('L') + 'Z';
}
const GEAR = gearPath(32, 32, 26, 9);

function Tag({ label, dot }: { label: string; dot: string }) {
  return (
    <svg viewBox="0 0 92 40" className="floater-svg">
      <path d="M6 6h62l16 14-16 14H6a4 4 0 0 1-4-4V10a4 4 0 0 1 4-4z" fill={face} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      <circle cx="72" cy="20" r="3" fill="none" stroke={ink} strokeWidth="2" />
      <circle cx="13" cy="20" r="4" fill={dot} />
      <text x="21" y="24.5" fontSize="12" fontWeight="600" fill={ink} fontFamily="inherit">{label}</text>
    </svg>
  );
}

export const ICONS: Record<Kind, () => JSX.Element> = {
  laptop: () => (
    <svg viewBox="0 0 64 44" className="floater-svg">
      <rect x="9" y="3" width="46" height="30" rx="3" fill={face} stroke={ink} strokeWidth="2.5" />
      <rect x="13" y="7" width="38" height="22" rx="1.5" fill={wash} />
      <rect x="17" y="12" width="18" height="3" rx="1.5" fill={accent} />
      <rect x="17" y="18" width="26" height="2.5" rx="1.25" fill={ink} opacity=".35" />
      <path d="M2 36h60l-4 5H6z" fill={face} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
    </svg>
  ),
  ram: () => (
    <svg viewBox="0 0 64 26" className="floater-svg">
      <path d="M2 3h60v15H36l-2 3h-4l-2-3H2z" fill={face} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      {[6, 19, 38, 51].map((x) => <rect key={x} x={x} y="6" width="9" height="8" rx="1" fill={ink} opacity=".8" />)}
      {Array.from({ length: 12 }, (_, i) => <rect key={i} x={5 + i * 4 + (i >= 6 ? 12 : 0)} y="20" width="2" height="4" fill={accent} />)}
    </svg>
  ),
  gpu: () => (
    <svg viewBox="0 0 64 32" className="floater-svg">
      <rect x="2" y="3" width="56" height="24" rx="4" fill={face} stroke={ink} strokeWidth="2" />
      <rect x="58" y="1" width="4" height="30" rx="1" fill={ink} opacity=".7" />
      {[17, 41].map((cx) => (
        <g key={cx}>
          <circle cx={cx} cy="15" r="9" fill={wash} stroke={ink} strokeWidth="2" />
          <path d={`M${cx} 15l0-7M${cx} 15l6 4M${cx} 15l-6 4`} stroke={ink} strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
      <rect x="10" y="27" width="30" height="3" fill={accent} />
    </svg>
  ),
  cpu: () => (
    <svg viewBox="0 0 64 64" className="floater-svg">
      {[16, 26, 36, 46].map((p) => (
        <g key={p} stroke={ink} strokeWidth="2.5" strokeLinecap="round">
          <path d={`M${p} 4v6M${p} 54v6M4 ${p}h6M54 ${p}h6`} />
        </g>
      ))}
      <rect x="10" y="10" width="44" height="44" rx="5" fill={face} stroke={ink} strokeWidth="2.5" />
      <rect x="20" y="20" width="24" height="24" rx="3" fill={wash} stroke={ink} strokeWidth="2" />
      <circle cx="16" cy="16" r="2" fill={accent} />
    </svg>
  ),
  'tag-shopee': () => <Tag label="Shopee" dot="#ee4d2d" />,
  'tag-lazada': () => <Tag label="Lazada" dot="#1a3fd6" />,
  'icon-gear': () => (
    <svg viewBox="0 0 64 64" className="floater-svg">
      <path d={GEAR} fill={face} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="8" fill={wash} stroke={ink} strokeWidth="2.5" />
    </svg>
  ),
  'icon-code': () => (
    <svg viewBox="0 0 64 64" className="floater-svg">
      <rect x="3" y="3" width="58" height="58" rx="14" fill={face} stroke={ink} strokeWidth="2.5" />
      <path d="M24 22 14 32l10 10M40 22l10 10-10 10" fill="none" stroke={ink} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M35 18 29 46" stroke={accent} strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  ),
  'icon-ruler': () => (
    <svg viewBox="0 0 64 64" className="floater-svg">
      <path d="M6 58V6l52 52z" fill={face} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M16 48V30l18 18z" fill={wash} stroke={ink} strokeWidth="2" strokeLinejoin="round" />
      {[14, 22, 30, 38, 46].map((y) => <path key={y} d={`M6 ${y}h${y % 16 === 14 ? 7 : 4}`} stroke={accent} strokeWidth="2" />)}
    </svg>
  ),
  'icon-cap': () => (
    <svg viewBox="0 0 64 48" className="floater-svg">
      <path d="M14 22v12c0 6 36 6 36 0V22" fill={wash} stroke={ink} strokeWidth="2.5" />
      <path d="M32 4 62 17 32 30 2 17z" fill={face} stroke={ink} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M54 21v14" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="54" cy="37" r="3" fill={accent} />
    </svg>
  ),
};

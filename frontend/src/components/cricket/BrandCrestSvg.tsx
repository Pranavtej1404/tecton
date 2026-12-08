export interface BrandCrestSvgProps {
  className?: string;
}

/**
 * Tecton Turf club crest: framed pitch rectangle, three stumps, bails, and red ball.
 */
export function BrandCrestSvg({ className = 'w-8 h-8' }: BrandCrestSvgProps) {
  return (
    <svg className={`${className} shrink-0`} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <rect x="1.5" y="1.5" width="33" height="33" rx="3" stroke="#C9BEA8" strokeWidth="1.5" />
      <line x1="12" y1="9" x2="12" y2="27" stroke="#EAE5D8" strokeWidth="2" strokeLinecap="round" />
      <line x1="18" y1="9" x2="18" y2="27" stroke="#EAE5D8" strokeWidth="2" strokeLinecap="round" />
      <line x1="24" y1="9" x2="24" y2="27" stroke="#EAE5D8" strokeWidth="2" strokeLinecap="round" />
      <line x1="10.5" y1="9" x2="25.5" y2="9" stroke="#C9BEA8" strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="27" cy="24" r="4" fill="#B84438" stroke="#EAE5D8" strokeWidth="0.75" />
    </svg>
  );
}

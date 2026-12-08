import { motion, useReducedMotion } from 'framer-motion';

export interface CricketBallMarkProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  layoutId?: string;
  className?: string;
  animated?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<CricketBallMarkProps['size']>, string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-6 h-6',
  lg: 'w-8 h-8',
};

/**
 * Signature red leather cricket ball with curved dashed seam stitching.
 */
export function CricketBallMark({
  size = 'sm',
  layoutId,
  className = '',
  animated = false,
}: CricketBallMarkProps) {
  const prefersReducedMotion = useReducedMotion();
  const gradientId = `cricketBallGrad-${size}`;

  const svg = (
    <svg
      className={`${SIZE_CLASSES[size]} shrink-0 ${className}`.trim()}
      viewBox="0 0 32 32"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={gradientId} cx="35%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#D9584A" />
          <stop offset="60%" stopColor="#B84438" />
          <stop offset="100%" stopColor="#78251C" />
        </radialGradient>
      </defs>
      <circle cx="16" cy="16" r="14" fill={`url(#${gradientId})`} />
      <path
        d="M9.5 6C14 11.5 14 20.5 9.5 26"
        stroke="#EAE5D8"
        strokeWidth="1.6"
        strokeDasharray="2.2 1.8"
        fill="none"
      />
      <path
        d="M22.5 6C18 11.5 18 20.5 22.5 26"
        stroke="#EAE5D8"
        strokeWidth="1.6"
        strokeDasharray="2.2 1.8"
        fill="none"
      />
    </svg>
  );

  if (layoutId && !prefersReducedMotion) {
    return (
      <motion.span
        layoutId={layoutId}
        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
        className="inline-flex items-center justify-center shrink-0"
      >
        {svg}
      </motion.span>
    );
  }

  if (animated && !prefersReducedMotion) {
    return (
      <motion.span
        initial={{ rotate: -20, scale: 0.9 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="inline-flex items-center justify-center shrink-0"
      >
        {svg}
      </motion.span>
    );
  }

  return <span className="inline-flex items-center justify-center shrink-0">{svg}</span>;
}

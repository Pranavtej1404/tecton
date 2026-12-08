import { motion, useReducedMotion } from 'framer-motion';

export interface BowlingCelebrationVisualProps {
  /**
   * Must ONLY be true after authentic backend confirmation.
   */
  animate?: boolean;
  caption?: string;
  statusLabel?: string;
  compact?: boolean;
}

/**
 * Signature confirmation visual: red leather cricket ball rolls down the pitch
 * and strikes three stumps. Respects prefers-reduced-motion.
 */
export function BowlingCelebrationVisual({
  animate = false,
  caption = 'Clean bowled — pitch reserved for your squad',
  statusLabel = 'CONFIRMED',
  compact = false,
}: BowlingCelebrationVisualProps) {
  const prefersReducedMotion = useReducedMotion();
  const shouldAnimate = animate && !prefersReducedMotion;
  const settledPose = animate && prefersReducedMotion;

  return (
    <div className="bg-deep-pitch text-on-deep-pitch border border-boundary-sand rounded-md p-4 md:p-6">
      {/* Desktop / tablet full pitch composition */}
      <div className={compact ? 'hidden' : 'hidden md:block'}>
        <svg
          viewBox="0 0 460 110"
          className="w-full h-28"
          aria-label="Red cricket ball rolling down the pitch into three stumps"
        >
          <defs>
            <radialGradient id="celebrateBallDesk" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#DF6456" />
              <stop offset="55%" stopColor="#B84438" />
              <stop offset="100%" stopColor="#6D2018" />
            </radialGradient>
          </defs>
          <rect x="10" y="76" width="440" height="18" rx="2" fill="#87947A" opacity="0.4" />
          <line
            x1="20"
            y1="85"
            x2="440"
            y2="85"
            stroke="#C9BEA8"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <line x1="400" y1="68" x2="400" y2="96" stroke="#EAE5D8" strokeWidth="2" />

          {/* Stumps + bails */}
          <motion.g
            animate={
              shouldAnimate
                ? { rotate: [0, 0, -20], x: [0, 0, -5] }
                : settledPose
                  ? { rotate: -18, x: -4 }
                  : { rotate: 0, x: 0 }
            }
            transition={{ duration: 1.35, times: [0, 0.72, 1], ease: 'easeOut' }}
            style={{ transformOrigin: '408px 84px' }}
          >
            <rect x="406" y="34" width="4" height="50" rx="1" fill="#EAE5D8" />
          </motion.g>
          <motion.g
            animate={
              shouldAnimate
                ? { rotate: [0, 0, 9], y: [0, 0, -3] }
                : settledPose
                  ? { rotate: 8, y: -3 }
                  : { rotate: 0, y: 0 }
            }
            transition={{ duration: 1.35, times: [0, 0.72, 1], ease: 'easeOut' }}
            style={{ transformOrigin: '416px 84px' }}
          >
            <rect x="414" y="34" width="4" height="50" rx="1" fill="#EAE5D8" />
          </motion.g>
          <motion.g
            animate={
              shouldAnimate
                ? { rotate: [0, 0, 24], x: [0, 0, 6] }
                : settledPose
                  ? { rotate: 22, x: 5 }
                  : { rotate: 0, x: 0 }
            }
            transition={{ duration: 1.35, times: [0, 0.72, 1], ease: 'easeOut' }}
            style={{ transformOrigin: '424px 84px' }}
          >
            <rect x="422" y="34" width="4" height="50" rx="1" fill="#EAE5D8" />
          </motion.g>

          {/* Flying bail accent */}
          <motion.rect
            x="408"
            y="31"
            width="16"
            height="3"
            rx="1"
            fill="#C9BEA8"
            animate={
              shouldAnimate
                ? { x: [0, 0, 14], y: [0, 0, -14], rotate: [0, 0, 38], opacity: [1, 1, 0.85] }
                : settledPose
                  ? { x: 14, y: -12, rotate: 32 }
                  : { x: 0, y: 0, rotate: 0 }
            }
            transition={{ duration: 1.35, times: [0, 0.72, 1], ease: 'easeOut' }}
          />

          {/* Rolling Cricket Ball */}
          <motion.g
            animate={
              shouldAnimate
                ? { x: [0, 348, 366], rotate: [0, 540, 610] }
                : settledPose
                  ? { x: 366, rotate: 0 }
                  : { x: 0, rotate: 0 }
            }
            transition={{ duration: 1.35, times: [0, 0.75, 1], ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: '32px 70px' }}
          >
            <circle
              cx="32"
              cy="70"
              r="14"
              fill="url(#celebrateBallDesk)"
              stroke="#EAE5D8"
              strokeWidth="1"
            />
            <path
              d="M25 60C30 66 30 74 25 80"
              stroke="#EAE5D8"
              strokeWidth="1.5"
              strokeDasharray="2 1.5"
              fill="none"
            />
            <path
              d="M39 60C34 66 34 74 39 80"
              stroke="#EAE5D8"
              strokeWidth="1.5"
              strokeDasharray="2 1.5"
              fill="none"
            />
          </motion.g>
        </svg>
      </div>

      {/* Mobile compact pitch composition */}
      <div className={compact ? 'block' : 'block md:hidden'}>
        <svg viewBox="0 0 300 74" className="w-full h-20" aria-label="Cricket ball hitting stumps">
          <defs>
            <radialGradient id="celebrateBallMob" cx="35%" cy="35%" r="65%">
              <stop offset="0%" stopColor="#DF6456" />
              <stop offset="60%" stopColor="#B84438" />
              <stop offset="100%" stopColor="#6D2018" />
            </radialGradient>
          </defs>
          <line
            x1="12"
            y1="58"
            x2="288"
            y2="58"
            stroke="#C9BEA8"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <motion.rect
            x="256"
            y="20"
            width="3.5"
            height="38"
            fill="#EAE5D8"
            animate={
              shouldAnimate
                ? { rotate: [0, 0, -16] }
                : settledPose
                  ? { rotate: -16 }
                  : { rotate: 0 }
            }
            transition={{ duration: 1.25, times: [0, 0.72, 1], ease: 'easeOut' }}
            style={{ transformOrigin: '258px 58px' }}
          />
          <motion.rect
            x="263"
            y="20"
            width="3.5"
            height="38"
            fill="#EAE5D8"
            animate={
              shouldAnimate
                ? { rotate: [0, 0, 8] }
                : settledPose
                  ? { rotate: 8 }
                  : { rotate: 0 }
            }
            transition={{ duration: 1.25, times: [0, 0.72, 1], ease: 'easeOut' }}
            style={{ transformOrigin: '265px 58px' }}
          />
          <motion.rect
            x="270"
            y="20"
            width="3.5"
            height="38"
            fill="#EAE5D8"
            animate={
              shouldAnimate
                ? { rotate: [0, 0, 20] }
                : settledPose
                  ? { rotate: 20 }
                  : { rotate: 0 }
            }
            transition={{ duration: 1.25, times: [0, 0.72, 1], ease: 'easeOut' }}
            style={{ transformOrigin: '272px 58px' }}
          />
          <motion.g
            animate={
              shouldAnimate
                ? { x: [0, 222], rotate: [0, 540] }
                : settledPose
                  ? { x: 222, rotate: 0 }
                  : { x: 0, rotate: 0 }
            }
            transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformOrigin: '24px 46px' }}
          >
            <circle
              cx="24"
              cy="46"
              r="10"
              fill="url(#celebrateBallMob)"
              stroke="#EAE5D8"
              strokeWidth="1"
            />
            <path d="M19 39C23 43 23 49 19 53" stroke="#EAE5D8" strokeWidth="1.2" fill="none" />
          </motion.g>
        </svg>
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-boundary-sand/30 text-body-sm text-on-deep-pitch gap-3">
        <span>{caption}</span>
        <span className="font-mono text-mono-sm uppercase shrink-0">{statusLabel}</span>
      </div>
    </div>
  );
}

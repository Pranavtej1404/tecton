import { motion, useReducedMotion } from 'framer-motion';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';

export interface BookingProcessingPitchProps {
  label?: string;
}

/**
 * Sprint 7: Pitch-inspired loading animation shown strictly while a real
 * booking request is in-flight to the backend.
 */
export function BookingProcessingPitch({
  label = 'Locking slots and confirming reservation...',
}: BookingProcessingPitchProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-deep-pitch text-on-deep-pitch border border-boundary-sand rounded-sm p-4 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-label text-label-sm uppercase tracking-wider">{label}</span>
        <span className="font-mono text-mono-sm text-boundary-sand">SYNC</span>
      </div>

      <div className="relative h-6 flex items-center overflow-hidden">
        <div className="w-full h-0.5 bg-boundary-sand/40 rounded-full" />
        <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 border-t border-dashed border-boundary-sand/70" />
        {prefersReducedMotion ? (
          <div className="absolute left-1/2 -translate-x-1/2">
            <CricketBallMark size="sm" />
          </div>
        ) : (
          <motion.div
            className="absolute left-0"
            animate={{ x: ['0%', '88%', '0%'], rotate: [0, 360, 0] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
            style={{ width: '100%' }}
          >
            <CricketBallMark size="sm" />
          </motion.div>
        )}
      </div>
    </div>
  );
}

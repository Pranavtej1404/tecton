import { motion, useReducedMotion } from 'framer-motion';
import { Ban, Check, Lock } from 'lucide-react';
import type { HourlySlot } from '@/types/booking';

export interface SlotGridProps {
  slots: HourlySlot[];
  selectedHours: number[];
  onToggleSlot: (hour: number) => void;
  columnsClassName?: string;
}

export function SlotGrid({
  slots,
  selectedHours,
  onToggleSlot,
  columnsClassName = 'grid-cols-2 sm:grid-cols-3',
}: SlotGridProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className={`grid ${columnsClassName} gap-2.5 sm:gap-3`}>
      {slots.map((slot) => {
        const isSelected = selectedHours.includes(slot.hour);

        if (isSelected) {
          return (
            <motion.button
              key={slot.hour}
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              onClick={() => onToggleSlot(slot.hour)}
              aria-pressed="true"
              className="min-h-[60px] sm:min-h-[68px] p-3 rounded-sm border bg-cricket-red text-on-cricket-red border-cricket-red text-left flex flex-col justify-between transition-colors duration-state-change"
            >
              <div className="flex items-center justify-between w-full gap-1.5">
                <span className="font-mono text-mono-sm sm:text-mono-md font-medium tabular-nums">
                  {slot.label}
                </span>
                <span className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-warm-beige text-ink border border-ink shrink-0">
                  <Check className="w-2.5 h-2.5" aria-hidden="true" />
                </span>
              </div>
              <span className="font-label text-label-sm uppercase">Selected · 1 Hr</span>
            </motion.button>
          );
        }

        const selectable =
          slot.isSelectable ?? (slot.state === 'available' || slot.state === 'cancelled_open');

        if (selectable) {
          return (
            <motion.button
              key={slot.hour}
              type="button"
              whileHover={prefersReducedMotion ? undefined : { y: -1 }}
              whileTap={prefersReducedMotion ? undefined : { scale: 0.98 }}
              onClick={() => onToggleSlot(slot.hour)}
              aria-pressed="false"
              className="min-h-[60px] sm:min-h-[68px] p-3 rounded-sm border bg-muted-beige text-on-muted-beige border-boundary-sand hover:border-cricket-red text-left flex flex-col justify-between transition-colors duration-state-change"
            >
              <span className="font-mono text-mono-sm sm:text-mono-md tabular-nums">
                {slot.label}
              </span>
              <span className="font-label text-label-sm uppercase text-deep-pitch">Available</span>
            </motion.button>
          );
        }

        const stateConfig =
          slot.state === 'booked'
            ? {
                classes: 'bg-deep-pitch text-on-deep-pitch border-deep-pitch',
                label: 'Booked',
                icon: <Check className="w-3.5 h-3.5 shrink-0 opacity-85" aria-hidden="true" />,
              }
            : slot.state === 'locked'
              ? {
                  classes: 'bg-pitch-ochre text-on-pitch-ochre border-pitch-ochre',
                  label: 'Temp Locked',
                  icon: <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />,
                }
              : {
                  classes: 'bg-slate-moss text-on-slate-moss border-slate-moss',
                  label: slot.isPast ? 'Past Slot' : 'Admin Blocked',
                  icon: <Ban className="w-3.5 h-3.5 shrink-0 opacity-85" aria-hidden="true" />,
                };

        return (
          <button
            key={slot.hour}
            type="button"
            disabled
            className={`min-h-[60px] sm:min-h-[68px] p-3 rounded-sm border text-left flex flex-col justify-between cursor-not-allowed ${stateConfig.classes}`}
          >
            <div className="flex items-center justify-between gap-1.5 w-full">
              <span className="font-mono text-mono-sm sm:text-mono-md tabular-nums">
                {slot.label}
              </span>
              {stateConfig.icon}
            </div>
            <span className="font-label text-label-sm uppercase">{stateConfig.label}</span>
          </button>
        );
      })}
    </div>
  );
}

import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Ban, Check, Clock, Lock } from 'lucide-react';
import type { HourlySlot } from '@/types/booking';

export interface SlotGridProps {
  slots: HourlySlot[];
  selectedHours: number[];
  onToggleSlot: (hour: number) => void;
  columnsClassName?: string;
  collapsePastByDefault?: boolean;
}

export function SlotGrid({
  slots,
  selectedHours,
  onToggleSlot,
  columnsClassName = 'grid-cols-2 sm:grid-cols-3',
  collapsePastByDefault = false,
}: SlotGridProps) {
  const prefersReducedMotion = useReducedMotion();
  const [showPast, setShowPast] = useState(false);

  const pastSlots = collapsePastByDefault ? slots.filter((s) => s.isPast) : [];
  const shouldHidePast = collapsePastByDefault && pastSlots.length > 0 && !showPast;
  const visibleSlots = shouldHidePast ? slots.filter((s) => !s.isPast) : slots;

  return (
    <div className="flex flex-col gap-3">
      {collapsePastByDefault && pastSlots.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-muted-beige/80 border border-boundary-sand rounded-sm px-3 py-2">
          <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-secondary-ink">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {showPast
              ? `Showing all ${pastSlots.length} earlier slot(s)`
              : `${pastSlots.length} earlier slot(s) passed`}
          </span>
          <button
            type="button"
            onClick={() => setShowPast((prev) => !prev)}
            className="font-label text-label-sm uppercase tracking-wider text-deep-pitch underline underline-offset-4 min-h-[32px] px-1"
          >
            {showPast ? 'Hide Past Slots' : 'Show Past'}
          </button>
        </div>
      )}

      {visibleSlots.length === 0 && pastSlots.length > 0 ? (
        <div className="bg-muted-beige border border-boundary-sand rounded-sm p-4 text-center font-body text-body-sm text-secondary-ink">
          All slots for today have passed. Select <strong>Tomorrow</strong> or another date above.
        </div>
      ) : (
        <div className={`grid ${columnsClassName} gap-2.5 sm:gap-3`}>
          {visibleSlots.map((slot) => {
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
              <div className="flex items-center justify-between w-full gap-1">
                <span className="font-label text-label-sm uppercase">Selected · 1 Hr</span>
                {typeof slot.effectivePriceInr === 'number' && slot.effectivePriceInr > 0 && (
                  <span className="font-mono text-mono-sm font-bold tabular-nums">
                    ₹{slot.effectivePriceInr.toLocaleString('en-IN')}
                  </span>
                )}
              </div>
            </motion.button>
          );
        }

        const selectable =
          slot.isSelectable ?? (slot.state === 'available' || slot.state === 'cancelled_open');

        if (selectable) {
          const hasDiscount =
            typeof slot.discountPercent === 'number' &&
            slot.discountPercent > 0 &&
            typeof slot.effectivePriceInr === 'number' &&
            typeof slot.basePriceInr === 'number';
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
              <div className="flex items-center justify-between w-full gap-1">
                <span className="font-mono text-mono-sm sm:text-mono-md tabular-nums">
                  {slot.label}
                </span>
                {hasDiscount && (
                  <span className="px-1.5 py-0.5 rounded-sm bg-cricket-red text-on-cricket-red font-mono text-[10px] font-bold uppercase shrink-0">
                    {slot.discountPercent}% OFF
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between w-full gap-1.5">
                <span className="font-label text-label-sm uppercase text-deep-pitch">Available</span>
                {hasDiscount ? (
                  <span className="font-mono text-mono-sm font-bold text-cricket-red tabular-nums">
                    <span className="line-through text-secondary-ink font-normal mr-1">
                      ₹{slot.basePriceInr!.toLocaleString('en-IN')}
                    </span>
                    ₹{slot.effectivePriceInr!.toLocaleString('en-IN')}
                  </span>
                ) : (
                  typeof slot.basePriceInr === 'number' &&
                  slot.basePriceInr > 0 && (
                    <span className="font-mono text-mono-sm text-secondary-ink tabular-nums">
                      ₹{slot.basePriceInr.toLocaleString('en-IN')}
                    </span>
                  )
                )}
              </div>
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
      )}
    </div>
  );
}

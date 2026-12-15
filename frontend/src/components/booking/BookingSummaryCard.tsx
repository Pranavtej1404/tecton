import type { HourlySlot } from '@/types/booking';
import { formatDisplayDate, summarizeSelectedSlots } from '@/utils/slots';

export interface BookingSummaryCardProps {
  date: string;
  selectedHours: number[];
  hourlyRateInr?: number;
  advancePercent?: number;
  selectedSlotItems?: HourlySlot[];
  originalAmountInr?: number;
  discountPercent?: number;
  discountAmountInr?: number;
  discountLabel?: string | null;
  totalAmountInr?: number;
  advanceAmountInr?: number;
}

export function BookingSummaryCard({
  date,
  selectedHours,
  hourlyRateInr,
  advancePercent = 20,
  selectedSlotItems,
  originalAmountInr,
  discountPercent,
  discountAmountInr,
  discountLabel,
  totalAmountInr,
  advanceAmountInr,
}: BookingSummaryCardProps) {
  const { startTime, endTime, durationLabel, slotCount } = summarizeSelectedSlots(selectedHours);
  const showPricing =
    (typeof hourlyRateInr === 'number' && hourlyRateInr > 0) ||
    (typeof totalAmountInr === 'number' && totalAmountInr > 0);

  let originalTotal = 0;
  let totalAmount = 0;
  let discountAmount = 0;
  let effectiveDiscountPct = 0;
  let resolvedDiscountLabel = discountLabel ?? null;

  if (typeof totalAmountInr === 'number' && totalAmountInr >= 0 && typeof originalAmountInr === 'number' && originalAmountInr > 0) {
    originalTotal = originalAmountInr;
    discountAmount = discountAmountInr ?? Math.max(0, originalTotal - totalAmountInr);
    totalAmount = totalAmountInr;
    effectiveDiscountPct = discountPercent ?? 0;
  } else if (selectedSlotItems && selectedSlotItems.length > 0 && slotCount > 0) {
    const chosen = selectedSlotItems.filter((s) => selectedHours.includes(s.hour));
    if (chosen.length === slotCount && chosen.every((s) => typeof s.basePriceInr === 'number' && s.basePriceInr > 0)) {
      originalTotal = chosen.reduce((sum, s) => sum + (s.basePriceInr ?? 0), 0);
      totalAmount = chosen.reduce((sum, s) => sum + (s.effectivePriceInr ?? s.basePriceInr ?? 0), 0);
      discountAmount = Math.max(0, originalTotal - totalAmount);
      const labels = Array.from(new Set(chosen.map((s) => s.discountLabel).filter(Boolean))) as string[];
      resolvedDiscountLabel = labels.length > 0 ? labels.join(', ') : null;
      const pcts = chosen.map((s) => s.discountPercent ?? 0).filter((p) => p > 0);
      effectiveDiscountPct =
        pcts.length === chosen.length && new Set(pcts).size === 1
          ? pcts[0]
          : originalTotal > 0
            ? Math.round((discountAmount * 100) / originalTotal)
            : 0;
    } else {
      originalTotal = typeof hourlyRateInr === 'number' ? slotCount * hourlyRateInr : 0;
      totalAmount = originalTotal;
    }
  } else if (typeof hourlyRateInr === 'number' && hourlyRateInr > 0) {
    originalTotal = slotCount * hourlyRateInr;
    totalAmount = originalTotal;
  }

  const advanceAmount =
    typeof advanceAmountInr === 'number' && advanceAmountInr >= 0
      ? advanceAmountInr
      : showPricing
        ? Math.floor((totalAmount * Math.max(0, Math.min(100, advancePercent)) + 50) / 100)
        : 0;
  const balanceAmount = Math.max(0, totalAmount - advanceAmount);

  return (
    <dl className="bg-muted-beige border border-boundary-sand rounded-sm p-4 space-y-2.5">
      <div className="flex justify-between items-center gap-2">
        <dt className="font-label text-label-sm uppercase text-secondary-ink">Match Date</dt>
        <dd className="font-mono text-mono-md tabular-nums">{formatDisplayDate(date)}</dd>
      </div>
      <div className="flex justify-between items-center gap-2">
        <dt className="font-label text-label-sm uppercase text-secondary-ink">Start Time</dt>
        <dd className="font-mono text-mono-md tabular-nums">{startTime}</dd>
      </div>
      <div className="flex justify-between items-center gap-2">
        <dt className="font-label text-label-sm uppercase text-secondary-ink">End Time</dt>
        <dd className="font-mono text-mono-md tabular-nums">{endTime}</dd>
      </div>
      <div className="flex justify-between items-center gap-2 border-t border-boundary-sand pt-2.5">
        <dt className="font-label text-label-sm uppercase text-secondary-ink">Total Duration</dt>
        <dd className="font-headline text-headline-sm uppercase text-deep-pitch tabular-nums">
          {durationLabel}
        </dd>
      </div>
      {showPricing && (
        <div className="border-t border-boundary-sand pt-2.5 space-y-1.5">
          <div className="flex justify-between items-center gap-2 text-body-sm">
            <dt className="font-label text-label-sm uppercase text-secondary-ink">
              Match Fee{typeof hourlyRateInr === 'number' && hourlyRateInr > 0 ? ` (₹${hourlyRateInr.toLocaleString('en-IN')}/hr)` : ''}
            </dt>
            <dd className={`font-mono tabular-nums ${discountAmount > 0 ? 'line-through text-secondary-ink' : ''}`}>
              ₹{originalTotal.toLocaleString('en-IN')}
            </dd>
          </div>
          {discountAmount > 0 && (
            <>
              <div className="flex justify-between items-center gap-2 text-body-sm text-deep-pitch font-medium">
                <dt className="font-label text-label-sm uppercase">
                  {effectiveDiscountPct > 0 ? `${effectiveDiscountPct}% OFF` : 'Discount'}
                  {resolvedDiscountLabel ? ` · ${resolvedDiscountLabel}` : ''}
                </dt>
                <dd className="font-mono tabular-nums text-cricket-red font-bold">
                  -₹{discountAmount.toLocaleString('en-IN')}
                </dd>
              </div>
              <div className="flex justify-between items-center gap-2 text-body-sm">
                <dt className="font-label text-label-sm uppercase text-secondary-ink">
                  Discounted Total
                </dt>
                <dd className="font-mono font-bold text-deep-pitch tabular-nums">
                  ₹{totalAmount.toLocaleString('en-IN')}
                </dd>
              </div>
            </>
          )}
          {advancePercent > 0 && (
            <>
              <div className="flex justify-between items-center gap-2">
                <dt className="font-label text-label-sm uppercase text-deep-pitch font-semibold">
                  {advancePercent}% Advance Now
                </dt>
                <dd className="font-mono text-mono-md font-bold text-cricket-red tabular-nums">
                  ₹{advanceAmount.toLocaleString('en-IN')}
                </dd>
              </div>
              <div className="flex justify-between items-center gap-2 text-body-sm text-secondary-ink">
                <dt className="font-label text-label-sm uppercase">Balance at Turf</dt>
                <dd className="font-mono tabular-nums">₹{balanceAmount.toLocaleString('en-IN')}</dd>
              </div>
            </>
          )}
        </div>
      )}
    </dl>
  );
}

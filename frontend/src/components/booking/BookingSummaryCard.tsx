import { formatDisplayDate, summarizeSelectedSlots } from '@/utils/slots';

export interface BookingSummaryCardProps {
  date: string;
  selectedHours: number[];
  hourlyRateInr?: number;
  advancePercent?: number;
}

export function BookingSummaryCard({
  date,
  selectedHours,
  hourlyRateInr,
  advancePercent = 20,
}: BookingSummaryCardProps) {
  const { startTime, endTime, durationLabel, slotCount } = summarizeSelectedSlots(selectedHours);
  const showPricing = typeof hourlyRateInr === 'number' && hourlyRateInr > 0;
  const totalAmount = showPricing ? slotCount * hourlyRateInr : 0;
  const advanceAmount = showPricing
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
              Match Fee (₹{hourlyRateInr.toLocaleString('en-IN')}/hr)
            </dt>
            <dd className="font-mono tabular-nums">₹{totalAmount.toLocaleString('en-IN')}</dd>
          </div>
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

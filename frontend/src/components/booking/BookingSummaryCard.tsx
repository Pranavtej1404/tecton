import { formatDisplayDate, summarizeSelectedSlots } from '@/utils/slots';

export interface BookingSummaryCardProps {
  date: string;
  selectedHours: number[];
}

export function BookingSummaryCard({ date, selectedHours }: BookingSummaryCardProps) {
  const { startTime, endTime, durationLabel } = summarizeSelectedSlots(selectedHours);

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
    </dl>
  );
}

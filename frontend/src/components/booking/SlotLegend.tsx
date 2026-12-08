export interface SlotLegendProps {
  showSelected?: boolean;
  showCancelledReleased?: boolean;
  helperText?: string;
}

export function SlotLegend({
  showSelected = true,
  showCancelledReleased = false,
  helperText,
}: SlotLegendProps) {
  return (
    <div className="bg-muted-beige border border-boundary-sand px-3.5 sm:px-4 py-3 rounded-sm flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-3.5 sm:gap-5">
        <span className="flex items-center gap-2 font-label text-label-sm uppercase text-on-muted-beige">
          <span className="w-3.5 h-3.5 rounded-sm bg-warm-beige border border-deep-pitch inline-block" />
          Available
        </span>
        {showSelected && (
          <span className="flex items-center gap-2 font-label text-label-sm uppercase text-on-muted-beige">
            <span className="w-3.5 h-3.5 rounded-full bg-cricket-red inline-block" />
            Selected
          </span>
        )}
        <span className="flex items-center gap-2 font-label text-label-sm uppercase text-on-muted-beige">
          <span className="w-3.5 h-3.5 rounded-sm bg-deep-pitch inline-block" />
          Booked
        </span>
        <span className="flex items-center gap-2 font-label text-label-sm uppercase text-on-muted-beige">
          <span className="w-3.5 h-3.5 rounded-sm bg-pitch-ochre inline-block" />
          Temp Locked
        </span>
        <span className="flex items-center gap-2 font-label text-label-sm uppercase text-on-muted-beige">
          <span className="w-3.5 h-3.5 rounded-sm bg-slate-moss inline-block" />
          Admin Blocked
        </span>
        {showCancelledReleased && (
          <span className="flex items-center gap-2 font-label text-label-sm uppercase text-on-muted-beige">
            <span className="w-3.5 h-3.5 rounded-sm border-2 border-cricket-red inline-block" />
            Cancelled / Released
          </span>
        )}
      </div>
      {helperText && <span className="font-body text-body-sm text-secondary-ink">{helperText}</span>}
    </div>
  );
}

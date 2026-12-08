export type BadgeTone =
  | 'confirmed'
  | 'cancelled'
  | 'completed'
  | 'expired'
  | 'no_show'
  | 'available'
  | 'selected'
  | 'booked'
  | 'locked'
  | 'blocked'
  | 'cancelled_open'
  | 'online'
  | 'admin_manual'
  | 'neutral';

export interface StatusBadgeProps {
  tone: BadgeTone;
  label?: string;
  className?: string;
}

const TONE_MAP: Record<BadgeTone, { classes: string; defaultLabel: string }> = {
  confirmed: { classes: 'bg-deep-pitch text-on-deep-pitch', defaultLabel: 'Confirmed' },
  cancelled: { classes: 'bg-cricket-red text-on-cricket-red', defaultLabel: 'Cancelled' },
  completed: { classes: 'bg-moss-grey text-on-moss-grey', defaultLabel: 'Completed' },
  expired: { classes: 'bg-muted-beige text-secondary-ink border border-boundary-sand', defaultLabel: 'Expired' },
  no_show: { classes: 'bg-pitch-ochre text-on-pitch-ochre', defaultLabel: 'No-show' },
  available: { classes: 'bg-muted-beige text-on-muted-beige border border-deep-pitch', defaultLabel: 'Available' },
  selected: { classes: 'bg-cricket-red text-on-cricket-red', defaultLabel: 'Selected' },
  booked: { classes: 'bg-deep-pitch text-on-deep-pitch', defaultLabel: 'Booked' },
  locked: { classes: 'bg-pitch-ochre text-on-pitch-ochre', defaultLabel: 'Temp Locked' },
  blocked: { classes: 'bg-slate-moss text-on-slate-moss', defaultLabel: 'Admin Blocked' },
  cancelled_open: {
    classes: 'bg-warm-beige text-ink border-2 border-cricket-red',
    defaultLabel: 'Cancelled → Open',
  },
  online: { classes: 'bg-muted-beige text-deep-pitch border border-boundary-sand', defaultLabel: 'Customer' },
  admin_manual: { classes: 'bg-moss-grey text-on-moss-grey', defaultLabel: 'Admin/Manual' },
  neutral: { classes: 'bg-moss-grey text-on-moss-grey border border-boundary-sand', defaultLabel: 'Info' },
};

export function StatusBadge({ tone, label, className = '' }: StatusBadgeProps) {
  const config = TONE_MAP[tone];
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-sm font-label text-label-sm uppercase tracking-wider whitespace-nowrap ${config.classes} ${className}`.trim()}
    >
      {label ?? config.defaultLabel}
    </span>
  );
}

import type { ReactNode } from 'react';
import { AlertCircle, Info, Loader2, Inbox } from 'lucide-react';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';

export function LoadingIndicator({ label = 'Checking turf availability...' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-warm-beige text-on-warm-beige border border-boundary-sand rounded-md p-6 flex items-center justify-center gap-3"
    >
      <Loader2 className="w-5 h-5 animate-spin text-cricket-red shrink-0" aria-hidden="true" />
      <span className="font-label text-label-md uppercase tracking-wider">{label}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-warm-beige text-on-warm-beige border border-boundary-sand rounded-md p-8 text-center flex flex-col items-center gap-3 paper-texture">
      <div className="w-11 h-11 rounded-sm bg-muted-beige border border-boundary-sand flex items-center justify-center text-deep-pitch">
        <Inbox className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="font-headline text-headline-sm uppercase">{title}</h3>
      <p className="font-body text-body-sm text-secondary-ink max-w-md">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load section',
  message,
  action,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
}) {
  return (
    <div
      role="alert"
      className="bg-warm-beige text-on-warm-beige border-2 border-cricket-red rounded-md p-6 flex flex-col gap-3"
    >
      <div className="flex items-center gap-2.5 text-cricket-red">
        <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
        <h3 className="font-headline text-headline-sm uppercase">{title}</h3>
      </div>
      <p className="font-body text-body-md">{message}</p>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function InlineAlert({
  tone = 'error',
  children,
  onDismiss,
}: {
  tone?: 'error' | 'info' | 'success' | 'warning';
  children: ReactNode;
  onDismiss?: () => void;
}) {
  const toneClasses = {
    error: 'bg-cricket-red text-on-cricket-red border border-cricket-red',
    success: 'bg-deep-pitch text-on-deep-pitch border border-boundary-sand',
    warning: 'bg-pitch-ochre text-on-pitch-ochre border border-ink/20',
    info: 'bg-muted-beige text-on-muted-beige border border-boundary-sand',
  }[tone];

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`px-4 py-3 rounded-sm flex items-center justify-between gap-3 ${toneClasses}`}
    >
      <div className="flex items-center gap-2.5 text-body-sm">
        <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>{children}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="font-label text-label-sm uppercase underline shrink-0 min-h-[44px] px-2"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

/**
 * Transparent banner marking frontend UI preview mode before Sprint 6 backend wiring.
 */
export function PreviewNoticeBanner({ message }: { message: string }) {
  return (
    <div className="bg-moss-grey text-on-moss-grey border border-boundary-sand rounded-sm px-4 py-2.5 flex items-center gap-3 text-body-sm">
      <CricketBallMark size="xs" />
      <span>
        <strong className="font-label text-label-sm uppercase tracking-wider mr-1.5">
          UI Preview:
        </strong>
        {message}
      </span>
    </div>
  );
}

import { Clock, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { AdminTempLockItem } from '@/types/admin';
import { formatDisplayDate } from '@/utils/slots';

interface ExpiredTempLocksCardProps {
  locks: AdminTempLockItem[];
  searchQuery?: string;
  onRecoverBooking: (lock: AdminTempLockItem) => void;
}

function formatDateTimeClock(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Lists expired or released temp locks that never converted into a confirmed booking. */
export function ExpiredTempLocksCard({
  locks,
  searchQuery,
  onRecoverBooking,
}: ExpiredTempLocksCardProps) {
  const hasSearch = Boolean(searchQuery?.trim());

  return (
    <Card className="overflow-hidden border border-boundary-sand">
      <header className="px-5 md:px-6 py-4 bg-muted-beige border-b border-boundary-sand flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Clock className="w-4 h-4 text-secondary-ink" aria-hidden="true" />
          <div>
            <h2 className="font-headline text-headline-sm md:text-headline-md uppercase text-deep-pitch">
              Expired / Unconfirmed Checkout Holds
            </h2>
            <p className="font-body text-body-sm text-secondary-ink">
              Guests who held a slot &amp; got a Payment Ref (`TTPAY-...`) without completing final
              booking confirmation. Search above by ref, phone, or name.
            </p>
          </div>
        </div>
        <StatusBadge tone="neutral" label={`${locks.length} Hold${locks.length === 1 ? '' : 's'}`} />
      </header>

      {locks.length === 0 ? (
        <div className="p-5 font-body text-body-sm text-secondary-ink">
          {hasSearch
            ? `No expired or unconfirmed holds match "${searchQuery?.trim()}".`
            : 'No expired or unconfirmed checkout holds recorded yet.'}
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-boundary-sand bg-muted-beige/60">
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Date &amp; Window
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Player &amp; Mobile
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Payment Ref
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    20% Advance / Total
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Ended At
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Hold State
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-boundary-sand">
                {locks.map((lock) => (
                  <tr key={lock.lock_group_id}>
                    <td className="px-5 py-3.5 font-mono text-mono-sm">
                      <div>{formatDisplayDate(lock.date)}</div>
                      <div className="font-bold">
                        {lock.start_time} – {lock.end_time}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-body-sm">
                      <div className="font-medium text-ink">
                        {lock.customer_name || 'Guest Player'}
                      </div>
                      <div className="font-mono text-mono-sm text-secondary-ink">
                        {lock.mobile_number ?? 'Not captured'}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-mono-sm font-bold text-deep-pitch">
                      {lock.payment_ref ?? '—'}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-mono-sm tabular-nums">
                      {lock.total_amount_inr > 0
                        ? `₹${lock.advance_amount_inr.toLocaleString('en-IN')} / ₹${lock.total_amount_inr.toLocaleString('en-IN')}`
                        : `${lock.slot_count} hr`}
                    </td>
                    <td className="px-5 py-3.5 font-mono text-mono-sm text-secondary-ink">
                      {formatDateTimeClock(lock.released_at ?? lock.expires_at)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusBadge
                        tone={lock.status === 'released' ? 'neutral' : 'expired'}
                        label={lock.status === 'released' ? 'Released' : 'Timed Out'}
                      />
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Button
                        variant="outline"
                        size="md"
                        leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                        onClick={() => onRecoverBooking(lock)}
                      >
                        Recover Booking
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-boundary-sand px-4">
            {locks.map((lock) => (
              <div key={lock.lock_group_id} className="py-3.5 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-mono-sm font-bold">
                      {formatDisplayDate(lock.date)} · {lock.start_time} – {lock.end_time}
                    </div>
                    <div className="font-body text-body-sm text-ink mt-0.5">
                      {lock.customer_name || 'Guest Player'} ·{' '}
                      <span className="font-mono">{lock.mobile_number ?? 'No mobile'}</span>
                    </div>
                    <div className="font-mono text-mono-sm text-secondary-ink mt-0.5">
                      Ref: <strong className="text-deep-pitch">{lock.payment_ref ?? '—'}</strong> ·
                      Ended {formatDateTimeClock(lock.released_at ?? lock.expires_at)}
                    </div>
                    {lock.total_amount_inr > 0 && (
                      <div className="font-mono text-mono-sm text-secondary-ink">
                        Advance ₹{lock.advance_amount_inr.toLocaleString('en-IN')} / Total ₹
                        {lock.total_amount_inr.toLocaleString('en-IN')}
                      </div>
                    )}
                  </div>
                  <StatusBadge
                    tone={lock.status === 'released' ? 'neutral' : 'expired'}
                    label={lock.status === 'released' ? 'Released' : 'Timed Out'}
                  />
                </div>
                <Button
                  variant="outline"
                  size="md"
                  fullWidth
                  leftIcon={<RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />}
                  onClick={() => onRecoverBooking(lock)}
                >
                  Recover Booking
                </Button>
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

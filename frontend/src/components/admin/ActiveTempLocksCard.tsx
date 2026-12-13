import { Lock, Unlock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { AdminTempLockItem } from '@/types/admin';
import { formatDisplayDate } from '@/utils/slots';

interface ActiveTempLocksCardProps {
  locks: AdminTempLockItem[];
  onReleaseLock: (lockGroupId: string) => void;
  releasingLockId?: string | null;
  hideWhenEmpty?: boolean;
}

function formatExpiryClock(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Displays active guest checkout slot locks with payment refs, expiry times, and early release control. */
export function ActiveTempLocksCard({
  locks,
  onReleaseLock,
  releasingLockId,
  hideWhenEmpty = false,
}: ActiveTempLocksCardProps) {
  if (hideWhenEmpty && locks.length === 0) {
    return null;
  }

  return (
    <Card className="overflow-hidden border-2 border-pitch-ochre/60">
      <header className="px-5 md:px-6 py-3.5 bg-pitch-ochre/20 border-b border-boundary-sand flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-on-pitch-ochre" aria-hidden="true" />
          <h2 className="font-headline text-headline-sm md:text-headline-md uppercase text-deep-pitch">
            Active Temp Locks (Checkout Holds)
          </h2>
        </div>
        <StatusBadge
          tone="locked"
          label={`${locks.length} Active Hold${locks.length === 1 ? '' : 's'}`}
        />
      </header>

      {locks.length === 0 ? (
        <div className="p-5 font-body text-body-sm text-secondary-ink">
          No temporary guest checkout holds active right now.
        </div>
      ) : (
        <>
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-boundary-sand bg-muted-beige/60">
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Date
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Window
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Player & Mobile
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Payment Ref
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    20% Advance / Total
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                    Expires At
                  </th>
                  <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-boundary-sand">
                {locks.map((lock) => {
                  const busy = releasingLockId === lock.lock_group_id;
                  return (
                    <tr key={lock.lock_group_id}>
                      <td className="px-5 py-3.5 font-mono text-mono-sm">
                        {formatDisplayDate(lock.date)}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-mono-md font-medium tabular-nums">
                        {lock.start_time} – {lock.end_time}
                      </td>
                      <td className="px-5 py-3.5 text-body-sm">
                        <div className="font-medium text-ink">
                          {lock.customer_name || 'Guest Player'}
                        </div>
                        <div className="font-mono text-mono-sm text-secondary-ink">
                          {lock.mobile_number ?? '—'}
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
                      <td className="px-5 py-3.5 font-mono text-mono-sm tabular-nums">
                        {formatExpiryClock(lock.expires_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          variant="secondary"
                          size="md"
                          loading={busy}
                          disabled={Boolean(releasingLockId)}
                          leftIcon={<Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
                          onClick={() => onReleaseLock(lock.lock_group_id)}
                        >
                          Release Lock
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="md:hidden divide-y divide-boundary-sand px-4">
            {locks.map((lock) => {
              const busy = releasingLockId === lock.lock_group_id;
              return (
                <div key={lock.lock_group_id} className="py-3.5 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-mono-sm font-bold">
                        {formatDisplayDate(lock.date)} · {lock.start_time} – {lock.end_time}
                      </div>
                      {(lock.customer_name || lock.mobile_number) && (
                        <div className="font-body text-body-sm text-ink mt-0.5">
                          {lock.customer_name || 'Guest Player'}{' '}
                          {lock.mobile_number ? `· ${lock.mobile_number}` : ''}
                        </div>
                      )}
                      <div className="font-mono text-mono-sm text-secondary-ink mt-0.5">
                        Ref: <strong className="text-deep-pitch">{lock.payment_ref ?? '—'}</strong> ·
                        Expires {formatExpiryClock(lock.expires_at)}
                      </div>
                      {lock.total_amount_inr > 0 && (
                        <div className="font-mono text-mono-sm text-secondary-ink">
                          Advance ₹{lock.advance_amount_inr.toLocaleString('en-IN')} / Total ₹
                          {lock.total_amount_inr.toLocaleString('en-IN')}
                        </div>
                      )}
                    </div>
                    <StatusBadge tone="locked" />
                  </div>
                  <Button
                    variant="secondary"
                    size="md"
                    fullWidth
                    loading={busy}
                    disabled={Boolean(releasingLockId)}
                    leftIcon={<Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => onReleaseLock(lock.lock_group_id)}
                  >
                    Release Lock
                  </Button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </Card>
  );
}

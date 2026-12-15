import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { Check, Copy } from 'lucide-react';
import { BowlingCelebrationVisual } from '@/components/cricket/BowlingCelebrationVisual';
import { Button, buttonClassName } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ErrorState, LoadingIndicator } from '@/components/ui/StateFeedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PublicLayout } from '@/layouts/PublicLayout';
import { fetchBookingConfirmation } from '@/services/publicApi';
import { formatDisplayDate } from '@/utils/slots';

export function BookingConfirmationPage() {
  const { id } = useParams<{ id: string }>();
  const [copied, setCopied] = useState(false);

  const bookingQuery = useQuery({
    queryKey: ['public', 'booking', id],
    queryFn: () => fetchBookingConfirmation(id!),
    enabled: Boolean(id),
    retry: false,
  });

  const handleCopyId = async (code: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(code);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <PublicLayout>
      <div className="max-w-[1360px] w-full mx-auto px-4 md:px-8 py-6 md:py-12">
        {bookingQuery.isLoading ? (
          <LoadingIndicator label="Verifying confirmed booking details..." />
        ) : bookingQuery.isError || !bookingQuery.data ? (
          <ErrorState
            title="Booking Confirmation Not Found"
            message={
              bookingQuery.error instanceof Error
                ? bookingQuery.error.message
                : 'We could not find a confirmed booking for that Booking ID.'
            }
            action={
              <div className="flex flex-wrap gap-3">
                <Link to="/book" className={buttonClassName({ variant: 'primary' })}>
                  Book a Slot
                </Link>
                <Link to="/manage-booking" className={buttonClassName({ variant: 'secondary' })}>
                  Manage Booking
                </Link>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* Left Column: Headline & Server-Confirmed Bowling Celebration */}
            <div className="lg:col-span-6 flex flex-col gap-5">
              <div className="inline-flex items-center gap-2 bg-deep-pitch text-on-deep-pitch px-3.5 py-1.5 rounded-sm w-fit">
                <span className="w-2.5 h-2.5 rounded-full bg-cricket-red" />
                <span className="font-label text-label-sm uppercase tracking-widest">
                  {bookingQuery.data.status === 'confirmed'
                    ? 'Match Slot Confirmed'
                    : `Booking ${bookingQuery.data.status}`}
                </span>
              </div>

              <h1 className="font-display text-display-xl-mobile md:text-display-xl uppercase text-on-turf-sage">
                You're On The Pitch.
              </h1>

              <p className="font-body text-body-md md:text-body-lg text-on-turf-sage max-w-prose">
                Your turf reservation is recorded. Save your Booking ID below to retrieve or cancel
                your slot within the club policy window.
              </p>

              <BowlingCelebrationVisual
                animate={bookingQuery.data.status === 'confirmed'}
                caption={
                  bookingQuery.data.status === 'confirmed'
                    ? 'Clean bowled — pitch reserved for your squad'
                    : `Current booking status: ${bookingQuery.data.status}`
                }
                statusLabel={bookingQuery.data.status.toUpperCase()}
              />
            </div>

            {/* Right Column: Confirmed Match Scorecard */}
            <Card emphasized className="lg:col-span-6 p-5 sm:p-8 flex flex-col gap-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-boundary-sand pb-5">
                <div>
                  <span className="font-label text-label-sm uppercase tracking-widest text-secondary-ink">
                    Unique Booking ID
                  </span>
                  <div className="font-mono text-headline-sm sm:text-headline-md font-bold text-deep-pitch tracking-wider mt-1">
                    {bookingQuery.data.booking_code}
                  </div>
                </div>
                <Button
                  variant="outline"
                  onClick={() => handleCopyId(bookingQuery.data.booking_code)}
                  leftIcon={
                    copied ? (
                      <Check className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    )
                  }
                >
                  {copied ? 'Copied' : 'Copy ID'}
                </Button>
              </div>

              <dl className="divide-y divide-boundary-sand text-body-sm md:text-body-md">
                <div className="py-3 flex justify-between gap-3">
                  <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                    Player Name
                  </dt>
                  <dd className="font-medium text-right">{bookingQuery.data.customer_name}</dd>
                </div>
                <div className="py-3 flex justify-between gap-3">
                  <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                    Registered Mobile
                  </dt>
                  <dd className="font-mono tabular-nums">{bookingQuery.data.masked_mobile}</dd>
                </div>
                <div className="py-3 flex justify-between gap-3">
                  <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                    Match Date
                  </dt>
                  <dd className="font-mono tabular-nums">
                    {formatDisplayDate(bookingQuery.data.date)}
                  </dd>
                </div>
                <div className="py-3 flex justify-between gap-3">
                  <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                    Start Time
                  </dt>
                  <dd className="font-mono tabular-nums">{bookingQuery.data.start_time}</dd>
                </div>
                <div className="py-3 flex justify-between gap-3">
                  <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                    End Time
                  </dt>
                  <dd className="font-mono tabular-nums">{bookingQuery.data.end_time}</dd>
                </div>
                <div className="py-3 flex justify-between gap-3">
                  <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                    Total Duration
                  </dt>
                  <dd className="font-mono font-medium tabular-nums">
                    {bookingQuery.data.duration_label}
                  </dd>
                </div>
                <div className="py-3 flex justify-between items-center gap-3">
                  <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                    Booking Status
                  </dt>
                  <dd>
                    <StatusBadge tone={bookingQuery.data.status} />
                  </dd>
                </div>
                {(bookingQuery.data.total_amount_inr ?? 0) > 0 && (
                  <>
                    {(bookingQuery.data.discount_amount_inr ?? 0) > 0 && (
                      <div className="py-3 flex justify-between gap-3">
                        <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                          Discount ({bookingQuery.data.discount_percent ?? 0}% OFF
                          {bookingQuery.data.discount_label
                            ? ` · ${bookingQuery.data.discount_label}`
                            : ''}
                          )
                        </dt>
                        <dd className="font-mono text-cricket-red font-bold tabular-nums">
                          -₹{(bookingQuery.data.discount_amount_inr ?? 0).toLocaleString('en-IN')}
                        </dd>
                      </div>
                    )}
                    <div className="py-3 flex justify-between gap-3">
                      <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                        Total Match Fee
                      </dt>
                      <dd className="font-mono tabular-nums">
                        {(bookingQuery.data.discount_amount_inr ?? 0) > 0 &&
                          (bookingQuery.data.original_amount_inr ?? 0) > 0 && (
                            <span className="line-through text-secondary-ink mr-2">
                              ₹{(bookingQuery.data.original_amount_inr ?? 0).toLocaleString('en-IN')}
                            </span>
                          )}
                        ₹{(bookingQuery.data.total_amount_inr ?? 0).toLocaleString('en-IN')}
                      </dd>
                    </div>
                    {(bookingQuery.data.advance_amount_inr ?? 0) > 0 && (
                      <>
                        <div className="py-3 flex justify-between gap-3">
                          <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                            Advance Submitted
                          </dt>
                          <dd className="font-mono font-semibold text-deep-pitch tabular-nums">
                            ₹{(bookingQuery.data.advance_amount_inr ?? 0).toLocaleString('en-IN')} (
                            {bookingQuery.data.payment_status === 'verified'
                              ? 'Verified'
                              : bookingQuery.data.payment_status === 'rejected'
                                ? 'Rejected'
                                : 'Pending Verification'}
                            )
                          </dd>
                        </div>
                        <div className="py-3 flex justify-between gap-3">
                          <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                            Balance at Turf
                          </dt>
                          <dd className="font-mono tabular-nums">
                            ₹{(bookingQuery.data.balance_amount_inr ?? 0).toLocaleString('en-IN')}
                          </dd>
                        </div>
                      </>
                    )}
                    {bookingQuery.data.payment_ref && (
                      <div className="py-3 flex justify-between gap-3">
                        <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                          Payment Ref / UTR
                        </dt>
                        <dd className="font-mono text-right">
                          {bookingQuery.data.payment_ref}
                          {bookingQuery.data.utr_number ? ` · ${bookingQuery.data.utr_number}` : ''}
                        </dd>
                      </div>
                    )}
                  </>
                )}
              </dl>

              <div className="pt-4 border-t border-boundary-sand flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <Link to="/manage-booking" className={buttonClassName({ variant: 'primary' })}>
                  Manage Booking
                </Link>
                <Link
                  to="/"
                  className="min-h-[44px] inline-flex items-center justify-center font-label text-label-md uppercase tracking-wider text-on-warm-beige underline underline-offset-4"
                >
                  Back to Home
                </Link>
              </div>
            </Card>
          </div>
        )}
      </div>
    </PublicLayout>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, Check, Copy, ExternalLink, Lock, Percent } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { BookingSummaryCard } from '@/components/booking/BookingSummaryCard';
import { SlotGrid } from '@/components/booking/SlotGrid';
import { SlotLegend } from '@/components/booking/SlotLegend';
import { BookingProcessingPitch } from '@/components/cricket/BookingProcessingPitch';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';
import { Button, buttonClassName } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingIndicator,
} from '@/components/ui/StateFeedback';
import { PublicLayout } from '@/layouts/PublicLayout';
import { guestBookingSchema, type GuestBookingFormValues } from '@/schemas/customerSchemas';
import { ApiError } from '@/services/apiClient';
import {
  createPublicBooking,
  createSlotLock,
  fetchPublicTurf,
  fetchSlotAvailability,
  releaseSlotLock,
} from '@/services/publicApi';
import type { HourlySlot, SlotLockResponse } from '@/types/booking';
import {
  addDaysIso,
  formatDisplayDate,
  formatShortChipDate,
  summarizeSelectedSlots,
  todayIsoKolkata,
  toggleContiguousSlot,
} from '@/utils/slots';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function BookSlotPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const minDate = useMemo(() => todayIsoKolkata(), []);
  const quickDates = useMemo(
    () => Array.from({ length: 7 }, (_, idx) => addDaysIso(minDate, idx)),
    [minDate],
  );

  const [selectedDate, setSelectedDate] = useState(minDate);
  const [selectedHours, setSelectedHours] = useState<number[]>([]);
  const [activeLock, setActiveLock] = useState<SlotLockResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<'ref' | 'upi' | null>(null);

  const turfQuery = useQuery({
    queryKey: ['public', 'turf'],
    queryFn: fetchPublicTurf,
    retry: false,
    staleTime: 60_000,
  });

  const availabilityQuery = useQuery({
    queryKey: ['public', 'availability', selectedDate],
    queryFn: () => fetchSlotAvailability(selectedDate),
    refetchOnWindowFocus: true,
  });

  const lockMutation = useMutation({
    mutationFn: createSlotLock,
    onSuccess: (lock) => {
      setBookingError(null);
      setActiveLock(lock);
      const remaining = Math.max(
        0,
        Math.floor((new Date(lock.expires_at).getTime() - Date.now()) / 1000),
      );
      setSecondsLeft(remaining);
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to lock selected slots. Please refresh.';
      setBookingError(msg);
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
    },
  });

  const bookingMutation = useMutation({
    mutationFn: createPublicBooking,
    onSuccess: (confirmed) => {
      setActiveLock(null);
      setSecondsLeft(0);
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
      navigate(`/booking-confirmation/${encodeURIComponent(confirmed.booking_code)}`);
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Could not confirm booking. Please check availability and retry.';
      setBookingError(msg);
      if (err instanceof ApiError && err.code === 'LOCK_EXPIRED') {
        setActiveLock(null);
        setSecondsLeft(0);
      }
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
    },
  });

  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    setError,
    clearErrors,
    formState: { errors },
  } = useForm<GuestBookingFormValues>({
    resolver: zodResolver(guestBookingSchema),
    defaultValues: {
      customerName: '',
      mobileNumber: '',
      utrNumber: '',
    },
  });

  // Live countdown driven strictly by server-returned expires_at
  useEffect(() => {
    if (!activeLock) return;
    const tick = () => {
      const remaining = Math.floor(
        (new Date(activeLock.expires_at).getTime() - Date.now()) / 1000,
      );
      if (remaining <= 0) {
        setActiveLock(null);
        setSecondsLeft(0);
        setSelectedHours([]);
        setBookingError(
          'Your temporary slot lock expired. Live availability has been refreshed.',
        );
        queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
      } else {
        setSecondsLeft(remaining);
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [activeLock, queryClient, selectedDate]);

  const releaseExistingLockIfNeeded = async () => {
    if (!activeLock) return;
    const toRelease = activeLock;
    setActiveLock(null);
    setSecondsLeft(0);
    try {
      await releaseSlotLock(toRelease.lock_group_id, toRelease.lock_token);
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
    } catch {
      // Lock may already be expired; ignore cleanly
    }
  };

  const handleDateChange = async (nextDate: string) => {
    await releaseExistingLockIfNeeded();
    setSelectedDate(nextDate);
    setSelectedHours([]);
    setBookingError(null);
  };

  const handleToggleSlot = async (hour: number) => {
    setBookingError(null);
    if (activeLock) {
      await releaseExistingLockIfNeeded();
    }
    setSelectedHours((prev) => toggleContiguousSlot(prev, hour));
  };

  const upiCheckoutRequired = Boolean(activeLock?.upi_uri && (activeLock.advance_amount_inr ?? 0) > 0);
  const upiEnabledOnTurf = Boolean(turfQuery.data?.upi_payment_enabled);

  const handleHoldSlots = async () => {
    setBookingError(null);
    if (selectedHours.length === 0) {
      setBookingError('Select at least one available 1-hour slot first.');
      return;
    }

    const vals = getValues();
    const cleanName = vals.customerName?.trim() ?? '';
    const cleanMobile = vals.mobileNumber?.trim() ?? '';

    if (upiEnabledOnTurf) {
      let hasContactError = false;
      if (cleanName.length < 2) {
        setError('customerName', {
          message: 'Enter your name (min 2 characters) before locking slots.',
        });
        hasContactError = true;
      } else {
        clearErrors('customerName');
      }
      const mobileValid = await trigger('mobileNumber');
      if (!mobileValid || hasContactError) {
        summaryRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        return;
      }
    }

    lockMutation.mutate({
      date: selectedDate,
      hours: selectedHours,
      customer_name: cleanName || undefined,
      mobile_number: cleanMobile || undefined,
    });
  };

  const handleCopyText = async (value: string, field: 'ref' | 'upi') => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setCopiedField(null);
    }
  };

  const onSubmit = async (values: GuestBookingFormValues) => {
    setBookingError(null);
    if (selectedHours.length === 0) {
      setBookingError('Please select at least one available 1-hour slot.');
      return;
    }

    try {
      let lockToUse = activeLock;
      if (!lockToUse) {
        lockToUse = await lockMutation.mutateAsync({
          date: selectedDate,
          hours: selectedHours,
          customer_name: values.customerName?.trim() || undefined,
          mobile_number: values.mobileNumber.trim(),
        });
        if (lockToUse.upi_uri && (lockToUse.advance_amount_inr ?? 0) > 0) {
          return;
        }
      }

      const cleanUtr = values.utrNumber?.trim() || '';
      if (lockToUse.upi_uri && (lockToUse.advance_amount_inr ?? 0) > 0 && cleanUtr.length < 6) {
        setBookingError(
          'Please complete the 20% UPI advance payment and enter your UTR / Transaction ID (min 6 characters).',
        );
        return;
      }

      await bookingMutation.mutateAsync({
        lock_group_id: lockToUse.lock_group_id,
        lock_token: lockToUse.lock_token,
        customer_name: values.customerName?.trim() || undefined,
        mobile_number: values.mobileNumber.trim(),
        utr_number: cleanUtr || undefined,
      });
    } catch {
      // Errors handled via mutation onError callbacks
    }
  };

  const slots: HourlySlot[] = useMemo(() => {
    if (!availabilityQuery.data) return [];
    return availabilityQuery.data.slots.map((s) => ({
      hour: s.hour,
      label: s.label,
      state:
        activeLock && activeLock.hours.includes(s.hour) ? 'selected' : s.state,
      isPast: s.is_past,
      isSelectable:
        s.is_selectable || (activeLock !== null && activeLock.hours.includes(s.hour)),
      basePriceInr: s.base_price_inr ?? turfQuery.data?.hourly_rate_inr,
      discountPercent: s.discount_percent ?? 0,
      effectivePriceInr: s.effective_price_inr ?? s.base_price_inr ?? turfQuery.data?.hourly_rate_inr,
      discountLabel: s.discount_label ?? null,
    }));
  }, [availabilityQuery.data, activeLock]);

  const isBusy = lockMutation.isPending || bookingMutation.isPending;
  const selectionSummary = useMemo(
    () => summarizeSelectedSlots(selectedHours),
    [selectedHours],
  );

  const scrollToSummary = () => {
    summaryRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  return (
    <PublicLayout>
      <div
        className={`max-w-[1360px] w-full mx-auto px-4 md:px-8 py-6 md:py-12 space-y-6 ${
          selectedHours.length > 0 ? 'pb-24 lg:pb-12' : ''
        }`}
      >
        {/* Page Heading */}
        <div className="border-b border-boundary-sand pb-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
              Guest Reservation
            </span>
            <h1 className="font-display text-display-xl-mobile md:text-display-xl uppercase text-on-turf-sage mt-1">
              Book Your Game.
            </h1>
            <p className="font-body text-body-md md:text-body-lg text-on-turf-sage mt-2 max-w-2xl">
              Every booking is made in fixed one-hour slots. Select one or more consecutive hours
              below, lock your selection, and confirm with your mobile number.
            </p>
          </div>
          <div className="hidden lg:flex items-center gap-3 bg-deep-pitch text-on-deep-pitch px-4 py-2.5 rounded-sm border border-boundary-sand shrink-0">
            <span className="font-mono text-mono-sm uppercase">1 SLOT = 60 MINS</span>
          </div>
        </div>

        {turfQuery.data?.active_discounts && turfQuery.data.active_discounts.length > 0 && (
          <Card className="p-3.5 sm:p-4 bg-warm-beige border-2 border-cricket-red flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5">
              <Percent className="w-5 h-5 text-cricket-red shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
              <div className="space-y-0.5">
                <div className="font-headline text-headline-sm uppercase text-deep-pitch">
                  Active Discount Offers
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body text-body-sm text-secondary-ink">
                  {turfQuery.data.active_discounts.map((disc) => (
                    <span key={disc.id}>
                      <strong className="text-cricket-red">{disc.discount_percent}% OFF</strong> ·{' '}
                      {disc.name} ({formatDisplayDate(disc.start_date)} –{' '}
                      {formatDisplayDate(disc.end_date)} · {disc.time_window_label})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </Card>
        )}

        {/* Two-Column Desktop / Stacked Mobile Interface */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Date & Live Availability */}
          <Card className="lg:col-span-7 p-4 sm:p-6 flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-boundary-sand pb-4">
              <div>
                <h2 className="font-headline text-headline-md uppercase">1. Select Match Date</h2>
                <p className="font-body text-body-sm text-secondary-ink">
                  Live 1-hour availability for {formatDisplayDate(selectedDate)}
                </p>
              </div>
              <label className="flex flex-col gap-1 sm:w-48">
                <span className="font-label text-label-sm uppercase text-secondary-ink">
                  Match Date
                </span>
                <Input
                  type="date"
                  mono
                  min={minDate}
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) handleDateChange(e.target.value);
                  }}
                />
              </label>
            </div>

            <div
              className="flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1"
              aria-label="Quick date selection"
            >
              {quickDates.map((iso) => {
                const active = iso === selectedDate;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => handleDateChange(iso)}
                    className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-sm font-label text-label-sm uppercase tracking-wider border transition-colors ${
                      active
                        ? 'bg-deep-pitch text-on-deep-pitch border-deep-pitch'
                        : 'bg-muted-beige text-deep-pitch border-boundary-sand hover:bg-warm-beige'
                    }`}
                  >
                    {formatShortChipDate(iso, minDate)}
                  </button>
                );
              })}
            </div>

            <SlotLegend />

            {availabilityQuery.isLoading ? (
              <LoadingIndicator label="Loading live slot availability..." />
            ) : availabilityQuery.isError ? (
              <ErrorState
                title="Availability Unavailable"
                message={
                  availabilityQuery.error instanceof Error
                    ? availabilityQuery.error.message
                    : 'Could not reach the booking server.'
                }
                action={
                  <Button variant="secondary" onClick={() => availabilityQuery.refetch()}>
                    Retry
                  </Button>
                }
              />
            ) : availabilityQuery.data && !availabilityQuery.data.is_operating_day ? (
              <EmptyState
                title="Turf Closed On Selected Date"
                description="This day is outside configured operating days. Please choose another date."
              />
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-headline text-headline-sm uppercase">
                    2. Pick Consecutive One-Hour Slots
                  </h3>
                  <span className="font-body text-body-sm text-secondary-ink">
                    Non-consecutive selections start a fresh block
                  </span>
                </div>
                <SlotGrid
                  slots={slots}
                  selectedHours={selectedHours}
                  onToggleSlot={handleToggleSlot}
                  collapsePastByDefault
                />
                {selectedHours.length > 0 && !activeLock && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-boundary-sand">
                    <span className="font-body text-body-sm text-secondary-ink">
                      Hold selected slots temporarily while completing your mobile entry.
                    </span>
                    <Button
                      variant="secondary"
                      loading={lockMutation.isPending}
                      disabled={isBusy}
                      onClick={handleHoldSlots}
                    >
                      Hold Selected Slots
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* Right Column: Match-Entry Slip */}
          <div id="booking-summary" ref={summaryRef} className="lg:col-span-5 lg:sticky lg:top-24 scroll-mt-24">
          <Card emphasized className="p-5 sm:p-6 flex flex-col gap-5">
            <div className="border-b-2 border-boundary-sand pb-4 flex items-center justify-between">
              <div>
                <span className="font-label text-label-sm uppercase tracking-widest text-secondary-ink">
                  Match-Entry Slip
                </span>
                <h2 className="font-headline text-headline-md uppercase text-deep-pitch">
                  Booking Summary
                </h2>
              </div>
              <CricketBallMark size="lg" />
            </div>

            {/* Real Backend Temporary Lock Countdown Banner */}
            {activeLock && (
              <div
                role="status"
                aria-live="polite"
                className="bg-pitch-ochre text-on-pitch-ochre border border-ink/20 px-4 py-3 rounded-sm flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="font-label text-label-md uppercase">
                    Slots Temporarily Locked
                  </span>
                </div>
                <span className="font-mono text-mono-md font-bold tabular-nums">
                  {formatCountdown(secondsLeft)}
                </span>
              </div>
            )}

            <BookingSummaryCard
              date={selectedDate}
              selectedHours={selectedHours}
              hourlyRateInr={activeLock?.hourly_rate_inr ?? turfQuery.data?.hourly_rate_inr}
              advancePercent={activeLock?.advance_percent ?? turfQuery.data?.advance_percent}
              selectedSlotItems={slots}
              originalAmountInr={activeLock?.original_amount_inr}
              discountPercent={activeLock?.discount_percent}
              discountAmountInr={activeLock?.discount_amount_inr}
              discountLabel={activeLock?.discount_label}
              totalAmountInr={activeLock?.total_amount_inr}
              advanceAmountInr={activeLock?.advance_amount_inr}
            />

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
              <FormField
                id="guest-name"
                label={upiEnabledOnTurf ? 'Player Name' : 'Player Name (Optional)'}
                required={upiEnabledOnTurf}
                hint={
                  upiEnabledOnTurf
                    ? 'Required before generating your UPI payment reference & QR.'
                    : undefined
                }
                error={errors.customerName?.message}
              >
                <Input
                  id="guest-name"
                  type="text"
                  placeholder="e.g. Rohan Kulkarni"
                  hasError={Boolean(errors.customerName)}
                  {...register('customerName')}
                />
              </FormField>

              <FormField
                id="guest-mobile"
                label="Mobile Number"
                required
                hint="Required to hold slots, pay advance, and retrieve your Booking ID."
                error={errors.mobileNumber?.message}
              >
                <Input
                  id="guest-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  mono
                  placeholder="10-digit mobile number"
                  hasError={Boolean(errors.mobileNumber)}
                  {...register('mobileNumber')}
                />
              </FormField>

              {upiCheckoutRequired && activeLock && (
                <div className="bg-muted-beige border-2 border-deep-pitch rounded-sm p-4 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between gap-2 border-b border-boundary-sand pb-2.5">
                    <div>
                      <span className="font-label text-label-sm uppercase tracking-wider text-secondary-ink block">
                        {activeLock.advance_percent ?? 20}% Advance Deposit
                      </span>
                      <span className="font-display text-display-md text-cricket-red tabular-nums">
                        ₹{(activeLock.advance_amount_inr ?? 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="font-label text-label-sm uppercase text-secondary-ink block">
                        Payment Ref
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(activeLock.payment_ref ?? '', 'ref')}
                        className="inline-flex items-center gap-1 font-mono text-mono-sm font-bold text-deep-pitch underline underline-offset-4"
                      >
                        <span>{activeLock.payment_ref}</span>
                        {copiedField === 'ref' ? (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-2 bg-warm-beige border border-boundary-sand rounded-sm p-3">
                    <QRCodeSVG
                      value={activeLock.upi_uri!}
                      size={168}
                      level="M"
                      includeMargin
                      aria-label="UPI advance payment QR code"
                    />
                    <span className="font-body text-body-sm text-secondary-ink text-center">
                      Scan with GPay, PhonePe, Paytm, or BHIM. Note{' '}
                      <strong className="font-mono text-deep-pitch">{activeLock.payment_ref}</strong>{' '}
                      is auto-attached.
                    </span>
                  </div>

                  <a
                    href={activeLock.upi_uri!}
                    className={buttonClassName({ variant: 'secondary', fullWidth: true })}
                  >
                    <span>
                      Pay ₹{(activeLock.advance_amount_inr ?? 0).toLocaleString('en-IN')} in UPI App
                    </span>
                    <ExternalLink className="w-4 h-4" aria-hidden="true" />
                  </a>

                  {activeLock.upi_id && (
                    <div className="flex items-center justify-between gap-2 text-body-sm bg-warm-beige border border-boundary-sand rounded-sm px-3 py-2">
                      <span className="font-mono text-mono-sm truncate">
                        UPI: {activeLock.upi_id}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(activeLock.upi_id!, 'upi')}
                        className="font-label text-label-sm uppercase text-deep-pitch underline shrink-0"
                      >
                        {copiedField === 'upi' ? 'Copied' : 'Copy UPI'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {upiCheckoutRequired && (
                <FormField
                  id="guest-utr"
                  label="UPI UTR / Transaction Ref ID"
                  required
                  hint="Enter the 12-digit UTR or Transaction Reference from your UPI app after paying."
                  error={errors.utrNumber?.message}
                >
                  <Input
                    id="guest-utr"
                    type="text"
                    mono
                    className="uppercase"
                    placeholder="e.g. 435128901234"
                    hasError={Boolean(errors.utrNumber)}
                    {...register('utrNumber')}
                  />
                </FormField>
              )}

              {bookingMutation.isPending && (
                <BookingProcessingPitch label="Confirming booking with turf server..." />
              )}

              {bookingError && <InlineAlert tone="error">{bookingError}</InlineAlert>}

              <Button
                type={!activeLock && upiEnabledOnTurf ? 'button' : 'submit'}
                onClick={!activeLock && upiEnabledOnTurf ? handleHoldSlots : undefined}
                variant="primary"
                size="lg"
                fullWidth
                loading={isBusy}
                disabled={isBusy || selectedHours.length === 0}
              >
                {activeLock
                  ? 'Confirm Booking'
                  : upiEnabledOnTurf
                    ? 'Hold & Pay 20% Advance'
                    : 'Lock & Confirm Booking'}
              </Button>

              <p className="font-body text-body-sm text-secondary-ink text-center">
                {upiEnabledOnTurf || upiCheckoutRequired
                  ? '20% UPI advance is verified against your Payment Ref & UTR. Balance is paid at the turf.'
                  : 'No online payment required. Slots are confirmed only after server verification.'}
              </p>
            </form>
          </Card>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Selection Bar */}
      {selectedHours.length > 0 && (
        <div
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-deep-pitch text-on-deep-pitch border-t-2 border-boundary-sand px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg flex items-center justify-between gap-3"
          role="region"
          aria-label="Selected slot summary"
        >
          <div className="min-w-0">
            <div className="font-mono text-mono-md font-bold tabular-nums truncate">
              {selectionSummary.startTime} – {selectionSummary.endTime}
            </div>
            <div className="font-label text-label-sm uppercase tracking-wider text-on-deep-pitch/85">
              {activeLock
                ? `Locked · ${formatCountdown(secondsLeft)}`
                : selectionSummary.durationLabel}
            </div>
          </div>
          <Button
            variant="primary"
            size="md"
            rightIcon={<ArrowDown className="w-4 h-4" aria-hidden="true" />}
            onClick={scrollToSummary}
          >
            Continue
          </Button>
        </div>
      )}
    </PublicLayout>
  );
}

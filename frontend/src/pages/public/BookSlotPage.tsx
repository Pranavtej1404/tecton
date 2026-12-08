import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { BookingSummaryCard } from '@/components/booking/BookingSummaryCard';
import { SlotGrid } from '@/components/booking/SlotGrid';
import { SlotLegend } from '@/components/booking/SlotLegend';
import { BookingProcessingPitch } from '@/components/cricket/BookingProcessingPitch';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';
import { Button } from '@/components/ui/Button';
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
  fetchSlotAvailability,
  releaseSlotLock,
} from '@/services/publicApi';
import type { HourlySlot, SlotLockResponse } from '@/types/booking';
import { formatDisplayDate, toggleContiguousSlot } from '@/utils/slots';

function todayIsoKolkata(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function BookSlotPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const minDate = useMemo(() => todayIsoKolkata(), []);

  const [selectedDate, setSelectedDate] = useState(minDate);
  const [selectedHours, setSelectedHours] = useState<number[]>([]);
  const [activeLock, setActiveLock] = useState<SlotLockResponse | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [bookingError, setBookingError] = useState<string | null>(null);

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
    formState: { errors },
  } = useForm<GuestBookingFormValues>({
    resolver: zodResolver(guestBookingSchema),
    defaultValues: {
      customerName: '',
      mobileNumber: '',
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

  const handleHoldSlots = () => {
    if (selectedHours.length === 0) {
      setBookingError('Select at least one available 1-hour slot first.');
      return;
    }
    lockMutation.mutate({ date: selectedDate, hours: selectedHours });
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
        });
      }

      await bookingMutation.mutateAsync({
        lock_group_id: lockToUse.lock_group_id,
        lock_token: lockToUse.lock_token,
        customer_name: values.customerName?.trim() || undefined,
        mobile_number: values.mobileNumber.trim(),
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
    }));
  }, [availabilityQuery.data, activeLock]);

  const isBusy = lockMutation.isPending || bookingMutation.isPending;

  return (
    <PublicLayout>
      <div className="max-w-[1360px] w-full mx-auto px-4 md:px-8 py-6 md:py-12 space-y-6">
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
                  onChange={(e) => handleDateChange(e.target.value)}
                />
              </label>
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
          <Card emphasized className="lg:col-span-5 p-5 sm:p-6 flex flex-col gap-5 lg:sticky lg:top-24">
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

            <BookingSummaryCard date={selectedDate} selectedHours={selectedHours} />

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
              <FormField
                id="guest-name"
                label="Player Name (Optional)"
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
                hint="Required to generate and retrieve your Booking ID."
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

              {bookingMutation.isPending && (
                <BookingProcessingPitch label="Confirming booking with turf server..." />
              )}

              {bookingError && <InlineAlert tone="error">{bookingError}</InlineAlert>}

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={isBusy}
                disabled={isBusy || selectedHours.length === 0}
              >
                {activeLock ? 'Confirm Booking' : 'Lock & Confirm Booking'}
              </Button>

              <p className="font-body text-body-sm text-secondary-ink text-center">
                No online payment required. Slots are confirmed only after server verification.
              </p>
            </form>
          </Card>
        </div>
      </div>
    </PublicLayout>
  );
}

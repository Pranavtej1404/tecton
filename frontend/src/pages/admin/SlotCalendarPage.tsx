import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, RefreshCw, Unlock } from 'lucide-react';
import { SlotLegend } from '@/components/booking/SlotLegend';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Input } from '@/components/ui/Input';
import { ModalDialog } from '@/components/ui/ModalDialog';
import {
  ErrorState,
  InlineAlert,
  LoadingIndicator,
} from '@/components/ui/StateFeedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useReleaseTempLock } from '@/hooks/useReleaseTempLock';
import { AdminLayout } from '@/layouts/AdminLayout';
import {
  blockAdminSlots,
  fetchAdminBookings,
  fetchAdminCalendar,
  unblockAdminSlots,
} from '@/services/adminApi';
import { ApiError } from '@/services/apiClient';
import type { AdminBookingItem } from '@/types/admin';
import {
  addDaysIso,
  formatDisplayDate,
  formatShortChipDate,
  todayIsoKolkata,
} from '@/utils/slots';

export function SlotCalendarPage() {
  const queryClient = useQueryClient();
  const todayIso = useMemo(() => todayIsoKolkata(), []);

  const [selectedDate, setSelectedDate] = useState(todayIso);
  const [endDate, setEndDate] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [checkedHours, setCheckedHours] = useState<number[]>([]);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [detailBooking, setDetailBooking] = useState<AdminBookingItem | null>(null);
  const { releasingLockId, releaseLock } = useReleaseTempLock((fb) => setNotice(fb));

  const upcomingDates = useMemo(
    () => Array.from({ length: 7 }, (_, idx) => addDaysIso(todayIso, idx)),
    [todayIso],
  );

  const calendarQuery = useQuery({
    queryKey: ['admin', 'calendar', selectedDate],
    queryFn: () => fetchAdminCalendar(selectedDate),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  const blockMutation = useMutation({
    mutationFn: blockAdminSlots,
    onSuccess: (res) => {
      setCheckedHours([]);
      const rangeText =
        res.end_date && res.end_date > res.date
          ? `${formatDisplayDate(res.date)} – ${formatDisplayDate(res.end_date)}`
          : formatDisplayDate(res.date);
      setNotice({
        tone: 'success',
        text: `Blocked selected slot(s) for ${rangeText}.`,
      });
      setEndDate('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability'] });
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to block selected slots.',
      });
    },
  });

  const unblockMutation = useMutation({
    mutationFn: unblockAdminSlots,
    onSuccess: (res) => {
      setCheckedHours([]);
      const rangeText =
        res.end_date && res.end_date > res.date
          ? `${formatDisplayDate(res.date)} – ${formatDisplayDate(res.end_date)}`
          : formatDisplayDate(res.date);
      setNotice({
        tone: 'success',
        text: `Restored blocked slot(s) to Available for ${rangeText}.`,
      });
      setEndDate('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability'] });
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to unblock selected slots.',
      });
    },
  });

  const selectDate = (nextDate: string) => {
    setSelectedDate(nextDate);
    if (endDate && endDate < nextDate) {
      setEndDate('');
    }
    setCheckedHours([]);
    setNotice(null);
  };

  const toggleHour = (hour: number) => {
    setCheckedHours((prev) =>
      prev.includes(hour) ? prev.filter((h) => h !== hour) : [...prev, hour],
    );
  };

  const handleBlockSelected = () => {
    if (checkedHours.length === 0) {
      setNotice({ tone: 'warning', text: 'Select at least one slot to block.' });
      return;
    }
    if (endDate && endDate < selectedDate) {
      setNotice({ tone: 'warning', text: 'Through date cannot be earlier than the selected date.' });
      return;
    }
    blockMutation.mutate({
      date: selectedDate,
      end_date: endDate && endDate > selectedDate ? endDate : undefined,
      hours: checkedHours,
      reason: blockReason.trim() || undefined,
    });
  };

  const handleUnblockSelected = () => {
    const slots = calendarQuery.data?.slots ?? [];
    const hasRange = Boolean(endDate && endDate > selectedDate);
    const targetHours = hasRange
      ? checkedHours
      : checkedHours.filter((h) => slots.find((s) => s.hour === h)?.state === 'blocked');

    if (targetHours.length === 0) {
      setNotice({
        tone: 'warning',
        text: hasRange
          ? 'Select one or more hours to unblock across the selected date range.'
          : 'Select one or more Admin Blocked slots to unblock.',
      });
      return;
    }
    unblockMutation.mutate({
      date: selectedDate,
      end_date: hasRange ? endDate : undefined,
      hours: targetHours,
    });
  };

  const handleViewBooking = async (bookingCode: string | null) => {
    if (!bookingCode) return;
    try {
      const results = await fetchAdminBookings({ search: bookingCode });
      const exact = results.find((b) => b.booking_code === bookingCode) ?? null;
      setDetailBooking(exact);
    } catch (err) {
      setNotice({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to load booking details.',
      });
    }
  };

  const slots = calendarQuery.data?.slots ?? [];
  const counts = useMemo(() => {
    return slots.reduce(
      (acc, slot) => {
        if (slot.state === 'available' || slot.state === 'cancelled_open') acc.open += 1;
        else if (slot.state === 'booked') acc.booked += 1;
        else if (slot.state === 'blocked') acc.blocked += 1;
        else if (slot.state === 'locked') acc.locked += 1;
        return acc;
      },
      { open: 0, booked: 0, blocked: 0, locked: 0 },
    );
  }, [slots]);

  return (
    <AdminLayout>
      <div
        className={`max-w-[1180px] flex flex-col gap-5 md:gap-6 ${
          checkedHours.length > 0 ? 'pb-24 md:pb-0' : ''
        }`}
      >
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-boundary-sand pb-5">
          <div>
            <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
              Live DB Availability Grid · {formatDisplayDate(selectedDate)}
            </span>
            <h1 className="font-display text-display-xl-mobile md:text-display-lg uppercase text-on-turf-sage mt-1">
              Slot Calendar.
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <Button
              variant="secondary"
              size="md"
              aria-label="Previous day"
              onClick={() => selectDate(addDaysIso(selectedDate, -1))}
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </Button>
            <Input
              type="date"
              mono
              aria-label="Select calendar date"
              className="flex-1 sm:flex-none sm:w-44 min-w-0"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) selectDate(e.target.value);
              }}
            />
            <Button
              variant="secondary"
              size="md"
              aria-label="Next day"
              onClick={() => selectDate(addDaysIso(selectedDate, 1))}
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </Button>
            <Button
              variant="secondary"
              size="md"
              leftIcon={
                <RefreshCw
                  className={`w-4 h-4 ${calendarQuery.isFetching ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
              }
              onClick={() => calendarQuery.refetch()}
              disabled={calendarQuery.isFetching}
            >
              Refresh
            </Button>
          </div>
        </header>

        {/* Quick Future Date Selector */}
        <Card className="p-4 flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-sm uppercase tracking-wider text-secondary-ink">
                Future Date Quick Select
              </span>
              {calendarQuery.data && (
                <span className="font-mono text-mono-sm text-secondary-ink">
                  {calendarQuery.data.is_operating_day ? 'Operating Day' : 'Closed Day'} ·{' '}
                  {counts.open} Open · {counts.booked} Booked · {counts.blocked} Blocked
                  {counts.locked > 0 ? ` · ${counts.locked} Locked` : ''}
                </span>
              )}
            </div>
            <div className="flex flex-nowrap sm:flex-wrap gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {upcomingDates.map((iso) => {
                const active = iso === selectedDate;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => selectDate(iso)}
                    className={`shrink-0 min-h-[38px] px-3 py-1.5 rounded-sm font-label text-label-sm uppercase tracking-wider border transition-colors ${
                      active
                        ? 'bg-deep-pitch text-on-deep-pitch border-deep-pitch'
                        : 'bg-muted-beige text-deep-pitch border-boundary-sand hover:bg-warm-beige'
                    }`}
                  >
                    {formatShortChipDate(iso, todayIso)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="md:hidden pt-2 border-t border-boundary-sand flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileOptionsOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 font-label text-label-sm uppercase tracking-wider text-deep-pitch min-h-[36px]"
            >
              <span>Multi-Day Range & Reason</span>
              {mobileOptionsOpen ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            {(endDate || blockReason) && (
              <span className="font-mono text-mono-sm text-secondary-ink">Active</span>
            )}
          </div>

          {/* Range & Action Controls */}
          <div className="pt-3 border-t border-boundary-sand grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div
              className={`${
                mobileOptionsOpen ? 'flex' : 'hidden md:flex'
              } md:col-span-3 flex-col gap-1`}
            >
              <label
                htmlFor="calendar-end-date"
                className="font-label text-label-sm uppercase text-secondary-ink"
              >
                Through Future Date (Optional)
              </label>
              <Input
                id="calendar-end-date"
                type="date"
                mono
                min={selectedDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div
              className={`${
                mobileOptionsOpen ? 'flex' : 'hidden md:flex'
              } md:col-span-4 flex-col gap-1`}
            >
              <label
                htmlFor="calendar-block-reason"
                className="font-label text-label-sm uppercase text-secondary-ink"
              >
                Block Reason (Optional)
              </label>
              <Input
                id="calendar-block-reason"
                type="text"
                placeholder="Scheduled maintenance"
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
              />
            </div>

            <div className="md:col-span-5 grid grid-cols-2 gap-2.5">
              <Button
                variant="primary"
                loading={blockMutation.isPending}
                onClick={handleBlockSelected}
              >
                Block Selected
              </Button>
              <Button
                variant="secondary"
                loading={unblockMutation.isPending}
                onClick={handleUnblockSelected}
              >
                Unblock Selected
              </Button>
            </div>
          </div>
        </Card>

        <SlotLegend
          showSelected={false}
          showCancelledReleased
          helperText="Confirmed bookings cannot be silently overwritten. Select slots and optionally set a Through Future Date for multi-day blocks."
        />

        {notice && (
          <InlineAlert tone={notice.tone} onDismiss={() => setNotice(null)}>
            {notice.text}
          </InlineAlert>
        )}

        {calendarQuery.isLoading ? (
          <LoadingIndicator label="Loading slot calendar from database..." />
        ) : calendarQuery.isError ? (
          <ErrorState
            title="Unable to Load Calendar"
            message={
              calendarQuery.error instanceof Error
                ? calendarQuery.error.message
                : 'Failed to retrieve slot calendar.'
            }
            action={
              <Button variant="secondary" onClick={() => calendarQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <Card className="divide-y divide-boundary-sand overflow-hidden">
            <div className="px-4 md:px-6 py-2.5 bg-warm-beige border-b border-boundary-sand flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-mono-sm text-secondary-ink">
                {checkedHours.length} hour(s) selected
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setCheckedHours(
                      slots
                        .filter((s) => s.state === 'available' || s.state === 'cancelled_open')
                        .map((s) => s.hour),
                    )
                  }
                  className="font-label text-label-sm uppercase underline text-deep-pitch px-1.5 py-1"
                >
                  Select Open
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCheckedHours(
                      slots.filter((s) => s.state === 'blocked').map((s) => s.hour),
                    )
                  }
                  className="font-label text-label-sm uppercase underline text-deep-pitch px-1.5 py-1"
                >
                  Select Blocked
                </button>
                {checkedHours.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCheckedHours([])}
                    className="font-label text-label-sm uppercase underline text-cricket-red px-1.5 py-1"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="hidden md:grid grid-cols-12 items-center px-6 py-3.5 bg-muted-beige font-label text-label-sm uppercase text-secondary-ink">
              <div className="col-span-3">1-Hour Window</div>
              <div className="col-span-3">State</div>
              <div className="col-span-4">Booking / Note</div>
              <div className="col-span-2 text-right">Action</div>
            </div>

            {slots.map((slot) => {
              const isChecked = checkedHours.includes(slot.hour);
              const isBooked = slot.state === 'booked';
              const isLocked = slot.state === 'locked';

              return (
                <div
                  key={slot.hour}
                  className={`px-4 md:px-6 py-3.5 md:py-4 flex md:grid md:grid-cols-12 items-center justify-between gap-3 ${
                    isBooked ? 'bg-muted-beige/45' : ''
                  }`}
                >
                  <div className="md:col-span-3">
                    <div className="font-mono text-mono-md">{slot.label}</div>
                    <div className="md:hidden text-body-sm text-secondary-ink mt-0.5">
                      {slot.note}
                    </div>
                  </div>

                  <div className="hidden md:block md:col-span-3">
                    <StatusBadge tone={slot.state} />
                  </div>

                  <div className="hidden md:block md:col-span-4 text-body-sm text-secondary-ink font-mono">
                    {slot.note}
                  </div>

                  <div className="md:col-span-2 flex items-center justify-end gap-2 shrink-0">
                    {isBooked ? (
                      <div className="flex items-center gap-2">
                        <span className="md:hidden">
                          <StatusBadge tone="booked" label="Confirmed" />
                        </span>
                        <button
                          type="button"
                          onClick={() => handleViewBooking(slot.booking_code)}
                          className="font-label text-label-sm uppercase underline text-deep-pitch min-h-[44px] px-1"
                        >
                          View Details
                        </button>
                      </div>
                    ) : isLocked ? (
                      <div className="flex items-center gap-2">
                        <span className="md:hidden">
                          <StatusBadge tone="locked" label="Temp Locked" />
                        </span>
                        {slot.lock_group_id ? (
                          <Button
                            variant="secondary"
                            size="md"
                            loading={releasingLockId === slot.lock_group_id}
                            disabled={Boolean(releasingLockId)}
                            leftIcon={<Unlock className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => releaseLock(slot.lock_group_id!)}
                          >
                            Release
                          </Button>
                        ) : (
                          <StatusBadge tone="locked" label="Locked" />
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <span className="md:hidden">
                          <StatusBadge tone={slot.state} />
                        </span>
                        <Checkbox
                          id={`cal-slot-${slot.hour}`}
                          label="Select"
                          checked={isChecked}
                          onChange={() => toggleHour(slot.hour)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </Card>
        )}
      </div>

      <ModalDialog
        open={Boolean(detailBooking)}
        onClose={() => setDetailBooking(null)}
        title="Confirmed Slot Details"
        size="sm"
        footer={
          <Button variant="secondary" onClick={() => setDetailBooking(null)}>
            Close
          </Button>
        }
      >
        {detailBooking && (
          <dl className="divide-y divide-boundary-sand text-body-sm">
            <div className="py-2 flex justify-between">
              <dt className="font-label text-label-sm uppercase text-secondary-ink">Booking ID</dt>
              <dd className="font-mono font-bold">{detailBooking.booking_code}</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="font-label text-label-sm uppercase text-secondary-ink">Customer</dt>
              <dd>{detailBooking.customer_name}</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="font-label text-label-sm uppercase text-secondary-ink">Mobile</dt>
              <dd className="font-mono">{detailBooking.mobile_number}</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="font-label text-label-sm uppercase text-secondary-ink">Date</dt>
              <dd className="font-mono">{formatDisplayDate(detailBooking.date)}</dd>
            </div>
            <div className="py-2 flex justify-between">
              <dt className="font-label text-label-sm uppercase text-secondary-ink">Window</dt>
              <dd className="font-mono">
                {detailBooking.start_time} – {detailBooking.end_time}
              </dd>
            </div>
          </dl>
        )}
      </ModalDialog>
      {/* Sticky Mobile Calendar Action Bar */}
      {checkedHours.length > 0 && (
        <div
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-deep-pitch text-on-deep-pitch border-t-2 border-boundary-sand px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg flex items-center justify-between gap-2.5"
          role="region"
          aria-label="Selected slots action bar"
        >
          <span className="font-mono text-mono-sm font-bold shrink-0">
            {checkedHours.length} selected
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="primary"
              size="md"
              loading={blockMutation.isPending}
              onClick={handleBlockSelected}
            >
              Block ({checkedHours.length})
            </Button>
            <Button
              variant="outline"
              size="md"
              loading={unblockMutation.isPending}
              onClick={handleUnblockSelected}
            >
              Unblock
            </Button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}

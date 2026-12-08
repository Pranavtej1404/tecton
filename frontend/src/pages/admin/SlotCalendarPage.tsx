import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { AdminLayout } from '@/layouts/AdminLayout';
import {
  blockAdminSlots,
  fetchAdminBookings,
  fetchAdminCalendar,
  unblockAdminSlots,
} from '@/services/adminApi';
import { ApiError } from '@/services/apiClient';
import type { AdminBookingItem } from '@/types/admin';
import { formatDisplayDate } from '@/utils/slots';

function todayIsoKolkata(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function SlotCalendarPage() {
  const queryClient = useQueryClient();
  const initialDate = useMemo(() => todayIsoKolkata(), []);

  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [checkedHours, setCheckedHours] = useState<number[]>([]);
  const [notice, setNotice] = useState<{
    tone: 'success' | 'error' | 'warning';
    text: string;
  } | null>(null);
  const [detailBooking, setDetailBooking] = useState<AdminBookingItem | null>(null);

  const calendarQuery = useQuery({
    queryKey: ['admin', 'calendar', selectedDate],
    queryFn: () => fetchAdminCalendar(selectedDate),
  });

  const blockMutation = useMutation({
    mutationFn: blockAdminSlots,
    onSuccess: (res) => {
      setCheckedHours([]);
      setNotice({
        tone: 'success',
        text: `Blocked ${res.blocked_hours.length} slot(s) on ${formatDisplayDate(selectedDate)}.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar', selectedDate] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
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
      setNotice({
        tone: 'success',
        text: `Restored ${res.unblocked_hours.length} slot(s) to Available.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar', selectedDate] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', selectedDate] });
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to unblock selected slots.',
      });
    },
  });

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
    blockMutation.mutate({ date: selectedDate, hours: checkedHours });
  };

  const handleUnblockSelected = () => {
    const slots = calendarQuery.data?.slots ?? [];
    const blockedOnly = checkedHours.filter(
      (h) => slots.find((s) => s.hour === h)?.state === 'blocked',
    );
    if (blockedOnly.length === 0) {
      setNotice({
        tone: 'warning',
        text: 'Select one or more Admin Blocked slots to unblock.',
      });
      return;
    }
    unblockMutation.mutate({ date: selectedDate, hours: blockedOnly });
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

  return (
    <AdminLayout>
      <div className="max-w-[1180px] flex flex-col gap-5 md:gap-6">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-boundary-sand pb-5">
          <div>
            <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
              Visual Availability Grid
            </span>
            <h1 className="font-display text-display-xl-mobile md:text-display-lg uppercase text-on-turf-sage mt-1">
              Slot Calendar.
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 md:gap-3">
            <Input
              type="date"
              mono
              aria-label="Select calendar date"
              className="sm:w-44"
              value={selectedDate}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setCheckedHours([]);
                setNotice(null);
              }}
            />
            <div className="grid grid-cols-2 sm:flex gap-2.5">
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
        </header>

        <SlotLegend
          showSelected={false}
          showCancelledReleased
          helperText="Confirmed bookings cannot be silently overwritten."
        />

        {notice && (
          <InlineAlert tone={notice.tone} onDismiss={() => setNotice(null)}>
            {notice.text}
          </InlineAlert>
        )}

        {calendarQuery.isLoading ? (
          <LoadingIndicator label="Loading slot calendar..." />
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
                      <StatusBadge tone="locked" label="Locked" />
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
    </AdminLayout>
  );
}

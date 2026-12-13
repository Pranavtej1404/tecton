import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Plus, SlidersHorizontal } from 'lucide-react';
import { ActiveTempLocksCard } from '@/components/admin/ActiveTempLocksCard';
import { ExpiredTempLocksCard } from '@/components/admin/ExpiredTempLocksCard';
import { BookingSummaryCard } from '@/components/booking/BookingSummaryCard';
import { SlotGrid } from '@/components/booking/SlotGrid';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { Select } from '@/components/ui/Select';
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingIndicator,
} from '@/components/ui/StateFeedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useReleaseTempLock } from '@/hooks/useReleaseTempLock';
import { AdminLayout } from '@/layouts/AdminLayout';
import { manualBookingSchema, type ManualBookingValues } from '@/schemas/adminSchemas';
import {
  cancelAdminBooking,
  createAdminManualBooking,
  downloadAdminBookingsCsv,
  fetchAdminBookings,
  fetchAdminCalendar,
  fetchAdminTempLockHistory,
  fetchAdminTempLocks,
  releaseAdminBookingSlots,
  updateAdminBookingStatus,
  verifyAdminBookingPayment,
} from '@/services/adminApi';
import { ApiError } from '@/services/apiClient';
import type { AdminBookingItem, AdminTempLockItem } from '@/types/admin';
import type { BookingSource, BookingStatus, HourlySlot } from '@/types/booking';
import { formatDisplayDate, todayIsoKolkata, toggleContiguousSlot } from '@/utils/slots';

export function AdminBookingsPage() {
  const queryClient = useQueryClient();
  const today = useMemo(() => todayIsoKolkata(), []);

  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | BookingSource>('all');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [selectedBooking, setSelectedBooking] = useState<AdminBookingItem | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [manualDate, setManualDate] = useState(today);
  const [manualHours, setManualHours] = useState<number[]>([]);
  const [manualError, setManualError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const { releasingLockId, releaseLock } = useReleaseTempLock(setFeedback);

  const filterParams = useMemo(
    () => ({
      search: searchQuery,
      date: dateFilter || undefined,
      status: statusFilter,
      source: sourceFilter,
    }),
    [searchQuery, dateFilter, statusFilter, sourceFilter],
  );

  const bookingsQuery = useQuery({
    queryKey: ['admin', 'bookings', filterParams],
    queryFn: () => fetchAdminBookings(filterParams),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  const tempLocksQuery = useQuery({
    queryKey: ['admin', 'locks'],
    queryFn: fetchAdminTempLocks,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  const expiredLocksQuery = useQuery({
    queryKey: ['admin', 'locks', 'history', searchQuery],
    queryFn: () => fetchAdminTempLockHistory(searchQuery),
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 30_000,
  });

  const manualCalendarQuery = useQuery({
    queryKey: ['admin', 'calendar', manualDate],
    queryFn: () => fetchAdminCalendar(manualDate),
    enabled: manualModalOpen,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const manualBookingMutation = useMutation({
    mutationFn: createAdminManualBooking,
    onSuccess: (created) => {
      setManualModalOpen(false);
      setManualHours([]);
      reset();
      setFeedback({
        tone: 'success',
        text: `Manual booking ${created.booking_code} confirmed (${created.start_time}–${created.end_time}).`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', created.date] });
    },
    onError: (err) => {
      setManualError(
        err instanceof ApiError ? err.message : 'Unable to create manual booking.',
      );
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar', manualDate] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ idOrCode, status }: { idOrCode: string; status: BookingStatus }) =>
      updateAdminBookingStatus(idOrCode, { status }),
    onSuccess: (updated) => {
      setSelectedBooking(updated);
      setFeedback({
        tone: 'success',
        text: `Updated ${updated.booking_code} status to "${updated.status}".`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', updated.date] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to update booking status.',
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ idOrCode }: { idOrCode: string }) =>
      cancelAdminBooking(idOrCode, { reason: 'Cancelled by admin', override_cutoff: true }),
    onSuccess: (updated) => {
      setSelectedBooking(updated);
      setFeedback({
        tone: 'success',
        text: `Booking ${updated.booking_code} cancelled and slots released.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', updated.date] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to cancel booking.',
      });
    },
  });

  const releaseSlotsMutation = useMutation({
    mutationFn: ({ idOrCode }: { idOrCode: string }) =>
      releaseAdminBookingSlots(idOrCode, { reason: 'No-show slot released for re-booking' }),
    onSuccess: (updated) => {
      setSelectedBooking(updated);
      setFeedback({
        tone: 'success',
        text: `Freed slot(s) for ${updated.booking_code} (${updated.start_time}–${updated.end_time}). Other players can now book this window.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', updated.date] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Failed to free slot for booking.',
      });
    },
  });

  const verifyPaymentMutation = useMutation({
    mutationFn: ({ idOrCode, decision }: { idOrCode: string; decision: 'verify' | 'reject' }) =>
      verifyAdminBookingPayment(idOrCode, { decision }),
    onSuccess: (updated) => {
      setSelectedBooking(updated);
      setFeedback({
        tone: 'success',
        text:
          updated.payment_status === 'verified'
            ? `Verified 20% UPI advance for ${updated.booking_code}.`
            : `Rejected payment for ${updated.booking_code} and released slots.`,
      });
      queryClient.invalidateQueries({ queryKey: ['admin', 'bookings'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', updated.date] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update payment status.',
      });
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<ManualBookingValues>({
    resolver: zodResolver(manualBookingSchema),
    defaultValues: { customerName: '', mobileNumber: '' },
  });

  const handleRecoverExpiredLock = (lock: AdminTempLockItem) => {
    setManualError(null);
    setValue('customerName', lock.customer_name ?? '');
    setValue('mobileNumber', lock.mobile_number ?? '');
    setManualDate(lock.date);
    const hoursRange = Array.from(
      { length: Math.max(1, lock.end_hour - lock.start_hour) },
      (_, idx) => lock.start_hour + idx,
    );
    setManualHours(hoursRange);
    setManualModalOpen(true);
  };

  const manualSlots: HourlySlot[] = useMemo(() => {
    if (!manualCalendarQuery.data) return [];
    return manualCalendarQuery.data.slots.map((s) => ({
      hour: s.hour,
      label: s.label,
      state: s.state,
      isSelectable: s.state === 'available' || s.state === 'cancelled_open',
    }));
  }, [manualCalendarQuery.data]);

  const handleExportCsv = async () => {
    try {
      await downloadAdminBookingsCsv(filterParams);
      setFeedback({ tone: 'success', text: 'Downloaded filtered bookings CSV.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to export CSV.',
      });
    }
  };

  const handleManualSubmit = (values: ManualBookingValues) => {
    setManualError(null);
    if (manualHours.length === 0) {
      setManualError('Select at least one available 1-hour slot.');
      return;
    }
    manualBookingMutation.mutate({
      customer_name: values.customerName?.trim() || undefined,
      mobile_number: values.mobileNumber.trim(),
      date: manualDate,
      hours: manualHours,
    });
  };

  const activeFilterCount =
    (dateFilter ? 1 : 0) + (statusFilter !== 'all' ? 1 : 0) + (sourceFilter !== 'all' ? 1 : 0);
  const rows = bookingsQuery.data ?? [];

  return (
    <AdminLayout>
      <div className="max-w-[1180px] flex flex-col gap-5 md:gap-6">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-boundary-sand pb-5">
          <div>
            <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
              Records & Manual Entry
            </span>
            <h1 className="font-display text-display-xl-mobile md:text-display-lg uppercase text-on-turf-sage mt-1">
              Booking Management.
            </h1>
          </div>

          <div className="grid grid-cols-2 md:flex items-center gap-2.5 md:gap-3">
            <Button
              variant="secondary"
              leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
              onClick={handleExportCsv}
            >
              Export CSV
            </Button>
            <Button
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
              onClick={() => {
                setManualError(null);
                setManualModalOpen(true);
              }}
            >
              Create Manual Booking
            </Button>
          </div>
        </header>

        {feedback && (
          <InlineAlert tone={feedback.tone} onDismiss={() => setFeedback(null)}>
            {feedback.text}
          </InlineAlert>
        )}

        <ActiveTempLocksCard
          locks={tempLocksQuery.data ?? []}
          onReleaseLock={releaseLock}
          releasingLockId={releasingLockId}
          hideWhenEmpty
        />

        {/* Search & Filters */}
        <Card className="p-4 flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 md:gap-4 items-end">
            <div className="sm:col-span-2 lg:col-span-4 flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="admin-booking-search"
                  className="font-label text-label-sm uppercase text-secondary-ink"
                >
                  Search ID, Mobile or Name
                </label>
                <button
                  type="button"
                  onClick={() => setMobileFiltersOpen((prev) => !prev)}
                  className="sm:hidden inline-flex items-center gap-1.5 font-label text-label-sm uppercase text-deep-pitch underline underline-offset-4"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {mobileFiltersOpen ? 'Hide Filters' : 'Filters'}
                    {activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </span>
                </button>
              </div>
              <Input
                id="admin-booking-search"
                type="search"
                mono
                placeholder="Booking ID, Mobile, Ref or UTR"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <div
              className={`${
                mobileFiltersOpen ? 'flex' : 'hidden sm:flex'
              } sm:col-span-2 lg:col-span-3 flex-col gap-1`}
            >
              <label
                htmlFor="admin-booking-date"
                className="font-label text-label-sm uppercase text-secondary-ink"
              >
                Date
              </label>
              <Input
                id="admin-booking-date"
                type="date"
                mono
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
              />
            </div>

            <div
              className={`${
                mobileFiltersOpen ? 'grid' : 'hidden sm:grid'
              } grid-cols-2 sm:col-span-2 lg:col-span-5 lg:grid-cols-5 gap-3 md:gap-4`}
            >
              <div className="lg:col-span-3 flex flex-col gap-1">
                <label
                  htmlFor="admin-booking-status"
                  className="font-label text-label-sm uppercase text-secondary-ink"
                >
                  Status
                </label>
                <Select
                  id="admin-booking-status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | BookingStatus)}
                >
                  <option value="all">All Statuses</option>
                  <option value="confirmed">Confirmed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="completed">Completed</option>
                  <option value="expired">Expired</option>
                  <option value="no_show">No-show</option>
                </Select>
              </div>

              <div className="lg:col-span-2 flex flex-col gap-1">
                <label
                  htmlFor="admin-booking-source"
                  className="font-label text-label-sm uppercase text-secondary-ink"
                >
                  Source
                </label>
                <Select
                  id="admin-booking-source"
                  value={sourceFilter}
                  onChange={(e) => setSourceFilter(e.target.value as 'all' | BookingSource)}
                >
                  <option value="all">All</option>
                  <option value="online">Customer</option>
                  <option value="admin_manual">Admin/Manual</option>
                </Select>
              </div>
            </div>
          </div>
        </Card>

        {bookingsQuery.isLoading ? (
          <LoadingIndicator label="Loading booking records..." />
        ) : bookingsQuery.isError ? (
          <ErrorState
            title="Unable to Load Bookings"
            message={
              bookingsQuery.error instanceof Error
                ? bookingsQuery.error.message
                : 'Failed to retrieve bookings.'
            }
            action={
              <Button variant="secondary" onClick={() => bookingsQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No Matching Bookings"
            description="No bookings match your active search or filter criteria."
            action={
              <Button
                variant="outline"
                onClick={() => {
                  setSearchQuery('');
                  setDateFilter('');
                  setStatusFilter('all');
                  setSourceFilter('all');
                }}
              >
                Reset Filters
              </Button>
            }
          />
        ) : (
          <>
            <Card className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-muted-beige border-b border-boundary-sand">
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Booking ID
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Customer
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Mobile
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Date
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Start
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      End
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Duration
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Advance / Ref
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Status
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Source
                    </th>
                    <th className="px-4 py-3 font-label text-label-sm uppercase text-secondary-ink">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-boundary-sand text-body-sm">
                  {rows.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-3 font-mono font-medium whitespace-nowrap">
                        {b.booking_code}
                      </td>
                      <td className="px-4 py-3">{b.customer_name}</td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">{b.mobile_number}</td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {formatDisplayDate(b.date)}
                      </td>
                      <td className="px-4 py-3 font-mono">{b.start_time}</td>
                      <td className="px-4 py-3 font-mono">{b.end_time}</td>
                      <td className="px-4 py-3 font-mono whitespace-nowrap">
                        {b.slot_count === 1 ? '1 Hr' : `${b.slot_count} Hrs`}
                      </td>
                      <td className="px-4 py-3 font-mono text-body-sm whitespace-nowrap">
                        {(b.advance_amount_inr ?? 0) > 0 ? (
                          <div className="flex flex-col">
                            <span>
                              ₹{b.advance_amount_inr} ·{' '}
                              {b.payment_status === 'verified'
                                ? 'Verified'
                                : b.payment_status === 'rejected'
                                  ? 'Rejected'
                                  : 'Pending'}
                            </span>
                            {b.payment_ref && (
                              <span className="text-secondary-ink text-label-sm">
                                {b.payment_ref}
                                {b.utr_number ? ` · ${b.utr_number}` : ''}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-secondary-ink">--</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          tone={b.status}
                          label={
                            b.status === 'no_show' && b.slots_active === false
                              ? 'No-show · Freed'
                              : undefined
                          }
                        />
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge tone={b.source} />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(b)}
                          className="underline font-label text-label-sm uppercase text-deep-pitch min-h-[36px] px-1"
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>

            <div className="md:hidden flex flex-col gap-3">
              {rows.map((b) => (
                <Card key={b.id} className="p-4 flex flex-col gap-2.5">
                  <div className="flex justify-between items-center border-b border-boundary-sand pb-2 gap-2">
                    <span className="font-mono text-mono-md font-bold">{b.booking_code}</span>
                    <StatusBadge
                      tone={b.status}
                      label={
                        b.status === 'no_show' && b.slots_active === false
                          ? 'No-show · Freed'
                          : undefined
                      }
                    />
                  </div>
                  <div className="text-body-sm flex justify-between gap-2">
                    <span>
                      {b.customer_name} ·{' '}
                      {b.source === 'admin_manual' ? 'Admin/Manual' : 'Customer'}
                    </span>
                    <span className="font-mono shrink-0">
                      {b.start_time}–{b.end_time}
                    </span>
                  </div>
                  <div className="text-body-sm text-secondary-ink font-mono flex justify-between items-center gap-2">
                    <span>
                      {b.mobile_number} · {formatDisplayDate(b.date)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(b)}
                      className="font-label text-label-sm uppercase underline text-deep-pitch min-h-[44px] px-2"
                    >
                      Manage
                    </button>
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}
      </div>

      <ExpiredTempLocksCard
        locks={expiredLocksQuery.data ?? []}
        searchQuery={searchQuery}
        onRecoverBooking={handleRecoverExpiredLock}
      />

      {/* Create Manual Booking Modal */}
      <ModalDialog
        open={manualModalOpen}
        onClose={() => setManualModalOpen(false)}
        title="Create Manual Booking"
        size="lg"
      >
        <form onSubmit={handleSubmit(handleManualSubmit)} className="flex flex-col gap-5" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              id="manual-name"
              label="Customer Name (Optional)"
              error={errors.customerName?.message}
            >
              <Input
                id="manual-name"
                type="text"
                placeholder="Walk-in / Caller name"
                hasError={Boolean(errors.customerName)}
                {...register('customerName')}
              />
            </FormField>

            <FormField
              id="manual-mobile"
              label="Mobile Number"
              required
              error={errors.mobileNumber?.message}
            >
              <Input
                id="manual-mobile"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                mono
                placeholder="10-digit mobile number"
                hasError={Boolean(errors.mobileNumber)}
                {...register('mobileNumber')}
              />
            </FormField>
          </div>

          <FormField id="manual-date" label="Match Date">
            <Input
              id="manual-date"
              type="date"
              mono
              min={today}
              value={manualDate}
              onChange={(e) => {
                setManualDate(e.target.value);
                setManualHours([]);
              }}
            />
          </FormField>

          <div className="space-y-2">
            <span className="font-label text-label-sm uppercase tracking-wider block">
              Select Consecutive 1-Hour Slots
            </span>
            {manualCalendarQuery.isLoading ? (
              <LoadingIndicator label="Loading date slots..." />
            ) : (
              <SlotGrid
                slots={manualSlots}
                selectedHours={manualHours}
                onToggleSlot={(hour) => {
                  setManualError(null);
                  setManualHours((prev) => toggleContiguousSlot(prev, hour));
                }}
              />
            )}
          </div>

          <BookingSummaryCard date={manualDate} selectedHours={manualHours} />

          {manualError && <InlineAlert tone="error">{manualError}</InlineAlert>}

          <div className="flex flex-wrap justify-end gap-3 pt-2 border-t border-boundary-sand">
            <Button variant="outline" onClick={() => setManualModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={manualBookingMutation.isPending}
              disabled={manualBookingMutation.isPending}
            >
              Confirm Manual Booking
            </Button>
          </div>
        </form>
      </ModalDialog>

      {/* Booking Details Modal */}
      <ModalDialog
        open={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title="Booking Details"
        size="sm"
        footer={
          <Button variant="secondary" onClick={() => setSelectedBooking(null)}>
            Close
          </Button>
        }
      >
        {selectedBooking && (
          <div className="space-y-5 text-body-sm">
            <dl className="divide-y divide-boundary-sand">
              <div className="py-2 flex justify-between">
                <dt className="text-secondary-ink uppercase font-label text-label-sm">Booking ID</dt>
                <dd className="font-mono font-bold">{selectedBooking.booking_code}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-secondary-ink uppercase font-label text-label-sm">Customer</dt>
                <dd className="font-medium">{selectedBooking.customer_name}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-secondary-ink uppercase font-label text-label-sm">Mobile</dt>
                <dd className="font-mono">{selectedBooking.mobile_number}</dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-secondary-ink uppercase font-label text-label-sm">Source</dt>
                <dd>
                  <StatusBadge tone={selectedBooking.source} />
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-secondary-ink uppercase font-label text-label-sm">Schedule</dt>
                <dd className="font-mono">
                  {formatDisplayDate(selectedBooking.date)} · {selectedBooking.start_time}–
                  {selectedBooking.end_time}
                </dd>
              </div>
              <div className="py-2 flex justify-between items-center">
                <dt className="text-secondary-ink uppercase font-label text-label-sm">Status</dt>
                <dd>
                  <StatusBadge tone={selectedBooking.status} />
                </dd>
              </div>
              {(selectedBooking.advance_amount_inr ?? 0) > 0 && (
                <>
                  <div className="py-2 flex justify-between">
                    <dt className="text-secondary-ink uppercase font-label text-label-sm">
                      Advance (20%)
                    </dt>
                    <dd className="font-mono font-bold">
                      ₹{selectedBooking.advance_amount_inr} / ₹{selectedBooking.total_amount_inr} (
                      {selectedBooking.payment_status === 'verified'
                        ? 'Verified'
                        : selectedBooking.payment_status === 'rejected'
                          ? 'Rejected'
                          : 'Pending'}
                      )
                    </dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-secondary-ink uppercase font-label text-label-sm">
                      Payment Ref
                    </dt>
                    <dd className="font-mono">{selectedBooking.payment_ref ?? '--'}</dd>
                  </div>
                  <div className="py-2 flex justify-between">
                    <dt className="text-secondary-ink uppercase font-label text-label-sm">
                      UTR / Txn ID
                    </dt>
                    <dd className="font-mono">{selectedBooking.utr_number ?? '--'}</dd>
                  </div>
                </>
              )}
            </dl>

            {selectedBooking.payment_status === 'pending_verification' && (
              <div className="border-t border-boundary-sand pt-4 space-y-2">
                <span className="font-label text-label-sm uppercase text-secondary-ink block">
                  UPI Advance Verification:
                </span>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    loading={verifyPaymentMutation.isPending}
                    onClick={() =>
                      verifyPaymentMutation.mutate({
                        idOrCode: selectedBooking.booking_code,
                        decision: 'verify',
                      })
                    }
                  >
                    Verify Payment
                  </Button>
                  <Button
                    variant="danger"
                    loading={verifyPaymentMutation.isPending}
                    onClick={() =>
                      verifyPaymentMutation.mutate({
                        idOrCode: selectedBooking.booking_code,
                        decision: 'reject',
                      })
                    }
                  >
                    Reject & Free Slot
                  </Button>
                </div>
              </div>
            )}

            <div className="border-t border-boundary-sand pt-4 space-y-2">
              <span className="font-label text-label-sm uppercase text-secondary-ink block">
                Permitted Status Actions:
              </span>
              {selectedBooking.status === 'confirmed' ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    loading={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({
                        idOrCode: selectedBooking.booking_code,
                        status: 'completed',
                      })
                    }
                  >
                    Mark Completed
                  </Button>
                  <Button
                    variant="outline"
                    loading={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({
                        idOrCode: selectedBooking.booking_code,
                        status: 'no_show',
                      })
                    }
                  >
                    Mark No-show
                  </Button>
                  <Button
                    variant="danger"
                    loading={cancelMutation.isPending}
                    onClick={() =>
                      cancelMutation.mutate({ idOrCode: selectedBooking.booking_code })
                    }
                  >
                    Cancel Booking
                  </Button>
                </div>
              ) : selectedBooking.status === 'no_show' ? (
                selectedBooking.slots_active !== false ? (
                  <div className="flex flex-col gap-2.5">
                    <InlineAlert tone="warning">
                      This slot is currently held by the no-show booking. Free the slot so other
                      players can book this time window.
                    </InlineAlert>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        variant="primary"
                        loading={releaseSlotsMutation.isPending}
                        onClick={() =>
                          releaseSlotsMutation.mutate({ idOrCode: selectedBooking.booking_code })
                        }
                      >
                        Free Slot for Booking
                      </Button>
                      <Button
                        variant="secondary"
                        loading={statusMutation.isPending}
                        onClick={() =>
                          statusMutation.mutate({
                            idOrCode: selectedBooking.booking_code,
                            status: 'completed',
                          })
                        }
                      >
                        Mark Completed
                      </Button>
                      <Button
                        variant="danger"
                        loading={cancelMutation.isPending}
                        onClick={() =>
                          cancelMutation.mutate({ idOrCode: selectedBooking.booking_code })
                        }
                      >
                        Cancel Booking
                      </Button>
                    </div>
                  </div>
                ) : (
                  <InlineAlert tone="success">
                    Slot(s) for this no-show booking have been freed and are open for new bookings.
                  </InlineAlert>
                )
              ) : (
                <span className="font-body text-body-sm text-secondary-ink">
                  No transitions available for {selectedBooking.status} bookings.
                </span>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </AdminLayout>
  );
}

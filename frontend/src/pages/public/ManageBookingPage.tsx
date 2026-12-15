import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { EmptyState, ErrorState, InlineAlert } from '@/components/ui/StateFeedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { PublicLayout } from '@/layouts/PublicLayout';
import {
  manageBookingLookupSchema,
  type ManageBookingLookupValues,
} from '@/schemas/customerSchemas';
import { ApiError } from '@/services/apiClient';
import { cancelPublicBooking, lookupPublicBooking } from '@/services/publicApi';
import type { PublicBookingResponse } from '@/types/booking';
import { formatDisplayDate } from '@/utils/slots';

export function ManageBookingPage() {
  const queryClient = useQueryClient();
  const [record, setRecord] = useState<PublicBookingResponse | null>(null);
  const [verifiedMobile, setVerifiedMobile] = useState<string>('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelSuccess, setCancelSuccess] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ManageBookingLookupValues>({
    resolver: zodResolver(manageBookingLookupSchema),
    defaultValues: {
      bookingCode: '',
      mobileNumber: '',
    },
  });

  const lookupMutation = useMutation({
    mutationFn: lookupPublicBooking,
    onSuccess: (data, variables) => {
      setLookupError(null);
      setCancelSuccess(null);
      setCancelError(null);
      setRecord(data);
      setVerifiedMobile(variables.mobile_number);
    },
    onError: (err) => {
      setRecord(null);
      setCancelSuccess(null);
      setLookupError(
        err instanceof ApiError
          ? err.message
          : 'Unable to retrieve booking. Please check your details and try again.',
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ bookingCode, mobile }: { bookingCode: string; mobile: string }) =>
      cancelPublicBooking(bookingCode, { mobile_number: mobile }),
    onSuccess: (updated) => {
      setCancelModalOpen(false);
      setCancelError(null);
      setRecord(updated);
      setCancelSuccess(
        'Your booking has been cancelled and the reserved slots have been released back to the turf calendar.',
      );
      queryClient.invalidateQueries({ queryKey: ['public', 'availability', updated.date] });
      queryClient.invalidateQueries({ queryKey: ['public', 'booking', updated.booking_code] });
    },
    onError: (err) => {
      setCancelModalOpen(false);
      setCancelError(
        err instanceof ApiError ? err.message : 'Unable to cancel booking right now.',
      );
    },
  });

  const onSubmit = (values: ManageBookingLookupValues) => {
    lookupMutation.mutate({
      booking_code: values.bookingCode.trim().toUpperCase(),
      mobile_number: values.mobileNumber.trim(),
    });
  };

  return (
    <PublicLayout>
      <div className="max-w-[1360px] w-full mx-auto px-4 md:px-8 py-6 md:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
          {/* Left Column: Lookup Form */}
          <Card className="lg:col-span-5 p-5 sm:p-7 flex flex-col gap-5">
            <div>
              <span className="font-label text-label-sm uppercase tracking-widest text-secondary-ink">
                Guest Retrieval
              </span>
              <h1 className="font-display text-display-xl-mobile md:text-display-lg uppercase text-deep-pitch mt-1">
                Manage Your Booking.
              </h1>
              <p className="font-body text-body-sm md:text-body-md text-secondary-ink mt-2">
                Both your Booking ID and registered mobile number are required to retrieve or cancel
                a reservation.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
              <FormField
                id="lookup-id"
                label="Booking ID"
                required
                error={errors.bookingCode?.message}
              >
                <Input
                  id="lookup-id"
                  type="text"
                  mono
                  className="uppercase"
                  placeholder="TT-20261208-XXXX"
                  hasError={Boolean(errors.bookingCode)}
                  {...register('bookingCode')}
                />
              </FormField>

              <FormField
                id="lookup-mobile"
                label="Registered Mobile Number"
                required
                error={errors.mobileNumber?.message}
              >
                <Input
                  id="lookup-mobile"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  mono
                  placeholder="10-digit mobile number"
                  hasError={Boolean(errors.mobileNumber)}
                  {...register('mobileNumber')}
                />
              </FormField>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={lookupMutation.isPending}
              >
                Find Booking
              </Button>
            </form>
          </Card>

          {/* Right Column: Booking Result */}
          <div className="lg:col-span-7">
            {lookupError ? (
              <ErrorState title="Booking Not Found" message={lookupError} />
            ) : !record ? (
              <EmptyState
                title="Retrieve Your Reservation"
                description="Enter your Booking ID and registered mobile number to view your match window and cancellation eligibility."
              />
            ) : (
              <Card emphasized className="p-5 sm:p-8 flex flex-col gap-6">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-boundary-sand pb-4">
                  <div>
                    <span className="font-label text-label-sm uppercase text-secondary-ink">
                      Booking Record
                    </span>
                    <h2 className="font-mono text-headline-sm sm:text-headline-md font-bold text-deep-pitch">
                      {record.booking_code}
                    </h2>
                  </div>
                  <StatusBadge tone={record.status} />
                </div>

                <dl className="divide-y divide-boundary-sand text-body-sm md:text-body-md">
                  <div className="py-3 flex justify-between gap-3">
                    <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                      Date
                    </dt>
                    <dd className="font-mono">{formatDisplayDate(record.date)}</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-3">
                    <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                      Time Window
                    </dt>
                    <dd className="font-mono">
                      {record.start_time} – {record.end_time}
                    </dd>
                  </div>
                  <div className="py-3 flex justify-between gap-3">
                    <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                      Duration
                    </dt>
                    <dd className="font-mono">{record.duration_label}</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-3">
                    <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                      Registered Mobile
                    </dt>
                    <dd className="font-mono">{record.masked_mobile}</dd>
                  </div>
                  <div className="py-3 flex justify-between gap-3">
                    <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                      Cancellation Policy
                    </dt>
                    <dd
                      className={`font-medium text-right ${
                        record.cancellation_eligible ? 'text-deep-pitch' : 'text-cricket-red'
                      }`}
                    >
                      {record.eligibility_reason}
                    </dd>
                  </div>
                  {(record.discount_amount_inr ?? 0) > 0 && (
                    <div className="py-3 flex justify-between gap-3">
                      <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                        Discount Applied
                      </dt>
                      <dd className="font-mono text-cricket-red font-bold text-right">
                        {record.discount_percent ?? 0}% OFF (-₹
                        {(record.discount_amount_inr ?? 0).toLocaleString('en-IN')})
                      </dd>
                    </div>
                  )}
                  {(record.advance_amount_inr ?? 0) > 0 && (
                    <div className="py-3 flex justify-between gap-3">
                      <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                        20% Advance / Ref
                      </dt>
                      <dd className="font-mono text-right">
                        ₹{(record.advance_amount_inr ?? 0).toLocaleString('en-IN')} ·{' '}
                        {record.payment_ref ?? '--'} (
                        {record.payment_status === 'verified'
                          ? 'Verified'
                          : record.payment_status === 'rejected'
                            ? 'Rejected'
                            : 'Pending Verification'}
                        )
                      </dd>
                    </div>
                  )}
                </dl>

                {!record.cancellation_eligible && record.status === 'confirmed' && (
                  <InlineAlert tone="warning">
                    Cancellation is unavailable because the configured cutoff (
                    {record.cancellation_cutoff_hours} hour(s) before start) has passed.
                  </InlineAlert>
                )}

                {cancelError && <InlineAlert tone="error">{cancelError}</InlineAlert>}
                {cancelSuccess && <InlineAlert tone="success">{cancelSuccess}</InlineAlert>}

                {record.cancellation_eligible && (
                  <div className="pt-2">
                    <Button variant="danger" onClick={() => setCancelModalOpen(true)}>
                      Cancel Booking
                    </Button>
                  </div>
                )}
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Cancellation Confirmation Modal */}
      <ModalDialog
        open={cancelModalOpen}
        onClose={() => setCancelModalOpen(false)}
        title="Confirm Cancellation"
        role="alertdialog"
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCancelModalOpen(false)}
              disabled={cancelMutation.isPending}
            >
              Keep Booking
            </Button>
            <Button
              variant="danger"
              loading={cancelMutation.isPending}
              onClick={() =>
                record &&
                cancelMutation.mutate({
                  bookingCode: record.booking_code,
                  mobile: verifiedMobile,
                })
              }
            >
              Confirm Cancellation
            </Button>
          </>
        }
      >
        <p className="font-body text-body-md">
          Are you sure you want to cancel booking{' '}
          <strong className="font-mono">{record?.booking_code}</strong>? Your reserved one-hour
          slots will be released immediately.
        </p>
      </ModalDialog>
    </PublicLayout>
  );
}

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { FormField } from '@/components/ui/FormField';
import { Input } from '@/components/ui/Input';
import {
  ErrorState,
  InlineAlert,
  LoadingIndicator,
} from '@/components/ui/StateFeedback';
import { AdminLayout } from '@/layouts/AdminLayout';
import { adminSettingsSchema, type AdminSettingsValues } from '@/schemas/adminSchemas';
import { fetchAdminSettings, updateAdminSettings } from '@/services/adminApi';
import { ApiError } from '@/services/apiClient';
import type { WeekdayKey } from '@/types/admin';

const WEEKDAYS: { key: WeekdayKey; label: string }[] = [
  { key: 'mon', label: 'Mon' },
  { key: 'tue', label: 'Tue' },
  { key: 'wed', label: 'Wed' },
  { key: 'thu', label: 'Thu' },
  { key: 'fri', label: 'Fri' },
  { key: 'sat', label: 'Sat' },
  { key: 'sun', label: 'Sun' },
];

export function AdminSettingsPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const settingsQuery = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: fetchAdminSettings,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
  });

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AdminSettingsValues>({
    resolver: zodResolver(adminSettingsSchema),
    defaultValues: {
      turfName: 'Tecton Turf',
      openingTime: '06:00',
      closingTime: '23:00',
      operatingDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
      tempLockMinutes: 10,
      cancellationCutoffHours: 2,
      hourlyRateInr: 1000,
      advancePercent: 20,
      contactNumber: '',
      venueAddress: '',
    },
  });

  useEffect(() => {
    if (!settingsQuery.data) return;
    reset({
      turfName: settingsQuery.data.turf_name,
      openingTime: settingsQuery.data.opening_time,
      closingTime: settingsQuery.data.closing_time,
      operatingDays: settingsQuery.data.operating_days,
      tempLockMinutes: settingsQuery.data.temp_lock_minutes,
      cancellationCutoffHours: settingsQuery.data.cancellation_cutoff_hours,
      hourlyRateInr: settingsQuery.data.hourly_rate_inr ?? 1000,
      advancePercent: settingsQuery.data.advance_percent ?? 20,
      contactNumber: settingsQuery.data.contact_number,
      venueAddress: settingsQuery.data.venue_address,
    });
  }, [settingsQuery.data, reset]);

  const saveMutation = useMutation({
    mutationFn: updateAdminSettings,
    onSuccess: () => {
      setFeedback({ tone: 'success', text: 'Club settings saved to PostgreSQL.' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'turf'] });
      queryClient.invalidateQueries({ queryKey: ['public', 'availability'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'calendar'] });
    },
    onError: (err) => {
      setFeedback({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save settings.',
      });
    },
  });

  const onSubmit = (values: AdminSettingsValues) => {
    setFeedback(null);
    saveMutation.mutate({
      turf_name: values.turfName,
      opening_time: values.openingTime,
      closing_time: values.closingTime,
      operating_days: values.operatingDays,
      temp_lock_minutes: values.tempLockMinutes,
      cancellation_cutoff_hours: values.cancellationCutoffHours,
      hourly_rate_inr: values.hourlyRateInr,
      advance_percent: values.advancePercent,
      contact_number: values.contactNumber ?? '',
      venue_address: values.venueAddress ?? '',
    });
  };

  return (
    <AdminLayout>
      <div className="max-w-[960px] flex flex-col gap-6">
        <header className="border-b border-boundary-sand pb-5">
          <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
            Club Configuration
          </span>
          <h1 className="font-display text-display-xl-mobile md:text-display-lg uppercase text-on-turf-sage mt-1">
            Turf & Booking Settings.
          </h1>
        </header>

        {feedback && (
          <InlineAlert tone={feedback.tone} onDismiss={() => setFeedback(null)}>
            {feedback.text}
          </InlineAlert>
        )}

        {settingsQuery.isLoading ? (
          <LoadingIndicator label="Loading club settings..." />
        ) : settingsQuery.isError ? (
          <ErrorState
            title="Unable to Load Settings"
            message={
              settingsQuery.error instanceof Error
                ? settingsQuery.error.message
                : 'Failed to retrieve club settings.'
            }
            action={
              <Button variant="secondary" onClick={() => settingsQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-6" noValidate>
            <Card className="p-5 md:p-6 flex flex-col gap-4">
              <h2 className="font-headline text-headline-md uppercase border-b border-boundary-sand pb-3">
                Operating Hours & Days
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="settings-open"
                  label="Opening Time"
                  required
                  error={errors.openingTime?.message}
                >
                  <Input
                    id="settings-open"
                    type="time"
                    step={3600}
                    mono
                    hasError={Boolean(errors.openingTime)}
                    {...register('openingTime')}
                  />
                </FormField>

                <FormField
                  id="settings-close"
                  label="Closing Time"
                  required
                  error={errors.closingTime?.message}
                >
                  <Input
                    id="settings-close"
                    type="time"
                    step={3600}
                    mono
                    hasError={Boolean(errors.closingTime)}
                    {...register('closingTime')}
                  />
                </FormField>
              </div>

              <div className="space-y-1.5">
                <span className="font-label text-label-md uppercase tracking-wider block">
                  Operating Days
                </span>
                <Controller
                  name="operatingDays"
                  control={control}
                  render={({ field }) => (
                    <div className="flex flex-wrap gap-3">
                      {WEEKDAYS.map((day) => {
                        const checked = field.value.includes(day.key);
                        return (
                          <Checkbox
                            key={day.key}
                            id={`day-${day.key}`}
                            label={day.label}
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                field.onChange([...field.value, day.key]);
                              } else {
                                field.onChange(field.value.filter((d) => d !== day.key));
                              }
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                />
                {errors.operatingDays && (
                  <p role="alert" className="font-body text-body-sm font-medium text-cricket-red">
                    {errors.operatingDays.message}
                  </p>
                )}
              </div>
            </Card>

            <Card className="p-5 md:p-6 flex flex-col gap-4">
              <h2 className="font-headline text-headline-md uppercase border-b border-boundary-sand pb-3">
                Booking Configuration
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField id="settings-duration" label="Slot Duration (Fixed)">
                  <Input
                    id="settings-duration"
                    type="text"
                    mono
                    value="1 Hour (60 Minutes)"
                    disabled
                    readOnly
                  />
                </FormField>

                <FormField
                  id="settings-lock"
                  label="Temp Lock Duration (Mins)"
                  required
                  error={errors.tempLockMinutes?.message}
                >
                  <Input
                    id="settings-lock"
                    type="number"
                    min={2}
                    max={30}
                    mono
                    hasError={Boolean(errors.tempLockMinutes)}
                    {...register('tempLockMinutes')}
                  />
                </FormField>

                <FormField
                  id="settings-cutoff"
                  label="Cancellation Cutoff (Hours)"
                  required
                  error={errors.cancellationCutoffHours?.message}
                >
                  <Input
                    id="settings-cutoff"
                    type="number"
                    min={1}
                    max={48}
                    mono
                    hasError={Boolean(errors.cancellationCutoffHours)}
                    {...register('cancellationCutoffHours')}
                  />
                </FormField>
              </div>
            </Card>

            <Card className="p-5 md:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-boundary-sand pb-3">
                <h2 className="font-headline text-headline-md uppercase">
                  Pricing & Advance Deposit
                </h2>
                <span className="font-mono text-mono-sm text-secondary-ink">
                  {settingsQuery.data?.upi_id_configured
                    ? 'UPI ID configured in backend'
                    : 'Set UPI_ID in backend config to enable QR checkout'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="settings-rate"
                  label="Hourly Rate (₹ / Hr)"
                  required
                  hint="Applied per 1-hour slot for guest bookings."
                  error={errors.hourlyRateInr?.message}
                >
                  <Input
                    id="settings-rate"
                    type="number"
                    min={0}
                    max={50000}
                    mono
                    hasError={Boolean(errors.hourlyRateInr)}
                    {...register('hourlyRateInr')}
                  />
                </FormField>

                <FormField
                  id="settings-advance-pct"
                  label="Advance Deposit (%)"
                  required
                  hint="Percentage collected upfront via UPI QR (default 20%)."
                  error={errors.advancePercent?.message}
                >
                  <Input
                    id="settings-advance-pct"
                    type="number"
                    min={0}
                    max={100}
                    mono
                    hasError={Boolean(errors.advancePercent)}
                    {...register('advancePercent')}
                  />
                </FormField>
              </div>
            </Card>

            <Card className="p-5 md:p-6 flex flex-col gap-4">
              <h2 className="font-headline text-headline-md uppercase border-b border-boundary-sand pb-3">
                Turf Details
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  id="settings-name"
                  label="Turf Name"
                  required
                  error={errors.turfName?.message}
                >
                  <Input
                    id="settings-name"
                    type="text"
                    hasError={Boolean(errors.turfName)}
                    {...register('turfName')}
                  />
                </FormField>

                <FormField
                  id="settings-contact"
                  label="Contact Number"
                  error={errors.contactNumber?.message}
                >
                  <Input
                    id="settings-contact"
                    type="tel"
                    mono
                    placeholder="[Enter Club Phone Number]"
                    hasError={Boolean(errors.contactNumber)}
                    {...register('contactNumber')}
                  />
                </FormField>
              </div>

              <FormField
                id="settings-address"
                label="Venue Address"
                error={errors.venueAddress?.message}
              >
                <Input
                  id="settings-address"
                  type="text"
                  placeholder="[Enter Street Address, Locality, City, PIN]"
                  hasError={Boolean(errors.venueAddress)}
                  {...register('venueAddress')}
                />
              </FormField>
            </Card>

            <div className="flex justify-end">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={saveMutation.isPending}
                className="w-full sm:w-auto"
              >
                Save Settings
              </Button>
            </div>
          </form>
        )}
      </div>
    </AdminLayout>
  );
}

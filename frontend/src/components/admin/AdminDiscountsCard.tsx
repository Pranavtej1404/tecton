import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Percent, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { InlineAlert } from '@/components/ui/StateFeedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  createAdminDiscount,
  deleteAdminDiscount,
  updateAdminDiscountStatus,
} from '@/services/adminApi';
import { ApiError } from '@/services/apiClient';
import type { AdminDiscountItem } from '@/types/admin';
import { formatDisplayDate, todayIsoKolkata } from '@/utils/slots';

interface AdminDiscountsCardProps {
  discounts: AdminDiscountItem[];
}

const HOUR_OPTIONS = Array.from({ length: 25 }, (_, hr) => ({
  value: hr,
  label: `${hr < 10 ? '0' : ''}${hr}:00`,
}));

/** Admin Dashboard panel to schedule percentage discounts over a date range and optional hour window. */
export function AdminDiscountsCard({ discounts }: AdminDiscountsCardProps) {
  const queryClient = useQueryClient();
  const todayIso = useMemo(() => todayIsoKolkata(), []);

  const [name, setName] = useState('');
  const [discountPercent, setDiscountPercent] = useState('20');
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(todayIso);
  const [allDay, setAllDay] = useState(true);
  const [startHour, setStartHour] = useState('12');
  const [endHour, setEndHour] = useState('16');
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const invalidateDiscountQueries = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
    queryClient.invalidateQueries({ queryKey: ['admin', 'discounts'] });
    queryClient.invalidateQueries({ queryKey: ['public', 'turf'] });
    queryClient.invalidateQueries({ queryKey: ['public', 'availability'] });
  };

  const createMutation = useMutation({
    mutationFn: createAdminDiscount,
    onSuccess: (created) => {
      setName('');
      setNotice({
        tone: 'success',
        text: `Added ${created.discount_percent}% OFF discount "${created.name}" (${formatDisplayDate(created.start_date)} – ${formatDisplayDate(created.end_date)} · ${created.time_window_label}).`,
      });
      invalidateDiscountQueries();
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save discount.',
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ id, nextActive }: { id: string; nextActive: boolean }) =>
      updateAdminDiscountStatus(id, nextActive),
    onSuccess: (updated) => {
      setNotice({
        tone: 'success',
        text: `${updated.is_active ? 'Activated' : 'Paused'} discount "${updated.name}".`,
      });
      invalidateDiscountQueries();
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to update discount.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAdminDiscount,
    onSuccess: () => {
      setNotice({ tone: 'success', text: 'Deleted discount.' });
      invalidateDiscountQueries();
    },
    onError: (err) => {
      setNotice({
        tone: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to delete discount.',
      });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const cleanName = name.trim();
    const pct = Number(discountPercent);

    if (cleanName.length < 2) {
      setNotice({ tone: 'error', text: 'Enter a short offer name (at least 2 characters).' });
      return;
    }
    if (!Number.isInteger(pct) || pct < 1 || pct > 100) {
      setNotice({ tone: 'error', text: 'Discount percentage must be a whole number from 1 to 100.' });
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setNotice({ tone: 'error', text: 'End date must be on or after start date.' });
      return;
    }

    const parsedStartHour = allDay ? null : Number(startHour);
    const parsedEndHour = allDay ? null : Number(endHour);
    if (!allDay && (parsedStartHour === null || parsedEndHour === null || parsedEndHour <= parsedStartHour)) {
      setNotice({ tone: 'error', text: 'Discount end hour must be later than start hour.' });
      return;
    }

    createMutation.mutate({
      name: cleanName,
      discount_percent: pct,
      start_date: startDate,
      end_date: endDate,
      start_hour: parsedStartHour,
      end_hour: parsedEndHour,
      is_active: true,
    });
  };

  const isBusy =
    createMutation.isPending || toggleMutation.isPending || deleteMutation.isPending;

  return (
    <Card className="overflow-hidden border border-boundary-sand">
      <header className="px-5 md:px-6 py-4 bg-muted-beige border-b border-boundary-sand flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Percent className="w-4 h-4 text-cricket-red" aria-hidden="true" />
          <div>
            <h2 className="font-headline text-headline-sm md:text-headline-md uppercase text-deep-pitch">
              Scheduled Discounts &amp; Offers
            </h2>
            <p className="font-body text-body-sm text-secondary-ink">
              Discounts display automatically on the client booking screen and reduce slot prices
              plus the 20% advance.
            </p>
          </div>
        </div>
        <StatusBadge
          tone="confirmed"
          label={`${discounts.filter((d) => d.is_active).length} Active`}
        />
      </header>

      <div className="p-5 md:p-6 flex flex-col gap-5">
        {notice && (
          <InlineAlert tone={notice.tone} onDismiss={() => setNotice(null)}>
            {notice.text}
          </InlineAlert>
        )}

        <form onSubmit={handleSubmit} className="bg-warm-beige border border-boundary-sand rounded-sm p-4 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-4 flex flex-col gap-1">
              <label
                htmlFor="discount-name"
                className="font-label text-label-sm uppercase text-secondary-ink"
              >
                Offer Title
              </label>
              <Input
                id="discount-name"
                type="text"
                placeholder="e.g. Launch Offer"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="lg:col-span-2 flex flex-col gap-1">
              <label
                htmlFor="discount-percent"
                className="font-label text-label-sm uppercase text-secondary-ink"
              >
                Discount (%)
              </label>
              <Input
                id="discount-percent"
                type="number"
                min={1}
                max={100}
                mono
                value={discountPercent}
                onChange={(e) => setDiscountPercent(e.target.value)}
              />
            </div>

            <div className="lg:col-span-3 flex flex-col gap-1">
              <label
                htmlFor="discount-start-date"
                className="font-label text-label-sm uppercase text-secondary-ink"
              >
                Start Date
              </label>
              <Input
                id="discount-start-date"
                type="date"
                mono
                value={startDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setStartDate(val);
                  if (endDate < val) setEndDate(val);
                }}
              />
            </div>

            <div className="lg:col-span-3 flex flex-col gap-1">
              <label
                htmlFor="discount-end-date"
                className="font-label text-label-sm uppercase text-secondary-ink"
              >
                End Date
              </label>
              <Input
                id="discount-end-date"
                type="date"
                mono
                min={startDate}
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-boundary-sand">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 font-label text-label-sm uppercase text-deep-pitch cursor-pointer">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="w-4 h-4 accent-deep-pitch"
                />
                All Day
              </label>

              {!allDay && (
                <div className="flex items-center gap-2">
                  <Select
                    aria-label="Discount start hour"
                    value={startHour}
                    onChange={(e) => setStartHour(e.target.value)}
                    className="w-28"
                  >
                    {HOUR_OPTIONS.slice(0, 24).map((opt) => (
                      <option key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                  <span className="font-mono text-mono-sm text-secondary-ink">to</span>
                  <Select
                    aria-label="Discount end hour"
                    value={endHour}
                    onChange={(e) => setEndHour(e.target.value)}
                    className="w-28"
                  >
                    {HOUR_OPTIONS.slice(1).map((opt) => (
                      <option key={opt.value} value={String(opt.value)}>
                        {opt.label}
                      </option>
                    ))}
                  </Select>
                </div>
              )}
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              loading={createMutation.isPending}
              disabled={isBusy}
              leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Discount
            </Button>
          </div>
        </form>

        {discounts.length === 0 ? (
          <p className="font-body text-body-sm text-secondary-ink">
            No scheduled discounts yet. Create an offer above to automatically discount matching slots.
          </p>
        ) : (
          <div className="divide-y divide-boundary-sand border border-boundary-sand rounded-sm">
            {discounts.map((disc) => (
              <div
                key={disc.id}
                className="p-3.5 md:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-muted-beige/40"
              >
                <div className="flex flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-headline text-headline-sm uppercase text-deep-pitch">
                      {disc.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-sm bg-cricket-red text-on-cricket-red font-mono text-mono-sm font-bold">
                      {disc.discount_percent}% OFF
                    </span>
                    <StatusBadge
                      tone={disc.is_active ? 'confirmed' : 'neutral'}
                      label={disc.is_active ? 'Active' : 'Paused'}
                    />
                  </div>
                  <div className="font-mono text-mono-sm text-secondary-ink">
                    {formatDisplayDate(disc.start_date)} – {formatDisplayDate(disc.end_date)} ·{' '}
                    {disc.time_window_label}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    disabled={isBusy}
                    onClick={() =>
                      toggleMutation.mutate({ id: disc.id, nextActive: !disc.is_active })
                    }
                  >
                    {disc.is_active ? 'Pause' : 'Activate'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={isBusy}
                    aria-label={`Delete discount ${disc.name}`}
                    leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                    onClick={() => deleteMutation.mutate(disc.id)}
                  >
                    Delete
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Card>
  );
}

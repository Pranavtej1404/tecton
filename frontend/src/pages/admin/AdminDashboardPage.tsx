import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { ActiveTempLocksCard } from '@/components/admin/ActiveTempLocksCard';
import { AdminDiscountsCard } from '@/components/admin/AdminDiscountsCard';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, ErrorState, InlineAlert, LoadingIndicator } from '@/components/ui/StateFeedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useReleaseTempLock } from '@/hooks/useReleaseTempLock';
import { AdminLayout } from '@/layouts/AdminLayout';
import { fetchAdminDashboard } from '@/services/adminApi';
import { formatDisplayDate } from '@/utils/slots';

export function AdminDashboardPage() {
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );
  const { releasingLockId, releaseLock } = useReleaseTempLock(setFeedback);

  const dashboardQuery = useQuery({
    queryKey: ['admin', 'dashboard'],
    queryFn: fetchAdminDashboard,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchOnWindowFocus: true,
    refetchInterval: 15_000,
  });

  return (
    <AdminLayout>
      <div className="max-w-[1160px] flex flex-col gap-6 md:gap-8">
        <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-boundary-sand pb-5">
          <div>
            <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
              Operational Summary{' '}
              {dashboardQuery.data ? `· ${formatDisplayDate(dashboardQuery.data.date)}` : ''}
            </span>
            <h1 className="font-display text-display-xl-mobile md:text-display-lg uppercase text-on-turf-sage mt-1">
              Operational Overview
            </h1>
          </div>
          <span className="font-label text-label-sm uppercase px-3 py-1.5 bg-moss-grey text-on-moss-grey rounded-sm border border-boundary-sand w-fit">
            Live Club Operations
          </span>
        </header>

        {dashboardQuery.isLoading ? (
          <LoadingIndicator label="Loading operational overview..." />
        ) : dashboardQuery.isError || !dashboardQuery.data ? (
          <ErrorState
            title="Unable to Load Dashboard"
            message={
              dashboardQuery.error instanceof Error
                ? dashboardQuery.error.message
                : 'Failed to retrieve operational overview.'
            }
            action={
              <Button variant="secondary" onClick={() => dashboardQuery.refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <>
            {/* 6 Operational KPI Cards */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 md:gap-4">
              {[
                {
                  label: "Today's Bookings",
                  value: dashboardQuery.data.todays_bookings_count,
                  variant: 'warm-beige' as const,
                  accent: 'text-deep-pitch',
                },
                {
                  label: 'Upcoming Bookings',
                  value: dashboardQuery.data.upcoming_bookings_count,
                  variant: 'warm-beige' as const,
                  accent: 'text-deep-pitch',
                },
                {
                  label: 'Available Slots',
                  value: dashboardQuery.data.available_slots_count,
                  variant: 'warm-beige' as const,
                  accent: 'text-deep-pitch',
                },
                {
                  label: 'Temp Locked',
                  value: dashboardQuery.data.temp_locked_slots_count ?? 0,
                  variant: 'warm-beige' as const,
                  accent: 'text-on-pitch-ochre',
                },
                {
                  label: 'Admin-Blocked',
                  value: dashboardQuery.data.blocked_slots_count,
                  variant: 'moss-grey' as const,
                  accent: 'text-on-moss-grey',
                },
                {
                  label: 'Cancelled Today',
                  value: dashboardQuery.data.cancelled_today_count,
                  variant: 'warm-beige' as const,
                  accent: 'text-cricket-red',
                },
              ].map((kpi) => (
                <Card key={kpi.label} variant={kpi.variant} className="p-4 md:p-5 flex flex-col gap-1">
                  <span className="font-label text-label-sm uppercase text-secondary-ink">
                    {kpi.label}
                  </span>
                  <span
                    className={`font-display text-display-lg-mobile md:text-display-lg tabular-nums ${kpi.accent}`}
                  >
                    {kpi.value}
                  </span>
                </Card>
              ))}
            </section>

            {feedback && (
              <InlineAlert tone={feedback.tone} onDismiss={() => setFeedback(null)}>
                {feedback.text}
              </InlineAlert>
            )}

            <ActiveTempLocksCard
              locks={dashboardQuery.data.active_locks ?? []}
              onReleaseLock={releaseLock}
              releasingLockId={releasingLockId}
            />

            <AdminDiscountsCard discounts={dashboardQuery.data.discounts ?? []} />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8 items-start">
              {/* Today's Schedule */}
              <Card className="lg:col-span-8 overflow-hidden">
                <header className="px-5 md:px-6 py-4 bg-muted-beige border-b border-boundary-sand flex items-center justify-between gap-3">
                  <h2 className="font-headline text-headline-sm md:text-headline-md uppercase">
                    Today's Confirmed Schedule
                  </h2>
                  <Link
                    to="/admin/calendar"
                    className="font-label text-label-sm md:text-label-md uppercase text-deep-pitch underline underline-offset-4 shrink-0"
                  >
                    Open Calendar
                  </Link>
                </header>

                {dashboardQuery.data.todays_schedule.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      title="No Bookings Scheduled Today"
                      description="Confirmed bookings for today will appear here."
                    />
                  </div>
                ) : (
                  <>
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-boundary-sand bg-muted-beige/60">
                            <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                              Time
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                              Booking ID
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                              Customer
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                              Duration
                            </th>
                            <th className="px-5 py-3 font-label text-label-sm uppercase text-secondary-ink">
                              Status
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-boundary-sand">
                          {dashboardQuery.data.todays_schedule.map((b) => (
                            <tr key={b.id}>
                              <td className="px-5 py-3.5 font-mono text-mono-md tabular-nums">
                                {b.start_time} – {b.end_time}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-mono-md font-medium">
                                {b.booking_code}
                              </td>
                              <td className="px-5 py-3.5 font-body text-body-md">
                                {b.customer_name}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-mono-sm">
                                {b.slot_count === 1 ? '1 Hour' : `${b.slot_count} Hours`}
                              </td>
                              <td className="px-5 py-3.5">
                                <StatusBadge tone={b.status} />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="md:hidden divide-y divide-boundary-sand px-4">
                      {dashboardQuery.data.todays_schedule.map((b) => (
                        <div key={b.id} className="py-3 flex justify-between items-center gap-3">
                          <div>
                            <div className="font-mono text-mono-sm font-medium">
                              {b.start_time} – {b.end_time}
                            </div>
                            <div className="font-body text-body-sm text-secondary-ink">
                              {b.booking_code} · {b.customer_name}
                            </div>
                          </div>
                          <StatusBadge tone={b.status} />
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Card>

              {/* Recent Activity */}
              <Card className="lg:col-span-4 overflow-hidden">
                <header className="px-5 md:px-6 py-4 bg-muted-beige border-b border-boundary-sand">
                  <h2 className="font-headline text-headline-sm md:text-headline-md uppercase">
                    Recent Activity
                  </h2>
                </header>
                {dashboardQuery.data.recent_activity.length === 0 ? (
                  <div className="p-5 font-body text-body-sm text-secondary-ink">
                    No administrative activity recorded yet.
                  </div>
                ) : (
                  <ul className="divide-y divide-boundary-sand">
                    {dashboardQuery.data.recent_activity.map((item) => (
                      <li key={item.id} className="p-4 flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-sm uppercase text-deep-pitch">
                            {item.action.replace(/_/g, ' ')}
                          </span>
                          <span className="font-mono text-mono-sm text-secondary-ink">
                            {new Date(item.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        <p className="font-body text-body-sm">
                          <strong className="font-mono">{item.entity_id}</strong> ({item.entity_type})
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

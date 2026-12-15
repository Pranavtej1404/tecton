import { env } from '@/config/env';
import { ApiError, apiRequest, getAdminAccessToken } from '@/services/apiClient';
import type {
  AdminBookingItem,
  AdminCalendarResponse,
  AdminDashboardResponse,
  AdminDiscountItem,
  AdminLoginResponse,
  AdminSettingsResponse,
  AdminTempLockItem,
  AdminUser,
  WeekdayKey,
} from '@/types/admin';
import type { BookingSource, BookingStatus } from '@/types/booking';

export interface AdminBookingsFilterParams {
  search?: string;
  date?: string;
  status?: 'all' | BookingStatus;
  source?: 'all' | BookingSource;
}

function buildBookingQueryString(filters: AdminBookingsFilterParams): string {
  const params = new URLSearchParams();
  if (filters.search?.trim()) params.set('search', filters.search.trim());
  if (filters.date) params.set('date', filters.date);
  if (filters.status && filters.status !== 'all') params.set('status', filters.status);
  if (filters.source && filters.source !== 'all') params.set('source', filters.source);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export function adminLogin(payload: {
  identifier: string;
  password: string;
}): Promise<AdminLoginResponse> {
  return apiRequest<AdminLoginResponse>('/admin/auth/login', {
    method: 'POST',
    body: payload,
  });
}

export function adminLogout(): Promise<{ status: string }> {
  return apiRequest<{ status: string }>('/admin/auth/logout', { method: 'POST' });
}

export function fetchAdminMe(): Promise<AdminUser> {
  return apiRequest<AdminUser>('/admin/auth/me');
}

export function fetchAdminDashboard(): Promise<AdminDashboardResponse> {
  return apiRequest<AdminDashboardResponse>('/admin/dashboard');
}

export function fetchAdminBookings(
  filters: AdminBookingsFilterParams = {},
): Promise<AdminBookingItem[]> {
  return apiRequest<AdminBookingItem[]>(`/admin/bookings${buildBookingQueryString(filters)}`);
}

export function createAdminManualBooking(payload: {
  customer_name?: string;
  mobile_number: string;
  date: string;
  hours: number[];
}): Promise<AdminBookingItem> {
  return apiRequest<AdminBookingItem>('/admin/bookings/manual', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminBookingStatus(
  idOrCode: string,
  payload: { status: BookingStatus; reason?: string },
): Promise<AdminBookingItem> {
  return apiRequest<AdminBookingItem>(
    `/admin/bookings/${encodeURIComponent(idOrCode)}/status`,
    {
      method: 'PATCH',
      body: payload,
    },
  );
}

export function cancelAdminBooking(
  idOrCode: string,
  payload: { reason?: string; override_cutoff?: boolean },
): Promise<AdminBookingItem> {
  return apiRequest<AdminBookingItem>(
    `/admin/bookings/${encodeURIComponent(idOrCode)}/cancel`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export function releaseAdminBookingSlots(
  idOrCode: string,
  payload: { reason?: string } = {},
): Promise<AdminBookingItem> {
  return apiRequest<AdminBookingItem>(
    `/admin/bookings/${encodeURIComponent(idOrCode)}/release-slots`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export function verifyAdminBookingPayment(
  idOrCode: string,
  payload: { decision: 'verify' | 'reject'; note?: string },
): Promise<AdminBookingItem> {
  return apiRequest<AdminBookingItem>(
    `/admin/bookings/${encodeURIComponent(idOrCode)}/verify-payment`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

export async function downloadAdminBookingsCsv(
  filters: AdminBookingsFilterParams = {},
): Promise<void> {
  const url = `${env.apiBaseUrl}/admin/bookings/export.csv${buildBookingQueryString(filters)}`;
  const adminToken = getAdminAccessToken();
  const response = await fetch(url, {
    credentials: 'include',
    headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : undefined,
  });
  if (!response.ok) {
    throw new ApiError('Failed to export bookings CSV.', response.status);
  }
  const csvText = await response.text();
  const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'tecton-turf-bookings.csv';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}

export function fetchAdminCalendar(date: string): Promise<AdminCalendarResponse> {
  return apiRequest<AdminCalendarResponse>(
    `/admin/calendar?date=${encodeURIComponent(date)}`,
  );
}

export function blockAdminSlots(payload: {
  date: string;
  end_date?: string;
  hours: number[];
  reason?: string;
}): Promise<{ date: string; end_date?: string; blocked_hours: number[] }> {
  return apiRequest<{ date: string; end_date?: string; blocked_hours: number[] }>(
    '/admin/calendar/block',
    {
      method: 'POST',
      body: payload,
    },
  );
}

export function unblockAdminSlots(payload: {
  date: string;
  end_date?: string;
  hours: number[];
}): Promise<{ date: string; end_date?: string; unblocked_hours: number[] }> {
  return apiRequest<{ date: string; end_date?: string; unblocked_hours: number[] }>(
    '/admin/calendar/unblock',
    {
      method: 'POST',
      body: payload,
    },
  );
}

export function fetchAdminTempLocks(): Promise<AdminTempLockItem[]> {
  return apiRequest<AdminTempLockItem[]>('/admin/bookings/locks');
}

export function fetchAdminTempLockHistory(search?: string): Promise<AdminTempLockItem[]> {
  const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
  return apiRequest<AdminTempLockItem[]>(`/admin/bookings/locks/history${qs}`);
}

export function releaseAdminTempLock(lockGroupId: string): Promise<{
  lock_group_id: string;
  date: string;
  released_hours: number[];
  payment_ref: string | null;
}> {
  return apiRequest<{
    lock_group_id: string;
    date: string;
    released_hours: number[];
    payment_ref: string | null;
  }>(`/admin/bookings/locks/${encodeURIComponent(lockGroupId)}/release`, {
    method: 'POST',
  });
}

export function fetchAdminDiscounts(): Promise<AdminDiscountItem[]> {
  return apiRequest<AdminDiscountItem[]>('/admin/discounts');
}

export function createAdminDiscount(payload: {
  name: string;
  discount_percent: number;
  start_date: string;
  end_date: string;
  start_hour?: number | null;
  end_hour?: number | null;
  is_active?: boolean;
}): Promise<AdminDiscountItem> {
  return apiRequest<AdminDiscountItem>('/admin/discounts', {
    method: 'POST',
    body: payload,
  });
}

export function updateAdminDiscountStatus(
  discountId: string,
  isActive: boolean,
): Promise<AdminDiscountItem> {
  return apiRequest<AdminDiscountItem>(
    `/admin/discounts/${encodeURIComponent(discountId)}`,
    {
      method: 'PATCH',
      body: { is_active: isActive },
    },
  );
}

export function deleteAdminDiscount(discountId: string): Promise<void> {
  return apiRequest<void>(`/admin/discounts/${encodeURIComponent(discountId)}`, {
    method: 'DELETE',
  });
}

export function fetchAdminSettings(): Promise<AdminSettingsResponse> {
  return apiRequest<AdminSettingsResponse>('/admin/settings');
}

export function updateAdminSettings(payload: {
  turf_name: string;
  venue_address: string;
  contact_number: string;
  opening_time: string;
  closing_time: string;
  operating_days: WeekdayKey[];
  temp_lock_minutes: number;
  cancellation_cutoff_hours: number;
  hourly_rate_inr?: number;
  advance_percent?: number;
}): Promise<AdminSettingsResponse> {
  return apiRequest<AdminSettingsResponse>('/admin/settings', {
    method: 'PUT',
    body: payload,
  });
}

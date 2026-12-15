import type { BookingSource, BookingStatus, SlotState } from '@/types/booking';

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface AdminUser {
  id: string;
  username: string;
  email: string | null;
  full_name: string;
  is_active: boolean;
}

export interface AdminLoginResponse {
  admin: AdminUser;
  expires_at: string;
  access_token?: string;
  token_type?: string;
}

export interface AdminBookingItem {
  id: string;
  booking_code: string;
  customer_name: string;
  mobile_number: string;
  date: string;
  start_hour: number;
  end_hour: number;
  start_time: string;
  end_time: string;
  slot_count: number;
  status: BookingStatus;
  source: BookingSource;
  slots_active?: boolean;
  payment_status?: string;
  payment_provider?: string | null;
  payment_ref?: string | null;
  utr_number?: string | null;
  original_amount_inr?: number;
  discount_percent?: number;
  discount_amount_inr?: number;
  discount_label?: string | null;
  total_amount_inr?: number;
  advance_amount_inr?: number;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  created_at: string;
}

export interface AdminActivityItem {
  id: string;
  action: string;
  entity_type: string;
  entity_id: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface AdminTempLockItem {
  lock_group_id: string;
  payment_ref: string | null;
  customer_name?: string | null;
  mobile_number?: string | null;
  date: string;
  start_hour: number;
  end_hour: number;
  start_time: string;
  end_time: string;
  slot_count: number;
  original_amount_inr?: number;
  discount_percent?: number;
  discount_amount_inr?: number;
  discount_label?: string | null;
  total_amount_inr: number;
  advance_amount_inr: number;
  status?: 'active' | 'expired' | 'released';
  expires_at: string;
  released_at?: string | null;
  created_at: string;
}

export interface AdminDiscountItem {
  id: string;
  name: string;
  discount_percent: number;
  start_date: string;
  end_date: string;
  start_hour?: number | null;
  end_hour?: number | null;
  time_window_label: string;
  is_active: boolean;
  created_at: string;
}

export interface AdminDashboardResponse {
  date: string;
  todays_bookings_count: number;
  upcoming_bookings_count: number;
  available_slots_count: number;
  blocked_slots_count: number;
  cancelled_today_count: number;
  temp_locked_slots_count?: number;
  todays_schedule: AdminBookingItem[];
  active_locks?: AdminTempLockItem[];
  discounts?: AdminDiscountItem[];
  recent_activity: AdminActivityItem[];
}

export interface AdminCalendarResponse {
  date: string;
  is_operating_day: boolean;
  slots: Array<{
    hour: number;
    label: string;
    state: Exclude<SlotState, 'selected'>;
    booking_code: string | null;
    customer_name: string | null;
    lock_group_id?: string | null;
    payment_ref?: string | null;
    expires_at?: string | null;
    note: string;
  }>;
}

export interface AdminSettingsResponse {
  turf_name: string;
  venue_address: string;
  contact_number: string;
  opening_time: string;
  closing_time: string;
  operating_days: WeekdayKey[];
  slot_duration_minutes: 60;
  temp_lock_minutes: number;
  cancellation_cutoff_hours: number;
  hourly_rate_inr?: number;
  advance_percent?: number;
  upi_id_configured?: boolean;
  surface_spec: string;
  turf_dimensions: string;
  facility_notes: Record<string, string>;
  updated_at: string;
}

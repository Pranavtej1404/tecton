export type SlotState = 'available' | 'selected' | 'booked' | 'locked' | 'blocked' | 'cancelled_open';

export type BookingStatus = 'confirmed' | 'cancelled' | 'completed' | 'expired' | 'no_show';

export type BookingSource = 'online' | 'admin_manual';

export interface HourlySlot {
  hour: number;
  label: string;
  state: SlotState;
  isPast?: boolean;
  isSelectable?: boolean;
  note?: string;
  bookingCode?: string;
  customerName?: string;
  basePriceInr?: number;
  discountPercent?: number;
  effectivePriceInr?: number;
  discountLabel?: string | null;
}

export interface PublicDiscountItem {
  id: string;
  name: string;
  discount_percent: number;
  start_date: string;
  end_date: string;
  start_hour?: number | null;
  end_hour?: number | null;
  time_window_label: string;
}

export interface PublicTurfInfo {
  turf_name: string;
  venue_address: string;
  contact_number: string;
  opening_time: string;
  closing_time: string;
  operating_days: string[];
  slot_duration_minutes: number;
  temp_lock_minutes: number;
  cancellation_cutoff_hours: number;
  hourly_rate_inr?: number;
  advance_percent?: number;
  upi_payment_enabled?: boolean;
  active_discounts?: PublicDiscountItem[];
  surface_spec: string;
  turf_dimensions: string;
  facility_notes: Record<string, string>;
  timezone: string;
}

export interface AvailabilityResponse {
  date: string;
  is_operating_day: boolean;
  opening_time: string;
  closing_time: string;
  slot_duration_minutes: number;
  timezone: string;
  slots: Array<{
    hour: number;
    label: string;
    state: Exclude<SlotState, 'selected'>;
    is_past: boolean;
    is_selectable: boolean;
    base_price_inr?: number;
    discount_percent?: number;
    effective_price_inr?: number;
    discount_label?: string | null;
  }>;
}

export interface SlotLockResponse {
  lock_group_id: string;
  lock_token: string;
  date: string;
  hours: number[];
  expires_at: string;
  ttl_seconds: number;
  customer_name?: string | null;
  mobile_number?: string | null;
  hourly_rate_inr?: number;
  original_amount_inr?: number;
  discount_percent?: number;
  discount_amount_inr?: number;
  discount_label?: string | null;
  total_amount_inr?: number;
  advance_percent?: number;
  advance_amount_inr?: number;
  payment_ref?: string;
  upi_id?: string;
  upi_payee_name?: string;
  upi_uri?: string;
}

export interface PublicBookingResponse {
  booking_code: string;
  customer_name: string;
  masked_mobile: string;
  date: string;
  start_time: string;
  end_time: string;
  duration_label: string;
  slot_count: number;
  status: BookingStatus;
  cancellation_eligible: boolean;
  cancellation_cutoff_hours: number;
  eligibility_reason: string;
  original_amount_inr?: number;
  discount_percent?: number;
  discount_amount_inr?: number;
  discount_label?: string | null;
  total_amount_inr?: number;
  advance_amount_inr?: number;
  balance_amount_inr?: number;
  payment_status?: string;
  payment_ref?: string | null;
  utr_number?: string | null;
}

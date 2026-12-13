import { apiRequest } from '@/services/apiClient';
import type {
  AvailabilityResponse,
  PublicBookingResponse,
  PublicTurfInfo,
  SlotLockResponse,
} from '@/types/booking';

export function fetchPublicTurf(): Promise<PublicTurfInfo> {
  return apiRequest<PublicTurfInfo>('/public/turf');
}

export function fetchSlotAvailability(date: string): Promise<AvailabilityResponse> {
  return apiRequest<AvailabilityResponse>(
    `/public/slots/availability?date=${encodeURIComponent(date)}`,
  );
}

export function createSlotLock(payload: {
  date: string;
  hours: number[];
  customer_name?: string;
  mobile_number?: string;
}): Promise<SlotLockResponse> {
  return apiRequest<SlotLockResponse>('/public/slots/locks', {
    method: 'POST',
    body: payload,
  });
}

export function releaseSlotLock(lockGroupId: string, lockToken: string): Promise<void> {
  return apiRequest<void>(`/public/slots/locks/${encodeURIComponent(lockGroupId)}`, {
    method: 'DELETE',
    body: { lock_token: lockToken },
  });
}

export function createPublicBooking(payload: {
  lock_group_id: string;
  lock_token: string;
  customer_name?: string;
  mobile_number: string;
  utr_number?: string;
}): Promise<PublicBookingResponse> {
  return apiRequest<PublicBookingResponse>('/public/bookings', {
    method: 'POST',
    body: payload,
  });
}

export function fetchBookingConfirmation(bookingCode: string): Promise<PublicBookingResponse> {
  return apiRequest<PublicBookingResponse>(
    `/public/bookings/${encodeURIComponent(bookingCode)}`,
  );
}

export function lookupPublicBooking(payload: {
  booking_code: string;
  mobile_number: string;
}): Promise<PublicBookingResponse> {
  return apiRequest<PublicBookingResponse>('/public/bookings/lookup', {
    method: 'POST',
    body: payload,
  });
}

export function cancelPublicBooking(
  bookingCode: string,
  payload: { mobile_number: string; reason?: string },
): Promise<PublicBookingResponse> {
  return apiRequest<PublicBookingResponse>(
    `/public/bookings/${encodeURIComponent(bookingCode)}/cancel`,
    {
      method: 'POST',
      body: payload,
    },
  );
}

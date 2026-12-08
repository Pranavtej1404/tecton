from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


SlotStateLiteral = Literal["available", "booked", "locked", "blocked", "cancelled_open"]
BookingStatusLiteral = Literal["confirmed", "cancelled", "completed", "expired", "no_show"]
BookingSourceLiteral = Literal["online", "admin_manual"]


class PublicTurfResponse(BaseModel):
    turf_name: str
    venue_address: str
    contact_number: str
    opening_time: str
    closing_time: str
    operating_days: list[str]
    slot_duration_minutes: int
    temp_lock_minutes: int
    cancellation_cutoff_hours: int
    surface_spec: str
    turf_dimensions: str
    facility_notes: dict[str, str]
    timezone: str


class PublicSlotItem(BaseModel):
    hour: int
    label: str
    state: SlotStateLiteral
    is_past: bool = False
    is_selectable: bool


class AvailabilityResponse(BaseModel):
    date: date
    is_operating_day: bool
    opening_time: str
    closing_time: str
    slot_duration_minutes: int
    timezone: str
    slots: list[PublicSlotItem]


class CreateLockRequest(BaseModel):
    date: date
    hours: list[int] = Field(..., min_length=1, max_length=18)


class LockResponse(BaseModel):
    lock_group_id: str
    lock_token: str
    date: date
    hours: list[int]
    expires_at: datetime
    ttl_seconds: int


class ReleaseLockRequest(BaseModel):
    lock_token: str = Field(..., min_length=8)


class CreateBookingRequest(BaseModel):
    lock_group_id: str
    lock_token: str = Field(..., min_length=8)
    customer_name: str | None = Field(default=None, max_length=120)
    mobile_number: str = Field(..., min_length=10, max_length=15)


class PublicBookingResponse(BaseModel):
    booking_code: str
    customer_name: str
    masked_mobile: str
    date: date
    start_time: str
    end_time: str
    duration_label: str
    slot_count: int
    status: BookingStatusLiteral
    cancellation_eligible: bool
    cancellation_cutoff_hours: int
    eligibility_reason: str


class BookingLookupRequest(BaseModel):
    booking_code: str = Field(..., min_length=4, max_length=32)
    mobile_number: str = Field(..., min_length=10, max_length=15)


class CustomerCancelRequest(BaseModel):
    mobile_number: str = Field(..., min_length=10, max_length=15)
    reason: str | None = Field(default=None, max_length=255)

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field


SlotStateLiteral = Literal["available", "booked", "locked", "blocked", "cancelled_open"]
BookingStatusLiteral = Literal["confirmed", "cancelled", "completed", "expired", "no_show"]
BookingSourceLiteral = Literal["online", "admin_manual"]


class PublicDiscountItem(BaseModel):
    id: str
    name: str
    discount_percent: int
    start_date: date
    end_date: date
    start_hour: int | None = None
    end_hour: int | None = None
    time_window_label: str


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
    hourly_rate_inr: int = 1000
    advance_percent: int = 20
    upi_payment_enabled: bool = False
    active_discounts: list[PublicDiscountItem] = Field(default_factory=list)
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
    base_price_inr: int = 1000
    discount_percent: int = 0
    effective_price_inr: int = 1000
    discount_label: str | None = None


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
    customer_name: str | None = Field(default=None, max_length=120)
    mobile_number: str | None = Field(default=None, max_length=15)


class LockResponse(BaseModel):
    lock_group_id: str
    lock_token: str
    date: date
    hours: list[int]
    expires_at: datetime
    ttl_seconds: int
    customer_name: str | None = None
    mobile_number: str | None = None
    hourly_rate_inr: int = 1000
    original_amount_inr: int = 0
    discount_percent: int = 0
    discount_amount_inr: int = 0
    discount_label: str | None = None
    total_amount_inr: int = 0
    advance_percent: int = 20
    advance_amount_inr: int = 0
    payment_ref: str = ""
    upi_id: str = ""
    upi_payee_name: str = ""
    upi_uri: str = ""


class ReleaseLockRequest(BaseModel):
    lock_token: str = Field(..., min_length=8)


class CreateBookingRequest(BaseModel):
    lock_group_id: str
    lock_token: str = Field(..., min_length=8)
    customer_name: str | None = Field(default=None, max_length=120)
    mobile_number: str = Field(..., min_length=10, max_length=15)
    utr_number: str | None = Field(default=None, max_length=64)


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
    original_amount_inr: int = 0
    discount_percent: int = 0
    discount_amount_inr: int = 0
    discount_label: str | None = None
    total_amount_inr: int = 0
    advance_amount_inr: int = 0
    balance_amount_inr: int = 0
    payment_status: str = "not_required"
    payment_ref: str | None = None
    utr_number: str | None = None


class BookingLookupRequest(BaseModel):
    booking_code: str = Field(..., min_length=4, max_length=32)
    mobile_number: str = Field(..., min_length=10, max_length=15)


class CustomerCancelRequest(BaseModel):
    mobile_number: str = Field(..., min_length=10, max_length=15)
    reason: str | None = Field(default=None, max_length=255)

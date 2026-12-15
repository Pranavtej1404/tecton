from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from app.schemas.public import BookingSourceLiteral, BookingStatusLiteral, SlotStateLiteral

WeekdayLiteral = Literal["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


class AdminLoginRequest(BaseModel):
    identifier: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=1, max_length=255)


class AdminUserResponse(BaseModel):
    id: str
    username: str
    email: str | None
    full_name: str
    is_active: bool


class AdminLoginResponse(BaseModel):
    admin: AdminUserResponse
    expires_at: datetime
    access_token: str
    token_type: str = "bearer"


class AdminBookingItem(BaseModel):
    id: str
    booking_code: str
    customer_name: str
    mobile_number: str
    date: date
    start_hour: int
    end_hour: int
    start_time: str
    end_time: str
    slot_count: int
    status: BookingStatusLiteral
    source: BookingSourceLiteral
    slots_active: bool = True
    payment_status: str = "not_required"
    payment_provider: str | None = None
    payment_ref: str | None = None
    utr_number: str | None = None
    original_amount_inr: int = 0
    discount_percent: int = 0
    discount_amount_inr: int = 0
    discount_label: str | None = None
    total_amount_inr: int = 0
    advance_amount_inr: int = 0
    cancellation_reason: str | None = None
    cancelled_at: datetime | None = None
    created_at: datetime


class AdminManualBookingRequest(BaseModel):
    customer_name: str | None = Field(default=None, max_length=120)
    mobile_number: str = Field(..., min_length=10, max_length=15)
    date: date
    hours: list[int] = Field(..., min_length=1, max_length=18)


class AdminStatusUpdateRequest(BaseModel):
    status: BookingStatusLiteral
    reason: str | None = Field(default=None, max_length=255)


class AdminCancelBookingRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=255)
    override_cutoff: bool = True


class AdminReleaseSlotsRequest(BaseModel):
    reason: str | None = Field(default=None, max_length=255)


class AdminVerifyPaymentRequest(BaseModel):
    decision: Literal["verify", "reject"]
    note: str | None = Field(default=None, max_length=255)


class AdminTempLockItem(BaseModel):
    lock_group_id: str
    payment_ref: str | None = None
    customer_name: str | None = None
    mobile_number: str | None = None
    date: date
    start_hour: int
    end_hour: int
    start_time: str
    end_time: str
    slot_count: int
    original_amount_inr: int = 0
    discount_percent: int = 0
    discount_amount_inr: int = 0
    discount_label: str | None = None
    total_amount_inr: int = 0
    advance_amount_inr: int = 0
    status: Literal["active", "expired", "released"] = "active"
    expires_at: datetime
    released_at: datetime | None = None
    created_at: datetime


class AdminCalendarSlotItem(BaseModel):
    hour: int
    label: str
    state: SlotStateLiteral
    booking_code: str | None = None
    customer_name: str | None = None
    lock_group_id: str | None = None
    payment_ref: str | None = None
    expires_at: datetime | None = None
    note: str


class AdminCalendarResponse(BaseModel):
    date: date
    is_operating_day: bool
    slots: list[AdminCalendarSlotItem]


class AdminBlockSlotsRequest(BaseModel):
    date: date
    end_date: date | None = None
    hours: list[int] = Field(..., min_length=1, max_length=24)
    reason: str | None = Field(default=None, max_length=255)

    @field_validator("end_date")
    @classmethod
    def end_date_not_before_start(cls, v: date | None, info) -> date | None:
        start = info.data.get("date")
        if v is not None and start is not None and v < start:
            raise ValueError("End date cannot be earlier than start date.")
        return v


class AdminActivityResponse(BaseModel):
    id: str
    action: str
    entity_type: str
    entity_id: str
    metadata: dict[str, Any]
    created_at: datetime


class AdminDiscountItem(BaseModel):
    id: str
    name: str
    discount_percent: int
    start_date: date
    end_date: date
    start_hour: int | None = None
    end_hour: int | None = None
    time_window_label: str
    is_active: bool
    created_at: datetime


class AdminCreateDiscountRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    discount_percent: int = Field(..., ge=1, le=100)
    start_date: date
    end_date: date
    start_hour: int | None = Field(default=None, ge=0, le=23)
    end_hour: int | None = Field(default=None, ge=1, le=24)
    is_active: bool = True

    @field_validator("end_date")
    @classmethod
    def validate_end_date(cls, v: date, info) -> date:
        start = info.data.get("start_date")
        if start is not None and v < start:
            raise ValueError("End date cannot be earlier than start date.")
        return v


class AdminUpdateDiscountStatusRequest(BaseModel):
    is_active: bool


class AdminDashboardResponse(BaseModel):
    date: date
    todays_bookings_count: int
    upcoming_bookings_count: int
    available_slots_count: int
    blocked_slots_count: int
    cancelled_today_count: int
    temp_locked_slots_count: int = 0
    todays_schedule: list[AdminBookingItem]
    active_locks: list[AdminTempLockItem] = Field(default_factory=list)
    discounts: list[AdminDiscountItem] = Field(default_factory=list)
    recent_activity: list[AdminActivityResponse]


class AdminSettingsResponse(BaseModel):
    turf_name: str
    venue_address: str
    contact_number: str
    opening_time: str
    closing_time: str
    operating_days: list[WeekdayLiteral]
    slot_duration_minutes: Literal[60]
    temp_lock_minutes: int
    cancellation_cutoff_hours: int
    hourly_rate_inr: int = 1000
    advance_percent: int = 20
    upi_id_configured: bool = False
    surface_spec: str
    turf_dimensions: str
    facility_notes: dict[str, str]
    updated_at: datetime


class AdminSettingsUpdateRequest(BaseModel):
    turf_name: str = Field(..., min_length=2, max_length=100)
    venue_address: str = Field(default="", max_length=255)
    contact_number: str = Field(default="", max_length=40)
    opening_time: str = Field(..., pattern=r"^\d{2}:00$")
    closing_time: str = Field(..., pattern=r"^\d{2}:00$")
    operating_days: list[WeekdayLiteral] = Field(..., min_length=1)
    temp_lock_minutes: int = Field(..., ge=2, le=30)
    cancellation_cutoff_hours: int = Field(..., ge=1, le=48)
    hourly_rate_inr: int | None = Field(default=None, ge=0, le=50000)
    advance_percent: int | None = Field(default=None, ge=0, le=100)
    surface_spec: str | None = Field(default=None, max_length=120)
    turf_dimensions: str | None = Field(default=None, max_length=80)
    facility_notes: dict[str, str] | None = None

    @field_validator("closing_time")
    @classmethod
    def closing_after_opening(cls, v: str, info) -> str:
        opening = info.data.get("opening_time")
        if opening and v <= opening:
            raise ValueError("Closing time must be later than opening time.")
        return v

from datetime import date, datetime, time, timezone
from zoneinfo import ZoneInfo

from app.core.config import settings

WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def get_app_tz() -> ZoneInfo:
    return ZoneInfo(settings.APP_TIMEZONE)


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def now_local() -> datetime:
    return datetime.now(get_app_tz())


def today_local() -> date:
    return now_local().date()


def weekday_key_for_date(target_date: date) -> str:
    return WEEKDAY_KEYS[target_date.weekday()]


def slot_start_datetime_local(target_date: date, hour: int) -> datetime:
    return datetime.combine(target_date, time(hour=hour, minute=0), tzinfo=get_app_tz())


def is_slot_in_past(target_date: date, hour: int, current_local: datetime | None = None) -> bool:
    ref = current_local or now_local()
    return slot_start_datetime_local(target_date, hour) <= ref


def pad_hour(hour: int) -> str:
    return f"{hour:02d}:00"


def format_hour_range(start_hour: int, end_hour: int) -> str:
    return f"{pad_hour(start_hour)} – {pad_hour(end_hour)}"


def parse_hhmm_hour(hhmm: str) -> int:
    hour_str, minute_str = hhmm.split(":")
    if minute_str != "00":
        raise ValueError("Operating hours must align to whole-hour boundaries (HH:00).")
    return int(hour_str)

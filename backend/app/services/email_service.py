import html
import logging
import time
from datetime import date, datetime

import httpx
from fastapi import BackgroundTasks
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.admin_user import AdminUser
from app.schemas.admin import AdminBookingItem
from app.schemas.public import LockResponse, PublicBookingResponse
from app.utils.time import ensure_utc, format_hour_range, get_app_tz

logger = logging.getLogger(__name__)

RESEND_EMAILS_URL = "https://api.resend.com/emails"
FALLBACK_ADMIN_EMAIL = "npranavtej@gmail.com"


def get_admin_notification_recipients(db: Session) -> list[str]:
    """Resolve recipient email addresses from ADMIN_NOTIFICATION_EMAILS or active DB admins."""
    override = settings.ADMIN_NOTIFICATION_EMAILS.strip()
    if override:
        seen: list[str] = []
        for raw in override.split(","):
            addr = raw.strip().lower()
            if addr and addr not in seen:
                seen.append(addr)
        if seen:
            return seen

    db_emails = db.scalars(
        select(AdminUser.email)
        .where(AdminUser.is_active.is_(True), AdminUser.email.is_not(None))
        .order_by(AdminUser.created_at.asc())
    ).all()
    seen_db: list[str] = []
    for raw in db_emails:
        if not raw:
            continue
        addr = raw.strip().lower()
        if addr and addr not in seen_db:
            seen_db.append(addr)

    return seen_db or [FALLBACK_ADMIN_EMAIL]


def _render_notification_email(
    *,
    title: str,
    subtitle: str,
    badge: str,
    badge_bg: str,
    rows: list[tuple[str, str]],
    action_label: str,
    action_url: str,
) -> tuple[str, str]:
    safe_title = html.escape(title)
    safe_subtitle = html.escape(subtitle)
    safe_badge = html.escape(badge)
    safe_action_label = html.escape(action_label)
    safe_action_url = html.escape(action_url)

    row_html = "".join(
        f'<tr><td style="padding:8px 12px;border-bottom:1px solid #e6dfd1;color:#5c584c;'
        f'font-size:13px;font-weight:600;width:40%;">{html.escape(label)}</td>'
        f'<td style="padding:8px 12px;border-bottom:1px solid #e6dfd1;color:#14281d;'
        f'font-size:13px;font-family:Consolas,monospace;">{html.escape(value)}</td></tr>'
        for label, value in rows
    )

    html_body = f"""<!doctype html>
<html>
  <body style="margin:0;padding:20px;background:#f5efe4;font-family:Arial,Helvetica,sans-serif;color:#14281d;">
    <div style="max-width:600px;margin:0 auto;background:#fffdf8;border:2px solid #14281d;border-radius:4px;overflow:hidden;">
      <div style="background:#14281d;color:#f5efe4;padding:18px 20px;">
        <span style="display:inline-block;padding:4px 10px;border-radius:2px;background:{badge_bg};color:#ffffff;font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">{safe_badge}</span>
        <h1 style="margin:10px 0 4px;font-size:20px;line-height:1.25;">{safe_title}</h1>
        <p style="margin:0;font-size:13px;color:#d6d0c4;">{safe_subtitle}</p>
      </div>
      <table style="width:100%;border-collapse:collapse;">{row_html}</table>
      <div style="padding:16px 20px;background:#f5efe4;">
        <a href="{safe_action_url}" style="display:inline-block;padding:10px 18px;background:#b93126;color:#ffffff;text-decoration:none;font-size:13px;font-weight:700;border-radius:3px;">{safe_action_label}</a>
      </div>
    </div>
  </body>
</html>"""

    text_lines = [title, subtitle, "-" * 40]
    text_lines.extend(f"{label}: {value}" for label, value in rows)
    text_lines.extend(["", f"{action_label}: {action_url}"])
    return html_body, "\n".join(text_lines)


def _post_resend_payload(api_key: str, payload: dict[str, object]) -> httpx.Response:
    return httpx.post(
        RESEND_EMAILS_URL,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        json=payload,
        timeout=10.0,
    )


def send_resend_email(
    *,
    recipients: list[str],
    subject: str,
    html_body: str,
    text_body: str,
) -> None:
    """Send an automated admin alert email via Resend HTTPS API; never raises."""
    api_key = settings.RESEND_API_KEY.strip()
    if not api_key or not recipients:
        return

    from_addr = settings.EMAIL_FROM.strip() or "Tecton Turf <noreply@turf.thetectongroup.com>"
    base_payload: dict[str, object] = {
        "from": from_addr,
        "to": recipients,
        "subject": subject,
        "html": html_body,
        "text": text_body,
    }

    try:
        resp = _post_resend_payload(api_key, base_payload)
        if resp.status_code < 400:
            return

        # If sender domain isn't verified yet, Resend blocks batch calls containing unverified recipients;
        # retry per-recipient so the Resend owner email still gets delivered reliably.
        if resp.status_code in (403, 422) and len(recipients) > 1:
            logger.warning(
                "Resend batch rejected (%s); retrying individually per recipient.",
                resp.status_code,
            )
            for idx, recipient in enumerate(recipients):
                if idx > 0:
                    time.sleep(0.55)
                single_resp = _post_resend_payload(api_key, {**base_payload, "to": [recipient]})
                if single_resp.status_code >= 400:
                    logger.warning(
                        "Resend failed for %s (%s): %s",
                        recipient,
                        single_resp.status_code,
                        single_resp.text,
                    )
            return

        logger.warning("Resend API returned %s: %s", resp.status_code, resp.text)
    except Exception:
        logger.exception("Failed to send admin notification email: %s", subject)


def _format_local_date(target_date: date) -> str:
    return target_date.strftime("%a, %d %b %Y")


def _format_local_time(dt: datetime) -> str:
    return ensure_utc(dt).astimezone(get_app_tz()).strftime("%d %b %Y, %I:%M %p IST")


def _format_inr(amount: int) -> str:
    return f"₹{amount:,}"


def _admin_url(path: str) -> str:
    base = settings.FRONTEND_PUBLIC_URL.strip().rstrip("/") or "https://turf.thetectongroup.com"
    return f"{base}{path}"


def queue_temp_lock_email(
    background_tasks: BackgroundTasks,
    db: Session,
    lock: LockResponse,
) -> None:
    if not settings.RESEND_API_KEY.strip():
        return
    recipients = get_admin_notification_recipients(db)
    window = format_hour_range(min(lock.hours), max(lock.hours) + 1)
    hours_count = len(lock.hours)
    duration = "1 Hour" if hours_count == 1 else f"{hours_count} Hours"
    date_label = _format_local_date(lock.date)
    ref = lock.payment_ref or "N/A"
    subject = f"[Tecton Turf] Temp Lock: {date_label} ({window}) · {ref}"

    rows = [
        ("Event", "Temporary Slot Hold Created"),
        ("Player Name", lock.customer_name or "Guest Player"),
        ("Mobile Number", lock.mobile_number or "Not provided"),
        ("Date", date_label),
        ("Time Window", f"{window} ({duration})"),
        *(
            [
                (
                    "Discount Applied",
                    f"{lock.discount_percent}% OFF ({lock.discount_label or 'Promo'}) · Saved {_format_inr(lock.discount_amount_inr)}",
                )
            ]
            if lock.discount_amount_inr > 0
            else []
        ),
        ("Total Amount", _format_inr(lock.total_amount_inr)),
        (f"{lock.advance_percent}% Advance Due", _format_inr(lock.advance_amount_inr)),
        ("Payment Ref", ref),
        ("Hold Expires At", _format_local_time(lock.expires_at)),
    ]
    html_body, text_body = _render_notification_email(
        title="Guest Temporary Slot Lock",
        subtitle="A guest held slots and started UPI advance checkout.",
        badge="Temp Locked",
        badge_bg="#b8860b",
        rows=rows,
        action_label="View Active Temp Locks",
        action_url=_admin_url("/admin/dashboard"),
    )
    background_tasks.add_task(
        send_resend_email,
        recipients=recipients,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
    )


def queue_booking_confirmed_email(
    background_tasks: BackgroundTasks,
    db: Session,
    *,
    booking: PublicBookingResponse | AdminBookingItem,
    mobile_number: str,
    source_label: str,
) -> None:
    if not settings.RESEND_API_KEY.strip():
        return
    recipients = get_admin_notification_recipients(db)
    date_label = _format_local_date(booking.date)
    window = f"{booking.start_time} – {booking.end_time}"
    duration = "1 Hour" if booking.slot_count == 1 else f"{booking.slot_count} Hours"
    balance = max(0, booking.total_amount_inr - booking.advance_amount_inr)
    subject = f"[Tecton Turf] Booking Confirmed: {booking.booking_code} · {date_label} ({window})"

    rows = [
        ("Booking ID", booking.booking_code),
        ("Source", source_label),
        ("Player Name", booking.customer_name or "Guest Player"),
        ("Mobile Number", mobile_number),
        ("Date", date_label),
        ("Time Window", f"{window} ({duration})"),
        *(
            [
                (
                    "Discount Applied",
                    f"{booking.discount_percent}% OFF ({booking.discount_label or 'Promo'}) · Saved {_format_inr(booking.discount_amount_inr)}",
                )
            ]
            if booking.discount_amount_inr > 0
            else []
        ),
        ("Total Amount", _format_inr(booking.total_amount_inr)),
        ("Advance Paid", _format_inr(booking.advance_amount_inr)),
        ("Balance at Turf", _format_inr(balance)),
        ("Payment Status", booking.payment_status.replace("_", " ").title()),
        ("Payment Ref", booking.payment_ref or "—"),
        ("UPI UTR / Ref", booking.utr_number or "—"),
    ]
    html_body, text_body = _render_notification_email(
        title=f"Booking Confirmed: {booking.booking_code}",
        subtitle="Verify the 20% UPI advance in Admin Bookings if applicable.",
        badge="Confirmed",
        badge_bg="#1f5133",
        rows=rows,
        action_label="Review in Admin Bookings",
        action_url=_admin_url("/admin/bookings"),
    )
    background_tasks.add_task(
        send_resend_email,
        recipients=recipients,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
    )


def queue_booking_cancelled_email(
    background_tasks: BackgroundTasks,
    db: Session,
    *,
    booking: PublicBookingResponse | AdminBookingItem,
    mobile_number: str,
    cancelled_by: str,
    reason: str | None,
) -> None:
    if not settings.RESEND_API_KEY.strip():
        return
    recipients = get_admin_notification_recipients(db)
    date_label = _format_local_date(booking.date)
    window = f"{booking.start_time} – {booking.end_time}"
    subject = f"[Tecton Turf] Booking Cancelled: {booking.booking_code} · {date_label} ({window})"

    rows = [
        ("Booking ID", booking.booking_code),
        ("Cancelled By", cancelled_by),
        ("Reason", reason.strip() if reason and reason.strip() else "—"),
        ("Player Name", booking.customer_name or "Guest Player"),
        ("Mobile Number", mobile_number),
        ("Date", date_label),
        ("Time Window", window),
        ("Advance Paid", _format_inr(booking.advance_amount_inr)),
        ("Payment Status", booking.payment_status.replace("_", " ").title()),
        ("Payment Ref", booking.payment_ref or "—"),
        ("UPI UTR / Ref", booking.utr_number or "—"),
    ]
    html_body, text_body = _render_notification_email(
        title=f"Booking Cancelled: {booking.booking_code}",
        subtitle="Reserved slot(s) have been released back to open availability.",
        badge="Cancelled",
        badge_bg="#b93126",
        rows=rows,
        action_label="Open Admin Bookings",
        action_url=_admin_url("/admin/bookings"),
    )
    background_tasks.add_task(
        send_resend_email,
        recipients=recipients,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
    )


def queue_payment_decision_email(
    background_tasks: BackgroundTasks,
    db: Session,
    *,
    booking: AdminBookingItem,
    decision: str,
    note: str | None,
) -> None:
    if not settings.RESEND_API_KEY.strip():
        return
    recipients = get_admin_notification_recipients(db)
    date_label = _format_local_date(booking.date)
    window = f"{booking.start_time} – {booking.end_time}"
    is_verified = decision == "verify"
    badge = "Payment Verified" if is_verified else "Payment Rejected"
    subject = f"[Tecton Turf] {badge}: {booking.booking_code} · {booking.payment_ref or 'UPI'}"

    rows = [
        ("Booking ID", booking.booking_code),
        ("Decision", badge if is_verified else "Rejected (Booking Cancelled & Slots Released)"),
        ("Player Name", booking.customer_name or "Guest Player"),
        ("Mobile Number", booking.mobile_number),
        ("Date", date_label),
        ("Time Window", window),
        ("Advance Amount", _format_inr(booking.advance_amount_inr)),
        ("Payment Ref", booking.payment_ref or "—"),
        ("UPI UTR / Ref", booking.utr_number or "—"),
        ("Admin Note", note.strip() if note and note.strip() else "—"),
    ]
    html_body, text_body = _render_notification_email(
        title=f"{badge}: {booking.booking_code}",
        subtitle=(
            "20% UPI advance marked verified."
            if is_verified
            else "UPI advance was rejected; booking cancelled and slots freed."
        ),
        badge=badge,
        badge_bg="#1f5133" if is_verified else "#b93126",
        rows=rows,
        action_label="Open Admin Bookings",
        action_url=_admin_url("/admin/bookings"),
    )
    background_tasks.add_task(
        send_resend_email,
        recipients=recipients,
        subject=subject,
        html_body=html_body,
        text_body=text_body,
    )

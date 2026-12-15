from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_admin
from app.core.database import get_db
from app.models.admin_user import AdminUser
from app.models.discount import Discount
from app.schemas.admin import (
    AdminCreateDiscountRequest,
    AdminDiscountItem,
    AdminUpdateDiscountStatusRequest,
)
from app.services.discount_service import (
    create_discount,
    delete_discount,
    format_discount_time_window,
    list_all_discounts,
    update_discount_status,
)
from app.utils.time import ensure_utc

router = APIRouter(prefix="/admin/discounts", tags=["Admin Discounts"])


def _to_admin_discount_item(disc: Discount) -> AdminDiscountItem:
    return AdminDiscountItem(
        id=str(disc.id),
        name=disc.name,
        discount_percent=disc.discount_percent,
        start_date=disc.start_date,
        end_date=disc.end_date,
        start_hour=disc.start_hour,
        end_hour=disc.end_hour,
        time_window_label=format_discount_time_window(disc.start_hour, disc.end_hour),
        is_active=disc.is_active,
        created_at=ensure_utc(disc.created_at),
    )


@router.get("", response_model=list[AdminDiscountItem])
def get_discounts(
    _admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> list[AdminDiscountItem]:
    """List all scheduled and historical discount campaigns."""
    return [_to_admin_discount_item(d) for d in list_all_discounts(db)]


@router.post("", response_model=AdminDiscountItem, status_code=status.HTTP_201_CREATED)
def post_create_discount(
    payload: AdminCreateDiscountRequest,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminDiscountItem:
    """Create a promotional discount percentage across a date range and optional hour window."""
    disc = create_discount(
        db,
        name=payload.name,
        discount_percent=payload.discount_percent,
        start_date=payload.start_date,
        end_date=payload.end_date,
        start_hour=payload.start_hour,
        end_hour=payload.end_hour,
        is_active=payload.is_active,
        admin_id=admin.id,
    )
    return _to_admin_discount_item(disc)


@router.patch("/{discount_id}", response_model=AdminDiscountItem)
def patch_discount_status(
    discount_id: str,
    payload: AdminUpdateDiscountStatusRequest,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> AdminDiscountItem:
    """Enable or pause an existing discount campaign."""
    disc = update_discount_status(db, discount_id, is_active=payload.is_active, admin_id=admin.id)
    return _to_admin_discount_item(disc)


@router.delete("/{discount_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_discount(
    discount_id: str,
    admin: AdminUser = Depends(get_current_admin),
    db: Session = Depends(get_db),
) -> Response:
    """Delete a discount campaign."""
    delete_discount(db, discount_id, admin_id=admin.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

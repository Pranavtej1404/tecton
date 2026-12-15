from fastapi import APIRouter

from app.api.routes.admin_auth import router as admin_auth_router
from app.api.routes.admin_bookings import router as admin_bookings_router
from app.api.routes.admin_calendar import router as admin_calendar_router
from app.api.routes.admin_dashboard import router as admin_dashboard_router
from app.api.routes.admin_discounts import router as admin_discounts_router
from app.api.routes.admin_settings import router as admin_settings_router
from app.api.routes.health import router as health_router
from app.api.routes.public_bookings import router as public_bookings_router
from app.api.routes.public_slots import router as public_slots_router
from app.api.routes.public_turf import router as public_turf_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(public_turf_router)
api_router.include_router(public_slots_router)
api_router.include_router(public_bookings_router)
api_router.include_router(admin_auth_router)
api_router.include_router(admin_dashboard_router)
api_router.include_router(admin_bookings_router)
api_router.include_router(admin_calendar_router)
api_router.include_router(admin_discounts_router)
api_router.include_router(admin_settings_router)

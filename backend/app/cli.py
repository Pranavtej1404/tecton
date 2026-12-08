import argparse
import getpass
import os
import sys

from sqlalchemy import select

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models.admin_user import AdminUser
from app.services.settings_service import get_or_create_app_settings


def seed_admin(
    username: str,
    email: str | None,
    password: str,
    full_name: str,
    *,
    allow_production: bool = False,
) -> None:
    if settings.APP_ENV == "production" and not allow_production:
        print(
            "Refusing to run seed-admin in production without --allow-production.",
            file=sys.stderr,
        )
        sys.exit(1)
    if len(password) < 8:
        print("Error: Admin password must be at least 8 characters.", file=sys.stderr)
        sys.exit(1)

    clean_username = username.strip().lower()
    clean_email = email.strip().lower() if email and email.strip() else None

    db = SessionLocal()
    try:
        get_or_create_app_settings(db)
        existing = db.scalar(select(AdminUser).where(AdminUser.username == clean_username))
        if existing is not None:
            print(f"Admin user '{clean_username}' already exists. Skipping.")
            return

        admin = AdminUser(
            username=clean_username,
            email=clean_email,
            password_hash=hash_password(password),
            full_name=full_name.strip() or "Club Admin",
            is_active=True,
        )
        db.add(admin)
        db.commit()
        print(f"Seeded admin user '{clean_username}' successfully.")
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="Tecton Turf admin & setup CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    seed_cmd = sub.add_parser("seed-admin", help="Create an initial admin user safely")
    seed_cmd.add_argument("--username", default=os.getenv("ADMIN_SEED_USERNAME", "admin"))
    seed_cmd.add_argument("--email", default=os.getenv("ADMIN_SEED_EMAIL"))
    seed_cmd.add_argument("--full-name", default="Club Secretary")
    seed_cmd.add_argument("--password", default=os.getenv("ADMIN_SEED_PASSWORD"))
    seed_cmd.add_argument("--allow-production", action="store_true")

    args = parser.parse_args()
    if args.command == "seed-admin":
        pw = args.password or getpass.getpass("Enter new admin password (min 8 chars): ")
        seed_admin(
            args.username,
            args.email,
            pw,
            args.full_name,
            allow_production=args.allow_production,
        )


if __name__ == "__main__":
    main()

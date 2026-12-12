import argparse
import asyncio
import os
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

def _load_env_if_missing() -> None:
    env_path = ROOT_DIR / ".env"
    if not env_path.exists():
        return
    for line in env_path.read_text(encoding="utf-8").splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        k, v = stripped.split("=", 1)
        k = k.strip()
        if k not in os.environ:
            os.environ[k] = v.strip().strip('"').strip("'")

async def _run_setup() -> None:
    from sqlalchemy import delete, func, select, update

    from app.core.database import AsyncSessionLocal, engine
    from app.core.security import hash_password
    from app.models.audit import AuditLog
    from app.models.catalog import Service
    from app.models.communication import Message, Notification, Review
    from app.models.order import Order, OrderConfigurationSnapshot, OrderStatusHistory
    from app.models.payment import Payment, PaymentEvent, Refund
    from app.models.user import AuthActionToken, RefreshToken, Role, User

    try:
        async with AsyncSessionLocal() as db:
            admin_role = await db.scalar(select(Role).where(Role.code == "administrator"))
            if not admin_role:
                admin_role = Role(
                    code="administrator",
                    name="Адміністратор",
                    description="Адміністратор та розробник платформи",
                )
                db.add(admin_role)
                await db.flush()

            customer_role = await db.scalar(select(Role).where(Role.code == "customer"))
            if not customer_role:
                customer_role = Role(
                    code="customer",
                    name="Клієнт",
                    description="Покупець і продавець маркетплейсу",
                )
                db.add(customer_role)
                await db.flush()

            dev_user = await db.scalar(
                select(User).where(func.lower(User.email) == "korglosa@gmail.com")
            )
            if dev_user:
                dev_user.email = "korglosa@gmail.com"
                dev_user.username = "korglosa"
                dev_user.role_id = admin_role.id
                dev_user.password_hash = hash_password("qwerty12345")
                dev_user.is_email_verified = True
                dev_user.is_active = True
                dev_user.deleted_at = None
            else:
                dev_user = User(
                    role_id=admin_role.id,
                    email="korglosa@gmail.com",
                    username="korglosa",
                    password_hash=hash_password("qwerty12345"),
                    is_email_verified=True,
                    is_active=True,
                )
                db.add(dev_user)
                await db.flush()

            store_user = await db.scalar(
                select(User).where(
                    (func.lower(User.username) == "magazine")
                    | (func.lower(User.email) == "magazine@gametrade.shop")
                )
            )
            if store_user:
                store_user.email = "magazine@gametrade.shop"
                store_user.username = "magazine"
                store_user.role_id = customer_role.id
                store_user.password_hash = hash_password("qwerty12345")
                store_user.is_email_verified = True
                store_user.is_active = True
                store_user.deleted_at = None
            else:
                store_user = User(
                    role_id=customer_role.id,
                    email="magazine@gametrade.shop",
                    username="magazine",
                    password_hash=hash_password("qwerty12345"),
                    is_email_verified=True,
                    is_active=True,
                )
                db.add(store_user)
                await db.flush()

            keep_ids = [dev_user.id, store_user.id]

            await db.execute(update(Service).values(seller_id=store_user.id))

            await db.execute(delete(Review))
            await db.execute(delete(Message))
            await db.execute(delete(Notification))
            await db.execute(delete(Refund))
            await db.execute(delete(PaymentEvent))
            await db.execute(delete(Payment))
            await db.execute(delete(OrderStatusHistory))
            await db.execute(delete(OrderConfigurationSnapshot))
            await db.execute(delete(Order))
            await db.execute(delete(AuditLog))
            await db.execute(delete(RefreshToken))
            await db.execute(delete(AuthActionToken))
            await db.execute(delete(User).where(User.id.not_in(keep_ids)))

            await db.commit()

            users_cnt = await db.scalar(select(func.count()).select_from(User))
            svc_cnt = await db.scalar(
                select(func.count()).select_from(Service).where(Service.seller_id == store_user.id)
            )
            reviews_cnt = await db.scalar(select(func.count()).select_from(Review))
            orders_cnt = await db.scalar(select(func.count()).select_from(Order))
            print(
                f"PRODUCTION_ACCOUNTS_OK users={users_cnt} magazine_services={svc_cnt} "
                f"reviews={reviews_cnt} orders={orders_cnt}"
            )
    finally:
        await engine.dispose()

def main() -> int:
    _load_env_if_missing()
    parser = argparse.ArgumentParser(
        description="Налаштування робочих акаунтів korglosa@gmail.com (Dev) та magazine, видалення демо-користувачів."
    )
    parser.add_argument("--allow-local", action="store_true")
    args = parser.parse_args()

    db_url = os.environ.get("DATABASE_URL", "").strip()
    if not db_url:
        print("Помилка: DATABASE_URL не знайдено.", file=sys.stderr)
        return 1
    if not args.allow_local and ("localhost" in db_url or "127.0.0.1" in db_url):
        print("Помилка: DATABASE_URL вказує на локальну БД. Використовуйте --allow-local або Neon.", file=sys.stderr)
        return 1

    asyncio.run(_run_setup())
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

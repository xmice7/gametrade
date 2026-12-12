import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, insert, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.models.catalog import Category, Game, Service, ServiceOption, ServicePricingRule
from app.models.order import Order, OrderConfigurationSnapshot
from app.models.user import User
from app.seeds.demo_seed import seed_all

async def seed_performance_dataset(
    db: AsyncSession,
    *,
    target_services: int = 1000,
    target_orders: int = 10000,
) -> dict[str, int]:
    await seed_all(db)

    current_services = int((await db.scalar(select(func.count(Service.id)))) or 0)
    current_orders = int((await db.scalar(select(func.count(Order.id)))) or 0)

    wot = await db.scalar(select(Game).where(Game.slug == "world-of-tanks"))
    cat = await db.scalar(select(Category).where(Category.game_id == wot.id))
    customer = await db.scalar(select(User).where(User.email == "customer@gametrade-demo.com"))
    assert wot and cat and customer

    now = datetime.now(timezone.utc)

    services_to_add = max(0, target_services - current_services)
    created_service_ids: list[uuid.UUID] = []
    if services_to_add > 0:
        svc_rows = []
        opt_rows = []
        rule_rows = []
        for i in range(services_to_add):
            sid = uuid.uuid4()
            oid = uuid.uuid4()
            created_service_ids.append(sid)
            svc_rows.append(
                {
                    "id": sid,
                    "game_id": wot.id,
                    "category_id": cat.id,
                    "slug": f"perf-service-{i}-{sid.hex[:6]}",
                    "title": f"Навантажувальна послуга #{i}",
                    "short_description": "Тестова послуга для перевірки продуктивності каталогу",
                    "description": "Опис тестової послуги",
                    "pricing_model": "per_unit",
                    "currency": "USD",
                    "base_eta_hours": 12,
                    "requires_credentials": False,
                    "is_active": True,
                    "created_at": now,
                    "updated_at": now,
                }
            )
            opt_rows.append(
                {
                    "id": oid,
                    "service_id": sid,
                    "code": "units",
                    "label": "Кількість одиниць",
                    "option_type": "number_range",
                    "is_required": True,
                    "min_value": 1,
                    "max_value": 100,
                    "step_value": 1,
                    "disabled_by_package": False,
                    "sort_order": 1,
                    "is_active": True,
                }
            )
            rule_rows.append(
                {
                    "id": uuid.uuid4(),
                    "service_id": sid,
                    "option_id": oid,
                    "rule_type": "per_unit",
                    "unit_size": 1,
                    "amount_cents": 500,
                    "priority": 10,
                    "is_active": True,
                }
            )
        for start in range(0, len(svc_rows), 500):
            await db.execute(insert(Service), svc_rows[start : start + 500])
            await db.execute(insert(ServiceOption), opt_rows[start : start + 500])
            await db.execute(insert(ServicePricingRule), rule_rows[start : start + 500])
        await db.commit()

    ref_service = await db.scalar(select(Service).where(Service.slug == "credits-farming"))
    assert ref_service is not None

    orders_to_add = max(0, target_orders - current_orders)
    if orders_to_add > 0:
        statuses = ["completed", "paid", "assigned", "in_progress", "cancelled"]
        for batch_start in range(0, orders_to_add, 1000):
            batch_size = min(1000, orders_to_add - batch_start)
            order_rows = []
            snap_rows = []
            for j in range(batch_size):
                idx = batch_start + j
                oid = uuid.uuid4()
                st = statuses[idx % len(statuses)]
                order_rows.append(
                    {
                        "id": oid,
                        "order_number": f"PERF-{idx:06d}-{oid.hex[:6]}",
                        "customer_id": customer.id,
                        "service_id": ref_service.id,
                        "status": st,
                        "total_price_cents": 5000,
                        "booster_commission_percent": 70,
                        "booster_earnings_cents": 3500 if st == "completed" else 0,
                        "currency": "USD",
                        "progress_percent": 100 if st == "completed" else 0,
                        "expires_at": now + timedelta(minutes=30),
                        "paid_at": now if st != "cancelled" else None,
                        "completed_at": now if st == "completed" else None,
                        "created_at": now,
                        "updated_at": now,
                    }
                )
                snap_rows.append(
                    {
                        "id": uuid.uuid4(),
                        "order_id": oid,
                        "service_title": ref_service.title,
                        "pricing_model": ref_service.pricing_model,
                        "selected_options_json": {"credits_millions": 10, "wn8_tier": "standard"},
                        "price_breakdown_json": {"total_price_cents": 5000},
                        "base_price_cents": 5000,
                        "modifiers_total_cents": 0,
                        "discount_cents": 0,
                        "total_price_cents": 5000,
                        "estimated_hours": 24,
                        "created_at": now,
                    }
                )
            await db.execute(insert(Order), order_rows)
            await db.execute(insert(OrderConfigurationSnapshot), snap_rows)
        await db.commit()

    total_svc = int((await db.scalar(select(func.count(Service.id)))) or 0)
    total_ord = int((await db.scalar(select(func.count(Order.id)))) or 0)
    return {"services": total_svc, "orders": total_ord}

async def main() -> None:
    async with AsyncSessionLocal() as db:
        res = await seed_performance_dataset(db)
    print("Performance seed completed:", res)

if __name__ == "__main__":
    asyncio.run(main())

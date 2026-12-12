import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.core.exceptions import ConflictError, NotFoundError
from app.core.logging import request_id_ctx
from app.models.audit import AuditLog
from app.models.catalog import (
    Category,
    Game,
    PromoCode,
    Service,
    ServiceOption,
    ServiceOptionRule,
    ServicePricingRule,
)
from app.models.communication import Review
from app.models.order import Order, OrderStatusHistory
from app.models.payment import Payment, Refund
from app.models.user import Role, User
from app.schemas.admin import (
    AdminCategoryCreate,
    AdminCategoryUpdate,
    AdminGameCreate,
    AdminGameUpdate,
    AdminOptionCreate,
    AdminOptionRuleCreate,
    AdminOptionUpdate,
    AdminPricingRuleCreate,
    AdminPricingRuleUpdate,
    AdminPromoCreate,
    AdminPromoUpdate,
    AdminServiceCreate,
    AdminServiceUpdate,
    AdminUserUpdate,
    AssignBoosterRequest,
    AuditLogOut,
)
from app.schemas.auth import UserPublic
from app.schemas.catalog import (
    CategoryOut,
    GameOut,
    ServiceOptionOut,
    ServiceOptionRuleOut,
    ServicePricingRuleOut,
)
from app.schemas.order import OrderDetailOut, OrderSummaryOut
from app.schemas.payment import PaymentOut, RefundOut
from app.services.auth_service import to_user_public
from app.services.order_service import OrderService, create_notification, validate_transition
from app.services.sse_bus import sse_bus

async def record_audit(
    db: AsyncSession,
    *,
    actor: User,
    action: str,
    entity_type: str,
    entity_id: str,
    old_values: dict[str, Any] | None = None,
    new_values: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            old_values_json=old_values,
            new_values_json=new_values,
            ip_address=ip_address,
            request_id=request_id_ctx.get(),
        )
    )

class AdminService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_games(self) -> list[GameOut]:
        rows = (await self.db.execute(select(Game).order_by(Game.name.asc()))).scalars().all()
        return [GameOut.model_validate(g) for g in rows]

    async def create_game(self, actor: User, payload: AdminGameCreate) -> GameOut:
        if await self.db.scalar(select(Game).where(Game.slug == payload.slug)):
            raise ConflictError("Гра з таким slug уже існує")
        game = Game(**payload.model_dump())
        self.db.add(game)
        await self.db.flush()
        await record_audit(
            self.db, actor=actor, action="game_created", entity_type="game",
            entity_id=str(game.id), new_values=payload.model_dump(mode="json"),
        )
        await self.db.commit()
        return GameOut.model_validate(game)

    async def update_game(self, actor: User, game_id: uuid.UUID, payload: AdminGameUpdate) -> GameOut:
        game = await self.db.get(Game, game_id)
        if not game:
            raise NotFoundError("Гру не знайдено")
        old_vals = {"name": game.name, "is_active": game.is_active}
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            setattr(game, k, v)
        await record_audit(
            self.db, actor=actor, action="game_updated", entity_type="game",
            entity_id=str(game.id), old_values=old_vals, new_values=data,
        )
        await self.db.commit()
        return GameOut.model_validate(game)

    async def list_categories(self, game_id: uuid.UUID | None = None) -> list[CategoryOut]:
        stmt = select(Category)
        if game_id:
            stmt = stmt.where(Category.game_id == game_id)
        rows = (await self.db.execute(stmt.order_by(Category.sort_order.asc()))).scalars().all()
        return [CategoryOut.model_validate(c) for c in rows]

    async def create_category(self, actor: User, payload: AdminCategoryCreate) -> CategoryOut:
        if not await self.db.get(Game, payload.game_id):
            raise NotFoundError("Гру не знайдено")
        if await self.db.scalar(
            select(Category).where(Category.game_id == payload.game_id, Category.slug == payload.slug)
        ):
            raise ConflictError("Категорія з таким slug уже існує в цій грі")
        cat = Category(**payload.model_dump())
        self.db.add(cat)
        await self.db.flush()
        await record_audit(
            self.db, actor=actor, action="category_created", entity_type="category",
            entity_id=str(cat.id), new_values=payload.model_dump(mode="json"),
        )
        await self.db.commit()
        return CategoryOut.model_validate(cat)

    async def update_category(
        self, actor: User, cat_id: uuid.UUID, payload: AdminCategoryUpdate
    ) -> CategoryOut:
        cat = await self.db.get(Category, cat_id)
        if not cat:
            raise NotFoundError("Категорію не знайдено")
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            setattr(cat, k, v)
        await record_audit(
            self.db, actor=actor, action="category_updated", entity_type="category",
            entity_id=str(cat.id), new_values=data,
        )
        await self.db.commit()
        return CategoryOut.model_validate(cat)

    async def list_all_services(self) -> list[dict[str, Any]]:
        rows = (
            await self.db.execute(
                select(Service).options(joinedload(Service.game), joinedload(Service.category)).order_by(Service.created_at.desc())
            )
        ).scalars().all()
        return [
            {
                "id": str(s.id),
                "slug": s.slug,
                "title": s.title,
                "game_id": str(s.game_id),
                "game_name": s.game.name,
                "category_name": s.category.name if s.category else None,
                "pricing_model": s.pricing_model,
                "currency": s.currency,
                "base_eta_hours": s.base_eta_hours,
                "requires_credentials": s.requires_credentials,
                "is_active": s.is_active,
            }
            for s in rows
        ]

    async def create_service(self, actor: User, payload: AdminServiceCreate) -> dict[str, Any]:
        if not await self.db.get(Game, payload.game_id):
            raise NotFoundError("Гру не знайдено")
        if await self.db.scalar(select(Service).where(Service.slug == payload.slug)):
            raise ConflictError("Послуга з таким slug уже існує")
        svc = Service(**payload.model_dump())
        self.db.add(svc)
        await self.db.flush()
        await record_audit(
            self.db, actor=actor, action="service_created", entity_type="service",
            entity_id=str(svc.id), new_values=payload.model_dump(mode="json"),
        )
        await self.db.commit()
        return {"id": str(svc.id), "slug": svc.slug, "title": svc.title, "is_active": svc.is_active}

    async def update_service(
        self, actor: User, service_id: uuid.UUID, payload: AdminServiceUpdate
    ) -> dict[str, Any]:
        svc = await self.db.get(Service, service_id)
        if not svc:
            raise NotFoundError("Послугу не знайдено")
        old_vals = {"title": svc.title, "pricing_model": svc.pricing_model, "is_active": svc.is_active}
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            setattr(svc, k, v)
        await record_audit(
            self.db, actor=actor, action="service_updated", entity_type="service",
            entity_id=str(svc.id), old_values=old_vals, new_values=data,
        )
        await self.db.commit()
        return {"id": str(svc.id), "slug": svc.slug, "title": svc.title, "is_active": svc.is_active}

    async def add_option(
        self, actor: User, service_id: uuid.UUID, payload: AdminOptionCreate
    ) -> ServiceOptionOut:
        if not await self.db.get(Service, service_id):
            raise NotFoundError("Послугу не знайдено")
        if await self.db.scalar(
            select(ServiceOption).where(
                ServiceOption.service_id == service_id, ServiceOption.code == payload.code
            )
        ):
            raise ConflictError("Опція з таким кодом уже існує в цій послузі")
        opt = ServiceOption(service_id=service_id, **payload.model_dump())
        self.db.add(opt)
        await self.db.flush()
        await record_audit(
            self.db, actor=actor, action="option_created", entity_type="service_option",
            entity_id=str(opt.id), new_values=payload.model_dump(mode="json"),
        )
        await self.db.commit()
        return ServiceOptionOut.model_validate(opt)

    async def update_option(
        self, actor: User, option_id: uuid.UUID, payload: AdminOptionUpdate
    ) -> ServiceOptionOut:
        opt = await self.db.get(ServiceOption, option_id)
        if not opt:
            raise NotFoundError("Опцію не знайдено")
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            setattr(opt, k, v)
        await record_audit(
            self.db, actor=actor, action="option_updated", entity_type="service_option",
            entity_id=str(opt.id), new_values=data,
        )
        await self.db.commit()
        return ServiceOptionOut.model_validate(opt)

    async def add_pricing_rule(
        self, actor: User, service_id: uuid.UUID, payload: AdminPricingRuleCreate
    ) -> ServicePricingRuleOut:
        if not await self.db.get(Service, service_id):
            raise NotFoundError("Послугу не знайдено")
        rule = ServicePricingRule(service_id=service_id, **payload.model_dump())
        self.db.add(rule)
        await self.db.flush()
        await record_audit(
            self.db, actor=actor, action="pricing_rule_created", entity_type="service_pricing_rule",
            entity_id=str(rule.id), new_values=payload.model_dump(mode="json"),
        )
        await self.db.commit()
        return ServicePricingRuleOut.model_validate(rule)

    async def update_pricing_rule(
        self, actor: User, rule_id: uuid.UUID, payload: AdminPricingRuleUpdate
    ) -> ServicePricingRuleOut:
        rule = await self.db.get(ServicePricingRule, rule_id)
        if not rule:
            raise NotFoundError("Правило ціноутворення не знайдено")
        old_vals = {
            "amount_cents": rule.amount_cents,
            "percent_value": str(rule.percent_value) if rule.percent_value is not None else None,
            "is_active": rule.is_active,
        }
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            setattr(rule, k, v)
        await record_audit(
            self.db, actor=actor, action="pricing_rule_updated", entity_type="service_pricing_rule",
            entity_id=str(rule.id), old_values=old_vals, new_values=payload.model_dump(exclude_unset=True, mode="json"),
        )
        await self.db.commit()
        return ServicePricingRuleOut.model_validate(rule)

    async def add_option_rule(
        self, actor: User, service_id: uuid.UUID, payload: AdminOptionRuleCreate
    ) -> ServiceOptionRuleOut:
        if not await self.db.get(Service, service_id):
            raise NotFoundError("Послугу не знайдено")
        rule = ServiceOptionRule(service_id=service_id, **payload.model_dump())
        self.db.add(rule)
        await self.db.flush()
        await record_audit(
            self.db, actor=actor, action="option_rule_created", entity_type="service_option_rule",
            entity_id=str(rule.id), new_values=payload.model_dump(mode="json"),
        )
        await self.db.commit()
        return ServiceOptionRuleOut.model_validate(rule)

    async def list_promos(self) -> list[dict[str, Any]]:
        rows = (await self.db.execute(select(PromoCode).order_by(PromoCode.created_at.desc()))).scalars().all()
        return [
            {
                "id": str(p.id),
                "code": p.code,
                "discount_percent": float(p.discount_percent) if p.discount_percent is not None else None,
                "discount_flat_cents": p.discount_flat_cents,
                "min_order_cents": p.min_order_cents,
                "max_uses": p.max_uses,
                "used_count": p.used_count,
                "is_active": p.is_active,
            }
            for p in rows
        ]

    async def create_promo(self, actor: User, payload: AdminPromoCreate) -> dict[str, Any]:
        code_up = payload.code.strip().upper()
        if await self.db.scalar(select(PromoCode).where(PromoCode.code == code_up)):
            raise ConflictError("Такий промокод уже існує")
        data = payload.model_dump()
        data["code"] = code_up
        promo = PromoCode(**data)
        self.db.add(promo)
        await self.db.flush()
        await record_audit(
            self.db, actor=actor, action="promo_created", entity_type="promo_code",
            entity_id=str(promo.id), new_values=payload.model_dump(mode="json"),
        )
        await self.db.commit()
        return {"id": str(promo.id), "code": promo.code, "is_active": promo.is_active}

    async def update_promo(self, actor: User, promo_id: uuid.UUID, payload: AdminPromoUpdate) -> dict[str, Any]:
        promo = await self.db.get(PromoCode, promo_id)
        if not promo:
            raise NotFoundError("Промокод не знайдено")
        data = payload.model_dump(exclude_unset=True)
        for k, v in data.items():
            setattr(promo, k, v)
        await record_audit(
            self.db, actor=actor, action="promo_updated", entity_type="promo_code",
            entity_id=str(promo.id), new_values=payload.model_dump(exclude_unset=True, mode="json"),
        )
        await self.db.commit()
        return {"id": str(promo.id), "code": promo.code, "is_active": promo.is_active}

    async def list_users(self, role_code: str | None = None) -> list[UserPublic]:
        stmt = select(User).options(joinedload(User.role)).order_by(User.created_at.desc())
        if role_code:
            stmt = stmt.join(Role).where(Role.code == role_code)
        rows = (await self.db.execute(stmt)).scalars().all()
        return [to_user_public(u) for u in rows]

    async def update_user(
        self, actor: User, user_id: uuid.UUID, payload: AdminUserUpdate
    ) -> UserPublic:
        user = await self.db.scalar(
            select(User).options(joinedload(User.role)).where(User.id == user_id)
        )
        if not user:
            raise NotFoundError("Користувача не знайдено")

        old_vals = {"role": user.role.code, "is_active": user.is_active, "is_email_verified": user.is_email_verified}
        if payload.role_code is not None:
            role_obj = await self.db.scalar(select(Role).where(Role.code == payload.role_code))
            if not role_obj:
                raise NotFoundError("Роль не знайдено")
            user.role_id = role_obj.id
            user.role = role_obj
        if payload.is_active is not None:
            user.is_active = payload.is_active
        if payload.is_email_verified is not None:
            user.is_email_verified = payload.is_email_verified

        await record_audit(
            self.db, actor=actor, action="user_updated", entity_type="user",
            entity_id=str(user.id), old_values=old_vals, new_values=payload.model_dump(exclude_unset=True),
        )
        await self.db.commit()
        return to_user_public(user)

    async def list_orders(self, status_filter: str | None = None) -> list[OrderSummaryOut]:
        stmt = select(Order).options(
            joinedload(Order.service),
            joinedload(Order.snapshot),
            joinedload(Order.customer),
            joinedload(Order.booster),
        )
        if status_filter:
            stmt = stmt.where(Order.status == status_filter)
        rows = (await self.db.execute(stmt.order_by(Order.created_at.desc()).limit(200))).scalars().all()
        from app.services.order_service import _to_order_summary
        return [_to_order_summary(o) for o in rows]

    async def assign_booster(
        self, actor: User, order_id: uuid.UUID, payload: AssignBoosterRequest
    ) -> OrderDetailOut:
        order = await self.db.get(Order, order_id)
        if not order:
            raise NotFoundError("Замовлення не знайдено")

        booster = await self.db.scalar(
            select(User).options(joinedload(User.role)).where(User.id == payload.booster_id)
        )
        if not booster or booster.role.code != "booster" or not booster.is_active:
            raise ConflictError("Обраний користувач не є активним бустером")

        validate_transition(order.status, "assigned")
        prev = order.status
        order.status = "assigned"
        order.booster_id = booster.id

        self.db.add(
            OrderStatusHistory(
                order_id=order.id,
                from_status=prev,
                to_status="assigned",
                changed_by_user_id=actor.id,
                comment=payload.comment or f"Призначено виконавця {booster.username}",
            )
        )
        await record_audit(
            self.db, actor=actor, action="order_booster_assigned", entity_type="order",
            entity_id=str(order.id), old_values={"status": prev}, new_values={"status": "assigned", "booster_id": str(booster.id)},
        )
        await create_notification(
            self.db,
            user_id=order.customer_id,
            order_id=order.id,
            event_type="order_assigned",
            title="Виконавця призначено",
            body=f"До замовлення {order.order_number} призначено бустера {booster.username}.",
        )
        await create_notification(
            self.db,
            user_id=booster.id,
            order_id=order.id,
            event_type="booster_assigned",
            title="Нове призначене замовлення",
            body=f"Вам призначено замовлення {order.order_number}.",
        )
        await self.db.commit()
        await sse_bus.publish(
            order.id,
            "status_changed",
            {"status": "assigned", "booster_username": booster.username},
        )
        return await OrderService(self.db).get_order_detail(order.id, actor)

    async def list_payments(self) -> list[PaymentOut]:
        rows = (await self.db.execute(select(Payment).order_by(Payment.created_at.desc()).limit(200))).scalars().all()
        return [PaymentOut.model_validate(p) for p in rows]

    async def list_refunds(self) -> list[RefundOut]:
        rows = (await self.db.execute(select(Refund).order_by(Refund.created_at.desc()).limit(200))).scalars().all()
        return [RefundOut.model_validate(r) for r in rows]

    async def list_reviews(self) -> list[dict[str, Any]]:
        rows = (
            await self.db.execute(
                select(Review)
                .options(joinedload(Review.customer), joinedload(Review.service))
                .order_by(Review.created_at.desc())
                .limit(200)
            )
        ).scalars().all()
        return [
            {
                "id": str(r.id),
                "order_id": str(r.order_id),
                "service_title": r.service.title,
                "customer_username": r.customer.username,
                "rating": r.rating,
                "comment": r.comment,
                "created_at": r.created_at.isoformat(),
            }
            for r in rows
        ]

    async def delete_review(self, actor: User, review_id: uuid.UUID) -> None:
        review = await self.db.get(Review, review_id)
        if not review:
            raise NotFoundError("Відгук не знайдено")
        await record_audit(
            self.db, actor=actor, action="review_deleted", entity_type="review",
            entity_id=str(review.id), old_values={"rating": review.rating, "comment": review.comment},
        )
        await self.db.delete(review)
        await self.db.commit()

    async def get_reports_summary(
        self, date_from: datetime | None = None, date_to: datetime | None = None
    ) -> dict[str, Any]:
        order_filters = []
        pay_filters = [Payment.status.in_(["succeeded", "partially_refunded", "refunded"])]
        refund_filters = [Refund.status == "succeeded"]
        if date_from:
            order_filters.append(Order.created_at >= date_from)
            pay_filters.append(Payment.created_at >= date_from)
            refund_filters.append(Refund.created_at >= date_from)
        if date_to:
            order_filters.append(Order.created_at <= date_to)
            pay_filters.append(Payment.created_at <= date_to)
            refund_filters.append(Refund.created_at <= date_to)

        gross_revenue_cents = int(
            (await self.db.scalar(select(func.coalesce(func.sum(Payment.amount_cents), 0)).where(*pay_filters))) or 0
        )
        refunded_cents = int(
            (await self.db.scalar(select(func.coalesce(func.sum(Refund.amount_cents), 0)).where(*refund_filters))) or 0
        )
        net_revenue_cents = max(0, gross_revenue_cents - refunded_cents)

        status_rows = (
            await self.db.execute(
                select(Order.status, func.count(Order.id))
                .where(*order_filters)
                .group_by(Order.status)
            )
        ).all()
        orders_by_status = {row[0]: int(row[1]) for row in status_rows}
        total_orders = sum(orders_by_status.values())

        top_rows = (
            await self.db.execute(
                select(
                    Service.id,
                    Service.title,
                    func.count(Order.id).label("orders_count"),
                    func.coalesce(func.sum(Order.total_price_cents), 0).label("revenue_cents"),
                )
                .join(Order, Order.service_id == Service.id)
                .where(*order_filters, Order.status.in_(["paid", "assigned", "in_progress", "completed"]))
                .group_by(Service.id, Service.title)
                .order_by(func.count(Order.id).desc())
                .limit(10)
            )
        ).all()
        top_services = [
            {
                "service_id": str(r.id),
                "title": r.title,
                "orders_count": int(r.orders_count),
                "revenue_cents": int(r.revenue_cents),
            }
            for r in top_rows
        ]

        completed_rows = (
            await self.db.execute(
                select(Order.paid_at, Order.created_at, Order.completed_at)
                .where(*order_filters, Order.status == "completed", Order.completed_at.is_not(None))
            )
        ).all()
        avg_completion_hours = 0.0
        if completed_rows:
            durations = [
                max(0.0, (r.completed_at - (r.paid_at or r.created_at)).total_seconds() / 3600.0)
                for r in completed_rows
            ]
            avg_completion_hours = round(sum(durations) / len(durations), 2)

        active_users = int(
            (await self.db.scalar(select(func.count(User.id)).where(User.is_active.is_(True), User.deleted_at.is_(None))))
            or 0
        )

        return {
            "gross_revenue_cents": gross_revenue_cents,
            "refunded_cents": refunded_cents,
            "net_revenue_cents": net_revenue_cents,
            "total_orders": total_orders,
            "orders_by_status": orders_by_status,
            "top_services": top_services,
            "avg_completion_hours": avg_completion_hours,
            "active_users": active_users,
        }

    async def list_audit_logs(self, limit: int = 100) -> list[AuditLogOut]:
        rows = (
            await self.db.execute(
                select(AuditLog)
                .options(joinedload(AuditLog.actor))
                .order_by(AuditLog.created_at.desc())
                .limit(limit)
            )
        ).scalars().all()
        return [
            AuditLogOut(
                id=a.id,
                actor_user_id=a.actor_user_id,
                actor_username=a.actor.username if a.actor else "Система",
                action=a.action,
                entity_type=a.entity_type,
                entity_id=a.entity_id,
                old_values_json=a.old_values_json,
                new_values_json=a.new_values_json,
                ip_address=a.ip_address,
                request_id=a.request_id,
                created_at=a.created_at,
            )
            for a in rows
        ]

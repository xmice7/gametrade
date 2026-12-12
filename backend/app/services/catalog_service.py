from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.core.exceptions import NotFoundError
from app.models.catalog import Category, Game, Service, ServiceOption, ServicePricingRule
from app.models.communication import Review
from app.models.order import Order
from app.models.user import User
from app.schemas.catalog import (
    CategoryOut,
    GameOut,
    PaginatedServicesOut,
    ServiceDetailOut,
    ServiceOptionOut,
    ServiceOptionRuleOut,
    ServicePricingRuleOut,
    ServiceSummaryOut,
)
from app.services.auth_service import compute_user_badge

class CatalogService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_games(self) -> list[GameOut]:
        rows = (
            await self.db.execute(
                select(Game).where(Game.is_active.is_(True)).order_by(Game.name.asc())
            )
        ).scalars().all()
        return [GameOut.model_validate(g) for g in rows]

    async def list_categories(self, game_slug: str | None = None) -> list[CategoryOut]:
        stmt: Select = select(Category).join(Game).where(Game.is_active.is_(True))
        if game_slug:
            stmt = stmt.where(Game.slug == game_slug)
        rows = (await self.db.execute(stmt.order_by(Category.sort_order.asc()))).scalars().all()
        return [CategoryOut.model_validate(c) for c in rows]

    async def list_services(
        self,
        *,
        game_slug: str | None = None,
        category_slug: str | None = None,
        pricing_model: str | None = None,
        search: str | None = None,
        sort: str = "popular",
        page: int = 1,
        page_size: int = 20,
    ) -> PaginatedServicesOut:
        filters = [Service.is_active.is_(True), Game.is_active.is_(True)]
        if game_slug:
            filters.append(Game.slug == game_slug)
        if category_slug:
            filters.append(Category.slug == category_slug)
        if pricing_model:
            filters.append(Service.pricing_model == pricing_model)
        if search:
            pattern = f"%{search.strip()}%"
            filters.append(
                Service.title.ilike(pattern) | Service.short_description.ilike(pattern)
            )

        count_stmt = (
            select(func.count(Service.id))
            .select_from(Service)
            .join(Game, Service.game_id == Game.id)
            .outerjoin(Category, Service.category_id == Category.id)
            .where(*filters)
        )
        total = int((await self.db.scalar(count_stmt)) or 0)

        reviews_agg = (
            select(
                Review.service_id.label("service_id"),
                func.coalesce(func.avg(Review.rating), 0).label("avg_rating"),
                func.count(Review.id).label("reviews_count"),
            )
            .group_by(Review.service_id)
            .subquery()
        )
        min_price_agg = (
            select(
                ServicePricingRule.service_id.label("service_id"),
                func.min(ServicePricingRule.amount_cents).label("min_price_cents"),
            )
            .where(
                ServicePricingRule.is_active.is_(True),
                ServicePricingRule.amount_cents.is_not(None),
                ServicePricingRule.rule_type.in_(
                    ["per_unit", "tiered_unit", "range_step", "item_price", "fixed_package", "time_rate"]
                ),
            )
            .group_by(ServicePricingRule.service_id)
            .subquery()
        )
        orders_agg = (
            select(
                Order.service_id.label("service_id"),
                func.count(Order.id).label("orders_count"),
            )
            .group_by(Order.service_id)
            .subquery()
        )

        stmt = (
            select(
                Service,
                Game.slug.label("game_slug"),
                Game.name.label("game_name"),
                Category.slug.label("category_slug"),
                Category.name.label("category_name"),
                User.username.label("seller_username"),
                User.email.label("seller_email"),
                User.avatar_url.label("seller_avatar_url"),
                func.coalesce(reviews_agg.c.avg_rating, 0.0).label("avg_rating"),
                func.coalesce(reviews_agg.c.reviews_count, 0).label("reviews_count"),
                min_price_agg.c.min_price_cents.label("min_price_cents"),
            )
            .join(Game, Service.game_id == Game.id)
            .outerjoin(Category, Service.category_id == Category.id)
            .outerjoin(User, Service.seller_id == User.id)
            .outerjoin(reviews_agg, reviews_agg.c.service_id == Service.id)
            .outerjoin(min_price_agg, min_price_agg.c.service_id == Service.id)
            .outerjoin(orders_agg, orders_agg.c.service_id == Service.id)
            .where(*filters)
        )

        if sort == "rating":
            stmt = stmt.order_by(func.coalesce(reviews_agg.c.avg_rating, 0.0).desc(), Service.title.asc())
        elif sort == "newest":
            stmt = stmt.order_by(Service.created_at.desc())
        elif sort == "price_asc":
            stmt = stmt.order_by(min_price_agg.c.min_price_cents.asc().nulls_last(), Service.title.asc())
        else:
            stmt = stmt.order_by(func.coalesce(orders_agg.c.orders_count, 0).desc(), Service.created_at.asc())

        offset = (page - 1) * page_size
        rows = (await self.db.execute(stmt.offset(offset).limit(page_size))).all()

        items = [
            ServiceSummaryOut(
                id=row.Service.id,
                game_id=row.Service.game_id,
                game_slug=row.game_slug,
                game_name=row.game_name,
                category_id=row.Service.category_id,
                category_slug=row.category_slug,
                category_name=row.category_name,
                slug=row.Service.slug,
                title=row.Service.title,
                short_description=row.Service.short_description,
                pricing_model=row.Service.pricing_model,
                currency=row.Service.currency,
                base_eta_hours=row.Service.base_eta_hours,
                requires_credentials=row.Service.requires_credentials,
                seller_id=row.Service.seller_id,
                seller_username=row.seller_username,
                seller_badge=compute_user_badge(row.seller_email),
                seller_avatar_url=row.seller_avatar_url,
                image_url=row.Service.image_url,
                auto_delivery=bool(row.Service.auto_delivery),
                stock_quantity=row.Service.stock_quantity,
                min_price_cents=row.min_price_cents,
                avg_rating=round(float(row.avg_rating or 0.0), 2),
                reviews_count=int(row.reviews_count or 0),
            )
            for row in rows
        ]
        return PaginatedServicesOut(items=items, total=total, page=page, page_size=page_size)

    async def get_service_detail(self, slug: str) -> ServiceDetailOut:
        service = await self.db.scalar(
            select(Service)
            .options(
                joinedload(Service.game),
                joinedload(Service.category),
                joinedload(Service.seller),
                selectinload(Service.options),
                selectinload(Service.pricing_rules),
                selectinload(Service.option_rules),
            )
            .where(Service.slug == slug, Service.is_active.is_(True))
        )
        if not service or not service.game.is_active:
            raise NotFoundError("Послугу не знайдено")

        stats = (
            await self.db.execute(
                select(
                    func.coalesce(func.avg(Review.rating), 0.0),
                    func.count(Review.id),
                ).where(Review.service_id == service.id)
            )
        ).one()

        active_options = [o for o in service.options if o.is_active]
        active_options.sort(key=lambda o: o.sort_order)
        active_rules = [r for r in service.pricing_rules if r.is_active]
        active_rules.sort(key=lambda r: r.priority)

        base_prices = [
            r.amount_cents
            for r in active_rules
            if r.amount_cents is not None
            and r.rule_type in {"per_unit", "tiered_unit", "range_step", "item_price", "fixed_package", "time_rate"}
        ]

        return ServiceDetailOut(
            id=service.id,
            game_id=service.game_id,
            game_slug=service.game.slug,
            game_name=service.game.name,
            category_id=service.category_id,
            category_slug=service.category.slug if service.category else None,
            category_name=service.category.name if service.category else None,
            slug=service.slug,
            title=service.title,
            short_description=service.short_description,
            description=service.description,
            pricing_model=service.pricing_model,
            currency=service.currency,
            base_eta_hours=service.base_eta_hours,
            requires_credentials=service.requires_credentials,
            seller_id=service.seller_id,
            seller_username=service.seller.username if service.seller else None,
            seller_badge=compute_user_badge(service.seller.email) if service.seller else None,
            seller_avatar_url=service.seller.avatar_url if service.seller else None,
            image_url=service.image_url,
            auto_delivery=bool(service.auto_delivery),
            stock_quantity=service.stock_quantity,
            min_price_cents=min(base_prices) if base_prices else None,
            avg_rating=round(float(stats[0] or 0.0), 2),
            reviews_count=int(stats[1] or 0),
            created_at=service.created_at,
            options=[ServiceOptionOut.model_validate(o) for o in active_options],
            pricing_rules=[ServicePricingRuleOut.model_validate(r) for r in active_rules],
            option_rules=[ServiceOptionRuleOut.model_validate(r) for r in service.option_rules],
        )

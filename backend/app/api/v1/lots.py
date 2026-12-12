import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.exceptions import ForbiddenError, NotFoundError, ValidationDomainError
from app.models.catalog import Category, Game, Service, ServiceOption, ServicePricingRule
from app.models.order import Order
from app.models.user import User
from app.schemas.lot import (
    FinanceTransactionOut,
    FinancesSummaryOut,
    LotCreateRequest,
    LotOut,
    LotUpdateRequest,
)

router = APIRouter(prefix="/lots", tags=["P2P Lots & Finances"])

def _normalize_items(raw_items: list[str]) -> list[str]:
    return [line.strip() for line in raw_items if line and line.strip()]

def _lot_to_out(svc: Service, orders_count: int = 0) -> LotOut:
    per_unit_rule = next(
        (r for r in svc.pricing_rules if r.is_active and r.amount_cents is not None),
        None,
    )
    price_cents = per_unit_rule.amount_cents if per_unit_rule and per_unit_rule.amount_cents is not None else 0
    items = list(svc.delivery_items_json or [])
    return LotOut(
        id=svc.id,
        slug=svc.slug,
        game_slug=svc.game.slug,
        game_name=svc.game.name,
        category_slug=svc.category.slug if svc.category else None,
        category_name=svc.category.name if svc.category else None,
        title=svc.title,
        description=svc.description,
        post_payment_message=svc.post_payment_message,
        image_url=svc.image_url,
        auto_delivery=bool(svc.auto_delivery),
        delivery_items=items,
        stock_quantity=svc.stock_quantity,
        price_cents=price_cents,
        is_active=svc.is_active,
        orders_count=orders_count,
        created_at=svc.created_at,
    )

async def _load_owned_lot(db: AsyncSession, lot_id: uuid.UUID, user: User) -> Service:
    svc = await db.scalar(
        select(Service)
        .options(
            joinedload(Service.game),
            joinedload(Service.category),
            selectinload(Service.options),
            selectinload(Service.pricing_rules),
        )
        .where(Service.id == lot_id)
    )
    if not svc:
        raise NotFoundError("Пропозицію не знайдено")
    if user.role.code != "administrator" and svc.seller_id != user.id:
        raise ForbiddenError("Ви можете керувати лише власними пропозиціями")
    return svc

@router.get("/my", response_model=list[LotOut])
async def list_my_lots(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    rows = (
        await db.execute(
            select(Service)
            .options(
                joinedload(Service.game),
                joinedload(Service.category),
                selectinload(Service.pricing_rules),
            )
            .where(Service.seller_id == current_user.id)
            .order_by(Service.created_at.desc())
        )
    ).scalars().all()

    lot_ids = [s.id for s in rows]
    counts_map: dict[uuid.UUID, int] = {}
    if lot_ids:
        cnt_rows = (
            await db.execute(
                select(Order.service_id, func.count(Order.id))
                .where(Order.service_id.in_(lot_ids))
                .group_by(Order.service_id)
            )
        ).all()
        counts_map = {sid: int(cnt) for sid, cnt in cnt_rows}

    return [_lot_to_out(s, counts_map.get(s.id, 0)) for s in rows]

@router.get("/finances", response_model=FinancesSummaryOut)
async def get_my_finances(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    orders = (
        await db.execute(
            select(Order)
            .options(joinedload(Order.customer), joinedload(Order.booster), joinedload(Order.snapshot))
            .where(or_(Order.customer_id == current_user.id, Order.booster_id == current_user.id))
            .order_by(Order.created_at.desc())
            .limit(100)
        )
    ).scalars().all()

    active_lots_count = int(
        (
            await db.scalar(
                select(func.count(Service.id)).where(
                    Service.seller_id == current_user.id,
                    Service.is_active.is_(True),
                )
            )
        )
        or 0
    )

    available_earnings_cents = 0
    escrow_earnings_cents = 0
    total_spent_cents = 0
    completed_sales_count = 0
    transactions: list[FinanceTransactionOut] = []

    for o in orders:
        title = o.snapshot.service_title if o.snapshot else o.order_number
        if o.booster_id == current_user.id:
            if o.status == "completed":
                earned = o.booster_earnings_cents or int(o.total_price_cents * o.booster_commission_percent / 100)
                available_earnings_cents += earned
                completed_sales_count += 1
                net = earned
            elif o.status in {"paid", "assigned", "in_progress"}:
                expected = int(o.total_price_cents * o.booster_commission_percent / 100)
                escrow_earnings_cents += expected
                net = expected
            else:
                net = 0
            transactions.append(
                FinanceTransactionOut(
                    id=o.id,
                    order_number=o.order_number,
                    title=title,
                    direction="sale",
                    status=o.status,
                    gross_cents=o.total_price_cents,
                    net_cents=net,
                    counterparty=o.customer.username if o.customer else None,
                    created_at=o.created_at,
                )
            )
        if o.customer_id == current_user.id:
            if o.status in {"paid", "assigned", "in_progress", "completed"}:
                total_spent_cents += o.total_price_cents
            transactions.append(
                FinanceTransactionOut(
                    id=o.id,
                    order_number=o.order_number,
                    title=title,
                    direction="purchase",
                    status=o.status,
                    gross_cents=o.total_price_cents,
                    net_cents=-o.total_price_cents if o.status != "refunded" else 0,
                    counterparty=o.booster.username if o.booster else None,
                    created_at=o.created_at,
                )
            )

    return FinancesSummaryOut(
        available_earnings_cents=available_earnings_cents,
        escrow_earnings_cents=escrow_earnings_cents,
        total_spent_cents=total_spent_cents,
        completed_sales_count=completed_sales_count,
        active_lots_count=active_lots_count,
        transactions=transactions,
    )

@router.get("/{lot_id}", response_model=LotOut)
async def get_lot_for_edit(
    lot_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = await _load_owned_lot(db, lot_id, current_user)
    cnt = int((await db.scalar(select(func.count(Order.id)).where(Order.service_id == svc.id))) or 0)
    return _lot_to_out(svc, cnt)

@router.post("", response_model=LotOut, status_code=status.HTTP_201_CREATED)
async def create_lot(
    payload: LotCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    game = await db.scalar(select(Game).where(Game.slug == payload.game_slug, Game.is_active.is_(True)))
    if not game:
        raise NotFoundError("Гру не знайдено")

    category: Category | None = None
    if payload.category_slug:
        category = await db.scalar(
            select(Category).where(
                Category.game_id == game.id, Category.slug == payload.category_slug
            )
        )
    if category is None:
        category = await db.scalar(
            select(Category).where(Category.game_id == game.id).order_by(Category.sort_order.asc())
        )

    items = _normalize_items(payload.delivery_items)
    if payload.auto_delivery and len(items) == 0:
        raise ValidationDomainError("Додайте хоча б один товар у список для автоматичної видачі")

    stock = len(items) if payload.auto_delivery else int(payload.stock_quantity or 1)
    desc = payload.description.strip() or payload.title.strip()
    slug = f"lot-{uuid.uuid4().hex[:10]}"

    svc = Service(
        game_id=game.id,
        category_id=category.id if category else None,
        seller_id=current_user.id,
        slug=slug,
        title=payload.title.strip(),
        short_description=payload.title.strip()[:280],
        description=desc,
        pricing_model="per_unit",
        currency="USD",
        base_eta_hours=1 if payload.auto_delivery else 6,
        requires_credentials=False,
        is_active=payload.is_active,
        post_payment_message=payload.post_payment_message.strip() if payload.post_payment_message else None,
        image_url=payload.image_url,
        auto_delivery=payload.auto_delivery,
        delivery_items_json=items if payload.auto_delivery else None,
        stock_quantity=stock,
    )
    db.add(svc)
    await db.flush()

    opt = ServiceOption(
        service_id=svc.id,
        code="quantity",
        label="Кількість (шт.)",
        option_type="number_range",
        group_name="params",
        is_required=True,
        min_value=1,
        max_value=max(stock, 1),
        step_value=1,
        sort_order=1,
    )
    db.add(opt)
    await db.flush()

    db.add(
        ServicePricingRule(
            service_id=svc.id,
            option_id=opt.id,
            rule_type="per_unit",
            unit_size=1,
            amount_cents=payload.price_cents,
            priority=10,
        )
    )
    await db.commit()
    loaded = await _load_owned_lot(db, svc.id, current_user)
    return _lot_to_out(loaded, 0)

@router.patch("/{lot_id}", response_model=LotOut)
async def update_lot(
    lot_id: uuid.UUID,
    payload: LotUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = await _load_owned_lot(db, lot_id, current_user)

    if payload.category_slug is not None:
        cat = await db.scalar(
            select(Category).where(
                Category.game_id == svc.game_id, Category.slug == payload.category_slug
            )
        )
        if cat:
            svc.category_id = cat.id

    if payload.title is not None:
        svc.title = payload.title.strip()
        svc.short_description = payload.title.strip()[:280]
    if payload.description is not None:
        svc.description = payload.description.strip() or svc.title
    if payload.post_payment_message is not None:
        svc.post_payment_message = payload.post_payment_message.strip() or None
    if payload.image_url is not None:
        svc.image_url = payload.image_url or None
    if payload.is_active is not None:
        svc.is_active = payload.is_active

    next_auto = svc.auto_delivery if payload.auto_delivery is None else payload.auto_delivery
    svc.auto_delivery = next_auto

    if payload.delivery_items is not None:
        items = _normalize_items(payload.delivery_items)
        svc.delivery_items_json = items if next_auto else None
        if next_auto:
            svc.stock_quantity = len(items)
    if not next_auto and payload.stock_quantity is not None:
        svc.stock_quantity = payload.stock_quantity
        svc.delivery_items_json = None

    if payload.price_cents is not None:
        rule = next((r for r in svc.pricing_rules if r.is_active), None)
        if rule:
            rule.amount_cents = payload.price_cents

    qty_opt = next((o for o in svc.options if o.code == "quantity"), None)
    if qty_opt and svc.stock_quantity is not None:
        qty_opt.max_value = max(svc.stock_quantity, 1)

    await db.commit()
    loaded = await _load_owned_lot(db, svc.id, current_user)
    cnt = int((await db.scalar(select(func.count(Order.id)).where(Order.service_id == svc.id))) or 0)
    return _lot_to_out(loaded, cnt)

@router.delete("/{lot_id}")
async def delete_or_archive_lot(
    lot_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    svc = await _load_owned_lot(db, lot_id, current_user)
    cnt = int((await db.scalar(select(func.count(Order.id)).where(Order.service_id == svc.id))) or 0)
    if cnt > 0:
        svc.is_active = False
        await db.commit()
        return {"status": "archived"}
    await db.delete(svc)
    await db.commit()
    return {"status": "deleted"}

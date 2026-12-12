import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.user import User
from app.schemas.admin import (
    AdminCategoryCreate,
    AdminCategoryUpdate,
    AdminConfirmPaymentRequest,
    AdminGameCreate,
    AdminGameUpdate,
    AdminOptionCreate,
    AdminOptionRuleCreate,
    AdminOptionUpdate,
    AdminPricingRuleCreate,
    AdminPricingRuleUpdate,
    AdminPromoCreate,
    AdminPromoUpdate,
    AdminRefundRequest,
    AdminServiceCreate,
    AdminServiceUpdate,
    AdminUserUpdate,
    AssignBoosterRequest,
    AuditLogOut,
)
from app.schemas.auth import MessageResponse, UserPublic
from app.schemas.catalog import (
    CategoryOut,
    GameOut,
    ServiceOptionOut,
    ServiceOptionRuleOut,
    ServicePricingRuleOut,
)
from app.schemas.order import OrderDetailOut, OrderSummaryOut
from app.schemas.payment import PaymentOut, RefundOut
from app.services.admin_service import AdminService
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/admin", tags=["Admin Panel"])

@router.get("/games", response_model=list[GameOut])
async def admin_list_games(
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_games()

@router.post("/games", response_model=GameOut, status_code=status.HTTP_201_CREATED)
async def admin_create_game(
    payload: AdminGameCreate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).create_game(admin, payload)

@router.patch("/games/{game_id}", response_model=GameOut)
async def admin_update_game(
    game_id: uuid.UUID,
    payload: AdminGameUpdate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).update_game(admin, game_id, payload)

@router.get("/categories", response_model=list[CategoryOut])
async def admin_list_categories(
    game_id: uuid.UUID | None = Query(default=None),
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_categories(game_id)

@router.post("/categories", response_model=CategoryOut, status_code=status.HTTP_201_CREATED)
async def admin_create_category(
    payload: AdminCategoryCreate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).create_category(admin, payload)

@router.patch("/categories/{cat_id}", response_model=CategoryOut)
async def admin_update_category(
    cat_id: uuid.UUID,
    payload: AdminCategoryUpdate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).update_category(admin, cat_id, payload)

@router.get("/services")
async def admin_list_services(
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_all_services()

@router.post("/services", status_code=status.HTTP_201_CREATED)
async def admin_create_service(
    payload: AdminServiceCreate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).create_service(admin, payload)

@router.patch("/services/{service_id}")
async def admin_update_service(
    service_id: uuid.UUID,
    payload: AdminServiceUpdate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).update_service(admin, service_id, payload)

@router.post("/services/{service_id}/options", response_model=ServiceOptionOut, status_code=status.HTTP_201_CREATED)
async def admin_add_option(
    service_id: uuid.UUID,
    payload: AdminOptionCreate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).add_option(admin, service_id, payload)

@router.patch("/options/{option_id}", response_model=ServiceOptionOut)
async def admin_update_option(
    option_id: uuid.UUID,
    payload: AdminOptionUpdate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).update_option(admin, option_id, payload)

@router.post(
    "/services/{service_id}/pricing-rules",
    response_model=ServicePricingRuleOut,
    status_code=status.HTTP_201_CREATED,
)
async def admin_add_pricing_rule(
    service_id: uuid.UUID,
    payload: AdminPricingRuleCreate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).add_pricing_rule(admin, service_id, payload)

@router.patch("/pricing-rules/{rule_id}", response_model=ServicePricingRuleOut)
async def admin_update_pricing_rule(
    rule_id: uuid.UUID,
    payload: AdminPricingRuleUpdate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).update_pricing_rule(admin, rule_id, payload)

@router.post(
    "/services/{service_id}/option-rules",
    response_model=ServiceOptionRuleOut,
    status_code=status.HTTP_201_CREATED,
)
async def admin_add_option_rule(
    service_id: uuid.UUID,
    payload: AdminOptionRuleCreate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).add_option_rule(admin, service_id, payload)

@router.get("/promo-codes")
async def admin_list_promos(
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_promos()

@router.post("/promo-codes", status_code=status.HTTP_201_CREATED)
async def admin_create_promo(
    payload: AdminPromoCreate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).create_promo(admin, payload)

@router.patch("/promo-codes/{promo_id}")
async def admin_update_promo(
    promo_id: uuid.UUID,
    payload: AdminPromoUpdate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).update_promo(admin, promo_id, payload)

@router.get("/users", response_model=list[UserPublic])
async def admin_list_users(
    role_code: str | None = Query(default=None),
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_users(role_code=role_code)

@router.get("/boosters", response_model=list[UserPublic])
async def admin_list_boosters(
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_users(role_code="booster")

@router.patch("/users/{user_id}", response_model=UserPublic)
async def admin_update_user(
    user_id: uuid.UUID,
    payload: AdminUserUpdate,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).update_user(admin, user_id, payload)

@router.get("/orders", response_model=list[OrderSummaryOut])
async def admin_list_orders(
    status_filter: str | None = Query(default=None, alias="status"),
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_orders(status_filter=status_filter)

@router.post("/orders/{order_id}/assign", response_model=OrderDetailOut)
async def admin_assign_booster(
    order_id: uuid.UUID,
    payload: AssignBoosterRequest,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).assign_booster(admin, order_id, payload)

@router.get("/payments", response_model=list[PaymentOut])
async def admin_list_payments(
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_payments()

@router.get("/refunds", response_model=list[RefundOut])
async def admin_list_refunds(
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_refunds()

@router.post("/payments/{payment_id}/confirm", response_model=PaymentOut)
async def admin_confirm_payment(
    payment_id: uuid.UUID,
    payload: AdminConfirmPaymentRequest | None = None,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    comment = payload.comment if payload else None
    return await PaymentService(db).admin_confirm_manual_payment(payment_id, admin, comment=comment)

@router.post("/payments/{payment_id}/refund", response_model=RefundOut)
async def admin_refund_payment(
    payment_id: uuid.UUID,
    payload: AdminRefundRequest,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await PaymentService(db).admin_refund_payment(
        payment_id=payment_id,
        admin=admin,
        amount_cents=payload.amount_cents,
        reason=payload.reason,
    )

@router.get("/reviews")
async def admin_list_reviews(
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_reviews()

@router.delete("/reviews/{review_id}", response_model=MessageResponse)
async def admin_delete_review(
    review_id: uuid.UUID,
    admin: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    await AdminService(db).delete_review(admin, review_id)
    return MessageResponse(message="Відгук видалено")

@router.get("/reports/summary")
async def admin_reports_summary(
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).get_reports_summary(date_from=date_from, date_to=date_to)

@router.get("/audit-logs", response_model=list[AuditLogOut])
async def admin_audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    _: User = Depends(require_roles("administrator")),
    db: AsyncSession = Depends(get_db),
):
    return await AdminService(db).list_audit_logs(limit=limit)

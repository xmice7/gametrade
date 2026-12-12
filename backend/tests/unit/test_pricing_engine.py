import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import AsyncMock

import pytest

from app.core.exceptions import ValidationDomainError
from app.models.catalog import (
    PromoCode,
    Service,
    ServiceOption,
    ServiceOptionRule,
    ServicePricingRule,
)
from app.services.pricing_engine import PricingEngine

def _make_fake_db(promo: PromoCode | None = None) -> AsyncMock:
    db = AsyncMock()
    db.scalar = AsyncMock(return_value=promo)
    return db

def _build_credits_service() -> Service:
    sid = uuid.uuid4()
    s = Service(
        id=sid,
        game_id=uuid.uuid4(),
        slug="credits-farming",
        title="Фарм срібла",
        short_description="Фарм",
        description="Фарм",
        pricing_model="per_unit",
        currency="USD",
        base_eta_hours=24,
        requires_credentials=True,
        is_active=True,
    )
    o_cred = ServiceOption(
        id=uuid.uuid4(),
        service_id=sid,
        code="credits_millions",
        label="Кількість срібла",
        option_type="number_range",
        is_required=True,
        min_value=1,
        max_value=100,
        step_value=1,
        sort_order=1,
        is_active=True,
    )
    o_wn8 = ServiceOption(
        id=uuid.uuid4(),
        service_id=sid,
        code="wn8_tier",
        label="WN8",
        option_type="choice",
        is_required=True,
        choices_json=[
            {"code": "standard", "label": "Standard"},
            {"code": "high", "label": "High"},
            {"code": "unicum", "label": "Unicum"},
            {"code": "super_unicum", "label": "Super Unicum"},
        ],
        sort_order=2,
        is_active=True,
    )
    o_exp = ServiceOption(
        id=uuid.uuid4(),
        service_id=sid,
        code="express",
        label="Express",
        option_type="checkbox",
        is_required=False,
        min_quantity=5,
        sort_order=3,
        is_active=True,
    )
    o_rep = ServiceOption(
        id=uuid.uuid4(),
        service_id=sid,
        code="replays",
        label="Replays",
        option_type="checkbox",
        is_required=False,
        sort_order=4,
        is_active=True,
    )
    s.options = [o_cred, o_wn8, o_exp, o_rep]
    s.pricing_rules = [
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_cred.id,
            rule_type="per_unit", unit_size=1, amount_cents=500, priority=10, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_wn8.id,
            rule_type="quality_multiplier", option_value_code="standard",
            percent_value=Decimal("0"), priority=20, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_wn8.id,
            rule_type="quality_multiplier", option_value_code="unicum",
            percent_value=Decimal("25"), priority=22, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_exp.id,
            rule_type="percent_add", percent_value=Decimal("25"),
            eta_multiplier=Decimal("0.65"), priority=30, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_rep.id,
            rule_type="percent_add", percent_value=Decimal("10"), priority=31, is_active=True,
        ),
    ]
    s.option_rules = []
    return s

def _build_personal_missions_service() -> Service:
    sid = uuid.uuid4()
    s = Service(
        id=sid,
        game_id=uuid.uuid4(),
        slug="personal-missions",
        title="Особисті бойові завдання",
        short_description="ЛБЗ",
        description="ЛБЗ",
        pricing_model="hybrid",
        currency="USD",
        base_eta_hours=48,
        requires_credentials=True,
        is_active=True,
    )
    o_pkg = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="package_mode", label="Режим",
        option_type="choice", is_required=True,
        choices_json=[{"code": "custom_items"}, {"code": "tank_obj_260"}, {"code": "campaign_2"}],
        sort_order=1, is_active=True,
    )
    o_mis = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="missions", label="Місії",
        option_type="multi_select", is_required=False, disabled_by_package=True,
        choices_json=[{"code": "union_1"}, {"code": "lt_15"}, {"code": "ht_15"}],
        sort_order=2, is_active=True,
    )
    o_exp = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="express", label="Express",
        option_type="checkbox", is_required=False, sort_order=3, is_active=True,
    )
    o_sup = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="super_express", label="Super Express",
        option_type="checkbox", is_required=False, sort_order=4, is_active=True,
    )
    s.options = [o_pkg, o_mis, o_exp, o_sup]
    s.pricing_rules = [
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_pkg.id,
            rule_type="fixed_package", option_value_code="tank_obj_260",
            amount_cents=15900, priority=10, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_pkg.id,
            rule_type="fixed_package", option_value_code="campaign_2",
            amount_cents=89900, priority=10, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_mis.id,
            rule_type="item_price", option_value_code="union_1",
            amount_cents=300, priority=20, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_mis.id,
            rule_type="item_price", option_value_code="lt_15",
            amount_cents=1500, priority=20, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_mis.id,
            rule_type="item_price", option_value_code="ht_15",
            amount_cents=1700, priority=20, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_exp.id,
            rule_type="percent_add", percent_value=Decimal("20"),
            eta_multiplier=Decimal("0.70"), priority=30, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_sup.id,
            rule_type="percent_add", percent_value=Decimal("50"),
            eta_multiplier=Decimal("0.50"), priority=31, is_active=True,
        ),
    ]
    s.option_rules = [
        ServiceOptionRule(
            id=uuid.uuid4(), service_id=sid,
            source_option_id=o_exp.id, target_option_id=o_sup.id, relation_type="excludes",
        ),
        ServiceOptionRule(
            id=uuid.uuid4(), service_id=sid,
            source_option_id=o_pkg.id, target_option_id=o_mis.id,
            relation_type="disables_when_value", condition_json={"values": ["tank_obj_260", "campaign_2"]},
        ),
    ]
    return s

def _build_onslaught_service() -> Service:
    sid = uuid.uuid4()
    s = Service(
        id=sid, game_id=uuid.uuid4(), slug="onslaught-rank-boost", title="Натиск",
        short_description="Натиск", description="Натиск", pricing_model="hybrid",
        currency="USD", base_eta_hours=36, requires_credentials=True, is_active=True,
    )
    o_mode = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="mode", label="Режим",
        option_type="choice", is_required=True,
        choices_json=[
            {"code": "rank_range"}, {"code": "legend_package"}, {"code": "hourly"}, {"code": "per_battle"}
        ],
        sort_order=1, is_active=True,
    )
    o_range = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="rating_range", label="Рейтинг",
        option_type="range_pair", is_required=False, min_value=0, max_value=4500, step_value=500,
        disabled_by_package=True, sort_order=2, is_active=True,
    )
    o_hours = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="hours_count", label="Години",
        option_type="number_range", is_required=False, min_value=1, max_value=50, step_value=1,
        disabled_by_package=True, sort_order=3, is_active=True,
    )
    o_season = ServiceOption(
        id=uuid.uuid4(), service_id=sid, code="season_missions", label="Сезонні місії",
        option_type="checkbox", is_required=False, min_base_amount_cents=2000,
        sort_order=4, is_active=True,
    )
    s.options = [o_mode, o_range, o_hours, o_season]
    s.pricing_rules = [
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_mode.id,
            rule_type="fixed_package", option_value_code="legend_package",
            amount_cents=34900, priority=10, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_range.id,
            rule_type="range_step", range_from=0, range_to=500, unit_size=500,
            amount_cents=2199, priority=11, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_range.id,
            rule_type="range_step", range_from=500, range_to=1000, unit_size=500,
            amount_cents=2699, priority=12, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_range.id,
            rule_type="range_step", range_from=1000, range_to=1500, unit_size=500,
            amount_cents=3299, priority=13, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_hours.id,
            rule_type="time_rate", unit_size=1, amount_cents=2000, priority=20, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid, option_id=o_season.id,
            rule_type="flat_add", amount_cents=4000, priority=30, is_active=True,
        ),
    ]
    s.option_rules = [
        ServiceOptionRule(
            id=uuid.uuid4(), service_id=sid,
            source_option_id=o_mode.id, target_option_id=o_range.id,
            relation_type="disables_when_value", condition_json={"values": ["legend_package", "hourly"]},
        ),
        ServiceOptionRule(
            id=uuid.uuid4(), service_id=sid,
            source_option_id=o_mode.id, target_option_id=o_hours.id,
            relation_type="disables_when_value", condition_json={"values": ["rank_range", "legend_package"]},
        ),
    ]
    return s

def _build_tech_tree_and_frontline() -> tuple[Service, Service]:
    sid4 = uuid.uuid4()
    s4 = Service(
        id=sid4, game_id=uuid.uuid4(), slug="tech-tree-leveling", title="XP",
        short_description="XP", description="XP", pricing_model="per_unit",
        currency="USD", base_eta_hours=30, requires_credentials=True, is_active=True,
    )
    o_xp = ServiceOption(
        id=uuid.uuid4(), service_id=sid4, code="xp_amount", label="XP",
        option_type="number_range", is_required=True, min_value=10000, max_value=500000,
        step_value=10000, sort_order=1, is_active=True,
    )
    o_cr = ServiceOption(
        id=uuid.uuid4(), service_id=sid4, code="extra_credits", label="Extra credits",
        option_type="number_range", is_required=False, min_value=0, max_value=50,
        step_value=1, sort_order=2, is_active=True,
    )
    o_bst = ServiceOption(
        id=uuid.uuid4(), service_id=sid4, code="has_boosters", label="Boosters",
        option_type="checkbox", is_required=False, sort_order=3, is_active=True,
    )
    s4.options = [o_xp, o_cr, o_bst]
    s4.pricing_rules = [
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid4, option_id=o_xp.id,
            rule_type="per_unit", unit_size=50000, amount_cents=1500, priority=10, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid4, option_id=o_cr.id,
            rule_type="unit_addon", unit_size=1, amount_cents=500, priority=20, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid4, option_id=o_bst.id,
            rule_type="discount_percent", percent_value=Decimal("10"), priority=30, is_active=True,
        ),
    ]
    s4.option_rules = []

    sid5 = uuid.uuid4()
    s5 = Service(
        id=sid5, game_id=uuid.uuid4(), slug="frontline", title="Frontline",
        short_description="FL", description="FL", pricing_model="hybrid",
        currency="USD", base_eta_hours=24, requires_credentials=True, is_active=True,
    )
    o_fmode = ServiceOption(
        id=uuid.uuid4(), service_id=sid5, code="package_mode", label="Mode",
        option_type="choice", is_required=True,
        choices_json=[{"code": "tier_range"}, {"code": "full_season"}],
        sort_order=1, is_active=True,
    )
    o_tiers = ServiceOption(
        id=uuid.uuid4(), service_id=sid5, code="frontline_tiers", label="Tiers",
        option_type="range_pair", is_required=False, min_value=0, max_value=20, step_value=1,
        disabled_by_package=True, sort_order=2, is_active=True,
    )
    s5.options = [o_fmode, o_tiers]
    s5.pricing_rules = [
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid5, option_id=o_fmode.id,
            rule_type="fixed_package", option_value_code="full_season",
            amount_cents=3499, priority=10, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid5, option_id=o_tiers.id,
            rule_type="tiered_unit", range_from=0, range_to=10, unit_size=1,
            amount_cents=150, priority=11, is_active=True,
        ),
        ServicePricingRule(
            id=uuid.uuid4(), service_id=sid5, option_id=o_tiers.id,
            rule_type="tiered_unit", range_from=10, range_to=20, unit_size=1,
            amount_cents=230, priority=12, is_active=True,
        ),
    ]
    s5.option_rules = [
        ServiceOptionRule(
            id=uuid.uuid4(), service_id=sid5,
            source_option_id=o_fmode.id, target_option_id=o_tiers.id,
            relation_type="disables_when_value", condition_json={"values": ["full_season"]},
        ),
    ]
    return s4, s5

async def test_per_unit_with_quality_and_express():
    svc = _build_credits_service()
    engine = PricingEngine(_make_fake_db())
    res = await engine.calculate_for_service(
        svc, {"credits_millions": 10, "wn8_tier": "unicum", "express": True}
    )
    assert res.breakdown.base_price_cents == 5000
    assert res.breakdown.quality_delta_cents == 1250
    assert res.breakdown.modifiers_total_cents == 1563
    assert res.breakdown.total_price_cents == 7813
    assert res.breakdown.estimated_hours == 16

async def test_item_selection_and_fixed_package():
    svc = _build_personal_missions_service()
    engine = PricingEngine(_make_fake_db())

    res_items = await engine.calculate_for_service(
        svc, {"package_mode": "custom_items", "missions": ["union_1", "lt_15"], "express": True}
    )
    assert res_items.breakdown.base_price_cents == 1800
    assert res_items.breakdown.modifiers_total_cents == 360
    assert res_items.breakdown.total_price_cents == 2160
    assert res_items.breakdown.estimated_hours == 34

    res_pkg = await engine.calculate_for_service(svc, {"package_mode": "tank_obj_260"})
    assert res_pkg.breakdown.base_price_cents == 15900
    assert res_pkg.breakdown.total_price_cents == 15900

async def test_range_and_time_based_onslaught():
    svc = _build_onslaught_service()
    engine = PricingEngine(_make_fake_db())

    res_range = await engine.calculate_for_service(
        svc,
        {"mode": "rank_range", "rating_range": {"from": 0, "to": 1500}, "season_missions": True},
    )
    assert res_range.breakdown.base_price_cents == 8197
    assert res_range.breakdown.modifiers_total_cents == 4000
    assert res_range.breakdown.total_price_cents == 12197

    res_time = await engine.calculate_for_service(svc, {"mode": "hourly", "hours_count": 3})
    assert res_time.breakdown.base_price_cents == 6000
    assert res_time.breakdown.total_price_cents == 6000

async def test_tech_tree_discount_and_frontline_tiered():
    s4, s5 = _build_tech_tree_and_frontline()
    engine = PricingEngine(_make_fake_db())

    r4 = await engine.calculate_for_service(
        s4, {"xp_amount": 100000, "extra_credits": 2, "has_boosters": True}
    )
    assert r4.breakdown.base_price_cents == 3000
    assert r4.breakdown.modifiers_total_cents == 1000
    assert r4.breakdown.discount_cents == 400
    assert r4.breakdown.total_price_cents == 3600

    r5 = await engine.calculate_for_service(
        s5, {"package_mode": "tier_range", "frontline_tiers": {"from": 0, "to": 15}}
    )
    assert r5.breakdown.base_price_cents == 2650
    assert r5.breakdown.total_price_cents == 2650

async def test_promo_code_application_and_rejections():
    svc = _build_credits_service()
    promo = PromoCode(
        id=uuid.uuid4(),
        code="WELCOME10",
        discount_percent=Decimal("10.00"),
        discount_flat_cents=None,
        min_order_cents=1500,
        max_uses=10,
        used_count=0,
        expires_at=datetime.now(timezone.utc) + timedelta(days=1),
        is_active=True,
    )
    engine = PricingEngine(_make_fake_db(promo=promo))
    res = await engine.calculate_for_service(
        svc, {"credits_millions": 10, "wn8_tier": "standard"}, promo_code_str="welcome10"
    )
    assert res.breakdown.total_price_cents == 4500
    assert res.breakdown.promo_discount_cents == 500
    assert res.breakdown.promo_code_applied == "WELCOME10"

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            svc, {"credits_millions": 2, "wn8_tier": "standard"}, promo_code_str="WELCOME10"
        )

    expired_promo = PromoCode(
        id=uuid.uuid4(),
        code="OLD",
        discount_percent=Decimal("10.00"),
        min_order_cents=0,
        max_uses=10,
        used_count=0,
        expires_at=datetime.now(timezone.utc) - timedelta(minutes=1),
        is_active=True,
    )
    with pytest.raises(ValidationDomainError):
        await PricingEngine(_make_fake_db(promo=expired_promo)).calculate_for_service(
            svc, {"credits_millions": 10, "wn8_tier": "standard"}, promo_code_str="OLD"
        )

async def test_invalid_configurations_rejected():
    credits_svc = _build_credits_service()
    missions_svc = _build_personal_missions_service()
    onslaught_svc = _build_onslaught_service()
    tech_svc, _ = _build_tech_tree_and_frontline()
    engine = PricingEngine(_make_fake_db())

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            credits_svc, {"credits_millions": 5, "wn8_tier": "standard", "hacked": True}
        )

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(credits_svc, {"credits_millions": 5})

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            credits_svc, {"credits_millions": 150, "wn8_tier": "standard"}
        )

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(tech_svc, {"xp_amount": 15000})

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            credits_svc, {"credits_millions": 3, "wn8_tier": "standard", "express": True}
        )

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            missions_svc,
            {
                "package_mode": "custom_items",
                "missions": ["lt_15"],
                "express": True,
                "super_express": True,
            },
        )

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            missions_svc,
            {"package_mode": "tank_obj_260", "missions": ["lt_15"]},
        )

    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            onslaught_svc, {"mode": "rank_range", "rating_range": {"from": 2000, "to": 1500}}
        )

    onslaught_svc.options[3].min_base_amount_cents = 5000
    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            onslaught_svc,
            {"mode": "hourly", "hours_count": 1, "season_missions": True},
        )

async def test_requires_option_rule():
    svc = _build_credits_service()
    o_wn8 = svc.options[1]
    o_rep = svc.options[3]
    svc.option_rules = [
        ServiceOptionRule(
            id=uuid.uuid4(),
            service_id=svc.id,
            source_option_id=o_rep.id,
            target_option_id=o_wn8.id,
            relation_type="requires",
        )
    ]
    o_exp = svc.options[2]
    svc.option_rules = [
        ServiceOptionRule(
            id=uuid.uuid4(),
            service_id=svc.id,
            source_option_id=o_rep.id,
            target_option_id=o_exp.id,
            relation_type="requires",
        )
    ]
    engine = PricingEngine(_make_fake_db())
    with pytest.raises(ValidationDomainError):
        await engine.calculate_for_service(
            svc, {"credits_millions": 10, "wn8_tier": "standard", "replays": True}
        )
    ok = await engine.calculate_for_service(
        svc, {"credits_millions": 10, "wn8_tier": "standard", "replays": True, "express": True}
    )
    assert ok.breakdown.total_price_cents == 6750

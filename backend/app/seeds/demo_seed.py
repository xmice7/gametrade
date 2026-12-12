import asyncio
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import AsyncSessionLocal
from app.core.security import encrypt_credentials, hash_password
from app.models.catalog import (
    Category,
    Game,
    PromoCode,
    Service,
    ServiceOption,
    ServiceOptionRule,
    ServicePricingRule,
)
from app.models.communication import Message, Notification, Review
from app.models.order import Order, OrderConfigurationSnapshot, OrderStatusHistory
from app.models.payment import Payment
from app.models.user import Role, User
from app.seeds.extra_games import seed_popular_games
from app.seeds.p2p_seed import seed_p2p_marketplace

async def seed_roles_and_users(db: AsyncSession) -> None:
    role_defs = [
        ("guest", "Гість", "Перегляд каталогу та конфігуратора"),
        ("customer", "Клієнт", "Оформлення, оплата, чат та відстеження власних замовлень"),
        ("booster", "Виконавець", "Виконання призначених замовлень та оновлення прогресу"),
        ("administrator", "Адміністратор", "Повне керування платформою, цінами, бустерами та поверненнями"),
    ]
    roles_by_code: dict[str, Role] = {}
    for code, name, desc in role_defs:
        role = await db.scalar(select(Role).where(Role.code == code))
        if not role:
            role = Role(code=code, name=name, description=desc)
            db.add(role)
            await db.flush()
        roles_by_code[code] = role

    test_users = [
        ("admin@gametrade-demo.com", "admin_oleksii", "AdminPass123!", "administrator", True),
        ("booster@gametrade-demo.com", "pro_tanker_ua", "BoosterPass123!", "booster", True),
        ("booster2@gametrade-demo.com", "unicum_ace", "BoosterPass123!", "booster", True),
        ("customer@gametrade-demo.com", "commander_ivan", "CustomerPass123!", "customer", True),
        ("customer2@gametrade-demo.com", "tankist_petro", "CustomerPass123!", "customer", True),
    ]
    for email, username, password, role_code, verified in test_users:
        user = await db.scalar(select(User).where(User.email == email))
        if not user:
            db.add(
                User(
                    role_id=roles_by_code[role_code].id,
                    email=email,
                    username=username,
                    password_hash=hash_password(password),
                    is_email_verified=verified,
                    is_active=True,
                )
            )
    await db.flush()

async def seed_catalog(db: AsyncSession) -> None:
    wot = await db.scalar(select(Game).where(Game.slug == "world-of-tanks"))
    if not wot:
        wot = Game(
            slug="world-of-tanks",
            name="World of Tanks",
            description="Тактичний танковий екшн: особисті бойові завдання, режим «Натиск», фарм срібла та прокачування техніки.",
            is_active=True,
        )
        db.add(wot)
        await db.flush()

    wot_cats_defs = [
        ("campaigns", "Виконання ЛБЗ", 1),
        ("ranked", "Буст", 2),
        ("farming", "Фарм срібла", 3),
        ("leveling", "Прокачування техніки", 4),
        ("coaching", "Навчання", 5),
        ("clans", "Клани та бонус-коди", 6),
    ]
    wot_cats: dict[str, Category] = {}
    for slug, name, sort_order in wot_cats_defs:
        cat = await db.scalar(
            select(Category).where(Category.game_id == wot.id, Category.slug == slug)
        )
        if not cat:
            cat = Category(game_id=wot.id, slug=slug, name=name, sort_order=sort_order)
            db.add(cat)
            await db.flush()
        wot_cats[slug] = cat

    if not await db.scalar(select(Service).where(Service.slug == "personal-missions")):
        s1 = Service(
            game_id=wot.id,
            category_id=wot_cats["campaigns"].id,
            slug="personal-missions",
            title="Особисті бойові завдання (ЛБЗ)",
            short_description="Виконання окремих місій (від $3), закриття фіналів на танк ($159–$399) або повної кампанії ($799–$899).",
            description="Гнучкий вибір конкретних бойових завдань або замовлення повного проходження кампанії під ключ (Object 260, Object 279(e)) без стороннього ПЗ.",
            pricing_model="hybrid",
            currency="USD",
            base_eta_hours=48,
            requires_credentials=True,
            is_active=True,
        )
        db.add(s1)
        await db.flush()

        o_pkg = ServiceOption(
            service_id=s1.id,
            code="package_mode",
            label="Режим замовлення",
            option_type="choice",
            group_name="mode",
            is_required=True,
            choices_json=[
                {"code": "custom_items", "label": "Вибір окремих місій"},
                {"code": "tank_obj_260", "label": "Пакет: Танк Object 260 ($159)"},
                {"code": "tank_chimera", "label": "Пакет: Танк Chimera ($219)"},
                {"code": "tank_obj_279e", "label": "Пакет: Танк Object 279(e) ($399)"},
                {"code": "campaign_1", "label": "Повна кампанія 1.0 ($799)"},
                {"code": "campaign_2", "label": "Повна кампанія 2.0 ($899)"},
            ],
            sort_order=1,
        )
        o_missions = ServiceOption(
            service_id=s1.id,
            code="missions",
            label="Оберіть конкретні місії",
            option_type="multi_select",
            group_name="items",
            disabled_by_package=True,
            choices_json=[
                {"code": "union_1", "label": "Союз-1: Базова розвідка", "price_cents": 300},
                {"code": "bloc_5", "label": "Блок-5: Тактична підтримка", "price_cents": 700},
                {"code": "spg_15", "label": "САУ-15: Фінальне завдання", "price_cents": 1000},
                {"code": "mt_15", "label": "СТ-15: Фінальне завдання", "price_cents": 1200},
                {"code": "td_15", "label": "ПТ-15: Фінальне завдання", "price_cents": 1400},
                {"code": "lt_15", "label": "ЛТ-15: Фінальне завдання", "price_cents": 1500},
                {"code": "ht_15", "label": "ВТ-15: Фінальне завдання", "price_cents": 1700},
            ],
            sort_order=2,
        )
        o_express = ServiceOption(
            service_id=s1.id,
            code="express",
            label="Express-виконання (+20%)",
            option_type="checkbox",
            group_name="speed",
            sort_order=3,
        )
        o_super = ServiceOption(
            service_id=s1.id,
            code="super_express",
            label="Super Express (+50%)",
            option_type="checkbox",
            group_name="speed",
            sort_order=4,
        )
        o_stream = ServiceOption(
            service_id=s1.id,
            code="live_stream",
            label="Приватна трансляція гри (+10%)",
            option_type="checkbox",
            group_name="extras",
            sort_order=5,
        )
        db.add_all([o_pkg, o_missions, o_express, o_super, o_stream])
        await db.flush()

        for code, cents in [
            ("tank_obj_260", 15900),
            ("tank_chimera", 21900),
            ("tank_obj_279e", 39900),
            ("campaign_1", 79900),
            ("campaign_2", 89900),
        ]:
            db.add(
                ServicePricingRule(
                    service_id=s1.id,
                    option_id=o_pkg.id,
                    rule_type="fixed_package",
                    option_value_code=code,
                    amount_cents=cents,
                    priority=10,
                )
            )
        for m_code, cents in [
            ("union_1", 300),
            ("bloc_5", 700),
            ("spg_15", 1000),
            ("mt_15", 1200),
            ("td_15", 1400),
            ("lt_15", 1500),
            ("ht_15", 1700),
        ]:
            db.add(
                ServicePricingRule(
                    service_id=s1.id,
                    option_id=o_missions.id,
                    rule_type="item_price",
                    option_value_code=m_code,
                    amount_cents=cents,
                    priority=20,
                )
            )
        db.add_all([
            ServicePricingRule(
                service_id=s1.id,
                option_id=o_express.id,
                rule_type="percent_add",
                percent_value=Decimal("20.00"),
                eta_multiplier=Decimal("0.70"),
                priority=30,
            ),
            ServicePricingRule(
                service_id=s1.id,
                option_id=o_super.id,
                rule_type="percent_add",
                percent_value=Decimal("50.00"),
                eta_multiplier=Decimal("0.50"),
                priority=31,
            ),
            ServicePricingRule(
                service_id=s1.id,
                option_id=o_stream.id,
                rule_type="percent_add",
                percent_value=Decimal("10.00"),
                priority=32,
            ),
            ServiceOptionRule(
                service_id=s1.id,
                source_option_id=o_express.id,
                target_option_id=o_super.id,
                relation_type="excludes",
            ),
            ServiceOptionRule(
                service_id=s1.id,
                source_option_id=o_super.id,
                target_option_id=o_express.id,
                relation_type="excludes",
            ),
            ServiceOptionRule(
                service_id=s1.id,
                source_option_id=o_pkg.id,
                target_option_id=o_missions.id,
                relation_type="disables_when_value",
                condition_json={
                    "values": [
                        "tank_obj_260",
                        "tank_chimera",
                        "tank_obj_279e",
                        "campaign_1",
                        "campaign_2",
                    ]
                },
            ),
        ])

    if not await db.scalar(select(Service).where(Service.slug == "onslaught-rank-boost")):
        s2 = Service(
            game_id=wot.id,
            category_id=wot_cats["ranked"].id,
            slug="onslaught-rank-boost",
            title="Ранговий буст «Натиск» (Onslaught)",
            short_description="Прогресивні блоки по 500 очок ($21.99–$90.99), пакет Legend ($349), або погодинно / за бої.",
            description="Підйом рейтингу в змагальному режимі Натиск: від залізного дивізіону до Легенди. Можна обрати діапазон очок, готовий пакет Legend або оплату за години/бої.",
            pricing_model="hybrid",
            currency="USD",
            base_eta_hours=36,
            requires_credentials=True,
            is_active=True,
        )
        db.add(s2)
        await db.flush()

        o_mode = ServiceOption(
            service_id=s2.id,
            code="mode",
            label="Формат бусту",
            option_type="choice",
            group_name="mode",
            is_required=True,
            choices_json=[
                {"code": "rank_range", "label": "Діапазон рейтингу (0–4500 очок)"},
                {"code": "legend_package", "label": "Пакет «Легенда» ($349)"},
                {"code": "hourly", "label": "Погодинна гра ($20/год)"},
                {"code": "per_battle", "label": "За кількість боїв ($2/бій)"},
            ],
            sort_order=1,
        )
        o_range = ServiceOption(
            service_id=s2.id,
            code="rating_range",
            label="Діапазон очок Натиску",
            option_type="range_pair",
            group_name="params",
            min_value=0,
            max_value=4500,
            step_value=500,
            disabled_by_package=True,
            sort_order=2,
        )
        o_hours = ServiceOption(
            service_id=s2.id,
            code="hours_count",
            label="Кількість годин гри",
            option_type="number_range",
            group_name="params",
            min_value=1,
            max_value=50,
            step_value=1,
            disabled_by_package=True,
            sort_order=3,
        )
        o_battles = ServiceOption(
            service_id=s2.id,
            code="battles_count",
            label="Кількість боїв",
            option_type="number_range",
            group_name="params",
            min_value=5,
            max_value=200,
            step_value=5,
            disabled_by_package=True,
            sort_order=4,
        )
        o_season = ServiceOption(
            service_id=s2.id,
            code="season_missions",
            label="Сезонні завдання (+$40)",
            option_type="checkbox",
            group_name="extras",
            min_base_amount_cents=2000,
            sort_order=5,
        )
        o_express2 = ServiceOption(
            service_id=s2.id,
            code="express",
            label="Express-черга (+20%)",
            option_type="checkbox",
            group_name="speed",
            sort_order=6,
        )
        o_coaching = ServiceOption(
            service_id=s2.id,
            code="coaching",
            label="Онлайн-коучинг у взводі (+15%)",
            option_type="checkbox",
            group_name="extras",
            sort_order=7,
        )
        db.add_all([o_mode, o_range, o_hours, o_battles, o_season, o_express2, o_coaching])
        await db.flush()

        db.add(
            ServicePricingRule(
                service_id=s2.id,
                option_id=o_mode.id,
                rule_type="fixed_package",
                option_value_code="legend_package",
                amount_cents=34900,
                priority=10,
            )
        )
        block_prices = [
            (0, 500, 2199),
            (500, 1000, 2699),
            (1000, 1500, 3299),
            (1500, 2000, 4099),
            (2000, 2500, 4999),
            (2500, 3000, 5999),
            (3000, 3500, 7099),
            (3500, 4000, 8099),
            (4000, 4500, 9099),
        ]
        for idx, (rf, rt, cents) in enumerate(block_prices, start=1):
            db.add(
                ServicePricingRule(
                    service_id=s2.id,
                    option_id=o_range.id,
                    rule_type="range_step",
                    range_from=rf,
                    range_to=rt,
                    unit_size=500,
                    amount_cents=cents,
                    priority=10 + idx,
                )
            )
        db.add_all([
            ServicePricingRule(
                service_id=s2.id,
                option_id=o_hours.id,
                rule_type="time_rate",
                unit_size=1,
                amount_cents=2000,
                priority=25,
            ),
            ServicePricingRule(
                service_id=s2.id,
                option_id=o_battles.id,
                rule_type="time_rate",
                unit_size=1,
                amount_cents=200,
                priority=26,
            ),
            ServicePricingRule(
                service_id=s2.id,
                option_id=o_season.id,
                rule_type="flat_add",
                amount_cents=4000,
                priority=30,
            ),
            ServicePricingRule(
                service_id=s2.id,
                option_id=o_express2.id,
                rule_type="percent_add",
                percent_value=Decimal("20.00"),
                eta_multiplier=Decimal("0.70"),
                priority=31,
            ),
            ServicePricingRule(
                service_id=s2.id,
                option_id=o_coaching.id,
                rule_type="percent_add",
                percent_value=Decimal("15.00"),
                priority=32,
            ),
            ServiceOptionRule(
                service_id=s2.id,
                source_option_id=o_mode.id,
                target_option_id=o_range.id,
                relation_type="disables_when_value",
                condition_json={"values": ["legend_package", "hourly", "per_battle"]},
            ),
            ServiceOptionRule(
                service_id=s2.id,
                source_option_id=o_mode.id,
                target_option_id=o_hours.id,
                relation_type="disables_when_value",
                condition_json={"values": ["rank_range", "legend_package", "per_battle"]},
            ),
            ServiceOptionRule(
                service_id=s2.id,
                source_option_id=o_mode.id,
                target_option_id=o_battles.id,
                relation_type="disables_when_value",
                condition_json={"values": ["rank_range", "legend_package", "hourly"]},
            ),
        ])

    if not await db.scalar(select(Service).where(Service.slug == "credits-farming")):
        s3 = Service(
            game_id=wot.id,
            category_id=wot_cats["farming"].id,
            slug="credits-farming",
            title="Фарм срібла (кредитів)",
            short_description="Швидкий фарм срібла від 1M до 100M за тарифом $5 за 1M із вибором рівня WN8.",
            description="Фарм ігрових кредитів на преміум-техніці 8 рівня з одночасним підтриманням обраного рейтингу ефективності WN8 та збереженням реплеїв.",
            pricing_model="per_unit",
            currency="USD",
            base_eta_hours=24,
            requires_credentials=True,
            is_active=True,
        )
        db.add(s3)
        await db.flush()

        o_cred = ServiceOption(
            service_id=s3.id,
            code="credits_millions",
            label="Кількість срібла (млн)",
            option_type="number_range",
            group_name="params",
            is_required=True,
            min_value=1,
            max_value=100,
            step_value=1,
            sort_order=1,
        )
        o_wn8 = ServiceOption(
            service_id=s3.id,
            code="wn8_tier",
            label="Цільовий рівень WN8",
            option_type="choice",
            group_name="quality",
            is_required=True,
            choices_json=[
                {"code": "standard", "label": "Стандарт (1500+ WN8)"},
                {"code": "high", "label": "Високий (2200+ WN8, +15%)"},
                {"code": "unicum", "label": "Unicum (2800+ WN8, +25%)"},
                {"code": "super_unicum", "label": "Super Unicum (3400+ WN8, +35%)"},
            ],
            sort_order=2,
        )
        o_exp3 = ServiceOption(
            service_id=s3.id,
            code="express",
            label="Express-фарм (+25%, від 5M)",
            option_type="checkbox",
            group_name="speed",
            min_quantity=5,
            sort_order=3,
        )
        o_replays = ServiceOption(
            service_id=s3.id,
            code="replays",
            label="Архів усіх реплеїв (+10%)",
            option_type="checkbox",
            group_name="extras",
            sort_order=4,
        )
        db.add_all([o_cred, o_wn8, o_exp3, o_replays])
        await db.flush()

        db.add_all([
            ServicePricingRule(
                service_id=s3.id,
                option_id=o_cred.id,
                rule_type="per_unit",
                unit_size=1,
                amount_cents=500,
                priority=10,
            ),
            ServicePricingRule(
                service_id=s3.id,
                option_id=o_wn8.id,
                rule_type="quality_multiplier",
                option_value_code="standard",
                percent_value=Decimal("0.00"),
                priority=20,
            ),
            ServicePricingRule(
                service_id=s3.id,
                option_id=o_wn8.id,
                rule_type="quality_multiplier",
                option_value_code="high",
                percent_value=Decimal("15.00"),
                priority=21,
            ),
            ServicePricingRule(
                service_id=s3.id,
                option_id=o_wn8.id,
                rule_type="quality_multiplier",
                option_value_code="unicum",
                percent_value=Decimal("25.00"),
                priority=22,
            ),
            ServicePricingRule(
                service_id=s3.id,
                option_id=o_wn8.id,
                rule_type="quality_multiplier",
                option_value_code="super_unicum",
                percent_value=Decimal("35.00"),
                priority=23,
            ),
            ServicePricingRule(
                service_id=s3.id,
                option_id=o_exp3.id,
                rule_type="percent_add",
                percent_value=Decimal("25.00"),
                eta_multiplier=Decimal("0.65"),
                priority=30,
            ),
            ServicePricingRule(
                service_id=s3.id,
                option_id=o_replays.id,
                rule_type="percent_add",
                percent_value=Decimal("10.00"),
                priority=31,
            ),
        ])

    if not await db.scalar(select(Service).where(Service.slug == "tech-tree-leveling")):
        s4 = Service(
            game_id=wot.id,
            category_id=wot_cats["leveling"].id,
            slug="tech-tree-leveling",
            title="Прокачування гілки техніки (досвід XP)",
            short_description="Фарм бойового досвіду від 10K до 500K XP за тарифом $15 за 50K XP зі знижкою за власні резерви.",
            description="Відкриття потрібних модулів та машин у дереві досліджень World of Tanks. Наявність власних особистих резервів надає знижку 10%.",
            pricing_model="per_unit",
            currency="USD",
            base_eta_hours=30,
            requires_credentials=True,
            is_active=True,
        )
        db.add(s4)
        await db.flush()

        o_xp = ServiceOption(
            service_id=s4.id,
            code="xp_amount",
            label="Необхідний досвід (XP)",
            option_type="number_range",
            group_name="params",
            is_required=True,
            min_value=10000,
            max_value=500000,
            step_value=10000,
            sort_order=1,
        )
        o_extra_cr = ServiceOption(
            service_id=s4.id,
            code="extra_credits",
            label="Додаткові кредити (млн, +$5/1M)",
            option_type="number_range",
            group_name="extras",
            min_value=0,
            max_value=50,
            step_value=1,
            sort_order=2,
        )
        o_boosters = ServiceOption(
            service_id=s4.id,
            code="has_boosters",
            label="Маю власні резерви на досвід (-10%)",
            option_type="checkbox",
            group_name="discounts",
            sort_order=3,
        )
        db.add_all([o_xp, o_extra_cr, o_boosters])
        await db.flush()

        db.add_all([
            ServicePricingRule(
                service_id=s4.id,
                option_id=o_xp.id,
                rule_type="per_unit",
                unit_size=50000,
                amount_cents=1500,
                priority=10,
            ),
            ServicePricingRule(
                service_id=s4.id,
                option_id=o_extra_cr.id,
                rule_type="unit_addon",
                unit_size=1,
                amount_cents=500,
                priority=20,
            ),
            ServicePricingRule(
                service_id=s4.id,
                option_id=o_boosters.id,
                rule_type="discount_percent",
                percent_value=Decimal("10.00"),
                priority=30,
            ),
        ])

    if not await db.scalar(select(Service).where(Service.slug == "frontline")):
        s5 = Service(
            game_id=wot.id,
            category_id=wot_cats["ranked"].id,
            slug="frontline",
            title="Режим «Лінія фронту» (Frontline)",
            short_description="$1.50 за рівень (1–10), $2.30 за рівень (11–20) або повний сезон за $34.99.",
            description="Швидке закриття етапів події «Лінія фронту» з максимальним рангом генерала в боях та попутним фармом кредитів.",
            pricing_model="hybrid",
            currency="USD",
            base_eta_hours=24,
            requires_credentials=True,
            is_active=True,
        )
        db.add(s5)
        await db.flush()

        o_fmode = ServiceOption(
            service_id=s5.id,
            code="package_mode",
            label="Варіант проходження",
            option_type="choice",
            group_name="mode",
            is_required=True,
            choices_json=[
                {"code": "tier_range", "label": "Вибір діапазону рівнів (0–20)"},
                {"code": "full_season", "label": "Повний пакет (1–20 рівні за $34.99)"},
            ],
            sort_order=1,
        )
        o_tiers = ServiceOption(
            service_id=s5.id,
            code="frontline_tiers",
            label="Рівні Лінії фронту",
            option_type="range_pair",
            group_name="params",
            min_value=0,
            max_value=20,
            step_value=1,
            disabled_by_package=True,
            sort_order=2,
        )
        o_fcred = ServiceOption(
            service_id=s5.id,
            code="extra_credits",
            label="Додаткове срібло (млн, +$4.50/1M)",
            option_type="number_range",
            group_name="extras",
            min_value=0,
            max_value=40,
            step_value=1,
            sort_order=3,
        )
        db.add_all([o_fmode, o_tiers, o_fcred])
        await db.flush()

        db.add_all([
            ServicePricingRule(
                service_id=s5.id,
                option_id=o_fmode.id,
                rule_type="fixed_package",
                option_value_code="full_season",
                amount_cents=3499,
                priority=10,
            ),
            ServicePricingRule(
                service_id=s5.id,
                option_id=o_tiers.id,
                rule_type="tiered_unit",
                range_from=0,
                range_to=10,
                unit_size=1,
                amount_cents=150,
                priority=11,
            ),
            ServicePricingRule(
                service_id=s5.id,
                option_id=o_tiers.id,
                rule_type="tiered_unit",
                range_from=10,
                range_to=20,
                unit_size=1,
                amount_cents=230,
                priority=12,
            ),
            ServicePricingRule(
                service_id=s5.id,
                option_id=o_fcred.id,
                rule_type="unit_addon",
                unit_size=1,
                amount_cents=450,
                priority=20,
            ),
            ServiceOptionRule(
                service_id=s5.id,
                source_option_id=o_fmode.id,
                target_option_id=o_tiers.id,
                relation_type="disables_when_value",
                condition_json={"values": ["full_season"]},
            ),
        ])

    cs2 = await db.scalar(select(Game).where(Game.slug == "counter-strike-2"))
    if not cs2:
        cs2 = Game(
            slug="counter-strike-2",
            name="Counter-Strike 2",
            description="Змагальний шутер: буст рейтингу Premier у соло або дуо-режимі без зміни схеми бази даних.",
            is_active=True,
        )
        db.add(cs2)
        await db.flush()

    cs2_cat = await db.scalar(
        select(Category).where(Category.game_id == cs2.id, Category.slug == "premier-rating")
    )
    if not cs2_cat:
        cs2_cat = Category(game_id=cs2.id, slug="premier-rating", name="Рейтинг Premier", sort_order=1)
        db.add(cs2_cat)
        await db.flush()

    if not await db.scalar(select(Service).where(Service.slug == "cs2-premier-boost")):
        s_cs2 = Service(
            game_id=cs2.id,
            category_id=cs2_cat.id,
            slug="cs2-premier-boost",
            title="Буст рейтингу CS2 Premier",
            short_description="Підвищення рейтингу Premier (1000–25000 CS Rating) із можливістю гри в паті.",
            description="Друга гра на тій самій універсальній схемі БД: покрокові тарифи за 1000 очок CS Rating та додаткові опції.",
            pricing_model="range",
            currency="USD",
            base_eta_hours=24,
            requires_credentials=False,
            is_active=True,
        )
        db.add(s_cs2)
        await db.flush()

        o_cs_range = ServiceOption(
            service_id=s_cs2.id,
            code="premier_range",
            label="Діапазон CS Rating",
            option_type="range_pair",
            group_name="params",
            is_required=True,
            min_value=1000,
            max_value=25000,
            step_value=1000,
            sort_order=1,
        )
        o_duo = ServiceOption(
            service_id=s_cs2.id,
            code="duo_queue",
            label="Гра в паті з бустером (Self-Play, +35%)",
            option_type="checkbox",
            group_name="extras",
            sort_order=2,
        )
        o_cs_exp = ServiceOption(
            service_id=s_cs2.id,
            code="express",
            label="Express-старт (+20%)",
            option_type="checkbox",
            group_name="speed",
            sort_order=3,
        )
        db.add_all([o_cs_range, o_duo, o_cs_exp])
        await db.flush()

        db.add_all([
            ServicePricingRule(
                service_id=s_cs2.id,
                option_id=o_cs_range.id,
                rule_type="range_step",
                range_from=1000,
                range_to=10000,
                unit_size=1000,
                amount_cents=600,
                priority=10,
            ),
            ServicePricingRule(
                service_id=s_cs2.id,
                option_id=o_cs_range.id,
                rule_type="range_step",
                range_from=10000,
                range_to=20000,
                unit_size=1000,
                amount_cents=1200,
                priority=11,
            ),
            ServicePricingRule(
                service_id=s_cs2.id,
                option_id=o_cs_range.id,
                rule_type="range_step",
                range_from=20000,
                range_to=25000,
                unit_size=1000,
                amount_cents=2200,
                priority=12,
            ),
            ServicePricingRule(
                service_id=s_cs2.id,
                option_id=o_duo.id,
                rule_type="percent_add",
                percent_value=Decimal("35.00"),
                priority=20,
            ),
            ServicePricingRule(
                service_id=s_cs2.id,
                option_id=o_cs_exp.id,
                rule_type="percent_add",
                percent_value=Decimal("20.00"),
                eta_multiplier=Decimal("0.75"),
                priority=21,
            ),
        ])

    promos = [
        ("WELCOME10", Decimal("10.00"), None, 1500, 100),
        ("FLAT5", None, 500, 2500, 50),
    ]
    for code, pct, flat, min_ord, max_u in promos:
        if not await db.scalar(select(PromoCode).where(PromoCode.code == code)):
            db.add(
                PromoCode(
                    code=code,
                    discount_percent=pct,
                    discount_flat_cents=flat,
                    min_order_cents=min_ord,
                    max_uses=max_u,
                    is_active=True,
                )
            )
    await db.flush()
    await seed_popular_games(db)

async def seed_demo_orders(db: AsyncSession) -> None:
    existing_orders = int((await db.scalar(select(func.count(Order.id)))) or 0)
    if existing_orders > 0:
        return

    customer = await db.scalar(select(User).where(User.email == "customer@gametrade-demo.com"))
    booster = await db.scalar(select(User).where(User.email == "booster@gametrade-demo.com"))
    admin = await db.scalar(select(User).where(User.email == "admin@gametrade-demo.com"))
    svc_credits = await db.scalar(select(Service).where(Service.slug == "credits-farming"))
    svc_missions = await db.scalar(select(Service).where(Service.slug == "personal-missions"))
    svc_tech = await db.scalar(select(Service).where(Service.slug == "tech-tree-leveling"))

    if not (customer and booster and admin and svc_credits and svc_missions and svc_tech):
        return

    now = datetime.now(timezone.utc)

    o1 = Order(
        order_number="GT-2026-000001",
        customer_id=customer.id,
        booster_id=booster.id,
        service_id=svc_credits.id,
        status="completed",
        total_price_cents=6250,
        booster_commission_percent=70,
        booster_earnings_cents=4375,
        currency="USD",
        progress_percent=100,
        credentials_encrypted=None,
        customer_comment="Демо-замовлення: фарм 10M срібла на премах 8 рівня",
        expires_at=now - timedelta(days=2),
        paid_at=now - timedelta(days=2),
        completed_at=now - timedelta(days=1),
        created_at=now - timedelta(days=2),
    )
    db.add(o1)
    await db.flush()
    db.add(
        OrderConfigurationSnapshot(
            order_id=o1.id,
            service_title=svc_credits.title,
            pricing_model=svc_credits.pricing_model,
            selected_options_json={"credits_millions": 10, "wn8_tier": "unicum"},
            price_breakdown_json={"base_price_cents": 5000, "quality_delta_cents": 1250, "total_price_cents": 6250},
            base_price_cents=5000,
            modifiers_total_cents=0,
            discount_cents=0,
            total_price_cents=6250,
            estimated_hours=24,
        )
    )
    for fst, tst, actor, cmt in [
        (None, "awaiting_payment", customer.id, "Створено замовлення"),
        ("awaiting_payment", "paid", None, "Тестовий платіж підтверджено"),
        ("paid", "assigned", admin.id, "Призначено бустера pro_tanker_ua"),
        ("assigned", "in_progress", booster.id, "Роботу розпочато"),
        ("in_progress", "completed", booster.id, "Усі 10M кредитів успішно нафармлено"),
    ]:
        db.add(OrderStatusHistory(order_id=o1.id, from_status=fst, to_status=tst, changed_by_user_id=actor, comment=cmt))

    db.add(
        Payment(
            order_id=o1.id,
            provider="stripe",
            provider_session_id="cs_test_demo_completed_001",
            provider_payment_intent_id="pi_test_demo_completed_001",
            amount_cents=6250,
            currency="USD",
            status="succeeded",
        )
    )
    db.add(
        Review(
            order_id=o1.id,
            service_id=svc_credits.id,
            customer_id=customer.id,
            rating=5,
            comment="Все виконано за добу, стата WN8 вище 3000, рекомендую!",
        )
    )

    o2 = Order(
        order_number="GT-2026-000002",
        customer_id=customer.id,
        booster_id=booster.id,
        service_id=svc_missions.id,
        status="in_progress",
        total_price_cents=15900,
        booster_commission_percent=70,
        booster_earnings_cents=0,
        currency="USD",
        progress_percent=45,
        credentials_encrypted=encrypt_credentials(
            {"game_login": "demo_tanker@test.local", "game_password": "FakeDemoPassword123", "server_region": "EU"}
        ),
        customer_comment="Грайте у вечірній прайм-тайм",
        expires_at=now - timedelta(hours=5),
        paid_at=now - timedelta(hours=5),
        created_at=now - timedelta(hours=5),
    )
    db.add(o2)
    await db.flush()
    db.add(
        OrderConfigurationSnapshot(
            order_id=o2.id,
            service_title=svc_missions.title,
            pricing_model=svc_missions.pricing_model,
            selected_options_json={"package_mode": "tank_obj_260"},
            price_breakdown_json={"base_price_cents": 15900, "total_price_cents": 15900},
            base_price_cents=15900,
            modifiers_total_cents=0,
            discount_cents=0,
            total_price_cents=15900,
            estimated_hours=48,
        )
    )
    for fst, tst, actor, cmt in [
        (None, "awaiting_payment", customer.id, "Створено замовлення"),
        ("awaiting_payment", "paid", None, "Тестовий платіж підтверджено"),
        ("paid", "assigned", admin.id, "Призначено бустера pro_tanker_ua"),
        ("assigned", "in_progress", booster.id, "Розпочато проходження ЛБЗ на Object 260"),
    ]:
        db.add(OrderStatusHistory(order_id=o2.id, from_status=fst, to_status=tst, changed_by_user_id=actor, comment=cmt))
    db.add(
        Payment(
            order_id=o2.id,
            provider="stripe",
            provider_session_id="cs_test_demo_inprogress_002",
            provider_payment_intent_id="pi_test_demo_inprogress_002",
            amount_cents=15900,
            currency="USD",
            status="succeeded",
        )
    )
    db.add_all([
        Message(order_id=o2.id, sender_id=customer.id, body="Вітаю! Коли плануєте старт?"),
        Message(order_id=o2.id, sender_id=booster.id, body="Доброго дня! Уже в боях, 45% завдань виконано."),
    ])
    db.add(
        Notification(
            user_id=customer.id,
            order_id=o2.id,
            event_type="order_assigned",
            title="Виконавця призначено",
            body="На замовлення GT-2026-000002 призначено бустера pro_tanker_ua.",
        )
    )

    o3 = Order(
        order_number="GT-2026-000003",
        customer_id=customer.id,
        service_id=svc_tech.id,
        status="awaiting_payment",
        total_price_cents=3000,
        booster_commission_percent=70,
        booster_earnings_cents=0,
        currency="USD",
        progress_percent=0,
        credentials_encrypted=encrypt_credentials(
            {"game_login": "demo_xp@test.local", "game_password": "FakePassword456", "server_region": "EU"}
        ),
        expires_at=now + timedelta(minutes=25),
        created_at=now,
    )
    db.add(o3)
    await db.flush()
    db.add(
        OrderConfigurationSnapshot(
            order_id=o3.id,
            service_title=svc_tech.title,
            pricing_model=svc_tech.pricing_model,
            selected_options_json={"xp_amount": 100000},
            price_breakdown_json={"base_price_cents": 3000, "total_price_cents": 3000},
            base_price_cents=3000,
            modifiers_total_cents=0,
            discount_cents=0,
            total_price_cents=3000,
            estimated_hours=30,
        )
    )
    db.add(
        OrderStatusHistory(
            order_id=o3.id,
            from_status=None,
            to_status="awaiting_payment",
            changed_by_user_id=customer.id,
            comment="Створено замовлення, очікується оплата",
        )
    )

async def seed_all(db: AsyncSession) -> None:
    await seed_roles_and_users(db)
    await seed_catalog(db)
    await seed_p2p_marketplace(db)
    await seed_demo_orders(db)
    await db.commit()

async def main() -> None:
    async with AsyncSessionLocal() as db:
        await seed_all(db)
    print("Demo seed completed successfully.")

if __name__ == "__main__":
    asyncio.run(main())

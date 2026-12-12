import uuid
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import Category, Game, Service, ServiceOption, ServicePricingRule
from app.models.user import User

async def _ensure_category(
    db: AsyncSession, game: Game, slug: str, name: str, sort_order: int = 5
) -> Category:
    cat = await db.scalar(
        select(Category).where(Category.game_id == game.id, Category.slug == slug)
    )
    if not cat:
        cat = Category(game_id=game.id, slug=slug, name=name, sort_order=sort_order)
        db.add(cat)
        await db.flush()
    return cat

async def _ensure_p2p_lot(
    db: AsyncSession,
    *,
    game: Game,
    category: Category,
    seller: User,
    slug: str,
    title: str,
    description: str,
    price_cents: int,
    stock_quantity: int,
    auto_delivery: bool = False,
    delivery_items: list[str] | None = None,
    post_payment_message: str | None = None,
    image_url: str | None = None,
) -> None:
    existing = await db.scalar(select(Service).where(Service.slug == slug))
    if existing:
        return

    svc = Service(
        game_id=game.id,
        category_id=category.id,
        seller_id=seller.id,
        slug=slug,
        title=title,
        short_description=title[:280],
        description=description,
        pricing_model="per_unit",
        currency="USD",
        base_eta_hours=1 if auto_delivery else 3,
        requires_credentials=False,
        is_active=True,
        post_payment_message=post_payment_message,
        image_url=image_url,
        auto_delivery=auto_delivery,
        delivery_items_json=delivery_items if auto_delivery else None,
        stock_quantity=len(delivery_items) if auto_delivery and delivery_items else stock_quantity,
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
        max_value=max(stock_quantity, 10),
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
            amount_cents=price_cents,
            priority=10,
        )
    )

async def seed_p2p_marketplace(db: AsyncSession) -> None:
    seller_a = await db.scalar(select(User).where(User.email == "customer@gametrade-demo.com"))
    seller_b = await db.scalar(select(User).where(User.email == "booster@gametrade-demo.com"))
    if not seller_a or not seller_b:
        return

    games_rows = (await db.execute(select(Game).where(Game.is_active.is_(True)))).scalars().all()
    games_by_slug = {g.slug: g for g in games_rows}

    for g in games_rows:
        await _ensure_category(db, g, "accounts", "Акаунти", 1)
        await _ensure_category(db, g, "items", "Предмети та цінності", 20)

    game_catalog: list[tuple[str, str, str, int, list[dict]]] = [
        (
            "valorant",
            "valorant-points",
            "Valorant Points (VP)",
            2,
            [
                {
                    "seller": seller_b,
                    "slug": "val-vp-1000-auto",
                    "title": "1000 Valorant Points (EU/TR) · Миттєвий код автовидачі",
                    "description": "Офіційний подарунковий код Riot Games на 1000 VP для серверів Europe / Turkey. Автоматична видача коду одразу після оплати.",
                    "price_cents": 890,
                    "stock": 5,
                    "auto_delivery": True,
                    "items": [
                        "RA-VP1000-DEMO-991A-772B",
                        "RA-VP1000-DEMO-384C-118D",
                        "RA-VP1000-DEMO-552E-903F",
                        "RA-VP1000-DEMO-719G-440H",
                        "RA-VP1000-DEMO-880J-215K",
                    ],
                    "msg": "Дякуємо за покупку! Активуйте код у клієнті Valorant -> Іконка VP -> Prepaid Cards & Codes.",
                },
                {
                    "seller": seller_a,
                    "slug": "val-vp-5350-bundle",
                    "title": "5350 Valorant Points (Офіційне поповнення по Riot ID)",
                    "description": "Швидке поповнення балансу вашого акаунта на 5350 VP без передачі пароля — достатньо Riot ID з тегом.",
                    "price_cents": 3890,
                    "stock": 12,
                    "auto_delivery": False,
                    "msg": "Вітаю! Надішліть ваш Riot ID#TAG у чат замовлення для зарахування VP.",
                },
            ],
        ),
        (
            "valorant",
            "accounts",
            "Акаунти",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "val-acc-immortal2-skins",
                    "title": "Акаунт Valorant EU · Immortal 2 + Vandal Reaver + Phantom Oni",
                    "description": "Особистий чистий акаунт з рідною поштою, відкриті всі агенти, 18 платних скінів (Vandal Reaver, Phantom Oni, ніж Karambit), без банів.",
                    "price_cents": 4900,
                    "stock": 1,
                    "auto_delivery": True,
                    "items": ["Login: val_imm2_demo | Pass: DemoVal#2026 | Mail: demo_mail@test.local"],
                    "msg": "Обов'язково змініть пароль і перев'яжіть пошту одразу після входу.",
                },
                {
                    "seller": seller_a,
                    "slug": "val-acc-plat3-skins",
                    "title": "Акаунт Valorant EU · Platinum 3 + 9 скінів (Kuronomi Vandal)",
                    "description": "Акаунт готовий до рейтингових ігор, повна переприв'язка на вашу пошту.",
                    "price_cents": 2400,
                    "stock": 2,
                    "auto_delivery": False,
                    "msg": "Напишіть у чат пошту, на яку переприв'язати Riot-акаунт.",
                },
            ],
        ),
        (
            "valorant",
            "skins",
            "Скіни",
            3,
            [
                {
                    "seller": seller_a,
                    "slug": "val-skin-gift-bundle",
                    "title": "Колекція скінів або Ножовий сет подарунком / Riot-поповненням",
                    "description": "Придбання будь-якого скіна чи ножа в магазині за рахунок поповнення Riot Points.",
                    "price_cents": 1950,
                    "stock": 10,
                }
            ],
        ),
        (
            "counter-strike-2",
            "skins",
            "Скіни",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "cs2-skin-ak-redline",
                    "title": "AK-47 | Червона лінія (Field-Tested) · Трейд у Steam",
                    "description": "Передача через захищений Steam Trade Offer за 5-10 хвилин. Float 0.18, 4 наклейки.",
                    "price_cents": 1850,
                    "stock": 3,
                    "msg": "Надішліть ваше Steam Trade-посилання в чат замовлення.",
                },
                {
                    "seller": seller_a,
                    "slug": "cs2-skin-awp-asiimov",
                    "title": "AWP | Азімов (Field-Tested) · Швидкий трейд без затримки",
                    "description": "Легендарний скін AWP без трейд-бану, готовий до обміну одразу після оплати.",
                    "price_cents": 6800,
                    "stock": 2,
                },
            ],
        ),
        (
            "counter-strike-2",
            "accounts",
            "Акаунти",
            2,
            [
                {
                    "seller": seller_b,
                    "slug": "cs2-acc-prime-15k",
                    "title": "Steam акаунт CS2 Prime · 15 200 Premier + 950 год + Медаль 2026",
                    "description": "Зелений Trust Factor, відкритий прайм-статус, без VAC/Faceit блокувань, рідна пошта.",
                    "price_cents": 2900,
                    "stock": 1,
                }
            ],
        ),
        (
            "dota-2",
            "accounts",
            "Акаунти",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "dota2-acc-immortal-6500",
                    "title": "Акаунт Dota 2 · 6500 MMR (Титан) + 10 000 Порядності",
                    "description": "Чистий мейн-акаунт із відкритим рейтингом, рідною поштою та без прив'язки телефону.",
                    "price_cents": 5400,
                    "stock": 1,
                }
            ],
        ),
        (
            "dota-2",
            "items",
            "Аркани та предмети",
            2,
            [
                {
                    "seller": seller_a,
                    "slug": "dota2-arcana-pa",
                    "title": "Arcana Manifold Paradox (Phantom Assassin) · 3 стиль",
                    "description": "Миттєва відправка через Steam Trade після оплати.",
                    "price_cents": 2250,
                    "stock": 4,
                }
            ],
        ),
        (
            "world-of-warcraft",
            "gold",
            "Золото (Gold)",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "wow-gold-100k-eu",
                    "title": "100 000 Золота WoW EU (Будь-який сервер / Пошта або Гільдбанк)",
                    "description": "Безпечне ручне золото без ботів, швидка доставка за 10 хвилин поштою чи обміном у грі.",
                    "price_cents": 790,
                    "stock": 50,
                }
            ],
        ),
        (
            "world-of-warcraft",
            "accounts",
            "Акаунти",
            2,
            [
                {
                    "seller": seller_a,
                    "slug": "wow-acc-tww-630",
                    "title": "Акаунт Battle.net · Маг 80 lvl (ilvl 630) + Рідкісні маунти",
                    "description": "Акаунт The War Within, закритий героїчний рейд, 2800 RIO.",
                    "price_cents": 8900,
                    "stock": 1,
                }
            ],
        ),
        (
            "fortnite",
            "vbucks",
            "V-Bucks",
            1,
            [
                {
                    "seller": seller_a,
                    "slug": "fn-vbucks-2800",
                    "title": "2800 V-Bucks Fortnite · Офіційна активація (PC / PS / Xbox)",
                    "description": "Швидке зарахування V-Bucks на ваш Epic Games акаунт або подарунком із магазину.",
                    "price_cents": 1690,
                    "stock": 15,
                }
            ],
        ),
        (
            "fortnite",
            "accounts",
            "Акаунти",
            2,
            [
                {
                    "seller": seller_b,
                    "slug": "fn-acc-140skins",
                    "title": "Акаунт Fortnite OG · 140+ скінів + Повний доступ до пошти",
                    "description": "Рідкісні скіни перших сезонів, кирки та емоції, прив'язка до будь-якої платформи.",
                    "price_cents": 3700,
                    "stock": 1,
                }
            ],
        ),
        (
            "genshin-impact",
            "crystals",
            "Кристали та Місяць",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "gi-welkin-moon",
                    "title": "Благословення Повного Місяця (Welkin Moon) по UID без входу",
                    "description": "Потрібен лише ваш UID і сервер (Europe/America/Asia). Безпечне офіційне поповнення.",
                    "price_cents": 450,
                    "stock": 30,
                },
                {
                    "seller": seller_a,
                    "slug": "gi-crystals-6480",
                    "title": "6480 Кристалів Сотворіння (Genesis Crystals) по UID",
                    "description": "Офіційне поповнення за UID, зберігається x2 бонус першої покупки!",
                    "price_cents": 7800,
                    "stock": 10,
                },
            ],
        ),
        (
            "league-of-legends",
            "riot-points",
            "Riot Points (RP)",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "lol-rp-2800-eu",
                    "title": "2800 Riot Points (EUW / EUNE) · Код із автовидачею",
                    "description": "Подарункова карта League of Legends. Можна активувати також для TFT.",
                    "price_cents": 1890,
                    "stock": 4,
                    "auto_delivery": True,
                    "items": [
                        "LOL-2800RP-DEMO-101A",
                        "LOL-2800RP-DEMO-202B",
                        "LOL-2800RP-DEMO-303C",
                        "LOL-2800RP-DEMO-404D",
                    ],
                }
            ],
        ),
        (
            "roblox",
            "robux",
            "Robux",
            1,
            [
                {
                    "seller": seller_a,
                    "slug": "rbx-1000-robux",
                    "title": "1000 Robux через Gamepass (Покриваємо комісію 30%)",
                    "description": "Отримуєте рівно 1000 Robux на свій баланс, швидке оформлення.",
                    "price_cents": 690,
                    "stock": 25,
                }
            ],
        ),
        (
            "brawl-stars",
            "gems",
            "Гемси (Gems) та Brawl Pass",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "bs-gems-170",
                    "title": "170 Гемсів / Brawl Pass Plus (За Supercell ID без ризиків)",
                    "description": "Офіційна покупка через Supercell Store, чек надається за потреби.",
                    "price_cents": 850,
                    "stock": 20,
                }
            ],
        ),
        (
            "gta-5-online",
            "currency",
            "Валюта GTA$",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "gta5-10m-cash",
                    "title": "10 000 000 GTA$ + Прокачування рівня (PC / Steam / Epic)",
                    "description": "Безпечний фарм налічки та відкриття бункерів без сторонніх скриптів.",
                    "price_cents": 950,
                    "stock": 15,
                }
            ],
        ),
        (
            "minecraft",
            "accounts",
            "Ліцензійні акаунти",
            1,
            [
                {
                    "seller": seller_a,
                    "slug": "mc-java-bedrock-license",
                    "title": "Minecraft Java & Bedrock Edition · Ліцензійний ключ автовидачі",
                    "description": "Офіційний код Microsoft Store, працює Hypixel та всі ліцензійні сервери.",
                    "price_cents": 1990,
                    "stock": 3,
                    "auto_delivery": True,
                    "items": [
                        "MCJB-KEY-DEMO-AA11-BB22",
                        "MCJB-KEY-DEMO-CC33-DD44",
                        "MCJB-KEY-DEMO-EE55-FF66",
                    ],
                }
            ],
        ),
        (
            "world-of-tanks",
            "gold",
            "Золото та Преміум",
            10,
            [
                {
                    "seller": seller_a,
                    "slug": "wot-gold-2500-gift",
                    "title": "2500 Ігрового Золота World of Tanks EU (Подарунок на акаунт)",
                    "description": "Безпечне зарахування золота подарунковим пакетом без доступу до акаунта.",
                    "price_cents": 980,
                    "stock": 20,
                }
            ],
        ),
        (
            "world-of-tanks",
            "accounts",
            "Акаунти",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "wot-acc-15-tops-eu",
                    "title": "Акаунт WOT EU · 15 Топів X рівня (Об. 279, Chieftain) + 6 преміумів",
                    "description": "Особистий акаунт із високим WN8 (2650+), повна передача з поштою.",
                    "price_cents": 7900,
                    "stock": 1,
                }
            ],
        ),
        (
            "path-of-exile-2",
            "currency",
            "Валюта (Divine Orbs)",
            1,
            [
                {
                    "seller": seller_b,
                    "slug": "poe2-divine-orbs-10",
                    "title": "10 Divine Orbs · Softcore Ліга (Передача у грі за 5 хв)",
                    "description": "Чиста валюта власного фарму, швидкий інвайт у партію.",
                    "price_cents": 1150,
                    "stock": 30,
                }
            ],
        ),
        (
            "diablo-4",
            "currency",
            "Золото",
            1,
            [
                {
                    "seller": seller_a,
                    "slug": "d4-gold-1b",
                    "title": "1 000 000 000 Золота Diablo IV (Seasonal Softcore)",
                    "description": "Миттєвий трейд у Кьовашаді одразу після оплати.",
                    "price_cents": 650,
                    "stock": 40,
                }
            ],
        ),
    ]

    for game_slug, cat_slug, cat_name, sort_ord, lots in game_catalog:
        game = games_by_slug.get(game_slug)
        if not game:
            continue
        cat = await _ensure_category(db, game, cat_slug, cat_name, sort_ord)
        for lot in lots:
            await _ensure_p2p_lot(
                db,
                game=game,
                category=cat,
                seller=lot["seller"],
                slug=lot["slug"],
                title=lot["title"],
                description=lot["description"],
                price_cents=lot["price_cents"],
                stock_quantity=lot["stock"],
                auto_delivery=lot.get("auto_delivery", False),
                delivery_items=lot.get("items"),
                post_payment_message=lot.get("msg"),
            )

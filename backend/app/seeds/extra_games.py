from decimal import Decimal
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.catalog import (
    Category,
    Game,
    Service,
    ServiceOption,
    ServiceOptionRule,
    ServicePricingRule,
)

async def _ensure_game(db: AsyncSession, slug: str, name: str, description: str) -> Game:
    game = await db.scalar(select(Game).where(Game.slug == slug))
    if not game:
        game = Game(slug=slug, name=name, description=description, is_active=True)
        db.add(game)
        await db.flush()
    return game

async def _ensure_category(
    db: AsyncSession, game: Game, slug: str, name: str, sort_order: int
) -> Category:
    cat = await db.scalar(
        select(Category).where(Category.game_id == game.id, Category.slug == slug)
    )
    if not cat:
        cat = Category(game_id=game.id, slug=slug, name=name, sort_order=sort_order)
        db.add(cat)
        await db.flush()
    return cat

async def _add_range_service(
    db: AsyncSession,
    *,
    game: Game,
    category: Category,
    slug: str,
    title: str,
    short_description: str,
    description: str,
    opt_code: str,
    opt_label: str,
    min_val: int,
    max_val: int,
    step_val: int,
    tiers: list[tuple[int, int, int, int]],
    base_eta_hours: int = 24,
    requires_credentials: bool = True,
    with_express: bool = True,
    with_duo: bool = False,
) -> None:
    if await db.scalar(select(Service).where(Service.slug == slug)):
        return
    svc = Service(
        game_id=game.id,
        category_id=category.id,
        slug=slug,
        title=title,
        short_description=short_description,
        description=description,
        pricing_model="range",
        currency="USD",
        base_eta_hours=base_eta_hours,
        requires_credentials=requires_credentials,
        is_active=True,
    )
    db.add(svc)
    await db.flush()

    opt_range = ServiceOption(
        service_id=svc.id,
        code=opt_code,
        label=opt_label,
        option_type="range_pair",
        group_name="params",
        is_required=True,
        min_value=min_val,
        max_value=max_val,
        step_value=step_val,
        sort_order=1,
    )
    db.add(opt_range)
    await db.flush()

    for idx, (rf, rt, unit_size, cents) in enumerate(tiers, start=1):
        db.add(
            ServicePricingRule(
                service_id=svc.id,
                option_id=opt_range.id,
                rule_type="range_step",
                range_from=rf,
                range_to=rt,
                unit_size=unit_size,
                amount_cents=cents,
                priority=10 + idx,
            )
        )

    if with_duo:
        opt_duo = ServiceOption(
            service_id=svc.id,
            code="duo_queue",
            label="Гра в паті (Self-Play, +35%)",
            option_type="checkbox",
            group_name="extras",
            sort_order=2,
        )
        db.add(opt_duo)
        await db.flush()
        db.add(
            ServicePricingRule(
                service_id=svc.id,
                option_id=opt_duo.id,
                rule_type="percent_add",
                percent_value=Decimal("35.00"),
                priority=30,
            )
        )

    if with_express:
        opt_exp = ServiceOption(
            service_id=svc.id,
            code="express",
            label="Express-виконання (+25%)",
            option_type="checkbox",
            group_name="speed",
            sort_order=3,
        )
        db.add(opt_exp)
        await db.flush()
        db.add(
            ServicePricingRule(
                service_id=svc.id,
                option_id=opt_exp.id,
                rule_type="percent_add",
                percent_value=Decimal("25.00"),
                eta_multiplier=Decimal("0.70"),
                priority=31,
            )
        )

async def _add_per_unit_service(
    db: AsyncSession,
    *,
    game: Game,
    category: Category,
    slug: str,
    title: str,
    short_description: str,
    description: str,
    opt_code: str,
    opt_label: str,
    min_val: int,
    max_val: int,
    step_val: int,
    unit_size: int,
    amount_cents: int,
    base_eta_hours: int = 12,
    requires_credentials: bool = False,
    with_express: bool = True,
) -> None:
    if await db.scalar(select(Service).where(Service.slug == slug)):
        return
    svc = Service(
        game_id=game.id,
        category_id=category.id,
        slug=slug,
        title=title,
        short_description=short_description,
        description=description,
        pricing_model="per_unit",
        currency="USD",
        base_eta_hours=base_eta_hours,
        requires_credentials=requires_credentials,
        is_active=True,
    )
    db.add(svc)
    await db.flush()

    opt_qty = ServiceOption(
        service_id=svc.id,
        code=opt_code,
        label=opt_label,
        option_type="number_range",
        group_name="params",
        is_required=True,
        min_value=min_val,
        max_value=max_val,
        step_value=step_val,
        sort_order=1,
    )
    db.add(opt_qty)
    await db.flush()

    db.add(
        ServicePricingRule(
            service_id=svc.id,
            option_id=opt_qty.id,
            rule_type="per_unit",
            unit_size=unit_size,
            amount_cents=amount_cents,
            priority=10,
        )
    )
    if with_express:
        opt_exp = ServiceOption(
            service_id=svc.id,
            code="express",
            label="Пріоритетне виконання (+20%)",
            option_type="checkbox",
            group_name="speed",
            sort_order=2,
        )
        db.add(opt_exp)
        await db.flush()
        db.add(
            ServicePricingRule(
                service_id=svc.id,
                option_id=opt_exp.id,
                rule_type="percent_add",
                percent_value=Decimal("20.00"),
                eta_multiplier=Decimal("0.70"),
                priority=20,
            )
        )

async def _add_package_service(
    db: AsyncSession,
    *,
    game: Game,
    category: Category,
    slug: str,
    title: str,
    short_description: str,
    description: str,
    packages: list[tuple[str, str, int]],
    base_eta_hours: int = 24,
    requires_credentials: bool = True,
    with_stream: bool = True,
) -> None:
    if await db.scalar(select(Service).where(Service.slug == slug)):
        return
    svc = Service(
        game_id=game.id,
        category_id=category.id,
        slug=slug,
        title=title,
        short_description=short_description,
        description=description,
        pricing_model="fixed_package",
        currency="USD",
        base_eta_hours=base_eta_hours,
        requires_credentials=requires_credentials,
        is_active=True,
    )
    db.add(svc)
    await db.flush()

    opt_pkg = ServiceOption(
        service_id=svc.id,
        code="package_tier",
        label="Оберіть пакет",
        option_type="choice",
        group_name="mode",
        is_required=True,
        choices_json=[{"code": c, "label": lbl} for c, lbl, _ in packages],
        sort_order=1,
    )
    db.add(opt_pkg)
    await db.flush()

    for idx, (code, _, cents) in enumerate(packages, start=1):
        db.add(
            ServicePricingRule(
                service_id=svc.id,
                option_id=opt_pkg.id,
                rule_type="fixed_package",
                option_value_code=code,
                amount_cents=cents,
                priority=10 + idx,
            )
        )

    if with_stream:
        opt_stream = ServiceOption(
            service_id=svc.id,
            code="live_stream",
            label="Трансляція процесу (+10%)",
            option_type="checkbox",
            group_name="extras",
            sort_order=2,
        )
        db.add(opt_stream)
        await db.flush()
        db.add(
            ServicePricingRule(
                service_id=svc.id,
                option_id=opt_stream.id,
                rule_type="percent_add",
                percent_value=Decimal("10.00"),
                priority=30,
            )
        )

async def _add_item_selection_service(
    db: AsyncSession,
    *,
    game: Game,
    category: Category,
    slug: str,
    title: str,
    short_description: str,
    description: str,
    items: list[tuple[str, str, int]],
    base_eta_hours: int = 24,
    requires_credentials: bool = True,
) -> None:
    if await db.scalar(select(Service).where(Service.slug == slug)):
        return
    svc = Service(
        game_id=game.id,
        category_id=category.id,
        slug=slug,
        title=title,
        short_description=short_description,
        description=description,
        pricing_model="item_selection",
        currency="USD",
        base_eta_hours=base_eta_hours,
        requires_credentials=requires_credentials,
        is_active=True,
    )
    db.add(svc)
    await db.flush()

    opt_items = ServiceOption(
        service_id=svc.id,
        code="selected_items",
        label="Оберіть позиції для виконання",
        option_type="multi_select",
        group_name="items",
        is_required=True,
        choices_json=[{"code": c, "label": lbl, "price_cents": cents} for c, lbl, cents in items],
        sort_order=1,
    )
    opt_exp = ServiceOption(
        service_id=svc.id,
        code="express",
        label="Express-виконання (+20%)",
        option_type="checkbox",
        group_name="speed",
        sort_order=2,
    )
    db.add_all([opt_items, opt_exp])
    await db.flush()

    for idx, (c, _, cents) in enumerate(items, start=1):
        db.add(
            ServicePricingRule(
                service_id=svc.id,
                option_id=opt_items.id,
                rule_type="item_price",
                option_value_code=c,
                amount_cents=cents,
                priority=10 + idx,
            )
        )
    db.add(
        ServicePricingRule(
            service_id=svc.id,
            option_id=opt_exp.id,
            rule_type="percent_add",
            percent_value=Decimal("20.00"),
            eta_multiplier=Decimal("0.70"),
            priority=30,
        )
    )

async def _add_time_based_service(
    db: AsyncSession,
    *,
    game: Game,
    category: Category,
    slug: str,
    title: str,
    short_description: str,
    description: str,
    hourly_cents: int,
    max_hours: int = 20,
) -> None:
    if await db.scalar(select(Service).where(Service.slug == slug)):
        return
    svc = Service(
        game_id=game.id,
        category_id=category.id,
        slug=slug,
        title=title,
        short_description=short_description,
        description=description,
        pricing_model="time_based",
        currency="USD",
        base_eta_hours=12,
        requires_credentials=False,
        is_active=True,
    )
    db.add(svc)
    await db.flush()

    opt_h = ServiceOption(
        service_id=svc.id,
        code="hours",
        label="Тривалість сесії (год)",
        option_type="number_range",
        group_name="params",
        is_required=True,
        min_value=1,
        max_value=max_hours,
        step_value=1,
        sort_order=1,
    )
    opt_vod = ServiceOption(
        service_id=svc.id,
        code="vod_review",
        label="Розбір реплеїв і нотатки (+15%)",
        option_type="checkbox",
        group_name="extras",
        sort_order=2,
    )
    db.add_all([opt_h, opt_vod])
    await db.flush()

    db.add_all([
        ServicePricingRule(
            service_id=svc.id,
            option_id=opt_h.id,
            rule_type="time_rate",
            unit_size=1,
            amount_cents=hourly_cents,
            priority=10,
        ),
        ServicePricingRule(
            service_id=svc.id,
            option_id=opt_vod.id,
            rule_type="percent_add",
            percent_value=Decimal("15.00"),
            priority=20,
        ),
    ])

async def seed_popular_games(db: AsyncSession) -> None:

    cs2 = await _ensure_game(
        db,
        "counter-strike-2",
        "Counter-Strike 2",
        "Тактичний шутер: буст Premier, FACEIT ELO, навчання стрільбі та позиціонуванню.",
    )
    for idx, (s, n) in enumerate([
        ("premier-rating", "Рейтинг Premier"),
        ("faceit", "FACEIT ELO"),
        ("coaching", "Навчання"),
        ("prime", "Prime та арсенал"),
    ], start=1):
        cat = await _ensure_category(db, cs2, s, n, idx)
        if s == "faceit":
            await _add_range_service(
                db,
                game=cs2,
                category=cat,
                slug="cs2-faceit-elo",
                title="Буст FACEIT ELO (1000–2500)",
                short_description="Підвищення рівня FACEIT від 1 до 10 lvl із можливістю гри в паті.",
                description="Професійне підняття FACEIT ELO з дотриманням чистої статистики та можливістю спільного лобі.",
                opt_code="elo_range",
                opt_label="Діапазон FACEIT ELO",
                min_val=800,
                max_val=2500,
                step_val=100,
                tiers=[(800, 1500, 100, 500), (1500, 2000, 100, 900), (2000, 2500, 100, 1500)],
                requires_credentials=False,
                with_duo=True,
            )

    dota = await _ensure_game(
        db, "dota-2", "Dota 2",
        "MOBA від Valve: буст MMR, калібрування, відмив Low Priority та індивідуальне навчання.",
    )
    dota_cats = {}
    for idx, (s, n) in enumerate([
        ("mmr-boost", "Буст MMR"),
        ("calibration", "Калібрування"),
        ("low-priority", "Відмив ЛП"),
        ("coaching", "Навчання"),
        ("dota-plus", "Послуги Dota+"),
    ], start=1):
        dota_cats[s] = await _ensure_category(db, dota, s, n, idx)

    await _add_range_service(
        db,
        game=dota, category=dota_cats["mmr-boost"],
        slug="dota2-mmr-boost",
        title="Буст MMR у Dota 2",
        short_description="Підняття рейтингу від 0 до 7000 MMR кроками по 200 очок.",
        description="Швидкий та безпечний підйом MMR на вашому пулі героїв або в дуо з тренером.",
        opt_code="mmr_range", opt_label="Діапазон MMR",
        min_val=0, max_val=7000, step_val=200,
        tiers=[(0, 3000, 200, 600), (3000, 5000, 200, 1000), (5000, 7000, 200, 1800)],
        with_duo=True,
    )
    await _add_per_unit_service(
        db,
        game=dota, category=dota_cats["low-priority"],
        slug="dota2-low-priority",
        title="Відмив ігор Low Priority (SD)",
        short_description="Швидке зняття штрафних ігор Single Draft.",
        description="Гарантовані перемоги в режимі Single Draft для зняття статусу Low Priority.",
        opt_code="lp_games", opt_label="Кількість перемог",
        min_val=1, max_val=10, step_val=1, unit_size=1, amount_cents=250,
    )

    val = await _ensure_game(
        db, "valorant", "Valorant",
        "Командний тактичний шутер: буст рангу до Radiant, калібрування та персональний коучинг.",
    )
    val_cats = {}
    for idx, (s, n) in enumerate([
        ("boost", "Буст"),
        ("coaching", "Навчання"),
        ("points", "Points та батлпас"),
        ("services", "Послуги"),
    ], start=1):
        val_cats[s] = await _ensure_category(db, val, s, n, idx)
    await _add_range_service(
        db,
        game=val, category=val_cats["boost"],
        slug="valorant-rank-boost",
        title="Буст рангу Valorant (Iron – Immortal)",
        short_description="Плавний підйом дивізіонів від Iron до Immortal у соло або Duo-форматі.",
        description="Проходження калібрування та рангових дивізіонів з високим KDA без стороннього ПЗ.",
        opt_code="rank_steps", opt_label="Рейтингові сходинки (1–24)",
        min_val=1, max_val=24, step_val=1,
        tiers=[(1, 12, 1, 500), (12, 18, 1, 900), (18, 24, 1, 1600)],
        with_duo=True,
    )
    await _add_time_based_service(
        db,
        game=val, category=val_cats["coaching"],
        slug="valorant-coaching",
        title="Індивідуальне навчання Valorant",
        short_description="Розбір прицілювання, таймінгів, економіки та позицій.",
        description="Живі сесії з гравцем рангу Immortal/Radiant з аналізом ваших матчів.",
        hourly_cents=1800,
    )

    wow = await _ensure_game(
        db, "world-of-warcraft", "World of Warcraft",
        "MMORPG: міфічні підземелля Mythic+, рейди, прокачування персонажів, PvP та золото.",
    )
    wow_cats = {}
    for idx, (s, n) in enumerate([
        ("dungeons", "Підземелля"),
        ("raids", "Рейди"),
        ("leveling", "Прокачування"),
        ("gold", "Золото"),
        ("pvp", "PvP"),
    ], start=1):
        wow_cats[s] = await _ensure_category(db, wow, s, n, idx)
    await _add_per_unit_service(
        db,
        game=wow, category=wow_cats["dungeons"],
        slug="wow-mythic-plus",
        title="Проходження Mythic+ підземель",
        short_description="Тайм-забіги Mythic+ ключів у Self-Play або Piloted режимі.",
        description="Швидке закриття ключів для тижневого Great Vault та фарму гербових знаків.",
        opt_code="keys_count", opt_label="Кількість ключів",
        min_val=1, max_val=12, step_val=1, unit_size=1, amount_cents=900,
    )
    await _add_package_service(
        db,
        game=wow, category=wow_cats["raids"],
        slug="wow-raid-carry",
        title="Проходження актуального рейду",
        short_description="Повне проходження Normal, Heroic або Mythic рейду з гарантією луту.",
        description="Рейдовий рейд-ран у складі гільдії без ризику для акаунта.",
        packages=[
            ("normal_full", "Normal Full Clear", 2400),
            ("heroic_full", "Heroic Full Clear", 4500),
            ("mythic_bundle", "Mythic 4/8 + Loot", 13900),
        ],
        requires_credentials=False,
    )

    lol = await _ensure_game(
        db, "league-of-legends", "League of Legends",
        "Буст дивізіонів Solo/Duo, кваліфікація, навчання ліній та макрогри.",
    )
    lol_cats = {
        "boost": await _ensure_category(db, lol, "boost", "Буст", 1),
        "placement": await _ensure_category(db, lol, "placement", "Кваліфікація", 2),
        "coaching": await _ensure_category(db, lol, "coaching", "Навчання", 3),
    }
    await _add_range_service(
        db, game=lol, category=lol_cats["boost"],
        slug="lol-rank-boost", title="Буст рангу League of Legends",
        short_description="Підйом від Iron до Master кроками по дивізіонах.",
        description="Швидкий підйом ліги в Solo/Duo черзі з можливістю вибору ролі та чемпіонів.",
        opt_code="division_steps", opt_label="Дивізіони (1–28)",
        min_val=1, max_val=28, step_val=1,
        tiers=[(1, 16, 1, 700), (16, 24, 1, 1300), (24, 28, 1, 2400)],
        with_duo=True,
    )

    bs = await _ensure_game(
        db, "brawl-stars", "Brawl Stars",
        "Буст кубків, рангового режиму, закриття квестів та Brawl Pass.",
    )
    bs_cats = {
        "trophies": await _ensure_category(db, bs, "trophies", "Буст кубків", 1),
        "ranked": await _ensure_category(db, bs, "ranked", "Буст рангів", 2),
        "quests": await _ensure_category(db, bs, "quests", "Квести та Brawl Pass", 3),
    }
    await _add_per_unit_service(
        db, game=bs, category=bs_cats["trophies"],
        slug="brawl-stars-trophies", title="Буст кубків на бійця",
        short_description="Підняття трофеїв на обраних бравлерах.",
        description="Акуратне підняття кубків на будь-якому бійці з високим вінрейтом.",
        opt_code="trophies_amount", opt_label="Кількість кубків",
        min_val=100, max_val=2000, step_val=100, unit_size=100, amount_cents=300,
        requires_credentials=True,
    )

    gta = await _ensure_game(
        db, "gta-5-online", "GTA 5 Online",
        "Ігрова валюта, проходження пограбувань (Heists), прокачування рівня та послуги.",
    )
    gta_cats = {
        "money": await _ensure_category(db, gta, "money", "Гроші та фарм", 1),
        "services": await _ensure_category(db, gta, "services", "Послуги та пограбування", 2),
    }
    await _add_per_unit_service(
        db, game=gta, category=gta_cats["money"],
        slug="gta5-cash-farming", title="Фарм GTA$ на пограбуваннях",
        short_description="Легальний фарм внутрішньоігрових доларів через Cayo Perico.",
        description="Фарм грошей без модифікацій пам'яті, виключно через активні пограбування.",
        opt_code="cash_millions", opt_label="Мільйони GTA$",
        min_val=5, max_val=100, step_val=5, unit_size=5, amount_cents=400,
    )

    fn = await _ensure_game(
        db, "fortnite", "Fortnite",
        "Буст Ranked (Battle Royale / Zero Build), PvE-місії та допомога з івентами.",
    )
    fn_cats = {
        "boost": await _ensure_category(db, fn, "boost", "Буст", 1),
        "pve": await _ensure_category(db, fn, "pve", "PvE та квести", 2),
    }
    await _add_range_service(
        db, game=fn, category=fn_cats["boost"],
        slug="fortnite-ranked-boost", title="Буст Ranked у Fortnite",
        short_description="Підйом до рангу Unreal у режимах Battle Royale або Zero Build.",
        description="Підвищення рейтингових дивізіонів у Fortnite в соло або в дуо з виконавцем.",
        opt_code="rank_tier", opt_label="Дивізіони (1–18)",
        min_val=1, max_val=18, step_val=1,
        tiers=[(1, 10, 1, 450), (10, 15, 1, 800), (15, 18, 1, 1400)],
        with_duo=True,
    )

    apex = await _ensure_game(
        db, "apex-legends", "Apex Legends",
        "Рейтинговий буст, значки 4K Damage / 20 Kills, досягнення та навчання.",
    )
    apex_cats = {
        "boost": await _ensure_category(db, apex, "boost", "Буст", 1),
        "badges": await _ensure_category(db, apex, "badges", "Досягнення та значки", 2),
    }
    await _add_package_service(
        db, game=apex, category=apex_cats["badges"],
        slug="apex-badges-pack", title="Значки 4K Damage та 20 Kills",
        short_description="Отримання престижних бойових бейджів на будь-яку легенду.",
        description="Швидке відкриття бойових досягнень на обраному персонажі.",
        packages=[
            ("badge_4k", "4000 Damage Badge", 1900),
            ("badge_20k", "20 Kills Badge", 2500),
            ("bundle_4k20", "Комбо 4K + 20 Kills", 3800),
        ],
    )

    pubgm = await _ensure_game(
        db, "pubg-mobile", "PUBG Mobile",
        "Буст рангу до Завойовника (Conqueror), Metro Royale, досягнення та UC.",
    )
    pubgm_cat = await _ensure_category(db, pubgm, "boost", "Буст рангу", 1)
    await _ensure_category(db, pubgm, "metro-royale", "Metro Royale", 2)
    await _add_range_service(
        db, game=pubgm, category=pubgm_cat,
        slug="pubg-mobile-rank", title="Підняття рангу до Ace / Conqueror",
        short_description="Стабільний підйом очок рангу без використання сторонніх скриптів.",
        description="Акуратний буст ліги на обраному сервері (Europe / Asia / NA).",
        opt_code="rp_points", opt_label="Рангові очки (1000–5500)",
        min_val=1000, max_val=5500, step_val=500,
        tiers=[(1000, 3500, 500, 700), (3500, 4500, 500, 1200), (4500, 5500, 500, 2200)],
    )

    gi = await _ensure_game(
        db, "genshin-impact", "Genshin Impact",
        "Дослідження регіонів на 100%, Закриття Безодні 36★, збір ресурсів та квести.",
    )
    gi_cats = {
        "explore": await _ensure_category(db, gi, "exploration", "Дослідження локацій", 1),
        "abyss": await _ensure_category(db, gi, "abyss", "Боси та підземелля", 2),
        "farm": await _ensure_category(db, gi, "farm", "Фарм та квести", 3),
    }
    await _add_item_selection_service(
        db, game=gi, category=gi_cats["explore"],
        slug="genshin-exploration", title="Зачистка регіонів Genshin Impact (100%)",
        short_description="Повне дослідження обраних регіонів, збір окулів та скринь.",
        description="Вибіркове закриття регіонів Тейвата зі збором усіх примогемів та телепортів.",
        items=[
            ("mondstadt", "Мондштадт 100%", 1200),
            ("liyue", "Лі Юе 100%", 1800),
            ("inazuma", "Інадзума 100%", 2400),
            ("fontaine", "Фонтейн 100%", 2500),
            ("natlan", "Натлан 100%", 2600),
        ],
    )

    hsr = await _ensure_game(
        db, "honkai-star-rail", "Honkai: Star Rail",
        "Проходження Забутого залу, Чистого вимислу, квести та фарм матеріалів.",
    )
    hsr_cat = await _ensure_category(db, hsr, "endgame", "Послуги та ендгейм", 1)
    await _ensure_category(db, hsr, "exploration", "Дослідження локацій", 2)
    await _add_package_service(
        db, game=hsr, category=hsr_cat,
        slug="hsr-endgame-clear", title="Закриття Memory of Chaos / Pure Fiction",
        short_description="Повне проходження актуальних циклів ендгейм-контенту на максимум зірок.",
        description="Оптимальний підбір ротацій вашого загону для закриття всіх поверхів.",
        packages=[
            ("moc_12", "Memory of Chaos 36★", 1400),
            ("pure_fiction", "Pure Fiction 12★", 1200),
            ("full_cycle", "Повний цикл ендгейму", 2900),
        ],
    )

    mc = await _ensure_game(
        db, "minecraft", "Minecraft",
        "Побудова об'єктів, налаштування конфігів та плагінів, коучинг у режимах виживання.",
    )
    mc_cat = await _ensure_category(db, mc, "services", "Послуги та будівництво", 1)
    await _ensure_category(db, mc, "configs", "Конфіги та ресурспаки", 2)
    await _add_time_based_service(
        db, game=mc, category=mc_cat,
        slug="minecraft-builder-session", title="Погодинна допомога будівельника / техадміна",
        short_description="Налаштування серверних плагінів або спільне будівництво.",
        description="Робота на вашому сервері або у спільному світі за фіксованим погодинним тарифом.",
        hourly_cents=1200,
    )

    rblx = await _ensure_game(
        db, "roblox", "Roblox",
        "Прокачування в популярних режимах: Blox Fruits, Adopt Me, Pet Simulator 99.",
    )
    rblx_cat = await _ensure_category(db, rblx, "blox-fruits", "Blox Fruits", 1)
    await _ensure_category(db, rblx, "services", "Послуги", 2)
    await _add_range_service(
        db, game=rblx, category=rblx_cat,
        slug="roblox-blox-fruits-level", title="Прокачування рівня в Blox Fruits",
        short_description="Швидке підняття рівня персонажа від 1 до максимального.",
        description="Фарм досвіду, майстерності фруктів та відкриття морів у Blox Fruits.",
        opt_code="level_range", opt_label="Діапазон рівня",
        min_val=1, max_val=2600, step_val=100,
        tiers=[(1, 1500, 100, 150), (1500, 2600, 100, 250)],
    )

    eft = await _ensure_game(
        db, "escape-from-tarkov", "Escape from Tarkov",
        "Фарм рублів, супровід у рейдах, виконання квестів торговців та навчання.",
    )
    eft_cats = {
        "farm": await _ensure_category(db, eft, "farm", "Фарм та рублі", 1),
        "quests": await _ensure_category(db, eft, "quests", "Квести та рейди", 2),
    }
    await _add_per_unit_service(
        db, game=eft, category=eft_cats["farm"],
        slug="tarkov-roubles-farm", title="Фарм рублів у рейдах (PvP / PvE)",
        short_description="Безпечний супровід у рейдах для збору луту.",
        description="Спільні або супроводжувальні рейди на Маяку та Лабораторії.",
        opt_code="roubles_m", opt_label="Мільйони рублів",
        min_val=1, max_val=50, step_val=1, unit_size=1, amount_cents=400,
        requires_credentials=False,
    )

    poe2 = await _ensure_game(
        db, "path-of-exile-2", "Path of Exile 2",
        "Проходження актів, прокачування рівня, оптимізація білдів та ендгейм боси.",
    )
    poe2_cat = await _ensure_category(db, poe2, "leveling", "Прокачування та білди", 1)
    await _ensure_category(db, poe2, "coaching", "Навчання", 2)
    await _add_range_service(
        db, game=poe2, category=poe2_cat,
        slug="poe2-leveling", title="Прокачування персонажа Path of Exile 2",
        short_description="Швидкий підйом рівня від 1 до 90 у поточній лізі.",
        description="Закриття кампанії, всіх лабіринтів/сходження та підготовка до карт.",
        opt_code="char_level", opt_label="Рівень персонажа",
        min_val=1, max_val=90, step_val=5,
        tiers=[(1, 50, 5, 400), (50, 75, 5, 700), (75, 90, 5, 1300)],
    )

    d4 = await _ensure_game(
        db, "diablo-4", "Diablo 4",
        "Забіги в Яму (The Pit), кошмарні підземелля, білди та прокачування парагону.",
    )
    d4_cat = await _ensure_category(db, d4, "pit", "Яма та підземелля", 1)
    await _ensure_category(db, d4, "leveling", "Прокачування", 2)
    await _add_per_unit_service(
        db, game=d4, category=d4_cat,
        slug="diablo4-pit-runs", title="Швидкі забіги у The Pit (Torment IV)",
        short_description="Серії забігів для прокачування гліфів та збору ресурсів.",
        description="Проходження високих рівнів The Pit у групі без передачі акаунта.",
        opt_code="runs_count", opt_label="Кількість забігів",
        min_val=5, max_val=50, step_val=5, unit_size=1, amount_cents=200,
    )

    d2 = await _ensure_game(
        db, "destiny-2", "Destiny 2",
        "Рейди, підземелля, квести екзотів, Trials of Osiris та PvE-активності.",
    )
    d2_cat = await _ensure_category(db, d2, "raids", "Рейди та PvE", 1)
    await _ensure_category(db, d2, "pvp", "PvP та Trials", 2)
    await _add_package_service(
        db, game=d2, category=d2_cat,
        slug="destiny2-raid-clear", title="Повне закриття рейду Destiny 2",
        short_description="Проходження обраного рейду з гарантією завершення та бонусними скринями.",
        description="Рейдові проходження у команді досвідчених вартових.",
        packages=[
            ("normal_raid", "Звичайний рейд Full Clear", 1800),
            ("master_raid", "Master-складність + челенджі", 3600),
            ("flawless_raid", "Бездоганний рейд (Flawless)", 6500),
        ],
    )

    fc26 = await _ensure_game(
        db, "ea-sports-fc-26", "EA SPORTS FC 26",
        "Буст FUT Champions / Division Rivals, кваліфікація та навчання грі.",
    )
    fc_cat = await _ensure_category(db, fc26, "boost", "Буст FUT", 1)
    await _ensure_category(db, fc26, "coaching", "Навчання", 2)
    await _add_package_service(
        db, game=fc26, category=fc_cat,
        slug="fc26-fut-champions", title="FUT Champions Weekend League",
        short_description="Отримання гарантованого рангу у Weekend League за ваші 15 матчів.",
        description="Впевнена гра у FUT Champions на вашому складі з високим результатом.",
        packages=[
            ("rank_4", "Ранг IV (11+ перемог)", 2500),
            ("rank_2", "Ранг II (13+ перемог)", 3900),
            ("rank_1", "Ранг I (15 перемог)", 5900),
        ],
    )

    ow2 = await _ensure_game(
        db, "overwatch-2", "Overwatch 2",
        "Рейтинговий буст Tank / Damage / Support та калібрування сезону.",
    )
    ow2_cat = await _ensure_category(db, ow2, "boost", "Буст рейтингу", 1)
    await _add_range_service(
        db, game=ow2, category=ow2_cat,
        slug="ow2-rank-boost", title="Буст рангу Overwatch 2",
        short_description="Підйом дивізіонів від Bronze до Grandmaster на обраній ролі.",
        description="Швидке просування рейтингової таблиці у соло або дуо-форматі.",
        opt_code="ow_divisions", opt_label="Рангові кроки (1–35)",
        min_val=1, max_val=35, step_val=1,
        tiers=[(1, 20, 1, 450), (20, 30, 1, 900), (30, 35, 1, 1700)],
        with_duo=True,
    )

    wt = await _ensure_game(
        db, "war-thunder", "War Thunder",
        "Фарм срібних левів, відкриття техніки різних націй та навчання боям.",
    )
    wt_cat = await _ensure_category(db, wt, "farming", "Фарм срібла", 1)
    await _ensure_category(db, wt, "leveling", "Прокачування", 2)
    await _add_per_unit_service(
        db, game=wt, category=wt_cat,
        slug="war-thunder-sl-farm", title="Фарм Срібних Левів (Silver Lions)",
        short_description="Ефективний фарм срібла в реалістичних боях.",
        description="Фарм срібних левів на преміумній авіації та бронетехніці.",
        opt_code="sl_millions", opt_label="Мільйони Срібних Левів",
        min_val=1, max_val=50, step_val=1, unit_size=1, amount_cents=500,
        requires_credentials=True,
    )

    wotb = await _ensure_game(
        db, "world-of-tanks-blitz", "World of Tanks Blitz",
        "Фарм срібла, буст рейтингових боїв, прокачування гілок та навчання.",
    )
    wotb_cat = await _ensure_category(db, wotb, "farming", "Фарм срібла", 1)
    await _ensure_category(db, wotb, "boost", "Буст та навчання", 2)
    await _add_per_unit_service(
        db, game=wotb, category=wotb_cat,
        slug="wot-blitz-credits", title="Фарм срібла у WoT Blitz",
        short_description="Швидкий фарм кредитів на техніці VIII рівня.",
        description="Високий середній урон та фарм срібла в мобільній версії World of Tanks.",
        opt_code="credits_m", opt_label="Мільйони срібла",
        min_val=1, max_val=50, step_val=1, unit_size=1, amount_cents=450,
        requires_credentials=True,
    )

    cr = await _ensure_game(
        db, "clash-royale", "Clash Royale",
        "Підйом кубків, Path of Legends, випробування та допомога кланам.",
    )
    cr_cat = await _ensure_category(db, cr, "boost", "Буст кубків та ліг", 1)
    await _add_range_service(
        db, game=cr, category=cr_cat,
        slug="clash-royale-trophies", title="Підйом трофеїв Trophy Road",
        short_description="Підняття рейтингу від 5000 до 9000 кубків актуальними деками.",
        description="Швидкий підйом по аренах без ризику для облікового запису.",
        opt_code="trophy_range", opt_label="Діапазон кубків",
        min_val=5000, max_val=9000, step_val=500,
        tiers=[(5000, 7500, 500, 700), (7500, 9000, 500, 1200)],
    )

    rust_game = await _ensure_game(
        db, "rust", "Rust",
        "Фарм ресурсів, рейди та спільне виживання з досвідченим тіммейтом.",
    )
    rust_cat = await _ensure_category(db, rust_game, "services", "Фарм та послуги", 1)
    await _add_time_based_service(
        db, game=rust_game, category=rust_cat,
        slug="rust-duo-farming", title="Спільний фарм та рейди (Self-Play)",
        short_description="Годинні сесії фарму сірки/металу та захисту бази.",
        description="Допомога в розвитку бази на вайпі без передачі даних Steam.",
        hourly_cents=1400,
    )

    mr = await _ensure_game(
        db, "marvel-rivals", "Marvel Rivals",
        "Рейтинговий буст, калібрування та навчання ролям у командному шутері.",
    )
    mr_cat = await _ensure_category(db, mr, "boost", "Буст рангу", 1)
    await _add_range_service(
        db, game=mr, category=mr_cat,
        slug="marvel-rivals-rank", title="Буст рангу Marvel Rivals",
        short_description="Підйом від Bronze до Eternity кроками по дивізіонах.",
        description="Ефективний підйом рейтингу у соло або дуо черзі.",
        opt_code="mr_steps", opt_label="Рангові кроки (1–20)",
        min_val=1, max_val=20, step_val=1,
        tiers=[(1, 12, 1, 550), (12, 20, 1, 1100)],
        with_duo=True,
    )

    alb = await _ensure_game(
        db, "albion-online", "Albion Online",
        "Фарм слави (Fame), срібло, прокачування спеціалізацій та HCE-підземелля.",
    )
    alb_cat = await _ensure_category(db, alb, "leveling", "Прокачування та Fame", 1)
    await _add_per_unit_service(
        db, game=alb, category=alb_cat,
        slug="albion-fame-farm", title="Фарм бойової слави (Combat Fame)",
        short_description="Швидке прокачування гілки спорядження.",
        description="Ефективний груповий фарм слави на чорних локаціях та в Авалонських дорогах.",
        opt_code="fame_tens_m", opt_label="Обсяг Fame (по 10M)",
        min_val=1, max_val=30, step_val=1, unit_size=1, amount_cents=350,
    )

    er = await _ensure_game(
        db, "elden-ring", "Elden Ring",
        "Допомога з босами основної гри та DLC Shadow of the Erdtree, руни та білди.",
    )
    er_cat = await _ensure_category(db, er, "bosses", "Боси та послуги", 1)
    await _add_item_selection_service(
        db, game=er, category=er_cat,
        slug="elden-ring-bosses", title="Перемога над складними босами",
        short_description="Швидка допомога з ключовими босами (Malenia, Radahn, Messmer).",
        description="Вибіркове проходження найскладніших босів у кооперативі або на вашому збереженні.",
        items=[
            ("malenia", "Malenia, Blade of Miquella", 800),
            ("mohg", "Mohg, Lord of Blood", 600),
            ("messmer", "Messmer the Impaler", 900),
            ("promised_consort", "Promised Consort Radahn", 1400),
        ],
        requires_credentials=False,
    )

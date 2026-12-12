from datetime import datetime, timedelta, timezone
from sqlalchemy import select, update

from app.models.order import Order
from app.services.order_service import expire_unpaid_orders
from tests.conftest import login_as

async def test_catalog_contains_28_games_and_5_wot_services(client):
    r_games = await client.get("/api/v1/catalog/games")
    assert r_games.status_code == 200
    assert len(r_games.json()) >= 28

    r_wot = await client.get("/api/v1/catalog/services?game_slug=world-of-tanks")
    assert r_wot.status_code == 200
    slugs = {s["slug"] for s in r_wot.json()["items"]}
    assert {
        "personal-missions",
        "onslaught-rank-boost",
        "credits-farming",
        "tech-tree-leveling",
        "frontline",
    }.issubset(slugs)

async def test_order_creation_rejects_client_price_tamper_and_freezes_snapshot(client):
    cust_tok = await login_as(client, "customer@gametrade-demo.com", "CustomerPass123!")
    admin_tok = await login_as(client, "admin@gametrade-demo.com", "AdminPass123!")

    r_tamper = await client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={
            "service_slug": "credits-farming",
            "configuration": {"credits_millions": 10, "wn8_tier": "standard"},
            "credentials": {"game_login": "wot_fake@test.local", "game_password": "FakePassword1!", "server_region": "EU"},
            "total_price_cents": 1,
        },
    )
    assert r_tamper.status_code == 422

    r_create = await client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={
            "service_slug": "credits-farming",
            "configuration": {"credits_millions": 10, "wn8_tier": "standard"},
            "credentials": {"game_login": "wot_fake@test.local", "game_password": "FakePassword1!", "server_region": "EU"},
        },
    )
    assert r_create.status_code == 201, r_create.text
    order = r_create.json()
    assert order["status"] == "awaiting_payment"
    assert order["total_price_cents"] == 5000
    assert order["credentials"]["game_login"] == "wot_fake@test.local"

    r_svc = await client.get("/api/v1/catalog/services/credits-farming")
    per_unit_rule = next(r for r in r_svc.json()["pricing_rules"] if r["rule_type"] == "per_unit")
    r_upd = await client.patch(
        f"/api/v1/admin/pricing-rules/{per_unit_rule['id']}",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"amount_cents": 900},
    )
    assert r_upd.status_code == 200

    r_new_calc = await client.post(
        "/api/v1/pricing/calculate",
        json={"service_slug": "credits-farming", "configuration": {"credits_millions": 10, "wn8_tier": "standard"}},
    )
    assert r_new_calc.json()["total_price_cents"] == 9000

    r_existing = await client.get(
        f"/api/v1/orders/{order['id']}",
        headers={"Authorization": f"Bearer {cust_tok}"},
    )
    assert r_existing.json()["total_price_cents"] == 5000
    assert r_existing.json()["snapshot"]["total_price_cents"] == 5000

async def test_order_ownership_chat_isolation_and_credentials_wipe(client):
    cust1_tok = await login_as(client, "customer@gametrade-demo.com", "CustomerPass123!")
    cust2_tok = await login_as(client, "customer2@gametrade-demo.com", "CustomerPass123!")
    booster1_tok = await login_as(client, "booster@gametrade-demo.com", "BoosterPass123!")
    booster2_tok = await login_as(client, "booster2@gametrade-demo.com", "BoosterPass123!")
    admin_tok = await login_as(client, "admin@gametrade-demo.com", "AdminPass123!")

    r_ord = await client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {cust1_tok}"},
        json={
            "service_slug": "tech-tree-leveling",
            "configuration": {"xp_amount": 50000},
            "credentials": {"game_login": "secret_tank@test.local", "game_password": "SecretPass99", "server_region": "EU"},
        },
    )
    assert r_ord.status_code == 201
    order_id = r_ord.json()["id"]

    assert (await client.get(f"/api/v1/orders/{order_id}", headers={"Authorization": f"Bearer {cust2_tok}"})).status_code == 403
    assert (await client.get(f"/api/v1/orders/{order_id}/messages", headers={"Authorization": f"Bearer {cust2_tok}"})).status_code == 403
    assert (await client.post(f"/api/v1/orders/{order_id}/cancel", headers={"Authorization": f"Bearer {cust2_tok}"})).status_code == 403

    assert (await client.get(f"/api/v1/orders/{order_id}", headers={"Authorization": f"Bearer {booster2_tok}"})).status_code == 403

    r_chk = await client.post(
        "/api/v1/payments/checkout",
        headers={"Authorization": f"Bearer {cust1_tok}"},
        json={"order_id": order_id, "provider": "stripe"},
    )
    sess_id = r_chk.json()["provider_session_id"]
    r_sim = await client.post(f"/api/v1/payments/sandbox/session/{sess_id}/simulate", json={"action": "succeed"})
    assert r_sim.status_code == 200

    r_cancel_paid = await client.post(
        f"/api/v1/orders/{order_id}/cancel",
        headers={"Authorization": f"Bearer {cust1_tok}"},
    )
    assert r_cancel_paid.status_code == 409

    users_resp = await client.get("/api/v1/admin/boosters", headers={"Authorization": f"Bearer {admin_tok}"})
    b1_id = next(u["id"] for u in users_resp.json() if u["email"] == "booster@gametrade-demo.com")
    r_assign = await client.post(
        f"/api/v1/admin/orders/{order_id}/assign",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"booster_id": b1_id},
    )
    assert r_assign.status_code == 200
    assert r_assign.json()["status"] == "assigned"

    r_b1 = await client.get(f"/api/v1/orders/{order_id}", headers={"Authorization": f"Bearer {booster1_tok}"})
    assert r_b1.status_code == 200
    assert r_b1.json()["credentials"]["game_login"] == "secret_tank@test.local"
    assert (await client.get(f"/api/v1/orders/{order_id}", headers={"Authorization": f"Bearer {booster2_tok}"})).status_code == 403

    r_skip = await client.patch(
        f"/api/v1/orders/{order_id}/status",
        headers={"Authorization": f"Bearer {booster1_tok}"},
        json={"status": "completed"},
    )
    assert r_skip.status_code == 409

    assert (
        await client.patch(
            f"/api/v1/orders/{order_id}/status",
            headers={"Authorization": f"Bearer {booster1_tok}"},
            json={"status": "in_progress"},
        )
    ).status_code == 200
    assert (
        await client.patch(
            f"/api/v1/orders/{order_id}/progress",
            headers={"Authorization": f"Bearer {booster1_tok}"},
            json={"progress_percent": 50, "comment": "Половина досвіду готова"},
        )
    ).status_code == 200

    r_msg = await client.post(
        f"/api/v1/orders/{order_id}/messages",
        headers={"Authorization": f"Bearer {cust1_tok}"},
        json={"body": "Дякую за швидкий прогрес!"},
    )
    assert r_msg.status_code == 200

    r_done = await client.patch(
        f"/api/v1/orders/{order_id}/status",
        headers={"Authorization": f"Bearer {booster1_tok}"},
        json={"status": "completed"},
    )
    assert r_done.status_code == 200
    assert r_done.json()["status"] == "completed"
    assert r_done.json()["has_credentials_stored"] is False
    assert r_done.json()["credentials"] is None
    assert r_done.json()["booster_earnings_cents"] == 1050

    assert (
        await client.post(
            f"/api/v1/orders/{order_id}/review",
            headers={"Authorization": f"Bearer {cust2_tok}"},
            json={"rating": 5, "comment": "Чужий відгук"},
        )
    ).status_code == 403
    assert (
        await client.post(
            f"/api/v1/orders/{order_id}/review",
            headers={"Authorization": f"Bearer {cust1_tok}"},
            json={"rating": 5, "comment": "Швидко і якісно!"},
        )
    ).status_code == 201
    assert (
        await client.post(
            f"/api/v1/orders/{order_id}/review",
            headers={"Authorization": f"Bearer {cust1_tok}"},
            json={"rating": 4, "comment": "Другий відгук"},
        )
    ).status_code == 409

async def test_unpaid_order_30_minute_expiry_job_is_idempotent(client, db_session):
    cust_tok = await login_as(client, "customer@gametrade-demo.com", "CustomerPass123!")
    r_ord = await client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={
            "service_slug": "credits-farming",
            "configuration": {"credits_millions": 2, "wn8_tier": "standard"},
            "credentials": {"game_login": "exp_tank@test.local", "game_password": "FakePassword!", "server_region": "EU"},
        },
    )
    order_id = r_ord.json()["id"]

    await db_session.execute(
        update(Order)
        .where(Order.id == order_id)
        .values(expires_at=datetime.now(timezone.utc) - timedelta(minutes=31))
    )
    await db_session.commit()

    cancelled_first = await expire_unpaid_orders(db_session)
    assert cancelled_first == 1
    cancelled_second = await expire_unpaid_orders(db_session)
    assert cancelled_second == 0

    ord_obj = await db_session.scalar(select(Order).where(Order.id == order_id))
    assert ord_obj.status == "cancelled"
    assert ord_obj.credentials_encrypted is None

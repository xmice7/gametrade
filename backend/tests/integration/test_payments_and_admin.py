import json
from sqlalchemy import select

from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.communication import Notification
from app.models.payment import Payment, PaymentEvent
from app.providers.stripe_provider import sign_stripe_payload
from tests.conftest import login_as

async def _create_sample_order(client, token: str) -> str:
    r = await client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {token}"},
        json={
            "service_slug": "credits-farming",
            "configuration": {"credits_millions": 10, "wn8_tier": "standard"},
            "credentials": {
                "game_login": "pay_tester@test.local",
                "game_password": "FakePassword123!",
                "server_region": "EU",
            },
        },
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]

async def test_five_mandatory_payment_scenarios_and_signature_guard(client, db_session):
    cust_tok = await login_as(client, "customer@gametrade-demo.com", "CustomerPass123!")
    admin_tok = await login_as(client, "admin@gametrade-demo.com", "AdminPass123!")
    settings = get_settings()

    r_bad_sig = await client.post(
        "/api/v1/webhooks/stripe",
        content=b'{"id": "evt_forged", "type": "checkout.session.completed"}',
        headers={"Stripe-Signature": "t=9999999999,v1=deadbeef"},
    )
    assert r_bad_sig.status_code == 400

    order_ok = await _create_sample_order(client, cust_tok)
    chk_ok = await client.post(
        "/api/v1/payments/checkout",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={"order_id": order_ok, "provider": "stripe"},
    )
    assert chk_ok.status_code == 200
    sess_ok = chk_ok.json()["provider_session_id"]

    sim_ok = await client.post(f"/api/v1/payments/sandbox/session/{sess_ok}/simulate", json={"action": "succeed"})
    assert sim_ok.status_code == 200
    assert sim_ok.json()["status"] == "processed"
    assert sim_ok.json()["order_status"] == "paid"

    sim_dup = await client.post(f"/api/v1/payments/sandbox/session/{sess_ok}/simulate", json={"action": "duplicate"})
    assert sim_dup.status_code == 200
    assert sim_dup.json()["status"] == "ignored_duplicate"
    notifs = (
        await db_session.execute(
            select(Notification).where(Notification.order_id == order_ok, Notification.event_type == "order_paid")
        )
    ).scalars().all()
    assert len(notifs) == 1

    pay_row = await db_session.scalar(select(Payment).where(Payment.order_id == order_ok))
    assert pay_row is not None
    r_part = await client.post(
        f"/api/v1/admin/payments/{pay_row.id}/refund",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"amount_cents": 2000, "reason": "Часткове повернення за 4M"},
    )
    assert r_part.status_code == 200
    assert r_part.json()["amount_cents"] == 2000

    r_over = await client.post(
        f"/api/v1/admin/payments/{pay_row.id}/refund",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"amount_cents": 3500, "reason": "Забагато"},
    )
    assert r_over.status_code == 409

    r_rest = await client.post(
        f"/api/v1/admin/payments/{pay_row.id}/refund",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"amount_cents": 3000, "reason": "Решта суми"},
    )
    assert r_rest.status_code == 200
    ord_after_ref = await client.get(f"/api/v1/orders/{order_ok}", headers={"Authorization": f"Bearer {cust_tok}"})
    assert ord_after_ref.json()["status"] == "refunded"
    assert ord_after_ref.json()["has_credentials_stored"] is False

    order_dec = await _create_sample_order(client, cust_tok)
    chk_1 = await client.post(
        "/api/v1/payments/checkout",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={"order_id": order_dec, "provider": "stripe"},
    )
    sess_1 = chk_1.json()["provider_session_id"]
    sim_dec = await client.post(f"/api/v1/payments/sandbox/session/{sess_1}/simulate", json={"action": "decline"})
    assert sim_dec.status_code == 200
    assert sim_dec.json()["status"] == "failed"

    ord_dec_state = await client.get(f"/api/v1/orders/{order_dec}", headers={"Authorization": f"Bearer {cust_tok}"})
    assert ord_dec_state.json()["status"] == "awaiting_payment"
    chk_2 = await client.post(
        "/api/v1/payments/checkout",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={"order_id": order_dec, "provider": "stripe"},
    )
    assert chk_2.status_code == 200
    sim_retry_ok = await client.post(
        f"/api/v1/payments/sandbox/session/{chk_2.json()['provider_session_id']}/simulate",
        json={"action": "succeed"},
    )
    assert sim_retry_ok.json()["order_status"] == "paid"

    order_mis = await _create_sample_order(client, cust_tok)
    chk_mis = await client.post(
        "/api/v1/payments/checkout",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={"order_id": order_mis, "provider": "stripe"},
    )
    sess_mis = chk_mis.json()["provider_session_id"]
    sim_mis = await client.post(
        f"/api/v1/payments/sandbox/session/{sess_mis}/simulate",
        json={"action": "mismatch", "override_amount_cents": 100},
    )
    assert sim_mis.status_code == 200
    assert sim_mis.json()["status"] == "amount_mismatch"

    ord_mis_state = await client.get(f"/api/v1/orders/{order_mis}", headers={"Authorization": f"Bearer {cust_tok}"})
    assert ord_mis_state.json()["status"] == "awaiting_payment"
    audit_mis = await db_session.scalar(
        select(AuditLog).where(AuditLog.action == "payment_amount_mismatch")
    )
    assert audit_mis is not None

async def test_manual_payment_admin_confirm_and_reports_and_catalog_crud(client):
    cust_tok = await login_as(client, "customer@gametrade-demo.com", "CustomerPass123!")
    admin_tok = await login_as(client, "admin@gametrade-demo.com", "AdminPass123!")

    order_id = await _create_sample_order(client, cust_tok)
    chk = await client.post(
        "/api/v1/payments/checkout",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={"order_id": order_id, "provider": "manual"},
    )
    assert chk.status_code == 200
    assert chk.json()["status"] == "pending_manual"
    pay_id = chk.json()["payment_id"]

    assert (
        await client.post(
            f"/api/v1/admin/payments/{pay_id}/confirm",
            headers={"Authorization": f"Bearer {cust_tok}"},
        )
    ).status_code == 403

    r_conf = await client.post(
        f"/api/v1/admin/payments/{pay_id}/confirm",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"comment": "Тестовий переказ перевірено"},
    )
    assert r_conf.status_code == 200
    assert r_conf.json()["status"] == "succeeded"

    r_game = await client.post(
        "/api/v1/admin/games",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"slug": "warframe", "name": "Warframe", "description": "Платина та реліквії"},
    )
    assert r_game.status_code == 201
    game_id = r_game.json()["id"]

    r_svc = await client.post(
        "/api/v1/admin/services",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={
            "game_id": game_id,
            "slug": "warframe-endo-farm",
            "title": "Фарм Ендо",
            "short_description": "Фарм Ендо на арені",
            "description": "Повний опис",
            "pricing_model": "per_unit",
            "requires_credentials": False,
        },
    )
    assert r_svc.status_code == 201
    svc_id = r_svc.json()["id"]
    r_opt = await client.post(
        f"/api/v1/admin/services/{svc_id}/options",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={
            "code": "endo_k",
            "label": "Ендо (тис.)",
            "option_type": "number_range",
            "is_required": True,
            "min_value": 10,
            "max_value": 100,
            "step_value": 10,
        },
    )
    assert r_opt.status_code == 201
    r_rule = await client.post(
        f"/api/v1/admin/services/{svc_id}/pricing-rules",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={
            "option_id": r_opt.json()["id"],
            "rule_type": "per_unit",
            "unit_size": 10,
            "amount_cents": 400,
        },
    )
    assert r_rule.status_code == 201

    r_calc = await client.post(
        "/api/v1/pricing/calculate",
        json={"service_slug": "warframe-endo-farm", "configuration": {"endo_k": 30}},
    )
    assert r_calc.status_code == 200
    assert r_calc.json()["total_price_cents"] == 1200

    r_rep = await client.get("/api/v1/admin/reports/summary", headers={"Authorization": f"Bearer {admin_tok}"})
    assert r_rep.status_code == 200
    assert r_rep.json()["net_revenue_cents"] > 0
    assert r_rep.json()["total_orders"] >= 4

    r_audit = await client.get("/api/v1/admin/audit-logs", headers={"Authorization": f"Bearer {admin_tok}"})
    assert r_audit.status_code == 200
    actions = {a["action"] for a in r_audit.json()}
    assert {"manual_payment_confirmed", "game_created", "service_created", "pricing_rule_created"}.issubset(actions)

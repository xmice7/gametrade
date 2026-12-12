import json

from app.core.config import get_settings
from app.providers.stripe_provider import sign_stripe_payload
from tests.conftest import login_as

async def test_buyer_confirm_and_funpay_style_system_chat_notifications(client):
    cust_tok = await login_as(client, "customer@gametrade-demo.com", "CustomerPass123!")
    booster_tok = await login_as(client, "booster@gametrade-demo.com", "BoosterPass123!")
    admin_tok = await login_as(client, "admin@gametrade-demo.com", "AdminPass123!")
    settings = get_settings()

    r_ord = await client.post(
        "/api/v1/orders",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={
            "service_slug": "credits-farming",
            "configuration": {"credits_millions": 5, "wn8_tier": "standard"},
            "credentials": {
                "game_login": "confirm_tester@test.local",
                "game_password": "FakePassword123!",
                "server_region": "EU",
            },
        },
    )
    assert r_ord.status_code == 201, r_ord.text
    order_data = r_ord.json()
    order_id = order_data["id"]
    order_number = order_data["order_number"]

    chk = await client.post(
        "/api/v1/payments/checkout",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={"order_id": order_id, "provider": "stripe"},
    )
    assert chk.status_code == 200, chk.text
    payment_info = chk.json()

    payload = json.dumps(
        {
            "id": f"evt_confirm_flow_{order_number}",
            "type": "checkout.session.completed",
            "data": {
                "object": {
                    "id": payment_info["provider_session_id"],
                    "payment_intent": "pi_confirm_flow_123",
                    "amount_total": payment_info["amount_cents"],
                    "currency": payment_info["currency"].lower(),
                    "metadata": {"order_id": order_id, "payment_id": payment_info["payment_id"]},
                }
            },
        }
    ).encode("utf-8")
    sig = sign_stripe_payload(payload, settings.STRIPE_WEBHOOK_SECRET)
    r_wh = await client.post(
        "/api/v1/webhooks/stripe",
        content=payload,
        headers={"Stripe-Signature": sig},
    )
    assert r_wh.status_code == 200, r_wh.text

    boosters = await client.get("/api/v1/admin/boosters", headers={"Authorization": f"Bearer {admin_tok}"})
    booster_id = next(u["id"] for u in boosters.json() if u["email"] == "booster@gametrade-demo.com")
    r_assign = await client.post(
        f"/api/v1/admin/orders/{order_id}/assign",
        headers={"Authorization": f"Bearer {admin_tok}"},
        json={"booster_id": booster_id},
    )
    assert r_assign.status_code == 200

    r_msgs1 = await client.get(
        f"/api/v1/orders/{order_id}/messages",
        headers={"Authorization": f"Bearer {cust_tok}"},
    )
    assert r_msgs1.status_code == 200
    bodies1 = [m["body"] for m in r_msgs1.json() if m["is_system"]]
    assert any(f"оплатив замовлення #{order_number}" in b for b in bodies1)

    r_deliver = await client.post(
        f"/api/v1/orders/{order_id}/seller-deliver",
        headers={"Authorization": f"Bearer {booster_tok}"},
    )
    assert r_deliver.status_code == 200, r_deliver.text
    deliv_json = r_deliver.json()
    assert deliv_json["status"] == "in_progress"
    assert deliv_json["progress_percent"] == 100
    assert deliv_json["booster_earnings_cents"] == 0

    r_msgs_deliv = await client.get(
        f"/api/v1/orders/{order_id}/messages",
        headers={"Authorization": f"Bearer {cust_tok}"},
    )
    assert any("позначив замовлення" in m["body"] for m in r_msgs_deliv.json() if m["is_system"])

    r_forbidden = await client.post(
        f"/api/v1/orders/{order_id}/confirm",
        headers={"Authorization": f"Bearer {booster_tok}"},
    )
    assert r_forbidden.status_code == 403

    r_confirm = await client.post(
        f"/api/v1/orders/{order_id}/confirm",
        headers={"Authorization": f"Bearer {cust_tok}"},
    )
    assert r_confirm.status_code == 200, r_confirm.text
    conf_json = r_confirm.json()
    assert conf_json["status"] == "completed"
    assert conf_json["booster_earnings_cents"] > 0

    r_msgs2 = await client.get(
        f"/api/v1/orders/{order_id}/messages",
        headers={"Authorization": f"Bearer {cust_tok}"},
    )
    assert r_msgs2.status_code == 200
    bodies2 = [m["body"] for m in r_msgs2.json() if m["is_system"]]
    assert any("підтвердив успішне виконання замовлення" in b for b in bodies2)

    r_rev = await client.post(
        f"/api/v1/orders/{order_id}/review",
        headers={"Authorization": f"Bearer {cust_tok}"},
        json={"rating": 5, "comment": "Швидке та якісне виконання, дякую!"},
    )
    assert r_rev.status_code == 201, r_rev.text

    r_msgs3 = await client.get(
        f"/api/v1/orders/{order_id}/messages",
        headers={"Authorization": f"Bearer {cust_tok}"},
    )
    assert r_msgs3.status_code == 200
    bodies3 = [m["body"] for m in r_msgs3.json() if m["is_system"]]
    assert any(f"залишив відгук до замовлення #{order_number}" in b for b in bodies3)

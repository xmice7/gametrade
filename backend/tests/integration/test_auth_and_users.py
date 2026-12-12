import re
from app.core.email import email_service
from tests.conftest import login_as

async def test_register_verify_login_refresh_logout_and_password_reset(client):
    r_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "new_player@gametrade-demo.com",
            "username": "new_player_ua",
            "password": "StrongPassword123!",
        },
    )
    assert r_reg.status_code == 201, r_reg.text
    assert r_reg.json()["role"] == "customer"
    assert r_reg.json()["is_email_verified"] is False

    assert len(email_service.outbox) >= 1
    body = email_service.outbox[-1].body
    m = re.search(r"token=([A-Za-z0-9_-]+)", body)
    assert m is not None
    verify_token = m.group(1)

    r_ver = await client.post("/api/v1/auth/verify-email", json={"token": verify_token})
    assert r_ver.status_code == 200

    r_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "new_player@gametrade-demo.com", "password": "StrongPassword123!"},
    )
    assert r_login.status_code == 200
    assert r_login.json()["user"]["is_email_verified"] is True
    old_cookie = r_login.cookies.get("refresh_token")
    assert old_cookie

    r_ref = await client.post("/api/v1/auth/refresh", cookies={"refresh_token": old_cookie})
    assert r_ref.status_code == 200
    new_cookie = r_ref.cookies.get("refresh_token")
    assert new_cookie and new_cookie != old_cookie

    r_reuse = await client.post("/api/v1/auth/refresh", cookies={"refresh_token": old_cookie})
    assert r_reuse.status_code == 401

    r_fg = await client.post("/api/v1/auth/forgot-password", json={"email": "new_player@gametrade-demo.com"})
    assert r_fg.status_code == 200
    reset_match = re.search(r"token=([A-Za-z0-9_-]+)", email_service.outbox[-1].body)
    assert reset_match is not None
    r_rst = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_match.group(1), "new_password": "EvenBetterPassword1!"},
    )
    assert r_rst.status_code == 200

    r_bad = await client.post(
        "/api/v1/auth/login",
        json={"email": "new_player@gametrade-demo.com", "password": "StrongPassword123!"},
    )
    assert r_bad.status_code == 401
    r_ok = await client.post(
        "/api/v1/auth/login",
        json={"email": "new_player@gametrade-demo.com", "password": "EvenBetterPassword1!"},
    )
    assert r_ok.status_code == 200
    ok_cookie = r_ok.cookies.get("refresh_token")

    r_out = await client.post("/api/v1/auth/logout", cookies={"refresh_token": ok_cookie})
    assert r_out.status_code == 200
    r_after_out = await client.post("/api/v1/auth/refresh", cookies={"refresh_token": ok_cookie})
    assert r_after_out.status_code == 401

async def test_login_rate_limiting_and_rbac_blocking(client):
    cust_tok = await login_as(client, "customer@gametrade-demo.com", "CustomerPass123!")
    r_adm = await client.get("/api/v1/admin/users", headers={"Authorization": f"Bearer {cust_tok}"})
    assert r_adm.status_code == 403

    for _ in range(9):
        await client.post(
            "/api/v1/auth/login",
            json={"email": "customer@gametrade-demo.com", "password": "WrongPassword"},
        )
    r_limited = await client.post(
        "/api/v1/auth/login",
        json={"email": "customer@gametrade-demo.com", "password": "WrongPassword"},
    )
    assert r_limited.status_code == 429

async def test_personal_data_export_and_account_deletion(client):
    await client.post(
        "/api/v1/auth/register",
        json={"email": "gdpr@gametrade-demo.com", "username": "gdpr_user", "password": "Password123!"},
    )
    tok = await login_as(client, "gdpr@gametrade-demo.com", "Password123!")

    r_exp = await client.get("/api/v1/users/me/export", headers={"Authorization": f"Bearer {tok}"})
    assert r_exp.status_code == 200
    assert r_exp.json()["profile"]["email"] == "gdpr@gametrade-demo.com"

    r_del = await client.delete("/api/v1/users/me", headers={"Authorization": f"Bearer {tok}"})
    assert r_del.status_code == 200

    r_me = await client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {tok}"})
    assert r_me.status_code == 401

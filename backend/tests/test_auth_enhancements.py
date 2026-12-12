from unittest.mock import AsyncMock, MagicMock, patch

from app.core.config import get_settings
from app.services.auth_service import compute_user_badge

def test_compute_user_badge():
    assert compute_user_badge("korglosa@gmail.com") == "Dev"
    assert compute_user_badge("Korglosa@GMAIL.COM") == "Dev"
    assert compute_user_badge("magazine@gametrade.shop") is None
    assert compute_user_badge(None) is None

async def test_login_by_username_and_auth_config(client):
    r_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "pro_tanker_ua", "password": "BoosterPass123!"},
    )
    assert r_login.status_code == 200, r_login.text
    assert r_login.json()["user"]["username"] == "pro_tanker_ua"
    assert r_login.json()["user"]["badge"] is None

    r_cfg = await client.get("/api/v1/auth/config")
    assert r_cfg.status_code == 200
    assert "google_client_id" in r_cfg.json()

async def test_google_login_creates_and_links_user(client):
    settings = get_settings()
    orig_client_id = settings.GOOGLE_CLIENT_ID
    settings.GOOGLE_CLIENT_ID = "test-google-client-id.apps.googleusercontent.com"
    try:
        fake_resp = MagicMock()
        fake_resp.status_code = 200
        fake_resp.json.return_value = {
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "korglosa@gmail.com",
            "email_verified": "true",
            "picture": "https://lh3.googleusercontent.com/a/example",
        }
        mock_client = MagicMock()
        mock_client.__aenter__ = AsyncMock(return_value=mock_client)
        mock_client.__aexit__ = AsyncMock(return_value=False)
        mock_client.get = AsyncMock(return_value=fake_resp)

        with patch("app.services.auth_service.httpx.AsyncClient", return_value=mock_client):
            r_google = await client.post(
                "/api/v1/auth/google",
                json={"credential": "header.payload.signature_token_value"},
            )
        assert r_google.status_code == 200, r_google.text
        data = r_google.json()
        assert data["user"]["email"] == "korglosa@gmail.com"
        assert data["user"]["badge"] == "Dev"
        assert data["user"]["is_email_verified"] is True

        fake_resp.json.return_value["aud"] = "wrong-client-id"
        with patch("app.services.auth_service.httpx.AsyncClient", return_value=mock_client):
            r_bad = await client.post(
                "/api/v1/auth/google",
                json={"credential": "header.payload.signature_token_value"},
            )
        assert r_bad.status_code == 401
    finally:
        settings.GOOGLE_CLIENT_ID = orig_client_id

import jwt
import pytest

from app.core.logging import mask_sensitive_data
from app.core.security import (
    create_access_token,
    decode_access_token,
    decrypt_credentials,
    encrypt_credentials,
    hash_password,
    hash_token,
    verify_password,
)

def test_argon2_password_hashing_and_verification():
    raw = "SuperSecret123!"
    hashed = hash_password(raw)
    assert hashed.startswith("$argon2id$")
    assert verify_password(raw, hashed) is True
    assert verify_password("WrongPassword!", hashed) is False

def test_jwt_access_token_roundtrip_and_tamper_rejection():
    token = create_access_token(subject="user-123", role="customer", expires_minutes=5)
    payload = decode_access_token(token)
    assert payload["sub"] == "user-123"
    assert payload["role"] == "customer"
    assert payload["type"] == "access"

    with pytest.raises(jwt.PyJWTError):
        decode_access_token(token + "tampered")

def test_fernet_credentials_encryption_roundtrip():
    secret_creds = {"game_login": "test_tanker@wot.test", "game_password": "FakePassword99!", "server": "EU"}
    encrypted = encrypt_credentials(secret_creds)
    assert "FakePassword99!" not in encrypted
    assert "test_tanker" not in encrypted
    decrypted = decrypt_credentials(encrypted)
    assert decrypted == secret_creds

    with pytest.raises(ValueError):
        decrypt_credentials("invalid-ciphertext")

def test_token_sha256_hash_is_deterministic_hex():
    d1 = hash_token("abc-token")
    d2 = hash_token("abc-token")
    assert d1 == d2
    assert len(d1) == 64

def test_log_masking_redacts_secrets_and_cards():
    raw = {
        "password": "MyPassword123",
        "nested": {"access_token": "jwt.token.here", "ok_field": "visible"},
        "note": "Card 4242 4242 4242 4242 declined",
    }
    cleaned = mask_sensitive_data(raw)
    assert cleaned["password"] == "***REDACTED***"
    assert cleaned["nested"]["access_token"] == "***REDACTED***"
    assert cleaned["nested"]["ok_field"] == "visible"
    assert "4242" not in cleaned["note"]
    assert "***CARD_REDACTED***" in cleaned["note"]

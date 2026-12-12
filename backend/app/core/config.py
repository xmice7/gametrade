import os
from pathlib import Path
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT_ENV_PATH = Path(__file__).resolve().parents[3] / ".env"

class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_ENV_PATH) if ROOT_ENV_PATH.exists() else ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "GameTrade"
    APP_ENV: str = "development"
    APP_BASE_URL: str = "http://localhost:8000"
    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    DATABASE_URL: str = "postgresql+asyncpg://gametrade:gametrade_dev@127.0.0.1:5432/gametrade"
    TEST_DATABASE_URL: str = "postgresql+asyncpg://gametrade:gametrade_dev@127.0.0.1:5432/gametrade_test"

    JWT_SECRET_KEY: str = "dev-only-jwt-secret-key-please-override-via-env-123456"
    JWT_ALGORITHM: str = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    CREDENTIALS_ENCRYPTION_KEY: str = ""
    GOOGLE_CLIENT_ID: str = ""

    STRIPE_SECRET_KEY: str = "sk_test_sandbox_local"
    STRIPE_PUBLISHABLE_KEY: str = "pk_test_sandbox_local"
    STRIPE_WEBHOOK_SECRET: str = "whsec_sandbox_local_secret"
    STRIPE_ALLOW_LOCAL_SANDBOX: bool = True

    SMTP_HOST: str = "127.0.0.1"
    SMTP_PORT: int = 1025
    SMTP_FROM_EMAIL: str = "noreply@gametrade-demo.com"

    UNPAID_ORDER_EXPIRY_MINUTES: int = 30
    EXPIRY_JOB_INTERVAL_SECONDS: int = 60
    DEFAULT_BOOSTER_COMMISSION_PERCENT: int = 70

    @property
    def cors_origins_list(self) -> list[str]:
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        for env_key in ("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL"):
            host = os.environ.get(env_key, "").strip()
            if host:
                url = f"https://{host}" if not host.startswith("http") else host
                if url not in origins:
                    origins.append(url)
        return origins

    @property
    def effective_frontend_url(self) -> str:
        configured = self.FRONTEND_URL.strip().rstrip("/")
        if "localhost" not in configured and "127.0.0.1" not in configured:
            return configured
        for env_key in ("VERCEL_PROJECT_PRODUCTION_URL", "VERCEL_URL"):
            host = os.environ.get(env_key, "").strip()
            if host:
                return f"https://{host}".rstrip("/") if not host.startswith("http") else host.rstrip("/")
        return configured

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.lower() == "production" or os.environ.get("VERCEL_ENV") == "production"

    @property
    def is_local_stripe_sandbox(self) -> bool:
        return self.STRIPE_ALLOW_LOCAL_SANDBOX and (
            self.STRIPE_SECRET_KEY.startswith("sk_test_sandbox")
            or not self.STRIPE_SECRET_KEY
        )

@lru_cache
def get_settings() -> Settings:
    return Settings()

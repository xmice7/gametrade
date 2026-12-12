import pytest
from sqlalchemy import text

from app.core.email import email_service
from app.core.rate_limit import rate_limiter
from app.seeds.demo_seed import seed_all
from tests.conftest import TestSessionLocal, test_engine

@pytest.fixture(autouse=True)
async def reset_integration_db():
    rate_limiter.reset()
    rate_limiter.enabled = True
    email_service.clear_outbox()

    async with test_engine.begin() as conn:
        await conn.execute(
            text(
                "TRUNCATE TABLE audit_logs, notifications, reviews, messages, refunds, "
                "payment_events, payments, order_status_history, order_configuration_snapshots, "
                "orders, promo_codes, service_option_rules, service_pricing_rules, "
                "service_options, services, categories, games, auth_action_tokens, "
                "refresh_tokens, users, roles RESTART IDENTITY CASCADE"
            )
        )

    async with TestSessionLocal() as session:
        await seed_all(session)

    yield

    await test_engine.dispose()

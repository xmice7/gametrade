import asyncio
from contextlib import suppress

from app.core.config import get_settings
from app.core.database import AsyncSessionLocal
from app.core.logging import logger
from app.services.order_service import expire_unpaid_orders

async def expiry_worker_loop() -> None:
    settings = get_settings()
    interval = max(10, settings.EXPIRY_JOB_INTERVAL_SECONDS)
    while True:
        try:
            async with AsyncSessionLocal() as db:
                expired_count = await expire_unpaid_orders(db)
                if expired_count > 0:
                    logger.info(
                        "Expired unpaid orders",
                        extra={"extra_data": {"count": expired_count}},
                    )
        except Exception as exc:
            logger.error(
                "Expiry worker iteration failed",
                extra={"extra_data": {"error_type": type(exc).__name__}},
            )
        await asyncio.sleep(interval)

def start_expiry_worker() -> asyncio.Task:
    return asyncio.create_task(expiry_worker_loop())

async def stop_expiry_worker(task: asyncio.Task | None) -> None:
    if task is None:
        return
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task

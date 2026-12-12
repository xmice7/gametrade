import asyncio
import re
import time
from datetime import datetime, timezone
from typing import Any

import httpx

from app.core.logging import logger

FX_REFRESH_INTERVAL_SECONDS = 12 * 3600
RULYA_URL = "https://rulya-bank.com.ua"
NBU_URL = "https://bank.gov.ua/NBUStatService/v1/statdirectory/exchange?json"

def _parse_rulya_rate(html: str, currency: str) -> float | None:
    pattern = rf"<h3>\s*{re.escape(currency)}\s*</h3>(.*?)</tr>"
    m = re.search(pattern, html, re.IGNORECASE | re.DOTALL)
    if not m:
        return None
    nums = [float(x) for x in re.findall(r"<h3>\s*(\d+(?:\.\d+)?)\s*</h3>", m.group(1))]
    valid = [n for n in nums if 10.0 <= n <= 200.0]
    if not valid:
        return None
    return valid[-1] if len(valid) >= 2 else valid[0]

class FxRateManager:

    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self._last_fetch_monotonic: float = 0.0
        self._state: dict[str, Any] = {
            "base": "USD",
            "uah_per_usd": 45.10,
            "uah_per_eur": 49.20,
            "rates": {
                "USD": 1.0,
                "UAH": 45.10,
                "EUR": round(45.10 / 49.20, 4),
            },
            "source": "default",
            "updated_at": datetime.now(timezone.utc).isoformat(),
            "refresh_interval_hours": 12,
        }

    async def refresh_now(self) -> dict[str, Any]:
        async with self._lock:
            uah_per_usd: float | None = None
            uah_per_eur: float | None = None
            source = "default"

            headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) GameTrade/1.0"}
            async with httpx.AsyncClient(timeout=3.0, headers=headers, follow_redirects=True) as client:
                try:
                    resp = await client.get(RULYA_URL)
                    if resp.status_code == 200 and resp.text:
                        usd = _parse_rulya_rate(resp.text, "USD")
                        eur = _parse_rulya_rate(resp.text, "EUR")
                        if usd and eur:
                            uah_per_usd = usd
                            uah_per_eur = eur
                            source = "rulya-bank.com.ua"
                except Exception as exc:
                    logger.warning("Failed fetching FX rates from rulya-bank.com.ua: %s", exc)

                if not (uah_per_usd and uah_per_eur):
                    try:
                        resp = await client.get(NBU_URL)
                        if resp.status_code == 200:
                            data = resp.json()
                            by_cc = {
                                item.get("cc"): float(item.get("rate", 0))
                                for item in data
                                if item.get("cc") in {"USD", "EUR"}
                            }
                            if by_cc.get("USD", 0) > 10 and by_cc.get("EUR", 0) > 10:
                                uah_per_usd = by_cc["USD"]
                                uah_per_eur = by_cc["EUR"]
                                source = "bank.gov.ua"
                    except Exception as exc:
                        logger.warning("Failed fetching FX rates from NBU: %s", exc)

            if uah_per_usd and uah_per_eur:
                self._state = {
                    "base": "USD",
                    "uah_per_usd": round(uah_per_usd, 4),
                    "uah_per_eur": round(uah_per_eur, 4),
                    "rates": {
                        "USD": 1.0,
                        "UAH": round(uah_per_usd, 4),
                        "EUR": round(uah_per_usd / uah_per_eur, 4),
                    },
                    "source": source,
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                    "refresh_interval_hours": 12,
                }
                self._last_fetch_monotonic = time.monotonic()
                logger.info(
                    "FX rates updated from %s: USD=%.4f UAH, EUR=%.4f UAH",
                    source,
                    uah_per_usd,
                    uah_per_eur,
                )
            elif self._last_fetch_monotonic == 0.0:
                self._last_fetch_monotonic = time.monotonic()

            return self._state

    async def get_rates(self, force: bool = False) -> dict[str, Any]:
        stale = (
            self._last_fetch_monotonic == 0.0
            or (time.monotonic() - self._last_fetch_monotonic) >= FX_REFRESH_INTERVAL_SECONDS
        )
        if force or stale:
            return await self.refresh_now()
        return self._state

fx_manager = FxRateManager()

async def _fx_loop() -> None:
    while True:
        try:
            await fx_manager.refresh_now()
        except Exception as exc:
            logger.error("FX periodic worker error: %s", exc)
        await asyncio.sleep(FX_REFRESH_INTERVAL_SECONDS)

def start_fx_worker() -> asyncio.Task:
    return asyncio.create_task(_fx_loop())

async def stop_fx_worker(task: asyncio.Task | None) -> None:
    if task is None:
        return
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass

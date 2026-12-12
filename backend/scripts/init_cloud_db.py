import argparse
import asyncio
import os
import subprocess
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

async def _seed_cloud() -> None:
    from app.core.database import AsyncSessionLocal, engine
    from app.seeds.demo_seed import seed_all

    try:
        async with AsyncSessionLocal() as db:
            await seed_all(db)
    finally:
        await engine.dispose()

def main() -> int:
    parser = argparse.ArgumentParser(
        description="Запуск Alembic міграцій та початкового заповнення (28 ігор + P2P лоти) у хмарну PostgreSQL."
    )
    parser.add_argument(
        "--allow-local",
        action="store_true",
        help="Дозволити запуск для локальної бази даних (localhost / 127.0.0.1).",
    )
    args = parser.parse_args()

    db_url = os.environ.get("DATABASE_URL", "").strip()
    if not db_url:
        print(
            "Помилка: змінна середовища DATABASE_URL не задана. "
            "Задайте рядок підключення Neon PostgreSQL перед запуском скрипта.",
            file=sys.stderr,
        )
        return 1

    if not args.allow_local and ("localhost" in db_url or "127.0.0.1" in db_url):
        print(
            "Помилка: DATABASE_URL вказує на localhost/127.0.0.1. "
            "Передайте хмарний рядок підключення Neon або використайте --allow-local.",
            file=sys.stderr,
        )
        return 1

    print("[1/2] Виконання міграцій Alembic...")
    res = subprocess.run(
        [sys.executable, "-m", "alembic", "upgrade", "head"],
        cwd=str(BACKEND_DIR),
        env=os.environ.copy(),
    )
    if res.returncode != 0:
        print("Помилка під час виконання Alembic міграцій.", file=sys.stderr)
        return res.returncode

    print("[2/2] Заповнення бази даних (ролі, 28 ігор, P2P-лоти, тестові акаунти)...")
    asyncio.run(_seed_cloud())
    print("Готово! Хмарну базу даних успішно ініціалізовано.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())

# Інструкція зі встановлення та розгортання GameTrade

Цей документ описує два способи запуску системи: контейнеризований (Docker Compose) та локальний на Windows 10/11 (PostgreSQL 16 + Python 3.12 + Node.js 20+).

## 1. Системні вимоги

- **Docker-розгортання:** Docker Engine 24+, Docker Compose v2+.
- **Локальне розгортання:**
  - PostgreSQL 16 (або портативна збірка PostgreSQL 16 у каталозі користувача);
  - Python 3.12+;
  - Node.js 20+ та npm 10+.

## 2. Налаштування змінних середовища (`.env`)

Скопіюйте шаблон `.env.example` у файл `.env` у кореневому каталозі репозиторію:

```powershell
Copy-Item .env.example .env
```

Переконайтеся, що у `.env` задані реальні секрети:
- `DATABASE_URL` та `TEST_DATABASE_URL` (для `asyncpg`);
- `JWT_SECRET_KEY` (випадковий ключ щонайменше 32 байти);
- `CREDENTIALS_ENCRYPTION_KEY` (валідний ключ Fernet довжиною 32 байти в base64, генерується командою `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`);
- `STRIPE_WEBHOOK_SECRET` (секрет для перевірки підписів `HMAC-SHA256`, у локальному Sandbox працює без зовнішніх ключів Stripe);
- `PAYMENT_MODE=stripe_sandbox`.

## 3. Варіант А: Розгортання через Docker Compose

```bash
docker compose up --build -d
```

Сервіси, що запускаються:
1. `db` - PostgreSQL 16 (порт `5432`, healthcheck `pg_isready`).
2. `backend` - FastAPI + автоматичне застосування міграцій `alembic upgrade head` при старті контейнера (порт `8000`).
3. `frontend` - виробнича збірка Vite + Nginx з проксі для `/api` (порт `80`).

Після першого запуску завантажте початкові дані:

```bash
docker compose exec backend python -m app.seeds.demo_seed
```

## 4. Варіант Б: Локальне розгортання на Windows

### 4.1. Підготовка бази даних PostgreSQL 16

Створіть користувача `gametrade` та дві бази даних (`gametrade` і `gametrade_test`):

```sql
CREATE USER gametrade WITH PASSWORD 'gametrade_dev';
CREATE DATABASE gametrade OWNER gametrade;
CREATE DATABASE gametrade_test OWNER gametrade;
```

### 4.2. Розгортання серверної частини (Backend)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m app.seeds.demo_seed
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
```

Сидінг (`app.seeds.demo_seed`) ідемпотентно створює 4 ролі, 5 тестових акаунтів (`@gametrade-demo.com`), 28 ігор, 67 категорій, 36 послуг, 2 промокоди (`WELCOME10`, `FLAT5`), 3 демонстраційні замовлення та 1 перевірений відгук.

### 4.3. Розгортання клієнтської частини (Frontend)

У новому вікні термінала:

```powershell
cd frontend
npm install
npm run dev
```

Для запуску виробничої збірки локально:

```powershell
npm run build
npm run preview -- --host 127.0.0.1 --port 5173
```

## 5. Перевірка працездатності після встановлення

1. Відкрийте `http://127.0.0.1:8000/docs` - має відкритися специфікація OpenAPI (61 маршрут).
2. Відкрийте `http://localhost:5173` - має завантажитися головна сторінка GameTrade з каталогом.
3. Запустіть набір автоматизованих тестів:

```powershell
cd backend
.\.venv\Scripts\pytest.exe --cov=app --cov-report=term-missing -v
```

Очікуваний результат: 26 пройдених тестів без пропусків і збоїв.

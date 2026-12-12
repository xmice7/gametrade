# GameTrade - P2P-маркетплейс віртуальних ігрових активів та послуг

Вебплатформа для купівлі, продажу та безпечного супроводу угод із віртуальними ігровими активами (акаунти, ігрова валюта, поінти, скіни, ключі з миттєвою автовидачею, бустинг та коучинг). Платформа підтримує **28 ігор**, єдиний акаунт покупця та продавця, двокроковий Escrow-захист угод, живу мультивалютність і хмарне розгортання на Vercel + Neon.

## Автори та академічні відомості

- **Автор:** Корж Олексій Олександрович, студент групи ФЕП-23
- **Спеціальність:** 121 - Інженерія програмного забезпечення
- **Навчальна дисципліна:** Веб програмування на стороні сервера
- **Заклад:** Львівський національний університет імені Івана Франка (ФЕКТ)
- **Науковий керівник:** асистент Іжик О. Б.
- **Рік виконання:** 2026

## Основні можливості системи

1. **P2P-каталог для 28 ігор:**
   - перегляд пропозицій за грою, категорією, моделлю ціноутворення, пошуком і сортуванням;
   - створення, редагування та керування власними лотами (`/sell`, `/sales`), завантаження зображень і налаштування миттєвої автовидачі товарів по позиціях (`delivery_items_json`, `stock_quantity`);
   - рейтинги та відгуки відображаються виключно на основі реальних оцінок після завершених угод.
2. **Серверний рушій ціноутворення (`PricingEngine`):**
   - підтримка моделей розрахунку: `per_unit`, `range`, `item_selection`, `fixed_package`, `time_based` та `hybrid`;
   - динамічні опції, правила сумісності (`excludes`, `requires`, `disables_when_value`), множники якості та промокоди;
   - повторний серверний розрахунок вартості та збереження незмінного цінового знімка (`order_configuration_snapshots`) при оформленні замовлення.
3. **Двокроковий Escrow-захист та життєвий цикл замовлення:**
   - статуси життєвого циклу: `awaiting_payment`, `paid`, `assigned`, `in_progress`, `completed`, `cancelled`, `refunded`;
   - після оплати кошти утримуються платформою; продавець позначає виконання кнопкою «Підтвердити виконання» (`POST /api/v1/orders/{id}/seller-deliver`), після чого замовлення переходить на перевірку покупцю без передчасного зарахування коштів;
   - фінальне завершення угоди та зарахування доходу продавцю відбувається виключно після натискання покупцем кнопки «Підтвердити виконання замовлення» (`POST /api/v1/orders/{id}/confirm`).
4. **Чат угод та системні сповіщення:**
   - пряма переписка покупця та продавця по кожному замовленню (`/messages`, `/orders/:id`);
   - системні картки сповіщень `GameTrade` при оплаті, автовидачі товару (з копіюванням в 1 клік), позначенні виконання продавцем, підтвердженні покупцем та публікації відгуку;
   - реальний час через Server-Sent Events (`EventSource`) локально та оптимізоване опитування в serverless-середовищі.
5. **Локалізація та живі курси валют:**
   - інтерфейс українською (за замовчуванням) та англійською мовами;
   - відображення цін у гривнях (`UAH`, за замовчуванням), доларах (`USD`) та євро (`EUR`) з автоматичним оновленням курсу кожні 12 годин (`GET /api/v1/fx/rates`, джерело `rulya-bank.com.ua` з резервним API НБУ).
6. **Безпека, авторизація та платежі:**
   - вхід за email або нікнеймом, а також через Google Sign-In (`POST /api/v1/auth/google`);
   - хешування паролів Argon2id, JWT Access Token (у пам'яті SPA) та ротаційний Refresh Token у `HttpOnly` cookie;
   - шифрування ігрових облікових даних алгоритмом Fernet (`AES-128-CBC + HMAC-SHA256`) з автоматичним видаленням після завершення або скасування угоди;
   - GDPR-експорт персональних даних і видалення облікового запису, завантаження аватара профілю;
   - абстракція `PaymentProvider` (`StripePaymentProvider` у тестовому / Sandbox-режимі з перевіркою `Stripe-Signature` та `ManualPaymentProvider`), ідемпотентна обробка webhook і повернення коштів адміністратором.

## Технологічний стек

| Рівень | Технології |
| --- | --- |
| **Backend** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0 (`asyncpg`), Alembic, PyJWT, argon2-cffi, cryptography (Fernet), stripe, httpx |
| **Database** | PostgreSQL 16 / Neon Serverless Postgres (міграції Alembic, транзакції, JSONB-знімки) |
| **Frontend** | React 18, TypeScript 5, Vite 6, Tailwind CSS 3, Framer Motion, React Router 6, TanStack Query 5, Lucide React |
| **Тестування** | Pytest, pytest-asyncio, pytest-cov, HTTPX (`ASGITransport`) |
| **Розгортання** | Vercel (Static SPA + Python Serverless Functions у регіоні `fra1`), Neon PostgreSQL, Docker Compose |

## Розгортання та запуск

### Варіант 1. Хмарний продакшн (Vercel + Neon)

Репозиторій містить готову конфігурацію для єдиного домену на Vercel: [vercel.json](vercel.json), [api/index.py](api/index.py) та [requirements.txt](requirements.txt).

1. Задайте змінні середовища на Vercel:
   - `DATABASE_URL` (рядок підключення PostgreSQL / Neon із `sslmode=require`)
   - `JWT_SECRET_KEY` (випадковий секретний рядок від 32 символів)
   - `APP_ENV=production`
   - `STRIPE_ALLOW_LOCAL_SANDBOX=true`
   - `GOOGLE_CLIENT_ID` (опціонально, для входу через Google)
2. Ініціалізуйте схему БД та початковий каталог у хмарній базі:

```powershell
cd backend
.\.venv\Scripts\python.exe scripts/init_cloud_db.py
```

### Варіант 2. Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

### Варіант 3. Локальний запуск на Windows

Для швидкого запуску локального середовища передбачено скрипти [start.bat](start.bat) і [stop.bat](stop.bat), або ручний запуск:

```powershell
# 1. Backend
cd backend
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (в іншому терміналі)
cd frontend
npm install
npm run dev
```

Доступні адреси:
- Вебзастосунок: `http://localhost:5173`
- Документація Swagger (OpenAPI): `http://127.0.0.1:8000/docs`

## Тестування та перевірка збірки

```powershell
# Модульні та інтеграційні тести backend
cd backend
.\.venv\Scripts\pytest.exe -q

# Перевірка типізації TypeScript та виробничої збірки frontend
cd ..\frontend
npm run build
```

Актуальний стан перевірок:
- Backend тести (`pytest -q`): **33 passed**, 0 помилок.
- Frontend збірка (`tsc --noEmit && vite build`): **0 помилок**.

## Структура репозиторію

```text
.
├── api/
│   └── index.py                # ASGI-точка входу FastAPI для Vercel Serverless
├── backend/
│   ├── alembic/                # Міграції бази даних
│   ├── app/
│   │   ├── api/v1/             # REST та SSE маршрути FastAPI
│   │   ├── core/               # Конфігурація, БД, URL-парсер Neon, безпека
│   │   ├── models/             # ORM-моделі SQLAlchemy
│   │   ├── providers/          # PaymentProvider (Stripe/Sandbox, Manual)
│   │   ├── schemas/            # Pydantic v2 схеми запитів і відповідей
│   │   ├── seeds/              # Скрипти початкового наповнення каталогу (28 ігор)
│   │   └── services/           # PricingEngine, OrderService, PaymentService, AuthService, FxRateManager
│   ├── scripts/                # Скрипти ініціалізації хмарної БД
│   └── tests/                  # Pytest unit та інтеграційні тести
├── frontend/
│   └── src/
│       ├── components/         # Layout, OrderChatFeed, GoogleSignInButton, ShowcaseComponents тощо
│       ├── lib/                # api.ts, AuthContext.tsx, PreferencesContext.tsx, format.ts, types.ts
│       └── pages/              # Сторінки маркетплейсу, P2P-продажу, фінансів, чатів та адмін-панелі
├── documentation/              # Проєктна документація, посібники, OpenAPI JSON
├── coursework/                 # Матеріали курсової роботи
├── docker-compose.yml
├── requirements.txt            # Залежності Python для Vercel
├── vercel.json                 # Конфігурація збірки, регіону fra1 та rewrites
├── start.bat
└── stop.bat
```

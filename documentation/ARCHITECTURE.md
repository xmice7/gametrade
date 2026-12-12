# Архітектура інформаційної системи (ARCHITECTURE)

Продукт: **GameTrade**  
Підхід: модульний моноліт із чітким розділенням шарів (API -> Services -> Repositories -> DB) та ізольованими провайдерами оплати й пошти.

---

## 1. Загальна архітектура системи

Система побудована за клієнт-серверною архітектурою. Весь бізнес-функціонал, розрахунок цін, перевірка прав доступу та взаємодія з платіжним провайдером зосереджені на backend.

```mermaid
flowchart LR
    User["Користувач (Браузер)<br/>Guest / Customer / Booster / Admin"] -->|"HTTPS / JSON"| FE["Frontend SPA<br/>React + TypeScript + Vite<br/>TanStack Query + Tailwind CSS"]
    FE -->|"REST API (/api/v1/*)<br/>JWT Bearer + Refresh Cookie"| API["Backend API<br/>FastAPI + Pydantic v2 + RBAC"]

    subgraph Backend ["Серверна частина (Python 3.12 / FastAPI)"]
        API --> Auth["Auth & Security Service<br/>Argon2id, JWT, Fernet, Rate Limit"]
        API --> Catalog["Catalog & Pricing Engine<br/>5 моделей, модифікатори, правила"]
        API --> Orders["Order & Workflow Service<br/>7 станів, історія, чат, відгуки"]
        API --> PaySvc["Payment Service<br/>PaymentProvider Interface"]
        API --> Admin["Admin, Reports & Audit Service"]
        PaySvc --> StripeProv["StripePaymentProvider<br/>(Test Mode)"]
        PaySvc --> ManualProv["ManualPaymentProvider"]
        Scheduler["Background Worker / Scheduler<br/>Автоскасування >30 хв"] --> Orders
    end

    Auth --> DB[("PostgreSQL 16<br/>20 таблиць + Alembic")]
    Catalog --> DB
    Orders --> DB
    PaySvc --> DB
    Admin --> DB

    StripeProv -->|"Checkout Session / Refund API"| Stripe["Stripe Sandbox API"]
    Stripe -->|"POST /api/v1/webhooks/stripe<br/>(Stripe-Signature)"| API
    Orders -->|"SMTP (тестові листи)"| Mailpit["Mailpit (Тестова пошта)"]
```

---

## 2. Обґрунтування вибору технологічного стеку

| Шар | Обрана технологія | Практичне обґрунтування для курсової роботи |
|---|---|---|
| **Backend мова** | Python 3.12 | Задано вимогами проєкту; дає швидку розробку, чисту типізацію (`type hints`) та зрілу екосистему для веб-API, криптографії і тестування. |
| **Web-фреймворк** | FastAPI | Автоматична генерація документації OpenAPI 3.1/Swagger з коду (вимога ТЗ), вбудована валідація через Pydantic v2, нативна асинхронність (`async/await`) і зручне впровадження залежностей (`Depends`) для перевірки ролей. |
| **ORM та міграції** | SQLAlchemy 2.0 (async) + Alembic | Захист від SQL-ін'єкцій через параметризовані запити, підтримка складних зв'язків і транзакцій (`SELECT FOR UPDATE`), контрольована історія змін схеми БД через міграції. |
| **База даних** | PostgreSQL 16 | Повноцінна реляційна СУБД зі строгими зовнішніми ключами, `CHECK`-обмеженнями, транзакційністю ACID, типом `JSONB` (для незмінного снапшоту замовлення) і швидкими B-Tree/GIN індексами для порогу `< 300 мс`. |
| **Безпека та паролі** | `argon2-cffi`, `PyJWT`, `cryptography` (Fernet), `slowapi` | Argon2id є рекомендованим сучасним алгоритмом хешування паролів (стійкий до GPU-перебору). Fernet дає просте і надійне автентифіковане симетричне шифрування ігрових облікових даних (AES-128-CBC + HMAC-SHA256). |
| **Платежі** | Stripe Python SDK (Test Mode) + `ManualPaymentProvider` | Stripe має зручний безкоштовний Test Mode, тестові картки (успіх, відхилення, 3DS) та стандартний криптографічний заголовок `Stripe-Signature` для перевірки вебхуків. |
| **Тестування** | Pytest + `pytest-asyncio` + HTTPX + `pytest-cov` | Дозволяє запускати швидкі unit-тести Pricing Engine і реальні HTTP-інтеграційні тести проти тестової бази PostgreSQL однією командою. |
| **Frontend** | React + TypeScript + Vite + Tailwind CSS + React Router + TanStack Query | Строга типізація моделей API у TypeScript, швидка збірка через Vite, зручне керування серверним станом і кешуванням запитів у TanStack Query без дублювання бізнес-логіки на клієнті. |
| **Інфраструктура** | Docker + Docker Compose + Mailpit | Запуск усього стеку (`db`, `backend`, `frontend`, `mailpit`) однією командою `docker compose up --build`, однакове середовище на будь-якому ПК. |

---

## 3. Модульна структура Backend

Замість монолітних файлів проєкт організовано за шарами відповідальності:

```text
backend/
├── alembic/                    # Міграції бази даних
├── app/
│   ├── main.py                 # Точка входу FastAPI, CORS, middleware, exception handlers
│   ├── core/
│   │   ├── config.py           # Pydantic BaseSettings (.env)
│   │   ├── database.py         # AsyncEngine, session factory, transactional helpers
│   │   ├── security.py         # Argon2id, JWT access/refresh, Fernet encrypt/decrypt
│   │   ├── logging.py          # JSON logging + маскування секретів + request_id
│   │   ├── rate_limit.py       # Rate limiter для auth-ендпоінтів
│   │   └── exceptions.py       # Уніфіковані доменні помилки (без stack trace у відповіді)
│   ├── models/                 # SQLAlchemy ORM моделі (20 таблиць)
│   ├── schemas/                # Pydantic v2 схеми запитів і відповідей
│   ├── repositories/           # Чистий доступ до БД (SQL-запити, блокування рядків)
│   ├── services/
│   │   ├── auth_service.py     # Реєстрація, верифікація, логін, ротація refresh, reset
│   │   ├── catalog_service.py  # Ігри, категорії, послуги, рейтинги
│   │   ├── pricing_engine.py   # Валідація конфігурації та розрахунок ціни (5 моделей)
│   │   ├── order_service.py    # Створення замовлення, state machine, історія, очищення даних
│   │   ├── payment_service.py  # Оркестрація платежів, ідемпотентність, повернення
│   │   ├── message_service.py  # Чат по замовленню та сповіщення
│   │   ├── review_service.py   # Перевірка права на відгук та створення
│   │   ├── admin_service.py    # Управління каталогом, користувачами, звіти, AuditLog
│   │   └── email_service.py    # Відправка тестових листів через SMTP (Mailpit)
│   ├── providers/
│   │   ├── base.py             # Абстрактний PaymentProvider
│   │   ├── stripe_provider.py  # Реалізація Stripe Test Mode
│   │   └── manual_provider.py  # Альтернативний метод з ручним підтвердженням адміном
│   ├── api/
│   │   ├── deps.py             # get_current_user, require_role(...), get_db
│   │   └── v1/                 # Роутери: auth, catalog, pricing, orders, payments, webhooks, messages, reviews, users, admin
│   ├── jobs/
│   │   └── expiry_job.py       # Періодична задача автоскасування неоплачених замовлень (>30 хв)
│   └── seeds/
│       ├── demo_seed.py        # Демо-дані: WoT (5 послуг), 4 ролі, приклади замовлень
│       └── perf_seed.py        # Генератор 1000 послуг і 10000 замовлень для тесту < 300 мс
├── tests/
│   ├── unit/                   # Pricing Engine, опції, state machine, permissions, округлення
│   └── integration/            # Auth, catalog, orders, ownership, 5 сценаріїв оплати, refunds, reviews
├── Dockerfile
├── pyproject.toml
└── pytest.ini
```

---

## 4. Проєктування Pricing Engine

Pricing Engine приймає `service_id` та словник `configuration` від клієнта і виконує розрахунок у 6 детермінованих кроків:

1. **Завантаження правил із БД:** отримуємо активну послугу, її опції (`service_options`), цінові правила (`service_pricing_rules`) та залежності (`service_option_rules`).
2. **Структурна перевірка та перевірка обмежень:**
   - чи існують усі передані коди опцій у цієї послуги;
   - чи входять числові значення у `[min_value, max_value]` і чи кратні `step_value`;
   - чи обрані всі обов'язкові опції;
   - чи немає конфліктів взаємовиключення (`excludes`);
   - чи виконані умови залежності (`requires`);
   - чи не активовані опції, заборонені при обраному фіксованому пакеті (`disabled_by_package`).
3. **Розрахунок базової ціни (`base_price_cents`)** відповідно до обраної моделі (`per_unit`, `range`, `item_selection`, `fixed_package`, `time_based`) або їх комбінації (наприклад, у `Onslaught` або `Personal Missions`).
4. **Перевірка порогів мінімального замовлення:** якщо окрема опція вимагає `min_base_amount_cents` або `min_quantity`, а умова не виконана, повертається помилка `422`.
5. **Застосування модифікаторів у фіксованому порядку:**
   - Крок А: множник якості (`quality_multiplier`, наприклад WN8 +25% до базової ціни).
   - Крок Б: кількісні та фіксовані аддони (`unit_addon`, `flat_add`).
   - Крок В: відсоткові надбавки (`percent_add`, застосовуються до бази або узгодженої бази модифікатора).
   - Крок Г: знижки (`discount_percent`, `discount_flat`) з гарантією, що підсумок не менше 0.
6. **Формування breakdown та ETA:** розрахунок очікуваного часу виконання (`estimated_hours` із урахуванням `Express` / `Super Express`), округлення до цілих центів (`Decimal` з `ROUND_HALF_UP` -> `int`) і повернення структурованого результату.

При створенні замовлення цей результат серіалізується в таблицю `order_configuration_snapshots`, що гарантує незмінність ціни навіть після редагування тарифів адміном.

---

## 5. Абстракція платіжного модуля (`PaymentProvider`)

`OrderService` та API не знають деталей конкретного платіжного шлюзу і працюють лише через контракт `PaymentProvider`:

```python
class PaymentProvider(ABC):
    provider_name: str

    @abstractmethod
    async def create_payment(
        self, order: Order, payment: Payment, success_url: str, cancel_url: str
    ) -> ProviderCheckoutResult: ...

    @abstractmethod
    async def handle_webhook(
        self, raw_body: bytes, headers: Mapping[str, str]
    ) -> WebhookEventResult: ...

    @abstractmethod
    async def refund_payment(
        self, payment: Payment, amount_cents: int, reason: str | None
    ) -> ProviderRefundResult: ...
```

### Послідовність безпечної обробки оплати
1. Клієнт натискає «Оплатити» -> `POST /api/v1/payments/checkout` (передається `order_id` та `provider`: `"stripe"` або `"manual"`).
2. Сервер перевіряє, що `order.customer_id == current_user.id` і `order.status == 'awaiting_payment'` (та замовлення не протухло).
3. У транзакції створюється новий запис `payments` зі статусом `pending` і сумою `order.total_price_cents`.
4. `StripePaymentProvider.create_payment()` створює Stripe Checkout Session у тестовому режимі (метадані: `order_id`, `payment_id`) і повертає `checkout_url`.
5. Клієнт оплачує на сторінці Stripe. Після цього Stripe переадресовує браузер на `/payment/result?order_id=...`, яка **лише читає актуальний статус із `GET /api/v1/orders/{id}`**.
6. Stripe надсилає асинхронний `POST /api/v1/webhooks/stripe`.
7. Сервер перевіряє криптографічний підпис `Stripe-Signature`.
8. Перевіряється наявність `provider_event_id` у таблиці `payment_events` (унікальний ключ). Якщо подія вже оброблена, повертається `200 OK` без повторних змін.
9. Звіряються `amount_cents` і `currency` із записом `payments`. При розбіжності записується `payment_events` + `audit_logs`, статус платежу стає `amount_mismatch`, замовлення залишається в `awaiting_payment`.
10. При повному збігу в межах однієї БД-транзакції (`SELECT ... FOR UPDATE`) оновлюються: `payment_events` (зафіксовано як оброблений), `payments.status = 'succeeded'`, `orders.status = 'paid'`, додається запис у `order_status_history` та створюється `notification`.

Для `ManualPaymentProvider` крок 4 видає клієнту реквізити тестового переказу (`pending_manual`), а перехід у `paid` виконує виключно адміністратор через `POST /api/v1/admin/payments/{id}/confirm` із записом в `audit_logs`.

---

## 6. Структура REST API (`/api/v1`)

| Група маршрутів | Ключові ендпоінти | Доступ |
|---|---|---|
| **Auth** | `POST /auth/register`, `POST /auth/verify-email`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/forgot-password`, `POST /auth/reset-password` | Public / Auth |
| **Catalog** | `GET /catalog/games`, `GET /catalog/categories`, `GET /catalog/services`, `GET /catalog/services/{slug}` | Public |
| **Pricing** | `POST /pricing/calculate` | Public |
| **Orders** | `POST /orders`, `GET /orders/my`, `GET /orders/{id}`, `POST /orders/{id}/cancel`, `PATCH /orders/{id}/status` (Booster) | Customer / Booster |
| **Payments & Webhooks** | `POST /payments/checkout`, `GET /payments/order/{order_id}`, `POST /webhooks/stripe` | Customer / Provider |
| **Messages & Notifications** | `GET /orders/{id}/messages`, `POST /orders/{id}/messages`, `GET /notifications`, `PATCH /notifications/{id}/read` | Owner / Assigned Booster / Admin |
| **Reviews** | `GET /catalog/services/{id}/reviews`, `POST /orders/{id}/review` | Public / Order Customer |
| **Profile & Privacy** | `GET /users/me`, `PATCH /users/me`, `GET /users/me/export`, `DELETE /users/me` | Authenticated |
| **Admin** | CRUD `/admin/games`, `/admin/categories`, `/admin/services`, `/admin/options`, `/admin/pricing-rules`, `/admin/option-rules`, `GET/PATCH /admin/users`, `GET /admin/orders`, `POST /admin/orders/{id}/assign`, `POST /admin/payments/{id}/confirm`, `POST /admin/payments/{id}/refund`, `GET /admin/reports/summary`, `GET /admin/audit-logs` | Administrator |

Уся специфікація автоматично генерується FastAPI на `/openapi.json` та `/docs` (Swagger UI).

---

## 7. Архітектура Frontend та дизайн-система

Frontend будується як SPA на React + TypeScript із такими принципами:
- **Візуальна концепція (Tactical Editorial Dark UI):** глибокий графітовий фон (`#0B0D11`), контрастні картки (`#131720`), тонкі межі (`#232936`), акцент теплий бурштиновий (`#D98A2B`, асоціація з танковою бронею та преміум-маркетплейсом без кислотних неонів і важких фонових градієнтів). Чітка типографіка (Inter / JetBrains Mono для цифр і номерів замовлень).
- **Повна відсутність дублювання цін:** кожна зміна слайдера, чекбокса або радіокнопки в конфігураторі викликає `POST /api/v1/pricing/calculate` (із легким debounce ~200 мс) через TanStack Query і рендерить офіційний breakdown із сервера.
- **Мапа 23 обов'язкових сторінок:**

| № | Сторінка | Маршрут | Роль доступу |
|---|---|---|---|
| 1 | Home | `/` | Усі |
| 2 | Catalog | `/catalog` | Усі |
| 3 | Service Details | `/services/:slug` | Усі |
| 4 | Service Configurator | `/services/:slug/configure` (або інтегровано на сторінці послуги з окремим роутом) | Усі |
| 5 | Checkout | `/checkout/:orderId` | Customer |
| 6 | Payment Result | `/payment/result` | Customer |
| 7 | Login | `/login` | Guest |
| 8 | Registration | `/register` | Guest |
| 9 | Forgot Password | `/forgot-password` (та `/reset-password`) | Guest |
| 10 | Customer Dashboard | `/dashboard` | Customer |
| 11 | My Orders | `/orders` | Customer |
| 12 | Order Details | `/orders/:id` | Customer / Booster / Admin |
| 13 | Messages | `/messages` (плюс вкладка всередині Order Details) | Customer / Booster / Admin |
| 14 | Profile | `/profile` | Authenticated |
| 15 | Booster Dashboard | `/booster` | Booster |
| 16 | Admin Dashboard | `/admin` | Administrator |
| 17 | Admin Users | `/admin/users` | Administrator |
| 18 | Admin Services | `/admin/services` (з підкеруванням іграми, категоріями, опціями, правилами цін) | Administrator |
| 19 | Admin Orders | `/admin/orders` | Administrator |
| 20 | Admin Payments | `/admin/payments` (включно з ручним підтвердженням та поверненнями) | Administrator |
| 21 | Admin Reports | `/admin/reports` (плюс журнал `Audit Logs`) | Administrator |
| 22 | Privacy Policy | `/privacy` | Усі |
| 23 | Terms and Conditions | `/terms` | Усі |

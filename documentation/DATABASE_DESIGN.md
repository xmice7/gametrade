# Проєктування бази даних (DATABASE_DESIGN)

СУБД: **PostgreSQL 16**  
Інструмент міграцій: **Alembic** (усі таблиці, індекси та обмеження створюються виключно через міграції).  
Схема нормалізована до 3НФ; єдиний навмисний елемент денормалізації: незмінний `JSONB`-снапшот у таблиці `order_configuration_snapshots`, який зберігає точну конфігурацію та деталізацію ціни на момент створення замовлення, щоб подальша зміна тарифів не ламала історичні замовлення.

---

## 1. Перелік таблиць (20 сутностей)

### 16 обов'язкових сутностей з ТЗ і завдання:
1. `roles`: довідник ролей (`guest`, `customer`, `booster`, `administrator`).
2. `users`: облікові записи користувачів.
3. `games`: підтримувані ігри (World of Tanks та можливість додавати інші ігри без зміни схеми).
4. `services`: каталог послуг.
5. `service_options`: параметри та опції конфігуратора для кожної послуги.
6. `service_pricing_rules`: правила розрахунку базової ціни та модифікаторів у БД.
7. `service_option_rules`: правила залежностей і взаємовиключень між опціями.
8. `orders`: замовлення та їх поточний статус.
9. `order_configuration_snapshots`: незмінний знімок конфігурації та ціни на момент оформлення.
10. `order_status_history`: аудит усіх переходів статусу замовлення.
11. `payments`: спроби оплати по замовленнях.
12. `payment_events`: вхідні webhook-події від провайдера (для ідемпотентності).
13. `refunds`: повні та часткові повернення коштів.
14. `messages`: повідомлення у гілці замовлення.
15. `reviews`: відгуки клієнтів про завершені замовлення.
16. `audit_logs`: журнал дій адміністраторів і критичних фінансових подій.

### 4 додаткові таблиці для коректної архітектури:
17. `categories`: категорії послуг у межах гри (вимагається модулем адміністратора в п. 6.8).
18. `refresh_tokens`: збереження хешів refresh-токенів для безпечної ротації та відкликання при logout.
19. `auth_action_tokens`: одноразові токени для підтвердження email та скидання пароля.
20. `notifications`: внутрішні сповіщення користувачів (оплачено, призначено, завершено, повернено).
21. `promo_codes`: промокоди зі знижками, мінімальною сумою замовлення, терміном дії та лімітами використань (Extra Credit).

---

## 2. ER-діаграма бази даних

```mermaid
erDiagram
    roles ||--o{ users : "has"
    users ||--o{ refresh_tokens : "owns"
    users ||--o{ auth_action_tokens : "owns"
    users ||--o{ notifications : "receives"
    users ||--o{ orders : "places (customer)"
    users ||--o{ orders : "fulfills (booster)"
    users ||--o{ order_status_history : "changes"
    users ||--o{ messages : "sends"
    users ||--o{ reviews : "writes"
    users ||--o{ audit_logs : "acts"

    games ||--o{ categories : "contains"
    games ||--o{ services : "offers"
    categories ||--o{ services : "groups"

    services ||--o{ service_options : "configures"
    services ||--o{ service_pricing_rules : "prices"
    services ||--o{ orders : "ordered_as"
    services ||--o{ reviews : "rated_by"
    promo_codes ||--o{ orders : "discounts"

    service_options ||--o{ service_option_rules : "source_option"
    service_options ||--o{ service_option_rules : "target_option"
    service_options ||--o{ service_pricing_rules : "modifies"

    orders ||--|| order_configuration_snapshots : "freezes"
    orders ||--o{ order_status_history : "tracks"
    orders ||--o{ payments : "paid_via"
    orders ||--o{ messages : "discusses"
    orders ||--o| reviews : "reviewed_in"

    payments ||--o{ payment_events : "triggers"
    payments ||--o{ refunds : "refunded_by"
```

---

## 3. Детальна структура таблиць

### 3.1. `roles`
| Поле | Тип PostgreSQL | Обмеження | Опис |
|---|---|---|---|
| `id` | `SERIAL` | `PRIMARY KEY` | Ідентифікатор ролі |
| `code` | `VARCHAR(32)` | `UNIQUE NOT NULL` | `guest`, `customer`, `booster`, `administrator` |
| `name` | `VARCHAR(64)` | `NOT NULL` | Читабельна назва ролі |
| `description` | `TEXT` | `NULL` | Короткий опис прав |

### 3.2. `users`
| Поле | Тип PostgreSQL | Обмеження | Опис |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | Унікальний ID користувача |
| `role_id` | `INTEGER` | `FK -> roles.id NOT NULL` | Поточна роль |
| `email` | `VARCHAR(255)` | `UNIQUE NOT NULL` | Email для входу (у нижньому регістрі) |
| `username` | `VARCHAR(64)` | `UNIQUE NOT NULL` | Публічний нікнейм у системі |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | Хеш Argon2id |
| `is_email_verified` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Статус підтвердження пошти |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Блокування/активність |
| `deleted_at` | `TIMESTAMPTZ` | `NULL` | Час анонімізації/видалення ПД |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Дата реєстрації |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Дата оновлення |

### 3.3. `refresh_tokens` та `auth_action_tokens`
- `refresh_tokens`: `id (UUID PK)`, `user_id (UUID FK -> users.id ON DELETE CASCADE)`, `token_hash (VARCHAR(64) UNIQUE NOT NULL)`, `expires_at (TIMESTAMPTZ NOT NULL)`, `revoked_at (TIMESTAMPTZ NULL)`, `replaced_by_id (UUID NULL)`, `created_at (TIMESTAMPTZ NOT NULL)`.
- `auth_action_tokens`: `id (UUID PK)`, `user_id (UUID FK -> users.id ON DELETE CASCADE)`, `action_type (VARCHAR(32) NOT NULL)` (`email_verify` | `password_reset`), `token_hash (VARCHAR(64) UNIQUE NOT NULL)`, `expires_at (TIMESTAMPTZ NOT NULL)`, `used_at (TIMESTAMPTZ NULL)`, `created_at (TIMESTAMPTZ NOT NULL)`.

### 3.4. `games` та `categories`
- `games`: `id (UUID PK)`, `slug (VARCHAR(64) UNIQUE NOT NULL)`, `name (VARCHAR(120) NOT NULL)`, `description (TEXT NULL)`, `is_active (BOOLEAN NOT NULL DEFAULT TRUE)`, `created_at (TIMESTAMPTZ NOT NULL)`.
- `categories`: `id (UUID PK)`, `game_id (UUID FK -> games.id ON DELETE CASCADE NOT NULL)`, `slug (VARCHAR(64) NOT NULL)`, `name (VARCHAR(120) NOT NULL)`, `sort_order (INTEGER NOT NULL DEFAULT 0)`, `UNIQUE (game_id, slug)`.

### 3.5. `services`
| Поле | Тип PostgreSQL | Обмеження | Опис |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | ID послуги |
| `game_id` | `UUID` | `FK -> games.id NOT NULL` | Гра |
| `category_id` | `UUID` | `FK -> categories.id NULL` | Категорія |
| `slug` | `VARCHAR(96)` | `UNIQUE NOT NULL` | URL-слаг |
| `title` | `VARCHAR(160)` | `NOT NULL` | Назва послуги |
| `short_description` | `VARCHAR(300)` | `NOT NULL` | Короткий опис для картки |
| `description` | `TEXT` | `NOT NULL` | Повний опис |
| `pricing_model` | `VARCHAR(32)` | `NOT NULL CHECK (...)` | `per_unit`, `range`, `item_selection`, `fixed_package`, `time_based`, `hybrid` |
| `currency` | `CHAR(3)` | `NOT NULL DEFAULT 'USD'` | Код валюти |
| `base_eta_hours` | `INTEGER` | `NOT NULL DEFAULT 24 CHECK (base_eta_hours > 0)` | Базовий час виконання в годинах |
| `requires_credentials` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Чи потрібні дані тестового акаунта |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Доступність у каталозі |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Дата створення |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Дата оновлення |

### 3.6. `service_options`
| Поле | Тип PostgreSQL | Обмеження | Опис |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | ID опції |
| `service_id` | `UUID` | `FK -> services.id ON DELETE CASCADE NOT NULL` | Послуга |
| `code` | `VARCHAR(64)` | `NOT NULL` | Машинний код опції (напр. `credits_amount`, `express`) |
| `label` | `VARCHAR(160)` | `NOT NULL` | Відображувана назва |
| `option_type` | `VARCHAR(32)` | `NOT NULL CHECK (...)` | `number_range`, `range_pair`, `choice`, `checkbox`, `multi_select` |
| `group_name` | `VARCHAR(64)` | `NULL` | Група в UI (напр. `speed`, `quality`, `extras`) |
| `is_required` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Чи обов'язкова |
| `min_value` | `INTEGER` | `NULL` | Мінімальне значення |
| `max_value` | `INTEGER` | `NULL` | Максимальне значення |
| `step_value` | `INTEGER` | `NULL CHECK (step_value IS NULL OR step_value > 0)` | Крок зміни |
| `choices_json` | `JSONB` | `NULL` | Варіанти для `choice` / `multi_select` (коди, мітки, ціни/коефіцієнти) |
| `disabled_by_package` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Вимикається при виборі пакета |
| `min_base_amount_cents` | `INTEGER` | `NULL CHECK (min_base_amount_cents >= 0)` | Мінімальна базова сума для доступності |
| `min_quantity` | `INTEGER` | `NULL` | Мінімальний обсяг для доступності |
| `sort_order` | `INTEGER` | `NOT NULL DEFAULT 0` | Порядок у конфігураторі |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Активність |
| `UNIQUE (service_id, code)` | | | Унікальний код в межах послуги |

### 3.7. `service_pricing_rules`
| Поле | Тип PostgreSQL | Обмеження | Опис |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | ID правила |
| `service_id` | `UUID` | `FK -> services.id ON DELETE CASCADE NOT NULL` | Послуга |
| `option_id` | `UUID` | `FK -> service_options.id ON DELETE CASCADE NULL` | Прив'язка до опції (`NULL` для базового правила послуги) |
| `rule_type` | `VARCHAR(32)` | `NOT NULL CHECK (...)` | `per_unit`, `tiered_unit`, `range_step`, `item_price`, `fixed_package`, `time_rate`, `percent_add`, `flat_add`, `discount_percent`, `discount_flat`, `quality_multiplier`, `unit_addon` |
| `option_value_code` | `VARCHAR(64)` | `NULL` | Значення опції (напр. `wn8_2500` або `legend_pkg`) |
| `range_from` | `INTEGER` | `NULL` | Початок діапазону (для `range_step` / `tiered_unit`) |
| `range_to` | `INTEGER` | `NULL` | Кінець діапазону |
| `unit_size` | `INTEGER` | `NOT NULL DEFAULT 1 CHECK (unit_size > 0)` | Розмір блоку (напр. `50000` XP або `500` очок) |
| `amount_cents` | `INTEGER` | `NULL` | Ціна / надбавка в центах |
| `percent_value` | `NUMERIC(8,4)` | `NULL` | Відсоток або коефіцієнт (напр. `20.0000` для +20%) |
| `eta_multiplier` | `NUMERIC(6,4)` | `NULL` | Вплив на час виконання (напр. `0.70` для Express) |
| `priority` | `INTEGER` | `NOT NULL DEFAULT 100` | Порядок застосування |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Активність |

### 3.8. `service_option_rules`
| Поле | Тип PostgreSQL | Обмеження | Опис |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | ID правила зв'язку |
| `service_id` | `UUID` | `FK -> services.id ON DELETE CASCADE NOT NULL` | Послуга |
| `source_option_id` | `UUID` | `FK -> service_options.id ON DELETE CASCADE NOT NULL` | Опція-джерело |
| `target_option_id` | `UUID` | `FK -> service_options.id ON DELETE CASCADE NOT NULL` | Цільова опція |
| `relation_type` | `VARCHAR(32)` | `NOT NULL CHECK (...)` | `excludes`, `requires`, `disables_when_value` |
| `condition_json` | `JSONB` | `NULL` | Додаткова умова (напр. значення пакета) |
| `CHECK (source_option_id <> target_option_id)` | | | Заборона самопосилання |

### 3.9. `orders`
| Поле | Тип PostgreSQL | Обмеження | Опис |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | ID замовлення |
| `order_number` | `VARCHAR(32)` | `UNIQUE NOT NULL` | Читабельний номер (`GT-2026-000001`) |
| `customer_id` | `UUID` | `FK -> users.id NOT NULL` | Клієнт |
| `booster_id` | `UUID` | `FK -> users.id NULL` | Призначений виконавець |
| `service_id` | `UUID` | `FK -> services.id NOT NULL` | Замовлена послуга |
| `promo_code_id` | `UUID` | `FK -> promo_codes.id NULL` | Застосований промокод (якщо є) |
| `status` | `VARCHAR(32)` | `NOT NULL CHECK (...)` | `awaiting_payment`, `paid`, `assigned`, `in_progress`, `completed`, `cancelled`, `refunded` |
| `total_price_cents` | `INTEGER` | `NOT NULL CHECK (total_price_cents >= 0)` | Зафіксована ціна в центах |
| `booster_commission_percent` | `SMALLINT` | `NOT NULL DEFAULT 70 CHECK (booster_commission_percent BETWEEN 0 AND 100)` | Частка бустера у % |
| `booster_earnings_cents` | `INTEGER` | `NOT NULL DEFAULT 0 CHECK (booster_earnings_cents >= 0)` | Розрахований заробіток бустера |
| `currency` | `CHAR(3)` | `NOT NULL DEFAULT 'USD'` | Валюта |
| `progress_percent` | `SMALLINT` | `NOT NULL DEFAULT 0 CHECK (progress_percent BETWEEN 0 AND 100)` | Прогрес виконання бустером |
| `credentials_encrypted` | `TEXT` | `NULL` | Зашифровані Fernet ігрові дані (стираються після закриття) |
| `customer_comment` | `TEXT` | `NULL` | Побажання клієнта |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` | Дедлайн оплати (`created_at + 30 min`) |
| `paid_at` | `TIMESTAMPTZ` | `NULL` | Час оплати |
| `completed_at` | `TIMESTAMPTZ` | `NULL` | Час завершення |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Дата створення |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Дата оновлення |

### 3.10. `order_configuration_snapshots`
- `id (UUID PK)`, `order_id (UUID UNIQUE FK -> orders.id ON DELETE CASCADE NOT NULL)`, `service_title (VARCHAR(160) NOT NULL)`, `pricing_model (VARCHAR(32) NOT NULL)`, `selected_options_json (JSONB NOT NULL)`, `price_breakdown_json (JSONB NOT NULL)`, `base_price_cents (INTEGER NOT NULL)`, `modifiers_total_cents (INTEGER NOT NULL)`, `discount_cents (INTEGER NOT NULL)`, `total_price_cents (INTEGER NOT NULL)`, `estimated_hours (INTEGER NOT NULL)`, `created_at (TIMESTAMPTZ NOT NULL)`.

### 3.11. `order_status_history`
- `id (UUID PK)`, `order_id (UUID FK -> orders.id ON DELETE CASCADE NOT NULL)`, `from_status (VARCHAR(32) NULL)`, `to_status (VARCHAR(32) NOT NULL)`, `changed_by_user_id (UUID FK -> users.id NULL)` (`NULL` для системного автоскасування), `comment (TEXT NULL)`, `created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`.

### 3.12. `payments`, `payment_events`, `refunds`
- `payments`: `id (UUID PK)`, `order_id (UUID FK -> orders.id NOT NULL)`, `provider (VARCHAR(32) NOT NULL)` (`stripe` | `manual`), `provider_session_id (VARCHAR(255) NULL)`, `provider_payment_intent_id (VARCHAR(255) NULL)`, `checkout_url (TEXT NULL)`, `amount_cents (INTEGER NOT NULL CHECK (amount_cents > 0))`, `currency (CHAR(3) NOT NULL)`, `status (VARCHAR(32) NOT NULL)` (`pending`, `pending_manual`, `succeeded`, `failed`, `expired`, `cancelled`, `amount_mismatch`, `partially_refunded`, `refunded`), `failure_reason (TEXT NULL)`, `created_at (TIMESTAMPTZ NOT NULL)`, `updated_at (TIMESTAMPTZ NOT NULL)`.
- `payment_events`: `id (UUID PK)`, `payment_id (UUID FK -> payments.id NULL)`, `provider (VARCHAR(32) NOT NULL)`, `provider_event_id (VARCHAR(255) NOT NULL)`, `event_type (VARCHAR(128) NOT NULL)`, `payload_json (JSONB NOT NULL)`, `processing_status (VARCHAR(32) NOT NULL)` (`processed`, `ignored_duplicate`, `amount_mismatch`, `failed`), `processed_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`, `UNIQUE (provider, provider_event_id)`.
- `refunds`: `id (UUID PK)`, `payment_id (UUID FK -> payments.id NOT NULL)`, `order_id (UUID FK -> orders.id NOT NULL)`, `initiated_by_user_id (UUID FK -> users.id NOT NULL)`, `provider_refund_id (VARCHAR(255) NULL)`, `amount_cents (INTEGER NOT NULL CHECK (amount_cents > 0))`, `currency (CHAR(3) NOT NULL)`, `reason (TEXT NOT NULL)`, `status (VARCHAR(32) NOT NULL)` (`pending`, `succeeded`, `failed`), `created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`.

### 3.13. `messages`, `reviews`, `notifications`, `audit_logs`
- `messages`: `id (UUID PK)`, `order_id (UUID FK -> orders.id ON DELETE CASCADE NOT NULL)`, `sender_id (UUID FK -> users.id NOT NULL)`, `body (TEXT NOT NULL)`, `is_system (BOOLEAN NOT NULL DEFAULT FALSE)`, `created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`.
- `reviews`: `id (UUID PK)`, `order_id (UUID UNIQUE FK -> orders.id NOT NULL)`, `service_id (UUID FK -> services.id NOT NULL)`, `customer_id (UUID FK -> users.id NOT NULL)`, `rating (SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5))`, `comment (TEXT NOT NULL)`, `created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`.
- `notifications`: `id (UUID PK)`, `user_id (UUID FK -> users.id ON DELETE CASCADE NOT NULL)`, `order_id (UUID FK -> orders.id ON DELETE CASCADE NULL)`, `event_type (VARCHAR(64) NOT NULL)`, `title (VARCHAR(160) NOT NULL)`, `body (TEXT NOT NULL)`, `is_read (BOOLEAN NOT NULL DEFAULT FALSE)`, `created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`.
- `audit_logs`: `id (UUID PK)`, `actor_user_id (UUID FK -> users.id NULL)`, `action (VARCHAR(64) NOT NULL)`, `entity_type (VARCHAR(64) NOT NULL)`, `entity_id (VARCHAR(64) NOT NULL)`, `old_values_json (JSONB NULL)`, `new_values_json (JSONB NULL)`, `ip_address (VARCHAR(64) NULL)`, `request_id (VARCHAR(64) NULL)`, `created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`.

### 3.14. `promo_codes`
- `id (UUID PK)`, `code (VARCHAR(32) UNIQUE NOT NULL)`, `discount_percent (NUMERIC(5,2) NULL)`, `discount_flat_cents (INTEGER NULL)`, `min_order_cents (INTEGER NOT NULL DEFAULT 0)`, `max_uses (INTEGER NULL)`, `used_count (INTEGER NOT NULL DEFAULT 0)`, `expires_at (TIMESTAMPTZ NULL)`, `is_active (BOOLEAN NOT NULL DEFAULT TRUE)`, `created_at (TIMESTAMPTZ NOT NULL DEFAULT NOW())`.

---

## 4. Індекси та оптимізація під поріг < 300 мс

Для забезпечення швидкої роботи каталогу й розрахунку ціни при **1000 послуг та 10000 замовлень** створюються такі індекси:
- `ix_services_game_active_category` на `services (game_id, is_active, category_id)` для швидкої фільтрації каталогу;
- `ix_service_options_service_sort` на `service_options (service_id, is_active, sort_order)` для миттєвого завантаження опцій у Pricing Engine;
- `ix_service_pricing_rules_service_active` на `service_pricing_rules (service_id, is_active, priority)`;
- `ix_reviews_service_id` на `reviews (service_id)` для швидкого підрахунку `AVG(rating)` і `COUNT(*)` по каталогу (пагінація каталогу з підзапитом або `GROUP BY service_id`);
- `ix_orders_customer_created` на `orders (customer_id, created_at DESC)`;
- `ix_orders_booster_status` на `orders (booster_id, status)`;
- `ix_orders_status_expires_at` (частковий індекс `WHERE status = 'awaiting_payment'`) для миттєвої роботи фонової задачі автоскасування;
- `ix_payments_provider_session` на `payments (provider, provider_session_id)`;
- `ix_messages_order_created` на `messages (order_id, created_at ASC)`;
- `ix_audit_logs_created_entity` на `audit_logs (created_at DESC, entity_type)`.

---

## 5. Транзакційні межі

Критичні операції виконуються в одній транзакції БД (`async with db.begin()`):
1. **Створення замовлення:** валідація -> розрахунок ціни -> вставка `orders` + `order_configuration_snapshots` + початковий запис `order_status_history`.
2. **Обробка успішного вебхука:** блокування рядка платежу та замовлення через `SELECT ... FOR UPDATE` -> вставка `payment_events` (якщо дублікат по `UNIQUE`, транзакція чисто завершується без змін) -> оновлення `payments` -> переведення `orders` у `paid` -> запис `order_status_history` -> створення `notifications`.
3. **Повернення коштів:** перевірка суми попередніх повернень (сума повернень ≤ `payment.amount_cents`) -> запит до провайдера -> вставка `refunds` -> оновлення `payments` -> переведення `orders` у `refunded` -> запис `order_status_history` -> запис `audit_logs` -> створення `notifications`.

---

## 6. Сценарії заповнення даними (Seeds)

1. `demo_seed.py`: створює 4 ролі, тестових користувачів усіх 4 ролей (лише вигадані тестові дані), гру **World of Tanks**, категорії, 5 детальних послуг WoT із усіма опціями, ціновими правилами та залежностями, а також кілька демонстраційних замовлень у різних статусах.
2. `perf_seed.py`: генерує 1000 послуг і 10000 замовлень для автоматичного навантажувального тесту, що перевіряє виконання `GET /api/v1/catalog/services` та `POST /api/v1/pricing/calculate` швидше за 300 мс.

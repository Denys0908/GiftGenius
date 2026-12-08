# GiftGenius - Інтелектуальний веб-сервіс підбору подарунків

Клієнт-серверний веб-застосунок для персоналізованого підбору 3–5 ідей подарунків на основі віку одержувача, соціального статусу, приводу, інтересів та бюджету в гривнях. Серверна частина інтегрується з **Google Gemini API** (JSON Schema), відфільтровує ідеї, що перевищують бюджет, зберігає дані користувачів у хмарній **PostgreSQL (Neon.tech)** та формує прямі пошукові посилання на українські маркетплейси (**Rozetka**, **Prom.ua**, **Hotline**).

Проєкт виконується в межах дисципліни **«Життєвий цикл розробки програмного забезпечення»** (ФІОТ КПІ ім. Ігоря Сікорського, група ІК-44).

- **Репозиторій GitHub:** https://github.com/Denys0908/GiftGenius
- **Живий веб-сервіс (Frontend, Vercel):** https://gift-genius-wheat.vercel.app
- **Сервер API (Backend, Render.com):** https://giftgenius-api-6tsm.onrender.com
- **Інтерактивна документація Swagger:** https://giftgenius-api-6tsm.onrender.com/docs

![Tests](https://github.com/Denys0908/GiftGenius/actions/workflows/tests.yml/badge.svg)

---

## Стек технологій та управління залежностями (CON-1, CON-2)

Залежності зафіксовані у `src/backend/requirements.txt` (перевірено `pip check` — конфлікти відсутні) та `src/frontend/package.json` (збірка `npm run build` проходить без помилок):

- **Frontend (SPA):** Node.js `22.23` LTS, React `18.3.1`, Vite `5.4.21`, Tailwind CSS `3.4.19`, JavaScript (ES2022)
- **Backend (Модульний моноліт):** Python `3.12.10`, FastAPI `0.115.14`, Uvicorn `0.34.3`, Pydantic `2.9.2`
- **Штучний інтелект:** Google Gemini API (`google-genai` `1.75.0`, модель `gemini-3.1-flash-lite`, клієнтський таймаут `8.0 с` на спробу)
- **База даних та ORM:** SQLAlchemy `2.0.58` (локально) / `2.0.59` (Render), `psycopg2-binary` `2.9.13`, хмарна **PostgreSQL (Neon.tech, Free Tier, AWS eu-central-1)** + локальний фолбек SQLite
- **Безпека:** Passlib `1.7.4` + bcrypt `4.0.1`, PyJWT `2.8.0` (HS256, TTL 60 хв), CORS, Rate Limiting (`10/minute`, IP клієнта з `True-Client-IP` / `CF-Connecting-IP`, захист від підміни `X-Forwarded-For` - ЛР-6), захист від IDOR (`404`), ізоляція секретів у `.env`
- **Тестування (ЛР-6):** Pytest `8.4` + pytest-cov (бекенд, 132 тести, покриття 100%), Vitest 2 + Testing Library (фронтенд, 57 тестів), Playwright (9 системних UI-сценаріїв), Postman/Newman (19 API-запитів), GitHub Actions CI

---

## Структура проєкту

```text
GiftGenius/
├── docs/                           # Архітектурна, інтеграційна та QA-документація
│   ├── architecture.md             # Опис архітектури, SOLID та уточнень відносно ЛР-2
│   ├── postman_collection.json     # Postman/Newman: 19 запитів з автоматичними перевірками (ЛР-6)
│   ├── test-cases.md               # Тест-кейси граничних значень QA (GG-9)
│   └── test-report.md              # Звіт про тестування та валідацію (ЛР-6)
├── src/
│   ├── backend/                    # Серверна частина (FastAPI)
│   │   ├── app/
│   │   │   ├── models/             # ORM-моделі SQLAlchemy (SQLAlchemyBase, User, SavedGift)
│   │   │   ├── schemas/            # DTO-схеми Pydantic v2 (GiftCriteria, GiftCard, Auth, Token)
│   │   │   ├── services/           # Бізнес-логіка та SOLID-інтерфейси (AI, Links, Auth, Wishlist)
│   │   │   ├── routers/            # REST-контролери (gift_router, auth_router, wishlist_router)
│   │   │   ├── config.py           # Зчитування конфігурації із .env
│   │   │   ├── database.py         # Підключення до PostgreSQL (pool_pre_ping) / SQLite
│   │   │   └── main.py             # Точка входу FastAPI, CORS та створення таблиць БД
│   │   └── requirements.txt        # Зафіксовані версії залежностей Python (CON-2)
│   └── frontend/                   # Клієнтська частина (React SPA)
│       ├── e2e/                    # Playwright: системні сценарії користувача (ЛР-6)
│       ├── src/
│       │   ├── __tests__/          # Vitest: юніт- і компонентні тести UI (ЛР-6)
│       │   ├── utils/              # cardHelpers.js (чисті функції карток)
│       │   ├── components/         # GiftForm, GiftCardList, SkeletonLoader, AuthWishlistPanel
│       │   ├── services/           # apiAdapter.js (HTTP), historyManager.js (localStorage)
│       │   ├── App.jsx             # Головний екран і навігація
│       │   ├── index.css           # Директиви Tailwind CSS
│       │   └── main.jsx            # Точка входу React
│       ├── index.html
│       ├── package.json            # Зафіксовані залежності Node.js / React (CON-1)
│       ├── postcss.config.js
│       ├── tailwind.config.js
│       └── vite.config.js
├── tests/                          # Піраміда тестування бекенду (ЛР-6)
│   ├── conftest.py                 # Спільні фікстури, stub-ШІ, автоматичні маркери рівнів
│   ├── unit/                       # 81 юніт-тест: схеми, сервіси, Rate Limiter, GeminiAIClient
│   ├── component/                  # 32 компонентні тести REST API (Router -> Service -> ORM)
│   ├── system/                     # 8 системних тестів розгорнутої системи (GG_API_URL)
│   └── test_giftgenius.py          # 19 регресійних тестів ЛР-4/ЛР-5
├── .github/workflows/tests.yml     # CI: pytest + Vitest + Playwright на кожен push / PR
├── .coveragerc                     # Налаштування покриття коду (branch coverage)
├── .env.example                    # Шаблон змінних оточення (без секретів)
├── .gitignore                      # Виключення .env, venv, node_modules, БД і кешу
├── pytest.ini                      # Налаштування тестів Pytest
└── README.md                       # Документація інтегрованої системи
```

---

## Інструкція встановлення та локального запуску

### Передумови

- **Python 3.12** (`py -3.12 --version`)
- **Node.js 20–22 LTS** (`node --version`)
- Безкоштовний API-ключ Google AI Studio (`GEMINI_API_KEY`) для живої генерації рекомендацій (модульні тести `pytest` працюють автономно без ключа).

### 1. Клонування репозиторію та налаштування `.env`

```powershell
git clone https://github.com/Denys0908/GiftGenius.git
cd GiftGenius
Copy-Item .env.example .env
```

Відкрийте створений локальний файл `.env` (ігнорується Git), вкажіть свій ключ у рядку `GEMINI_API_KEY=...` та згенеруйте унікальний `JWT_SECRET` командою `python -c "import secrets; print(secrets.token_hex(32))"`. За замовчуванням для локального запуску увімкнено SQLite (`DATABASE_URL=sqlite:///./giftgenius_local.db`).

### 2. Запуск Backend (Термінал 1)

```powershell
py -3.12 -m venv src\backend\venv
.\src\backend\venv\Scripts\Activate.ps1
pip install -r src\backend\requirements.txt
uvicorn app.main:app --app-dir src\backend --reload
```

- Сервер API: `http://127.0.0.1:8000`
- Інтерактивна документація Swagger: `http://127.0.0.1:8000/docs`

### 3. Запуск Frontend (Термінал 2)

```powershell
cd src\frontend
npm install
npm run dev
```

- Клієнтський інтерфейс: `http://localhost:5173`

---

## Виконання вимог специфікації (ЛР-5, ЛР-6)

Заміри продакшну виконано в ЛР-5 (Chrome DevTools, вимкнений кеш); автоматизована валідація — у ЛР-6 ([`docs/test-report.md`](docs/test-report.md)).

| Код | Вимога | Підтвердження | Статус |
| :--- | :--- | :--- | :--- |
| FR-1 | Анкета параметрів підбору | Vitest `GiftForm`, Playwright E2E-01 | Виконано |
| FR-2 | Валідація (вік 1–120, бюджет > 0, 1–5 тегів ≤ 200 символів) | 36 юніт-тестів схем, 10 компонентних тестів `422`, E2E-02 | Виконано |
| FR-3 | 3–5 ідей від Gemini (JSON Schema) | Юніт-тести `GeminiAIClient`; продакшн: 4 ідеї за 2.57 с | Виконано |
| FR-4 | Картки в межах бюджету | Юніт-тести оркестратора, контракт картки | Виконано |
| FR-5 | Посилання на Rozetka, Prom.ua, Hotline | URL-кодування кирилиці та спецсимволів, E2E-01 | Виконано |
| FR-6 | Реєстрація та JWT | `AuthService`, коди `201/200/401/409`, E2E-04 | Виконано |
| FR-7 | Список «Збережене» | CRUD, IDOR `404`, ізоляція користувачів, E2E-04 | Виконано |
| FR-8 | Історія 5 запитів і копіювання | Vitest: кільцевий буфер, буфер обміну | Виконано |
| NFR-1 | UI ≤ 1.5 с, БД ≤ 1.0 с, ШІ ≤ 8.0 с | Продакшн: UI 433 мс, `GET /wishlist` 210 мс, ШІ 2.57 с; Lighthouse Performance 100 | Виконано |
| NFR-2 | Неблокуюче очікування | Скелетон `aria-busy`, E2E-01 | Виконано |
| NFR-3 | Обробка збоїв | `503` при збої ШІ, банер UI, E2E-03 | Виконано |
| NFR-4 | Безпека | bcrypt, JWT, CORS, HTTPS, IDOR, Rate Limiting `429` (з ЛР-6 — без підміни `X-Forwarded-For`) | Виконано |
| NFR-5 | Адаптивність 360–2560 px, доступність | E2E-05 (360/768/1920 px), Lighthouse Accessibility 100 | Виконано |

---

## Тестування та валідація (ЛР-6)

Повний звіт: [`docs/test-report.md`](docs/test-report.md). Тести не звертаються до Gemini API: ШІ підміняється stub-ами, БД — тимчасовою SQLite. Виняток — тести, які явно вмикаються змінними `GG_LIVE_AI=1` / `E2E_LIVE_AI=1` (по 1 запиту квоти).

| Рівень | Інструмент | Де | Кількість | Команда |
| :--- | :--- | :--- | :--- | :--- |
| Юніт (бекенд) | pytest | `tests/unit` | 81 | `pytest -m unit` |
| Компонентний (бекенд) | pytest + TestClient | `tests/component` | 32 | `pytest -m component` |
| Регресія ЛР-4/ЛР-5 | pytest | `tests/test_giftgenius.py` | 19 | `pytest -m regression` |
| Юніт + компонентний (UI) | Vitest + Testing Library | `src/frontend/src/__tests__` | 57 | `npm test` |
| API (контракт) | Postman / Newman | `docs/postman_collection.json` | 19 запитів | див. нижче |
| Системний (API продакшну) | pytest + httpx | `tests/system` | 8 | `pytest -m system -s` |
| Системний (UI) | Playwright | `src/frontend/e2e` | 9 | `npm run test:e2e` |

**Покриття коду:** бекенд — 100% рядків і гілок (`pytest --cov`), фронтенд — 97.7% рядків / 94.4% гілок (`npm run test:coverage`).

```powershell
# Бекенд: усі локальні тести + покриття (HTML-звіт у docs/coverage/index.html)
pytest -v --cov --cov-report=term-missing --cov-report=html

# Фронтенд: юніт- і компонентні тести + покриття
cd src\frontend; npm test; npm run test:coverage

# Системні UI-тести локально (бекенд має працювати на :8000, ALLOWED_ORIGINS має містити http://localhost:4173)
npx playwright install chromium
npm run test:e2e

# Системні тести продакшну (Render + Neon + Vercel)
$env:GG_API_URL = "https://giftgenius-api-6tsm.onrender.com"
$env:GG_FRONTEND_ORIGIN = "https://gift-genius-wheat.vercel.app"
pytest -m system -v -s
$env:E2E_BASE_URL = "https://gift-genius-wheat.vercel.app"; npm run test:e2e

# API-тести Newman (без витрат квоти Gemini; не запускайте частіше ніж раз на хвилину через Rate Limiting)
npx newman run docs/postman_collection.json --env-var base_url=https://giftgenius-api-6tsm.onrender.com `
  --env-var frontend_origin=https://gift-genius-wheat.vercel.app `
  --folder "01 Smoke та валідація" --folder "02 Автентифікація" --folder "03 Wishlist та безпека"
```

### Дефекти, знайдені та виправлені під час ЛР-6

| ID | Дефект | Вимога | Виправлення |
| :--- | :--- | :--- | :--- |
| D-1 | Rate Limiting обходився підміною `X-Forwarded-For` (Render лише дописує IP до заголовка) | NFR-4 | IP береться з `True-Client-IP` / `CF-Connecting-IP`, лімітер очищає неактивних клієнтів |
| D-2 | Сервер приймав `occasion` / `recipient_relation` з одних пробілів | FR-2 | `str_strip_whitespace=True` у `GiftCriteriaSchema` |
| D-3 | bcrypt мовчки обрізав пароль до 72 байтів | NFR-4 | Валідатор довжини пароля в байтах (422) |
| D-4 | Прострочений JWT посеред сесії не завершував сесію в UI | FR-6, NFR-3 | `ApiError.status` + автоматичний вихід на 401 |
| D-5 | Помилка 422 при реєстрації показувала підказку про вік і бюджет | NFR-3 | Окреме повідомлення для форм автентифікації |
| D-6 | Горизонтальний скрол 13 px на екрані 360 px | NFR-5 | `min-w-0` / `shrink-0` у рядку тегів інтересів |
| D-7 | Підписи полів форм не прив'язані до полів; немає `meta description` і `robots.txt` (Lighthouse: доступність 89, SEO 82) | NFR-5 | `htmlFor` / `id` для всіх полів, мета-опис, `public/robots.txt` (Lighthouse: 100 / 100 / 100 / 100) |


---

## Команда проєкту та розподіл ролей

| Учасник команди                       | Роль у проєкті                                        | Зона відповідальності та внесок (ЛР-4 / Jira)                                                                                                                                                                                                                                                                                                                                                                               |
| :------------------------------------ | :---------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Сардаковський Денис Олександрович** | Backend-розробник / AI Engineer / Database Architect  | Базова структура репозиторію, серверний моноліт FastAPI, конфігурація `.env`, ORM-моделі `User` і `SavedGift`, DTO-схеми Pydantic v2, `GeminiAIClient`, `MarketplaceLinkGenerator`, `GiftRecommendationService`, `AuthService`, `WishlistService`, REST-роутери з Rate Limiting, модульні й API-тести `pytest` та Code Review фронтенду (`GG-2, GG-4, GG-5, GG-6, GG-10, GG-11, GG-12`).                                    |
| **Пономаренко Анжеліка Олегівна**     | Frontend-розробниця / UI/UX-дизайнерка / QA-інженерка | Ініціалізація React 18 + Vite 5 + Tailwind CSS 3.4, адаптивна верстка (`360–2560 px`), анкета `GiftForm` із клієнтською валідацією, `SkeletonLoader`, картки `GiftCardList` із тематичними обкладинками, кабінет `AuthWishlistPanel`, `RestApiHttpAdapter`, `LocalStorageHistoryManager`, тест-кейси граничних значень (`docs/test-cases.md`) та Code Review бекенду (`GG-1, GG-3, GG-7, GG-8, GG-9, GG-13, GG-14, GG-15`). |

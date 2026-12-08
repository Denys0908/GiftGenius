# GiftGenius - Інтелектуальний веб-сервіс підбору подарунків

Клієнт-серверний веб-застосунок для персоналізованого підбору 3–5 ідей подарунків на основі віку одержувача, соціального статусу, приводу, інтересів та бюджету в гривнях. Серверна частина інтегрується з **Google Gemini API** (JSON Schema), відфільтровує ідеї, що перевищують бюджет, зберігає дані користувачів у хмарній **PostgreSQL (Neon.tech)** та формує прямі пошукові посилання на українські маркетплейси (**Rozetka**, **Prom.ua**, **Hotline**).

Проєкт виконується в межах дисципліни **«Життєвий цикл розробки програмного забезпечення»** (ФІОТ КПІ ім. Ігоря Сікорського, група ІК-44).

- **Репозиторій GitHub:** https://github.com/Denys0908/GiftGenius
- **Живий веб-сервіс (Frontend, Vercel):** https://gift-genius-wheat.vercel.app
- **Сервер API (Backend, Render.com):** https://giftgenius-api-6tsm.onrender.com
- **Інтерактивна документація Swagger:** https://giftgenius-api-6tsm.onrender.com/docs

---

## Стек технологій та управління залежностями (CON-1, CON-2)

Залежності зафіксовані у `src/backend/requirements.txt` (перевірено `pip check` — конфлікти відсутні) та `src/frontend/package.json` (збірка `npm run build` проходить без помилок):

- **Frontend (SPA):** Node.js `22.23` LTS, React `18.3.1`, Vite `5.4.21`, Tailwind CSS `3.4.19`, JavaScript (ES2022)
- **Backend (Модульний моноліт):** Python `3.12.10`, FastAPI `0.115.14`, Uvicorn `0.34.3`, Pydantic `2.9.2`
- **Штучний інтелект:** Google Gemini API (`google-genai` `1.75.0`, модель `gemini-3.1-flash-lite`, клієнтський таймаут `8.0 с` на спробу)
- **База даних та ORM:** SQLAlchemy `2.0.58` (локально) / `2.0.59` (Render), `psycopg2-binary` `2.9.13`, хмарна **PostgreSQL (Neon.tech, Free Tier, AWS eu-central-1)** + локальний фолбек SQLite
- **Безпека:** Passlib `1.7.4` + bcrypt `4.0.1`, PyJWT `2.8.0` (HS256, TTL 60 хв), CORS, Rate Limiting (`10/minute` із підтримкою `X-Forwarded-For`), захист від IDOR (`404`), ізоляція секретів у `.env`
- **Тестування та API-інтеграція:** Pytest `8.4.2`, FastAPI `TestClient` (`httpx` `0.29.0`) - **19 модульних та інтеграційних тестів**, колекція Postman (`docs/postman_collection.json`)

---

## Структура проєкту

```text
GiftGenius/
├── docs/                           # Архітектурна, інтеграційна та QA-документація
│   ├── architecture.md             # Опис архітектури, SOLID та уточнень відносно ЛР-2
│   ├── postman_collection.json     # Колекція запитів Postman для інтеграційної перевірки API (ЛР-5)
│   └── test-cases.md               # Тест-кейси граничних значень QA (GG-9)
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
│       ├── src/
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
├── tests/                          # Модульні та інтеграційні тести (19 тестів)
│   └── test_giftgenius.py          # Валідація, фільтр бюджету, безпека, IDOR, E2E, каскад ORM, CORS, NFR-1
├── .env.example                    # Шаблон змінних оточення (без секретів)
├── .gitignore                      # Виключення .env, venv, node_modules, БД і кешу
├── pytest.ini                      # Налаштування тестів Pytest
└── README.md                       # Документація інтегрованої системи
```

"""
Спільні фікстури та тестові дублери для трирівневої піраміди тестування (ЛР-6).

Структура тестів:
    tests/unit/       - юніт-тести окремих класів і функцій (без HTTP та без реальної БД)
    tests/component/  - компонентні тести взаємодії модулів через REST API (TestClient + тимчасова SQLite)
    tests/system/     - системні тести розгорнутої системи (Render + Neon + Vercel), запускаються лише з GG_API_URL
    tests/test_giftgenius.py - регресійний набір ЛР-4/ЛР-5

Маркери unit / component / system / regression призначаються автоматично за розташуванням файлу,
тому можна запускати окремі рівні: pytest -m unit, pytest -m component, pytest -m system.
"""
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.database import get_db
from app.main import app
from app.models import SQLAlchemyBase
from app.routers.auth_router import auth_rate_limiter
from app.routers.gift_router import get_recommendation_service, rate_limiter
from app.schemas import GiftCriteriaSchema
from app.services import (
    BaseAIClient,
    GeminiAPIError,
    GiftRecommendationService,
    MarketplaceLinkGenerator,
)


# === Автоматичне маркування тестів за рівнем піраміди ===

def pytest_collection_modifyitems(config, items):
    for item in items:
        parts = Path(str(item.fspath)).parts
        if "unit" in parts:
            item.add_marker(pytest.mark.unit)
        elif "component" in parts:
            item.add_marker(pytest.mark.component)
        elif "system" in parts:
            item.add_marker(pytest.mark.system)
        else:
            item.add_marker(pytest.mark.regression)


# === Тестові дублери AI-клієнта (LSP/DIP: підставляються замість GeminiAIClient) ===

class StubAIClient(BaseAIClient):
    """Повертає заздалегідь заданий список ідей і запам'ятовує останній промпт."""

    def __init__(self, ideas: list[dict] | None = None):
        self.ideas = ideas if ideas is not None else default_ideas()
        self.last_prompt: str | None = None
        self.calls = 0

    def build_system_prompt(self, criteria: GiftCriteriaSchema) -> str:
        return f"prompt:{criteria.recipient_relation}:{criteria.budget_uah}"

    def generate_raw_ideas(self, prompt: str) -> list[dict]:
        self.calls += 1
        self.last_prompt = prompt
        return self.ideas


class RaisingAIClient(BaseAIClient):
    """Імітує збій зовнішнього сервісу (GeminiAPIError або TimeoutError)."""

    def __init__(self, exc: Exception | None = None):
        self.exc = exc or GeminiAPIError("simulated outage")

    def build_system_prompt(self, criteria: GiftCriteriaSchema) -> str:
        return "prompt"

    def generate_raw_ideas(self, prompt: str) -> list[dict]:
        raise self.exc


def default_ideas() -> list[dict]:
    """3 ідеї в межах бюджету 1500 грн та 1 ідея поза бюджетом."""
    return [
        {"title": "Набір маркерів для скетчингу", "category": "Творчість",
         "estimated_price_uah": 1200.0, "reasoning": "Для хобі малювання."},
        {"title": "Скетчбук А5", "category": "Творчість",
         "estimated_price_uah": 450.0, "reasoning": "Зручно брати із собою."},
        {"title": "Настільна гра для компанії", "category": "Ігри",
         "estimated_price_uah": 950.0, "reasoning": "Для вечорів із друзями."},
        {"title": "Графічний монітор", "category": "Електроніка",
         "estimated_price_uah": 9500.0, "reasoning": "Поза бюджетом."},
    ]


# === Фабрики тестових даних ===

@pytest.fixture()
def criteria_payload() -> dict:
    """Валідне тіло запиту POST /api/v1/recommendations."""
    return {
        "recipient_age": 21,
        "recipient_relation": "Подрузі",
        "occasion": "День народження",
        "interests": ["малювання", "ігри"],
        "budget_uah": 1500,
    }


@pytest.fixture()
def criteria(criteria_payload) -> GiftCriteriaSchema:
    return GiftCriteriaSchema(**{**criteria_payload, "budget_uah": Decimal("1500")})


@pytest.fixture()
def gift_card() -> dict:
    """Валідна картка подарунка для POST /api/v1/wishlist."""
    return {
        "title": "Термокружка Contigo",
        "category": "Подорожі",
        "estimated_price_uah": 1100.0,
        "reasoning": "Тримає температуру напою в дорозі.",
        "links": {
            "rozetka": "https://rozetka.com.ua/ua/search/?text=Contigo",
            "prom_ua": "https://prom.ua/ua/search?search_term=Contigo",
            "hotline": "https://hotline.ua/ua/sr/?q=Contigo",
        },
    }


# === Ізольоване середовище FastAPI + тимчасова SQLite ===

@pytest.fixture()
def db_sessionmaker(tmp_path):
    engine = create_engine(
        f"sqlite:///{tmp_path / 'lab6_test.db'}",
        connect_args={"check_same_thread": False},
    )
    SQLAlchemyBase.metadata.create_all(bind=engine)
    yield sessionmaker(autocommit=False, autoflush=False, bind=engine)
    engine.dispose()


@pytest.fixture()
def api(db_sessionmaker):
    """TestClient з тимчасовою БД, чистими лімітерами та stub-ШІ (без звернень до Gemini)."""

    def override_get_db():
        db = db_sessionmaker()
        try:
            yield db
        finally:
            db.close()

    stub = StubAIClient()
    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_recommendation_service] = lambda: GiftRecommendationService(
        ai_client=stub, link_generator=MarketplaceLinkGenerator()
    )
    rate_limiter._requests.clear()
    auth_rate_limiter._requests.clear()

    with TestClient(app) as client:
        client.stub_ai = stub
        yield client

    app.dependency_overrides.clear()
    rate_limiter._requests.clear()
    auth_rate_limiter._requests.clear()


@pytest.fixture()
def register(api):
    """Реєструє користувача та повертає заголовок Authorization."""

    def _register(email: str = "user@kpi.ua", password: str = "StrongPass123") -> dict:
        res = api.post("/api/v1/auth/register", json={"email": email, "password": password})
        assert res.status_code == 201, res.text
        return {"Authorization": f"Bearer {res.json()['access_token']}"}

    return _register

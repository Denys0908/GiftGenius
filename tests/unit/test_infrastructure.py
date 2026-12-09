"""Юніт-тести інфраструктурних модулів: Rate Limiter, визначення IP клієнта, GeminiAIClient (ЛР-6)."""
import importlib
import json
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from starlette.requests import Request

from app.routers.gift_router import SimpleRateLimiter, get_client_ip
from app.services import GeminiAIClient, GeminiAPIError
from app.services import gemini_client as gemini_module

# Модуль імпортується через importlib, бо app.routers.gift_router у пакеті перекрито об'єктом APIRouter
gift_router_module = importlib.import_module("app.routers.gift_router")


# ======================= SimpleRateLimiter (NFR-4) =======================

class FakeClock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


@pytest.fixture()
def clock(monkeypatch):
    fake = FakeClock()
    monkeypatch.setattr(gift_router_module.time, "monotonic", fake)
    return fake


def test_limiter_allows_exactly_max_requests_then_blocks(clock):
    limiter = SimpleRateLimiter(max_requests=3, window_seconds=60)
    for _ in range(3):
        limiter.check("1.1.1.1")
    with pytest.raises(HTTPException) as err:
        limiter.check("1.1.1.1")
    assert err.value.status_code == 429


def test_limiter_window_slides_after_60_seconds(clock):
    limiter = SimpleRateLimiter(max_requests=2, window_seconds=60)
    limiter.check("ip")
    limiter.check("ip")
    clock.now += 60.01
    limiter.check("ip")  # старі мітки вийшли за межі вікна


def test_limiter_counts_each_client_separately(clock):
    limiter = SimpleRateLimiter(max_requests=1, window_seconds=60)
    limiter.check("a")
    limiter.check("b")
    with pytest.raises(HTTPException):
        limiter.check("a")


def test_limiter_purges_stale_clients_to_bound_memory(clock):
    limiter = SimpleRateLimiter(max_requests=10, window_seconds=60, max_tracked_clients=100)
    for i in range(100):
        limiter.check(f"10.0.0.{i}")
    clock.now += 61
    limiter.check("new-client")
    assert len(limiter._requests) == 1


# ======================= get_client_ip (дефект D-1) =======================

def make_request(headers: dict[str, str], client_host: str = "10.0.0.5") -> Request:
    scope = {
        "type": "http",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        "client": (client_host, 12345),
    }
    return Request(scope)


def test_client_ip_ignores_spoofable_x_forwarded_for():
    req = make_request({"X-Forwarded-For": "6.6.6.6, 203.0.113.7"})
    assert get_client_ip(req) == "10.0.0.5"


def test_client_ip_prefers_cloudflare_header_set_by_render_edge():
    req = make_request({"CF-Connecting-IP": "203.0.113.7", "X-Forwarded-For": "6.6.6.6"})
    assert get_client_ip(req) == "203.0.113.7"


def test_client_ip_uses_true_client_ip_when_cf_header_missing():
    assert get_client_ip(make_request({"True-Client-IP": "198.51.100.9"})) == "198.51.100.9"


def test_client_ip_falls_back_to_unknown_without_socket_info():
    req = Request({"type": "http", "headers": [], "client": None})
    assert get_client_ip(req) == "unknown"


# ======================= GeminiAIClient (FR-3, NFR-1, NFR-3) — без реальних запитів =======================

class FakeGenaiClient:
    """Підміняє google.genai.Client: запам'ятовує параметри та повертає заданий JSON."""
    last_init: dict = {}
    last_call: dict = {}
    response_text: str = "[]"
    raise_exc: Exception | None = None

    def __init__(self, **kwargs):
        FakeGenaiClient.last_init = kwargs
        self.models = SimpleNamespace(generate_content=self._generate)

    def _generate(self, **kwargs):
        FakeGenaiClient.last_call = kwargs
        if FakeGenaiClient.raise_exc:
            raise FakeGenaiClient.raise_exc
        return SimpleNamespace(text=FakeGenaiClient.response_text)


@pytest.fixture()
def fake_genai(monkeypatch):
    FakeGenaiClient.raise_exc = None
    monkeypatch.setattr(gemini_module.genai, "Client", FakeGenaiClient)
    return FakeGenaiClient


def ideas(n):
    return json.dumps([{"title": f"T{i}", "category": "C", "estimated_price_uah": 100,
                        "reasoning": "R"} for i in range(n)])


def test_prompt_contains_all_criteria(criteria):
    prompt = GeminiAIClient(api_key="k").build_system_prompt(criteria)
    for fragment in ("21 років", "Подрузі", "День народження", "малювання, ігри", "1500 грн"):
        assert fragment in prompt


@pytest.mark.parametrize("key", ["", "your_gemini_api_key_here"])
def test_missing_api_key_raises_before_network_call(key, fake_genai):
    fake_genai.last_init = {}
    with pytest.raises(GeminiAPIError, match="GEMINI_API_KEY"):
        GeminiAIClient(api_key=key).generate_raw_ideas("p")
    assert fake_genai.last_init == {}


@pytest.mark.parametrize("n", [3, 5])
def test_valid_number_of_ideas_is_returned(n, fake_genai):
    fake_genai.response_text = ideas(n)
    assert len(GeminiAIClient(api_key="k").generate_raw_ideas("p")) == n


@pytest.mark.parametrize("text", [ideas(2), ideas(6), '{"title": "not a list"}'])
def test_wrong_shape_of_llm_answer_raises(text, fake_genai):
    fake_genai.response_text = text
    with pytest.raises(GeminiAPIError, match="кількість"):
        GeminiAIClient(api_key="k").generate_raw_ideas("p")


@pytest.mark.parametrize("text", ["not json", None])
def test_broken_or_empty_llm_answer_raises(text, fake_genai):
    fake_genai.response_text = text
    with pytest.raises(GeminiAPIError):
        GeminiAIClient(api_key="k").generate_raw_ideas("p")


def test_sdk_exception_is_wrapped(fake_genai):
    fake_genai.raise_exc = ConnectionError("network down")
    with pytest.raises(GeminiAPIError, match="network down"):
        GeminiAIClient(api_key="k").generate_raw_ideas("p")


def test_timeout_and_json_schema_are_passed_to_sdk(fake_genai):
    fake_genai.response_text = ideas(3)
    GeminiAIClient(api_key="k", model_name="gemini-test", timeout_sec=8.0).generate_raw_ideas("p")
    assert fake_genai.last_init["http_options"].client_args == {"timeout": 8.0}
    assert fake_genai.last_call["model"] == "gemini-test"
    assert fake_genai.last_call["config"].response_mime_type == "application/json"


# ======================= database.py (CON-2, Neon.tech) =======================

from app.database import get_db, normalize_database_url  # noqa: E402


@pytest.mark.parametrize("url,expected", [
    ("postgres://u:p@ep-x.neon.tech/db?sslmode=require", "postgresql://u:p@ep-x.neon.tech/db?sslmode=require"),
    ("postgresql://u:p@host/db", "postgresql://u:p@host/db"),
    ("sqlite:///./giftgenius_local.db", "sqlite:///./giftgenius_local.db"),
])
def test_database_url_is_normalized_for_sqlalchemy_2(url, expected):
    assert normalize_database_url(url) == expected


def test_get_db_yields_session_and_closes_it():
    gen = get_db()
    session = next(gen)
    assert session.is_active
    with pytest.raises(StopIteration):
        next(gen)

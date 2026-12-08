"""
Системні тести розгорнутої системи GiftGenius (ЛР-6): Render (FastAPI) + Neon (PostgreSQL) + Vercel (React).

Запуск (PowerShell):
    $env:GG_API_URL = "https://<ваш-бекенд>.onrender.com"
    $env:GG_FRONTEND_ORIGIN = "https://gift-genius-wheat.vercel.app"
    pytest -m system -v -s

Тест із живим викликом Gemini (витрачає 1 запит квоти) вмикається окремо:
    $env:GG_LIVE_AI = "1"

Без змінної GG_API_URL усі тести цього файлу пропускаються (skipped), тому звичайний `pytest` їх не запускає.
Тести створюють тимчасових користувачів lab6-autotest-*@example.com і видаляють їхні записи Wishlist.
"""
import os
import statistics
import time
import uuid

import pytest

httpx = pytest.importorskip("httpx")

API = os.getenv("GG_API_URL", "").rstrip("/")
FRONT = os.getenv("GG_FRONTEND_ORIGIN", "https://gift-genius-wheat.vercel.app").rstrip("/")
LIVE_AI = os.getenv("GG_LIVE_AI") == "1"

pytestmark = pytest.mark.skipif(not API, reason="GG_API_URL не задано: системні тести пропущено")

METRICS: dict[str, float] = {}


@pytest.fixture(scope="module")
def http():
    with httpx.Client(base_url=API, timeout=60.0) as client:
        # Прогрів: безкоштовний інстанс Render «засинає» після простою (cold start не входить у NFR-1)
        started = time.perf_counter()
        client.get("/")
        METRICS["cold_start_s"] = time.perf_counter() - started
        yield client
    print("\n\n=== Виміряні показники системного тестування (секунди) ===")
    for name, value in METRICS.items():
        print(f"{name:<38}{value:8.3f}")


def timed(name: str, fn):
    started = time.perf_counter()
    result = fn()
    METRICS[name] = time.perf_counter() - started
    return result


def new_user(http) -> tuple[str, dict]:
    email = f"lab6-autotest-{uuid.uuid4().hex[:10]}@example.com"
    res = http.post("/api/v1/auth/register", json={"email": email, "password": "Lab6AutoTest!2026"})
    assert res.status_code == 201, res.text
    return email, {"Authorization": f"Bearer {res.json()['access_token']}"}


CARD = {
    "title": "Системний тест ЛР-6",
    "category": "Тест",
    "estimated_price_uah": 100.0,
    "reasoning": "Запис створено автотестом і буде видалено.",
    "links": {
        "rozetka": "https://rozetka.com.ua/ua/search/?text=test",
        "prom_ua": "https://prom.ua/ua/search?search_term=test",
        "hotline": "https://hotline.ua/ua/sr/?q=test",
    },
}


# ST-01
def test_health_check_over_https(http):
    res = timed("health_warm_s", lambda: http.get("/"))
    assert res.status_code == 200 and res.json()["status"] == "ok"
    if API.startswith(("http://127.0.0.1", "http://localhost")):
        pytest.skip("локальний прогін набору: TLS перевіряється лише на продакшні")
    assert API.startswith("https://"), "Продакшн-API має працювати через HTTPS (NFR-4)"


# ST-02
def test_cors_allows_vercel_frontend_and_rejects_foreign_origin(http):
    ok = http.options("/api/v1/recommendations",
                      headers={"Origin": FRONT, "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == FRONT
    bad = http.options("/api/v1/recommendations",
                       headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


# ST-03
def test_server_side_validation_422(http):
    res = http.post("/api/v1/recommendations", json={
        "recipient_age": 0, "recipient_relation": "Другу", "occasion": "   ",
        "interests": [], "budget_uah": -1,
    })
    assert res.status_code == 422


# ST-04 (UC-4, UC-2): повний сценарій користувача на реальній БД Neon
def test_user_journey_register_login_save_list_delete(http):
    email, headers = new_user(http)
    login = timed("login_bcrypt_s", lambda: http.post(
        "/api/v1/auth/login", json={"email": email.upper(), "password": "Lab6AutoTest!2026"}))
    assert login.status_code == 200

    saved = timed("wishlist_post_s", lambda: http.post("/api/v1/wishlist", json=CARD, headers=headers))
    assert saved.status_code == 201
    gift_id = saved.json()["id"]

    durations = []
    for _ in range(5):
        started = time.perf_counter()
        listing = http.get("/api/v1/wishlist", headers=headers)
        durations.append(time.perf_counter() - started)
        assert listing.status_code == 200
    METRICS["wishlist_get_median_s"] = statistics.median(durations)
    assert [g["id"] for g in listing.json()] == [gift_id]

    deleted = timed("wishlist_delete_s", lambda: http.delete(f"/api/v1/wishlist/{gift_id}", headers=headers))
    assert deleted.status_code == 204
    assert METRICS["wishlist_get_median_s"] <= 1.0, "NFR-1: запити до БД <= 1.0 с"


# ST-05: ізоляція даних користувачів і IDOR у продакшн-БД
def test_idor_protection_on_production(http):
    _, alice = new_user(http)
    _, bob = new_user(http)
    gift_id = http.post("/api/v1/wishlist", json=CARD, headers=alice).json()["id"]
    try:
        assert http.get("/api/v1/wishlist", headers=bob).json() == []
        assert http.delete(f"/api/v1/wishlist/{gift_id}", headers=bob).status_code == 404
    finally:
        http.delete(f"/api/v1/wishlist/{gift_id}", headers=alice)


# ST-06
def test_protected_routes_reject_missing_and_forged_tokens(http):
    assert http.get("/api/v1/wishlist").status_code in (401, 403)
    assert http.get("/api/v1/wishlist", headers={"Authorization": "Bearer a.b.c"}).status_code == 401


# ST-07 (FR-3, FR-4, FR-5, NFR-1): один живий запит до Gemini — лише за GG_LIVE_AI=1
@pytest.mark.skipif(not LIVE_AI, reason="GG_LIVE_AI != 1: живий виклик Gemini пропущено (економія квоти)")
def test_live_ai_recommendations(http):
    payload = {"recipient_age": 21, "recipient_relation": "Подрузі", "occasion": "День народження",
               "interests": ["кава", "подорожі", "фотографія"], "budget_uah": 2500}
    res = timed("recommendations_ai_s", lambda: http.post("/api/v1/recommendations", json=payload))
    assert res.status_code == 200, res.text
    cards = res.json()
    assert 1 <= len(cards) <= 5
    assert all(float(c["estimated_price_uah"]) <= 2500 for c in cards)
    assert all(c["links"]["rozetka"].startswith("https://rozetka.com.ua/") for c in cards)
    assert METRICS["recommendations_ai_s"] <= 8.0, "NFR-1: генерація <= 8.0 с"


# ST-08 (D-1): виконується останнім, бо вичерпує ліміт входу для вашої IP на 60 с
def test_zz_rate_limit_not_bypassable_with_spoofed_forwarded_for(http):
    codes = []
    for i in range(12):
        res = http.post("/api/v1/auth/login",
                        json={"email": "nobody@example.com", "password": "WrongPass123"},
                        headers={"X-Forwarded-For": f"6.6.6.{i}"})
        codes.append(res.status_code)
    assert 429 in codes, f"Rate Limiting обійдено підміною X-Forwarded-For: {codes}"

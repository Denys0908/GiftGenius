"""
Компонентні тести (ЛР-6): взаємодія Router -> Service -> ORM/БД через REST API.
Кожен тест працює з власною тимчасовою SQLite-БД і stub-ШІ (жодних запитів до Gemini).
"""
import time
from uuid import uuid4

import pytest

from app.routers.gift_router import get_recommendation_service
from app.main import app
from app.services import GiftRecommendationService, MarketplaceLinkGenerator
from tests.conftest import RaisingAIClient

REC = "/api/v1/recommendations"
REG = "/api/v1/auth/register"
LOGIN = "/api/v1/auth/login"
WL = "/api/v1/wishlist"


# ======================= Recommendations API (FR-1...FR-5, NFR-3) =======================

class TestRecommendationsApi:

    def test_returns_200_and_contract_of_cards(self, api, criteria_payload):
        res = api.post(REC, json=criteria_payload)
        assert res.status_code == 200
        assert res.headers["content-type"].startswith("application/json")
        cards = res.json()
        assert 1 <= len(cards) <= 5
        for card in cards:
            assert set(card) == {"title", "category", "estimated_price_uah", "reasoning", "links"}
            assert set(card["links"]) == {"rozetka", "prom_ua", "hotline"}
            assert float(card["estimated_price_uah"]) <= criteria_payload["budget_uah"]

    def test_endpoint_is_public_no_jwt_required(self, api, criteria_payload):
        assert api.post(REC, json=criteria_payload, headers={}).status_code == 200

    @pytest.mark.parametrize("field,value", [
        ("recipient_age", 0), ("recipient_age", 121), ("recipient_age", "двадцять"),
        ("budget_uah", 0), ("budget_uah", -1), ("interests", []),
        ("interests", ["a", "b", "c", "d", "e", "f"]), ("occasion", "   "),
        ("recipient_relation", ""),
    ])
    def test_invalid_criteria_return_422_and_do_not_call_ai(self, api, criteria_payload, field, value):
        res = api.post(REC, json={**criteria_payload, field: value})
        assert res.status_code == 422
        assert api.stub_ai.calls == 0

    def test_missing_body_returns_422(self, api):
        assert api.post(REC).status_code == 422

    def test_ai_outage_returns_503_with_human_message(self, api, criteria_payload):
        app.dependency_overrides[get_recommendation_service] = lambda: GiftRecommendationService(
            ai_client=RaisingAIClient(TimeoutError()), link_generator=MarketplaceLinkGenerator()
        )
        res = api.post(REC, json=criteria_payload)
        assert res.status_code == 503
        assert "спробуйте пізніше" in res.json()["detail"].lower()

    def test_rate_limit_429_after_10_requests_per_minute(self, api, criteria_payload):
        codes = [api.post(REC, json=criteria_payload).status_code for _ in range(11)]
        assert codes[:10] == [200] * 10 and codes[10] == 429

    def test_rate_limit_cannot_be_bypassed_by_spoofing_x_forwarded_for(self, api, criteria_payload):
        """Дефект D-1: до виправлення кожен запит із новим X-Forwarded-For отримував власний ліміт."""
        codes = [
            api.post(REC, json=criteria_payload, headers={"X-Forwarded-For": f"6.6.6.{i}"}).status_code
            for i in range(11)
        ]
        assert codes[10] == 429


# ======================= Auth API (FR-6, UC-4, NFR-4) =======================

class TestAuthApi:

    def test_register_returns_bearer_token(self, api):
        body = api.post(REG, json={"email": "new@kpi.ua", "password": "StrongPass123"}).json()
        assert body["token_type"] == "bearer" and body["expires_in"] == 3600
        assert body["access_token"].count(".") == 2

    def test_email_is_case_insensitive(self, api):
        api.post(REG, json={"email": "Mixed.Case@KPI.ua", "password": "StrongPass123"})
        assert api.post(LOGIN, json={"email": "mixed.case@kpi.ua", "password": "StrongPass123"}).status_code == 200
        dup = api.post(REG, json={"email": "MIXED.CASE@kpi.ua", "password": "OtherPass123"})
        assert dup.status_code == 409

    def test_password_is_stored_only_as_bcrypt_hash(self, api, db_sessionmaker):
        from app.models import User
        api.post(REG, json={"email": "hash@kpi.ua", "password": "StrongPass123"})
        with db_sessionmaker() as db:
            user = db.query(User).filter_by(email="hash@kpi.ua").one()
            assert user.password_hash.startswith("$2b$")
            assert "StrongPass123" not in user.password_hash

    def test_login_errors_do_not_reveal_whether_email_exists(self, api):
        api.post(REG, json={"email": "exists@kpi.ua", "password": "StrongPass123"})
        wrong_pass = api.post(LOGIN, json={"email": "exists@kpi.ua", "password": "WrongPass123"})
        no_user = api.post(LOGIN, json={"email": "ghost@kpi.ua", "password": "WrongPass123"})
        assert wrong_pass.status_code == no_user.status_code == 401
        assert wrong_pass.json() == no_user.json()

    def test_registration_shares_brute_force_limit(self, api):
        codes = [api.post(REG, json={"email": f"u{i}@kpi.ua", "password": "StrongPass123"}).status_code
                 for i in range(11)]
        assert codes[10] == 429

    def test_password_over_72_bytes_is_rejected_with_422(self, api):
        """Дефект D-3: раніше 73+ байти мовчки обрізалися bcrypt, і «хвіст» пароля не перевірявся."""
        res = api.post(REG, json={"email": "long@kpi.ua", "password": "x" * 80})
        assert res.status_code == 422


# ======================= Wishlist API (FR-7, UC-2, NFR-4) =======================

class TestWishlistApi:

    def test_full_crud_cycle(self, api, register, gift_card):
        h = register()
        created = api.post(WL, json=gift_card, headers=h)
        assert created.status_code == 201
        item = created.json()
        assert item["rozetka_url"] == gift_card["links"]["rozetka"]
        assert api.get(WL, headers=h).json()[0]["id"] == item["id"]
        assert api.delete(f"{WL}/{item['id']}", headers=h).status_code == 204
        assert api.get(WL, headers=h).json() == []

    def test_list_is_sorted_newest_first(self, api, register, gift_card):
        h = register()
        for title in ("Перший", "Другий", "Третій"):
            api.post(WL, json={**gift_card, "title": title}, headers=h)
            time.sleep(0.01)
        assert [g["title"] for g in api.get(WL, headers=h).json()] == ["Третій", "Другий", "Перший"]

    def test_users_see_only_their_own_items(self, api, register, gift_card):
        alice, bob = register("alice@kpi.ua"), register("bob@kpi.ua")
        api.post(WL, json=gift_card, headers=alice)
        assert api.get(WL, headers=bob).json() == []

    def test_idor_delete_of_foreign_item_returns_404_and_keeps_item(self, api, register, gift_card):
        alice, bob = register("alice@kpi.ua"), register("bob@kpi.ua")
        gift_id = api.post(WL, json=gift_card, headers=alice).json()["id"]
        assert api.delete(f"{WL}/{gift_id}", headers=bob).status_code == 404
        assert len(api.get(WL, headers=alice).json()) == 1

    def test_delete_unknown_or_malformed_id(self, api, register):
        h = register()
        assert api.delete(f"{WL}/{uuid4()}", headers=h).status_code == 404
        assert api.delete(f"{WL}/not-a-uuid", headers=h).status_code == 422

    @pytest.mark.parametrize("method", ["get", "post"])
    def test_requires_bearer_token(self, api, gift_card, method):
        res = api.get(WL) if method == "get" else api.post(WL, json=gift_card)
        assert res.status_code in (401, 403)

    def test_token_of_deleted_user_is_rejected(self, api, register, db_sessionmaker):
        from app.models import User
        h = register("temp@kpi.ua")
        with db_sessionmaker() as db:
            db.query(User).filter_by(email="temp@kpi.ua").delete()
            db.commit()
        assert api.get(WL, headers=h).status_code == 401

    def test_invalid_card_returns_422(self, api, register, gift_card):
        h = register()
        bad = {**gift_card, "links": {**gift_card["links"], "hotline": "ftp://evil"}}
        assert api.post(WL, json=bad, headers=h).status_code == 422


# ======================= Інтеграція Frontend <-> Backend (CORS, NFR-4) =======================

class TestCorsPolicy:

    def test_allowed_origin_receives_cors_headers(self, api):
        res = api.options(REC, headers={"Origin": "http://localhost:5173",
                                        "Access-Control-Request-Method": "POST"})
        assert res.headers.get("access-control-allow-origin") == "http://localhost:5173"

    def test_foreign_origin_is_not_allowed(self, api):
        res = api.options(REC, headers={"Origin": "https://evil.example",
                                        "Access-Control-Request-Method": "POST"})
        assert res.status_code == 400
        assert "access-control-allow-origin" not in res.headers

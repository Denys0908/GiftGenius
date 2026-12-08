"""Юніт-тести бізнес-логіки: генератор посилань, оркестратор підбору, AuthService (ЛР-6)."""
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import jwt
import pytest
from fastapi import HTTPException

from app.services import (
    AuthService,
    GeminiAPIError,
    GiftRecommendationService,
    MarketplaceLinkGenerator,
    ServiceUnavailableException,
)
from tests.conftest import RaisingAIClient, StubAIClient, default_ideas

SECRET = "unit_test_secret_key_for_giftgenius_32_bytes"


# ======================= MarketplaceLinkGenerator (FR-5) =======================

class TestMarketplaceLinkGenerator:
    gen = MarketplaceLinkGenerator()

    def test_cyrillic_title_round_trips_through_url_encoding(self):
        title = "Настільна гра «Каркасон»"
        links = self.gen.build_links(title)
        query = parse_qs(urlparse(str(links.rozetka)).query)["text"][0]
        assert query == title

    def test_special_characters_cannot_break_query_string(self):
        links = self.gen.build_links("Кава & чай #1 ?x=y")
        parsed = urlparse(str(links.prom_ua))
        assert parsed.fragment == ""
        assert set(parse_qs(parsed.query)) == {"search_term"}
        assert parse_qs(parsed.query)["search_term"][0] == "Кава & чай #1 ?x=y"

    def test_title_is_trimmed_and_spaces_become_plus(self):
        assert self.gen.url_encode_query("  AeroPress Go  ") == "AeroPress+Go"

    def test_all_three_marketplaces_use_https_and_correct_hosts(self):
        links = self.gen.build_links("Книга")
        hosts = {urlparse(str(u)).hostname for u in (links.rozetka, links.prom_ua, links.hotline)}
        assert hosts == {"rozetka.com.ua", "prom.ua", "hotline.ua"}
        assert all(str(u).startswith("https://") for u in (links.rozetka, links.prom_ua, links.hotline))


# ======================= GiftRecommendationService (FR-3, FR-4, NFR-3) =======================

class TestGiftRecommendationService:

    def service(self, ideas=None, ai=None):
        return GiftRecommendationService(
            ai_client=ai or StubAIClient(ideas), link_generator=MarketplaceLinkGenerator()
        )

    def test_filters_ideas_above_budget(self, criteria):
        cards = self.service().generate_recommendations(criteria)
        assert len(cards) == 3
        assert max(c.estimated_price_uah for c in cards) <= criteria.budget_uah

    def test_price_equal_to_budget_is_kept(self, criteria):
        ideas = [{"title": "A", "category": "B", "estimated_price_uah": 1500, "reasoning": "C"}]
        cards = self.service(ideas).generate_recommendations(criteria)
        assert cards[0].estimated_price_uah == Decimal("1500.00")

    def test_zero_and_negative_prices_are_dropped(self, criteria):
        ideas = default_ideas()[:1] + [
            {"title": "Free", "category": "X", "estimated_price_uah": 0, "reasoning": "r"},
            {"title": "Neg", "category": "X", "estimated_price_uah": -5, "reasoning": "r"},
        ]
        titles = [c.title for c in self.service(ideas).generate_recommendations(criteria)]
        assert titles == ["Набір маркерів для скетчингу"]

    def test_price_is_quantized_to_two_decimals(self, criteria):
        ideas = [{"title": "A", "category": "B", "estimated_price_uah": 999.999, "reasoning": "C"}]
        price = self.service(ideas).generate_recommendations(criteria)[0].estimated_price_uah
        assert price == Decimal("1000.00")

    def test_text_fields_from_llm_are_trimmed(self, criteria):
        ideas = [{"title": "  Книга  ", "category": " Книги ", "estimated_price_uah": 300,
                  "reasoning": "  Цікаво. "}]
        card = self.service(ideas).generate_recommendations(criteria)[0]
        assert (card.title, card.category, card.reasoning) == ("Книга", "Книги", "Цікаво.")

    def test_every_card_has_links_built_from_its_title(self, criteria):
        for card in self.service().generate_recommendations(criteria):
            assert "text=" in str(card.links.rozetka)

    def test_all_over_budget_raises_service_unavailable(self, criteria):
        ideas = [{"title": "Ноутбук", "category": "E", "estimated_price_uah": 45000, "reasoning": "r"}]
        with pytest.raises(ServiceUnavailableException, match="бюджету"):
            self.service(ideas).generate_recommendations(criteria)

    @pytest.mark.parametrize("exc", [GeminiAPIError("down"), TimeoutError("slow")])
    def test_ai_errors_are_translated_to_service_unavailable(self, criteria, exc):
        with pytest.raises(ServiceUnavailableException, match="тимчасово недоступний"):
            self.service(ai=RaisingAIClient(exc)).generate_recommendations(criteria)

    def test_prompt_is_built_by_ai_client_and_passed_to_generation(self, criteria):
        stub = StubAIClient()
        self.service(ai=stub).generate_recommendations(criteria)
        assert stub.calls == 1
        assert stub.last_prompt == "prompt:Подрузі:1500"


# ======================= AuthService (FR-6, NFR-4) =======================

class TestAuthService:
    auth = AuthService(jwt_secret=SECRET, token_expire_minutes=60)

    def test_bcrypt_hash_is_salted(self):
        h1, h2 = self.auth.hash_password("StrongPass123"), self.auth.hash_password("StrongPass123")
        assert h1 != h2 and h1.startswith("$2b$")
        assert self.auth.verify_password("StrongPass123", h2)

    def test_token_contains_subject_and_expiry(self):
        user_id = uuid4()
        token = self.auth.create_jwt_token(user_id)
        payload = jwt.decode(token.access_token, SECRET, algorithms=["HS256"])
        assert payload["sub"] == str(user_id)
        assert payload["exp"] - payload["iat"] == 3600
        assert token.expires_in == 3600

    def test_expired_token_is_rejected_with_401(self):
        now = datetime.now(timezone.utc)
        token = jwt.encode({"sub": str(uuid4()), "iat": now - timedelta(hours=2),
                            "exp": now - timedelta(hours=1)}, SECRET, algorithm="HS256")
        with pytest.raises(HTTPException) as err:
            self.auth.decode_jwt_token(token)
        assert err.value.status_code == 401

    def test_token_signed_with_other_secret_is_rejected(self):
        foreign = AuthService(jwt_secret="another_secret_key_another_secret_key").create_jwt_token(uuid4())
        with pytest.raises(HTTPException):
            self.auth.decode_jwt_token(foreign.access_token)

    def test_token_with_alg_none_is_rejected(self):
        unsigned = jwt.encode({"sub": str(uuid4())}, key=None, algorithm="none")
        with pytest.raises(HTTPException):
            self.auth.decode_jwt_token(unsigned)

    @pytest.mark.parametrize("payload", [{}, {"sub": "not-a-uuid"}])
    def test_token_without_valid_subject_is_rejected(self, payload):
        token = jwt.encode(payload, SECRET, algorithm="HS256")
        with pytest.raises(HTTPException):
            self.auth.decode_jwt_token(token)

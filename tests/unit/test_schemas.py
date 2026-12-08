"""Юніт-тести DTO-схем Pydantic: граничні значення FR-2 та правила FR-6 (ЛР-6, UT-01...UT-15)."""
from decimal import Decimal

import pytest
from pydantic import ValidationError

from app.schemas import GiftCardSchema, GiftCriteriaSchema, UserAuthSchema

BASE = {
    "recipient_age": 21,
    "recipient_relation": "Подрузі",
    "occasion": "День народження",
    "interests": ["кава"],
    "budget_uah": Decimal("1500"),
}


def make(**overrides) -> GiftCriteriaSchema:
    return GiftCriteriaSchema(**{**BASE, **overrides})


# --- Вік одержувача: межі 1..120 (аналіз граничних значень) ---

@pytest.mark.parametrize("age", [1, 2, 119, 120])
def test_age_inside_boundaries_is_accepted(age):
    assert make(recipient_age=age).recipient_age == age


@pytest.mark.parametrize("age", [-1, 0, 121, 150])
def test_age_outside_boundaries_is_rejected(age):
    with pytest.raises(ValidationError):
        make(recipient_age=age)


# --- Бюджет: > 0, не більше 10 цифр і 2 знаків після коми ---

@pytest.mark.parametrize("budget", ["0.01", "1", "99999999.99"])
def test_budget_valid_values(budget):
    assert make(budget_uah=Decimal(budget)).budget_uah == Decimal(budget)


@pytest.mark.parametrize("budget", ["0", "-100", "0.001", "10000000000"])
def test_budget_invalid_values(budget):
    with pytest.raises(ValidationError):
        make(budget_uah=Decimal(budget))


# --- Теги інтересів: 1..5 непорожніх, сумарно <= 200 символів ---

@pytest.mark.parametrize("count", [1, 5])
def test_interest_count_boundaries_accepted(count):
    tags = [f"тег{i}" for i in range(count)]
    assert len(make(interests=tags).interests) == count


@pytest.mark.parametrize("tags", [[], ["   ", ""], [f"t{i}" for i in range(6)]])
def test_interest_count_boundaries_rejected(tags):
    with pytest.raises(ValidationError):
        make(interests=tags)


def test_interest_total_length_exactly_200_is_accepted():
    assert sum(len(t) for t in make(interests=["a" * 100, "b" * 100]).interests) == 200


def test_interest_total_length_201_is_rejected():
    with pytest.raises(ValidationError):
        make(interests=["a" * 100, "b" * 101])


def test_interest_tags_are_trimmed_and_empty_tags_dropped():
    assert make(interests=["  кава ", "", "подорожі"]).interests == ["кава", "подорожі"]


# --- Дефект D-2 (знайдений у ЛР-6): рядки з одних пробілів проходили серверну валідацію ---

@pytest.mark.parametrize("field", ["recipient_relation", "occasion"])
def test_whitespace_only_text_fields_are_rejected(field):
    with pytest.raises(ValidationError):
        make(**{field: "   "})


def test_text_fields_are_trimmed():
    criteria = make(recipient_relation="  Мамі ", occasion=" 8 Березня  ")
    assert criteria.recipient_relation == "Мамі"
    assert criteria.occasion == "8 Березня"


def test_validate_criteria_method_returns_true_for_valid_object():
    assert make().validate_criteria() is True


# --- Картка подарунка: посилання мають бути валідними HTTP(S) URL ---

def test_gift_card_rejects_non_http_links():
    with pytest.raises(ValidationError):
        GiftCardSchema(
            title="X", category="Y", estimated_price_uah=Decimal("10"), reasoning="Z",
            links={"rozetka": "javascript:alert(1)", "prom_ua": "https://prom.ua",
                   "hotline": "https://hotline.ua"},
        )


# --- Автентифікація (FR-6, NFR-4) ---

@pytest.mark.parametrize("email", ["not-an-email", "user@", "@kpi.ua", ""])
def test_auth_schema_rejects_invalid_email(email):
    with pytest.raises(ValidationError):
        UserAuthSchema(email=email, password="StrongPass123")


def test_auth_schema_password_min_length_8():
    UserAuthSchema(email="a@kpi.ua", password="12345678")
    with pytest.raises(ValidationError):
        UserAuthSchema(email="a@kpi.ua", password="1234567")


def test_auth_schema_hides_password_in_repr():
    dto = UserAuthSchema(email="a@kpi.ua", password="StrongPass123")
    assert "StrongPass123" not in repr(dto)


# --- Дефект D-3 (знайдений у ЛР-6): bcrypt мовчки обрізає пароль до 72 байтів ---

def test_auth_schema_rejects_password_longer_than_72_bytes():
    UserAuthSchema(email="a@kpi.ua", password="x" * 72)
    with pytest.raises(ValidationError):
        UserAuthSchema(email="a@kpi.ua", password="x" * 73)


def test_auth_schema_counts_bytes_not_characters_for_cyrillic():
    # 36 кириличних символів = 72 байти UTF-8 (допустимо), 37 = 74 байти (відхиляється)
    UserAuthSchema(email="a@kpi.ua", password="п" * 36)
    with pytest.raises(ValidationError):
        UserAuthSchema(email="a@kpi.ua", password="п" * 37)

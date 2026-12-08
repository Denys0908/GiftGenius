from pydantic import EmailStr, Field, SecretStr, field_validator
from app.schemas.base import PydanticBaseModel


class UserAuthSchema(PydanticBaseModel):
    """Вхідна DTO-схема для реєстрації та входу користувача (FR-6, NFR-4)."""

    email: EmailStr
    password: SecretStr = Field(..., min_length=8, description="Пароль від 8 символів, не більше 72 байтів UTF-8")

    @field_validator("password")
    @classmethod
    def check_bcrypt_byte_limit(cls, value: SecretStr) -> SecretStr:
        """
        bcrypt враховує лише перші 72 байти пароля, а решту мовчки відкидає.
        Відхиляємо довші паролі явно, щоб «хвіст» пароля не ігнорувався (дефект D-3, ЛР-6).
        """
        if len(value.get_secret_value().encode("utf-8")) > 72:
            raise ValueError("Пароль не може перевищувати 72 байти (≈72 латинських або 36 кириличних символів).")
        return value


class TokenResponseSchema(PydanticBaseModel):
    """Вихідна DTO-схема з JWT-токеном авторизації (FR-6)."""

    access_token: str
    token_type: str = "bearer"
    expires_in: int = 3600
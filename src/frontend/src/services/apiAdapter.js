// Базова адреса бекенду FastAPI (за замовчуванням локальний сервер)
const API_BASE_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";

/**
 * Помилка HTTP-запиту з кодом статусу, щоб UI міг реагувати на 401 (дефект D-4, ЛР-6).
 */
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const CRITERIA_422_MESSAGE =
  "Помилка валідації даних (422). Перевірте вік (1–120), бюджет (> 0) та інтереси (1–5 тегів).";
const AUTH_422_MESSAGE =
  "Перевірте формат електронної пошти та довжину пароля (від 8 символів, не більше 72 байтів).";

/**
 * Модуль REST API HTTP Adapter (ЛР-2, Рисунок 2.1; задача GG-7).
 * Відповідає виключно за HTTP-запити до FastAPI, підстановку JWT
 * та обробку кодів помилок 401, 409, 422, 429, 503 (NFR-3, NFR-4).
 */
export class RestApiHttpAdapter {
  constructor(baseUrl = API_BASE_URL) {
    this.baseUrl = baseUrl;
  }

  async _request(endpoint, options = {}, validationMessage = CRITERIA_422_MESSAGE) {
    let response;
    try {
      response = await fetch(`${this.baseUrl}${endpoint}`, options);
    } catch {
      throw new ApiError(
        "Не вдалося підключитися до сервера. Перевірте, чи запущений FastAPI бекенд.",
        0
      );
    }

    // 204 No Content (успішне видалення зі списку «Збережене»)
    if (response.status === 204) {
      return null;
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
      // Специфічна обробка кодів помилок згідно з діаграмою послідовностей (ЛР-2, Рисунок 3.4)
      if (response.status === 422) {
        throw new ApiError(validationMessage, 422);
      }
      if (response.status === 429) {
        throw new ApiError(
          data?.detail || "Перевищено ліміт запитів (10/хв). Зачекайте хвилину.",
          429
        );
      }
      if (response.status === 503) {
        throw new ApiError(
          data?.detail || "Сервіс ШІ тимчасово недоступний. Спробуйте пізніше.",
          503
        );
      }
      const detail = typeof data?.detail === "string" ? data.detail : null;
      throw new ApiError(detail || `Помилка сервера (HTTP ${response.status}).`, response.status);
    }

    return data;
  }

  // Публічний маршрут генерації рекомендацій (FR-3, UC-1)
  async fetchRecommendations(criteria) {
    return this._request("/api/v1/recommendations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(criteria),
    });
  }

  // Реєстрація та вхід користувача (FR-6, UC-4)
  async register(email, password) {
    return this._request("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }, AUTH_422_MESSAGE);
  }

  async login(email, password) {
    return this._request("/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    }, AUTH_422_MESSAGE);
  }

  // Захищені маршрути списку «Збережене» з JWT-заголовком (FR-7, UC-2)
  async getWishlist(token) {
    return this._request("/api/v1/wishlist", {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  async saveToWishlist(card, token) {
    return this._request("/api/v1/wishlist", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(card),
    });
  }

  async deleteFromWishlist(giftId, token) {
    return this._request(`/api/v1/wishlist/${giftId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${token}` },
    });
  }
}

export const apiAdapter = new RestApiHttpAdapter();
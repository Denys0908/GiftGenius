// Юніт-тести HTTP-адаптера з підміненим fetch (FR-6, FR-7, NFR-3) — без реальних запитів (ЛР-6)
import { describe, expect, it, vi } from "vitest";
import { ApiError, RestApiHttpAdapter } from "../services/apiAdapter";

function mockFetch(status, body) {
  const fn = vi.fn().mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    json: () => (body === undefined ? Promise.reject(new Error("no body")) : Promise.resolve(body)),
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

const api = new RestApiHttpAdapter("https://api.test");

describe("RestApiHttpAdapter", () => {
  it("надсилає критерії POST-запитом у JSON", async () => {
    const fetchMock = mockFetch(200, [{ title: "A" }]);
    await expect(api.fetchRecommendations({ recipient_age: 21 })).resolves.toEqual([{ title: "A" }]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.test/api/v1/recommendations");
    expect(options.method).toBe("POST");
    expect(JSON.parse(options.body)).toEqual({ recipient_age: 21 });
  });

  it("підставляє Bearer JWT у захищені запити", async () => {
    const fetchMock = mockFetch(200, []);
    await api.getWishlist("tkn");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tkn");
  });

  it("204 No Content повертає null", async () => {
    mockFetch(204);
    await expect(api.deleteFromWishlist("id", "tkn")).resolves.toBeNull();
  });

  it.each([
    [422, /вік \(1–120\)/],
    [429, /ліміт запитів/],
    [503, /тимчасово недоступний/],
    [500, /HTTP 500/],
  ])("код %i перетворюється на зрозуміле повідомлення", async (status, message) => {
    mockFetch(status, null);
    await expect(api.fetchRecommendations({})).rejects.toThrow(message);
  });

  it("422 на реєстрації дає підказку про email/пароль, а не про вік (D-5)", async () => {
    mockFetch(422, { detail: [{ msg: "too long" }] });
    await expect(api.register("a@kpi.ua", "x".repeat(80))).rejects.toThrow(/пароля/);
  });

  it("помилка містить HTTP-статус, щоб UI міг обробити 401 (D-4)", async () => {
    mockFetch(401, { detail: "Недійсний або прострочений токен авторизації." });
    const error = await api.getWishlist("old").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(401);
    expect(error.message).toMatch(/прострочений/);
  });

  it("мережевий збій дає повідомлення про недоступність сервера", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(api.login("a@kpi.ua", "StrongPass123")).rejects.toThrow(/підключитися/);
  });
});

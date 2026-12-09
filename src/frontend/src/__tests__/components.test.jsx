// Компонентні тести React UI (Testing Library + jsdom): FR-1, FR-2, FR-4, FR-5, FR-7, FR-8, NFR-2 (ЛР-6)
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import GiftForm from "../components/GiftForm";
import GiftCardList from "../components/GiftCardList";
import App from "../App";

const card = {
  title: "Портативна кавоварка AeroPress Go",
  category: "Кава та подорожі",
  estimated_price_uah: 1950,
  reasoning: "Компактна кавоварка для подорожей.",
  links: {
    rozetka: "https://rozetka.com.ua/ua/search/?text=AeroPress",
    prom_ua: "https://prom.ua/ua/search?search_term=AeroPress",
    hotline: "https://hotline.ua/ua/sr/?q=AeroPress",
  },
};

describe("GiftForm", () => {
  it("відправляє коректний payload з тегом, який не встигли додати кнопкою", async () => {
    const onSubmit = vi.fn();
    render(<GiftForm onSubmit={onSubmit} isLoading={false} />);
    await userEvent.type(screen.getByPlaceholderText(/Введіть хобі/), "фотографія");
    await userEvent.click(screen.getByRole("button", { name: "Підібрати подарунки" }));
    expect(onSubmit).toHaveBeenCalledWith({
      recipient_age: 21,
      recipient_relation: "Подрузі",
      occasion: "День народження",
      interests: ["кава", "подорожі", "фотографія"],
      budget_uah: 2500,
    });
  });

  it("нативна HTML-валідація браузера блокує вік поза 1..120", async () => {
    const { container } = render(<GiftForm onSubmit={vi.fn()} isLoading={false} />);
    const age = container.querySelector('input[type="number"]');
    await userEvent.clear(age);
    await userEvent.type(age, "121");
    expect(age.checkValidity()).toBe(false);
  });

  it("JS-валідатор показує помилки і не відправляє запит", async () => {
    const onSubmit = vi.fn();
    const { container } = render(<GiftForm onSubmit={onSubmit} isLoading={false} />);
    const [age, budget] = container.querySelectorAll('input[type="number"]');
    await userEvent.clear(age);
    await userEvent.type(age, "121");
    await userEvent.clear(budget);
    await userEvent.type(budget, "0");
    fireEvent.submit(container.querySelector("form"));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText(/від 1 до 120/)).toBeInTheDocument();
    expect(screen.getByText(/більшим за 0/)).toBeInTheDocument();
  });

  it("не дозволяє додати шостий тег", async () => {
    render(<GiftForm onSubmit={vi.fn()} isLoading={false} />);
    const input = screen.getByPlaceholderText(/Введіть хобі/);
    for (const tag of ["книги", "ігри", "спорт", "музика"]) {
      await userEvent.type(input, `${tag}{Enter}`);
    }
    expect(screen.getByText("Максимум 5 тегів інтересів.")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^Видалити/ })).toHaveLength(5);
  });

  it("D-7: кожне поле форми має прив'язаний підпис (доступність, Lighthouse)", () => {
    render(<GiftForm onSubmit={vi.fn()} isLoading={false} />);
    for (const label of [/Вік одержувача/, /Кому подарунок/, /Святковий привід/, /Макс. бюджет/, /Інтереси та хобі/]) {
      expect(screen.getByLabelText(label)).toBeInTheDocument();
    }
  });

  it("блокує кнопку під час генерації (NFR-2)", () => {
    render(<GiftForm onSubmit={vi.fn()} isLoading />);
    expect(screen.getByRole("button", { name: /Підбираємо ідеї/ })).toBeDisabled();
  });
});

describe("GiftCardList", () => {
  it("рендерить картку з ціною та безпечними зовнішніми посиланнями", () => {
    render(<GiftCardList cards={[card]} onSaveToWishlist={vi.fn()} />);
    expect(screen.getByText("~1950 грн")).toBeInTheDocument();
    for (const name of ["Rozetka", "Prom.ua", "Hotline"]) {
      const link = screen.getByRole("link", { name });
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
  });

  it("копіює назву, ціну та обґрунтування в буфер обміну (FR-8)", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    render(<GiftCardList cards={[card]} />);
    await user.click(screen.getByRole("button", { name: "Скопіювати" }));
    expect(writeText).toHaveBeenCalledWith(
      "Портативна кавоварка AeroPress Go (~1950 грн) — Компактна кавоварка для подорожей."
    );
    expect(await screen.findByRole("button", { name: "Скопійовано!" })).toBeInTheDocument();
  });

  it("кнопки «В обране» та «Видалити» викликають обробники (FR-7)", async () => {
    const onSave = vi.fn();
    const onDelete = vi.fn();
    const { rerender } = render(<GiftCardList cards={[card]} onSaveToWishlist={onSave} />);
    await userEvent.click(screen.getByRole("button", { name: "В обране" }));
    expect(onSave).toHaveBeenCalledWith(card);

    const saved = { id: "g1", ...card, links: undefined, rozetka_url: card.links.rozetka };
    rerender(<GiftCardList cards={[saved]} onDeleteFromWishlist={onDelete} />);
    expect(screen.queryByRole("link", { name: "Hotline" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Видалити" }));
    expect(onDelete).toHaveBeenCalledWith("g1");
  });

  it("порожній список нічого не рендерить", () => {
    const { container } = render(<GiftCardList cards={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});

// ---- Інтеграційні тести App з підміненим fetch ----

function routeFetch(routes) {
  const fn = vi.fn(async (url, options = {}) => {
    const key = `${options.method || "GET"} ${new URL(url).pathname}`;
    const route = routes[key] || routes[key.replace(/[0-9a-f-]{8,}$/, ":id")];
    if (!route) throw new Error(`Неочікуваний запит ${key}`);
    const { status, body } = typeof route === "function" ? await route(options) : route;
    return { status, ok: status < 300, json: async () => body };
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("App (інтеграція UI ↔ API-адаптер ↔ localStorage)", () => {
  it("UC-1: скелетон під час очікування, потім картки та запис в історії", async () => {
    let release;
    routeFetch({
      "POST /api/v1/recommendations": () =>
        new Promise((resolve) => {
          release = () => resolve({ status: 200, body: [card] });
        }),
    });
    const { container } = render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Підібрати подарунки" }));
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull();
    release();
    expect(await screen.findByText(card.title)).toBeInTheDocument();
    expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    const history = JSON.parse(localStorage.getItem("giftgenius_search_history_v1"));
    expect(history[0].cards[0].title).toBe(card.title);
  });

  it("NFR-3: збій ШІ показує зрозуміле повідомлення без падіння UI", async () => {
    routeFetch({
      "POST /api/v1/recommendations": { status: 503, body: { detail: "Сервіс ШІ тимчасово недоступний." } },
    });
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Підібрати подарунки" }));
    expect(await screen.findByText("Сервіс ШІ тимчасово недоступний.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Підібрати подарунки" })).toBeEnabled();
  });

  it("гість при спробі зберегти картку переходить до форми входу", async () => {
    routeFetch({ "POST /api/v1/recommendations": { status: 200, body: [card] } });
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Підібрати подарунки" }));
    await userEvent.click(await screen.findByRole("button", { name: "В обране" }));
    expect(screen.getByText(/Увійдіть або зареєструйтеся/)).toBeInTheDocument();
  });

  it("D-4: прострочений JWT посеред сесії завершує сесію замість «вічної» помилки", async () => {
    localStorage.setItem("giftgenius_jwt", "expired.jwt.token");
    localStorage.setItem("giftgenius_email", "student@kpi.ua");
    let wishlistCalls = 0;
    routeFetch({
      "GET /api/v1/wishlist": () => {
        wishlistCalls += 1;
        return { status: 200, body: [] };
      },
      "POST /api/v1/recommendations": { status: 200, body: [card] },
      "POST /api/v1/wishlist": { status: 401, body: { detail: "Недійсний або прострочений токен авторизації." } },
    });
    render(<App />);
    await waitFor(() => expect(wishlistCalls).toBe(1));
    expect(screen.getByRole("button", { name: "Кабінет (0)" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Підібрати подарунки" }));
    await userEvent.click(await screen.findByRole("button", { name: "В обране" }));

    expect(await screen.findByText(/Сесія завершилася/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Вхід / Кабінет" })).toBeInTheDocument();
    expect(localStorage.getItem("giftgenius_jwt")).toBeNull();
  });

  it("UC-4 + UC-2: вхід, завантаження «Збереженого» та видалення картки", async () => {
    const savedItem = { id: "3f1c2b9a-0000-4000-8000-000000000001", ...card, links: undefined,
      rozetka_url: card.links.rozetka, prom_url: card.links.prom_ua, hotline_url: card.links.hotline };
    routeFetch({
      "POST /api/v1/auth/login": { status: 200, body: { access_token: "a.b.c", token_type: "bearer", expires_in: 3600 } },
      "GET /api/v1/wishlist": { status: 200, body: [savedItem] },
      "DELETE /api/v1/wishlist/:id": { status: 204 },
    });
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Вхід / Кабінет" }));
    await userEvent.type(screen.getByPlaceholderText("student@kpi.ua"), "student@kpi.ua");
    await userEvent.type(screen.getByPlaceholderText("••••••••"), "StrongPass123");
    const form = screen.getByPlaceholderText("student@kpi.ua").closest("form");
    await userEvent.click(within(form).getByRole("button", { name: /Увійти|Вхід/ }));

    expect(await screen.findByText(card.title)).toBeInTheDocument();
    expect(localStorage.getItem("giftgenius_jwt")).toBe("a.b.c");
    await userEvent.click(screen.getByRole("button", { name: "Видалити" }));
    await waitFor(() => expect(screen.queryByText(card.title)).toBeNull());
  });

  it("UC-3: реєстрація, перегляд і очищення історії запитів, вихід із кабінету", async () => {
    let registerBody;
    routeFetch({
      "POST /api/v1/recommendations": { status: 200, body: [card] },
      "POST /api/v1/auth/register": (options) => {
        registerBody = JSON.parse(options.body);
        return { status: 201, body: { access_token: "n.e.w", token_type: "bearer", expires_in: 3600 } };
      },
      "GET /api/v1/wishlist": { status: 200, body: [] },
    });
    render(<App />);
    await userEvent.click(screen.getByRole("button", { name: "Підібрати подарунки" }));
    await screen.findByText(card.title);

    await userEvent.click(screen.getByRole("button", { name: "Вхід / Кабінет" }));
    await userEvent.click(screen.getByRole("button", { name: "Реєстрація" }));
    await userEvent.type(screen.getByPlaceholderText("student@kpi.ua"), "  new@kpi.ua ");
    await userEvent.type(screen.getByPlaceholderText("••••••••"), "StrongPass123");
    await userEvent.click(screen.getByRole("button", { name: "Створити обліковий запис" }));
    expect(await screen.findByText(/поки порожній/)).toBeInTheDocument();
    expect(registerBody.email).toBe("new@kpi.ua");

    await userEvent.click(screen.getByRole("button", { name: "Історія запитів (1)" }));
    expect(screen.getByText(card.title)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Очистити локальну історію" }));
    expect(screen.getByText(/поки порожня/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Вийти" }));
    expect(screen.getByRole("button", { name: "Створити обліковий запис" })).toBeInTheDocument();
    expect(localStorage.getItem("giftgenius_jwt")).toBeNull();
  });
});

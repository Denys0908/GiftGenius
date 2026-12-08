// Юніт-тести чистої логіки клієнта: валідація FR-2, історія FR-8, картки FR-5 (ЛР-6)
import { describe, expect, it, vi } from "vitest";
import { validateGiftCriteria } from "../components/GiftForm";
import { LocalStorageHistoryManager } from "../services/historyManager";
import { getCategoryVisual, normalizeLinks } from "../utils/cardHelpers";

const valid = {
  recipient_age: 21,
  recipient_relation: "Подрузі",
  occasion: "День народження",
  interests: ["кава"],
  budget_uah: 2500,
};

describe("validateGiftCriteria (FR-2)", () => {
  it("валідні дані не мають помилок", () => {
    expect(validateGiftCriteria(valid)).toEqual({});
  });

  it.each([1, 120])("вік %i на межі приймається", (age) => {
    expect(validateGiftCriteria({ ...valid, recipient_age: age })).toEqual({});
  });

  it.each([0, 121, 21.5, NaN])("вік %s відхиляється", (age) => {
    expect(validateGiftCriteria({ ...valid, recipient_age: age })).toHaveProperty("recipient_age");
  });

  it.each([0, -10, NaN])("бюджет %s відхиляється", (budget) => {
    expect(validateGiftCriteria({ ...valid, budget_uah: budget })).toHaveProperty("budget_uah");
  });

  it("порожній привід та одержувач відхиляються", () => {
    const errors = validateGiftCriteria({ ...valid, occasion: "  ", recipient_relation: "" });
    expect(Object.keys(errors).sort()).toEqual(["occasion", "recipient_relation"]);
  });

  it.each([[[]], [["1", "2", "3", "4", "5", "6"]]])("кількість тегів поза 1..5 відхиляється", (tags) => {
    expect(validateGiftCriteria({ ...valid, interests: tags }).interests).toMatch(/від 1 до 5/);
  });

  it("сумарна довжина тегів 200 — ок, 201 — помилка", () => {
    expect(validateGiftCriteria({ ...valid, interests: ["a".repeat(100), "b".repeat(100)] })).toEqual({});
    expect(
      validateGiftCriteria({ ...valid, interests: ["a".repeat(100), "b".repeat(101)] }).interests
    ).toMatch(/200/);
  });
});

describe("LocalStorageHistoryManager (FR-8, UC-3)", () => {
  it("зберігає не більше 5 останніх запитів, новіші — першими", () => {
    const manager = new LocalStorageHistoryManager();
    for (let i = 1; i <= 7; i += 1) {
      manager.saveSearch({ ...valid, recipient_age: i }, [{ title: `T${i}` }]);
    }
    const history = manager.getHistory();
    expect(history).toHaveLength(5);
    expect(history.map((e) => e.criteria.recipient_age)).toEqual([7, 6, 5, 4, 3]);
  });

  it("пошкоджений JSON у localStorage не ламає застосунок", () => {
    localStorage.setItem("giftgenius_search_history_v1", "{broken");
    expect(new LocalStorageHistoryManager().getHistory()).toEqual([]);
  });

  it("переповнення localStorage не викидає помилку", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });
    expect(() => new LocalStorageHistoryManager().saveSearch(valid, [])).not.toThrow();
  });

  it("clearHistory очищає історію", () => {
    const manager = new LocalStorageHistoryManager();
    manager.saveSearch(valid, []);
    manager.clearHistory();
    expect(manager.getHistory()).toEqual([]);
  });
});

describe("cardHelpers (FR-4, FR-5)", () => {
  it("normalizeLinks повертає links зі свіжої видачі ШІ", () => {
    const links = { rozetka: "r", prom_ua: "p", hotline: "h" };
    expect(normalizeLinks({ links })).toBe(links);
  });

  it("normalizeLinks перетворює поля запису з БД у єдиний формат", () => {
    expect(normalizeLinks({ rozetka_url: "r", prom_url: "p", hotline_url: "h" })).toEqual({
      rozetka: "r",
      prom_ua: "p",
      hotline: "h",
    });
  });

  it.each([
    ["Настільні ігри", "🎲"],
    ["Косметика", "💄"],
    ["Електроніка", "🎧"],
    ["Декор для дому", "🏠"],
    ["Музика", "🎵"],
    ["Творчість", "🎨"],
    ["Книги", "📚"],
    ["Кава та чай", "☕"],
    ["Спорт", "🧭"],
    ["Щось інше", "🎁"],
  ])("категорія «%s» отримує іконку %s", (category, icon) => {
    expect(getCategoryVisual(category).icon).toBe(icon);
  });

  it("порожня категорія має запасну обкладинку", () => {
    expect(getCategoryVisual().label).toBe("Ідея подарунка");
  });
});

// Системні сценарії кінцевого користувача у справжньому браузері (ЛР-6, E2E-01...E2E-07)
import { expect, test } from "@playwright/test";

const LIVE_AI = process.env.E2E_LIVE_AI === "1";

const MOCK_CARDS = [
  { title: "Портативна кавоварка AeroPress Go", category: "Кава та подорожі", estimated_price_uah: 1950,
    reasoning: "Компактна кавоварка для подорожей.",
    links: { rozetka: "https://rozetka.com.ua/ua/search/?text=AeroPress+Go",
             prom_ua: "https://prom.ua/ua/search?search_term=AeroPress+Go",
             hotline: "https://hotline.ua/ua/sr/?q=AeroPress+Go" } },
  { title: "Фотоальбом для поляроїдних знімків", category: "Фотографія", estimated_price_uah: 650,
    reasoning: "Щоб зберігати фото з подорожей.",
    links: { rozetka: "https://rozetka.com.ua/ua/search/?text=album",
             prom_ua: "https://prom.ua/ua/search?search_term=album",
             hotline: "https://hotline.ua/ua/sr/?q=album" } },
  { title: "Мапа світу зі скретч-шаром", category: "Подорожі", estimated_price_uah: 520,
    reasoning: "Відмічати відвідані країни.",
    links: { rozetka: "https://rozetka.com.ua/ua/search/?text=map",
             prom_ua: "https://prom.ua/ua/search?search_term=map",
             hotline: "https://hotline.ua/ua/sr/?q=map" } },
];

/** Підміняє відповідь ШІ, щоб не витрачати квоту Gemini (решта запитів іде на справжній бекенд). */
async function mockAi(page, { status = 200, body = MOCK_CARDS, delayMs = 800 } = {}) {
  if (LIVE_AI) return;
  await page.route("**/api/v1/recommendations", async (route) => {
    await new Promise((r) => setTimeout(r, delayMs));
    await route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  });
}

test("E2E-01 (UC-1, FR-1…FR-5, NFR-2): підбір подарунків зі скелетоном і картками", async ({ page }) => {
  await mockAi(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Підібрати подарунки" }).click();
  await expect(page.locator('[aria-busy="true"]')).toBeVisible();
  await expect(page.getByRole("heading", { name: /Рекомендовані ідеї подарунків/ })).toBeVisible();
  const cards = page.locator("article");
  await expect(cards).toHaveCount(LIVE_AI ? await cards.count() : 3);
  const rozetka = cards.first().getByRole("link", { name: "Rozetka" });
  await expect(rozetka).toHaveAttribute("href", /^https:\/\/rozetka\.com\.ua\/ua\/search\/\?text=/);
  await expect(rozetka).toHaveAttribute("target", "_blank");
  await page.screenshot({ path: "test-results/e2e-01-cards.png", fullPage: true });
});

test("E2E-02 (FR-2): клієнтська валідація не пропускає некоректні дані", async ({ page }) => {
  let apiCalls = 0;
  await page.route("**/api/v1/recommendations", (route) => {
    apiCalls += 1;
    return route.abort();
  });
  await page.goto("/");
  const tagInput = page.getByPlaceholder(/Введіть хобі/);
  for (const tag of ["книги", "ігри", "спорт", "музика"]) {
    await tagInput.fill(tag);
    await tagInput.press("Enter");
  }
  await expect(page.getByText("Максимум 5 тегів інтересів.")).toBeVisible();
  const age = page.locator('input[type="number"]').first();
  await age.fill("121");
  await page.getByRole("button", { name: "Підібрати подарунки" }).click();
  expect(await age.evaluate((el) => el.validity.valid)).toBe(false);
  expect(apiCalls).toBe(0);
});

test("E2E-03 (NFR-3): збій ШІ показує зрозуміле повідомлення, UI лишається робочим", async ({ page }) => {
  test.skip(LIVE_AI, "сценарій потребує імітації збою");
  await mockAi(page, { status: 503, body: { detail: "Сервіс ШІ тимчасово недоступний. Спробуйте пізніше." } });
  await page.goto("/");
  await page.getByRole("button", { name: "Підібрати подарунки" }).click();
  await expect(page.getByText("Сервіс ШІ тимчасово недоступний. Спробуйте пізніше.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Підібрати подарунки" })).toBeEnabled();
});

test("E2E-04 (UC-4, UC-2, UC-3, FR-6…FR-8): реєстрація, збереження, історія, видалення на реальному бекенді", async ({ page }) => {
  await mockAi(page);
  const email = `lab6-e2e-${Date.now()}@example.com`;
  await page.goto("/");
  await page.getByRole("button", { name: "Вхід / Кабінет" }).click();
  await page.getByRole("button", { name: "Реєстрація" }).click();
  await page.getByPlaceholder("student@kpi.ua").fill(email);
  await page.getByPlaceholder("••••••••").fill("Lab6E2E!Pass");
  await page.getByRole("button", { name: "Створити обліковий запис" }).click();
  await expect(page.getByText(email)).toBeVisible();

  await page.getByRole("button", { name: "Підбір подарунків" }).click(); // вкладка головної
  await page.locator("form").getByRole("button", { name: "Підібрати подарунки" }).click();
  await page.locator("article").first().getByRole("button", { name: "В обране" }).click();
  await expect(page.getByText(/додано до списку «Збережене»/)).toBeVisible();

  await page.getByRole("button", { name: "Кабінет (1)" }).click();
  await expect(page.locator("article")).toHaveCount(1);
  await page.screenshot({ path: "test-results/e2e-04-cabinet.png", fullPage: true });

  await page.getByRole("button", { name: /Історія запитів/ }).click();
  await expect(page.getByText(/Подрузі/).first()).toBeVisible();

  await page.getByRole("button", { name: /^Збережене/ }).click();
  await page.getByRole("button", { name: "Видалити" }).click();
  await expect(page.getByText(/поки порожній/)).toBeVisible();

  await page.reload(); // JWT зберігається між перезавантаженнями
  await expect(page.getByRole("button", { name: "Кабінет (0)" })).toBeVisible();
});

for (const width of [360, 768, 1920]) {
  test(`E2E-05 (NFR-5): адаптивність без горизонтального скролу на ${width}px`, async ({ page }) => {
    await mockAi(page, { delayMs: 0 });
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.locator("form").getByRole("button", { name: "Підібрати подарунки" }).click();
    await expect(page.locator("article").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await page.screenshot({ path: `test-results/e2e-05-${width}px.png`, fullPage: true });
  });
}

test("E2E-06 (NFR-1): первинне завантаження інтерфейсу ≤ 1.5 с", async ({ page }) => {
  await page.goto("/", { waitUntil: "load" });
  const timing = await page.evaluate(() => {
    const nav = performance.getEntriesByType("navigation")[0];
    const fcp = performance.getEntriesByName("first-contentful-paint")[0];
    return { domContentLoaded: nav.domContentLoadedEventEnd, load: nav.loadEventEnd, fcp: fcp?.startTime ?? null };
  });
  console.log(`NFR-1 timings (ms): ${JSON.stringify(timing)}`);
  expect(timing.load).toBeLessThanOrEqual(1500);
});

test("E2E-07 (FR-3, NFR-1): живий запит до Gemini ≤ 8 с", async ({ page }) => {
  test.skip(!LIVE_AI, "E2E_LIVE_AI != 1: живий виклик Gemini пропущено (економія квоти)");
  await page.goto("/");
  const started = Date.now();
  await page.locator("form").getByRole("button", { name: "Підібрати подарунки" }).click();
  await expect(page.locator("article").first()).toBeVisible({ timeout: 30_000 });
  const elapsed = (Date.now() - started) / 1000;
  console.log(`Gemini end-to-end: ${elapsed.toFixed(2)} s`);
  expect(elapsed).toBeLessThanOrEqual(8);
});

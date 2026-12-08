import { expect, test } from "@playwright/test";

/**
 * Приёмка в настоящем браузере против тестового экземпляра: вход, принудительная смена пароля,
 * роли и гарды, конструктор с ценами и кнопкой PDF. Учётки — из окружения (см. test/checks.sh),
 * на боевом стеке эти сценарии не гоняются: здесь меняются пароли тестовой базы.
 */
const ADMIN = process.env.KP_ADMIN_EMAIL ?? "admin@skorozvon.ru";
const ADMIN_PASS = process.env.KP_ADMIN_PASS ?? "";
const ADMIN_NEW = process.env.KP_ADMIN_NEW ?? "";
const ROP = process.env.KP_ROP_EMAIL ?? "rop.kor2@skorozvon.ru";
const ROP_PASS = process.env.KP_ROP_PASS ?? "";
const ROP_NEW = process.env.KP_ROP_NEW ?? "";

const signIn = async (page: import("@playwright/test").Page, email: string, password: string): Promise<void> => {
  await page.goto("/admin-vue/login");
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль").fill(password);
  await page.getByRole("button", { name: "Войти" }).click();
};

/** вход с выданным паролем уводит на смену; здесь же смена и повторный вход */
const signInAndChange = async (
  page: import("@playwright/test").Page,
  email: string,
  initial: string,
  next: string,
): Promise<void> => {
  await signIn(page, email, initial);
  await expect(page).toHaveURL(/\/password/, { timeout: 10_000 });
  await page.getByLabel("Текущий пароль").fill(initial);
  await page.getByLabel("Новый пароль").fill(next);
  await page.getByRole("button", { name: "Сменить пароль" }).click();
  await expect(page).toHaveURL(/\/login/);
  await signIn(page, email, next);
};

test("аноним на раздел — форма входа с адресом возврата", async ({ page }) => {
  await page.goto("/admin-vue/dashboard");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel("Почта")).toBeVisible();
  await expect(page.getByRole("button", { name: "Войти" })).toBeVisible();
});

test("выданный пароль: смена через форму, затем разделы и конструктор", async ({ page }) => {
  test.skip(!ADMIN_PASS || !ADMIN_NEW, "нет первичного пароля тестового экземпляра");
  await signInAndChange(page, ADMIN, ADMIN_PASS, ADMIN_NEW);
  await expect(page.getByRole("heading", { name: "Обзор" })).toBeVisible();

  await page.goto("/admin-vue/users");
  await expect(page.getByRole("heading", { name: /Пользователи и доступы/ })).toBeVisible();
  await expect(page.locator("main").getByText(/Учёт/)).toBeVisible();

  await page.goto("/admin-vue/builder");
  await expect(page.getByText("Тарификация в сервисе")).toBeVisible();
  await expect(page.getByRole("button", { name: /Сохранить в PDF|Скачать PDF/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "по сервису Скорозвон" })).toBeVisible();
});

test("РОП: чужой раздел за гардом, пользователей в меню нет", async ({ page }) => {
  test.skip(!ROP_PASS || !ROP_NEW, "нет пароля РОПа тестового экземпляра");
  await signInAndChange(page, ROP, ROP_PASS, ROP_NEW);
  await expect(page.getByRole("heading", { name: "Обзор" })).toBeVisible();

  await page.goto("/admin-vue/users");
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.locator("aside").getByText("Пользователи")).toHaveCount(0);
  await expect(page.locator("aside").getByText("Менеджеры")).toBeVisible();
});

test("выход гасит сессию и возвращает на вход", async ({ page }) => {
  test.skip(!ADMIN_NEW, "нет пароля после смены");
  await signIn(page, ADMIN, ADMIN_NEW);
  await page.getByRole("button", { name: "Выйти" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/admin-vue/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

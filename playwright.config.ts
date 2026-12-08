import { defineConfig } from "@playwright/test";

/**
 * Браузерная приёмка Vue-приложения: гоняется против тестового экземпляра на чистой базе
 * (test/run-instance.sh, порт 18082), а не против боевого стека. Учётки приходят из окружения:
 * test/checks.sh читает первичные пароли из INITIAL_ACCESS.txt тестового экземпляра.
 */
export default defineConfig({
  testDir: "test/web-e2e",
  timeout: 30_000,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: process.env.KP_BASE_URL ?? "http://127.0.0.1:18082",
    headless: true,
    viewport: { width: 1440, height: 900 },
    // браузер контейнера browser-playwright: на хосте его нет, а версия из реестра
    // не нужна — executablePath обходит проверку ревизии
    ...(process.env.PW_CHROMIUM
      ? { launchOptions: { executablePath: process.env.PW_CHROMIUM, args: ["--no-sandbox"] } }
      : {}),
  },
});

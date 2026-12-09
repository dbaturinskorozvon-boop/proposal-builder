import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// Vue-приложение живёт внутри бэкенд-проекта: исходники в src/client, общие изоморфные
// модули — src/shared (их импортируют и Nest, и клиент). Сборка — в public/vue,
// откуда Nest раздаёт ассеты на /assets; base — корень сайта.
export default defineConfig({
  root: "src/client",
  base: "/",
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src/client", import.meta.url)),
      "@shared": fileURLToPath(new URL("./src/shared", import.meta.url)),
      "@models": fileURLToPath(new URL("./src/models", import.meta.url)),
    },
  },
  build: { outDir: "../../public/vue", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8080" } },
  test: {
    environment: "jsdom",
    // корень vite — src/client (сборка фронтенда), но спек-и есть и на сервере
    // (src/proposals, src/catalog): сканируем весь src/, а не только client
    include: ["../**/*.spec.ts"],
  },
});

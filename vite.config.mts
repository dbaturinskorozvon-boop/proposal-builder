import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";

// Vue-приложение живёт внутри бэкенд-проекта: исходники в src/client, общие изоморфные
// модули — src/shared (их импортируют и Nest, и клиент). Сборка — в public/vue,
// откуда Nest раздаёт её на /admin-vue; base обязан совпадать с маршрутом.
export default defineConfig({
  root: "src/client",
  base: "/admin-vue/",
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src/client", import.meta.url)),
      "@shared": fileURLToPath(new URL("./src/shared", import.meta.url)),
    },
  },
  build: { outDir: "../../public/vue", emptyOutDir: true },
  server: { proxy: { "/api": "http://localhost:8080" } },
  test: {
    environment: "jsdom",
    include: ["**/*.spec.ts"],
  },
});

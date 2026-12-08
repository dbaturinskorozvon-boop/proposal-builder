import { createApp } from "vue";
import App from "./App.vue";
import DevUi from "./dev/DevUi.vue";
import { router } from "./router";
import "./assets/app.css";

// Демонстрация ui-kit живёт на /admin-vue/dev/ui: тот же бандл, отдельный корневой компонент.
// Остальное — роутер админки: каркас, ленивые разделы, гарды сессии и роли.
const isDevUi = location.pathname.replace(/\/+$/, "").endsWith("/dev/ui");
const app = createApp(isDevUi ? DevUi : App);
if (!isDevUi) app.use(router);
app.mount("#app");

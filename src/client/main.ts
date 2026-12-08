import { createApp } from "vue";
import App from "./App.vue";
import DevUi from "./dev/DevUi.vue";
import { router } from "./router";
import "./assets/app.css";
// FontAwesome: глифы в fontawesome.css, @font-face — в файлах стилей; Vite извлечёт шрифты и
// перепишет url(), поэтому импорт именно через TS, а не через @import в app.css
import "@fortawesome/fontawesome-free/css/fontawesome.css";
import "@fortawesome/fontawesome-free/css/solid.css";
import "@fortawesome/fontawesome-free/css/regular.css";

// Демонстрация ui-kit живёт на /admin-vue/dev/ui: тот же бандл, отдельный корневой компонент.
// Остальное — роутер админки: каркас, ленивые разделы, гарды сессии и роли.
const isDevUi = location.pathname.replace(/\/+$/, "").endsWith("/dev/ui");
const app = createApp(isDevUi ? DevUi : App);
if (!isDevUi) app.use(router);
app.mount("#app");

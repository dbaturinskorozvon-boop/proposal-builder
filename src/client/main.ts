import { createApp } from "vue";
import App from "./App.vue";
import DevUi from "./dev/DevUi.vue";
import "./assets/app.css";

// Демонстрация ui-kit живёт на /admin-vue/dev/ui: тот же бандл, отдельный корневой компонент.
// Маршрутизацию разделов (vue-router, ленивые роуты, гарды) подключаем в фазе 3.
const isDevUi = location.pathname.replace(/\/+$/, "").endsWith("/dev/ui");
createApp(isDevUi ? DevUi : App).mount("#app");

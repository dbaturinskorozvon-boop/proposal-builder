/**
 * API-клиент Vue-приложения: ядро запросов и типизированные сервисы.
 * Сервисы добавляются по разделам админки и конструктора (фазы 3–4).
 */
export * from "./core";
export * from "./services/auth";
export * from "./services/stats";
export * from "./services/proposals";
export * from "./services/audit";
export * from "./services/catalogdoc";
export * from "./services/users";
export { loadSession, clearSession, session } from "./session";

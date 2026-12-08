import { reactive } from "vue";
import type { SessionUserJson } from "@shared/contracts/session.shape";
import { me } from "./services/auth";

/**
 * Сессия приложения: одна reactive-учётка на всё Vue-приложение. Роутер читает её в гардах,
 * каркас рисует меню по роли; 401 из любого запроса гасит учётку и уводит на вход.
 */
export const session = reactive<{ user: SessionUserJson | null; loading: boolean; checked: boolean }>({
  user: null,
  loading: false,
  checked: false,
});

export const loadSession = async (): Promise<SessionUserJson | null> => {
  session.loading = true;
  try {
    session.user = await me();
  } catch {
    session.user = null;
  } finally {
    session.loading = false;
    session.checked = true;
  }
  return session.user;
};

export const clearSession = (): void => {
  session.user = null;
};

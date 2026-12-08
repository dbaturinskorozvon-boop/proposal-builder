/**
 * Человекочитаемые подписи действий журнала: общая таблица для клиента и серверных проверок.
 * Неизвестное действие показывается как есть — журнал не должен молчать о новых событиях.
 */
export const JOURNAL_LABELS: Record<string, string> = {
  login: "вход в админку",
  "login.failed": "неудачная попытка входа",
  logout: "выход",
  "user.create": "создана учётка",
  "user.update": "изменена учётка",
  "user.password.reset": "сброшен пароль",
  "user.unlock": "вход разблокирован",
  "document.save": "сохранён справочник",
  "document.restore": "возвращена версия справочника",
  "proposal.create": "записано КП",
  "password.change": "смена пароля",
  "proposal.export_csv": "выгрузка CSV реестра",
  "amocrm.sync": "синхронизация сделок с amoCRM",
  "amocrm.sync_visible": "синхронизация видимых сделок",
  "amocrm.webhook": "вебхук amoCRM",
};

export const journalLabel = (action: string): string => JOURNAL_LABELS[action] ?? action;

/** Список действий для фильтра: известные + все встреченные в выборке. */
export const journalActionOptions = (rows: string[]): { value: string; label: string }[] => {
  const known = new Set<string>(["all", ...Object.keys(JOURNAL_LABELS)]);
  rows.forEach((action) => known.add(action));
  return [...known].map((value) => ({
    value,
    label: value === "all" ? "Все" : journalLabel(value),
  }));
};

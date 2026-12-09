/**
 * Роли учёток: один источник для схем сессии, учётки и серверных гардов.
 * Вынесено в отдельный модуль, чтобы session.shape и users.shape не зацикливались через roles.
 */
export const roles = ["superadmin", "rop", "manager"];

export type Role = (typeof roles)[number];

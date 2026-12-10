# router + composables — маршруты и общие хуки

Назначение: карта адресов Vue-приложения и переиспользуемое состояние загрузки каталога.

## Маршруты (`index.ts`)

- `/login`, `/password` — вне каркаса; гард сессии: анонимный — на login, с выданным паролем —
  на password; `must_change_password` — на password.
- `/admin/*` под `LayoutView`: dashboard, report, journal, users, managers, special-offers,
  bonuses, directions, settings — ленивые чанки; гард роли по `ADMIN_SECTIONS.roles` из
  `src/shared/nav.ts` (чужой раздел — редирект на обзор `/admin/dashboard` с `?denied=`).
- `/` — конструктор КП (корень сайта, вне админного каркаса, свой сайдбар и превью).
- `/dev/ui` — демо ui-kit только на dev-сервере Vite: в продакшен-бандле (`import.meta.env.PROD`)
  DevUi не рендерится, main.ts монтирует роутер.

## Composables

- `use-catalog.ts` — загрузка каталога-документа и sha, `setCatalog` в состояние конструктора,
  повторная загрузка при конфликте сохранения; кэш на табу не живёт дольше одной загрузки.

## Инварианты

- Гарды читают сессию из `api/session` один раз на таб (`session.checked`).
- Имена разделов и их роли — из изоморфного `src/shared/nav.ts`, один источник для меню и гардов.

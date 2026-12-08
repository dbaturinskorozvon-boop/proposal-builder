# api — клиентский слой запросов

Назначение: один вход в HTTP из Vue-кода: сессия, ошибки, формы и контракты superstruct.
Без ручных типов: каждая граница API описана схемой, тип выводится `Infer<typeof shape>`.

## Файлы

- `core.ts` — `request<T>(path, schema: Struct<T, unknown>, init?)`: fetch, JSON, разбор через
  схему (с `coerce`, если поле так объявлено), `KpApiError` с `status` и сообщением сервера,
  `errorMessage(error)` для тостов, `setUnauthorizedHandler` (401 → выход в login),
  `searchQuery(params)` — единый сбор query-строки (пагинация, фильтры, поиск).
- `session.ts` — сессия одного таба: `loadSession()` один раз (`session.checked`),
  `session.user`, `clearSession()` после logout или смены пароля.
- `services/auth.ts` — вход, выход, смена пароля (`loginShape`, `passwordShape`).
- `services/users.ts` — реестр пользователей, создание/правка/пароль/блокировка;
  черновики и патчи обычными типами (`CreateUserDraft`, `UpdateUserPatch`), ответы — схемами.
- `services/proposals.ts` — реестр и карточка КП: `proposalsListShape`, `proposalRowShape`,
  `cardShape = shape({row, items, calc})`, `createProposal(input)` с `proposalInput.create`.
- `services/catalogdoc.ts` — каталог-документ `/api/doc/data.json` (base64 + sha), история и
  восстановление; `catalogDocShape`.
- `services/stats.ts` — метрики обзора и разбивки (`statsShape`).
- `services/audit.ts` — журнал (`auditListShape`).

## Инварианты

- Ответ сервера никогда не используется «как есть»: только после `schema.create`.
- Ошибка формы показывается там, где работает человек: inline `role=alert` в форме, тост вне формы.
- 401 ловится один раз через `setUnauthorizedHandler`, а не в каждом вызове.
- `any` запрещён: типы из схем, аргументы — явные типы модулей.

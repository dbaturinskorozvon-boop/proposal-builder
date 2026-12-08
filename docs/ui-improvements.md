# Десять пунктов UI по визуальной проверке от 2026-12-08

Первая визуальная проверка админки дала десять замечаний; все реализованы в legacy-фронте
(коммиты `8349641`, `a6358a9`, `e6fe54a`), а при переписывании на Vue каждый пункт перенесён
в общий ui-kit или вид — ниже, где какой живёт сейчас и чем подтверждён.

| №   | Пункт                                                                                | Где живёт сейчас (Vue)                                           | Подтверждение                                               |
| --- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------- | ----------------------------------------------------------- |
| 1   | Пагинация реестра и журнала на сервере, а не срезом на клиенте                       | `views/ReportView.vue`, `views/JournalView.vue` + `KpPagination` | визуальный проход, `test/pages_check.mjs`                   |
| 2   | Фильтры журнала (период, действие, автор)                                            | `views/JournalView.vue`                                          | визуальный проход                                           |
| 3   | Спарклайн и кликабельные плитки обзора                                               | `views/DashboardView.vue` + `KpSparkline`, `KpMetricCard`        | `KpSparkline.spec`, `KpMetricCard.spec`, бейслайны          |
| 4   | Sticky-шапка таблицы и прокрутка без развала                                         | `ui/KpTable.vue`                                                 | `KpTable.spec`, `layout_check` (axe: scrollable-region)     |
| 5   | Генерация и копирование пароля в учётках                                             | `views/UsersView.vue`                                            | визуальный проход, `test/pages_check.mjs`                   |
| 6   | Валидация поля при blur и ошибка под полем, а не тостом                              | `ui/KpInput.vue` (`error`, `role=alert`)                         | `KpInput.spec`, `LoginView.spec`, `PasswordView.spec`       |
| 7   | Меню сгруппировано по смыслу                                                         | `ui/KpSidebar.vue` + группы в `src/shared/nav.ts`                | `KpSidebar.spec`, скриншоты всех ролей                      |
| 8   | Единые классы кнопок: одна высота, скругление, обводка                               | `ui/KpButton.vue`                                                | `KpButton.spec`, `layout_check` (border 1px, radius 9999px) |
| 9   | Свои окна вместо `confirm`/`alert`: модалка, подтверждение, тосты                    | `ui/KpModal.vue`, `ui/KpConfirmHost.vue`, `ui/KpToastHost.vue`   | спеки трёх компонентов, `layout_check`                      |
| 10  | Прочерки вместо пустых колонок, выравнивание числовых шапок, текст про пустой период | `views/ManagersView.vue`, `views/ReportView.vue`, `KpEmptyState` | `KpEmptyState.spec`, бейслайны `report`/`managers`          |

## Как подтверждено

- Юнит: `npm run test:unit` — спеки ui-kit, формата, состояния конструктора, api-ядра,
  сессии, гарда роутера и форм входа/смены пароля.
- Браузерная приёмка: `npx playwright test` (`test/web-e2e/app.spec.ts`) — вход, принудительная
  смена пароля, гард роли РОПа, конструктор с ценами и кнопкой PDF.
- Вид: бейслайны `test/baselines/*.png` (суперадмин, все десять адресов) и скриншоты ролей
  `docs/screenshots/vue/*.png`; прогон с axe в `test/layout_check.mjs`.

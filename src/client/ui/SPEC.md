# ui — компоненты бренда

Назначение: набор Vue-компонентов и хостов, из которых собраны все разделы и конструктор.
Стиль берётся из скила skorozvon-design и дизайн-слоя в `assets/app.css`, а не из компонент.

## Компоненты

- `KpButton` — варианты `primary | secondary | danger`, размеры `small | std`, иконки FontAwesome
  внутри слота; обводка 1px и «таблетка» задаются в app.css, компонент только маркирует классы.
- `KpInput` — подпись, ошибка `role=alert`, состояние invalid; обводка/фокус из дизайн-слоя.
- `KpModal` — нативный `<dialog>` с фокус-менеджментом и backdrop blur; закрытие по Esc и клику
  по подложке; `@close` обещает вернуть фокус.
- `KpToastHost` + `toast.ts` — обещание-очередь тостов вне форм, ~4.5 с.
- `KpConfirmHost` + `confirm.ts` — promise-диалог подтверждения вместо `confirm()`.
- `KpBadge` — тон из палитры (`badge-success|error|warning|ghost`).
- `KpTable` — обёртка со скроллом, липкие шапка и первая колонка (`.kp-table`), `tabindex="0"`
  для клавиатурной прокрутки.
- `KpPagination`, `KpEmptyState`, `KpSparkline`, `KpMetricCard`, `KpSidebar` — списки, пустые
  состояния, спарклайн, плитка метрики (число «своё» — `text-brand` ради единого акцента),
  меню по роли с иконками FontAwesome.

## Инварианты

- Нативные `alert/confirm/prompt` запрещены; только эти хосты.
- Иконки — FontAwesome (глифы и @font-face подключены в `main.ts` через TS-импорт).
- У каждого компонента есть спек (`*.spec.ts`): классы тона, текст, доступные состояния.

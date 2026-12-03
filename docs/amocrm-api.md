# amoCRM: что мы используем и что API отдаёт на самом деле

Документ описывает доступ конструктора КП к amoCRM. Написано по ответам боевого аккаунта
`skorozvon.amocrm.ru` (ключ из `stacks/kp.yml`, тот же, что у MCP-коннектора), а не по документации
amoCRM: сверка запросами делалась 3 декабря 2026 года, только чтение. Темы персональные данные здесь
нет — только номера полей и их названия.

Требования, из которых мы шли (ТЗ, этап 2, плюс то, что явно следует из дальнейшей аналитики):
карточка сделки, этап и сумма, ответственный, теги, отрасль/сегмент/источник, признак оплаты и
толчок «сделка изменилась».

## Доступ и правила

| | |
|---|---|
| Адрес | `https://<subdomain>/api/v4/…` (у нас `skorozvon.amocrm.ru`) |
| Ключ | `Authorization: Bearer $KP_AMOCRM_ACCESS_TOKEN`; скоупы токена: `crm`, `files`, `files_delete`, `notifications`, `push_notifications` |
| Частота | на 429 отвечаем паузой: ждём `Retry-After` секунд (заголовка нет — секунду) и повторяем, до трёх попыток. Отдельных заголовков с остатком лимита аккаунт не присылает — в ответе только `x-runtime-generated` |
| Запись | **ни одного POST/PUT/PATCH в CRM**: приложение только читает, боевую CRM трогают люди, не мы |
| Пачки | список id через `filter[id][0]=…&filter[id][1]=…`, берём по 50 за запрос |
| Обёртка | HAL: `{ "_embedded": { "leads": [...] }, "_links": {…}, "_page": 1, "_total_items": N }`. `_links` и `_page` нам не нужны, схема их отбрасывает |

## Эндпоинты: статус каждого — измерен

«200» ниже означает: GET с нашим ключом вернул 200 именно сегодня, ключи ответа выписаны из ответа.

| Метод и путь | Ответ | Что приходит | Где используется |
|---|---|---|---|
| `GET /api/v4/account` | 200 | `id`, `name`, `subdomain`, `language`, `created_at`, `currency`, `customers_products_enabled` | раздел интеграции: с каким аккаунтом говорим |
| `GET /api/v4/leads?filter[id][0]=…&with=tags` | 200 | `_embedded.leads[]`: `id`, `name`, `price`, `price_with_minor_units`, `price_type`, `responsible_user_id`, `status_id` (он же `stage_id`), `pipeline_id`, `created_at`, `updated_at`, `closed_at`, `is_deleted`, `account_id`, `updated_by`, `custom_fields_values[]`; у каждой сделки свой `_embedded.tags[]` | главный снимок сделки — `amoLeads` |
| `GET /api/v4/leads/{id}?with=catalog_elements` | 200 | одна сделка + `_embedded.catalog_elements[]` (позиции карточки из каталога) | резерв: сверка позиций КП с карточкой; сейчас не вызываем |
| `GET /api/v4/leads/pipelines` | 200 | `_total_items: 44`, `_embedded.pipelines[]`: `id`, `name`, `sort`, `is_default`, `statuses[]` кратко, `account_id` | имена воронок в реестре — `amoPipelines` |
| `GET /api/v4/leads/pipelines/{id}/statuses` | 200 | `_embedded.statuses[]` с ключами `id, name, sort, is_editable, pipeline_id, color, type, account_id, _links`. **`is_won`/`is_lost` отсутствуют** — ни у одного этапа ни в одной воронке | исход сделки — `amoStatuses` |
| `GET /api/v4/leads/custom_fields` | 200 | `_total_items: 115`, `_embedded.custom_fields[]`: `id`, `name`, `type` (`text`, `multitext`, `select`, `multiselect`, `catalog`, …), `code`, `sort`, `is_api_only`, `is_deletable`, `group_id`, `hidden`, `enums[]` (не у всех типов) | словарь полей — `amoFields`; оттуда же берём подписи значений мультивыбора |
| `GET /api/v4/leads/tags?query=…` | 200 | `_embedded.tags[]`: `id`, `name`, `color` | формат тегов; сами теги читаем из `_embedded.tags` сделки |
| `GET /api/v4/users?limit=250&page=N` | 200 | `_total_items: 82`, `_embedded.users[]`: `id`, `name`, `first_name`, `last_name`, `email` | ФИО ответственного — `amoUsers`. Фильтра по id здесь нет, поэтому грузим всех постранично и держим в памяти |
| `GET /api/v4/catalogs` | 200 | `_embedded.catalogs[]` (5 штук), у каждой `id`, `name`, `sort`, `can_add_elements`, `can_show_in_cards` | справочник каталогов (зарезервировано под позиции) |
| `GET /api/v4/catalogs/3083/elements?limit=1` | 200 | `_embedded.elements[]` — позиции каталога | резерв для «рейтинга позиций» |

### Чего в этом аккаунте нет (тоже измерено сегодня)

| Путь | Ответ | Вывод |
|---|---|---|
| `GET /api/v4/custom_fields`, `/api/v4/tags`, `/api/v4/statuses` | 404 `Cannot GET …` | поля, теги и этапы существуют только привязанными к сущности: `/api/v4/leads/custom_fields`, `/api/v4/leads/tags`, `/api/v4/leads/pipelines/{id}/statuses` |
| `GET /api/v4/api_info`, `/api/v4/api_info/webhooks` | 404 | список настроек и вебхуков оттуда не вычитать |
| `GET /api/v4/catalogs/3083/items` | 404 | правильно `…/elements` |
| `GET /api/v4/customers` | 400 `Error 426` | покупателями как сущностью аккаунт не пользуется |
| `GET /api/v4/customers/segments` | 422 `Customers disabled` | сегментов клиентов нет: берём поле «Сегмент» из карточки сделки |
| `GET /api/v4/push/subscriptions` | 404 на поддомене (на `api-b.amocrm.ru` — 401) | пуш-подписка этим ключом не заводится: настраивается в кабинете интеграции |

## Особенности данных, о которых документация молчит

1. **Числа приходят строками.** `price: "40000"` — норма, плюс `price_with_minor_units` (копейки) и
   `price_type`. Приведение держит `src/shape/shape.ts`: `"1"` и `"1 234,56"` становятся числом,
   мусор — дефолтом, а не исключением.
2. **Флагов этапа нет.** «Оплачено»/«Отказ» надо определять самим. Карта: постоянные id стандартных
   этапов (142 «Оплачено», 143 «Отказ») плюс совпадение названия; настраивается
   `KP_AMOCRM_WON_STATUS_IDS` и `KP_AMOCRM_LOST_STATUS_IDS`.
3. **Поля сделки — `custom_fields_values[]`**: `{field_id, field_name, values: [{value, enum_id?}]}`.
   `field_name` приходит всегда, `enum_id` — только у списков; мультивыбор даёт несколько `values[]`.
4. **Подписи значений живут в словаре поля** (`enums[]` у `/api/v4/leads/custom_fields`): у «Сферы»
   48 значений, у «Тариф (кор)» 6.
5. **Каталожные поля** (тип `catalog`, у нас «Тип продукта») приходят ссылкой на элемент каталога:
   текст названия надо добиравать через `/api/v4/catalogs/{id}/elements`.
6. **Даты — unix seconds** (`created_at`, `updated_at`, `closed_at`), `0` означает «не было».
7. **Сделка бывает удалена** (`is_deleted: 1`) или в корзине — снимок помечает это отдельной причиной.
8. **Отдельного глобального списка тегов нет** (404 выше): теги читаются из `_embedded.tags` сделки.
9. **Воронок 44, людей 82, полей сделки 115** — это те объёмы, которые кэшируются одним запросом.

## Полезные поля карточки сделки

id постоянные, названия могут править — вынесено в переменные окружения.

| id | Название | Тип | Зачем |
|---|---|---|---|
| 551377 | Сфера | multiselect, 48 значений | отрасль: доли по отраслям |
| 563613 | Сегмент | text | сегмент клиента (аналитика по сегментам) |
| 561079 | Первоисточник (вход) | multitext | откуда пришёл лид |
| 563795 | Тариф (кор) | select, 6 значений | тариф, на который выставлено КП |
| 561503, 562699 | Подпродукт | text | уточнение продукта |

Переменные: `KP_AMOCRM_SECTOR_FIELD`, `KP_AMOCRM_SEGMENT_FIELD`, `KP_AMOCRM_SOURCE_FIELD`.
Переименовали поле в CRM — поправили переменную, код не трогаем.

## Как это уложено в коде

| Часть | Файл | Правило |
|---|---|---|
| Плоские схемы-листья с приведением (`text`, `nullableText`, `number`, `int`, `maybeNumber`, `flag`, `list`, `clip`, `oneOf`, `jsonTree`, `shape`, `shaped`) | `src/shape/shape.ts` | приводят любое значение; дефолт вместо исключения |
| Схемы amoCRM (`amoLead`, `amoTag`, `amoStatus`, `amoPipeline`, `amoFieldDefinition`, `amoUser`, `amoAccount` и обёртки `amoLeads`, `amoStatuses`, `amoPipelines`, `amoFields`, `amoUsers`, `fieldValuesByName`, `leadPrice`) | `src/amocrm/amo-shape.ts` | структура ответа контролируется у нас: ниже лежит полный объект со строгими типами |
| Обмен, снимки, расписание | `src/amocrm/amocrm.service.ts` | `deal_sync` — одна строка на сделку; живой CRM только при `KP_AMOCRM_ENABLED=1` |
| Состояние интеграции и ручная кнопка | `src/amocrm/amocrm.controller.ts` | `GET /api/amocrm/status`, `POST /api/amocrm/sync` |
| Дверь событий | `src/amocrm/amocrm-webhook.controller.ts` | `POST /api/webhooks/amocrm`, заперта без `KP_AMOCRM_WEBHOOK_SECRET`; событию не верим — идём в CRM за состоянием |
| Тело КП с фронта | `src/proposals/dto/proposal.shape.ts`, `src/shape/shape.pipe.ts` | то же приведение для JSON браузера |
| Ответ на любую ошибку | `src/common/all-exceptions.filter.ts` | один JSON `{error, statusCode}`, без стека наружу |
| Проверки | `test/shape_check.mjs` (29), `test/amocrm_check.mjs` (24, подставной CRM), `test/robust_check.mjs` (24, пальба мусором) | живой CRM в проверках не участвует |

## Что требует ТЗ (этап 2 и ближайшее из аналитики) и чем закрыто

| Требование | Состояние |
|---|---|
| КП привязано к сделке, версии одной сделки собираются в группу | сделано раньше: ссылка разбирается, `dealId`/`dealKey`, `isLatest` |
| В реестре видно, чем живёт сделка: этап, сумма, ответственный, теги | **здесь**: таблица `deal_sync`, поле `deal` в `GET /api/proposals`, расхождение суммы `diff` |
| Понимать, оплачено ли КП (конверсия КП → оплата) | **здесь**: `outcome` = `paid` / `refused` / `in_work` / `unknown` по этапу; сама метрика конверсии — следующий шаг отчётов |
| Отрасль, сегмент и источник сделки для аналитики долей | **здесь**: `sector`, `segment`, `source` снимка; колонки реестра и отчёты — следующий шаг |
| Реагировать на изменение сделки быстрее часа | дверь событий есть, но ей нужен адрес наружу по HTTPS и регистрация в кабинете; сейчас — опрос раз в час |
| Аналитика «кто размечает»: менеджер, доля допов, «всего генераций» | считается по нашим записям, CRM не нужен; колонки и карточки — следующий шаг |
| Рейтинг позиций КП по продажам | требует каталожные поля и `_embedded.catalog_elements` (механизм описан выше); решение — считать по позициям самих КП, без привязки к каталогу, данных пока мало |
| Сверка с учётной системой («Монолит») | не тема amoCRM: доступа к API учётной системы нет |

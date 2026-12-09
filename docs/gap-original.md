# Сверка Vue-конструктора с оригиналом proposal-builder

Источник структуры: https://dbaturinskorozvon-boop.github.io/proposal-builder/ (index.html, app.js?v=26, datastore.js?v=6).
Дизайн — наш строгий концепт; структура и цифры — как в оригинале.
Статусы: «есть» — перенесено; «нет» — отсутствует; «сверх» — есть только у нас (не мешает идентичности).

## 1. Форма (126 контролов оригинала)

### Вкладка КОР-2

| Оригинал                                                   | У нас                          | Статус |
| ---------------------------------------------------------- | ------------------------------ | ------ |
| managerSelect                                              | meta.managerName               | есть   |
| clientName                                                 | meta.company                   | есть   |
| proposalDate                                               | meta.createdAt                 | есть   |
| validUntilDate                                             | meta.validUntil                | есть   |
| clientProblemSelect                                        | meta.clientProblem             | есть   |
| customProblemText                                          | meta.customProblem             | есть   |
| specialOfferSelect                                         | calc.selectedSpecialOffer      | есть   |
| tariffSelect                                               | calc.tariff                    | есть   |
| operatorsCount                                             | calc.operatorsCount            | есть   |
| periodSelect                                               | calc.period                    | есть   |
| pkgVisibleDaily / pkgVisible3 / pkgVisible6 / pkgVisible12 | —                              | нет    |
| startAmountInput / startAmountDescInput                    | —                              | нет    |
| minutesCount                                               | calc.minutesCount              | есть   |
| internodBillingSelect                                      | calc.internodBilling           | есть   |
| internodRateSelect                                         | calc.internodRate              | есть   |
| internodMavAttempts                                        | calc.internodMavAttempts       | есть   |
| internodCarousel                                           | calc.internodCarousel          | есть   |
| internodNumbers                                            | calc.internodNumbers           | есть   |
| internodCityNumber                                         | calc.internodCityNumber        | есть   |
| internodNumbersCount                                       | calc.internodNumbersCount      | есть   |
| aiAmdEnabled                                               | calc.aiAmdEnabled              | есть   |
| aiAmdNumbers                                               | calc.aiAmdNumbers              | есть   |
| aiAmdAttempts                                              | calc.aiAmdAttempts             | есть   |
| aiAmdPrice                                                 | calc.aiAmdPrice                | есть   |
| incomingNumbers                                            | calc.incomingNumbers           | есть   |
| atcSelect                                                  | calc.incomingAtcType           | есть   |
| atcCount                                                   | calc.atcCount                  | есть   |
| kor2AutoInformerToggle                                     | calc.showAutoInformer          | есть   |
| kor2AutoInformerContacts                                   | calc.autoInformerContacts      | есть   |
| kor2AutoInformerAnswerRate                                 | calc.autoInformerAnswerRate    | есть   |
| kor2AutoInformerDialogSeconds                              | calc.autoInformerDialogSeconds | есть   |
| kor2AutoInformerAsr                                        | calc.autoInformerAsr           | есть   |
| kor2AutoInformerTransfer                                   | calc.autoInformerTransfer      | есть   |
| kor2AutoInformerRecording                                  | calc.autoInformerRecording     | есть   |
| kor2TemplateRobotsToggle                                   | calc.showTemplateRobots        | есть   |
| kor2TemplateRobotContacts                                  | calc.templateRobotContacts     | есть   |
| kor2TemplateRobotsAnswerRate                               | —                              | нет    |
| kor2TemplateRobotsDialogSeconds                            | —                              | нет    |
| kor2TemplateRobotTelephony                                 | calc.templateRobotTelephony    | есть   |
| registrationStatus                                         | meta.registrationStatus        | есть   |
| partnersNeeded                                             | meta.partnersNeeded            | есть   |
| —                                                          | meta.dealUrl                   | сверх  |

### Вкладка Дискавери

| Оригинал                                                                                                                                                        | У нас                                   | Статус |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------ |
| discoveryManagerSelect                                                                                                                                          | —                                       | нет    |
| discoveryClientName                                                                                                                                             | —                                       | нет    |
| discoveryProposalDate                                                                                                                                           | —                                       | нет    |
| discoveryValidUntilDate                                                                                                                                         | —                                       | нет    |
| aiTrainerToggle                                                                                                                                                 | calc.selectedDiscovery (опция продукта) | есть   |
| aiTrainerTariff / aiTrainerPeriod                                                                                                                               | —                                       | нет    |
| discoveryTariffsToggle                                                                                                                                          | —                                       | нет    |
| classicRobotToggle                                                                                                                                              | опция продукта                          | есть   |
| classicRobotContacts                                                                                                                                            | —                                       | нет    |
| classicRobotAssembly                                                                                                                                            | —                                       | нет    |
| classicRobotContactsMaxOmni                                                                                                                                     | —                                       | нет    |
| classicRobotAssemblyMaxOmni                                                                                                                                     | —                                       | нет    |
| classicRobotContactsExtended                                                                                                                                    | —                                       | нет    |
| classicRobotAssemblyExtended                                                                                                                                    | —                                       | нет    |
| aiRobotToggle                                                                                                                                                   | опция продукта                          | есть   |
| aiRobotContacts / aiRobotAssembly / aiRobotContactsMaxOmni / aiRobotAssemblyMaxOmni / aiRobotContactsExtended / aiRobotAssemblyExtended                         | —                                       | нет    |
| hybridRobotToggle                                                                                                                                               | опция продукта                          | есть   |
| hybridRobotContacts / hybridRobotAssembly / hybridRobotContactsMaxOmni / hybridRobotAssemblyMaxOmni / hybridRobotContactsExtended / hybridRobotAssemblyExtended | —                                       | нет    |
| humanVoiceToggle                                                                                                                                                | опция продукта                          | есть   |
| humanVoiceContacts / humanVoiceAssembly / humanVoiceContactsMaxOmni / humanVoiceAssemblyMaxOmni / humanVoiceContactsExtended / humanVoiceAssemblyExtended       | —                                       | нет    |
| templateRobotsToggle                                                                                                                                            | calc.showTemplateRobots (общий)         | есть   |
| templateRobotContacts (discovery)                                                                                                                               | calc.templateRobotContacts (общий)      | есть   |
| templateRobotTelephony (discovery)                                                                                                                              | calc.templateRobotTelephony (общий)     | есть   |
| autoInformerToggle (discovery)                                                                                                                                  | calc.showAutoInformer (общий)           | есть   |
| autoInformerContacts (discovery)                                                                                                                                | calc.autoInformerContacts (общий)       | есть   |
| autoInformerAsr / autoInformerTransfer / autoInformerRecording (discovery)                                                                                      | есть (общие)                            | есть   |
| scoringToggle                                                                                                                                                   | фича «Скоринг баз контактов»            | есть   |
| scoringBaseSize                                                                                                                                                 | —                                       | нет    |
| scoringAttempts                                                                                                                                                 | —                                       | нет    |
| scoringMavPrice                                                                                                                                                 | —                                       | нет    |
| scoringMarkingPrice                                                                                                                                             | —                                       | нет    |
| scoringTelephonyRate                                                                                                                                            | —                                       | нет    |
| scoringAttemptDuration                                                                                                                                          | —                                       | нет    |
| scoringCutPercent                                                                                                                                               | —                                       | нет    |
| scoringNumberPrice                                                                                                                                              | —                                       | нет    |

### Вкладка Сервисные

| Оригинал                                                               | У нас                       | Статус |
| ---------------------------------------------------------------------- | --------------------------- | ------ |
| serviceManagerSelect                                                   | —                           | нет    |
| serviceClientName                                                      | —                           | нет    |
| serviceClientId                                                        | —                           | нет    |
| serviceProposalDate                                                    | —                           | нет    |
| serviceValidUntilDate                                                  | —                           | нет    |
| serviceTariffSelect                                                    | calc.tariff (общий)         | есть   |
| serviceOperatorsCount                                                  | calc.operatorsCount (общий) | есть   |
| servicePeriodSelect                                                    | calc.period (общий)         | есть   |
| svcPkgVisibleDaily / svcPkgVisible3 / svcPkgVisible6 / svcPkgVisible12 | —                           | нет    |
| serviceBonusDaily / serviceBonus3 / serviceBonus6 / serviceBonus12     | —                           | нет    |
| servicePriceDaily / servicePrice3 / servicePrice6 / servicePrice12     | —                           | нет    |
| serviceAiAmdToggle                                                     | calc.aiAmdEnabled (общий)   | есть   |
| serviceAiAmdMode                                                       | —                           | нет    |
| serviceAiAmdNumbers / serviceAiAmdAttempts / serviceAiAmdPrice         | есть (общие)                | есть   |
| serviceAiAmdInitiations / serviceAiAmdInitiationPrice                  | —                           | нет    |
| serviceProductsBannerToggle                                            | —                           | нет    |

## 2. Документ КП (блоки превью оригинала)

| Блок оригинала                                                                      | У нас                     | Статус |
| ----------------------------------------------------------------------------------- | ------------------------- | ------ |
| Шапка «по сервису Скорозвон» + дата                                                 | есть                      | есть   |
| Задача                                                                              | —                         | нет    |
| Тарификация AI-тренажера                                                            | —                         | нет    |
| Тарифы Скорозвон — оплата только за минуты (+ входит/условия/отдельно)              | карточки тарифов частично | нет    |
| Пакетная линейка классического робота                                               | —                         | нет    |
| Расчет (классический робот)                                                         | —                         | нет    |
| ИИ-робот + Расчет                                                                   | —                         | нет    |
| Гибридный робот + Расчет                                                            | —                         | нет    |
| AI-HumanVoice + Расчет                                                              | —                         | нет    |
| Расчет — шаблонные роботы                                                           | —                         | нет    |
| Расчет — автоинформатор                                                             | —                         | нет    |
| Скоринг баз контактов                                                               | —                         | нет    |
| Тарификация в сервисе                                                               | 01 Тарификация в сервисе  | есть   |
| Тарификация (сервисная)                                                             | —                         | нет    |
| Бонусы и спецусловия                                                                | —                         | нет    |
| Три простых шага, чтобы начать звонить                                              | —                         | нет    |
| Партнеры парсинга                                                                   | —                         | нет    |
| Срок действия предложения                                                           | —                         | нет    |
| AI-инструменты Скорозвона                                                           | —                         | нет    |
| Скорозвон — это облачный сервис для звонков (+Преимущества, +Использование сервиса) | —                         | нет    |
| Расширяйте возможности Скорозвона                                                   | —                         | нет    |
| Разбивка итогов и итог за период                                                    | есть                      | есть   |
| Футер документа                                                                     | есть (сверх концепта)     | сверх  |

## 3. Формулы цен (константы и ветки calculate())

| Оригинал                                                                   | У нас (src/shared/pricing.ts) | Статус |
| -------------------------------------------------------------------------- | ----------------------------- | ------ |
| EASY_START_DAILY_MONTHLY_PRICE 3600                                        | есть                          | есть   |
| INTERNOD_MAV_ATTEMPT_PRICE 0.7                                             | есть                          | есть   |
| KOR2_PRO_P3_PRICE_20_TO_39 2000 / 40_PLUS 1600                             | есть                          | есть   |
| KOR2_PRO_YEAR_PRICE_FROM_99_OPS 1600                                       | есть                          | есть   |
| AUTOINFORMER minuteRate 2.4 / asr 1.6 / transfer 0.25                      | есть                          | есть   |
| TEMPLATE_ROBOT_TRAFFIC_RATES own/internod                                  | есть                          | есть   |
| Тарифы по пользователям/периоду (catalog tariffs)                          | есть                          | есть   |
| Линейки минут (getMinutesPrice/getTelephonyPrice tiers)                    | есть                          | есть   |
| Промо KOR2 pro 3 мес (getKor2ProThreeMonthPromoPrice)                      | —                             | нет    |
| Классический робот: minute rates + service rates + markup                  | —                             | нет    |
| ИИ/гибридный/HumanVoice: assembly + minute rates + maxOmni/extended        | —                             | нет    |
| AI-тренажер: period price по tariff/period                                 | —                             | нет    |
| Скоринг: base size, attempts, mav/markup prices, cut percent, number price | —                             | нет    |
| Сервис: user price overrides по периодам (serviceUserPriceFor)             | —                             | нет    |
| Сервис: бонусы по периодам (serviceBonus*)                                 | —                             | нет    |
| startAmount (стартовый взнос в итог?)                                      | —                             | нет    |
| pkgVisible*: влияние на документ (не на цену)                              | —                             | нет    |

Правило закрытия: все строки «нет» закрываются в задачах t2/t3; матрица тестов сверяет итоги до рубля.

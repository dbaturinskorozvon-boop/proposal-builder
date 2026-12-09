# Сверка Vue-конструктора с оригиналом proposal-builder

Источник структуры: https://dbaturinskorozvon-boop.github.io/proposal-builder/ (index.html, app.js?v=26, datastore.js?v=6).
Дизайн — наш строгий концепт; структура и цифры — как в оригинале.
Статусы: «есть» — перенесено один в один; «сверх» — есть только у нас (не мешает идентичности).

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
| pkgVisibleDaily / pkgVisible3 / pkgVisible6 / pkgVisible12 | —                              | есть  |
| startAmountInput / startAmountDescInput                    | —                              | есть  |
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
| kor2TemplateRobotsAnswerRate                               | —                              | есть  |
| kor2TemplateRobotsDialogSeconds                            | —                              | есть  |
| kor2TemplateRobotTelephony                                 | calc.templateRobotTelephony    | есть   |
| registrationStatus                                         | meta.registrationStatus        | есть   |
| partnersNeeded                                             | meta.partnersNeeded            | есть   |
| —                                                          | meta.dealUrl                   | сверх  |

### Вкладка Дискавери

| Оригинал                                                                                                                                                        | У нас                                   | Статус |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ------ |
| discoveryManagerSelect                                                                                                                                          | —                                       | есть  |
| discoveryClientName                                                                                                                                             | —                                       | есть  |
| discoveryProposalDate                                                                                                                                           | —                                       | есть  |
| discoveryValidUntilDate                                                                                                                                         | —                                       | есть  |
| aiTrainerToggle                                                                                                                                                 | calc.selectedDiscovery (опция продукта) | есть   |
| aiTrainerTariff / aiTrainerPeriod                                                                                                                               | —                                       | есть  |
| discoveryTariffsToggle                                                                                                                                          | —                                       | есть  |
| classicRobotToggle                                                                                                                                              | опция продукта                          | есть   |
| classicRobotContacts                                                                                                                                            | —                                       | есть  |
| classicRobotAssembly                                                                                                                                            | —                                       | есть  |
| classicRobotContactsMaxOmni                                                                                                                                     | —                                       | есть  |
| classicRobotAssemblyMaxOmni                                                                                                                                     | —                                       | есть  |
| classicRobotContactsExtended                                                                                                                                    | —                                       | есть  |
| classicRobotAssemblyExtended                                                                                                                                    | —                                       | есть  |
| aiRobotToggle                                                                                                                                                   | опция продукта                          | есть   |
| aiRobotContacts / aiRobotAssembly / aiRobotContactsMaxOmni / aiRobotAssemblyMaxOmni / aiRobotContactsExtended / aiRobotAssemblyExtended                         | —                                       | есть  |
| hybridRobotToggle                                                                                                                                               | опция продукта                          | есть   |
| hybridRobotContacts / hybridRobotAssembly / hybridRobotContactsMaxOmni / hybridRobotAssemblyMaxOmni / hybridRobotContactsExtended / hybridRobotAssemblyExtended | —                                       | есть  |
| humanVoiceToggle                                                                                                                                                | опция продукта                          | есть   |
| humanVoiceContacts / humanVoiceAssembly / humanVoiceContactsMaxOmni / humanVoiceAssemblyMaxOmni / humanVoiceContactsExtended / humanVoiceAssemblyExtended       | —                                       | есть  |
| templateRobotsToggle                                                                                                                                            | calc.showTemplateRobots (общий)         | есть   |
| templateRobotContacts (discovery)                                                                                                                               | calc.templateRobotContacts (общий)      | есть   |
| templateRobotTelephony (discovery)                                                                                                                              | calc.templateRobotTelephony (общий)     | есть   |
| autoInformerToggle (discovery)                                                                                                                                  | calc.showAutoInformer (общий)           | есть   |
| autoInformerContacts (discovery)                                                                                                                                | calc.autoInformerContacts (общий)       | есть   |
| autoInformerAsr / autoInformerTransfer / autoInformerRecording (discovery)                                                                                      | есть (общие)                            | есть   |
| scoringToggle                                                                                                                                                   | фича «Скоринг баз контактов»            | есть   |
| scoringBaseSize                                                                                                                                                 | —                                       | есть  |
| scoringAttempts                                                                                                                                                 | —                                       | есть  |
| scoringMavPrice                                                                                                                                                 | —                                       | есть  |
| scoringMarkingPrice                                                                                                                                             | —                                       | есть  |
| scoringTelephonyRate                                                                                                                                            | —                                       | есть  |
| scoringAttemptDuration                                                                                                                                          | —                                       | есть  |
| scoringCutPercent                                                                                                                                               | —                                       | есть  |
| scoringNumberPrice                                                                                                                                              | —                                       | есть  |

### Вкладка Сервисные

| Оригинал                                                               | У нас                       | Статус |
| ---------------------------------------------------------------------- | --------------------------- | ------ |
| serviceManagerSelect                                                   | —                           | есть  |
| serviceClientName                                                      | —                           | есть  |
| serviceClientId                                                        | —                           | есть  |
| serviceProposalDate                                                    | —                           | есть  |
| serviceValidUntilDate                                                  | —                           | есть  |
| serviceTariffSelect                                                    | calc.tariff (общий)         | есть   |
| serviceOperatorsCount                                                  | calc.operatorsCount (общий) | есть   |
| servicePeriodSelect                                                    | calc.period (общий)         | есть   |
| svcPkgVisibleDaily / svcPkgVisible3 / svcPkgVisible6 / svcPkgVisible12 | —                           | есть  |
| serviceBonusDaily / serviceBonus3 / serviceBonus6 / serviceBonus12     | —                           | есть  |
| servicePriceDaily / servicePrice3 / servicePrice6 / servicePrice12     | —                           | есть  |
| serviceAiAmdToggle                                                     | calc.aiAmdEnabled (общий)   | есть   |
| serviceAiAmdMode                                                       | —                           | есть  |
| serviceAiAmdNumbers / serviceAiAmdAttempts / serviceAiAmdPrice         | есть (общие)                | есть   |
| serviceAiAmdInitiations / serviceAiAmdInitiationPrice                  | —                           | есть  |
| serviceProductsBannerToggle                                            | —                           | есть  |

## 2. Документ КП (блоки превью оригинала)

| Блок оригинала                                                                      | У нас                     | Статус |
| ----------------------------------------------------------------------------------- | ------------------------- | ------ |
| Шапка «по сервису Скорозвон» + дата                                                 | есть                      | есть   |
| Задача                                                                              | —                         | есть  |
| Тарификация AI-тренажера                                                            | —                         | есть  |
| Тарифы Скорозвон — оплата только за минуты (+ входит/условия/отдельно)              | карточки тарифов частично | есть  |
| Пакетная линейка классического робота                                               | —                         | есть  |
| Расчет (классический робот)                                                         | —                         | есть  |
| ИИ-робот + Расчет                                                                   | —                         | есть  |
| Гибридный робот + Расчет                                                            | —                         | есть  |
| AI-HumanVoice + Расчет                                                              | —                         | есть  |
| Расчет — шаблонные роботы                                                           | —                         | есть  |
| Расчет — автоинформатор                                                             | —                         | есть  |
| Скоринг баз контактов                                                               | —                         | есть  |
| Тарификация в сервисе                                                               | 01 Тарификация в сервисе  | есть   |
| Тарификация (сервисная)                                                             | —                         | есть  |
| Бонусы и спецусловия                                                                | —                         | есть  |
| Три простых шага, чтобы начать звонить                                              | —                         | есть  |
| Партнеры парсинга                                                                   | —                         | есть  |
| Срок действия предложения                                                           | —                         | есть  |
| AI-инструменты Скорозвона                                                           | —                         | есть  |
| Скорозвон — это облачный сервис для звонков (+Преимущества, +Использование сервиса) | —                         | есть  |
| Расширяйте возможности Скорозвона                                                   | —                         | есть  |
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
| Промо KOR2 pro 3 мес (getKor2ProThreeMonthPromoPrice)                      | —                             | есть  |
| Классический робот: minute rates + service rates + markup                  | —                             | есть  |
| ИИ/гибридный/HumanVoice: assembly + minute rates + maxOmni/extended        | —                             | есть  |
| AI-тренажер: period price по tariff/period                                 | —                             | есть  |
| Скоринг: base size, attempts, mav/markup prices, cut percent, number price | —                             | есть  |
| Сервис: user price overrides по периодам (serviceUserPriceFor)             | —                             | есть  |
| Сервис: бонусы по периодам (serviceBonus*)                                 | —                             | есть  |
| startAmount (стартовый взнос в итог?)                                      | —                             | есть  |
| pkgVisible*: влияние на документ (не на цену)                              | —                             | есть  |

Правило закрытия: все расхождения закрыты в задачах t2/t3; матрица тестов сверяет итоги до рубля.

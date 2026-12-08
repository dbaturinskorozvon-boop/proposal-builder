import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from "typeorm";

/** Одна генерация КП. Сколько раз пересобрали для одного клиента — столько строк, версии в family. */
@Entity("proposals")
@Index(["dayLocal"])
@Index(["managerId"])
@Index(["isLatest"])
@Index(["dealKey"])
@Index(["dealId"])
@Index(["departmentKey"])
@Index(["companyNorm"])
@Index(["userId"])
@Index(["createdAt"])
export class Proposal {
  /** id присылает конструктор; если его нет — заводим свой */
  @PrimaryColumn({ type: "text" })
  id: string;

  /** ISO UTC */
  @Column({ name: "created_at", type: "text" })
  createdAt: string;

  /** YYYY-MM-DD по Тюмени: периоды в отчётах считают по местному дню */
  @Column({ name: "day_local", type: "text" })
  dayLocal: string;

  @Column({ type: "simple-enum", enum: ["draft", "issued"], default: "issued" })
  status: "draft" | "issued";

  @Column({ name: "manager_id", type: "text", nullable: true })
  managerId: string | null;

  @Column({ name: "manager_name", type: "text", nullable: true })
  managerName: string | null;

  /** направление и список направлений менеджера на момент создания — снэпшот, чтобы права не поплыли после перевода */
  @Column({ name: "department_key", type: "text", nullable: true })
  departmentKey: string | null;

  @Column({ name: "manager_departments", type: "text", nullable: true })
  managerDepartments: string | null;

  /** РОПы, которые вели отдел на момент создания (ТЗ 3.4): [{id, fullName}] или null — снэпшот, не ссылка */
  @Column({ name: "rop_snapshot", type: "text", nullable: true })
  ropSnapshot: string | null;

  @Column({ type: "text", nullable: true })
  company: string | null;

  /**
   * Регистр для SQLite: lower() в SQLite не трогает кириллицу, поэтому поиск по названию
   * работает по отдельной колонке, которую нормализует JS при записи.
   */
  @Column({ name: "company_norm", type: "text", nullable: true })
  companyNorm: string | null;

  /** то же для сквозного поиска (компания + менеджер + состав) */
  @Column({ name: "search_norm", type: "text", nullable: true })
  searchNorm: string | null;

  @Column({ name: "proposal_type", type: "text", nullable: true })
  proposalType: string | null;

  /** ссылка на сделку amoCRM и её числовой id — по ним отличаем «тот же клиент», а не по имени */
  @Column({ name: "deal_url", type: "text", nullable: true })
  dealUrl: string | null;

  @Column({ name: "deal_id", type: "integer", nullable: true })
  dealId: number | null;

  /** сделка для группировки версий: deal:<ID> либо co:<компания> */
  @Column({ name: "deal_key", type: "text", nullable: true })
  dealKey: string | null;

  @Column({ name: "version_number", type: "integer", default: 1 })
  versionNumber: number;

  @Column({ name: "is_latest", type: "integer", default: 1 })
  isLatest: number;

  /** суммы снэпшотом: посчитано по тому прайсу, по которому считали, а не по нынешнему */
  @Column({ name: "product_total", type: "real", default: 0 })
  productTotal: number;

  @Column({ name: "extras_total", type: "real", default: 0 })
  extrasTotal: number;

  @Column({ type: "real", default: 0 })
  total: number;

  /** сколько позиций допов в составе (по составу, не по ценам) */
  @Column({ name: "addons_count", type: "integer", nullable: true })
  addonsCount: number | null;

  @Column({ name: "discount_amount", type: "real", default: 0 })
  discountAmount: number;

  /** sha справочника data.json, по которому считали */
  @Column({ name: "price_version", type: "text", nullable: true })
  priceVersion: string | null;

  /**
   * Что прислал конструктор (продукт/допы/итог/скидка) — JSON для сверки с серверным пересчётом
   * (ТЗ 3.4): суммы в строке выше серверные, а здесь лежит версия клиента, чтобы расхождение
   * было видно, а не потеряно. null — клиент чисел не присылал или они совпали.
   */
  @Column({ name: "client_totals", type: "text", nullable: true })
  clientTotals: string | null;

  /** состав именами (тариф, операторы, допы) — без пересчёта цен */
  @Column({ type: "text", nullable: true })
  composition: string | null;

  @Column({ name: "items_json", type: "text", nullable: true })
  itemsJson: string | null;

  /** снимок расчёта конструктора: карточка КП и пересборка формы по сохранённому КП (ТЗ 3.6) */
  @Column({ name: "calc_json", type: "text", nullable: true })
  calcJson: string | null;

  @Column({ type: "text", nullable: true })
  source: string | null;

  @Column({ type: "text", nullable: true })
  ip: string | null;

  /** нормализацию считаем один раз при вставке: искать приходится по кириллице, а lower() в SQLite её не опускает */
  @BeforeInsert()
  normalizeSearch(): void {
    this.companyNorm =
      String(this.company || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/[«»"]/g, "") || null;
    this.searchNorm =
      [this.company, this.managerName, this.composition, this.dealUrl, this.id]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .slice(0, 4000) || null;
  }

  /**
   * кто записал из вошедших (менеджер/РОП); null — запись из конструктора без входа.
   * Менеджер и РОП видят свои строки по этой колонке (scope.ts), поэтому индекс обязательный.
   */
  @Column({ name: "user_id", type: "integer", nullable: true })
  userId: number | null;
}

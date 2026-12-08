import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * Позиция состава КП — нормализованная строка реестра (ТЗ 3.4, 3.6). JSON-столбец items_json
 * удобен для записи, но не индексируется: пересчёт по прайсу, рейтинг позиций и повторное открытие
 * формы вынуждены были бы разбирать его для каждой строки. Здесь — те же строки, но с ключами для
 * выборок: proposal_id (состав конкретной КП), ref (группировка позиций для рейтинга),
 * category (доп-услуги отдельно от продукта).
 */
@Entity("proposal_items")
@Index(["ref"])
@Index(["category"])
@Index(["proposalId"])
@Index(["createdAt", "ref"])
export class ProposalItem {
  @PrimaryGeneratedColumn()
  id: number;

  /** КП, к которому относится позиция; удаляется вместе с ней */
  @Column({ name: "proposal_id", type: "text" })
  proposalId: string;

  /** ссылка на прайс: "operatorLicense.pro", "feature.auto_redial", "discovery:product/option"; null — цена задана вручную */
  @Column({ type: "text", nullable: true })
  ref: string | null;

  /** имя позиции так, как она показана в КП */
  @Column({ type: "text" })
  name: string;

  @Column({ type: "simple-enum", enum: ["product", "addon"] })
  category: "product" | "addon";

  /** сумма позиции в месяц (уже с количеством); вклад в итог = monthly * period_months + one_time */
  @Column({ type: "real", default: 0 })
  monthly: number;

  /** разовая сумма позиции */
  @Column({ name: "one_time", type: "real", default: 0 })
  oneTime: number;

  /** количество (операторы, номера…) — для отчётов, на сумму не влияет */
  @Column({ type: "integer", default: 1 })
  qty: number;

  /** горизонт расчёта в месяцах */
  @Column({ name: "period_months", type: "integer", default: 1 })
  periodMonths: number;

  /**
   * время создания КП — продублировано, чтобы выборки состава за период не джойнили реестр;
   * парный индекс (created_at, ref) закрывает рейтинг позиций за период без сортировки.
   */
  @Column({ name: "created_at", type: "text" })
  createdAt: string;
}

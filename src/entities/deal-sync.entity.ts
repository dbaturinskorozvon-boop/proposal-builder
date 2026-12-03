import { Column, Entity, Index, PrimaryColumn } from "typeorm";

/**
 * Снимок сделки из amoCRM: что по ней сейчас в CRM. Отделяем от строк реестра нарочно —
 * по одной сделке может быть несколько КП (версии), а этап у неё один и меняется со временем.
 * Строка одна на сделку, история этапов не ведётся: нужна текущая картина, а не архив.
 */
@Entity("deal_sync")
export class DealSync {
  /** номер сделки из ссылки; храним текстом — amoCRM отдаёт id, которые не хочется ловать числом */
  @PrimaryColumn({ name: "deal_id", type: "text" })
  dealId!: string;

  @Column({ name: "pipeline_id", type: "integer", nullable: true })
  pipelineId!: number | null;

  @Column({ name: "pipeline_name", type: "text", nullable: true })
  pipelineName!: string | null;

  @Column({ name: "stage_id", type: "integer", nullable: true })
  stageId!: number | null;

  @Column({ name: "stage_name", type: "text", nullable: true })
  stageName!: string | null;

  /** чем закончилась сделка: paid — успешный этап, refused — провал, in_work — идёт, unknown — не поняли */
  @Index()
  @Column({ name: "outcome", type: "text", default: "unknown" })
  outcome!: string;

  /** сумма в сделке: с ней сверяем сумму КП — расхождение и есть «менеджер снизил/поднял» */
  @Column({ name: "price", type: "real", default: 0 })
  price!: number;

  @Column({ name: "responsible_name", type: "text", nullable: true })
  responsibleName!: string | null;

  /** поле «Сфера» из карточки сделки — им размечаем доли по отраслям */
  @Column({ name: "sector", type: "text", nullable: true })
  sector!: string | null;

  /** поле «Сегмент» — ТЗ просит аналитику по сегментам */
  @Column({ name: "segment", type: "text", nullable: true })
  segment!: string | null;

  /** поле «Первоисточник (вход)» — откуда пришёл лид */
  @Column({ name: "source", type: "text", nullable: true })
  source!: string | null;

  @Column({ name: "tags", type: "text", nullable: true })
  tags!: string | null;

  /** когда сделку меняли в CRM (unix seconds) — по нему видно, что снимок отстал */
  @Column({ name: "deal_updated_at", type: "integer", nullable: true })
  dealUpdatedAt!: number | null;

  @Column({ name: "synced_at", type: "text" })
  syncedAt!: string;

  /** чем ответил CRM, если сделка не получена (404, нет прав) — чтобы человек видел причину */
  @Column({ name: "error", type: "text", nullable: true })
  error!: string | null;
}

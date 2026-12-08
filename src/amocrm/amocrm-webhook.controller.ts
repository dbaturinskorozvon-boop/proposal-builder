import { Body, Controller, Headers, HttpCode, Post, ServiceUnavailableException } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { AmocrmService } from "./amocrm.service";
import { ShapePipe } from "../shape/shape.pipe";
import { clip, shape } from "../shared/shape";

/**
 * Событие amoCRM. Номер сделки в разных версиях API гуляет по полям id / entity_id / object_id,
 * а тип пишется то type, то entity_type — схема собирает всё в один полный объект, и дальше мы
 * работаем со строками, а не с «может быть любым».
 */
const webhookEvent = shape({
  type: clip(40, ""),
  entity_type: clip(40, ""),
  id: clip(40, ""),
  entity_id: clip(40, ""),
  object_id: clip(40, ""),
});
type WebhookEvent = { type: string; entity_type: string; id: string; entity_id: string; object_id: string };

/** номера сделки из события; нас интересуют только сделки (нас на них и подписывают) */
const dealIdsOf = (event: WebhookEvent): string[] => {
  const type = (event.type || event.entity_type).toLowerCase();
  if (type && !/^leads?$/.test(type)) return [];
  return [...new Set([event.id, event.entity_id, event.object_id].filter((id) => /^\d+$/.test(id)))];
};

/**
 * Приём событий amoCRM (вебхук интеграции). Наружу торчит только эта дверь, и только если задан
 * секрет KP_AMOCRM_WEBHOOK_SECRET: без него — 503, «вебхук не настроен», чтобы открытым адресом
 * никто не разбудил синхронизацию.
 *
 * Телу мы не верим: событие — повод сходить в CRM за настоящим состоянием сделки. Отвечаем 200
 * всегда (кроме неверного секрета), иначе amoCRM будет долбить повторами.
 */
@Controller("api/webhooks")
export class AmocrmWebhookController {
  constructor(
    private readonly amocrm: AmocrmService,
    private readonly audit: AuditService,
  ) {}

  @Post("amocrm")
  @HttpCode(200)
  async receive(
    @Headers("x-kp-webhook-secret") secret: string | undefined,
    @Body(new ShapePipe(webhookEvent)) event: WebhookEvent,
  ) {
    const expected = process.env.KP_AMOCRM_WEBHOOK_SECRET;
    if (!expected) throw new ServiceUnavailableException("Вебхук не настроен: нет KP_AMOCRM_WEBHOOK_SECRET");
    if (!secret || secret !== expected) throw new ServiceUnavailableException("Секрет вебхука не подошёл");

    const ids = dealIdsOf(event);
    if (!ids.length) {
      await this.audit.write(
        null,
        "amocrm.webhook_ignored",
        { type: event.type || event.entity_type || null, id: event.id || event.entity_id || null },
        null,
      );
      return { ok: true, ignored: true };
    }
    const result = await this.amocrm.sync(ids);
    await this.audit.write(null, "amocrm.webhook", { dealIds: ids, ...result }, null);
    return { ok: true, ...result };
  }
}

import { Body, Controller, Headers, HttpCode, Post, ServiceUnavailableException } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { AmocrmService } from "./amocrm.service";

/** номера сделки в теле amoCRM гуляют по разным полям — берём все подходящие */
const dealIdsOf = (payload: any): string[] => {
  const candidates = [payload?.entity_id, payload?.id, payload?.data?.id, payload?.object_id, payload?.model?.id];
  const type = String(payload?.type ?? payload?.entity_type ?? "").toLowerCase();
  if (type && !/^leads?$/.test(type)) return [];
  return [
    ...new Set(candidates.map((v) => (v === undefined || v === null ? "" : String(v))).filter((v) => /^\d+$/.test(v))),
  ];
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
  async receive(@Headers("x-kp-webhook-secret") secret: string | undefined, @Body() body: any) {
    const expected = process.env.KP_AMOCRM_WEBHOOK_SECRET;
    if (!expected) throw new ServiceUnavailableException("Вебхук не настроен: нет KP_AMOCRM_WEBHOOK_SECRET");
    if (!secret || secret !== expected) throw new ServiceUnavailableException("Секрет вебхука не подошёл");

    const ids = dealIdsOf(body);
    if (!ids.length) {
      await this.audit.write(null, "amocrm.webhook_ignored", { type: body?.type ?? null, id: body?.id ?? null }, null);
      return { ok: true, ignored: true };
    }
    const result = await this.amocrm.sync(ids);
    await this.audit.write(null, "amocrm.webhook", { dealIds: ids, ...result }, null);
    return { ok: true, ...result };
  }
}

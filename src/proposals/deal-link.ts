/**
 * Ссылка на сделку amoCRM — обязательное поле (ТЗ 3.3): по номеру сделки реестр отличает
 * одну сделку от другой, поэтому подойти может только ссылка рабочего аккаунта, а не любой
 * текст с цифрами. Белый список поддоменов — переменная `KP_AMOCRM_HOSTS` через запятую;
 * по умолчанию — рабочий аккаунт skorozvon.
 *
 * Это единственный источник правила: сверяется сервер, а конструктор подсказывает тот же
 * образец и те же домены, получив их из `GET /api/config`.
 */
export const AMOCRM_HOSTS: string[] = (process.env.KP_AMOCRM_HOSTS || "skorozvon.amocrm.ru")
  .split(",")
  .map((host) => host.trim().toLowerCase())
  .filter(Boolean);

/** формы ссылки, которые amoCRM отдаёт для сделки: карточка, детальная, старый sale */
const PATH_PATTERNS = [/^\/leads?\/detail\/(\d+)\/?$/i, /^\/leads?\/card\/(\d+)\/?$/i, /^\/sale\/(\d+)\/?$/i];

export interface DealLink {
  url: string;
  dealId: number;
}

export const linkExample = (): string => `https://${AMOCRM_HOSTS[0] || "аккаунт.amocrm.ru"}/leads/detail/123456`;

export const DEAL_LINK_ERROR = `Нужна ссылка на сделку в amoCRM вида ${linkExample()}: скопируйте адрес из карточки сделки — по нему реестр понимает, какая это сделка.`;

/** null — ссылка не подошла; причину объясняет DEAL_LINK_ERROR */
export function parseDealLink(raw: unknown): DealLink | null {
  const url = String(raw === null || raw === undefined ? "" : raw).trim();
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }

  // http оставляем за бортом намеренно: ссылка уходит в письмо и в мессенджер
  if (parsed.protocol !== "https:") return null;
  if (!AMOCRM_HOSTS.includes(parsed.hostname.toLowerCase())) return null;

  for (const pattern of PATH_PATTERNS) {
    const found = parsed.pathname.match(pattern);
    if (found) {
      const dealId = Number(found[1]);
      // 1e20 из «кривой» ссылки не должен уезжать в базу искажённым номером сделки
      if (!Number.isSafeInteger(dealId)) return null;
      return { url, dealId };
    }
  }
  return null;
}

/** что отдаём конструктору, чтобы подсказка и проверка не разъезжались с серверной */
export function dealLinkRule() {
  return { hosts: AMOCRM_HOSTS, example: linkExample(), error: DEAL_LINK_ERROR };
}

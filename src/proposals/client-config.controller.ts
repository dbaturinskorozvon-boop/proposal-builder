import { Controller, Get } from "@nestjs/common";
import { CatalogService } from "../catalog/catalog.service";
import { dealLinkRule } from "./deal-link";

/**
 * То, что конструктор должен говорить теми же словами, что и сервер: образец ссылки на сделку,
 * белые поддомены amoCRM и версия прайса, по которой считается КП (её пишем в реестр, чтобы
 * через полгода было видно, по какому справочнику считали).
 *
 * Ответ открытый — секретов в нём нет; но в реестр по-прежнему пускает только сессию.
 * Модуль `proposals` подключен раньше страниц: у PagesController есть перехватывающий маршрут.
 */
@Controller("api")
export class ClientConfigController {
  constructor(private readonly catalog: CatalogService) {}

  @Get("config")
  async config() {
    const rule = dealLinkRule();
    const doc = await this.catalog.current();
    return { hosts: rule.hosts, example: rule.example, error: rule.error, priceVersion: doc.sha.slice(0, 12) };
  }
}

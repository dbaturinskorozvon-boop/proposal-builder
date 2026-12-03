import { extname, join } from "path";
import { readdirSync, readFileSync } from "fs";
import type { INestApplication } from "@nestjs/common";
import hbs from "hbs";
import { dateTime, money, pluralRu } from "../common/format";

/**
 * Шаблонизатор — штатный для Nest: `view engine` Express + `hbs` (Handlebars), как в разделе
 * «Render views» документации. Разметка лежит в `views/` рядом с `src/`:
 *
 *   views/partials/<имя>.hbs    части, вызываемые из любого шаблона как {{> имя}} — тот же смысл,
 *                               что get_template_part() в WordPress: каркас страницы, фильтр
 *                               направления, пустое состояние раздела
 *   views/sections/<id>.hbs     разделы админки, каждый начинается с {{#> layout}} … {{/layout}}
 *   views/login.hbs             экран входа (свой документ: админного каркаса в нём нет)
 *   views/error.hbs             «такой страницы нет»
 *
 * Сборки нет: шаблон — обычный HTML с подстановкой. Файлы перечитываются по дате правки, поэтому
 * цикл «поправили файл — перегрузили вкладку — увидели» не требует перезапуска приложения.
 */

/** `res.render("sections/managers", …)` найдёт views/sections/managers.hbs */
export const VIEW_EXTENSION = "hbs";

let helpersReady = false;

function registerHelpers(): void {
  if (helpersReady) return;
  helpersReady = true;

  hbs.handlebars.registerHelper("money", money);
  hbs.handlebars.registerHelper("plural", (n: unknown, one: string, few: string, many: string) =>
    pluralRu(Number(n), [one, few, many]),
  );
  hbs.handlebars.registerHelper("dateTime", dateTime);
  /** JSON в <script>: закрывающий тег экранируем, иначе содержимое справочника сломало бы страницу */
  hbs.handlebars.registerHelper(
    "json",
    (value: unknown) => new hbs.handlebars.SafeString(JSON.stringify(value ?? null).replace(/</g, "\\u003c")),
  );
}

/**
 * Части регистрируются перед каждым ответом: каталог маленький, а содержимое Handlebars держит
 * в памяти, и без этого правка каркаса не была бы видна до перезапуска.
 */
function registerPartials(viewsDir: string): void {
  const dir = join(viewsDir, "partials");
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || extname(entry.name) !== `.${VIEW_EXTENSION}`) continue;
    const name = entry.name.slice(0, -extname(entry.name).length);
    hbs.handlebars.registerPartial(name, readFileSync(join(dir, entry.name), "utf8"));
  }
}

/** Подключить движок к приложению: вызывается до listen, права на разделы решает контроллер. */
export function configureViewEngine(app: INestApplication, root: string): void {
  const express = app.getHttpAdapter().getInstance(); // обычный Express: движок подключается штатно
  const viewsDir = join(root, "views");

  registerHelpers();
  registerPartials(viewsDir);

  express.set("views", viewsDir);
  express.set("view engine", VIEW_EXTENSION);
  express.engine(
    VIEW_EXTENSION,
    (file: string, options: Record<string, unknown>, callback: (error: Error | null, html?: string) => void) => {
      try {
        registerPartials(viewsDir);
        hbs.__express(file, options, callback);
      } catch (error) {
        callback(error as Error);
      }
    },
  );
}

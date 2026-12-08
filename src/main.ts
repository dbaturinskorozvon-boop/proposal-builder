import "reflect-metadata";
import "./common/load-env";
import express from "express";
import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { AllExceptionsFilter } from "./common/all-exceptions.filter";
import { PROJECT_ROOT } from "./project-root";
import { configureViewEngine } from "./views/view-engine";
import { join } from "path";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });

  // nginx проксирует на нас: trust proxy заставляет request.ip брать адрес клиента из X-Forwarded-For
  // (в Express request.ip — только чтение, назначить его нельзя, достаточно одного флага)
  const expressApp: any = app.getHttpAdapter().getInstance();
  expressApp.set("trust proxy", 1);

  // проверяем тело запроса на входе: битое поле не должно долетать до сервиса
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: false, forbidNonWhitelisted: false }));
  // любая ошибка наружу — один JSON с человеческим текстом: ни стека, ни HTML, ни «500 без слов»
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  // страницы отдаёт это же приложение, разметка — шаблонами из views/ (hbs, api/src/views)
  configureViewEngine(app, PROJECT_ROOT);

  // Vue-приложение (public/vue): ассеты на /admin-vue/assets, index — контроллером;
  // index: false, чтобы статика не подменяла index.html до того, как контроллер его отдаст;
  // хэшированные ассеты живут год (immutable), а index.html всегда свежий (no-store в контроллере)
  expressApp.use(
    "/admin-vue/assets",
    express.static(join(PROJECT_ROOT, "public", "vue", "assets"), { immutable: true, maxAge: "365d" }),
  );
  expressApp.use("/admin-vue", express.static(join(PROJECT_ROOT, "public", "vue"), { index: false }));

  const port = Number(process.env.PORT || 8080);
  await app.listen(port, "0.0.0.0");
  new Logger("kp-api").log(`слушает :${port}, база ${process.env.KP_DB_PATH || "api/data/kp.sqlite"}`);
}

void bootstrap();

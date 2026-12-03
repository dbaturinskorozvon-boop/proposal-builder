import "reflect-metadata";
import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: false });

  // nginx проксирует на нас: trust proxy заставляет request.ip брать адрес клиента из X-Forwarded-For
  // (в Express request.ip — только чтение, назначить его нельзя, достаточно одного флага)
  const expressApp: any = app.getHttpAdapter().getInstance();
  expressApp.set("trust proxy", 1);

  // проверяем тело запроса на входе: битое поле не должно долетать до сервиса
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: false, forbidNonWhitelisted: false }));
  app.enableShutdownHooks();

  const port = Number(process.env.PORT || 8080);
  await app.listen(port, "0.0.0.0");
  new Logger("kp-api").log(`слушает :${port}, база ${process.env.KP_DB_PATH || "…/kp/data/kp.sqlite"}`);
}

void bootstrap();

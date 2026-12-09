import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Response } from "express";

/**
 * Любая ошибка наружу — один и тот же JSON: {error: "...", statusCode}. Никаких стеков, HTML-
 * страниц и «Internal Server Error» без объяснений: у клиента всегда есть что прочитать.
 *
 * Исключения мы не разводим по сортам (их будут сотни), а собираем в одном месте: HTTP-ошибка
 * отдаёт свой текст, всё прочее — 500 с общим текстом, а подробности идут в лог процесса.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly log = new Logger("http");

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const request = host.switchToHttp().getRequest<{ method?: string; url?: string }>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = "Внутренняя ошибка приложения";

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      const bodyMessage =
        typeof body === "object" && body !== null ? (body as { message?: unknown }).message : undefined;
      const candidate =
        typeof body === "string"
          ? body
          : Array.isArray(bodyMessage)
            ? bodyMessage.join("; ")
            : String(bodyMessage || exception.message);
      message = candidate || exception.message;
    } else if (exception instanceof SyntaxError) {
      // тело запроса не является JSON — это вина клиента, а не приложения
      status = HttpStatus.BAD_REQUEST;
      message = "Тело запроса не читается как JSON";
    } else if (exception instanceof Error && /entity too large|payload too large/i.test(exception.message)) {
      status = HttpStatus.PAYLOAD_TOO_LARGE;
      message = "Слишком большой запрос";
    }

    if (status >= 500) {
      this.log.error(`${request?.method} ${request?.url}: ${String((exception as Error)?.stack || exception)}`);
    }

    if (!response.headersSent) {
      response.status(status).json({ error: message, statusCode: status });
    }
  }
}

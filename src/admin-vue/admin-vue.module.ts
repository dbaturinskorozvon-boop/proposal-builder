import { Module } from "@nestjs/common";
import { AdminVueController } from "./admin-vue.controller";

/** раздача Vue-приложения: контроллер index + статика ассетов из main.ts */
@Module({ controllers: [AdminVueController] })
export class AdminVueModule {}

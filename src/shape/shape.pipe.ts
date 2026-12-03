import { Injectable, PipeTransform } from "@nestjs/common";
import type { Struct } from "superstruct";

/**
 * Труба, которая приводит тело запроса к строгому виду до того, как контроллер его увидел.
 *
 * Наши схемы построены так, что приводят любое значение и не бросают: строка "1" становится
 * числом, null вместо объекта — объектом с дефолтами, массив вместо строки — дефолтом. Поэтому
 * исключений отсюда не летит, а контроллер всегда видит полный объект. Дальше решает бизнес-
 * правило («укажите компанию»), и ответ об этом один, человеческий.
 */
@Injectable()
export class ShapePipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: Struct<T>) {}

  transform(value: unknown): T {
    return this.schema.create(value ?? {});
  }
}

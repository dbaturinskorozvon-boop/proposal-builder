import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import KpDateField from "./KpDateField.vue";

/**
 * Поле даты бренда: показ DD.MM.YYYY, выбор дня отдаёт ISO и закрывает календарь,
 * стрелки листают месяц. Календарь reka-ui монтирует Presence асинхронно — ждём vi.waitFor;
 * контент живёт внутри дерева поля (attachTo body), читаем document.body.
 */
describe("KpDateField", () => {
  const mountField = (modelValue: string) => {
    document.body.innerHTML = "";
    return mount(KpDateField, { props: { modelValue }, attachTo: document.body });
  };
  const bodyText = (): string => document.body.textContent ?? "";
  const buttons = (): HTMLButtonElement[] => Array.from(document.querySelectorAll("button"));
  const openCalendar = async (wrapper: ReturnType<typeof mountField>): Promise<void> => {
    await wrapper.find("input").trigger("click");
    await vi.waitFor(() => expect(bodyText()).toMatch(/декабрь 2026|ноябрь 2026/));
  };

  it("показывает значение в виде дд.мм.гггг, пустое — placeholder", () => {
    expect(mountField("2026-12-08").find("input").element.getAttribute("value")).toBe("08.12.2026");
    expect(mountField("").find("input").element.getAttribute("value")).toBe("дд.мм.гггг");
  });

  it("открывает календарь месяцем значения и выбирает день кнопкой", async () => {
    const wrapper = mountField("2026-12-08");
    await openCalendar(wrapper);
    const day = buttons().find((b) => b.textContent?.trim() === "15");
    day?.click();
    await vi.waitFor(() => expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["2026-12-15"]));
  });

  it("стрелки листают месяц", async () => {
    const wrapper = mountField("2026-12-08");
    await openCalendar(wrapper);
    buttons()
      .find((b) => b.getAttribute("aria-label") === "Предыдущий месяц")
      ?.click();
    await vi.waitFor(() => expect(bodyText()).toContain("ноябрь 2026"));
    buttons()
      .find((b) => b.getAttribute("aria-label") === "Следующий месяц")
      ?.click();
    await vi.waitFor(() => expect(bodyText()).toContain("декабрь 2026"));
  });
});

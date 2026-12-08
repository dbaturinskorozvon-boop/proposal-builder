import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpInput from "./KpInput.vue";

describe("KpInput", () => {
  it("v-model обновляется вводом", async () => {
    const wrapper = mount(KpInput, { props: { label: "Почта" }, propsData: undefined });
    await wrapper.find("input").setValue("a@b.ru");
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual(["a@b.ru"]);
  });

  it("ошибка рисуется под полем с role=alert и красит поле", () => {
    const wrapper = mount(KpInput, { props: { label: "Почта", error: "Неверный формат" } });
    const alert = wrapper.find("[role=alert]");
    expect(alert.exists()).toBe(true);
    expect(alert.text()).toBe("Неверный формат");
    expect(wrapper.find("input").classes()).toContain("input-error");
  });

  it("без ошибки поля предупреждения нет", () => {
    const wrapper = mount(KpInput, { props: { label: "Почта" } });
    expect(wrapper.find("[role=alert]").exists()).toBe(false);
    expect(wrapper.find("input").classes()).not.toContain("input-error");
  });
});

import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpButton from "./KpButton.vue";

describe("KpButton", () => {
  it("основная кнопка несёт класс бренда", () => {
    const wrapper = mount(KpButton, { slots: { default: "Создать" } });
    expect(wrapper.classes()).toContain("btn");
    expect(wrapper.classes()).toContain("[--btn-color:var(--color-brand)]");
    expect(wrapper.classes()).toContain("text-base-100");
    expect(wrapper.text()).toBe("Создать");
  });

  it("варианты и размер меняют классы daisyUI", () => {
    const secondary = mount(KpButton, { props: { variant: "secondary" } });
    expect(secondary.classes()).toContain("btn-outline");
    const danger = mount(KpButton, { props: { variant: "danger" } });
    expect(danger.classes()).toContain("[--btn-color:var(--color-error)]");
    const small = mount(KpButton, { props: { size: "small" } });
    expect(small.classes()).toContain("btn-sm");
  });

  it("клик наружу и disabled блокируют нажатие", async () => {
    const wrapper = mount(KpButton);
    await wrapper.trigger("click");
    expect(wrapper.emitted("click")).toHaveLength(1);
    const disabled = mount(KpButton, { props: { disabled: true } });
    await disabled.trigger("click");
    expect(disabled.emitted("click")).toBeUndefined();
    expect(disabled.attributes("disabled")).toBeDefined();
  });
});

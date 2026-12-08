import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpMetricCard from "./KpMetricCard.vue";

describe("KpMetricCard", () => {
  it("обычная карточка нейтральна", () => {
    const wrapper = mount(KpMetricCard, { props: { label: "КП", value: "21" } });
    expect(wrapper.classes()).not.toContain("rounded-2xl");
    expect(wrapper.classes()).toContain("border-base-300");
    expect(wrapper.text()).toContain("21");
  });

  it("вариант own — брендовые рамка и цифра", () => {
    const wrapper = mount(KpMetricCard, { props: { label: "Наши", value: "14", own: true, hint: "состав" } });
    expect(wrapper.classes()).toContain("bg-brand-soft");
    expect(wrapper.find("p.text-3xl").classes()).toContain("text-brand-dark");
    expect(wrapper.text()).toContain("состав");
  });
});

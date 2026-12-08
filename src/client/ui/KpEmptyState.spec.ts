import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpEmptyState from "./KpEmptyState.vue";

describe("KpEmptyState", () => {
  it("заголовок, текст и ссылка", () => {
    const wrapper = mount(KpEmptyState, {
      props: { title: "Пусто", text: "Данных нет", linkHref: "/admin-vue/report", linkLabel: "Реестр" },
    });
    expect(wrapper.text()).toContain("Пусто");
    expect(wrapper.text()).toContain("Данных нет");
    const link = wrapper.find("a");
    expect(link.attributes("href")).toBe("/admin-vue/report");
    expect(link.text()).toBe("Реестр");
  });

  it("без ссылки блок остаётся текстом", () => {
    const wrapper = mount(KpEmptyState, { props: { title: "Пусто", text: "Данных нет" } });
    expect(wrapper.find("a").exists()).toBe(false);
  });
});

import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpPagination from "./KpPagination.vue";

describe("KpPagination", () => {
  it("показывает счётчик и кнопку, пока строк меньше тотала", async () => {
    const wrapper = mount(KpPagination, { props: { shown: 20, total: 21 } });
    expect(wrapper.text()).toContain("Показано 20 из 21");
    await wrapper.find("button").trigger("click");
    expect(wrapper.emitted("more")).toHaveLength(1);
  });

  it("когда всё показано — кнопки нет", () => {
    const wrapper = mount(KpPagination, { props: { shown: 21, total: 21 } });
    expect(wrapper.find("button").exists()).toBe(false);
  });

  it("загрузка блокирует кнопку", () => {
    const wrapper = mount(KpPagination, { props: { shown: 0, total: 5, loading: true } });
    expect(wrapper.find("button").attributes("disabled")).toBeDefined();
  });
});

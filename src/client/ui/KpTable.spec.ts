import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpTable from "./KpTable.vue";

describe("KpTable", () => {
  it("обёртка со скроллом и таблица бренда внутри", () => {
    const wrapper = mount(KpTable, {
      slots: {
        default: `
          <thead><tr><th>Компания</th></tr></thead>
          <tbody><tr><td>ООО «Пример»</td></tr></tbody>`,
      },
    });
    expect(wrapper.find("div").classes()).toContain("overflow-x-auto");
    expect(wrapper.find("div").classes()).not.toContain("max-h-[70vh]");
    expect(wrapper.find("table").classes()).toContain("kp-table");
    expect(wrapper.text()).toContain("ООО «Пример»");
  });

  it("loading показывает скелетон строк и aria-busy", () => {
    const wrapper = mount(KpTable, {
      props: { loading: true },
      slots: { default: `<thead><tr><th>Компания</th></tr></thead><tbody></tbody>` },
    });
    expect(wrapper.find("div").attributes("aria-busy")).toBe("true");
    expect(wrapper.findAll(".kp-skeleton")).toHaveLength(30);
    expect(wrapper.findAll("tbody")).toHaveLength(2);
  });
});

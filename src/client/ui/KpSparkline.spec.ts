import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpSparkline from "./KpSparkline.vue";

describe("KpSparkline", () => {
  it("строит линию и закрашенную область по точкам", () => {
    const wrapper = mount(KpSparkline, { props: { points: [0, 2], caption: "максимум 2" } });
    const paths = wrapper.findAll("path");
    expect(paths).toHaveLength(2);
    expect(paths[1].attributes("d")).toBe("M0 100.00 L1 0.00");
    expect(paths[0].attributes("d")).toBe("M0 100.00 L1 0.00 L1 100 L0 100 Z");
    expect(wrapper.text()).toContain("максимум 2");
  });

  it("нулевой максимум не делит на ноль", () => {
    const wrapper = mount(KpSparkline, { props: { points: [0, 0] } });
    const paths = wrapper.findAll("path");
    expect(paths[1].attributes("d")).toBe("M0 100.00 L1 100.00");
  });

  it("пустой набор точек даёт пустые пути", () => {
    const wrapper = mount(KpSparkline, { props: { points: [] } });
    expect(wrapper.find("path").attributes("d")).toBe("");
  });
});

import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpBadge from "./KpBadge.vue";

describe("KpBadge", () => {
  it("тон берёт из палитры бренда", () => {
    expect(mount(KpBadge, { props: { text: "Оплачено", tone: "success" } }).classes()).toContain("badge-neutral");
    expect(mount(KpBadge, { props: { text: "Отказ", tone: "error" } }).classes()).toContain("badge-error");
    expect(mount(KpBadge, { props: { text: "В работе", tone: "warning" } }).classes()).toContain("badge-warning");
    expect(mount(KpBadge, { props: { text: "Черновик" } }).classes()).toContain("badge-ghost");
  });

  it("текст попадает в бейдж", () => {
    expect(mount(KpBadge, { props: { text: "РОП" } }).text()).toBe("РОП");
  });
});

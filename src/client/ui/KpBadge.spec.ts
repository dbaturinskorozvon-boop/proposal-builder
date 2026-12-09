import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpBadge from "./KpBadge.vue";

describe("KpBadge", () => {
  it("тон — тихий контур с иконкой, без залитых плашек daisyUI", () => {
    const success = mount(KpBadge, { props: { text: "Оплачено", tone: "success" } });
    expect(success.classes()).toContain("border-base-300");
    expect(success.classes()).not.toContain("badge-neutral");
    expect(success.find("i.fa-circle-check").exists()).toBe(true);
    expect(
      mount(KpBadge, { props: { text: "Отказ", tone: "error" } })
        .find("i.fa-circle-xmark")
        .exists(),
    ).toBe(true);
    expect(
      mount(KpBadge, { props: { text: "В работе", tone: "warning" } })
        .find("i.fa-triangle-exclamation")
        .exists(),
    ).toBe(true);
    expect(
      mount(KpBadge, { props: { text: "Черновик" } })
        .find("i")
        .exists(),
    ).toBe(false);
  });

  it("текст попадает в бейдж", () => {
    expect(mount(KpBadge, { props: { text: "РОП" } }).text()).toBe("РОП");
  });
});

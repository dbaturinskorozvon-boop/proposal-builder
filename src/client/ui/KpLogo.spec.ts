import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpLogo from "./KpLogo.vue";

describe("KpLogo", () => {
  it("один размер во всех шапках панелей", () => {
    const wrapper = mount(KpLogo);
    const img = wrapper.find("img");
    expect(img.attributes("alt")).toBe("Скорозвон");
    expect(img.classes()).toContain("w-40");
    expect(img.classes()).toContain("h-auto");
  });

  it("на тёмной подложке — белый вариант", () => {
    const light = mount(KpLogo).find("img").attributes("src");
    const dark = mount(KpLogo, { props: { onDark: true } })
      .find("img")
      .attributes("src");
    expect(dark).not.toBe(light);
  });
});

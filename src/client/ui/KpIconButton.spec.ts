import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpIconButton from "./KpIconButton.vue";

describe("KpIconButton", () => {
  it("nesёт смысл в label: title и aria-label, деструктив — error-иконка без обводки", () => {
    const wrapper = mount(KpIconButton, { props: { label: "Удалить", icon: "fa-trash-can", danger: true } });
    const button = wrapper.find("button");
    expect(button.attributes("title")).toBe("Удалить");
    expect(button.attributes("aria-label")).toBe("Удалить");
    expect(button.classes()).toContain("text-error");
    expect(button.classes()).not.toContain("btn-outline");
    expect(button.find("i").classes()).toContain("fa-trash-can");
  });

  it("по клику эмитит click", async () => {
    const wrapper = mount(KpIconButton, { props: { label: "Правка", icon: "fa-pen" } });
    await wrapper.find("button").trigger("click");
    expect(wrapper.emitted("click")).toHaveLength(1);
  });
});

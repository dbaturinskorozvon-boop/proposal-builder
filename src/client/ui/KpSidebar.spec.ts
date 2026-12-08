import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import KpSidebar from "./KpSidebar.vue";
import type { NavGroup } from "./KpSidebar.vue";

const groups: NavGroup[] = [
  { title: "Обзор", items: [{ id: "dashboard", label: "Обзор", href: "/admin-vue/dashboard" }] },
  { title: "Каталог", items: [{ id: "managers", label: "Менеджеры", href: "/admin-vue/managers" }] },
];

describe("KpSidebar", () => {
  it("группы и пункты рисуются с адресами", () => {
    const wrapper = mount(KpSidebar, { props: { groups, current: "dashboard" } });
    expect(wrapper.text()).toContain("Обзор");
    expect(wrapper.text()).toContain("Каталог");
    const links = wrapper.findAll("a[href]");
    expect(links.map((link) => link.attributes("href"))).toContain("/admin-vue/dashboard");
    expect(links.map((link) => link.attributes("href"))).toContain("/admin-vue/managers");
  });

  it("активный пункт помечен aria-current", () => {
    const wrapper = mount(KpSidebar, { props: { groups, current: "managers" } });
    const active = wrapper.find("a[aria-current=page]");
    expect(active.text()).toBe("Менеджеры");
    expect(active.classes()).toContain("bg-brand");
  });
});

import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { describe, expect, it } from "vitest";
import KpModal from "./KpModal.vue";

describe("KpModal", () => {
  it("закрытая модалка не попадает в документ", () => {
    mount(KpModal, {
      props: { open: false, title: "Новая учётка" },
      slots: { default: "<p>тело</p>" },
      attachTo: document.body,
    });
    expect(document.body.textContent).not.toContain("Новая учётка");
  });

  it("открытая модалка рисует заголовок, тело и ошибку", async () => {
    mount(KpModal, {
      props: { open: true, title: "Новая учётка", error: "Компания обязательна" },
      slots: { default: "<p>тело</p>" },
      attachTo: document.body,
    });
    await nextTick();
    await nextTick();
    expect(document.body.textContent).toContain("Новая учётка");
    expect(document.body.textContent).toContain("тело");
    const alert = document.body.querySelector("[role=alert]");
    expect(alert?.textContent).toBe("Компания обязательна");
    document.body.innerHTML = "";
  });

  it("Esc закрывает наружу событием close", async () => {
    const wrapper = mount(KpModal, { props: { open: true, title: "Модалка" }, attachTo: document.body });
    await nextTick();
    await nextTick();
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await nextTick();
    expect(wrapper.emitted("close")).toBeDefined();
    document.body.innerHTML = "";
  });
});

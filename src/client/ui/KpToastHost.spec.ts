import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import KpToastHost from "./KpToastHost.vue";
import { dismiss, notify, toastState } from "./toast";

describe("KpToastHost", () => {
  afterEach(() => {
    vi.useRealTimers();
    toastState.items.splice(0, toastState.items.length);
  });

  it("уведомление живёт с role=status и исчезает через 4.5 с", async () => {
    vi.useFakeTimers();
    mount(KpToastHost, { attachTo: document.body });
    notify("Скопировано", true);
    await nextTick();
    const status = document.body.querySelector("[role=status]");
    expect(status?.getAttribute("aria-live")).toBe("polite");
    expect(status?.textContent).toContain("Скопировано");
    vi.advanceTimersByTime(4600);
    expect(toastState.items).toHaveLength(0);
    document.body.innerHTML = "";
  });

  it("dismiss убирает уведомление сразу", () => {
    notify("Первое");
    notify("Второе");
    expect(toastState.items).toHaveLength(2);
    dismiss(toastState.items[0].id);
    expect(toastState.items.map((item) => item.text)).toEqual(["Второе"]);
  });
});

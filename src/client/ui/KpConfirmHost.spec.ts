import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import KpConfirmHost from "./KpConfirmHost.vue";
import { confirmDialog, confirmState, settleConfirm } from "./confirm";

describe("KpConfirmHost", () => {
  let wrapper: ReturnType<typeof mount> | null = null;

  afterEach(() => {
    settleConfirm(false);
    wrapper?.unmount();
    wrapper = null;
    document.body.innerHTML = "";
  });

  it("подтверждение рисует запрос и резолвится кнопкой", async () => {
    wrapper = mount(KpConfirmHost, { attachTo: document.body });
    const promise = confirmDialog("Удалить учётку?", "Действие необратимо.", "Удалить");
    await nextTick();
    await nextTick();
    expect(document.body.textContent).toContain("Удалить учётку?");
    expect(document.body.textContent).toContain("Действие необратимо.");
    const ok = document.body.querySelector<HTMLButtonElement>("[data-testid=confirm-ok]");
    ok?.click();
    await expect(promise).resolves.toBe(true);
    expect(confirmState.request).toBeNull();
  });

  it("отмена резолвится false и гасит диалог", async () => {
    wrapper = mount(KpConfirmHost, { attachTo: document.body });
    const promise = confirmDialog("Титул", "Текст");
    await nextTick();
    await nextTick();
    const cancel = [...document.body.querySelectorAll("button")].find((b) => b.textContent === "Отмена");
    cancel?.click();
    await expect(promise).resolves.toBe(false);
    expect(document.body.textContent).not.toContain("Текст");
  });
});

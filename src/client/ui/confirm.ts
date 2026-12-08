import { reactive } from "vue";

/**
 * Подтверждение без нативного confirm():promise + reactive-состояние, которое рисует KpConfirmHost.
 * Вызов: `await confirmDialog("Заголовок", "Текст", "Удалить")` — true на «Удалить», false на отмене
 * или Esc; фокус и focus trap даёт Reka внутри модалки.
 */
export type ConfirmRequest = { title: string; text: string; okLabel: string };

export const confirmState = reactive<{ request: ConfirmRequest | null; resolve: ((ok: boolean) => void) | null }>({
  request: null,
  resolve: null,
});

export const confirmDialog = (title: string, text: string, okLabel = "Подтвердить"): Promise<boolean> => {
  settleConfirm(false);
  confirmState.request = { title, text, okLabel };
  return new Promise<boolean>((resolve) => {
    confirmState.resolve = resolve;
  });
};

export const settleConfirm = (ok: boolean): void => {
  const resolve = confirmState.resolve;
  confirmState.request = null;
  confirmState.resolve = null;
  resolve?.(ok);
};

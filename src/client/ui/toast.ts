import { reactive } from "vue";

/**
 * Стор тостов: уведомления живут вне форм (правило бренда), сами исчезают через 4.5 с.
 * Хост-компонент рисует их с role=status и aria-live=polite; наружу — только notify().
 */
export type ToastItem = { id: number; text: string; ok: boolean };

export const toastState = reactive<{ items: ToastItem[] }>({ items: [] });

let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

export const notify = (text: string, ok = false): void => {
  const id = nextId++;
  toastState.items.push({ id, text, ok });
  timers.set(
    id,
    setTimeout(() => dismiss(id), 4500),
  );
};

export const dismiss = (id: number): void => {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
  const index = toastState.items.findIndex((item) => item.id === id);
  if (index >= 0) toastState.items.splice(index, 1);
};

/**
 * ui-kit бренда: обёртки над Reka UI и классами daisyUI. Один набор кнопок, полей и модалок
 * на всё приложение — страницы собираются из этих блоков, не из новых классов на каждый экран.
 */
export { default as KpButton } from "./KpButton.vue";
export { default as KpIconButton } from "./KpIconButton.vue";
export { default as KpLogo } from "./KpLogo.vue";
export { default as KpInput } from "./KpInput.vue";
export { default as KpModal } from "./KpModal.vue";
export { default as KpConfirmHost } from "./KpConfirmHost.vue";
export { default as KpToastHost } from "./KpToastHost.vue";
export { default as KpPagination } from "./KpPagination.vue";
export { default as KpEmptyState } from "./KpEmptyState.vue";
export { default as KpSparkline } from "./KpSparkline.vue";
export { default as KpMetricCard } from "./KpMetricCard.vue";
export { default as KpBadge } from "./KpBadge.vue";
export { default as KpDateField } from "./KpDateField.vue";
export { default as KpSidebar } from "./KpSidebar.vue";
export { default as KpTable } from "./KpTable.vue";
export { confirmDialog, settleConfirm, confirmState } from "./confirm";
export { notify, dismiss, toastState } from "./toast";
export type { NavGroup, NavItem } from "./KpSidebar.vue";

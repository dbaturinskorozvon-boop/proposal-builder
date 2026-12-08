<script setup lang="ts">
import { DialogContent, DialogOverlay, DialogPortal, DialogRoot, DialogTitle } from "reka-ui";

/**
 * Модалка бренда поверх Reka UI: Esc, клик по подложке и focus trap — из коробки Reka;
 * закрытие наружу одним событием close, ошибка формы — слотом error (role=alert) внутри тела,
 * модалка при этом остаётся открыта.
 */
const props = defineProps<{ open: boolean; title: string; error?: string }>();
const emit = defineEmits<{ close: [] }>();

const onOpenChange = (next: boolean): void => {
  if (!next) emit("close");
};
</script>

<template>
  <DialogRoot :open="props.open" @update:open="onOpenChange">
    <DialogPortal>
      <DialogOverlay class="fixed inset-0 z-40 bg-ink-deep/50" />
      <DialogContent
        class="fixed left-1/2 top-1/2 z-50 max-h-[85vh] w-[min(92vw,36rem)] -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-2xl border border-base-300 bg-base-100 p-6 shadow-xl focus:outline-none"
      >
        <DialogTitle class="text-lg font-semibold text-ink">{{ props.title }}</DialogTitle>
        <div class="mt-3 [&_.input]:w-full [&_.select]:w-full [&_.textarea]:w-full">
          <slot />
        </div>
        <p v-if="props.error" role="alert" class="mt-3 text-sm text-error">{{ props.error }}</p>
        <div class="mt-6 flex justify-end gap-3">
          <slot name="footer" />
        </div>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>
</template>

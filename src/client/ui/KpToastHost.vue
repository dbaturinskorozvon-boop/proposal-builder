<script setup lang="ts">
import { toastState, dismiss } from "./toast";
</script>

<template>
  <div class="pointer-events-none fixed bottom-6 right-6 z-50 flex w-80 flex-col gap-2">
    <div
      v-for="item in toastState.items"
      :key="item.id"
      role="status"
      aria-live="polite"
      class="pointer-events-auto flex items-center gap-3 border border-base-300 bg-base-100 px-4 py-3 shadow-lg"
    >
      <i
        class="fa-solid text-base"
        :class="item.ok ? 'fa-circle-check text-brand' : 'fa-circle-exclamation text-error'"
        aria-hidden="true"
      ></i>
      <span class="flex-1 text-sm text-ink">{{ item.text }}</span>
      <button
        type="button"
        class="flex size-6 cursor-pointer items-center justify-center text-ink-mute transition-colors hover:text-ink"
        aria-label="Закрыть уведомление"
        @click="dismiss(item.id)"
      >
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  </div>
</template>

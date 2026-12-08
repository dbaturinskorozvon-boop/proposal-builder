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
      class="alert pointer-events-auto shadow-lg"
      :class="item.ok ? 'alert-success' : 'alert-error'"
    >
      <span class="flex-1 text-sm">{{ item.text }}</span>
      <button type="button" class="btn btn-ghost btn-xs" aria-label="Закрыть уведомление" @click="dismiss(item.id)">
        ×
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import KpButton from "./KpButton.vue";

/**
 * Пагинация «показать ещё»: сервер держит тотал, клиент — только сколько уже показано.
 * Пока идёт загрузка, кнопка заблокирована, чтобы не напросить вторую страницу дважды.
 */
const props = defineProps<{ shown: number; total: number; loading?: boolean }>();
const emit = defineEmits<{ more: [] }>();
</script>

<template>
  <div class="mt-4 flex items-center gap-4">
    <span class="text-sm text-ink-mute">Показано {{ props.shown }} из {{ props.total }}</span>
    <KpButton
      v-if="props.shown < props.total"
      variant="secondary"
      size="small"
      :disabled="props.loading ?? false"
      @click="emit('more')"
    >
      Показать ещё
    </KpButton>
  </div>
</template>

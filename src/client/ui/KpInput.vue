<script setup lang="ts">
/**
 * Поле формы бренда: подпись сверху, rounded-full из темы, ошибка — под полем (role=alert),
 * поле получает класс ошибки, когда ошибка передана. Валидация по blur — на странице,
 * здесь только вид и v-model.
 */
const props = withDefaults(defineProps<{ label: string; error?: string; type?: string }>(), {
  error: "",
  type: "text",
});
const model = defineModel<string>({ default: "" });
</script>

<template>
  <label class="block">
    <span class="mb-1 block text-sm font-medium text-ink">{{ props.label }}</span>
    <input
      v-model="model"
      :type="props.type"
      class="input input-bordered w-full placeholder:text-ink-mute"
      :class="props.error ? 'input-error' : ''"
    />
    <span v-if="props.error" role="alert" class="mt-1 block text-xs text-error">{{ props.error }}</span>
  </label>
</template>

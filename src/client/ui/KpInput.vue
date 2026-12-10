<script setup lang="ts">
/**
 * Поле формы бренда: подпись сверху, из темы, ошибка — под полем (role=alert),
 * поле получает класс ошибки, когда ошибка передана. Валидация по blur — на странице,
 * здесь только вид и v-model.
 */
import { ref } from "vue";

const props = withDefaults(defineProps<{ label: string; error?: string; type?: string; reveal?: boolean }>(), {
  error: "",
  type: "text",
  reveal: false,
});
const model = defineModel<string>({ default: "" });
const visible = ref(false);
const effectiveType = (): string => (props.reveal ? (visible.value ? "text" : "password") : props.type);
</script>

<template>
  <label class="block">
    <span class="mb-1 block text-sm font-medium text-ink">{{ props.label }}</span>
    <span class="relative block">
      <input
        v-model="model"
        :type="effectiveType()"
        class="input input-bordered w-full placeholder:text-ink-mute"
        :class="[props.error ? 'input-error' : '', props.reveal ? 'pr-10' : '']"
      />
      <button
        v-if="props.reveal"
        type="button"
        class="absolute right-2 top-1/2 -translate-y-1/2 text-ink-mute hover:text-ink"
        :aria-label="visible ? 'Скрыть пароль' : 'Показать пароль'"
        @click="visible = !visible"
      >
        <i class="fa-solid" :class="visible ? 'fa-eye-slash' : 'fa-eye'" aria-hidden="true"></i>
      </button>
    </span>
    <span v-if="props.error" role="alert" class="mt-1 block text-xs text-error">{{ props.error }}</span>
  </label>
</template>

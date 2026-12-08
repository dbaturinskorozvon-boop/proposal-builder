<script setup lang="ts">
import { confirmState, settleConfirm } from "./confirm";
import KpButton from "./KpButton.vue";
import KpModal from "./KpModal.vue";
</script>

<template>
  <KpModal
    :open="confirmState.request !== null"
    :title="confirmState.request?.title ?? ''"
    @close="settleConfirm(false)"
  >
    <p class="text-sm text-ink">{{ confirmState.request?.text ?? "" }}</p>
    <template #footer>
      <KpButton variant="secondary" @click="settleConfirm(false)">Отмена</KpButton>
      <KpButton variant="danger" data-testid="confirm-ok" @click="settleConfirm(true)">
        {{ confirmState.request?.okLabel ?? "Подтвердить" }}
      </KpButton>
    </template>
  </KpModal>
</template>

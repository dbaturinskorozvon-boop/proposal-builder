<script setup lang="ts">
import { ref } from "vue";
import { useRouter } from "vue-router";
import logo from "../assets/brand/logo.svg";
import { KpButton, KpInput, KpToastHost, notify } from "../ui";
import { changePassword } from "../api/services/auth";
import { clearSession } from "../api/session";
import { KpApiError } from "../api/core";

/**
 * Принудительная смена пароля: сервер гасит все сессии после смены, поэтому после успеха
 * человек уходит на вход заново — это единственное честное поведение без «остаться в системе».
 */
const router = useRouter();
const current = ref("");
const next = ref("");
const error = ref("");
const busy = ref(false);

const submit = async (): Promise<void> => {
  error.value = "";
  busy.value = true;
  try {
    await changePassword(current.value, next.value);
    notify("Пароль изменён, войдите заново", true);
    clearSession();
    await router.replace("/login");
  } catch (cause) {
    error.value = cause instanceof KpApiError ? cause.message : "Не удалось сменить пароль";
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-ink-deep p-6">
    <form class="w-full max-w-sm bg-base-100 p-8 shadow-xl" @submit.prevent="submit">
      <img :src="logo" alt="Скорозвон" width="164" height="54" class="h-auto w-40" />
      <h1 class="mt-3 text-xl font-semibold text-ink">Смена пароля</h1>
      <p class="mt-2 text-sm text-ink/70">Вы вошли с первичным паролем — задайте свой, сессии обновятся.</p>
      <div class="mt-6 space-y-4">
        <KpInput v-model="current" label="Текущий пароль" type="password" reveal />
        <KpInput v-model="next" label="Новый пароль" type="password" reveal />
      </div>
      <p v-if="error" role="alert" class="mt-4 text-sm text-error">{{ error }}</p>
      <KpButton type="submit" :disabled="busy">Сменить пароль</KpButton>
    </form>
    <KpToastHost />
  </div>
</template>

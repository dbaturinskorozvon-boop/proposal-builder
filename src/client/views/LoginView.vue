<script setup lang="ts">
import { ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import logo from "../assets/brand/logo.svg";
import { KpButton, KpInput } from "../ui";
import { login } from "../api/services/auth";
import { session } from "../api/session";
import { KpApiError } from "../api/core";
import { normalizeEmail } from "../format";

/**
 * Вход: одна форма без нативных диалогов — ошибка под кнопкой (role=alert), после входа
 * человек с mustChangePassword уходит на принудительную смену, иначе на адрес, куда просился.
 */
const router = useRouter();
const route = useRoute();
const email = ref("");
const password = ref("");
const error = ref("");
const busy = ref(false);

const submit = async (): Promise<void> => {
  error.value = "";
  busy.value = true;
  try {
    session.user = await login(normalizeEmail(email.value), password.value);
    const next = route.query.next;
    await router.replace(typeof next === "string" && next ? next : "/admin/dashboard");
  } catch (cause) {
    error.value = cause instanceof KpApiError ? cause.message : "Не удалось войти";
  } finally {
    busy.value = false;
  }
};
</script>

<template>
  <div class="flex min-h-screen items-center justify-center bg-ink-deep p-6">
    <form class="w-full max-w-sm rounded-box bg-base-100 p-8 shadow-xl" @submit.prevent="submit">
      <img :src="logo" alt="Скорозвон" width="164" height="54" class="h-auto w-40" />
      <h1 class="mt-3 text-2xl font-black tracking-tight text-ink">Вход в админку КП</h1>
      <div class="mt-6 space-y-4">
        <KpInput
          v-model="email"
          label="Почта"
          type="email"
          placeholder="name@skorozvon.ru"
          @focusout="email = normalizeEmail(email)"
        />
        <KpInput v-model="password" label="Пароль" type="password" reveal />
      </div>
      <p v-if="error" role="alert" class="mt-4 text-sm text-error">{{ error }}</p>
      <KpButton type="submit" :disabled="busy" class="mt-6 w-full">Войти</KpButton>
    </form>
  </div>
</template>
